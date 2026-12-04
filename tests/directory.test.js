import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLab, LAB_PASSWORD } from '../src/core/lab.js';
import { analyze } from '../src/core/health.js';

const base = () => {
  const d = createLab();
  d.addOU('CafeBrasil'); d.addOU('Usuarios', 'CafeBrasil'); d.addOU('Financeiro', 'Usuarios'); d.addOU('TI', 'Usuarios'); d.addOU('Grupos', 'CafeBrasil');
  d.move('ana.souza', 'Financeiro'); d.move('bruno.costa', 'TI'); d.move('maria.lima', 'Usuarios');
  return d;
};

test('DN e nome canônico', () => {
  const d = base();
  assert.equal(d.dn(d.find('ana.souza')), 'CN=Ana Souza,OU=Financeiro,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local');
  assert.equal(d.canonical(d.find('ana.souza')), 'cafebrasil.local/CafeBrasil/Usuarios/Financeiro/Ana Souza');
});

test('aninhamento de grupos segue as regras de escopo (AGDLP)', () => {
  const d = base();
  d.addGroup({ name: 'GG_Fin', scope: 'Global', path: 'Grupos' });
  d.addGroup({ name: 'DL_Fin', scope: 'DomainLocal', path: 'Grupos' });
  assert.throws(() => d.member('GG_Fin', 'DL_Fin'), /nesting|member/i);
  d.member('GG_Fin', 'ana.souza');
  d.member('DL_Fin', 'GG_Fin');
  assert.deepEqual(d.membersOf('DL_Fin', true).map((m) => m.attrs.sam), ['ana.souza']);
  assert.throws(() => d.member('GG_Fin', 'GG_Fin'));
});

test('OU protegida não pode ser apagada; OU com conteúdo pede recursão', () => {
  const d = base();
  assert.throws(() => d.remove(d.findContainer('Financeiro')), /Access is denied/);
  d.findContainer('Financeiro').attrs.protected = false;
  assert.throws(() => d.remove(d.findContainer('Financeiro')), /leaf/);
});

test('política de senha e bloqueio de conta no logon', () => {
  const d = base();
  assert.throws(() => d.checkPassword('abc'), /complexity/);
  d.gpo('Default Domain Policy').settings.computer.passwordPolicy.lockoutThreshold = 3;
  for (let i = 0; i < 3; i++) d.logon('ana.souza', 'PC-ANA', 'errada');
  assert.equal(d.find('ana.souza').attrs.lockedOut, true);
  assert.equal(d.logon('ana.souza', 'PC-ANA', LAB_PASSWORD).ok, false);
  assert.ok(d.events.some((e) => e.id === 4740 && e.pc === 'PC-ANA'));
  d.unlock('ana.souza');
  assert.equal(d.logon('ana.souza', 'PC-ANA', LAB_PASSWORD).ok, true);
});

test('troca obrigatória de senha no primeiro logon', () => {
  const d = base();
  d.addUser({ name: 'Lucas F', sam: 'lucas.f', path: 'Financeiro', password: LAB_PASSWORD, mustChange: true });
  const r1 = d.logon('lucas.f', 'PC-ANA', LAB_PASSWORD);
  assert.equal(r1.needChange, true);
  assert.equal(d.logon('lucas.f', 'PC-ANA', LAB_PASSWORD, { newPassword: 'curta' }).ok, false);
  assert.equal(d.logon('lucas.f', 'PC-ANA', LAB_PASSWORD, { newPassword: 'Nova#Senha2026' }).ok, true);
});

