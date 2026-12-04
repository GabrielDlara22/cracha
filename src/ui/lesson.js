// Painel da aula: páginas de teoria (com perguntinhas), quiz, missão corrigida automaticamente,
// tarefas com resposta digitada e o projeto final com nota.
import { app, $, $$, esc, toast, wipeProgress } from './main.js';
import { LESSONS, MODULES, finalScore } from '../lessons/lessons.js';
import { checkMission } from '../lessons/runner.js';
import { typeScript } from './terminal.js';

const lesson = () => LESSONS[app.lessonIdx];
const pageOf = (L) => app.lessonPage?.[L.id] ?? 0;
const totalPages = (L) => L.pages.length + (L.quiz?.length ? 1 : 0) + 1; // teoria + quiz + missão
const isQuizPage = (L, p) => L.quiz?.length && p === L.pages.length;
const isMissionPage = (L, p) => p === totalPages(L) - 1;

export function renderLesson() {
  const el = $('#lesson');
  if (app.mode !== 'aula') { el.innerHTML = ''; return; }
  const L = lesson();
  app.lessonPage ??= {};
  const p = Math.min(pageOf(L), totalPages(L) - 1);
  const pct = Math.round((app.completed.size / LESSONS.length) * 100);
  const navItems = [
    ...L.pages.map((pg, i) => [i, String(i + 1), pg.title]),
    ...(L.quiz?.length ? [[L.pages.length, '🧠', 'Teste rápido']] : []),
    [totalPages(L) - 1, '🎯', 'Missão'],
  ];
  el.innerHTML = `
    <div class="progress"><span>${app.completed.size}/${LESSONS.length} capítulos</span><div class="bar"><i style="width:${pct}%"></i></div><button class="btn sm ghost" id="hide-lesson" title="Esconder a aula para ter mais espaço no painel">◀</button></div>
    <div class="chsel"><button class="btn sm" id="ch-prev" ${app.lessonIdx === 0 ? 'disabled' : ''} title="Capítulo anterior">‹</button>
      <select id="chapter" aria-label="Capítulo">${MODULES.map((m, mi) => `<optgroup label="Módulo ${mi + 1} · ${esc(m)}">${LESSONS.map((l, i) => (l.module === m ? `<option value="${i}" ${i === app.lessonIdx ? 'selected' : ''}>${app.completed.has(l.id) ? '✓' : '·'} ${i + 1}. ${esc(l.title)}</option>` : '')).join('')}</optgroup>`).join('')}</select>
      <button class="btn sm" id="ch-next" ${app.lessonIdx === LESSONS.length - 1 ? 'disabled' : ''} title="Próximo capítulo">›</button></div>
    <div class="meta">Módulo ${MODULES.indexOf(L.module) + 1} · ${esc(L.module)} · capítulo ${app.lessonIdx + 1} de ${LESSONS.length} · ~${L.minutes} min</div>
    <h1>${L.emoji} ${esc(L.title)}</h1>
    <div class="pnav">${navItems.map(([i, label, title]) => `<button data-pg="${i}" class="${i === p ? 'on' : ''} ${i < p ? 'seen' : ''}" title="${esc(title)}">${label}</button>`).join('')}<span class="pnav-status" id="pnav-status"></span></div>
    <div id="lpage">${pageHtml(L, p)}</div>
    <div class="lnav">${p > 0 ? '<button class="btn" id="pg-prev">← Anterior</button>' : '<span></span>'}${!isMissionPage(L, p) ? `<button class="btn primary" id="pg-next">${isQuizPage(L, p + 1) ? 'Ir para o teste rápido →' : isMissionPage(L, p + 1) ? 'Ir para a missão 🎯' : 'Continuar →'}</button>` : ''}</div>
    <div class="small muted" style="margin-top:22px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm ghost" id="reset-ch">↺ Recomeçar este capítulo</button><button class="btn sm ghost" id="wipe">🗑️ Apagar todo o progresso</button></div>`;
  updateMission();

  const go = (np) => { app.lessonPage[L.id] = np; renderLesson(); $('#lesson').scrollTop = 0; };
  el.querySelector('.pnav').addEventListener('click', (e) => { const b = e.target.closest('[data-pg]'); if (b) go(Number(b.dataset.pg)); });
  $('#pg-prev')?.addEventListener('click', () => go(p - 1));
  $('#pg-next')?.addEventListener('click', () => go(p + 1));
  const openCh = (i) => {
    if (i === app.lessonIdx) return;
    const next = i === app.lessonIdx + 1 && app.completed.has(L.id);
    if (next) { app.openLesson(i, { fresh: false }); return; }
    if (confirm(`Abrir o capítulo ${i + 1}? O laboratório será preparado do jeito que ele deve estar no começo desse capítulo.`)) app.openLesson(i);
    else $('#chapter').value = String(app.lessonIdx);
  };
  $('#chapter').addEventListener('change', (e) => openCh(Number(e.target.value)));
  $('#ch-prev').addEventListener('click', () => openCh(app.lessonIdx - 1));
  $('#ch-next').addEventListener('click', () => openCh(app.lessonIdx + 1));
  $('#hide-lesson').addEventListener('click', () => { $('#layout').classList.add('collapsed'); $('#show-lesson').hidden = false; });
  $('#reset-ch').addEventListener('click', () => {
    if (confirm('Recomeçar o capítulo? O laboratório volta ao estado padrão do começo deste capítulo.')) { app.gaveUp[L.id] = false; app.openLesson(app.lessonIdx); }
  });
  $('#wipe').addEventListener('click', () => { if (confirm('Apagar TODO o progresso (capítulos concluídos, respostas e o laboratório)? Não dá para desfazer.')) wipeProgress(); });
  el.querySelector('#lpage').addEventListener('click', (e) => {
    const b = e.target.closest('[data-opt]');
    if (!b) return;
    const [kind, qi, oi] = b.dataset.opt.split(':');
    const key = kind === 'q' ? L.id : `${L.id}#p${qi}`;
    if (kind === 'q') {
      (app.quizAnswers[L.id] ??= {})[qi] = Number(oi);
      if (L.quiz.every((q, i) => app.quizAnswers[L.id]?.[i] === q.answer)) app.ctx.quizDone.add(L.id);
    } else (app.quizAnswers[key] ??= {})[0] = Number(oi);
    const box = b.closest('.q');
    const q = kind === 'q' ? L.quiz[qi] : L.pages[qi].check;
    box.outerHTML = quizQ(q, kind === 'q' ? Number(qi) : 0, app.quizAnswers[key]?.[kind === 'q' ? qi : 0], kind === 'q' ? `q:${qi}` : `p:${qi}`, kind === 'q');
    app.changed({ page: false });
  });
}

