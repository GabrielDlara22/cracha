// Um PowerShell de mentirinha, mas fiel: módulos ActiveDirectory, GroupPolicy, DnsServer e
// SmbShare, pipeline, -Filter, Where-Object, ForEach-Object, Import-Csv, variáveis e $(...).
import { WELL_KNOWN, SETTINGS, DAYMS } from './directory.js';

export class PsError extends Error { constructor(msg, hint, id = 'ParameterBindingException') { super(msg); this.hint = hint; this.id = id; } }
const perr = (msg, hint, id) => { throw new PsError(msg, hint, id); };

// ------------------------------------------------------------------ objetos do pipeline
export class PSObj {
  constructor(type, props, { ref = null, defaults = null, str = null, view = null } = {}) { this.type = type; this.props = props; this.ref = ref; this.defaults = defaults; this.str = str; this.view = view; }
}
const keyOf = (o, name) => Object.keys(o.props).find((k) => k.toLowerCase() === String(name).toLowerCase());
const fmt2 = (n) => String(n).padStart(2, '0');
export const fmtDate = (d) => `${fmt2(d.getUTCDate())}/${fmt2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${fmt2(d.getUTCHours())}:${fmt2(d.getUTCMinutes())}:${fmt2(d.getUTCSeconds())}`;
const span = (days) => `${days}.00:00:00`;
export function fmtVal(v) {
  if (v == null) return '';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (v instanceof Date) return fmtDate(v);
  if (Array.isArray(v)) return `{${v.map(fmtVal).join(', ')}}`;
  if (v instanceof PSObj) return toStr(v);
  if (v.secure != null) return 'System.Security.SecureString';
  if (v.block != null) return v.block;
  return String(v);
}
function toStr(v) {
  if (v instanceof PSObj) return v.str ?? `@{${Object.entries(v.props).map(([k, x]) => `${k}=${fmtVal(x)}`).join('; ')}}`;
  if (Array.isArray(v)) return v.map(toStr).join(' ');
  return fmtVal(v);
}

// propriedades estendidas: só aparecem com -Properties (como no AD real)
const EXT = {
  ADUser: ['CanonicalName', 'Department', 'Title', 'Description', 'DisplayName', 'EmailAddress', 'Office', 'Company', 'LockedOut', 'LastLogonDate', 'PasswordLastSet', 'PasswordNeverExpires', 'PasswordExpired', 'CannotChangePassword', 'AccountExpirationDate', 'BadLogonCount', 'MemberOf', 'Manager', 'whenCreated'],
  ADGroup: ['CanonicalName', 'Description', 'Members', 'MemberOf', 'whenCreated'],
  ADComputer: ['CanonicalName', 'Description', 'OperatingSystem', 'LastLogonDate', 'IPv4Address', 'MemberOf', 'whenCreated'],
  ADOrganizationalUnit: ['CanonicalName', 'Description', 'ProtectedFromAccidentalDeletion', 'whenCreated'],
};

// ------------------------------------------------------------------ léxico
const WS = new Set([' ', '\t', '\r']);
function readStr(src, i) {
  const q = src[i];
  let v = '';
  let j = i + 1;
  for (; j < src.length; j++) {
    const c = src[j];
    if (q === '"' && c === '`' && j + 1 < src.length) { v += c + src[j + 1]; j++; continue; }
    if (c === q) { if (src[j + 1] === q) { v += q === '"' ? '`"' : q; j++; continue; } return [v, j + 1]; }
    v += c;
  }
  perr(`The string is missing the terminator: ${q}.`, `Faltou fechar as aspas (${q}).`, 'TerminatorExpectedAtEndOfString');
}
function grab(src, i, open, close) {
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (c === '"' || c === "'") { j = readStr(src, j)[1] - 1; continue; }
    if (c === open) depth++;
    else if (c === close && --depth === 0) return [src.slice(i + 1, j), j + 1];
  }
  perr(`Missing closing '${close}' in statement block or type definition.`, `Faltou fechar o ${open} com ${close}.`, 'MissingEndCurlyBrace');
}
/** Lê ".Prop.Metodo(args)" depois de uma variável ou subexpressão. */
function readChain(src, j) {
  const chain = [];
  while (src[j] === '.' && /[A-Za-z_]/.test(src[j + 1] ?? '')) {
    let k = j + 1;
    while (k < src.length && /[A-Za-z0-9_]/.test(src[k])) k++;
    const name = src.slice(j + 1, k);
    if (src[k] === '(') { const [args, e] = grab(src, k, '(', ')'); chain.push({ name, args }); j = e; } else { chain.push({ name }); j = k; }
  }
  return [chain, j];
}
export function lex(src) {
  const toks = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (WS.has(c)) { i++; continue; }
    if (c === '`' && src[i + 1] === '\n') { i += 2; continue; }
    if (c === '\n') { const last = toks.at(-1); if (last && !['pipe', 'comma', 'semi'].includes(last.t)) toks.push({ t: 'semi' }); i++; continue; }
    if (c === '#') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '|') { toks.push({ t: 'pipe' }); i++; continue; }
    if (c === ';') { toks.push({ t: 'semi' }); i++; continue; }
    if (c === ',') { toks.push({ t: 'comma' }); i++; continue; }
    if (c === '=' && src[i + 1] !== '=') { toks.push({ t: 'assign' }); i++; continue; }
    if (c === '!' ) { toks.push({ t: 'param', name: 'not' }); i++; continue; }
    if (c === '(' || ((c === '$' || c === '@') && src[i + 1] === '(')) {
      const [code, j] = grab(src, c === '(' ? i : i + 1, '(', ')');
      const [chain, k] = readChain(src, j);
      toks.push({ t: 'sub', code, chain }); i = k; continue;
    }
    if (c === '@' && src[i + 1] === '{') { const [code, j] = grab(src, i + 1, '{', '}'); toks.push({ t: 'hash', code }); i = j; continue; }
    if (c === '{') { const [code, j] = grab(src, i, '{', '}'); toks.push({ t: 'block', code }); i = j; continue; }
    if (c === '"' || c === "'") { const [v, j] = readStr(src, i); toks.push({ t: 'str', v, dq: c === '"' }); i = j; continue; }
    if (c === '$' && /[A-Za-z_?{]/.test(src[i + 1] ?? '')) {
      let j = i + 1;
      let name;
      if (src[j] === '{') { const e = src.indexOf('}', j); name = src.slice(j + 1, e); j = e + 1; } else { const s = j; while (j < n && /[A-Za-z0-9_:?]/.test(src[j])) j++; name = src.slice(s, j); }
      const [chain, k] = readChain(src, j);
      toks.push({ t: 'var', name, chain }); i = k; continue;
    }
    if (c === '-' && /[A-Za-z]/.test(src[i + 1] ?? '') && (i === 0 || WS.has(src[i - 1]) || '({,|;'.includes(src[i - 1]))) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
      const name = src.slice(i + 1, j);
      if (src[j] === ':' && src[j + 1] && !WS.has(src[j + 1])) {
        let k = j + 1;
        let e = k;
        if (src[k] === '"' || src[k] === "'") e = readStr(src, k)[1];
        else while (e < n && !WS.has(src[e]) && !'|;'.includes(src[e])) e++;
        toks.push({ t: 'param', name, inline: lex(src.slice(k, e))[0] }); i = e; continue;
      }
      toks.push({ t: 'param', name }); i = j; continue;
    }
    // palavra solta
    let j = i;
    let w = '';
    while (j < n && !WS.has(src[j]) && src[j] !== '\n' && !'|;,{}'.includes(src[j])) {
      if (src[j] === '(' ) { if (!w) break; const [inner, e] = grab(src, j, '(', ')'); w += `(${inner})`; j = e; continue; }
      if (src[j] === ')') break;
      if (src[j] === '"' || src[j] === "'") { const [v, e] = readStr(src, j); w += v; j = e; continue; }
      w += src[j]; j++;
    }
    if (j === i) perr(`Unexpected token '${c}' in expression or statement.`, `Caractere inesperado: ${c}`, 'UnexpectedToken');
    toks.push({ t: 'word', v: w }); i = j;
  }
  return toks;
}
function split(toks, kind) {
  const out = [[]];
  for (const t of toks) { if (t.t === kind) out.push([]); else out.at(-1).push(t); }
  return out;
}

