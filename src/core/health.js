// "Relatório de saúde do AD": os problemas que um auditor ou um ataque encontrariam primeiro.
import { DAYMS } from './directory.js';

export const INACTIVE_DAYS = 90;

export function analyze(d) {
  const out = [];
  const add = (sev, id, title, detail, fix, objs = []) => out.push({ sev, id, title, detail, fix, objs });
  const people = d.all('user').filter((u) => !u.builtin);
  const da = d.find('Domain Admins', ['group']);
  const daMembers = da ? d.membersOf(da, true).filter((m) => m.type === 'user') : [];

  const extraAdmins = daMembers.filter((u) => u.attrs.sam !== 'Administrator');
  if (extraAdmins.length) add('erro', 'domain-admins', 'Contas comuns no grupo Domain Admins', `${extraAdmins.map((u) => u.attrs.sam).join(', ')} ${extraAdmins.length > 1 ? 'têm' : 'tem'} poder total sobre o domínio inteiro. Se a senha vazar (ou o PC for infectado), o atacante vira dono da empresa.`, 'Tire do Domain Admins (Properties › Member Of › Remove). Quem precisa administrar usa uma conta separada (ex.: adm.bruno), só para tarefas de TI.', extraAdmins);

  const guest = d.find('Guest', ['user']);
  if (guest?.attrs.enabled) add('erro', 'guest', 'Conta Guest (convidado) habilitada', 'A conta Guest não tem senha. Qualquer pessoa na rede pode usá-la para entrar e listar o domínio.', 'Clique com o botão direito em Users › Guest › Disable Account.', [guest]);

  const pol = d.pwPolicy();
  if (pol.lockoutThreshold === 0) add('erro', 'lockout', 'Sem bloqueio de conta por tentativas', 'Account lockout threshold = 0: um atacante pode testar milhões de senhas sem a conta nunca ser bloqueada (ataque de força bruta / password spraying).', 'Default Domain Policy › Account Lockout Policy › threshold entre 5 e 10.');
  if (pol.minLength < 10 || !pol.complexity) add('aviso', 'pwlen', 'Política de senha fraca', `Tamanho mínimo ${pol.minLength}${pol.complexity ? '' : ', sem complexidade'}. Senhas curtas caem rápido.`, 'Default Domain Policy › Password Policy: mínimo 10+ caracteres e complexidade ligada.');

  const never = people.filter((u) => u.attrs.neverExpires && u.attrs.enabled && !/^svc\./.test(u.attrs.sam));
  if (never.length) add('aviso', 'never-expires', 'Senha que nunca expira em conta de pessoa', `${never.map((u) => u.attrs.sam).join(', ')}: a senha fica a mesma para sempre.`, 'Properties › Account › desmarque "Password never expires". (Exceção aceitável: contas de serviço documentadas.)', never);

  const inactive = d.all().filter((o) => (o.type === 'user' || o.type === 'computer') && !o.builtin && o.attrs.enabled && o.attrs.lastLogon && d.clock - o.attrs.lastLogon > INACTIVE_DAYS * DAYMS);
  if (inactive.length) add('aviso', 'inactive', `Contas habilitadas sem uso há mais de ${INACTIVE_DAYS} dias`, `${inactive.map((o) => `${o.name} (${Math.floor((d.clock - o.attrs.lastLogon) / DAYMS)} dias)`).join(', ')}. Contas esquecidas são porta de entrada: ninguém percebe quando alguém as usa.`, 'Desabilite (e depois de um tempo apague). Use Search-ADAccount -AccountInactive para achar.', inactive);

  const users = d.find('Users', ['container']) ?? d.all('container').find((c) => c.name === 'Users');
  const comps = d.all('container').find((c) => c.name === 'Computers');
  const lostU = people.filter((u) => u.parent === users?.guid);
  const lostC = d.all('computer').filter((c) => c.parent === comps?.guid);
  if (lostU.length || lostC.length) add('aviso', 'default-containers', 'Objetos esquecidos nos containers padrão', `${[...lostU, ...lostC].map((o) => o.name).join(', ')} ${lostU.length + lostC.length > 1 ? 'estão' : 'está'} em Users/Computers. Containers não recebem GPO: essas contas ficam sem as políticas da empresa.`, 'Mova cada objeto para a OU certa (botão direito › Move...).', [...lostU, ...lostC]);

  const linked = new Set(d.links.map((l) => l.gpo));
  const unlinked = Object.values(d.gpos).filter((g) => !linked.has(g.guid));
  if (unlinked.length) add('dica', 'unlinked-gpo', 'GPO sem vínculo', `${unlinked.map((g) => g.name).join(', ')}: não se aplica a ninguém. Só confunde quem administra.`, 'Vincule onde deve valer, ou apague (Group Policy Objects › botão direito › Delete).');

  const disabledInGroups = people.filter((u) => !u.attrs.enabled && d.groupsOf(u).some((g) => g.name !== 'Domain Users'));
  if (disabledInGroups.length) add('dica', 'disabled-groups', 'Contas desabilitadas ainda dentro de grupos', `${disabledInGroups.map((u) => u.attrs.sam).join(', ')}: se alguém reabilitar a conta, ela volta com todos os acessos.`, 'No desligamento, tire a conta dos grupos (Member Of › Remove).', disabledInGroups);

  const score = Math.max(0, 100 - out.reduce((s, f) => s + ({ erro: 20, aviso: 8, dica: 3 }[f.sev]), 0));
  return { findings: out, score };
}