function pageHtml(L, p) {
  if (isMissionPage(L, p)) return '<div class="card mission" id="mission"></div>';
  if (isQuizPage(L, p)) {
    return `<h2 class="ptitle">🧠 Teste rápido</h2><p class="muted small">Acerte todas para liberar a tarefa "Acertar o quiz" da missão.</p>
      <div class="card quiz">${L.quiz.map((q, qi) => quizQ(q, qi, app.quizAnswers[L.id]?.[qi], `q:${qi}`, true)).join('')}</div>`;
  }
  const pg = L.pages[p];
  return `<h2 class="ptitle">${p + 1}. ${esc(pg.title)}</h2><div class="content">${pg.html}</div>
    ${pg.check ? `<div class="card quiz think"><h4>🤔 Pare e pense</h4>${quizQ(pg.check, 0, app.quizAnswers[`${L.id}#p${p}`]?.[0], `p:${p}`, false)}</div>` : ''}`;
}

function quizQ(q, qi, chosen, tag, numbered) {
  const answered = chosen != null;
  const right = chosen === q.answer;
  return `<div class="q"><b>${numbered ? `${qi + 1}. ` : ''}${esc(q.q)}</b><div class="opts">${q.options.map((o, oi) => {
    const cls = answered && oi === chosen ? (right ? 'right' : 'wrong') : '';
    return `<button data-opt="${tag}:${oi}" class="${cls}" ${answered && right ? 'disabled' : ''}>${esc(o)}</button>`;
  }).join('')}</div>${answered ? `<div class="explain">${right ? `✅ ${esc(q.explain)}` : '❌ Ainda não. Tente outra opção.'}</div>` : ''}</div>`;
}