test('GPO: LSDOU, Block Inheritance, Enforced e filtro de segurança', () => {
  const d = base();
  const dom = d.newGPO('Dominio'); dom.settings.user.wallpaper = 'azul'; d.link('Dominio', 'domain');
  const usr = d.newGPO('Usuarios GPO'); usr.settings.user.wallpaper = 'verde'; usr.settings.user.noCmd = true; d.link('Usuarios GPO', 'Usuarios');
  assert.equal(d.rsop(d.find('maria.lima')).settings.wallpaper, 'verde', 'OU vence domínio');
  assert.equal(d.rsop(d.find('ana.souza')).settings.noCmd, true, 'herança para OUs filhas');
  d.setBlock('TI', true);
  assert.equal(d.rsop(d.find('bruno.costa')).settings.noCmd, undefined, 'Block Inheritance corta');
  d.getLink('Dominio', 'domain').enforced = true;
  assert.equal(d.rsop(d.find('bruno.costa')).settings.wallpaper, 'azul', 'Enforced atravessa o bloqueio');
  assert.equal(d.rsop(d.find('ana.souza')).settings.wallpaper, 'azul', 'Enforced vence em conflito');
  d.addGroup({ name: 'GG_X', scope: 'Global', path: 'Grupos' }); d.member('GG_X', 'maria.lima');
  usr.filter = [d.find('GG_X').guid];
  assert.equal(d.rsop(d.find('ana.souza')).settings.noCmd, undefined, 'filtro de segurança');
  assert.equal(d.rsop(d.find('maria.lima')).settings.noCmd, true);
});

test('parte de computador só vale para computadores na OU', () => {
  const d = base();
  const g = d.newGPO('USB'); g.settings.computer.usbBlock = true; d.link('USB', 'Usuarios');
  assert.equal(d.rsop(d.find('PC-ANA', ['computer'])).settings.usbBlock, undefined);
  d.addOU('Computadores', 'CafeBrasil'); d.move(d.find('PC-ANA', ['computer']), 'Computadores'); d.link('USB', 'Computadores');
  assert.equal(d.rsop(d.find('PC-ANA', ['computer'])).settings.usbBlock, true);
});

test('pasta: vale o mais restritivo entre Share e NTFS, e Deny vence', () => {
  const d = base();
  d.addGroup({ name: 'DL_Fin_M', scope: 'DomainLocal', path: 'Grupos' }); d.member('DL_Fin_M', 'ana.souza');
  const s = d.addShare('Fin', 'D:\\Fin', [{ principal: d.resolvePrincipal('Authenticated Users'), access: 'Read', type: 'Allow' }]);
  s.ntfs.push({ principal: d.find('DL_Fin_M').guid, rights: 'M', type: 'Allow' });
  assert.equal(d.access('ana.souza', 'Fin', 'read').ok, true);
  assert.equal(d.access('ana.souza', 'Fin', 'write').ok, false, 'share Read segura a gravação');
  s.share[0].access = 'Full';
  assert.equal(d.access('ana.souza', 'Fin', 'write').ok, true);
  assert.equal(d.access('joao.silva', 'Fin', 'read').ok, false);
  s.ntfs.push({ principal: d.find('Domain Users').guid, rights: 'R', type: 'Deny' });
  assert.equal(d.access('ana.souza', 'Fin', 'read').ok, false, 'Deny vence');
});

test('DNS com CNAME', () => {
  const d = base();
  d.dnsAdd('cafebrasil.local', 'erp', 'A', '192.168.20.10');
  d.dnsAdd('cafebrasil.local', 'sistema', 'CNAME', 'erp.cafebrasil.local');
  assert.deepEqual(d.resolve('sistema').ips, ['192.168.20.10']);
  assert.throws(() => d.dnsAdd('cafebrasil.local', 'sistema', 'A', '1.2.3.4'), /CNAME/);
  assert.equal(d.resolve('naoexiste').ok, false);
});

test('relatório de saúde encontra os problemas do laboratório inicial', () => {
  const r = analyze(createLab());
  for (const id of ['domain-admins', 'guest', 'lockout', 'inactive', 'default-containers', 'unlinked-gpo']) assert.ok(r.findings.some((f) => f.id === id), id);
  assert.ok(r.score < 30);
});

test('salvar e carregar o laboratório (JSON) preserva tudo', () => {
  const d = base();
  const d2 = d.constructor.fromJSON(JSON.parse(JSON.stringify(d.toJSON())));
  assert.equal(d2.dn(d2.find('ana.souza')), d.dn(d.find('ana.souza')));
  assert.equal(Object.keys(d2.gpos).length, Object.keys(d.gpos).length);
});
