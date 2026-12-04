// O "Active Directory" simulado: objetos (OUs, usuários, grupos, computadores), GPOs,
// política de senha, logon, compartilhamentos com permissões NTFS e DNS.

export class AdError extends Error {
  constructor(message, hint, code = 'ADError') { super(message); this.hint = hint; this.code = code; }
}
const fail = (msg, hint, code) => { throw new AdError(msg, hint, code); };

export const WELL_KNOWN = {
  AUTH: { guid: 'wk-auth', name: 'Authenticated Users' },
  EVERYONE: { guid: 'wk-everyone', name: 'Everyone' },
};
const DAY = 86400000;

let seq = 0;
const newGuid = (seed) => {
  seq++;
  const h = (n) => ((seed.length * 2654435761 + n * 40503 + seq * 97) >>> 0).toString(16).padStart(8, '0');
  return `${h(1)}-${h(2).slice(0, 4)}-${h(3).slice(0, 4)}-${h(4).slice(0, 4)}-${h(5)}${h(6).slice(0, 4)}`;
};

export const SETTINGS = {
  // configurações de computador
  usbBlock: { part: 'computer', label: 'All Removable Storage classes: Deny all access', path: 'Policies › Administrative Templates › System › Removable Storage Access', kind: 'bool', key: 'HKLM\\Software\\Policies\\Microsoft\\Windows\\RemovableStorageDevices', value: 'Deny_All' },
  screenLock: { part: 'computer', label: 'Interactive logon: Machine inactivity limit', path: 'Policies › Windows Settings › Security Settings › Local Policies › Security Options', kind: 'number', unit: 'segundos', key: 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System', value: 'InactivityTimeoutSecs' },
  localAdmins: { part: 'computer', label: 'Local Users and Groups: Administrators (built-in) — Add member', path: 'Preferences › Control Panel Settings › Local Users and Groups', kind: 'text', placeholder: 'CAFEBRASIL\\Grupo' },
  passwordPolicy: { part: 'computer', label: 'Account Policies: Password / Account Lockout Policy', path: 'Policies › Windows Settings › Security Settings › Account Policies', kind: 'pwpolicy' },
  // configurações de usuário
  noControlPanel: { part: 'user', label: 'Prohibit access to Control Panel and PC settings', path: 'Policies › Administrative Templates › Control Panel', kind: 'bool', key: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer', value: 'NoControlPanel' },
  noCmd: { part: 'user', label: 'Prevent access to the command prompt', path: 'Policies › Administrative Templates › System', kind: 'bool', key: 'HKCU\\Software\\Policies\\Microsoft\\Windows\\System', value: 'DisableCMD' },
  wallpaper: { part: 'user', label: 'Desktop Wallpaper', path: 'Policies › Administrative Templates › Desktop › Desktop', kind: 'text', placeholder: '\\\\FS01\\Publico\\papel-de-parede.jpg', key: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System', value: 'Wallpaper' },
  driveMaps: { part: 'user', label: 'Drive Maps', path: 'Preferences › Windows Settings › Drive Maps', kind: 'drives' },
  printers: { part: 'user', label: 'Printers (Shared Printer)', path: 'Preferences › Control Panel Settings › Printers', kind: 'printers' },
};

export const DEFAULT_PWPOLICY = { minLength: 7, complexity: true, maxAgeDays: 42, historyCount: 24, lockoutThreshold: 0, lockoutMinutes: 30 };

export class Directory {
  constructor() {
    this.domain = { dns: 'cafebrasil.local', netbios: 'CAFEBRASIL', dn: 'DC=cafebrasil,DC=local' };
    this.objects = {};
    this.gpos = {};
    this.links = []; // { gpo, target ('domain' | guid da OU), enabled, enforced, order }
    this.shares = {};
    this.dns = { 'cafebrasil.local': [] };
    this.events = [];
    this.clock = Date.UTC(2026, 11, 4, 12, 0, 0);
  }

  toJSON() { return { domain: this.domain, objects: this.objects, gpos: this.gpos, links: this.links, shares: this.shares, dns: this.dns, events: this.events.slice(-400), clock: this.clock }; }
  static fromJSON(o) { const d = new Directory(); Object.assign(d, structuredClone(o)); return d; }
  clone() { return Directory.fromJSON(this.toJSON()); }

  // ------------------------------------------------------------ árvore e nomes
  all(type) { return Object.values(this.objects).filter((o) => !type || o.type === type); }
  get(guid) { return this.objects[guid]; }
  children(parent) { return this.all().filter((o) => o.parent === parent).sort((a, b) => (rank(a) - rank(b)) || a.name.localeCompare(b.name)); }
  dn(o) {
    if (!o) return this.domain.dn;
    if (typeof o === 'string') o = this.get(o);
    const parts = [];
    let cur = o;
    while (cur) { parts.push(`${cur.type === 'ou' ? 'OU' : 'CN'}=${cur.name}`); cur = cur.parent ? this.get(cur.parent) : null; }
    return `${parts.join(',')},${this.domain.dn}`;
  }
  /** "cafebrasil.local/CafeBrasil/Usuarios/Financeiro" */
  canonical(o) {
    const parts = [];
    let cur = typeof o === 'string' ? this.get(o) : o;
    while (cur) { parts.unshift(cur.name); cur = cur.parent ? this.get(cur.parent) : null; }
    return [this.domain.dns, ...parts].join('/');
  }
  isContainer(o) { return ['ou', 'container', 'builtin'].includes(o?.type); }

  /** Acha um container/OU pelo DN, pelo caminho canônico ou pelo nome único. */
  findContainer(ref) {
    if (ref == null || ref === '' || ref === 'domain' || norm(ref) === norm(this.domain.dn) || norm(ref) === norm(this.domain.dns)) return null;
    const r = String(ref).trim();
    const byDn = this.all().find((o) => this.isContainer(o) && norm(this.dn(o)) === norm(r));
    if (byDn) return byDn;
    const byCanon = this.all().find((o) => this.isContainer(o) && norm(this.canonical(o)) === norm(r.replace(/\\/g, '/')));
    if (byCanon) return byCanon;
    const byName = this.all().filter((o) => this.isContainer(o) && norm(o.name) === norm(r));
    if (byName.length === 1) return byName[0];
    if (byName.length > 1) fail(`Mais de uma OU chamada "${r}".`, `Use o caminho completo (DN), ex.: ${this.dn(byName[0])}`);
    fail(`Directory object not found: "${r}"`, 'Confira o nome/caminho da OU. Exemplo de DN: OU=Financeiro,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local', 'ADIdentityNotFoundException');
  }
  containerExists(ref) { try { this.findContainer(ref); return true; } catch { return false; } }

  /** Acha usuário/grupo/computador/OU por sAMAccountName, nome, DN ou GUID. */
  find(ref, types) {
    if (ref && typeof ref === 'object') return ref;
    const r = String(ref ?? '').trim().replace(/^CAFEBRASIL\\/i, '');
    const ok = (o) => !types || types.includes(o.type);
    const list = this.all().filter(ok);
    return list.find((o) => o.guid === r) ?? list.find((o) => o.attrs.sam && norm(o.attrs.sam) === norm(r)) ?? list.find((o) => o.type === 'computer' && norm(o.attrs.sam) === norm(`${r}$`))
      ?? list.find((o) => norm(this.dn(o)) === norm(r)) ?? list.find((o) => norm(o.name) === norm(r)) ?? list.find((o) => o.attrs.upn && norm(o.attrs.upn) === norm(r)) ?? null;
  }
  must(ref, types, what = 'objeto') {
    const o = this.find(ref, types);
    if (!o) fail(`Cannot find an object with identity: '${ref}' under: '${this.domain.dn}'.`, `O ${what} "${ref}" não existe. Confira o nome de logon (sAMAccountName).`, 'ADIdentityNotFoundException');
    return o;
  }

  // ------------------------------------------------------------ criação
  add(type, name, parentGuid, attrs = {}, extra = {}) {
    if (!name || /[,+"\\<>;=]/.test(name)) fail(`The name provided is not a properly formed name: "${name}"`, 'Nomes não podem conter , + " \\ < > ; =');
    if (this.all().some((o) => o.parent === parentGuid && norm(o.name) === norm(name))) fail(`An attempt was made to add an object to the directory with a name that is already in use`, `Já existe "${name}" neste local.`, 'ADException');
    if (attrs.sam) {
      if (attrs.sam.length > 20 && type !== 'computer') fail('The sAMAccountName is too long (max 20 characters)', 'O nome de logon antigo (pré-Windows 2000) tem no máximo 20 caracteres.');
      if (this.all().some((o) => o.attrs.sam && norm(o.attrs.sam) === norm(attrs.sam))) fail(`The specified account already exists`, `Já existe uma conta com o logon "${attrs.sam}".`, 'ADIdentityAlreadyExistsException');
    }
    const o = { guid: newGuid(name + type), type, name, parent: parentGuid ?? null, attrs: { description: '', ...attrs }, created: this.clock, ...extra };
    this.objects[o.guid] = o;
    return o;
  }

  addOU(name, parentRef, { protect = true, description = '' } = {}) {
    const parent = this.findContainer(parentRef);
    if (parent && parent.type !== 'ou' && parent.type !== 'container') fail('OU só pode ficar dentro do domínio ou de outra OU.');
    return this.add('ou', name, parent?.guid ?? null, { description, protected: protect, blockInheritance: false });
  }

  addUser({ name, sam, given = '', surname = '', path, password, enabled = true, mustChange = false, neverExpires = false, cannotChange = false, ...rest }) {
    const parent = this.findContainer(path ?? 'CN=Users,' + this.domain.dn);
    if (!sam) fail('SamAccountName is required', 'Informe o nome de logon (ex.: ana.souza).');
    if (password != null) this.checkPassword(password, sam);
    const u = this.add('user', name, parent?.guid ?? null, {
      sam, upn: `${sam}@${this.domain.dns}`, given, surname, displayName: name, title: '', department: '', office: '', mail: '', manager: null,
      password: password ?? null, enabled: password == null ? false : enabled, lockedOut: false, badPwd: 0, mustChange, neverExpires, cannotChange,
      pwdLastSet: mustChange ? 0 : this.clock, lastLogon: null, accountExpires: null, ...rest,
    });
    const du = this.find('Domain Users', ['group']);
    if (du) du.attrs.members.push(u.guid);
    return u;
  }

  addGroup({ name, sam = name, scope = 'Global', category = 'Security', path, description = '' }) {
    if (!['Global', 'DomainLocal', 'Universal'].includes(scope)) fail(`Cannot convert value "${scope}" to type GroupScope`, 'Escopos válidos: Global, DomainLocal, Universal.');
    if (!['Security', 'Distribution'].includes(category)) fail(`Cannot convert value "${category}" to type GroupCategory`, 'Tipos válidos: Security, Distribution.');
    const parent = this.findContainer(path ?? 'CN=Users,' + this.domain.dn);
    return this.add('group', name, parent?.guid ?? null, { sam, scope, category, description, members: [] });
  }

  addComputer({ name, path, os = 'Windows 11 Pro', enabled = true, lastLogon = null }) {
    const parent = this.findContainer(path ?? 'CN=Computers,' + this.domain.dn);
    return this.add('computer', name.toUpperCase(), parent?.guid ?? null, { sam: `${name.toUpperCase()}$`, os, enabled, lastLogon, dnsHostName: `${name.toLowerCase()}.${this.domain.dns}` });
  }

  move(ref, targetRef) {
    const o = typeof ref === 'object' ? ref : (this.find(ref) ?? this.findContainer(ref));
    if (!o) fail(`Cannot find an object with identity: '${ref}'`, 'Objeto não encontrado.', 'ADIdentityNotFoundException');
    const t = this.findContainer(targetRef);
    if (o.builtin) fail('Access is denied', 'Objetos internos do sistema não podem ser movidos.', 'UnauthorizedAccessException');
    let cur = t;
    while (cur) { if (cur.guid === o.guid) fail('Não dá para mover uma OU para dentro dela mesma.'); cur = cur.parent ? this.get(cur.parent) : null; }
    if (this.all().some((x) => x.parent === (t?.guid ?? null) && x.guid !== o.guid && norm(x.name) === norm(o.name))) fail('An attempt was made to add an object to the directory with a name that is already in use', `Já existe "${o.name}" no destino.`);
    o.parent = t?.guid ?? null;
    return o;
  }

  remove(ref, { recursive = false } = {}) {
    const o = typeof ref === 'object' ? ref : (this.find(ref) ?? this.findContainer(ref));
    if (!o) fail(`Cannot find an object with identity: '${ref}'`, 'Objeto não encontrado.', 'ADIdentityNotFoundException');
    if (o.builtin) fail('Access is denied', 'Objetos internos do sistema (Administrator, Domain Admins…) não podem ser apagados.', 'UnauthorizedAccessException');
    if (o.type === 'ou' && o.attrs.protected) fail('Access is denied', 'A OU está protegida contra exclusão acidental (Protect object from accidental deletion). Desmarque essa opção nas propriedades da OU antes de apagar.', 'UnauthorizedAccessException');
    const kids = this.all().filter((x) => x.parent === o.guid);
    if (kids.length && !recursive) fail('The directory service can perform the requested operation only on a leaf object', `A OU "${o.name}" não está vazia (${kids.length} objeto(s)). Mova ou apague o conteúdo antes.`, 'ADException');
    for (const k of kids) this.remove(k, { recursive: true });
    for (const g of this.all('group')) g.attrs.members = g.attrs.members.filter((m) => m !== o.guid);
    this.links = this.links.filter((l) => l.target !== o.guid);
    for (const gpo of Object.values(this.gpos)) gpo.filter = gpo.filter.filter((f) => f !== o.guid);
    delete this.objects[o.guid];
  }

  // ------------------------------------------------------------ grupos
  /** Regras de aninhamento por escopo (como no AD real). */
  canNest(group, member) {
    const s = group.attrs.scope;
    if (member.type === 'group') {
      const ms = member.attrs.scope;
      if (s === 'Global' && ms !== 'Global') return `Um grupo Global só pode conter usuários, computadores e outros grupos Global. "${member.name}" é ${ms}.`;
      if (s === 'Universal' && ms === 'DomainLocal') return `Um grupo Universal não pode conter grupos Domain Local ("${member.name}").`;
      if (member.guid === group.guid) return 'Um grupo não pode ser membro dele mesmo.';
      if (this.groupsOf(group, true).some((g) => g.guid === member.guid)) return `Isso criaria um ciclo: "${group.name}" já está dentro de "${member.name}".`;
    }
    return null;
  }
  member(groupRef, memberRef, quiet = false) {
    const g = this.must(groupRef, ['group'], 'grupo');
    const m = typeof memberRef === 'object' ? memberRef : this.must(memberRef, ['user', 'group', 'computer'], 'membro');
    const why = this.canNest(g, m);
    if (why) fail('The specified account name is not a member of the group / nesting not allowed for this group scope', why, 'ADException');
    if (!g.attrs.members.includes(m.guid)) g.attrs.members.push(m.guid);
    else if (!quiet) return false;
    return true;
  }
  unmember(groupRef, memberRef) {
    const g = this.must(groupRef, ['group'], 'grupo');
    const m = typeof memberRef === 'object' ? memberRef : this.must(memberRef, ['user', 'group', 'computer'], 'membro');
    g.attrs.members = g.attrs.members.filter((x) => x !== m.guid);
  }
  /** Grupos de que o objeto é membro (direto ou, com recursive, também por aninhamento). */
  groupsOf(obj, recursive = false) {
    const direct = this.all('group').filter((g) => g.attrs.members.includes(obj.guid));
    if (!recursive) return direct;
    const seen = new Map();
    const walk = (o) => { for (const g of this.all('group').filter((x) => x.attrs.members.includes(o.guid))) if (!seen.has(g.guid)) { seen.set(g.guid, g); walk(g); } };
    walk(obj);
    return [...seen.values()];
  }
  membersOf(groupRef, recursive = false) {
    const g = this.must(groupRef, ['group'], 'grupo');
    const out = new Map();
    const walk = (grp) => { for (const id of grp.attrs.members) { const m = this.get(id); if (!m) continue; if (m.type === 'group' && recursive) walk(m); else out.set(m.guid, m); } };
    walk(g);
    return [...out.values()];
  }
  /** Token de segurança: o próprio objeto + todos os grupos (aninhados) + bem-conhecidos. */
  token(obj) {
    const ids = new Set([obj.guid, ...this.groupsOf(obj, true).map((g) => g.guid), WELL_KNOWN.EVERYONE.guid]);
    if (obj.type === 'user' || obj.type === 'computer') ids.add(WELL_KNOWN.AUTH.guid);
    return ids;
  }
  principalName(guid) {
    if (guid === WELL_KNOWN.AUTH.guid) return WELL_KNOWN.AUTH.name;
    if (guid === WELL_KNOWN.EVERYONE.guid) return WELL_KNOWN.EVERYONE.name;
    const o = this.get(guid);
    return o ? `${this.domain.netbios}\\${o.attrs.sam?.replace(/\$$/, '') ?? o.name}` : '(desconhecido)';
  }
  resolvePrincipal(ref) {
    const r = String(ref).replace(/^CAFEBRASIL\\/i, '').trim();
    if (/^authenticated users$/i.test(r)) return WELL_KNOWN.AUTH.guid;
    if (/^everyone$|^todos$/i.test(r)) return WELL_KNOWN.EVERYONE.guid;
    return this.must(r, ['user', 'group', 'computer'], 'usuário/grupo').guid;
  }

  // ------------------------------------------------------------ senhas
  pwPolicy() {
    // vale a política das GPOs ligadas no DOMÍNIO (como no AD real); a de maior precedência vence
    const links = this.links.filter((l) => l.target === 'domain' && l.enabled).sort((a, b) => b.order - a.order);
    let pol = { ...DEFAULT_PWPOLICY };
    for (const l of links) {
      const g = this.gpos[l.gpo];
      if (g && g.status !== 'disabled' && g.status !== 'computer-disabled' && g.settings.computer.passwordPolicy) pol = { ...pol, ...g.settings.computer.passwordPolicy };
    }
    return pol;
  }
  checkPassword(pw, sam = '') {
    const p = this.pwPolicy();
    if (pw.length < p.minLength) fail('The password does not meet the length, complexity, or history requirement of the domain.', `A senha precisa ter pelo menos ${p.minLength} caracteres.`, 'ADPasswordComplexityException');
    if (p.complexity) {
      const cats = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((r) => r.test(pw)).length;
      if (cats < 3) fail('The password does not meet the length, complexity, or history requirement of the domain.', 'Com complexidade ligada, a senha precisa ter 3 destes 4: minúscula, MAIÚSCULA, número, símbolo.', 'ADPasswordComplexityException');
      if (sam && sam.length >= 3 && pw.toLowerCase().includes(sam.toLowerCase().split('.')[0])) fail('The password does not meet the length, complexity, or history requirement of the domain.', 'A senha não pode conter o nome do usuário.', 'ADPasswordComplexityException');
    }
  }
  setPassword(ref, pw, { mustChange = null } = {}) {
    const u = this.must(ref, ['user'], 'usuário');
    this.checkPassword(pw, u.attrs.sam);
    u.attrs.password = pw;
    u.attrs.pwdLastSet = mustChange ? 0 : this.clock;
    if (mustChange != null) u.attrs.mustChange = mustChange;
    if (mustChange) u.attrs.pwdLastSet = 0;
    return u;
  }
  unlock(ref) { const u = this.must(ref, ['user'], 'usuário'); u.attrs.lockedOut = false; u.attrs.badPwd = 0; return u; }

  // ------------------------------------------------------------ GPO
  newGPO(name, { comment = '' } = {}) {
    if (Object.values(this.gpos).some((g) => norm(g.name) === norm(name))) fail(`A GPO with the name "${name}" already exists in the domain.`, 'Já existe uma GPO com esse nome.');
    const g = { guid: `{${newGuid(name).toUpperCase()}}`, name, status: 'enabled', comment, settings: { computer: {}, user: {} }, filter: [WELL_KNOWN.AUTH.guid], created: this.clock };
    this.gpos[g.guid] = g;
    return g;
  }
  gpo(ref) {
    const g = Object.values(this.gpos).find((x) => norm(x.name) === norm(ref) || x.guid === ref);
    if (!g) fail(`GPO "${ref}" was not found in the ${this.domain.dns} domain.`, 'Confira o nome da GPO (Group Policy Management › Group Policy Objects).', 'ArgumentException');
    return g;
  }
  linkTarget(ref) { const c = this.findContainer(ref); if (c && c.type !== 'ou') fail('GPOs só podem ser vinculadas ao domínio ou a OUs (não a containers como "Users" ou "Computers").', 'Mova os objetos para uma OU e vincule a GPO lá. Containers padrão não recebem GPO!'); return c?.guid ?? 'domain'; }
  link(gpoRef, targetRef, { enabled = true, enforced = false } = {}) {
    const g = this.gpo(gpoRef);
    const target = this.linkTarget(targetRef);
    if (this.links.some((l) => l.gpo === g.guid && l.target === target)) fail('The GPO is already linked to this location.', 'Essa GPO já está vinculada aqui.');
    const order = this.links.filter((l) => l.target === target).length + 1;
    const l = { gpo: g.guid, target, enabled, enforced, order };
    this.links.push(l);
    return l;
  }
  getLink(gpoRef, targetRef) {
    const g = this.gpo(gpoRef); const t = this.linkTarget(targetRef);
    const l = this.links.find((x) => x.gpo === g.guid && x.target === t);
    if (!l) fail(`The GPO "${g.name}" is not linked to this location.`, 'Vincule a GPO antes (New-GPLink / "Link an Existing GPO").');
    return l;
  }
  unlink(gpoRef, targetRef) {
    const l = this.getLink(gpoRef, targetRef);
    this.links = this.links.filter((x) => x !== l);
    this.links.filter((x) => x.target === l.target).sort((a, b) => a.order - b.order).forEach((x, i) => { x.order = i + 1; });
  }
  setLinkOrder(gpoRef, targetRef, order) {
    const l = this.getLink(gpoRef, targetRef);
    const list = this.links.filter((x) => x.target === l.target && x !== l).sort((a, b) => a.order - b.order);
    list.splice(Math.max(0, Math.min(order - 1, list.length)), 0, l);
    list.forEach((x, i) => { x.order = i + 1; });
  }
  removeGPO(ref) {
    const g = this.gpo(ref);
    if (g.builtin) fail('Access is denied', 'A Default Domain Policy não deve ser apagada.');
    this.links = this.links.filter((l) => l.gpo !== g.guid);
    delete this.gpos[g.guid];
  }
  setBlock(targetRef, blocked) { const c = this.findContainer(targetRef); if (!c || c.type !== 'ou') fail('Block Inheritance só existe em OUs.'); c.attrs.blockInheritance = !!blocked; }

  /** Caminho de containers do domínio até o objeto (raiz primeiro). */
  pathOf(obj) {
    const p = [];
    let cur = obj.parent ? this.get(obj.parent) : null;
    while (cur) { p.unshift(cur); cur = cur.parent ? this.get(cur.parent) : null; }
    return p;
  }

  /**
   * Quais GPOs se aplicam ao objeto (usuário → parte de usuário; computador → parte de computador)
   * e por quê. Regras: Domínio → OUs (pai → filho), a última aplicada vence; Block Inheritance
   * corta o que vem de cima (exceto Enforced); Enforced vence tudo; filtro de segurança; status.
   */
  rsop(obj) {
    const part = obj.type === 'computer' ? 'computer' : 'user';
    const levels = [{ id: 'domain', name: this.domain.dns, depth: 0 }, ...this.pathOf(obj).map((c, i) => ({ id: c.guid, name: c.name, depth: i + 1, ou: c }))];
    let chain = [];
    const denied = [];
    for (const lv of levels) {
      if (lv.ou && lv.ou.type !== 'ou') continue; // containers (Users/Computers) não recebem GPO
      if (lv.ou?.attrs.blockInheritance) {
        for (const c of chain.filter((x) => !x.enforced)) denied.push({ gpo: c.gpo, reason: `Block Inheritance na OU "${lv.name}"`, level: c.level });
        chain = chain.filter((x) => x.enforced);
      }
      const ls = this.links.filter((l) => l.target === lv.id).sort((a, b) => b.order - a.order);
      for (const l of ls) {
        const g = this.gpos[l.gpo];
        if (!g) continue;
        if (!l.enabled) { denied.push({ gpo: g, reason: 'Link desabilitado (Link Enabled desmarcado)', level: lv.name }); continue; }
        chain.push({ gpo: g, enforced: l.enforced, depth: lv.depth, level: lv.name, order: l.order });
      }
    }
    const tok = this.token(obj);
    const applied = [];
    const ordered = [...chain.filter((c) => !c.enforced), ...chain.filter((c) => c.enforced).sort((a, b) => b.depth - a.depth)];
    for (const c of ordered) {
      const g = c.gpo;
      if (g.status === 'disabled' || g.status === `${part}-disabled`) { denied.push({ gpo: g, reason: `A parte de ${part === 'user' ? 'usuário' : 'computador'} da GPO está desabilitada (GPO Status)`, level: c.level }); continue; }
      if (!g.filter.some((f) => tok.has(f))) { denied.push({ gpo: g, reason: `Filtro de segurança: ${part === 'user' ? 'o usuário' : 'o computador'} não está em ${g.filter.map((f) => this.principalName(f)).join(', ') || '(ninguém)'}`, level: c.level }); continue; }
      applied.push(c);
    }
    // junta as configurações: a última aplicada vence (drive maps: por letra)
    const eff = {};
    const from = {};
    for (const c of applied) {
      const s = c.gpo.settings[part];
      for (const [k, v] of Object.entries(s)) {
        if (k === 'driveMaps') {
          eff.driveMaps ??= {};
          for (const d of v) {
            if (d.targetGroup && !tok.has(this.find(d.targetGroup, ['group'])?.guid)) continue;
            eff.driveMaps[d.letter.toUpperCase()] = { ...d, gpo: c.gpo.name };
          }
        } else if (k === 'printers') {
          eff.printers ??= {};
          for (const p of v) { if (p.targetGroup && !tok.has(this.find(p.targetGroup, ['group'])?.guid)) continue; eff.printers[p.path.toLowerCase()] = { ...p, gpo: c.gpo.name }; }
        } else if (k !== 'passwordPolicy') { eff[k] = v; from[k] = c.gpo.name; }
      }
    }
    return { part, applied, denied, settings: eff, from };
  }

  // ------------------------------------------------------------ logon
  event(id, msg, extra = {}) { this.events.push({ id, t: this.clock, msg, ...extra }); if (this.events.length > 600) this.events.splice(0, 100); }

  /** Simula Ctrl+Alt+Del: usuário + senha numa estação. Devolve { ok, message, steps, user?, rsop? } */
  logon(userRef, computerRef, password, { newPassword = null } = {}) {
    const steps = [];
    const st = (ok, title, detail = '') => steps.push({ ok, title, detail });
    const res = (ok, message, extra = {}) => ({ ok, message, steps, ...extra });
    const pc = this.find(computerRef, ['computer']);
    if (!pc) return res(false, 'Estação não encontrada.');
    if (!pc.attrs.enabled) { st(false, 'Conta do computador desabilitada', `A conta de computador ${pc.name} está desabilitada no AD. Sem ela, a estação não consegue falar com o domínio.`); return res(false, 'A relação de confiança entre esta estação de trabalho e o domínio primário falhou.'); }
    st(true, `${pc.name} contatou o controlador de domínio (DC01)`, 'Kerberos: a estação pede ao DC a autenticação do usuário.');
    const u = this.find(userRef, ['user']);
    if (!u) { st(false, 'Usuário não existe', `Não há conta "${userRef}" no domínio.`); this.event(4625, `Falha de logon: conta inexistente ${userRef} em ${pc.name}`, { user: userRef, pc: pc.name }); return res(false, 'O nome de usuário ou a senha está incorreto.'); }
    const pol = this.pwPolicy();
    if (u.attrs.lockedOut) { st(false, 'Conta bloqueada', `A conta foi bloqueada depois de ${pol.lockoutThreshold} senhas erradas. Um administrador precisa desbloquear (ou esperar ${pol.lockoutMinutes} min).`); this.event(4625, `Falha de logon (conta bloqueada): ${u.attrs.sam} em ${pc.name}`, { user: u.attrs.sam, pc: pc.name }); return res(false, 'A conta referenciada está bloqueada e não pode ser usada.'); }
    if (!u.attrs.enabled) { st(false, 'Conta desabilitada', 'Um administrador desabilitou esta conta (comum em desligamentos e férias).'); this.event(4625, `Falha de logon (conta desabilitada): ${u.attrs.sam}`, { user: u.attrs.sam, pc: pc.name }); return res(false, 'Sua conta foi desabilitada. Consulte o administrador do sistema.'); }
    if (u.attrs.accountExpires && u.attrs.accountExpires < this.clock) { st(false, 'Conta expirada', 'A data de expiração da conta já passou (Account expires).'); return res(false, 'Sua conta expirou. Consulte o administrador do sistema.'); }
    if (password !== u.attrs.password) {
      u.attrs.badPwd = (u.attrs.badPwd ?? 0) + 1;
      if (pol.lockoutThreshold > 0 && u.attrs.badPwd >= pol.lockoutThreshold) {
        u.attrs.lockedOut = true;
        st(false, 'Senha incorreta: conta BLOQUEADA', `Foi a ${u.attrs.badPwd}ª senha errada seguida. Pela política do domínio (Account lockout threshold = ${pol.lockoutThreshold}), a conta foi bloqueada.`);
        this.event(4740, `Conta bloqueada: ${u.attrs.sam} (origem ${pc.name})`, { user: u.attrs.sam, pc: pc.name });
        return res(false, 'A conta referenciada está bloqueada e não pode ser usada.');
      }
      st(false, 'Senha incorreta', pol.lockoutThreshold > 0 ? `Tentativas erradas seguidas: ${u.attrs.badPwd} de ${pol.lockoutThreshold} (no limite, a conta é bloqueada).` : 'O domínio não bloqueia por tentativas (Account lockout threshold = 0): um atacante pode tentar senhas à vontade.');
      this.event(4625, `Falha de logon (senha incorreta): ${u.attrs.sam} em ${pc.name}`, { user: u.attrs.sam, pc: pc.name });
      return res(false, 'O nome de usuário ou a senha está incorreto.');
    }
    const expired = !u.attrs.neverExpires && pol.maxAgeDays > 0 && u.attrs.pwdLastSet && (this.clock - u.attrs.pwdLastSet) > pol.maxAgeDays * DAY;
    if (u.attrs.mustChange || u.attrs.pwdLastSet === 0 || expired) {
      if (!newPassword) { st(null, 'Precisa trocar a senha', u.attrs.mustChange || u.attrs.pwdLastSet === 0 ? 'A conta está marcada com "User must change password at next logon".' : `A senha tem mais de ${pol.maxAgeDays} dias (Maximum password age).`); return res(false, 'A senha do usuário deve ser alterada antes de entrar.', { needChange: true }); }
      try { this.setPassword(u, newPassword, { mustChange: false }); } catch (e) { st(false, 'A nova senha não atende à política', e.hint ?? e.message); return res(false, 'Não foi possível atualizar a senha. A senha fornecida não atende aos requisitos.', { needChange: true }); }
      st(true, 'Senha alterada', 'A nova senha atende à política do domínio.');
    }
    u.attrs.badPwd = 0;
    u.attrs.lastLogon = this.clock;
    pc.attrs.lastLogon = this.clock;
    st(true, 'Autenticado', `Bem-vindo(a), ${u.name}.`);
    this.event(4624, `Logon com sucesso: ${u.attrs.sam} em ${pc.name}`, { user: u.attrs.sam, pc: pc.name });
    const ru = this.rsop(u), rc = this.rsop(pc);
    st(true, 'Políticas de grupo aplicadas', `Computador: ${rc.applied.map((a) => a.gpo.name).join(', ') || '(nenhuma)'} · Usuário: ${ru.applied.map((a) => a.gpo.name).join(', ') || '(nenhuma)'}`);
    return res(true, 'Logon realizado.', { user: u, computer: pc, rsopUser: ru, rsopComputer: rc });
  }

  // ------------------------------------------------------------ compartilhamentos (FS01)
  addShare(name, path, perms = []) {
    if (this.shares[name.toLowerCase()]) fail(`The name has already been shared.`, `Já existe o compartilhamento "${name}".`);
    this.shares[name.toLowerCase()] = { name, path, share: perms, ntfs: [{ principal: this.find('Administrators', ['group'])?.guid, rights: 'F', type: 'Allow' }].filter((x) => x.principal) };
    return this.shares[name.toLowerCase()];
  }
  share(ref) {
    const r = String(ref).replace(/^\\\\FS01\\/i, '').toLowerCase();
    const s = this.shares[r] ?? Object.values(this.shares).find((x) => x.path.toLowerCase() === String(ref).toLowerCase());
    if (!s) fail(`No MSFT_SMBShare objects found with property 'Name' equal to '${ref}'.`, 'Esse compartilhamento não existe em FS01.');
    return s;
  }
  /** Acesso efetivo: share E NTFS precisam permitir; Deny vence Allow; vale o mais restritivo. */
  access(userRef, shareRef, op = 'read') {
    const u = this.must(userRef, ['user'], 'usuário');
    const s = this.share(shareRef);
    const tok = this.token(u);
    const need = op === 'write' ? 2 : 1;
    const lvl = { Read: 1, Change: 2, Full: 3, R: 1, RX: 1, M: 2, W: 2, F: 3 };
    // simplificação didática: qualquer Deny que pegue um grupo do usuário bloqueia o acesso
    const evalList = (list) => {
      const hits = list.filter((a) => tok.has(a.principal));
      const deny = hits.filter((a) => a.type === 'Deny');
      const allow = Math.max(0, ...hits.filter((a) => a.type === 'Allow').map((a) => lvl[a.access ?? a.rights] ?? 0));
      return { deny: deny.length ? deny : null, allow, hits };
    };
    const sh = evalList(s.share), nt = evalList(s.ntfs);
    const names = (l) => l.map((a) => this.principalName(a.principal)).join(', ');
    const shareOk = !sh.deny && sh.allow >= need, ntfsOk = !nt.deny && nt.allow >= need;
    const word = op === 'write' ? 'gravar' : 'ler';
    let reason;
    if (sh.deny) reason = `Negado nas permissões de COMPARTILHAMENTO (Deny para ${names(sh.deny)}). Deny vence qualquer Allow.`;
    else if (nt.deny) reason = `Negado nas permissões NTFS (Deny para ${names(nt.deny)}). Deny vence qualquer Allow.`;
    else if (!shareOk) reason = sh.allow ? `O COMPARTILHAMENTO dá só "${['', 'Read', 'Change', 'Full'][sh.allow]}" para os grupos do usuário: não basta para ${word}.` : 'Nenhum grupo do usuário está nas permissões de COMPARTILHAMENTO.';
    else if (!ntfsOk) reason = nt.allow ? `O NTFS dá só "${['', 'Read', 'Modify', 'Full'][nt.allow]}" para os grupos do usuário: não basta para ${word}.` : 'Nenhum grupo do usuário está nas permissões NTFS (aba Security).';
    else reason = `Compartilhamento: ${['', 'Read', 'Change', 'Full'][sh.allow]} · NTFS: ${['', 'Read', 'Modify', 'Full'][nt.allow]} → pode ${word}.`;
    return { ok: shareOk && ntfsOk, reason, share: sh, ntfs: nt };
  }

  // ------------------------------------------------------------ DNS
  dnsAdd(zone, name, type, data) {
    const z = this.dns[zone.toLowerCase()];
    if (!z) fail(`Failed to find the zone ${zone} on server DC01.`, 'Zona inexistente.');
    const n = name.toLowerCase();
    if (z.some((r) => r.name === n && (r.type === 'CNAME' || type === 'CNAME'))) fail(`Failed to create resource record ${name} in zone ${zone}: a CNAME record cannot coexist with other records with the same name.`, 'Já existe um registro com esse nome; um CNAME não pode dividir o nome com outro registro.');
    if (z.some((r) => r.name === n && r.type === type && r.data === data)) fail('Resource record already exists.', 'Esse registro já existe.');
    z.push({ name: n, type, data: type === 'CNAME' ? data.toLowerCase() : data });
  }
  dnsRemove(zone, name, type) {
    const z = this.dns[zone.toLowerCase()];
    const before = z.length;
    this.dns[zone.toLowerCase()] = z.filter((r) => !(r.name === name.toLowerCase() && (!type || r.type === type)));
    if (before === this.dns[zone.toLowerCase()].length) fail(`Failed to get ${name} record in ${zone} zone on DC01 server.`, 'Registro não encontrado.');
  }
  resolve(name) {
    let n = String(name).toLowerCase().replace(/\.$/, '');
    const zone = this.domain.dns;
    const chain = [];
    for (let i = 0; i < 5; i++) {
      const short = n.endsWith(`.${zone}`) ? n.slice(0, -(zone.length + 1)) : n.includes('.') ? null : n;
      if (short == null) return { ok: false, chain, error: `${name} não pertence à zona ${zone} (seria consultado na internet).` };
      const recs = (this.dns[zone] ?? []).filter((r) => r.name === short);
      const c = recs.find((r) => r.type === 'CNAME');
      if (c) { chain.push(`${short}.${zone} → CNAME ${c.data}`); n = c.data.includes('.') ? c.data : `${c.data}.${zone}`; continue; }
      const a = recs.filter((r) => r.type === 'A');
      if (a.length) { chain.push(`${short}.${zone} → A ${a.map((r) => r.data).join(', ')}`); return { ok: true, chain, ips: a.map((r) => r.data), name: `${short}.${zone}` }; }
      return { ok: false, chain, error: `Não existe registro para ${short}.${zone} (NXDOMAIN).` };
    }
    return { ok: false, chain, error: 'Loop de CNAME.' };
  }
}

const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s*,\s*/g, ',');
const rank = (o) => ({ builtin: 0, container: 1, ou: 2, group: 3, user: 4, computer: 5 }[o.type] ?? 9);
export const DAYMS = DAY;
