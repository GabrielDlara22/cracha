// O curso: 19 capítulos em 7 módulos. Cada capítulo tem páginas de teoria (com perguntinhas),
// um teste rápido e uma missão com o passo a passo nas telas; a correção olha o estado do AD.
import { SCRIPTS } from './scripts.js';
import { MODULE1 } from './m1-fundamentos.js';
import { MODULE2, MODULE3 } from './m2-permissoes-gpo.js';
import { MODULE4, MODULE5, MODULE6, MODULE7 } from './m4-dns-ps-final.js';

const attach = (l) => ({ ...l, setup: SCRIPTS[l.id]?.setup, mission: { ...l.mission, solution: SCRIPTS[l.id]?.solution } });

export const LESSONS = [...MODULE1, ...MODULE2, ...MODULE3, ...MODULE4, ...MODULE5, ...MODULE6, ...MODULE7].map(attach);
export const MODULES = [...new Set(LESSONS.map((l) => l.module))];
export const lessonById = (id) => LESSONS.find((l) => l.id === id);

/** Pontuação do projeto final: pontos das tarefas cumpridas − 5 por dica aberta. */
export function finalScore(lesson, results, hintsUsed, gaveUp) {
  if (gaveUp) return 0;
  const pts = lesson.mission.tasks.reduce((s, t, i) => s + (results[i]?.done ? t.points ?? 0 : 0), 0);
  return Math.max(0, pts - hintsUsed * 5);
}