// ------------------------------------------------------------------ utilidades
const lc = (s) => String(s ?? '').toLowerCase();
const truthy = (v) => (Array.isArray(v) ? v.length > 0 : v instanceof PSObj ? true : typeof v === 'string' ? !['', 'false', '0', '$false', 'no'].includes(v.toLowerCase()) : !!v);
const asBool = (v, name) => {
  if (v === true || v === false) return v;
  const s = lc(v);
  if (['true', '$true', '1', 'yes'].includes(s)) return true;
  if (['false', '$false', '0', 'no'].includes(s)) return false;
  perr(`Cannot convert value "${v}" to type "System.Boolean". Boolean parameters accept only Boolean values and numbers, such as $True, $False, 1 or 0.`, `Use $true ou $false (com o cifrão). Ex.: -${name} $true`, 'ParameterArgumentTransformationError');
};
const asInt = (v, name) => { const n = Number(v); if (!Number.isFinite(n)) perr(`Cannot convert value "${v}" to type "System.Int32".`, `-${name} espera um número.`); return n; };
const yesNo = (v) => { const s = lc(v); if (['yes', 'true', '$true', '1'].includes(s) || v === true) return true; if (['no', 'false', '$false', '0'].includes(s) || v === false) return false; perr(`Cannot bind parameter. Cannot convert value "${v}" to type "EnableLink". Error: "Unable to match the identifier name ${v} to a valid enumerator name. Specify one of the following enumerator names and try again: Unspecified, No, Yes"`, 'Use Yes ou No.'); };
const list = (v) => (v == null ? [] : Array.isArray(v) ? v.flat() : [v]);
/** DN sem aspas vira array no PowerShell (por causa das vírgulas): junta de volta. */
const one = (v) => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? v.join(',') : v);
const wild = (pat) => new RegExp(`^${String(pat).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');
export function parseSpan(v) {
  const s = String(v).trim();
  let m = s.match(/^(\d+)\.(\d{1,2}):(\d{2}):(\d{2})$/);
  if (m) return (+m[1] * 1440) + (+m[2] * 60) + +m[3];
  m = s.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
  if (m) return (+m[1] * 60) + +m[2];
  if (/^\d+$/.test(s)) return +s * 1440;
  perr(`Cannot convert value "${v}" to type "System.TimeSpan".`, 'Formato de tempo: dias.horas:minutos:segundos. Ex.: 90.00:00:00 (90 dias) ou 00:30:00 (30 minutos).');
}
const fmtSpanMin = (min) => `${Math.floor(min / 1440) ? `${Math.floor(min / 1440)}.` : ''}${fmt2(Math.floor((min % 1440) / 60))}:${fmt2(min % 60)}:00`;
const ipOk = (s) => /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(s) && s.split('.').every((x) => +x <= 255);

// ------------------------------------------------------------------ comparação (-Filter e Where-Object)
const CMP = ['eq', 'ne', 'like', 'notlike', 'gt', 'ge', 'lt', 'le', 'match', 'notmatch', 'contains', 'notcontains', 'in', 'notin', 'ieq', 'ine', 'ilike'];
function scalar(v) { if (v instanceof Date) return v.getTime(); if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v)) return Number(v); return v; }
export function compare(a, op, b) {
  op = op.replace(/^i/, '');
  if (op === 'contains' || op === 'notcontains') { const r = list(a).some((x) => lc(fmtVal(x)) === lc(fmtVal(b))); return op === 'contains' ? r : !r; }
  if (op === 'in' || op === 'notin') { const r = list(b).some((x) => lc(fmtVal(x)) === lc(fmtVal(a))); return op === 'in' ? r : !r; }
  if (Array.isArray(a)) return a.some((x) => compare(x, op, b));
  if (op === 'like') return wild(fmtVal(b)).test(fmtVal(a));
  if (op === 'notlike') return !wild(fmtVal(b)).test(fmtVal(a));
  if (op === 'match') return new RegExp(fmtVal(b), 'i').test(fmtVal(a));
  if (op === 'notmatch') return !new RegExp(fmtVal(b), 'i').test(fmtVal(a));
  const x = scalar(a), y = scalar(b);
  if (op === 'eq' || op === 'ne') {
    let r;
    if (typeof x === 'number' && typeof y === 'number') r = x === y;
    else r = lc(fmtVal(a)) === lc(fmtVal(b)) || (a == null && (b === '' || b == null));
    return op === 'eq' ? r : !r;
  }
  if (a == null) return false;
  const xa = typeof x === 'number' && typeof y === 'number' ? x : lc(fmtVal(a));
  const yb = typeof x === 'number' && typeof y === 'number' ? y : lc(fmtVal(b));
  return { gt: xa > yb, ge: xa >= yb, lt: xa < yb, le: xa <= yb }[op];
}

// ------------------------------------------------------------------ arquivos de exemplo (C:\)
export const LAB_FILES = {
  'c:\\rh\\novos-filial.csv': 'Nome;Sobrenome;Login;Cargo;Departamento\nLivia;Carvalho;livia.carvalho;Vendedora;Filial Rio\nOtavio;Ramos;otavio.ramos;Vendedor;Filial Rio\nBeatriz;Teixeira;beatriz.teixeira;Atendente;Filial Rio\nCaio;Moreira;caio.moreira;Estoquista;Filial Rio\n',
  'c:\\rh\\leia-me.txt': 'Planilha de admissões exportada do Excel (separador ponto e vírgula).\nSenha inicial combinada com o RH: Bem-vindo@2026\n',
};

// ------------------------------------------------------------------ o shell
const ALIASES = { '%': 'ForEach-Object', foreach: 'ForEach-Object', '?': 'Where-Object', where: 'Where-Object', select: 'Select-Object', sort: 'Sort-Object', ft: 'Format-Table', fl: 'Format-List', measure: 'Measure-Object', group: 'Group-Object', echo: 'Write-Output', write: 'Write-Output', cat: 'Get-Content', type: 'Get-Content', gc: 'Get-Content', dir: 'Get-ChildItem', ls: 'Get-ChildItem', gci: 'Get-ChildItem', cd: 'Set-Location', sl: 'Set-Location', cls: 'Clear-Host', clear: 'Clear-Host', help: 'Get-Help', man: 'Get-Help', gcm: 'Get-Command', ipmo: 'Import-Module', h: 'Get-History', history: 'Get-History', 'gpupdate.exe': 'gpupdate', 'gpresult.exe': 'gpresult' };

export class Shell {
  constructor(dir, { hooks = {}, files = LAB_FILES } = {}) {
    this.d = dir;
    this.vars = {};
    this.files = { ...files };
    this.cwd = 'C:\\Users\\Administrator';
    this.hooks = hooks;
    this.history = [];
  }
  prompt() { return `PS ${this.cwd}> `; }

  /** Executa uma linha (ou várias). Devolve { out, error, hint, clear } */
  exec(line) {
    this.buf = [];
    this.hintMsg = null;
    this.missing = null;
    this.curCmd = null;
    const src = String(line ?? '');
    if (src.trim()) this.history.push(src.trim());
    try {
      const toks = lex(src);
      for (const st of split(toks, 'semi')) {
        if (!st.length) continue;
        const res = this.statement(st);
        if (res !== undefined) this.print(res);
      }
      const hint = this.missing ? `A propriedade "${this.missing}" não veio no objeto. No AD, Get-ADUser só traz algumas propriedades: acrescente -Properties ${this.missing} (ou -Properties *).` : this.hintMsg;
      return { out: this.buf.join('\n').replace(/\n{3,}/g, '\n\n'), error: false, hint, clear: this.cleared };
    } catch (e) {
      if (!(e instanceof PsError) && !e.code) return { out: [...this.buf, `Erro interno do laboratório: ${e.message}`].join('\n'), error: true, hint: 'Isso parece um defeito do simulador. Tente escrever o comando de outro jeito.' };
      const cmd = e.cmd ?? this.curCmd ?? '';
      const msg = `${cmd ? `${cmd} : ` : ''}${e.message}\n    + FullyQualifiedErrorId : ${e.id ?? e.code ?? 'Error'}${cmd ? `,${cmd}` : ''}`;
      return { out: [...this.buf, msg].join('\n'), error: true, hint: e.hint };
    } finally { this.cleared = false; }
  }

  print(res) { const t = this.format(res); if (t !== '') this.buf.push(t); }

  statement(toks) {
    if (toks[0]?.t === 'var' && toks[1]?.t === 'assign') {
      const v = this.pipeline(toks.slice(2));
      this.vars[lc(toks[0].name)] = v.length === 1 ? v[0] : v.length === 0 ? null : v;
      return undefined;
    }
    const out = this.pipeline(toks);
    return out;
  }

  /** Executa um pipeline; devolve a lista de objetos de saída. */
  pipeline(toks) {
    const segs = split(toks, 'pipe');
    let input = null;
    for (const [i, seg] of segs.entries()) {
      if (!seg.length) perr('An empty pipe element is not allowed.', 'Sobrou um | sem comando depois.', 'EmptyPipeElement');
      input = this.command(seg, input, i === 0);
    }
    return input ?? [];
  }

  command(seg, input, first) {
    const head = seg[0];
    // expressão pura: $x, "texto", (subexpressão), 123
    if (head.t !== 'word' || /^\d/.test(head.v)) {
      if (!first) perr('Expressions are only allowed as the first element of a pipeline.', 'Depois do | precisa vir um comando.', 'ExpressionsMustBeFirstInPipeline');
      if (seg.length > 1 && seg[1].t === 'param' && CMP.includes(lc(seg[1].name))) return [this.expr(seg, null, 'where')];
      const [v] = this.takeValue(seg, 0);
      return list(v === undefined ? [] : v).map((x) => x);
    }
    const name0 = head.v;
    const name = ALIASES[lc(name0)] ?? name0;
    const def = Object.entries(CMDS).find(([k]) => lc(k) === lc(name));
    if (!def) {
      const sug = Object.keys(CMDS).filter((k) => lc(k).includes(lc(name0).replace(/^(get|set|new|remove)-/, '').slice(0, 6))).slice(0, 4);
      perr(`The term '${name0}' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.`, `Comando desconhecido.${sug.length ? ` Você quis dizer ${sug.join(', ')}?` : ''} Digite Get-Help para ver os comandos do laboratório.`, 'CommandNotFoundException');
    }
    const [cname, spec] = def;
    this.curCmd = cname;
    try {
      if (spec.native) return list(spec.run.call(this, seg.slice(1).map((t) => (t.t === 'param' ? `-${t.name}${t.inline ? `:${fmtVal(this.value(t.inline))}` : ''}` : fmtVal(this.value(t)))), input));
      const a = this.bind(cname, spec, seg.slice(1));
      for (const r of spec.req ?? []) if (a[r] === undefined && !(spec.pipe === r && input?.length)) perr(`Cannot process command because of one or more missing mandatory parameters: ${r}.`, `Faltou o parâmetro obrigatório -${r}.${spec.example ? ` Exemplo: ${spec.example}` : ''}`, 'MissingMandatoryParameter');
      const out = spec.run.call(this, a, input ?? []);
      return out == null ? [] : list(out);
    } catch (e) {
      if (e.code && !(e instanceof PsError)) { e.cmd = cname; e.id = e.code; }
      e.cmd ??= cname;
      throw e;
    }
  }

  bind(cname, spec, toks) {
    const a = {};
    const pos = [];
    const names = Object.keys(spec.params ?? {});
    for (let k = 0; k < toks.length; k++) {
      const t = toks[k];
      if (t.t === 'param') {
        const p = names.find((n) => lc(n) === lc(t.name)) ?? (() => {
          const c = names.filter((n) => lc(n).startsWith(lc(t.name)));
          if (c.length === 1) return c[0];
          if (c.length > 1) perr(`Parameter cannot be processed because the parameter name '${t.name}' is ambiguous. Possible matches include: ${c.map((x) => `-${x}`).join(' ')}.`, 'Escreva mais letras do nome do parâmetro.', 'AmbiguousParameter');
          if (['confirm', 'whatif', 'verbose', 'erroraction', 'passthru', 'server', 'credential', 'cimsession', 'computername'].includes(lc(t.name))) return `~${t.name}`;
          perr(`A parameter cannot be found that matches parameter name '${t.name}'.`, `${cname} não tem o parâmetro -${t.name}. Parâmetros: ${names.map((n) => `-${n}`).join(' ')}`, 'NamedParameterNotFound');
        })();
        const type = p.startsWith('~') ? (['confirm', 'whatif', 'verbose', 'passthru'].includes(lc(t.name)) ? 'switch' : 'any') : spec.params[p];
        if (type === 'switch') { a[p.replace('~', '')] = t.inline ? truthy(this.value(t.inline)) : true; continue; }
        if (t.inline) { a[p] = this.value(t.inline); continue; }
        if (k + 1 >= toks.length || toks[k + 1].t === 'param' && !/^\d/.test(toks[k + 1].name)) perr(`Missing an argument for parameter '${p}'. Specify a parameter of type '${type}' and try again.`, `Depois de -${p} precisa vir um valor.`, 'MissingArgument');
        const [v, nk] = this.takeValue(toks, k + 1);
        if (!p.startsWith('~')) a[p] = v;
        k = nk - 1;
      } else {
        const [v, nk] = this.takeValue(toks, k);
        pos.push(v);
        k = nk - 1;
      }
    }
    const pnames = (spec.pos ?? []).filter((p) => a[p] === undefined);
    pos.forEach((v, i) => {
      if (i >= pnames.length) perr(`A positional parameter cannot be found that accepts argument '${fmtVal(v)}'.`, 'Sobrou um valor solto. Se ele tem espaços, coloque entre aspas: "Ana Souza".', 'PositionalParameterNotFound');
      a[pnames[i]] = v;
    });
    return a;
  }

  takeValue(toks, k) {
    const vals = [this.value(toks[k])];
    let j = k + 1;
    while (toks[j]?.t === 'comma' && toks[j + 1]) { vals.push(this.value(toks[j + 1])); j += 2; }
    return [vals.length > 1 ? vals.flat() : vals[0], j];
  }

  value(t) {
    if (!t) return undefined;
    switch (t.t) {
      case 'str': return t.dq ? this.interp(t.v) : t.v;
      case 'word': return t.v;
      case 'var': return this.chain(this.getVar(t.name), t.chain);
      case 'sub': { const r = this.evalSub(t.code); return this.chain(r, t.chain); }
      case 'block': return { block: t.code };
      case 'hash': return this.hash(t.code);
      case 'param': return `-${t.name}`;
      case 'comma': return ',';
      case 'assign': return '=';
      default: perr(`Unexpected token '${t.t}'.`, 'Sintaxe inesperada.', 'UnexpectedToken');
    }
  }
  evalSub(code) {
    const toks = lex(code);
    const sts = split(toks, 'semi').filter((s) => s.length);
    let out = [];
    for (const st of sts) {
      const hasCmp = st.some((t) => t.t === 'param' && (CMP.includes(lc(t.name)) || ['and', 'or', 'not'].includes(lc(t.name))));
      if (hasCmp && st[0].t !== 'word') out = [this.expr(st, null, 'where')];
      else { const r = this.statement(st); out = r === undefined ? [] : r; }
    }
    return out.length === 1 ? out[0] : out;
  }
  hash(code) {
    const o = {};
    for (const part of split(lex(code), 'semi')) {
      if (!part.length) continue;
      if (part[0].t === 'word' && part[0].v.includes('=') && part[1]?.t !== 'assign') {
        const [k, ...rest] = part[0].v.split('=');
        const raw = rest.join('=');
        o[k.trim()] = raw === '' ? this.takeValue(part, 1)[0] : (/^-?\d+$/.test(raw) ? Number(raw) : raw);
        continue;
      }
      const k = part[0].v;
      if (part[1]?.t !== 'assign') perr('Missing \'=\' operator after key in hash literal.', 'Formato: @{Chave = valor; Outra = valor}');
      o[k] = this.takeValue(part, 2)[0];
    }
    return o;
  }
  getVar(name) {
    const n = lc(name);
    if (n === 'true') return true;
    if (n === 'false') return false;
    if (n === 'null') return null;
    if (n === 'pwd') return this.cwd;
    if (!(n in this.vars)) return null;
    return this.vars[n];
  }
  chain(v, chain = []) {
    for (const seg of chain ?? []) {
      if (seg.args != null) v = this.method(v, seg.name, seg.args);
      else v = this.prop(v, seg.name);
    }
    return v;
  }
  prop(v, name) {
    if (v == null) return null;
    if (Array.isArray(v)) { if (lc(name) === 'count' || lc(name) === 'length') return v.length; return v.map((x) => this.prop(x, name)); }
    if (v instanceof PSObj) {
      const k = keyOf(v, name);
      if (k) return v.props[k];
      if (lc(name) === 'count' || lc(name) === 'length') return 1;
      if (EXT[v.type]?.some((x) => lc(x) === lc(name))) this.missing ??= EXT[v.type].find((x) => lc(x) === lc(name));
      return null;
    }
    if (typeof v === 'string' && lc(name) === 'length') return v.length;
    if (typeof v === 'object') { const k = Object.keys(v).find((x) => lc(x) === lc(name)); return k ? v[k] : null; }
    return null;
  }
  method(v, name, argsCode) {
    const args = argsCode.trim() ? list(this.takeValue(lex(argsCode), 0)[0]) : [];
    const m = lc(name);
    if (v instanceof Date) {
      const d = new Date(v);
      if (m === 'adddays') { d.setTime(d.getTime() + Number(args[0]) * DAYMS); return d; }
      if (m === 'addmonths') { d.setUTCMonth(d.getUTCMonth() + Number(args[0])); return d; }
      if (m === 'tostring') return args[0] === 'dd/MM/yyyy' ? fmtDate(v).slice(0, 10) : fmtDate(v);
    }
    if (typeof v === 'string') {
      if (m === 'tolower') return v.toLowerCase();
      if (m === 'toupper') return v.toUpperCase();
      if (m === 'trim') return v.trim();
      if (m === 'replace') return v.split(String(args[0])).join(String(args[1] ?? ''));
      if (m === 'substring') return v.substr(Number(args[0]), args[1] != null ? Number(args[1]) : undefined);
      if (m === 'split') return v.split(String(args[0]));
      if (m === 'contains') return v.toLowerCase().includes(String(args[0]).toLowerCase());
    }
    perr(`Method invocation failed because [${v instanceof Date ? 'System.DateTime' : typeof v === 'string' ? 'System.String' : 'System.Object'}] does not contain a method named '${name}'.`, 'Esse método não existe (ou não é simulado no laboratório).', 'MethodNotFound');
  }
  interp(s) {
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '`' && i + 1 < s.length) { const n = s[++i]; out += { n: '\n', t: '\t', '"': '"', $: '$', '`': '`' }[n] ?? n; continue; }
      if (c === '$' && s[i + 1] === '(') { const [code, e] = grab(s, i + 1, '(', ')'); out += toStr(this.evalSub(code)); i = e - 1; continue; }
      if (c === '$' && /[A-Za-z_{]/.test(s[i + 1] ?? '')) {
        let j = i + 1;
        let name;
        if (s[j] === '{') { const e = s.indexOf('}', j); name = s.slice(j + 1, e); j = e + 1; } else { const st = j; while (j < s.length && /[A-Za-z0-9_:]/.test(s[j])) j++; name = s.slice(st, j); }
        out += toStr(this.getVar(name));
        i = j - 1;
        continue;
      }
      out += c;
    }
    return out;
  }

  /** Avalia uma expressão booleana (Where-Object e -Filter). mode 'filter': palavras soltas são propriedades. */
  expr(toks, obj, mode) {
    let i = 0;
    const peek = () => toks[i];
    const isOp = (t, ...names) => t?.t === 'param' && names.includes(lc(t.name));
    const prim = (rhs = false) => {
      const t = toks[i++];
      if (!t) perr('You must provide a value expression following the operator.', 'Expressão incompleta.', 'ExpectedValueExpression');
      if (t.t === 'sub') { const inner = lex(t.code); const r = inner.some((x) => x.t === 'param' && [...CMP, 'and', 'or', 'not'].includes(lc(x.name))) && !(inner[0]?.t === 'word' && mode !== 'filter') ? this.expr(inner, obj, mode) : this.evalSub(t.code); return this.chain(r, t.chain); }
      if (t.t === 'word' && mode === 'filter' && !rhs) {
        if (t.v === '*') return true;
        return obj ? this.prop(obj, t.v) : null;
      }
      if (t.t === 'word') { if (/^(true|false)$/i.test(t.v)) return lc(t.v) === 'true'; const n = Number(t.v); return Number.isFinite(n) && t.v.trim() !== '' ? n : t.v; }
      return this.value(t);
    };
    const cmp = () => {
      if (isOp(peek(), 'not')) { i++; return !truthy(cmp()); }
      const a = prim();
      if (isOp(peek(), ...CMP)) { const op = lc(toks[i++].name); const b = prim(true); return compare(a, op, b); }
      return a;
    };
    const and = () => { let v = cmp(); while (isOp(peek(), 'and')) { i++; const r = cmp(); v = truthy(v) && truthy(r); } return v; };
    const or = () => { let v = and(); while (isOp(peek(), 'or')) { i++; const r = and(); v = truthy(v) || truthy(r); } return v; };
    const r = or();
    if (i < toks.length) perr(`Unexpected token '${fmtVal(this.value(toks[i]) ?? toks[i].t)}' in expression or statement.`, 'Sobrou algo na expressão. Formato: Propriedade -eq "valor" (use -and / -or para juntar).', 'UnexpectedToken');
    return r;
  }
  filter(text) {
    const src = text?.block ?? text;
    if (src == null) return () => true;
    const toks = lex(String(src));
    if (toks.length === 1 && toks[0].t === 'word' && toks[0].v === '*') return () => true;
    return (o) => truthy(this.expr(toks, o, 'filter'));
  }
  runBlock(block, item) {
    const saved = this.vars._;
    this.vars._ = item;
    try {
      const out = [];
      for (const st of split(lex(block.block ?? block), 'semi')) {
        if (!st.length) continue;
        const hasCmp = st[0].t !== 'word' && st.some((t) => t.t === 'param' && [...CMP, 'and', 'or', 'not'].includes(lc(t.name)));
        const r = hasCmp ? [this.expr(st, item, 'where')] : this.statement(st);
        if (r !== undefined) out.push(...list(r));
      }
      return out;
    } finally { this.vars._ = saved; }
  }

  // ------------------------------------------------------------------ formatação
  format(res) {
    const items = list(res);
    if (!items.length) return '';
    const out = [];
    let group = [];
    const flush = () => { if (group.length) { out.push(this.formatObjs(group)); group = []; } };
    for (const it of items) {
      if (it instanceof PSObj && it.type !== '__text') { if (group.length && group[0].type !== it.type) flush(); group.push(it); } else { flush(); out.push(it instanceof PSObj ? it.props.text : fmtVal(it)); }
    }
    flush();
    return out.join('\n');
  }
  formatObjs(objs, props = null, how = null) {
    const ps = props ?? objs[0].defaults ?? Object.keys(objs[0].props);
    const mode = how ?? objs[0].view ?? (ps.length <= 4 ? 'table' : 'list');
    if (mode === 'list') {
      const w = Math.max(...ps.map((p) => p.length));
      return `\n${objs.map((o) => ps.map((p) => `${p.padEnd(w)} : ${fmtVal(this.prop(o, p))}`).join('\n')).join('\n\n')}\n`;
    }
    const rows = objs.map((o) => ps.map((p) => fmtVal(this.prop(o, p))));
    const ws = ps.map((p, i) => Math.min(48, Math.max(p.length, ...rows.map((r) => r[i].length))));
    const cut = (s, w) => (s.length > w ? `${s.slice(0, w - 3)}...` : s.padEnd(w));
    return `\n${ps.map((p, i) => cut(p, ws[i])).join(' ').trimEnd()}\n${ws.map((w) => '-'.repeat(w)).join(' ')}\n${rows.map((r) => r.map((c, i) => cut(c, ws[i])).join(' ').trimEnd()).join('\n')}\n`;
  }
  text(s) { return new PSObj('__text', { text: s }); }

  // ------------------------------------------------------------------ AD → objetos
  obj(o, props = null) {
    const d = this.d;
    if (!o) return null;
    const all = props === '*' || (Array.isArray(props) && props.includes('*'));
    const want = all ? null : list(props).map(lc);
    const sid = `S-1-5-21-3623811015-3361044348-30300820-${1000 + Object.keys(d.objects).indexOf(o.guid)}`;
    const date = (ms) => (ms ? new Date(ms) : null);
    const base = { DistinguishedName: d.dn(o) };
    let type, ext = {}, def;
    if (o.type === 'user') {
      type = 'ADUser';
      const a = o.attrs;
      Object.assign(base, { Enabled: !!a.enabled, GivenName: a.given || null, Name: o.name, ObjectClass: 'user', ObjectGUID: o.guid, SamAccountName: a.sam, SID: sid, Surname: a.surname || null, UserPrincipalName: a.upn });
      const pol = d.pwPolicy();
      ext = { CanonicalName: d.canonical(o), Department: a.department || null, Title: a.title || null, Description: a.description || null, DisplayName: a.displayName || null, EmailAddress: a.mail || null, Office: a.office || null, Company: a.company || null, LockedOut: !!a.lockedOut, LastLogonDate: date(a.lastLogon), PasswordLastSet: date(a.pwdLastSet), PasswordNeverExpires: !!a.neverExpires, PasswordExpired: !a.neverExpires && (a.pwdLastSet === 0 || (pol.maxAgeDays > 0 && d.clock - a.pwdLastSet > pol.maxAgeDays * DAYMS)), CannotChangePassword: !!a.cannotChange, AccountExpirationDate: date(a.accountExpires), BadLogonCount: a.badPwd ?? 0, MemberOf: d.groupsOf(o).filter((g) => g.name !== 'Domain Users').map((g) => d.dn(g)), Manager: a.manager ? d.dn(a.manager) : null, whenCreated: date(o.created) };
    } else if (o.type === 'group') {
      type = 'ADGroup';
      Object.assign(base, { GroupCategory: o.attrs.category, GroupScope: o.attrs.scope, Name: o.name, ObjectClass: 'group', ObjectGUID: o.guid, SamAccountName: o.attrs.sam, SID: sid });
      ext = { CanonicalName: d.canonical(o), Description: o.attrs.description || null, Members: o.attrs.members.map((m) => d.dn(m)), MemberOf: d.groupsOf(o).map((g) => d.dn(g)), whenCreated: date(o.created) };
    } else if (o.type === 'computer') {
      type = 'ADComputer';
      const ip = (d.dns[d.domain.dns] ?? []).find((r) => r.type === 'A' && r.name === o.name.toLowerCase())?.data ?? null;
      Object.assign(base, { DNSHostName: o.attrs.dnsHostName, Enabled: !!o.attrs.enabled, Name: o.name, ObjectClass: 'computer', ObjectGUID: o.guid, SamAccountName: o.attrs.sam, SID: sid, UserPrincipalName: null });
      ext = { CanonicalName: d.canonical(o), Description: o.attrs.description || null, OperatingSystem: o.attrs.os, LastLogonDate: date(o.attrs.lastLogon), IPv4Address: ip, MemberOf: d.groupsOf(o).filter((g) => g.name !== 'Domain Computers').map((g) => d.dn(g)), whenCreated: date(o.created) };
    } else if (o.type === 'ou') {
      type = 'ADOrganizationalUnit';
      Object.assign(base, { LinkedGroupPolicyObjects: d.links.filter((l) => l.target === o.guid).map((l) => `cn=${l.gpo},cn=policies,cn=system,${d.domain.dn}`), Name: o.name, ObjectClass: 'organizationalUnit', ObjectGUID: o.guid });
      ext = { CanonicalName: d.canonical(o), Description: o.attrs.description || null, ProtectedFromAccidentalDeletion: !!o.attrs.protected, whenCreated: date(o.created) };
    } else {
      type = 'ADObject';
      Object.assign(base, { Name: o.name, ObjectClass: o.type === 'builtin' ? 'builtinDomain' : 'container', ObjectGUID: o.guid });
    }
    const props2 = { ...base };
    for (const [k, v] of Object.entries(ext)) if (all || want.includes(lc(k))) props2[k] = v;
    return new PSObj(type, props2, { ref: o.guid, str: d.dn(o) });
  }
  ident(v, types, what) {
    v = one(v);
    if (v instanceof PSObj && v.ref) { const o = this.d.get(v.ref); if (o) return o; }
    if (v instanceof PSObj) v = this.prop(v, 'SamAccountName') ?? this.prop(v, 'Name');
    if (v == null || v === '') perr('Cannot validate argument on parameter \'Identity\'. The argument is null or empty.', `Informe qual ${what}: -Identity nome.de.logon`, 'ParameterArgumentValidationError');
    if (types?.includes('ou') && types.length === 1) return this.d.findContainer(v);
    const o = this.d.find(v, types);
    if (o) return o;
    if (types?.includes('ou')) { try { const c = this.d.findContainer(v); if (c) return c; } catch { /* segue */ } }
    perr(`Cannot find an object with identity: '${fmtVal(v)}' under: '${this.d.domain.dn}'.`, `Não achei ${what} "${fmtVal(v)}". Use o nome de logon (ex.: ana.souza), o nome do grupo ou o DN.`, 'ADIdentityNotFoundException');
  }
  idents(a, input, types, what) {
    const src = a.Identity !== undefined ? list(one(a.Identity) ?? a.Identity) : input;
    if (!src?.length) perr('Cannot process command because of one or more missing mandatory parameters: Identity.', `Diga qual ${what}: -Identity nome`, 'MissingMandatoryParameter');
    return src.map((x) => this.ident(x, types, what));
  }
  scope(a) {
    if (a.SearchBase == null) return () => true;
    const base = this.d.findContainer(one(a.SearchBase));
    const lvl = lc(a.SearchScope ?? 'subtree');
    return (o) => {
      if (!base) return lvl !== 'onelevel' || !o.parent;
      if (lvl === 'base') return o.guid === base.guid;
      if (lvl === 'onelevel') return o.parent === base.guid;
      let cur = o.parent ? this.d.get(o.parent) : null;
      while (cur) { if (cur.guid === base.guid) return true; cur = cur.parent ? this.d.get(cur.parent) : null; }
      return false;
    };
  }
  search(types, a) {
    if (a.Identity !== undefined) return [this.obj(this.ident(a.Identity, types, 'objeto'), a.Properties)];
    if (a.Filter === undefined && a.LDAPFilter === undefined) perr('Cannot process command because of one or more missing mandatory parameters: Filter.', 'Use -Identity nome (um objeto) ou -Filter * (todos). Ex.: Get-ADUser -Filter * -SearchBase "OU=Financeiro,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local"', 'MissingMandatoryParameter');
    const f = this.filter(a.Filter ?? '*');
    const inScope = this.scope(a);
    const res = this.d.all().filter((o) => types.includes(o.type) && inScope(o)).map((o) => [o, this.obj(o, '*')]).filter(([, full]) => f(full));
    return res.map(([o]) => this.obj(o, a.Properties));
  }
  gpoObj(g) {
    const st = { enabled: 'AllSettingsEnabled', disabled: 'AllSettingsDisabled', 'user-disabled': 'UserSettingsDisabled', 'computer-disabled': 'ComputerSettingsDisabled' }[g.status];
    return new PSObj('GPO', { DisplayName: g.name, DomainName: this.d.domain.dns, Owner: 'CAFEBRASIL\\Domain Admins', Id: g.guid.replace(/[{}]/g, '').toLowerCase(), GpoStatus: st, Description: g.comment || null, CreationTime: new Date(g.created), ModificationTime: new Date(this.d.clock), UserVersion: `AD Version: ${Object.keys(g.settings.user).length}, SysVol Version: ${Object.keys(g.settings.user).length}`, ComputerVersion: `AD Version: ${Object.keys(g.settings.computer).length}, SysVol Version: ${Object.keys(g.settings.computer).length}`, WmiFilter: null }, { str: g.name, ref: g.guid });
  }
  gpoArg(a, input) {
    const v = a.Name ?? a.Guid ?? input?.[0];
    if (v == null) perr('Cannot process command because of one or more missing mandatory parameters: Name.', 'Informe a GPO: -Name "Nome da GPO"', 'MissingMandatoryParameter');
    if (v instanceof PSObj) return this.d.gpo(v.props.DisplayName);
    return this.d.gpo(one(v));
  }
  linkObj(l) {
    const g = this.d.gpos[l.gpo];
    return new PSObj('GPLink', { GpoId: g.guid.replace(/[{}]/g, '').toLowerCase(), DisplayName: g.name, Enabled: l.enabled, Enforced: l.enforced, Target: l.target === 'domain' ? this.d.domain.dn : this.d.dn(l.target), Order: l.order });
  }
}

