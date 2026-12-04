// Monta o estado inicial de cada capítulo e corrige as missões.
import { createLab } from '../core/lab.js';
import { Shell } from '../core/ps.js';
import { LESSONS } from './lessons.js';

export const newCtx = () => ({ cmds: [], logons: [], access: [], resolves: [], gpresults: [], quizDone: new Set(), answers: {} });

/** Liga os eventos do shell/estação ao registro do aluno (usado nas correções). */
export const hooksFor = (ctx) => ({
  onLogon: (user, pc, r) => ctx?.logons.push({ user: String(user).toLowerCase(), pc: String(pc).toUpperCase(), ok: r.ok, changed: r.steps.some((s) => s.title === 'Senha alterada'), needChange: !!r.needChange }),
  onAccess: (user, share, op, r) => ctx?.access.push({ user: String(user).toLowerCase(), share: String(share).toLowerCase(), op, ok: r.ok }),
  onResolve: (name, r) => ctx?.resolves.push({ name: String(name).toLowerCase(), ok: r.ok }),
  onGpresult: (u, c) => ctx?.gpresults.push({ user: u.attrs.sam, pc: c.name }),
});

export function runOn(d, script, ctx) {
  const sh = new Shell(d, { hooks: hooksFor(ctx) });
  for (const raw of script.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const r = sh.exec(line);
    if (ctx) ctx.cmds.push(line);
    if (r.error) throw new Error(`"${line}" → ${r.out}${r.hint ? ` (${r.hint})` : ''}`);
  }
}

export function applySetup(d, lesson) {
  const s = lesson.setup;
  if (!s) return;
  if (typeof s === 'function') s(d); else runOn(d, s);
}
export function applySolution(d, lesson, ctx) {
  if (lesson.mission?.solution) runOn(d, lesson.mission.solution, ctx);
}

/** Estado do laboratório no começo do capítulo `index` (soluções anteriores aplicadas). */
export function startState(index) {
  const d = createLab();
  for (let j = 0; j < index; j++) { applySetup(d, LESSONS[j]); applySolution(d, LESSONS[j]); }
  d.events = [];
  applySetup(d, LESSONS[index]);
  return d;
}

export function checkMission(lesson, d, ctx) {
  return (lesson.mission?.tasks ?? []).map((t) => {
    let done = false;
    try { done = !!t.check(d, ctx); } catch { done = false; }
    return { text: t.text, done, key: t.key, input: t.input, points: t.points };
  });
}
