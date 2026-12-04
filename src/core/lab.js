// O domínio do laboratório: cafebrasil.local, do jeito "bagunçado" que um estagiário deixou.
import { Directory, DAYMS } from './directory.js';

export const LAB_PASSWORD = 'CafeBrasil@2026';

export const PEOPLE = [
  // sam, nome, cargo, departamento, extras
  ['ana.souza', 'Ana', 'Souza', 'Analista Financeira', 'Financeiro'],
  ['joao.silva', 'João', 'Silva', 'Vendedor', 'Comercial'],
  ['maria.lima', 'Maria', 'Lima', 'Analista de Marketing', 'Marketing'],
  ['paula.martins', 'Paula', 'Martins', 'Analista de RH', 'RH'],
  ['roberto.alves', 'Roberto', 'Alves', 'Diretor', 'Diretoria', { neverExpires: true }],
  ['bruno.costa', 'Bruno', 'Costa', 'Estagiário de TI', 'TI'],
  ['pedro.santos', 'Pedro', 'Santos', 'Vendedor', 'Comercial', { lastLogonDays: 128 }],
  ['carla.mendes', 'Carla', 'Mendes', 'Gerente da Filial', 'Filial Rio'],
];

export function createLab() {
  const d = new Directory();
  const now = d.clock;
  const ago = (days) => now - days * DAYMS;

  // containers padrão (criados na instalação do domínio)
  const builtin = d.add('builtin', 'Builtin', null, { description: 'Grupos locais internos do domínio' }, { builtin: true });
  const users = d.add('container', 'Users', null, { description: 'Default container for upgraded user accounts' }, { builtin: true });
  const comps = d.add('container', 'Computers', null, { description: 'Default container for upgraded computer accounts' }, { builtin: true });
  const dcs = d.add('ou', 'Domain Controllers', null, { description: 'Default container for domain controllers', protected: true, blockInheritance: false }, { builtin: true });

  const grp = (name, scope, parent, description, extra = {}) => d.add('group', name, parent.guid, { sam: name, scope, category: 'Security', description, members: [] }, { builtin: true, ...extra });
  const admins = grp('Administrators', 'DomainLocal', builtin, 'Administrators have complete and unrestricted access to the computer/domain');
  grp('Users', 'DomainLocal', builtin, 'Users are prevented from making accidental or intentional system-wide changes');
  grp('Remote Desktop Users', 'DomainLocal', builtin, 'Members in this group are granted the right to logon remotely');
  const dadm = grp('Domain Admins', 'Global', users, 'Designated administrators of the domain');
  grp('Domain Users', 'Global', users, 'All domain users');
  grp('Domain Computers', 'Global', users, 'All workstations and servers joined to the domain');
  grp('Domain Controllers', 'Global', users, 'All domain controllers in the domain');
  grp('Enterprise Admins', 'Universal', users, 'Designated administrators of the enterprise');

  const adm = d.addUser({ name: 'Administrator', sam: 'Administrator', path: 'Users', password: LAB_PASSWORD, description: 'Built-in account for administering the computer/domain' });
  adm.builtin = true;
  adm.attrs.lastLogon = now;
  const guest = d.addUser({ name: 'Guest', sam: 'Guest', path: 'Users', password: null, description: 'Built-in account for guest access to the computer/domain' });
  guest.builtin = true; guest.attrs.enabled = true; guest.attrs.password = ''; guest.attrs.neverExpires = true;
  const krb = d.addUser({ name: 'krbtgt', sam: 'krbtgt', path: 'Users', password: null, description: 'Key Distribution Center Service Account' });
  krb.builtin = true;
  d.member('Domain Admins', adm);
  d.member('Administrators', dadm);
  d.member('Administrators', adm);
  d.member('Enterprise Admins', adm);

  // a equipe, tudo jogado no container Users
  for (const [sam, given, surname, title, department, extra = {}] of PEOPLE) {
    const u = d.addUser({ name: `${given} ${surname}`, sam, given, surname, path: 'Users', password: LAB_PASSWORD, title, department, neverExpires: !!extra.neverExpires });
    u.attrs.pwdLastSet = ago(20);
    u.attrs.lastLogon = ago(extra.lastLogonDays ?? 1);
    u.attrs.mail = `${sam}@cafebrasil.com.br`;
  }
  d.member('Domain Admins', 'bruno.costa'); // "só para ele conseguir instalar umas coisas" 😬
  const svc = d.addUser({ name: 'svc.backup', sam: 'svc.backup', path: 'Users', password: 'Bkp#Servico2024', neverExpires: true, description: 'Conta de serviço do backup' });
  svc.attrs.pwdLastSet = ago(400); svc.attrs.lastLogon = ago(1);
  const teste = d.addUser({ name: 'usuario teste', sam: 'teste', path: 'Users', password: null, description: 'criado para testar (apagar depois)' });
  teste.attrs.password = 'Teste@123'; teste.attrs.enabled = true;
  teste.attrs.pwdLastSet = ago(300); teste.attrs.lastLogon = ago(300);

  // computadores
  d.add('computer', 'DC01', dcs.guid, { sam: 'DC01$', os: 'Windows Server 2022 Standard', enabled: true, lastLogon: now, dnsHostName: 'dc01.cafebrasil.local' }, { builtin: true });
  d.member('Domain Controllers', 'DC01');
  const pcs = [['FS01', 'Windows Server 2022 Standard', 0], ['PC-ANA', 'Windows 11 Pro', 1], ['PC-JOAO', 'Windows 11 Pro', 1], ['PC-MARIA', 'Windows 11 Pro', 1], ['PC-PAULA', 'Windows 11 Pro', 2], ['NB-DIRETOR', 'Windows 11 Pro', 3], ['PC-BRUNO', 'Windows 11 Pro', 1], ['PC-CARLA', 'Windows 11 Pro', 1], ['PC-ANTIGO', 'Windows 7 Professional', 210]];
  for (const [n, os, days] of pcs) { const c = d.addComputer({ name: n, path: 'Computers', os, lastLogon: ago(days) }); d.member('Domain Computers', c); }

  // GPO padrão do domínio
  const ddp = d.newGPO('Default Domain Policy');
  ddp.builtin = true;
  ddp.settings.computer.passwordPolicy = { minLength: 7, complexity: true, maxAgeDays: 42, historyCount: 24, lockoutThreshold: 0, lockoutMinutes: 30 };
  d.link(ddp.name, 'domain');
  const ddcp = d.newGPO('Default Domain Controllers Policy');
  ddcp.builtin = true;
  d.link(ddcp.name, 'Domain Controllers');
  // uma GPO "esquecida", criada e nunca vinculada
  d.newGPO('Teste GPO Bruno', { comment: 'testando' });

  // compartilhamento que já existe no FS01
  d.addShare('Publico', 'D:\\Dados\\Publico', [{ principal: d.resolvePrincipal('Everyone'), access: 'Read', type: 'Allow' }, { principal: d.resolvePrincipal('Domain Users'), access: 'Change', type: 'Allow' }]);
  d.share('Publico').ntfs.push({ principal: d.resolvePrincipal('Domain Users'), rights: 'M', type: 'Allow' });

  // DNS integrado ao AD
  d.dns['cafebrasil.local'] = [
    { name: '@', type: 'SOA', data: '[1], dc01.cafebrasil.local., hostmaster.cafebrasil.local.', sys: true },
    { name: '@', type: 'NS', data: 'dc01.cafebrasil.local.', sys: true },
    { name: '@', type: 'A', data: '192.168.10.5', sys: true },
    { name: '_ldap._tcp', type: 'SRV', data: '[0][100][389] dc01.cafebrasil.local.', sys: true },
    { name: '_kerberos._tcp', type: 'SRV', data: '[0][100][88] dc01.cafebrasil.local.', sys: true },
    { name: '_gc._tcp', type: 'SRV', data: '[0][100][3268] dc01.cafebrasil.local.', sys: true },
    { name: 'dc01', type: 'A', data: '192.168.10.5' },
    { name: 'fs01', type: 'A', data: '192.168.10.6' },
    { name: 'pc-ana', type: 'A', data: '192.168.10.101' },
    { name: 'pc-joao', type: 'A', data: '192.168.10.102' },
    { name: 'pc-maria', type: 'A', data: '192.168.10.103' },
    { name: 'impressora-fin', type: 'A', data: '192.168.10.60' },
  ];
  d.events = [];
  return d;
}

/** Senha de cada conta do laboratório (o "papel colado no monitor" do professor). */
export const passwordHint = (sam) => (sam === 'svc.backup' ? 'Bkp#Servico2024' : sam === 'teste' ? 'Teste@123' : LAB_PASSWORD);