// ------------------------------------------------------------------ cmdlets
const ID = 'any';
const USERP = { Identity: ID, Name: 'str', SamAccountName: 'str', UserPrincipalName: 'str', GivenName: 'str', Surname: 'str', DisplayName: 'str', Path: 'str', AccountPassword: 'any', Enabled: 'bool', ChangePasswordAtLogon: 'bool', PasswordNeverExpires: 'bool', CannotChangePassword: 'bool', Department: 'str', Title: 'str', Description: 'str', Office: 'str', EmailAddress: 'str', Company: 'str', Manager: 'any', AccountExpirationDate: 'any', Instance: 'any', PassThru: 'switch', Clear: 'any', OtherAttributes: 'any' };
const secure = (v, param) => {
  if (v && v.secure != null) return v.secure;
  if (typeof v === 'string') perr(`Cannot bind parameter '${param}'. Cannot convert the "${v}" value of type "System.String" to type "System.Security.SecureString".`, `A senha precisa ser um SecureString: -${param} (ConvertTo-SecureString "${v}" -AsPlainText -Force)`, 'CannotConvertArgumentNoMessage');
  perr(`Cannot bind argument to parameter '${param}' because it is null.`, `Informe a senha: -${param} (ConvertTo-SecureString "Senha@123" -AsPlainText -Force)`);
};
function applyUser(sh, u, a) {
  const at = u.attrs;
  const map = { GivenName: 'given', Surname: 'surname', DisplayName: 'displayName', Department: 'department', Title: 'title', Description: 'description', Office: 'office', EmailAddress: 'mail', Company: 'company' };
  for (const [p, k] of Object.entries(map)) if (a[p] !== undefined) at[k] = one(a[p]) ?? '';
  if (a.UserPrincipalName !== undefined) at.upn = a.UserPrincipalName;
  if (a.PasswordNeverExpires !== undefined) at.neverExpires = asBool(a.PasswordNeverExpires, 'PasswordNeverExpires');
  if (a.CannotChangePassword !== undefined) at.cannotChange = asBool(a.CannotChangePassword, 'CannotChangePassword');
  if (a.ChangePasswordAtLogon !== undefined) { const b = asBool(a.ChangePasswordAtLogon, 'ChangePasswordAtLogon'); if (b && at.neverExpires) perr('The password for this account is set to never expire, so the account cannot be required to change its password at next logon.', 'Desmarque "Password never expires" antes (-PasswordNeverExpires $false).'); at.mustChange = b; if (b) at.pwdLastSet = 0; else if (at.pwdLastSet === 0) at.pwdLastSet = sh.d.clock; }
  if (a.Manager !== undefined) at.manager = a.Manager == null ? null : sh.ident(a.Manager, ['user'], 'gerente').guid;
  if (a.AccountExpirationDate !== undefined) at.accountExpires = a.AccountExpirationDate == null ? null : new Date(a.AccountExpirationDate instanceof Date ? a.AccountExpirationDate : String(a.AccountExpirationDate).split('/').reverse().join('-')).getTime();
  if (a.Enabled !== undefined) { const b = asBool(a.Enabled, 'Enabled'); if (b && !at.password && u.attrs.sam !== 'Guest') perr('Unable to update the password. The value provided for the new password does not meet the length, complexity, or history requirements of the domain.', 'Uma conta sem senha não pode ser habilitada. Defina a senha com -AccountPassword (ou Set-ADAccountPassword) antes.'); at.enabled = b; }
  if (a.Clear !== undefined) for (const c of list(a.Clear)) { const k = map[Object.keys(map).find((x) => lc(x) === lc(c)) ?? ''] ?? { mail: 'mail', title: 'title', department: 'department', description: 'description' }[lc(c)]; if (k) at[k] = ''; }
}
const scopeOf = (v) => { const s = lc(v); const r = { global: 'Global', 1: 'Global', domainlocal: 'DomainLocal', 0: 'DomainLocal', universal: 'Universal', 2: 'Universal' }[s]; if (!r) perr(`Cannot bind parameter 'GroupScope'. Cannot convert value "${v}" to type "Microsoft.ActiveDirectory.Management.ADGroupScope".`, 'Escopos: Global, DomainLocal ou Universal.'); return r; };
const catOf = (v) => { const s = lc(v); const r = { security: 'Security', 1: 'Security', distribution: 'Distribution', 0: 'Distribution' }[s]; if (!r) perr(`Cannot bind parameter 'GroupCategory'. Cannot convert value "${v}".`, 'Tipos: Security ou Distribution.'); return r; };

const REGMAP = [
  [/removablestoragedevices/i, /deny_all/i, 'usbBlock', 'bool'],
  [/policies\\system/i, /inactivitytimeoutsecs/i, 'screenLock', 'num'],
  [/policies\\explorer/i, /nocontrolpanel/i, 'noControlPanel', 'bool'],
  [/windows\\system/i, /disablecmd/i, 'noCmd', 'bool'],
  [/policies\\system/i, /^wallpaper$/i, 'wallpaper', 'str'],
];