let lastDone = null;
export function updateMission() {
  if (app.mode !== 'aula') return;
  const L = lesson();
  const tasks = checkMission(L, app.world, app.ctx);
  const doneN = tasks.filter((t) => t.done).length;
  const all = tasks.every((t) => t.done);
  const st = $('#pnav-status');
  if (st) st.innerHTML = `🎯 ${doneN}/${tasks.length}`;
  if (all && !app.completed.has(L.id)) {
    app.completed.add(L.id);
    if (lastDone !== L.id) toast(`🎉 <b>Capítulo ${app.lessonIdx + 1} concluído!</b> ${esc(L.title)}`, 'ok');
    lastDone = L.id;
    const bar = $('.progress .bar i');
    if (bar) bar.style.width = `${Math.round((app.completed.size / LESSONS.length) * 100)}%`;
  }
  const box = $('#mission');
  if (!box) return;
  const nHints = app.hintsShown[L.id] ?? 0;
  const sol = L.mission.solution;
  const scored = L.mission.scored;
  const gaveUp = !!app.gaveUp?.[L.id];
  const score = scored ? finalScore(L, tasks, nHints, gaveUp) : null;
  const canSee = !scored || all || gaveUp;
  box.innerHTML = `
    <h4>🎯 Missão</h4>
    <div>${L.mission.goal}</div>
    ${scored ? `<div class="score-box"><span>Nota atual</span><b>${score}</b><small>/100</small>${nHints ? `<em>(−${nHints * 5} por dicas)</em>` : ''}${gaveUp ? '<em>(desistiu)</em>' : ''}</div>` : ''}
    ${L.mission.steps?.length ? `<div class="gui-path"><b>🖱️ Passo a passo nas telas</b><ol>${L.mission.steps.map((x) => `<li>${x}</li>`).join('')}</ol></div>` : ''}
    ${L.mission.cli && !scored ? `<div class="small muted" style="margin-top:6px">⌨️ <b>No PowerShell</b> (ícone <code>&gt;_</code> na barra de tarefas): ${L.mission.cli}</div>` : ''}
    <ul class="tasks">${tasks.map((t) => `<li class="${t.done ? 'done' : ''}"><i>${t.done ? '✓' : ''}</i><span>${esc(t.text)}${t.points ? ` <em class="pts">+${t.points}</em>` : ''}${t.input ? `<br><input class="ans" data-answer="${esc(t.key)}" value="${esc(app.ctx.answers?.[t.key] ?? '')}" placeholder="${esc(t.input.placeholder)}" spellcheck="false" ${t.done ? 'disabled' : ''}/>` : ''}</span></li>`).join('')}</ul>
    ${L.mission.hints.slice(0, nHints).map((h) => `<div class="hint">💡 ${esc(h)}</div>`).join('')}
    <div class="mission-actions">
      ${nHints < L.mission.hints.length && !gaveUp ? `<button class="btn sm" id="hint">💡 Dica ${nHints + 1}/${L.mission.hints.length}${scored ? ' (−5 pontos)' : ''}</button>` : ''}
      ${sol && canSee ? '<button class="btn sm" id="show-sol">👀 Ver a resposta (PowerShell)</button>' : ''}
      ${sol && !canSee ? '<button class="btn sm ghost" id="give-up">🏳️ Desistir e ver a resposta</button>' : ''}
    </div>
    <div class="solution" id="sol" hidden>${sol && canSee ? `<p class="small muted">A resposta oficial, em PowerShell (o mesmo resultado que fazer pelas telas):</p><pre>${esc(sol)}</pre><button class="btn sm primary" id="run-sol">▶ Digitar a resposta no PowerShell</button>` : ''}</div>
    ${all ? `<div class="complete"><b>🎉 Missão cumprida!${scored ? ` Nota final: ${score}/100` : ''}</b>${app.lessonIdx < LESSONS.length - 1 ? `<button class="btn primary" id="next">Próximo capítulo: ${LESSONS[app.lessonIdx + 1].emoji} ${esc(LESSONS[app.lessonIdx + 1].title)} →</button>` : '<span>Você concluiu o curso inteiro! 🏆 Agora é praticar no 🧪 Laboratório livre (um domínio só seu, do jeito bagunçado do começo).</span>'}</div>` : ''}`;
  $('#hint', box)?.addEventListener('click', () => { app.hintsShown[L.id] = nHints + 1; app.changed({ page: false }); updateMission(); });
  $('#show-sol', box)?.addEventListener('click', () => { $('#sol', box).hidden = !$('#sol', box).hidden; });
  $('#give-up', box)?.addEventListener('click', () => { if (confirm('Desistir? A nota do projeto vira 0, mas você pode ver e estudar a resposta.')) { (app.gaveUp ??= {})[L.id] = true; app.changed({ page: false }); updateMission(); } });
  $('#run-sol', box)?.addEventListener('click', () => typeScript(sol));
  $('#next', box)?.addEventListener('click', () => app.openLesson(app.lessonIdx + 1, { fresh: false }));
  for (const inp of $$('[data-answer]', box)) {
    inp.addEventListener('change', () => { app.ctx.answers[inp.dataset.answer] = inp.value; app.changed({ page: false }); updateMission(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.dispatchEvent(new Event('change')); });
  }
}

