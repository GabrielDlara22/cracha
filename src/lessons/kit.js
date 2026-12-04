// Ajudantes usados pelos capítulos da aula.
export const M = (txt) => `<span class="menu-path">${txt}</span>`; // caminho de menu/janela
export const B = (txt) => `<span class="ui-btn">${txt}</span>`; // botão/campo da tela
export const K = (txt) => `<kbd>${txt}</kbd>`;

export const BASE = 'DC=cafebrasil,DC=local';
/** OU('Financeiro', 'Usuarios', 'CafeBrasil') → "OU=Financeiro,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local" */
export const OU = (...names) => `${names.map((n) => `OU=${n}`).join(',')},${BASE}`;

export const user = (d, sam) => d.find(sam, ['user']);
export const group = (d, name) => d.find(name, ['group']);
export const comp = (d, name) => d.find(name, ['computer']);
export const ou = (d, path) => d.all('ou').find((o) => d.canonical(o).toLowerCase() === `cafebrasil.local/${path}`.toLowerCase());
export const parentName = (d, o) => (o?.parent ? d.get(o.parent)?.name : null);
export const inOU = (d, o, path) => !!o && !!ou(d, path) && o.parent === ou(d, path).guid;
export const isMember = (d, grp, obj, recursive = false) => !!grp && !!obj && (recursive ? d.groupsOf(obj, true) : d.groupsOf(obj)).some((g) => g.guid === grp.guid);
export const ran = (ctx, re) => ctx.cmds.some((c) => re.test(c));
export const logged = (ctx, sam, pred = (l) => l.ok) => ctx.logons.some((l) => l.user === sam.toLowerCase() && pred(l));
export const can = (d, sam, share, op = 'read') => { try { return d.access(sam, share, op).ok; } catch { return false; } };
export const rs = (d, ref) => { const o = d.find(ref, ['user', 'computer']); return o ? d.rsop(o).settings : {}; };
export const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, '').replace(/\.$/, '');

/** Tarefa com resposta digitada pelo aluno. `sample` é a resposta usada pelos testes automáticos. */
export function answer(key, text, placeholder, accept, sample) {
  return {
    text, key, input: { placeholder },
    check: (d, ctx) => { try { return accept(String(ctx.answers?.[key] ?? ''), d); } catch { return false; } },
    simulate: (ctx) => { ctx.answers[key] = sample; },
  };
}
/** Tarefa "abra tal tela" (o app registra gui:<tela> quando você abre). */
export const opened = (screen, text) => ({ text, check: (d, ctx) => ran(ctx, new RegExp(`^gui:${screen}$`)), simulate: (ctx) => ctx.cmds.push(`gui:${screen}`) });