export const CMDS = {
  // ---------------------------------------------------- usuários
  'Get-ADUser': { params: { Identity: ID, Filter: 'any', LDAPFilter: 'str', SearchBase: 'str', SearchScope: 'str', Properties: 'any', ResultSetSize: 'int' }, pos: ['Identity'], run(a) { const r = this.search(['user'], a); return a.ResultSetSize ? r.slice(0, a.ResultSetSize) : r; } },
  'New-ADUser': {
    params: USERP, pos: ['Name'], req: ['Name'], example: 'New-ADUser -Name "Lucas Ferreira" -SamAccountName lucas.ferreira -Path "OU=Financeiro,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local" -AccountPassword (ConvertTo-SecureString "CafeBrasil@2026" -AsPlainText -Force) -Enabled $true',
    run(a) {
      const name = one(a.Name);
      if (name == null || !String(name).trim()) perr("Cannot validate argument on parameter 'Name'. The argument is null or empty.", 'O -Name ficou vazio. Se veio de um CSV, confira o separador (-Delimiter ";") e os nomes das colunas.', 'ParameterArgumentValidationError');
      if (/@\{/.test(name)) perr(`The name provided is not a properly formed name: "${name}"`, 'Dentro de aspas, propriedade de objeto precisa de $( ): "$($_.Nome) $($_.Sobrenome)"');
      const tpl = a.Instance ? this.ident(a.Instance, ['user'], 'usuário modelo') : null;
      const pw = a.AccountPassword !== undefined ? secure(a.AccountPassword, 'AccountPassword') : null;
      const sam = one(a.SamAccountName) ?? name;
      const wantEnabled = a.Enabled !== undefined ? asBool(a.Enabled, 'Enabled') : false;
      if (wantEnabled && !pw) perr('Unable to update the password. The value provided for the new password does not meet the length, complexity, or history requirements of the domain.', 'Para criar a conta já habilitada, informe a senha com -AccountPassword (ConvertTo-SecureString "..." -AsPlainText -Force).');
      if (pw) this.d.checkPassword(pw, sam);
      const u = this.d.addUser({ name, sam, given: one(a.GivenName) ?? '', surname: one(a.Surname) ?? '', path: a.Path != null ? one(a.Path) : undefined, password: pw, enabled: wantEnabled });
      if (tpl) for (const k of ['department', 'title', 'company', 'office']) u.attrs[k] = tpl.attrs[k];
      u.attrs.enabled = wantEnabled && !!pw;
      const rest = { ...a }; delete rest.Enabled;
      applyUser(this, u, rest);
      if (a.UserPrincipalName === undefined) u.attrs.upn = `${sam}@${this.d.domain.dns}`;
      if (a.DisplayName === undefined) u.attrs.displayName = name;
      return a.PassThru ? this.obj(u) : null;
    },
  },
  'Set-ADUser': { params: USERP, pos: ['Identity'], pipe: 'Identity', run(a, input) { const us = this.idents(a, input, ['user'], 'usuário'); for (const u of us) applyUser(this, u, a); return a.PassThru ? us.map((u) => this.obj(u)) : null; } },
  'Remove-ADUser': { params: { Identity: ID }, pos: ['Identity'], pipe: 'Identity', run(a, input) { for (const u of this.idents(a, input, ['user'], 'usuário')) this.d.remove(u); } },
  'Enable-ADAccount': { params: { Identity: ID, PassThru: 'switch' }, pos: ['Identity'], pipe: 'Identity', run(a, input) { for (const o of this.idents(a, input, ['user', 'computer'], 'conta')) { if (o.type === 'user' && !o.attrs.password) perr('Unable to update the password. The value provided for the new password does not meet the length, complexity, or history requirements of the domain.', 'A conta não tem senha: defina com Set-ADAccountPassword -Reset antes de habilitar.'); o.attrs.enabled = true; } } },
  'Disable-ADAccount': { params: { Identity: ID, PassThru: 'switch' }, pos: ['Identity'], pipe: 'Identity', run(a, input) { for (const o of this.idents(a, input, ['user', 'computer'], 'conta')) { if (o.attrs.sam === 'Administrator') perr('Access is denied', 'Não desabilite o Administrator do domínio no laboratório (você ficaria trancado para fora).'); o.attrs.enabled = false; } } },
  'Unlock-ADAccount': { params: { Identity: ID, PassThru: 'switch' }, pos: ['Identity'], pipe: 'Identity', run(a, input) { for (const u of this.idents(a, input, ['user'], 'usuário')) this.d.unlock(u); } },
  'Set-ADAccountPassword': {
    params: { Identity: ID, Reset: 'switch', NewPassword: 'any', OldPassword: 'any', PassThru: 'switch' }, pos: ['Identity'], pipe: 'Identity',
    run(a, input) {
      if (!a.Reset && a.OldPassword === undefined) perr('Cannot prompt for the password in the laboratory.', 'Para o administrador trocar a senha de alguém, use -Reset: Set-ADAccountPassword ana.souza -Reset -NewPassword (ConvertTo-SecureString "Nova@2026" -AsPlainText -Force)');
      const pw = secure(a.NewPassword, 'NewPassword');
      for (const u of this.idents(a, input, ['user'], 'usuário')) { if (a.OldPassword !== undefined && secure(a.OldPassword, 'OldPassword') !== u.attrs.password) perr('The specified network password is not correct.', 'A senha antiga não confere.'); this.d.setPassword(u, pw); u.attrs.mustChange = false; }
    },
  },
  'Search-ADAccount': {
    params: { LockedOut: 'switch', AccountDisabled: 'switch', AccountInactive: 'switch', AccountExpired: 'switch', PasswordNeverExpires: 'switch', PasswordExpired: 'switch', TimeSpan: 'str', DateTime: 'any', UsersOnly: 'switch', ComputersOnly: 'switch', SearchBase: 'str', SearchScope: 'str' },
    run(a) {
      const d = this.d;
      const types = a.UsersOnly ? ['user'] : a.ComputersOnly ? ['computer'] : ['user', 'computer'];
      const inScope = this.scope(a);
      const limit = a.DateTime ? new Date(a.DateTime).getTime() : d.clock - (a.TimeSpan ? parseSpan(a.TimeSpan) / 1440 : 15) * DAYMS;
      const pred = a.LockedOut ? (o) => o.attrs.lockedOut : a.AccountDisabled ? (o) => !o.attrs.enabled : a.AccountInactive ? (o) => (o.attrs.lastLogon ?? o.created) < limit : a.AccountExpired ? (o) => o.attrs.accountExpires && o.attrs.accountExpires < d.clock : a.PasswordNeverExpires ? (o) => o.attrs.neverExpires : a.PasswordExpired ? (o) => o.type === 'user' && this.obj(o, '*').props.PasswordExpired : null;
      if (!pred) perr('Parameter set cannot be resolved using the specified named parameters.', 'Escolha o que procurar: -LockedOut, -AccountDisabled, -AccountInactive -TimeSpan 90.00:00:00, -PasswordNeverExpires ou -AccountExpired.', 'AmbiguousParameterSet');
      if (a.LockedOut && types.length === 2) types.pop();
      return d.all().filter((o) => types.includes(o.type) && !(o.attrs.sam === 'krbtgt') && inScope(o) && pred(o)).map((o) => {
        const f = this.obj(o, '*').props;
        return new PSObj('ADAccount', { AccountExpirationDate: f.AccountExpirationDate ?? null, DistinguishedName: f.DistinguishedName, Enabled: f.Enabled, LastLogonDate: f.LastLogonDate ?? null, LockedOut: !!o.attrs.lockedOut, Name: f.Name, ObjectClass: f.ObjectClass, ObjectGUID: f.ObjectGUID, PasswordExpired: !!f.PasswordExpired, PasswordNeverExpires: !!o.attrs.neverExpires, SamAccountName: f.SamAccountName, SID: f.SID, UserPrincipalName: f.UserPrincipalName }, { ref: o.guid, str: f.DistinguishedName });
      });
    },
  },
  // ---------------------------------------------------- grupos
  'Get-ADGroup': { params: { Identity: ID, Filter: 'any', SearchBase: 'str', SearchScope: 'str', Properties: 'any' }, pos: ['Identity'], run(a) { return this.search(['group'], a); } },
  'New-ADGroup': {
    params: { Name: 'str', SamAccountName: 'str', GroupScope: 'str', GroupCategory: 'str', Path: 'str', Description: 'str', DisplayName: 'str', PassThru: 'switch' }, pos: ['Name', 'GroupScope'], req: ['Name', 'GroupScope'], example: 'New-ADGroup -Name GG_Financeiro -GroupScope Global -GroupCategory Security -Path "OU=Grupos,OU=CafeBrasil,DC=cafebrasil,DC=local"',
    run(a) { const g = this.d.addGroup({ name: one(a.Name), sam: one(a.SamAccountName) ?? one(a.Name), scope: scopeOf(a.GroupScope), category: a.GroupCategory ? catOf(a.GroupCategory) : 'Security', path: a.Path != null ? one(a.Path) : undefined, description: a.Description ?? '' }); return a.PassThru ? this.obj(g) : null; },
  },
  'Set-ADGroup': {
    params: { Identity: ID, Description: 'str', GroupScope: 'str', GroupCategory: 'str', DisplayName: 'str', PassThru: 'switch' }, pos: ['Identity'], pipe: 'Identity',
    run(a, input) {
      for (const g of this.idents(a, input, ['group'], 'grupo')) {
        if (a.Description !== undefined) g.attrs.description = a.Description;
        if (a.GroupCategory !== undefined) g.attrs.category = catOf(a.GroupCategory);
        if (a.GroupScope !== undefined) {
          const to = scopeOf(a.GroupScope), from = g.attrs.scope;
          if (from === to) continue;
          if ((from === 'Global' && to === 'DomainLocal') || (from === 'DomainLocal' && to === 'Global')) perr('The group type cannot be changed directly; convert to Universal first.', `De ${from} para ${to} não dá direto: converta para Universal primeiro e depois para ${to}.`);
          const ms = g.attrs.members.map((m) => this.d.get(m)).filter(Boolean);
          if (to === 'Global' && ms.some((m) => m.type === 'group' && m.attrs.scope !== 'Global')) perr('A group with Universal members cannot be changed to Global.', 'Tire os grupos Universal de dentro dele antes.');
          if (to === 'Universal' && ms.some((m) => m.type === 'group' && m.attrs.scope === 'DomainLocal')) perr('A group with Domain Local members cannot be changed to Universal.', 'Tire os grupos Domain Local de dentro dele antes.');
          g.attrs.scope = to;
        }
      }
    },
  },
  'Remove-ADGroup': { params: { Identity: ID }, pos: ['Identity'], pipe: 'Identity', run(a, input) { for (const g of this.idents(a, input, ['group'], 'grupo')) this.d.remove(g); } },
  'Add-ADGroupMember': {
    params: { Identity: ID, Members: 'any', PassThru: 'switch' }, pos: ['Identity', 'Members'], req: ['Identity', 'Members'], example: 'Add-ADGroupMember -Identity GG_Financeiro -Members ana.souza,lucas.ferreira',
    run(a) { const g = this.ident(a.Identity, ['group'], 'grupo'); for (const m of list(a.Members)) this.d.member(g, this.ident(m, ['user', 'group', 'computer'], 'membro'), true); },
  },
  'Remove-ADGroupMember': { params: { Identity: ID, Members: 'any' }, pos: ['Identity', 'Members'], req: ['Identity', 'Members'], run(a) { const g = this.ident(a.Identity, ['group'], 'grupo'); for (const m of list(a.Members)) this.d.unmember(g, this.ident(m, ['user', 'group', 'computer'], 'membro')); } },
  'Add-ADPrincipalGroupMembership': { params: { Identity: ID, MemberOf: 'any' }, pos: ['Identity', 'MemberOf'], pipe: 'Identity', run(a, input) { for (const o of this.idents(a, input, ['user', 'group', 'computer'], 'objeto')) for (const g of list(a.MemberOf)) this.d.member(this.ident(g, ['group'], 'grupo'), o, true); } },
  'Remove-ADPrincipalGroupMembership': { params: { Identity: ID, MemberOf: 'any' }, pos: ['Identity', 'MemberOf'], pipe: 'Identity', run(a, input) { for (const o of this.idents(a, input, ['user', 'group', 'computer'], 'objeto')) for (const g of list(a.MemberOf)) this.d.unmember(this.ident(g, ['group'], 'grupo'), o); } },
  'Get-ADGroupMember': {
    params: { Identity: ID, Recursive: 'switch' }, pos: ['Identity'], pipe: 'Identity',
    run(a, input) {
      return this.idents(a, input, ['group'], 'grupo').flatMap((g) => (a.Recursive ? this.d.membersOf(g, true) : g.attrs.members.map((m) => this.d.get(m)).filter(Boolean))).map((m) => {
        const f = this.obj(m).props;
        return new PSObj('ADPrincipal', { distinguishedName: f.DistinguishedName, name: f.Name, objectClass: f.ObjectClass, objectGUID: f.ObjectGUID, SamAccountName: f.SamAccountName, SID: f.SID }, { ref: m.guid, str: f.DistinguishedName });
      });
    },
  },
  'Get-ADPrincipalGroupMembership': {
    params: { Identity: ID }, pos: ['Identity'], pipe: 'Identity',
    run(a, input) {
      return this.idents(a, input, ['user', 'group', 'computer'], 'objeto').flatMap((o) => this.d.groupsOf(o)).map((g) => { const f = this.obj(g).props; return new PSObj('ADGroup', { distinguishedName: f.DistinguishedName, GroupCategory: f.GroupCategory, GroupScope: f.GroupScope, name: f.Name, objectClass: 'group', objectGUID: f.ObjectGUID, SamAccountName: f.SamAccountName, SID: f.SID }, { ref: g.guid, str: f.DistinguishedName }); });
    },
  },
  // ---------------------------------------------------- computadores
  'Get-ADComputer': { params: { Identity: ID, Filter: 'any', SearchBase: 'str', SearchScope: 'str', Properties: 'any' }, pos: ['Identity'], run(a) { return this.search(['computer'], a); } },
  'New-ADComputer': { params: { Name: 'str', SamAccountName: 'str', Path: 'str', Enabled: 'bool', Description: 'str', PassThru: 'switch' }, pos: ['Name'], req: ['Name'], run(a) { const c = this.d.addComputer({ name: one(a.Name), path: a.Path != null ? one(a.Path) : undefined, enabled: a.Enabled === undefined ? true : asBool(a.Enabled, 'Enabled') }); if (a.Description) c.attrs.description = a.Description; const dc = this.d.find('Domain Computers', ['group']); if (dc) this.d.member(dc, c, true); return a.PassThru ? this.obj(c) : null; } },
  'Set-ADComputer': { params: { Identity: ID, Description: 'str', Enabled: 'bool' }, pos: ['Identity'], pipe: 'Identity', run(a, input) { for (const c of this.idents(a, input, ['computer'], 'computador')) { if (a.Description !== undefined) c.attrs.description = a.Description; if (a.Enabled !== undefined) c.attrs.enabled = asBool(a.Enabled, 'Enabled'); } } },
  'Remove-ADComputer': { params: { Identity: ID }, pos: ['Identity'], pipe: 'Identity', run(a, input) { for (const c of this.idents(a, input, ['computer'], 'computador')) this.d.remove(c); } },
  // ---------------------------------------------------- OUs e objetos
  'New-ADOrganizationalUnit': {
    params: { Name: 'str', Path: 'str', Description: 'str', ProtectedFromAccidentalDeletion: 'bool', PassThru: 'switch' }, pos: ['Name'], req: ['Name'], example: 'New-ADOrganizationalUnit -Name Financeiro -Path "OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local"',
    run(a) { const ou = this.d.addOU(one(a.Name), a.Path != null ? one(a.Path) : null, { protect: a.ProtectedFromAccidentalDeletion === undefined ? true : asBool(a.ProtectedFromAccidentalDeletion, 'ProtectedFromAccidentalDeletion'), description: a.Description ?? '' }); return a.PassThru ? this.obj(ou) : null; },
  },
  'Get-ADOrganizationalUnit': { params: { Identity: ID, Filter: 'any', SearchBase: 'str', SearchScope: 'str', Properties: 'any' }, pos: ['Identity'], run(a) { if (a.Identity !== undefined) return [this.obj(this.d.findContainer(one(a.Identity)) ?? perr('Cannot find an object with identity.', 'Informe o DN da OU.'), a.Properties)]; return this.search(['ou'], a); } },
  'Set-ADOrganizationalUnit': { params: { Identity: ID, Description: 'str', ProtectedFromAccidentalDeletion: 'bool' }, pos: ['Identity'], pipe: 'Identity', run(a, input) { for (const o of this.idents(a, input, ['ou'], 'OU')) { if (a.Description !== undefined) o.attrs.description = a.Description; if (a.ProtectedFromAccidentalDeletion !== undefined) o.attrs.protected = asBool(a.ProtectedFromAccidentalDeletion, 'ProtectedFromAccidentalDeletion'); } } },
  'Remove-ADOrganizationalUnit': { params: { Identity: ID, Recursive: 'switch' }, pos: ['Identity'], pipe: 'Identity', run(a, input) { for (const o of this.idents(a, input, ['ou'], 'OU')) this.d.remove(o, { recursive: !!a.Recursive }); } },
  'Set-ADObject': { params: { Identity: ID, Description: 'str', ProtectedFromAccidentalDeletion: 'bool' }, pos: ['Identity'], pipe: 'Identity', run(a, input) { for (const o of this.idents(a, input, ['user', 'group', 'computer', 'ou'], 'objeto')) { if (a.Description !== undefined) o.attrs.description = a.Description; if (a.ProtectedFromAccidentalDeletion !== undefined) o.attrs.protected = asBool(a.ProtectedFromAccidentalDeletion, 'ProtectedFromAccidentalDeletion'); } } },
  'Move-ADObject': {
    params: { Identity: ID, TargetPath: 'str', PassThru: 'switch' }, pos: ['Identity', 'TargetPath'], pipe: 'Identity', req: ['TargetPath'], example: 'Move-ADObject -Identity "CN=Ana Souza,CN=Users,DC=cafebrasil,DC=local" -TargetPath "OU=Financeiro,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local"  (ou: Get-ADUser ana.souza | Move-ADObject -TargetPath "...")',
    run(a, input) { const tp = one(a.TargetPath); if (!/=/.test(tp)) this.hintMsg = 'Dica: o certo é passar o DN completo no -TargetPath (ex.: "OU=Financeiro,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local"). O laboratório aceitou o nome curto porque só existe uma OU com esse nome.'; for (const o of this.idents(a, input, ['user', 'group', 'computer', 'ou'], 'objeto')) this.d.move(o, tp); },
  },
  'Remove-ADObject': { params: { Identity: ID, Recursive: 'switch' }, pos: ['Identity'], pipe: 'Identity', run(a, input) { for (const o of this.idents(a, input, ['user', 'group', 'computer', 'ou'], 'objeto')) this.d.remove(o, { recursive: !!a.Recursive }); } },
  'Rename-ADObject': { params: { Identity: ID, NewName: 'str' }, pos: ['Identity', 'NewName'], pipe: 'Identity', req: ['NewName'], run(a, input) { for (const o of this.idents(a, input, ['user', 'group', 'computer', 'ou'], 'objeto')) { if (this.d.all().some((x) => x.parent === o.parent && x.guid !== o.guid && lc(x.name) === lc(a.NewName))) perr('An attempt was made to add an object to the directory with a name that is already in use', 'Já existe um objeto com esse nome no mesmo lugar.'); o.name = a.NewName; if (o.type === 'user') o.attrs.displayName = a.NewName; } } },
  'Get-ADDomain': { params: { Identity: 'str' }, run() { const d = this.d; return new PSObj('ADDomain', { ComputersContainer: `CN=Computers,${d.domain.dn}`, DistinguishedName: d.domain.dn, DNSRoot: d.domain.dns, DomainControllersContainer: `OU=Domain Controllers,${d.domain.dn}`, DomainMode: 'Windows2016Domain', Forest: d.domain.dns, InfrastructureMaster: 'DC01.cafebrasil.local', Name: 'cafebrasil', NetBIOSName: d.domain.netbios, PDCEmulator: 'DC01.cafebrasil.local', RIDMaster: 'DC01.cafebrasil.local', UsersContainer: `CN=Users,${d.domain.dn}` }); } },
  'Get-ADDomainController': { params: { Identity: 'str', Filter: 'any' }, run() { return new PSObj('ADDomainController', { Domain: this.d.domain.dns, Enabled: true, Forest: this.d.domain.dns, HostName: 'DC01.cafebrasil.local', IPv4Address: '192.168.10.5', IsGlobalCatalog: true, Name: 'DC01', OperatingSystem: 'Windows Server 2022 Standard', Site: 'Default-First-Site-Name' }); } },
  'Get-ADDefaultDomainPasswordPolicy': {
    params: { Identity: 'str' },
    run() { const p = this.d.pwPolicy(); return new PSObj('ADDefaultDomainPasswordPolicy', { ComplexityEnabled: p.complexity, DistinguishedName: this.d.domain.dn, LockoutDuration: fmtSpanMin(p.lockoutMinutes), LockoutObservationWindow: fmtSpanMin(p.lockoutMinutes), LockoutThreshold: p.lockoutThreshold, MaxPasswordAge: p.maxAgeDays ? span(p.maxAgeDays) : '00:00:00', MinPasswordAge: '1.00:00:00', MinPasswordLength: p.minLength, PasswordHistoryCount: p.historyCount, ReversibleEncryptionEnabled: false }); },
  },
  'Set-ADDefaultDomainPasswordPolicy': {
    params: { Identity: 'str', MinPasswordLength: 'int', ComplexityEnabled: 'bool', MaxPasswordAge: 'str', MinPasswordAge: 'str', PasswordHistoryCount: 'int', LockoutThreshold: 'int', LockoutDuration: 'str', LockoutObservationWindow: 'str', ReversibleEncryptionEnabled: 'bool' }, pos: ['Identity'],
    run(a) {
      const g = this.d.gpo('Default Domain Policy');
      const p = (g.settings.computer.passwordPolicy ??= { ...this.d.pwPolicy() });
      if (a.MinPasswordLength !== undefined) { const n = asInt(a.MinPasswordLength, 'MinPasswordLength'); if (n < 0 || n > 14) perr('The value provided for MinPasswordLength is out of range (0-14) for the Default Domain Policy.', 'Na política do domínio o máximo é 14. (Para exigir mais, há as Fine-Grained Password Policies.)'); p.minLength = n; }
      if (a.ComplexityEnabled !== undefined) p.complexity = asBool(a.ComplexityEnabled, 'ComplexityEnabled');
      if (a.MaxPasswordAge !== undefined) p.maxAgeDays = Math.round(parseSpan(a.MaxPasswordAge) / 1440);
      if (a.PasswordHistoryCount !== undefined) p.historyCount = asInt(a.PasswordHistoryCount, 'PasswordHistoryCount');
      if (a.LockoutThreshold !== undefined) p.lockoutThreshold = asInt(a.LockoutThreshold, 'LockoutThreshold');
      if (a.LockoutDuration !== undefined) p.lockoutMinutes = parseSpan(a.LockoutDuration);
    },
  },
  // ---------------------------------------------------- GPO
  'Get-GPO': { params: { Name: 'str', Guid: 'str', All: 'switch' }, pos: ['Name'], run(a) { if (a.All || (a.Name === undefined && a.Guid === undefined)) { if (!a.All) perr('Cannot process command because of one or more missing mandatory parameters: Name.', 'Use Get-GPO -All (todas) ou Get-GPO -Name "Nome".'); return Object.values(this.d.gpos).map((g) => this.gpoObj(g)); } return this.gpoObj(this.gpoArg(a)); } },
  'New-GPO': { params: { Name: 'str', Comment: 'str' }, pos: ['Name'], req: ['Name'], run(a) { return this.gpoObj(this.d.newGPO(one(a.Name), { comment: a.Comment ?? '' })); } },
  'Remove-GPO': { params: { Name: 'str', Guid: 'str' }, pos: ['Name'], pipe: 'Name', run(a, input) { this.d.removeGPO(this.gpoArg(a, input).name); } },
  'Rename-GPO': { params: { Name: 'str', TargetName: 'str' }, pos: ['Name', 'TargetName'], req: ['TargetName'], run(a) { const g = this.gpoArg(a); if (Object.values(this.d.gpos).some((x) => lc(x.name) === lc(a.TargetName))) perr('A GPO with that name already exists.', 'Nome em uso.'); g.name = a.TargetName; return this.gpoObj(g); } },
  'Set-GPStatus': { params: { Name: 'str', Status: 'str' }, pos: ['Name'], req: ['Status'], run(a) { const g = this.gpoArg(a); const s = { allsettingsenabled: 'enabled', allsettingsdisabled: 'disabled', usersettingsdisabled: 'user-disabled', computersettingsdisabled: 'computer-disabled' }[lc(a.Status)]; if (!s) perr(`Invalid status ${a.Status}`, 'Use AllSettingsEnabled, UserSettingsDisabled, ComputerSettingsDisabled ou AllSettingsDisabled.'); g.status = s; } },
  'New-GPLink': {
    params: { Name: 'str', Guid: 'str', Target: 'str', LinkEnabled: 'str', Enforced: 'str', Order: 'int' }, pos: ['Name', 'Target'], pipe: 'Name', req: ['Target'], example: 'New-GPLink -Name "Mapear unidades" -Target "OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local"',
    run(a, input) {
      const g = this.gpoArg(a, input);
      const l = this.d.link(g.name, one(a.Target), { enabled: a.LinkEnabled === undefined ? true : yesNo(a.LinkEnabled), enforced: a.Enforced === undefined ? false : yesNo(a.Enforced) });
      if (a.Order !== undefined) this.d.setLinkOrder(g.name, one(a.Target), asInt(a.Order, 'Order'));
      return this.linkObj(l);
    },
  },
  'Set-GPLink': {
    params: { Name: 'str', Guid: 'str', Target: 'str', LinkEnabled: 'str', Enforced: 'str', Order: 'int' }, pos: ['Name', 'Target'], req: ['Target'],
    run(a) { const g = this.gpoArg(a); const l = this.d.getLink(g.name, one(a.Target)); if (a.LinkEnabled !== undefined) l.enabled = yesNo(a.LinkEnabled); if (a.Enforced !== undefined) l.enforced = yesNo(a.Enforced); if (a.Order !== undefined) this.d.setLinkOrder(g.name, one(a.Target), asInt(a.Order, 'Order')); return this.linkObj(l); },
  },
  'Remove-GPLink': { params: { Name: 'str', Guid: 'str', Target: 'str' }, pos: ['Name', 'Target'], req: ['Target'], run(a) { this.d.unlink(this.gpoArg(a).name, one(a.Target)); } },
  'Get-GPInheritance': {
    params: { Target: 'str' }, pos: ['Target'], req: ['Target'],
    run(a) {
      const d = this.d; const c = d.findContainer(one(a.Target)); const id = c?.guid ?? 'domain';
      const direct = d.links.filter((l) => l.target === id).sort((x, y) => x.order - y.order).map((l) => d.gpos[l.gpo].name);
      const inh = inheritedLinks(d, c).map((x, i) => `${i + 1}. ${x.name}${x.enforced ? ' [Enforced]' : ''} (${x.from})`);
      return new PSObj('GPInheritance', { Name: c ? c.name.toLowerCase() : d.domain.dns, ContainerType: c ? 'OU' : 'Domain', Path: c ? d.dn(c) : d.domain.dn, GpoInheritanceBlocked: c?.attrs.blockInheritance ? 'Yes' : 'No', GpoLinks: direct, InheritedGpoLinks: inh });
    },
  },
  'Set-GPInheritance': { params: { Target: 'str', IsBlocked: 'str' }, pos: ['Target'], req: ['Target', 'IsBlocked'], run(a) { this.d.setBlock(one(a.Target), yesNo(a.IsBlocked)); return CMDS['Get-GPInheritance'].run.call(this, { Target: a.Target }); } },
  'Set-GPPermission': {
    params: { Name: 'str', Guid: 'str', TargetName: 'str', TargetType: 'str', PermissionLevel: 'str', Replace: 'switch' }, pos: ['Name'], req: ['TargetName', 'PermissionLevel'], example: 'Set-GPPermission -Name "Impressora Diretoria" -TargetName GG_Diretoria -TargetType Group -PermissionLevel GpoApply',
    run(a) {
      const g = this.gpoArg(a);
      const p = this.d.resolvePrincipal(one(a.TargetName));
      const lvl = lc(a.PermissionLevel);
      if (!['gpoapply', 'gporead', 'gpoedit', 'gpoeditdeletemodifysecurity', 'none'].includes(lvl)) perr(`Cannot convert value "${a.PermissionLevel}" to type "GPPermissionType".`, 'Níveis: GpoApply (aplica e lê), GpoRead (só lê), GpoEdit, None.');
      const has = g.filter.includes(p);
      if (lvl === 'gpoapply') { if (!has) g.filter.push(p); }
      else if (has) { if (!a.Replace) perr(`The permission level for ${a.TargetName} is higher than ${a.PermissionLevel}. Use -Replace to lower it.`, 'Para tirar a permissão de aplicar (Apply) de quem já tem, use -Replace.'); g.filter = g.filter.filter((x) => x !== p); }
      return CMDS['Get-GPPermission'].run.call(this, { Name: g.name, TargetName: a.TargetName, TargetType: a.TargetType ?? 'Group' });
    },
  },
  'Get-GPPermission': {
    params: { Name: 'str', Guid: 'str', All: 'switch', TargetName: 'str', TargetType: 'str' }, pos: ['Name'],
    run(a) {
      const g = this.gpoArg(a);
      const rows = [...g.filter.map((p) => [this.d.principalName(p), 'GpoApply']), ['CAFEBRASIL\\Domain Admins', 'GpoEditDeleteModifySecurity'], ['NT AUTHORITY\\ENTERPRISE DOMAIN CONTROLLERS', 'GpoRead'], ...(g.filter.includes(WELL_KNOWN.AUTH.guid) ? [] : [['NT AUTHORITY\\Authenticated Users', 'GpoRead']])];
      const filt = a.TargetName ? rows.filter(([n]) => lc(n).endsWith(lc(String(a.TargetName).replace(/^.*\\/, '')))) : rows;
      return filt.map(([t, perm]) => new PSObj('GPPermission', { Trustee: t, TrusteeType: /Authenticated|ENTERPRISE/.test(t) ? 'WellKnownGroup' : 'Group', Permission: perm, Inherited: false }));
    },
  },
  'Get-GPOReport': { params: { Name: 'str', Guid: 'str', All: 'switch', ReportType: 'str', Path: 'str' }, pos: ['Name'], run(a) { return this.text(gpoReport(this.d, this.gpoArg(a))); } },
  'Set-GPRegistryValue': {
    params: { Name: 'str', Guid: 'str', Key: 'str', ValueName: 'str', Type: 'str', Value: 'any' }, pos: ['Name'], req: ['Key', 'ValueName', 'Value'],
    run(a) {
      const g = this.gpoArg(a);
      const hit = REGMAP.find(([k, v]) => k.test(a.Key) && v.test(a.ValueName));
      if (!hit) perr('This registry value is not simulated in the laboratory.', `Valores simulados: ${REGMAP.map(([, , s]) => s).join(', ')}. Veja os caminhos com Get-Help Set-GPRegistryValue.`);
      const [, , key, kind] = hit;
      const part = SETTINGS[key].part;
      g.settings[part][key] = kind === 'bool' ? Number(a.Value) !== 0 : kind === 'num' ? asInt(a.Value, 'Value') : String(a.Value);
      return this.gpoObj(g);
    },
  },
  'Remove-GPRegistryValue': { params: { Name: 'str', Key: 'str', ValueName: 'str' }, pos: ['Name'], req: ['Key', 'ValueName'], run(a) { const g = this.gpoArg(a); const hit = REGMAP.find(([k, v]) => k.test(a.Key) && v.test(a.ValueName)); if (hit) delete g.settings[SETTINGS[hit[2]].part][hit[2]]; return this.gpoObj(g); } },
  'Set-LabGPSetting': {
    params: { Name: 'str', Setting: 'str', Value: 'any', Remove: 'switch' }, pos: ['Name'], req: ['Setting'],
    run(a) {
      const g = this.gpoArg(a);
      const key = Object.keys(SETTINGS).find((k) => lc(k) === lc(a.Setting));
      if (!key || ['driveMaps', 'printers', 'passwordPolicy'].includes(key)) perr(`Unknown setting ${a.Setting}`, 'Configurações: usbBlock, screenLock, localAdmins, noControlPanel, noCmd, wallpaper (mapas de unidade: Set-LabGPDriveMap; impressoras: Set-LabGPPrinter).');
      const s = SETTINGS[key];
      if (a.Remove) delete g.settings[s.part][key];
      else g.settings[s.part][key] = s.kind === 'bool' ? (a.Value === undefined ? true : asBool(a.Value, 'Value')) : s.kind === 'number' ? asInt(a.Value, 'Value') : String(a.Value);
    },
  },
  'Set-LabGPDriveMap': {
    params: { Name: 'str', Letter: 'str', Path: 'str', Label: 'str', TargetGroup: 'str', Remove: 'switch' }, pos: ['Name'], req: ['Letter'], example: 'Set-LabGPDriveMap -Name "Mapear unidades" -Letter F -Path \\\\FS01\\Financeiro -TargetGroup GG_Financeiro',
    run(a) {
      const g = this.gpoArg(a);
      const letter = String(a.Letter).replace(':', '').toUpperCase();
      if (!/^[D-Z]$/.test(letter)) perr(`Invalid drive letter ${a.Letter}`, 'Use uma letra de D a Z.');
      const arr = (g.settings.user.driveMaps ??= []).filter((x) => x.letter !== letter);
      if (!a.Remove) {
        if (!a.Path || !/^\\\\[^\\]+\\[^\\]+/.test(a.Path)) perr(`Invalid location ${a.Path ?? ''}`, 'O caminho precisa ser de rede: \\\\FS01\\NomeDoCompartilhamento');
        if (a.TargetGroup) this.ident(a.TargetGroup, ['group'], 'grupo');
        arr.push({ letter, path: a.Path, label: a.Label ?? '', targetGroup: a.TargetGroup ?? null });
      }
      g.settings.user.driveMaps = arr;
      if (!arr.length) delete g.settings.user.driveMaps;
    },
  },
  'Set-LabGPPrinter': {
    params: { Name: 'str', Path: 'str', TargetGroup: 'str', Remove: 'switch' }, pos: ['Name'], req: ['Path'],
    run(a) { const g = this.gpoArg(a); if (a.TargetGroup) this.ident(a.TargetGroup, ['group'], 'grupo'); const arr = (g.settings.user.printers ??= []).filter((x) => lc(x.path) !== lc(a.Path)); if (!a.Remove) arr.push({ path: a.Path, targetGroup: a.TargetGroup ?? null }); g.settings.user.printers = arr; if (!arr.length) delete g.settings.user.printers; },
  },
  gpupdate: { native: true, run(args) { return this.text(`Updating policy...\n\nComputer Policy update has completed successfully.\nUser Policy update has completed successfully.\n${args.some((x) => /force/i.test(x)) ? '' : '\n'}(No laboratório as políticas valem na hora: o gpupdate roda sozinho a cada logon de teste.)`); } },
  'Invoke-GPUpdate': { params: { Computer: 'str', Force: 'switch', RandomDelayInMinutes: 'int' }, run() { return null; } },
  gpresult: {
    native: true,
    run(args) {
      const get = (flag) => { const i = args.findIndex((x) => lc(x) === `/${flag}`); return i >= 0 ? args[i + 1] : null; };
      if (!args.some((x) => /^\/(r|v|z)$/i.test(x))) return this.text('GPRESULT [/S system] [/USER username] [/SCOPE scope] /R\n\nNo laboratório: gpresult /r /user ana.souza /s PC-ANA');
      const user = get('user');
      const pc = get('s') ?? 'PC-ANA';
      if (!user) perr('Informe o usuário.', 'No laboratório você está no DC: diga de quem e de qual PC quer o resultado. Ex.: gpresult /r /user ana.souza /s PC-ANA', 'InvalidArgs');
      const u = this.ident(user, ['user'], 'usuário');
      const c = this.ident(pc, ['computer'], 'computador');
      const t = gpresultText(this.d, u, c, lc(get('scope') ?? ''));
      this.hooks.onGpresult?.(u, c);
      return this.text(t);
    },
  },
  // ---------------------------------------------------- DNS
  'Get-DnsServerZone': { params: { Name: 'str', ComputerName: 'str' }, pos: ['Name'], run() { return [new PSObj('Zone', { ZoneName: '_msdcs.cafebrasil.local', ZoneType: 'Primary', IsAutoCreated: false, IsDsIntegrated: true, IsReverseLookupZone: false, IsSigned: false }), new PSObj('Zone', { ZoneName: 'cafebrasil.local', ZoneType: 'Primary', IsAutoCreated: false, IsDsIntegrated: true, IsReverseLookupZone: false, IsSigned: false })]; } },
  'Get-DnsServerResourceRecord': {
    params: { ZoneName: 'str', Name: 'str', RRType: 'str', ComputerName: 'str' }, pos: ['Name'], req: ['ZoneName'],
    run(a) {
      const z = this.d.dns[lc(a.ZoneName)] ?? perr(`Failed to enumerate resource records in zone ${a.ZoneName} on server DC01.`, 'A zona do laboratório é cafebrasil.local.');
      return z.filter((r) => (!a.Name || lc(r.name) === lc(a.Name)) && (!a.RRType || lc(r.type) === lc(a.RRType))).map((r) => new PSObj('DnsRR', { HostName: r.name, RecordType: r.type, Type: { A: 1, NS: 2, CNAME: 5, SOA: 6, SRV: 33 }[r.type], Timestamp: r.sys ? null : '0', TimeToLive: '01:00:00', RecordData: r.data }));
    },
  },
  'Add-DnsServerResourceRecordA': {
    params: { ZoneName: 'str', Name: 'str', IPv4Address: 'str', CreatePtr: 'switch', AllowUpdateAny: 'switch', TimeToLive: 'str', ComputerName: 'str' }, req: ['ZoneName', 'Name', 'IPv4Address'], example: 'Add-DnsServerResourceRecordA -ZoneName cafebrasil.local -Name erp -IPv4Address 192.168.20.10',
    run(a) { if (!ipOk(a.IPv4Address)) perr(`Cannot process argument transformation on parameter 'IPv4Address'. Cannot convert value "${a.IPv4Address}" to type "System.Net.IPAddress".`, 'IP inválido: quatro números de 0 a 255.'); if (/\./.test(a.Name) && lc(a.Name).endsWith(lc(a.ZoneName))) a.Name = a.Name.slice(0, -(a.ZoneName.length + 1)); this.d.dnsAdd(a.ZoneName, a.Name, 'A', a.IPv4Address); },
  },
  'Add-DnsServerResourceRecordCName': {
    params: { ZoneName: 'str', Name: 'str', HostNameAlias: 'str', TimeToLive: 'str', ComputerName: 'str' }, req: ['ZoneName', 'Name', 'HostNameAlias'], example: 'Add-DnsServerResourceRecordCName -ZoneName cafebrasil.local -Name sistema -HostNameAlias erp.cafebrasil.local',
    run(a) { this.d.dnsAdd(a.ZoneName, a.Name, 'CNAME', String(a.HostNameAlias).replace(/\.$/, '')); },
  },
  'Remove-DnsServerResourceRecord': { params: { ZoneName: 'str', Name: 'str', RRType: 'str', RecordData: 'str', Force: 'switch', ComputerName: 'str' }, req: ['ZoneName', 'Name'], run(a) { if (this.d.dns[lc(a.ZoneName)]?.some((r) => lc(r.name) === lc(a.Name) && r.sys)) perr('Access denied', 'Registros do sistema (SOA/NS/SRV) não devem ser apagados.'); this.d.dnsRemove(a.ZoneName, a.Name, a.RRType ? String(a.RRType).toUpperCase() : null); } },
  'Resolve-DnsName': {
    params: { Name: 'str', Type: 'str', Server: 'str' }, pos: ['Name'], req: ['Name'],
    run(a) {
      const r = this.d.resolve(a.Name);
      this.hooks.onResolve?.(a.Name, r);
      if (!r.ok) perr(`${a.Name} : DNS name does not exist`, r.error, 'DNS_ERROR_RCODE_NAME_ERROR');
      return [...r.chain.filter((c) => c.includes('CNAME')).map((c) => { const p = c.split(' '); return new PSObj('DnsNameC', { Name: p[0], Type: 'CNAME', TTL: 3600, Section: 'Answer', NameHost: p[3] }, { view: 'table' }); }), ...r.ips.map((ip) => new PSObj('DnsNameA', { Name: r.name, Type: 'A', TTL: 3600, Section: 'Answer', IPAddress: ip }, { view: 'table' }))];
    },
  },
  nslookup: {
    native: true,
    run(args) {
      const name = args.find((x) => !x.startsWith('-'));
      if (!name) return this.text('Default Server:  dc01.cafebrasil.local\nAddress:  192.168.10.5\n\n(No laboratório: nslookup nome)');
      const r = this.d.resolve(name);
      this.hooks.onResolve?.(name, r);
      const head = 'Server:  dc01.cafebrasil.local\nAddress:  192.168.10.5\n';
      if (!r.ok) return this.text(`${head}\n*** dc01.cafebrasil.local can't find ${name}: Non-existent domain`);
      const aliases = r.chain.filter((c) => c.includes('CNAME')).map((c) => c.split(' ')[0]);
      return this.text(`${head}\nName:    ${r.name}\nAddress:  ${r.ips.join(', ')}${aliases.length ? `\nAliases:  ${aliases.join('\n          ')}` : ''}`);
    },
  },
  ping: {
    native: true,
    run(args) {
      const name = args.find((x) => !x.startsWith('-'));
      if (!name) return this.text('Usage: ping nome');
      if (ipOk(name)) return this.text(`\nPinging ${name} with 32 bytes of data:\nReply from ${name}: bytes=32 time<1ms TTL=128\nReply from ${name}: bytes=32 time<1ms TTL=128\n\nPing statistics for ${name}:\n    Packets: Sent = 2, Received = 2, Lost = 0 (0% loss)`);
      const r = this.d.resolve(name);
      this.hooks.onResolve?.(name, r);
      if (!r.ok) return this.text(`Ping request could not find host ${name}. Please check the name and try again.`);
      return this.text(`\nPinging ${r.name} [${r.ips[0]}] with 32 bytes of data:\nReply from ${r.ips[0]}: bytes=32 time<1ms TTL=128\nReply from ${r.ips[0]}: bytes=32 time<1ms TTL=128\n\nPing statistics for ${r.ips[0]}:\n    Packets: Sent = 2, Received = 2, Lost = 0 (0% loss)`);
    },
  },
  // ---------------------------------------------------- compartilhamentos (FS01)
  'New-SmbShare': {
    params: { Name: 'str', Path: 'str', FullAccess: 'any', ChangeAccess: 'any', ReadAccess: 'any', NoAccess: 'any', Description: 'str', FolderEnumerationMode: 'str', CimSession: 'str' }, req: ['Name', 'Path'], example: 'New-SmbShare -Name Financeiro -Path D:\\Dados\\Financeiro -ChangeAccess "Authenticated Users"',
    run(a) {
      const perms = [];
      for (const [k, acc] of [['FullAccess', 'Full'], ['ChangeAccess', 'Change'], ['ReadAccess', 'Read']]) for (const p of list(a[k])) perms.push({ principal: this.d.resolvePrincipal(p), access: acc, type: 'Allow' });
      for (const p of list(a.NoAccess)) perms.push({ principal: this.d.resolvePrincipal(p), access: 'Full', type: 'Deny' });
      if (!perms.length) perms.push({ principal: WELL_KNOWN.EVERYONE.guid, access: 'Read', type: 'Allow' });
      const s = this.d.addShare(a.Name, a.Path, perms);
      return new PSObj('SmbShare', { Name: s.name, ScopeName: '*', Path: s.path, Description: a.Description ?? '' });
    },
  },
  'Get-SmbShare': { params: { Name: 'str', CimSession: 'str' }, pos: ['Name'], run(a) { const sys = [['ADMIN$', 'C:\\Windows', 'Remote Admin'], ['C$', 'C:\\', 'Default share'], ['D$', 'D:\\', 'Default share'], ['IPC$', '', 'Remote IPC']]; const rows = [...sys.map(([n, p, dsc]) => new PSObj('SmbShare', { Name: n, ScopeName: '*', Path: p, Description: dsc })), ...Object.values(this.d.shares).map((s) => new PSObj('SmbShare', { Name: s.name, ScopeName: '*', Path: s.path, Description: '' }))]; return a.Name ? rows.filter((r) => lc(r.props.Name) === lc(a.Name)).concat(a.Name && !rows.some((r) => lc(r.props.Name) === lc(a.Name)) ? [this.d.share(a.Name)] : []) : rows; } },
  'Remove-SmbShare': { params: { Name: 'str', Force: 'switch', CimSession: 'str' }, pos: ['Name'], req: ['Name'], run(a) { const s = this.d.share(a.Name); delete this.d.shares[lc(s.name)]; } },
  'Get-SmbShareAccess': { params: { Name: 'str', CimSession: 'str' }, pos: ['Name'], req: ['Name'], run(a) { const s = this.d.share(a.Name); return s.share.map((p) => new PSObj('SmbShareAccess', { Name: s.name, ScopeName: '*', AccountName: this.d.principalName(p.principal), AccessControlType: p.type, AccessRight: p.access })); } },
  'Grant-SmbShareAccess': { params: { Name: 'str', AccountName: 'any', AccessRight: 'str', Force: 'switch', CimSession: 'str' }, pos: ['Name'], req: ['Name', 'AccountName', 'AccessRight'], run(a) { const s = this.d.share(a.Name); const acc = { full: 'Full', change: 'Change', read: 'Read' }[lc(a.AccessRight)] ?? perr(`Invalid AccessRight ${a.AccessRight}`, 'Use Full, Change ou Read.'); for (const n of list(a.AccountName)) { const p = this.d.resolvePrincipal(n); s.share = s.share.filter((x) => !(x.principal === p && x.type === 'Allow')); s.share.push({ principal: p, access: acc, type: 'Allow' }); } return CMDS['Get-SmbShareAccess'].run.call(this, { Name: a.Name }); } },
  'Revoke-SmbShareAccess': { params: { Name: 'str', AccountName: 'any', Force: 'switch', CimSession: 'str' }, pos: ['Name'], req: ['Name', 'AccountName'], run(a) { const s = this.d.share(a.Name); for (const n of list(a.AccountName)) { const p = this.d.resolvePrincipal(n); s.share = s.share.filter((x) => !(x.principal === p && x.type === 'Allow')); } return CMDS['Get-SmbShareAccess'].run.call(this, { Name: a.Name }); } },
  'Block-SmbShareAccess': { params: { Name: 'str', AccountName: 'any', Force: 'switch', CimSession: 'str' }, pos: ['Name'], req: ['Name', 'AccountName'], run(a) { const s = this.d.share(a.Name); for (const n of list(a.AccountName)) s.share.push({ principal: this.d.resolvePrincipal(n), access: 'Full', type: 'Deny' }); return CMDS['Get-SmbShareAccess'].run.call(this, { Name: a.Name }); } },
  'Unblock-SmbShareAccess': { params: { Name: 'str', AccountName: 'any', Force: 'switch', CimSession: 'str' }, pos: ['Name'], req: ['Name', 'AccountName'], run(a) { const s = this.d.share(a.Name); for (const n of list(a.AccountName)) { const p = this.d.resolvePrincipal(n); s.share = s.share.filter((x) => !(x.principal === p && x.type === 'Deny')); } return CMDS['Get-SmbShareAccess'].run.call(this, { Name: a.Name }); } },
  icacls: {
    native: true,
    run(args) {
      const path = args[0];
      if (!path) return this.text('ICACLS name [/grant[:r] Sid:perm[...]] [/deny Sid:perm [...]] [/remove[:g|:d] Sid[...]]\n\nperm: F (Full), M (Modify), RX (Read & execute), R (Read), W (Write)\nEx.: icacls D:\\Dados\\Financeiro /grant "CAFEBRASIL\\DL_Financeiro_M:(OI)(CI)M"');
      const s = this.d.share(path.replace(/\\$/, ''));
      const ok = () => this.text(`processed file: ${s.path}\nSuccessfully processed 1 files; Failed processing 0 files`);
      if (args.length === 1) {
        const lines = s.ntfs.map((e) => `${this.d.principalName(e.principal).replace(/^CAFEBRASIL\\Administrators$/, 'BUILTIN\\Administrators')}:${e.type === 'Deny' ? '(DENY)' : ''}(OI)(CI)(${e.rights})`);
        return this.text(`${s.path} ${lines.join(`\n${' '.repeat(s.path.length + 1)}`)}\n\nSuccessfully processed 1 files; Failed processing 0 files`);
      }
      for (let i = 1; i < args.length; i++) {
        const sw = lc(args[i]);
        if (/^\/inheritance/.test(sw)) continue;
        const m = sw.match(/^\/(grant|deny|remove)(?::([rgd]))?$/);
        if (!m) perr(`Invalid parameter "${args[i]}"`, 'Use /grant, /deny ou /remove.', 'InvalidArgs');
        const val = args[++i];
        if (!val) perr('Missing value.', 'Ex.: /grant "CAFEBRASIL\\Grupo:(OI)(CI)M"', 'InvalidArgs');
        if (m[1] === 'remove') {
          const p = this.d.resolvePrincipal(val.replace(/:.*$/, ''));
          s.ntfs = s.ntfs.filter((e) => !(e.principal === p && (!m[2] || (m[2] === 'g' ? e.type === 'Allow' : e.type === 'Deny'))));
          continue;
        }
        const mm = val.match(/^(.+?):((?:\([A-Z]+\))*)\(?([A-Z]+)\)?$/i);
        if (!mm) perr(`Invalid parameter "${val}"`, 'Formato: "CAFEBRASIL\\Grupo:(OI)(CI)M"  (F = total, M = modificar, RX = ler)', 'InvalidArgs');
        const rights = { f: 'F', m: 'M', rx: 'R', r: 'R', w: 'M' }[lc(mm[3])] ?? perr(`Invalid permission ${mm[3]}`, 'Permissões: F, M, RX, R ou W.', 'InvalidArgs');
        const p = this.d.resolvePrincipal(mm[1]);
        const type = m[1] === 'grant' ? 'Allow' : 'Deny';
        if (m[2] === 'r' || type === 'Allow') s.ntfs = s.ntfs.filter((e) => !(e.principal === p && e.type === type));
        s.ntfs.push({ principal: p, rights, type });
      }
      return ok();
    },
  },
  // ---------------------------------------------------- testes do laboratório
  'Test-LabLogon': {
    params: { User: 'str', Computer: 'str', Password: 'str', NewPassword: 'str' }, req: ['User', 'Computer', 'Password'], example: 'Test-LabLogon -User ana.souza -Computer PC-ANA -Password CafeBrasil@2026',
    run(a) {
      const r = this.d.logon(a.User, a.Computer, a.Password, { newPassword: a.NewPassword });
      this.hooks.onLogon?.(a.User, a.Computer, r);
      return this.text(`${r.steps.map((s) => `${s.ok === true ? '[ OK ]' : s.ok === null ? '[ !! ]' : '[FALHA]'} ${s.title}${s.detail ? `\n        ${s.detail}` : ''}`).join('\n')}\n\n${r.ok ? '✔' : '✖'} ${r.message}`);
    },
  },
  'Test-LabAccess': {
    params: { User: 'str', Share: 'str', Write: 'switch' }, req: ['User', 'Share'], example: 'Test-LabAccess -User ana.souza -Share Financeiro -Write',
    run(a) { const r = this.d.access(a.User, a.Share, a.Write ? 'write' : 'read'); this.hooks.onAccess?.(a.User, a.Share, a.Write ? 'write' : 'read', r); return this.text(`${r.ok ? '✔ PERMITIDO' : '✖ NEGADO'}: ${a.User} ${a.Write ? 'gravar em' : 'ler'} \\\\FS01\\${this.d.share(a.Share).name}\n  ${r.reason}`); },
  },
  // ---------------------------------------------------- eventos
  'Get-EventLog': {
    params: { LogName: 'str', InstanceId: 'any', Newest: 'int', ComputerName: 'str' }, pos: ['LogName'], req: ['LogName'],
    run(a) {
      if (lc(a.LogName) !== 'security') return [];
      let ev = [...this.d.events].reverse();
      if (a.InstanceId !== undefined) { const ids = list(a.InstanceId).map(Number); ev = ev.filter((e) => ids.includes(e.id)); }
      if (a.Newest) ev = ev.slice(0, a.Newest);
      return ev.map((e, i) => new PSObj('EventLogEntry', { Index: 5000 + this.d.events.indexOf(e), Time: new Date(e.t), EntryType: e.id === 4625 ? 'FailureAudit' : 'SuccessAudit', Source: 'Microsoft-Windows-Security-Auditing', InstanceID: e.id, Message: e.msg }, { str: e.msg }));
    },
  },
  'Get-WinEvent': {
    params: { LogName: 'str', FilterHashtable: 'any', MaxEvents: 'int', ComputerName: 'str' }, pos: ['LogName'],
    run(a) {
      const h = a.FilterHashtable ?? {};
      const log = a.LogName ?? h.LogName ?? h.logname;
      if (!log) perr('Specify LogName or FilterHashtable.', "Ex.: Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4740}");
      if (lc(log) !== 'security') return [];
      const ids = h.Id ?? h.id;
      let ev = [...this.d.events].reverse();
      if (ids != null) ev = ev.filter((e) => list(ids).map(Number).includes(e.id));
      if (a.MaxEvents) ev = ev.slice(0, a.MaxEvents);
      if (!ev.length) perr('No events were found that match the specified selection criteria.', 'Nenhum evento com esse filtro.', 'NoMatchingEventsFound');
      return ev.map((e) => new PSObj('EventLogRecord', { TimeCreated: new Date(e.t), Id: e.id, LevelDisplayName: 'Information', Message: e.msg }, { str: e.msg }));
    },
  },
  // ---------------------------------------------------- utilitários do PowerShell
  'ConvertTo-SecureString': { params: { String: 'str', AsPlainText: 'switch', Force: 'switch', Key: 'any' }, pos: ['String'], pipe: 'String', run(a, input) { const s = a.String ?? input?.[0]; if (!a.AsPlainText) perr('Input string was not in a correct format.', 'Para texto puro use: ConvertTo-SecureString "Senha" -AsPlainText -Force'); if (!a.Force) perr('The system cannot protect plain text input. To suppress this warning and convert the plain text to a SecureString, reissue the command specifying the Force parameter.', 'Faltou o -Force no final.'); return { secure: String(s) }; } },
  'Read-Host': { params: { Prompt: 'str', AsSecureString: 'switch' }, pos: ['Prompt'], run() { perr('Read-Host não é interativo no laboratório.', 'Use: (ConvertTo-SecureString "Senha@123" -AsPlainText -Force)'); } },
  'Select-Object': {
    params: { Property: 'any', First: 'int', Last: 'int', ExpandProperty: 'str', Unique: 'switch', Skip: 'int' }, pos: ['Property'],
    run(a, input) {
      let items = input;
      if (a.Skip) items = items.slice(a.Skip);
      if (a.First) items = items.slice(0, a.First);
      if (a.Last) items = items.slice(-a.Last);
      if (a.ExpandProperty) return items.flatMap((o) => list(this.prop(o, a.ExpandProperty)));
      if (a.Property === undefined) return items;
      const props = list(a.Property);
      if (props.includes('*')) return items;
      const out = items.map((o) => { const p = {}; for (const k of props) { if (k && typeof k === 'object' && !(k instanceof PSObj)) { const n = k.Name ?? k.N ?? k.Label ?? k.L; const e = k.Expression ?? k.E; p[n] = e?.block ? this.runBlock(e, o)[0] : this.prop(o, e); } else p[(o instanceof PSObj && keyOf(o, k)) || k] = this.prop(o, k); } return new PSObj('Selected', p, { ref: o?.ref }); });
      if (a.Unique) { const seen = new Set(); return out.filter((o) => { const k = JSON.stringify(Object.values(o.props).map(fmtVal)); if (seen.has(k)) return false; seen.add(k); return true; }); }
      return out;
    },
  },
  'Where-Object': {
    params: { FilterScript: 'any', Property: 'str', Value: 'any', EQ: 'switch', NE: 'switch', Like: 'switch', NotLike: 'switch', GT: 'switch', LT: 'switch', GE: 'switch', LE: 'switch', Match: 'switch', Contains: 'switch' }, pos: ['FilterScript', 'Value'],
    run(a, input) {
      if (a.FilterScript?.block != null) return input.filter((o) => truthy(this.runBlock(a.FilterScript, o)[0]));
      const prop = a.Property ?? a.FilterScript;
      const op = ['EQ', 'NE', 'Like', 'NotLike', 'GT', 'LT', 'GE', 'LE', 'Match', 'Contains'].find((k) => a[k]);
      if (!prop) perr('Cannot bind argument to parameter.', 'Formato: Where-Object { $_.Enabled -eq $true }  ou  Where-Object Enabled -eq $true');
      if (!op) return input.filter((o) => truthy(this.prop(o, prop)));
      return input.filter((o) => compare(this.prop(o, prop), lc(op), a.Value));
    },
  },
  'ForEach-Object': {
    params: { Process: 'any', MemberName: 'str', Begin: 'any', End: 'any' }, pos: ['Process'],
    run(a, input) {
      if (a.Process?.block == null) { const m = a.MemberName ?? a.Process; return input.flatMap((o) => list(this.prop(o, m))); }
      const out = [];
      if (a.Begin?.block) out.push(...this.runBlock(a.Begin, null));
      for (const o of input) out.push(...this.runBlock(a.Process, o));
      if (a.End?.block) out.push(...this.runBlock(a.End, null));
      return out;
    },
  },
  'Sort-Object': { params: { Property: 'any', Descending: 'switch', Unique: 'switch' }, pos: ['Property'], run(a, input) { const p = list(a.Property)[0]; const key = (o) => scalar(p ? this.prop(o, p) : o) ?? ''; const r = [...input].sort((x, y) => { const kx = key(x), ky = key(y); return (typeof kx === 'number' && typeof ky === 'number' ? kx - ky : String(fmtVal(kx)).localeCompare(String(fmtVal(ky)), 'pt-BR')); }); if (a.Descending) r.reverse(); return r; } },
  'Measure-Object': { params: { Property: 'str', Sum: 'switch', Average: 'switch', Maximum: 'switch', Minimum: 'switch' }, pos: ['Property'], run(a, input) { const nums = a.Property ? input.map((o) => Number(this.prop(o, a.Property))).filter(Number.isFinite) : []; return new PSObj('Measure', { Count: input.length, Average: a.Average ? nums.reduce((s, x) => s + x, 0) / (nums.length || 1) : null, Sum: a.Sum ? nums.reduce((s, x) => s + x, 0) : null, Maximum: a.Maximum ? Math.max(...nums) : null, Minimum: a.Minimum ? Math.min(...nums) : null, Property: a.Property ?? null }); } },
  'Group-Object': { params: { Property: 'str', NoElement: 'switch' }, pos: ['Property'], run(a, input) { const m = new Map(); for (const o of input) { const k = fmtVal(this.prop(o, a.Property)); if (!m.has(k)) m.set(k, []); m.get(k).push(o); } return [...m].map(([k, g]) => new PSObj('Group', { Count: g.length, Name: k, Group: `{${g.map(toStr).slice(0, 3).join(', ')}${g.length > 3 ? '...' : ''}}` })); } },
  'Format-Table': { params: { Property: 'any', AutoSize: 'switch', Wrap: 'switch' }, pos: ['Property'], run(a, input) { if (!input.length) return null; const objs = input.filter((o) => o instanceof PSObj); return this.text(this.formatObjs(objs, a.Property ? list(a.Property) : null, 'table')); } },
  'Format-List': { params: { Property: 'any' }, pos: ['Property'], run(a, input) { if (!input.length) return null; const objs = input.filter((o) => o instanceof PSObj); const props = a.Property && !list(a.Property).includes('*') ? list(a.Property) : list(a.Property).includes('*') ? Object.keys(objs[0].props) : null; return this.text(this.formatObjs(objs, props, 'list')); } },
  'Write-Host': { params: { Object: 'any', ForegroundColor: 'str', NoNewline: 'switch' }, pos: ['Object'], run(a) { this.buf.push(list(a.Object).map(toStr).join(' ')); return null; } },
  'Write-Output': { params: { InputObject: 'any' }, pos: ['InputObject'], run(a, input) { return a.InputObject !== undefined ? list(a.InputObject) : input; } },
  'Get-Date': { params: { Format: 'str' }, run() { return new Date(this.d.clock); } },
  'Import-Csv': {
    params: { Path: 'str', Delimiter: 'str', Encoding: 'str' }, pos: ['Path'], req: ['Path'],
    run(a) {
      const txt = this.readFile(a.Path);
      const delim = a.Delimiter ?? ',';
      const lines = txt.split('\n').filter((l) => l.trim());
      const head = lines[0].split(delim);
      if (delim === ',' && lines[0].includes(';')) this.hintMsg = 'Esse arquivo usa ponto e vírgula (;) como separador (padrão do Excel em português). Use: Import-Csv ... -Delimiter ";"';
      return lines.slice(1).map((l) => { const c = l.split(delim); const o = {}; head.forEach((h, i) => { o[h.trim()] = (c[i] ?? '').trim(); }); return new PSObj('CsvRow', o); });
    },
  },
  'Export-Csv': { params: { Path: 'str', Delimiter: 'str', NoTypeInformation: 'switch', Encoding: 'str' }, pos: ['Path'], req: ['Path'], run(a, input) { const dl = a.Delimiter ?? ','; const objs = input.filter((o) => o instanceof PSObj); const keys = objs.length ? Object.keys(objs[0].props) : []; this.files[lc(this.abs(a.Path))] = `${keys.map((k) => `"${k}"`).join(dl)}\n${objs.map((o) => keys.map((k) => `"${fmtVal(o.props[k])}"`).join(dl)).join('\n')}\n`; return null; } },
  'Get-Content': { params: { Path: 'str' }, pos: ['Path'], req: ['Path'], run(a) { return this.readFile(a.Path).replace(/\n$/, '').split('\n'); } },
  'Get-ChildItem': {
    params: { Path: 'str' }, pos: ['Path'],
    run(a) {
      const base = lc(this.abs(a.Path ?? this.cwd)).replace(/\\$/, '');
      const names = new Set();
      for (const f of Object.keys(this.files)) if (f.startsWith(`${base}\\`)) names.add(f.slice(base.length + 1).split('\\')[0]);
      if (!names.size) return this.text(`\n    Directory: ${this.abs(a.Path ?? this.cwd)}\n\n(vazio)`);
      return this.text(`\n    Directory: ${this.abs(a.Path ?? this.cwd)}\n\nMode                 LastWriteTime         Length Name\n----                 -------------         ------ ----\n${[...names].map((n) => (this.files[`${base}\\${n}`] != null ? `-a----        ${fmtDate(new Date(this.d.clock)).slice(0, 16)}  ${String(this.files[`${base}\\${n}`].length).padStart(13)} ${n}` : `d-----        ${fmtDate(new Date(this.d.clock)).slice(0, 16)}                ${n}`)).join('\n')}`);
    },
  },
  'Set-Location': { params: { Path: 'str' }, pos: ['Path'], run(a) { if (!a.Path) return null; const p = this.abs(a.Path).replace(/\\$/, ''); this.cwd = /^[a-z]:$/i.test(p) ? `${p}\\` : p; return null; } },
  'Clear-Host': { params: {}, run() { this.cleared = true; this.buf = []; return null; } },
  'Import-Module': { params: { Name: 'str' }, pos: ['Name'], run() { return null; } },
  'Get-History': { params: {}, run() { return this.history.slice(0, -1).map((l, i) => new PSObj('History', { Id: i + 1, CommandLine: l })); } },
  whoami: { native: true, run(args) { if (args.includes('/groups')) return this.text('CAFEBRASIL\\Domain Admins\nCAFEBRASIL\\Enterprise Admins\nBUILTIN\\Administrators'); return this.text('cafebrasil\\administrator'); } },
  hostname: { native: true, run() { return this.text('DC01'); } },
  net: {
    native: true,
    run(args) {
      if (lc(args[0]) !== 'user' || !args[1]) return this.text('No laboratório: net user nome.de.logon /domain');
      const u = this.ident(args[1], ['user'], 'usuário');
      const f = this.obj(u, '*').props;
      const yn = (b) => (b ? 'Yes' : 'No');
      return this.text(`User name                    ${u.attrs.sam}\nFull Name                    ${u.name}\nComment                      ${u.attrs.description ?? ''}\nAccount active               ${yn(u.attrs.enabled)}${u.attrs.lockedOut ? ' (Locked)' : ''}\nAccount expires              ${f.AccountExpirationDate ? fmtDate(f.AccountExpirationDate) : 'Never'}\n\nPassword last set            ${f.PasswordLastSet ? fmtDate(f.PasswordLastSet) : '(must change)'}\nPassword expires             ${u.attrs.neverExpires ? 'Never' : f.PasswordExpired ? 'Expired' : 'Policy'}\nUser may change password     ${yn(!u.attrs.cannotChange)}\n\nLast logon                   ${f.LastLogonDate ? fmtDate(f.LastLogonDate) : 'Never'}\n\nGlobal Group memberships     ${this.d.groupsOf(u).filter((g) => g.attrs.scope === 'Global').map((g) => `*${g.name}`).join('  ') || '*None'}\nThe command completed successfully.`);
    },
  },
  'Get-Command': { params: { Name: 'str', Module: 'str', Verb: 'str', Noun: 'str' }, pos: ['Name'], run(a) { const mods = moduleOf; let names = Object.keys(CMDS).filter((n) => /^[A-Z]/.test(n)); if (a.Name) names = names.filter((n) => wild(a.Name).test(n)); if (a.Module) names = names.filter((n) => lc(mods(n)) === lc(a.Module)); if (a.Verb) names = names.filter((n) => wild(a.Verb).test(n.split('-')[0])); if (a.Noun) names = names.filter((n) => wild(a.Noun).test(n.split('-')[1] ?? '')); return names.map((n) => new PSObj('Cmd', { CommandType: 'Cmdlet', Name: n, Version: '1.0.0.0', Source: mods(n) })); } },
  'Get-Help': { params: { Name: 'str', Examples: 'switch', Full: 'switch' }, pos: ['Name'], run(a) { return this.text(help(a.Name)); } },
};

function moduleOf(n) {
  if (/-AD|ADAccount|ADDefault/.test(n)) return 'ActiveDirectory';
  if (/GP|LabGP/.test(n)) return 'GroupPolicy';
  if (/Dns/.test(n)) return 'DnsServer';
  if (/Smb/.test(n)) return 'SmbShare';
  if (/Test-Lab/.test(n)) return 'Cracha (laboratório)';
  return 'Microsoft.PowerShell';
}

Shell.prototype.abs = function abs(p) {
  const s = String(p).replace(/\//g, '\\');
  if (/^[a-z]:/i.test(s)) return s;
  if (s.startsWith('.\\')) return `${this.cwd.replace(/\\$/, '')}\\${s.slice(2)}`;
  return `${this.cwd.replace(/\\$/, '')}\\${s}`;
};
Shell.prototype.readFile = function readFile(p) {
  const t = this.files[lc(this.abs(p))];
  if (t == null) perr(`Cannot find path '${this.abs(p)}' because it does not exist.`, `Arquivo não encontrado. Os arquivos do laboratório estão em C:\\RH (dir C:\\RH).`, 'PathNotFound');
  return t;
};

/** Lista de GPOs herdadas por um container (como a aba "Group Policy Inheritance"). */
export function inheritedLinks(d, c) {
  const chain = [];
  const levels = [null];
  let cur = c;
  const up = [];
  while (cur) { up.unshift(cur); cur = cur.parent ? d.get(cur.parent) : null; }
  levels.push(...up);
  let acc = [];
  for (const lv of levels) {
    if (lv && lv.type !== 'ou') continue;
    if (lv?.attrs.blockInheritance) acc = acc.filter((x) => x.enforced);
    const id = lv?.guid ?? 'domain';
    const ls = d.links.filter((l) => l.target === id && l.enabled).sort((x, y) => y.order - x.order);
    for (const l of ls) acc.push({ name: d.gpos[l.gpo].name, enforced: l.enforced, from: lv ? lv.name : d.domain.dns, depth: lv ? up.indexOf(lv) + 1 : 0, gpo: l.gpo });
  }
  // precedência: Enforced primeiro (o mais alto vence), depois os normais do mais próximo para o mais distante
  const enf = acc.filter((x) => x.enforced).sort((x, y) => x.depth - y.depth);
  const normal = acc.filter((x) => !x.enforced).reverse();
  chain.push(...enf, ...normal);
  return chain;
}

export function describeSettings(d, g) {
  const lines = [];
  for (const part of ['computer', 'user']) {
    const s = g.settings[part];
    const keys = Object.keys(s);
    lines.push(`${part === 'computer' ? 'Computer Configuration' : 'User Configuration'}${g.status === 'disabled' || g.status === `${part}-disabled` ? ' (Disabled)' : ' (Enabled)'}`);
    if (!keys.length) { lines.push('    No settings defined.'); continue; }
    for (const k of keys) {
      const def = SETTINGS[k];
      const v = s[k];
      if (k === 'passwordPolicy') lines.push(`    ${def.path}`, `        Minimum password length: ${v.minLength} characters`, `        Password must meet complexity requirements: ${v.complexity ? 'Enabled' : 'Disabled'}`, `        Maximum password age: ${v.maxAgeDays} days`, `        Enforce password history: ${v.historyCount} passwords remembered`, `        Account lockout threshold: ${v.lockoutThreshold} invalid logon attempts`, `        Account lockout duration: ${v.lockoutMinutes} minutes`);
      else if (k === 'driveMaps') lines.push(`    ${def.path}`, ...v.map((m) => `        ${m.letter}: → ${m.path}${m.label ? ` ("${m.label}")` : ''}${m.targetGroup ? `   [Item-level targeting: the user is a member of CAFEBRASIL\\${m.targetGroup}]` : ''}`));
      else if (k === 'printers') lines.push(`    ${def.path}`, ...v.map((m) => `        ${m.path}${m.targetGroup ? `   [Item-level targeting: CAFEBRASIL\\${m.targetGroup}]` : ''}`));
      else lines.push(`    ${def.path}`, `        ${def.label}: ${v === true ? 'Enabled' : v === false ? 'Disabled' : `Enabled (${v}${def.unit ? ` ${def.unit}` : ''})`}`);
    }
  }
  return lines.join('\n');
}

export function gpoReport(d, g) {
  const links = d.links.filter((l) => l.gpo === g.guid);
  return `${g.name}\nData collected on: ${fmtDate(new Date(d.clock))}\n\nGeneral\n    GPO Status: ${{ enabled: 'Enabled', disabled: 'All settings disabled', 'user-disabled': 'User configuration settings disabled', 'computer-disabled': 'Computer configuration settings disabled' }[g.status]}\n    Unique ID: ${g.guid}\n\nLinks\n${links.length ? links.map((l) => `    ${l.target === 'domain' ? d.domain.dns : d.canonical(l.target)}   Enforced: ${l.enforced ? 'Yes' : 'No'}   Link Status: ${l.enabled ? 'Enabled' : 'Disabled'}`).join('\n') : '    (nenhum vínculo: esta GPO não se aplica a ninguém)'}\n\nSecurity Filtering\n${g.filter.map((p) => `    ${d.principalName(p)}`).join('\n') || '    (vazio: não se aplica a ninguém)'}\n\n${describeSettings(d, g)}`;
}

export function gpresultText(d, u, c, scope = '') {
  const ru = d.rsop(u), rc = d.rsop(c);
  const now = fmtDate(new Date(d.clock));
  const block = (r, obj, title) => `${title}\n${'-'.repeat(title.length)}\n    ${d.dn(obj)}\n    Last time Group Policy was applied: ${now}\n    Group Policy was applied from:      DC01.cafebrasil.local\n    Domain Name:                        CAFEBRASIL\n\n    Applied Group Policy Objects\n    -----------------------------\n${r.applied.map((a) => `        ${a.gpo.name}`).reverse().join('\n') || '        N/A'}\n\n    The following GPOs were not applied because they were filtered out\n    -------------------------------------------------------------------\n${r.denied.map((x) => `        ${x.gpo.name}\n            Filtering:  ${x.reason}`).join('\n') || '        N/A'}\n\n    The ${obj.type === 'user' ? 'user' : 'computer'} is a part of the following security groups\n    ---------------------------------------------------\n${[...d.groupsOf(obj, true).map((g) => g.name), 'Authenticated Users', 'Everyone'].map((g) => `        ${g}`).join('\n')}`;
  const parts = [`\nMicrosoft (R) Windows (R) Operating System Group Policy Result tool v2.0\n\nRSOP data for CAFEBRASIL\\${u.attrs.sam} on ${c.name} : Logging Mode\n${'-'.repeat(60)}\n`];
  if (scope !== 'user') parts.push(block(rc, c, 'COMPUTER SETTINGS'));
  if (scope !== 'computer') parts.push(block(ru, u, 'USER SETTINGS'));
  return parts.join('\n\n');
}

function help(name) {
  if (name) {
    const k = Object.keys(CMDS).find((x) => lc(x) === lc(ALIASES[lc(name)] ?? name));
    if (!k) return `Get-Help : Get-Help could not find ${name} in a help file in this session.\n💡 Digite Get-Help sem nada para ver os comandos.`;
    const s = CMDS[k];
    return `\nNAME\n    ${k}\n\nSYNTAX\n    ${k} ${Object.entries(s.params ?? {}).map(([p, t]) => (t === 'switch' ? `[-${p}]` : `${(s.req ?? []).includes(p) ? '' : '['}-${p} <${t === 'bool' ? 'bool' : t === 'int' ? 'int' : 'string'}>${(s.req ?? []).includes(p) ? '' : ']'}`)).join(' ')}\n\nMODULE\n    ${moduleOf(k)}${s.example ? `\n\nEXAMPLE\n    ${s.example}` : ''}`;
  }
  return `
COMANDOS DO LABORATÓRIO (Get-Help <comando> mostra a sintaxe)

Usuários     Get-ADUser · New-ADUser · Set-ADUser · Remove-ADUser
             Enable-ADAccount · Disable-ADAccount · Unlock-ADAccount
             Set-ADAccountPassword -Reset · Search-ADAccount
Grupos       Get-ADGroup · New-ADGroup · Set-ADGroup · Remove-ADGroup
             Add-ADGroupMember · Remove-ADGroupMember · Get-ADGroupMember [-Recursive]
             Get-ADPrincipalGroupMembership
Estrutura    New-ADOrganizationalUnit · Get-ADOrganizationalUnit · Move-ADObject
             Rename-ADObject · Remove-ADObject · Set-ADObject · Get-ADComputer · New-ADComputer
             Get-ADDomain · Get-ADDefaultDomainPasswordPolicy · Set-ADDefaultDomainPasswordPolicy
GPO          Get-GPO · New-GPO · Remove-GPO · New-GPLink · Set-GPLink · Remove-GPLink
             Get-GPInheritance · Set-GPInheritance · Set-GPPermission · Get-GPPermission
             Get-GPOReport · Set-GPRegistryValue · gpresult /r · gpupdate /force
             (só no laboratório: Set-LabGPSetting · Set-LabGPDriveMap · Set-LabGPPrinter)
DNS          Get-DnsServerResourceRecord · Add-DnsServerResourceRecordA
             Add-DnsServerResourceRecordCName · Remove-DnsServerResourceRecord
             Resolve-DnsName · nslookup · ping
Pastas       New-SmbShare · Get-SmbShare · Get-SmbShareAccess · Grant-SmbShareAccess
             Revoke-SmbShareAccess · Block-SmbShareAccess · icacls
Testes       Test-LabLogon · Test-LabAccess · Get-EventLog -LogName Security
Pipeline     | Where-Object · Select-Object · Sort-Object · Measure-Object · ForEach-Object
             Format-Table · Format-List · Group-Object · Import-Csv · Export-Csv

Dicas: Tab completa nomes · ↑/↓ histórico · "cls" limpa · senha: (ConvertTo-SecureString "Senha" -AsPlainText -Force)`;
}

/** Nomes para o Tab do console. */
export function completions(sh, text) {
  const m = text.match(/(\S*)$/);
  const w = m[1];
  const before = text.slice(0, text.length - w.length);
  if (!before.trim()) return Object.keys(CMDS).filter((n) => lc(n).startsWith(lc(w)));
  if (w.startsWith('-')) {
    const cmd = (before.split('|').pop().trim().split(/\s+/)[0]) ?? '';
    const k = Object.keys(CMDS).find((x) => lc(x) === lc(ALIASES[lc(cmd)] ?? cmd));
    return Object.keys(CMDS[k]?.params ?? {}).map((p) => `-${p}`).filter((p) => lc(p).startsWith(lc(w)));
  }
  if (before.trim().endsWith('|')) return Object.keys(CMDS).filter((n) => lc(n).startsWith(lc(w)));
  const names = [...sh.d.all().map((o) => o.attrs.sam ?? o.name), ...Object.values(sh.d.gpos).map((g) => (g.name.includes(' ') ? `"${g.name}"` : g.name))].filter(Boolean);
  return [...new Set(names)].filter((n) => lc(n.replace(/^"/, '')).startsWith(lc(w.replace(/^"/, ''))) && w.length > 0).map((n) => n.replace(/\$$/, ''));
}
