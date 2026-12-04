// Crachá — estado da aplicação, persistência, área de trabalho do DC01 e barra de tarefas.
import { Directory, AdError } from '../core/directory.js';
import { Shell } from '../core/ps.js';
import { createLab } from '../core/lab.js';
import { LESSONS } from '../lessons/lessons.js';
import { startState, applySetup, newCtx, hooksFor } from '../lessons/runner.js';
import { renderLesson, updateMission } from './lesson.js';
import { SCREENS, resetScreens } from './screens.js';
import { closeCtx } from './dialogs.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const KEY = 'cracha:v1';
const TASKBAR = [['sm', '🧭', 'Server Manager', 'Server Manager'], ['aduc', '👥', 'Active Directory Users and Computers', 'Usuários (ADUC)'], ['gpmc', '📜', 'Group Policy Management', 'GPOs (GPMC)'], ['dns', '📖', 'DNS Manager', 'DNS'], ['files', '🗄️', 'File and Storage Services (FS01)', 'Pastas (FS01)'], ['events', '📋', 'Event Viewer', 'Eventos'], ['ps', '>_', 'Windows PowerShell', 'PowerShell']];

export const app = {
  world: null,
  mode: 'aula',
  page: 'sm',
  lessonIdx: 0,
  completed: new Set(),
  ctx: newCtx(),
  quizAnswers: {},
  hintsShown: {},
  lessonPage: {},
  gaveUp: {},
  term: [],
  lastPs: '',
  _shell: null,

  /** PowerShell ligado ao laboratório atual (guarda variáveis entre comandos). */
  shell() {
    if (!this._shell || this._shell.d !== this.world) this._shell = new Shell(this.world, { hooks: hooksFor(this.ctx) });
    return this._shell;
  },

  /**
   * Executa uma ação feita pelas telas. Se der erro, desfaz tudo e mostra a caixa de erro.
   * `ps` é o comando PowerShell equivalente, mostrado na barra de status (para aprender).
   */
  act(fn, ps = '') {
    const backup = JSON.stringify(this.world.toJSON());
    try {
      const r = fn();
      if (ps) this.lastPs = ps;
      this.changed();
      return r ?? true;
    } catch (e) {
      const fresh = Directory.fromJSON(JSON.parse(backup));
      Object.assign(this.world, fresh);
      import('./dialogs.js').then((m) => m.errorBox(e));
      if (!(e instanceof AdError) && !e.hint) console.error(e);
      this.changed();
      return false;
    }
  },

  record(line) { this.ctx.cmds.push(line); if (this.ctx.cmds.length > 400) this.ctx.cmds.splice(0, 100); },

  changed({ screen = true } = {}) {
    save();
    if (screen && this.page !== 'ps') refreshWindow();
    updateMission();
  },

  go(page, opts = {}) {
    if (!SCREENS[page]) return;
    closeCtx();
    this.page = page;
    Object.assign(this.screenOpts ??= {}, opts);
    this.record(`gui:${page}`);
    save();
    renderStage();
    updateMission();
  },

  openLesson(i, { fresh = true } = {}) {
    this.lessonIdx = i;
    if (fresh) this.world = startState(i);
    else { applySetup(this.world, LESSONS[i]); this.world.events = this.world.events.slice(-50); }
    this._shell = null;
    this.term = [];
    if (fresh) this.hintsShown[LESSONS[i].id] = 0;
    resetScreens();
    save();
    renderLesson();
    renderStage();
    $('#lesson').scrollTop = 0;
  },

  resetLab() {
    this.world = this.mode === 'aula' ? startState(this.lessonIdx) : createLab();
    this._shell = null;
    this.term = [];
    resetScreens();
    this.changed();
    if (this.mode === 'aula') renderLesson();
  },

  setMode(mode) {
    if (mode === this.mode) return;
    if (mode === 'lab') { this.aulaWorld = this.world; this.world = this.labWorld ?? createLab(); } else { this.labWorld = this.world; this.world = this.aulaWorld ?? startState(this.lessonIdx); }
    this.mode = mode;
    this._shell = null;
    resetScreens();
    $$('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    $('#layout').classList.toggle('lab', mode === 'lab');
    save();
    renderLesson();
    renderStage();
  },
};

// ---------------------------------------------------------------- toast e modal
let toastTimer;
export function toast(html, kind = 'ok', ms = 4200) {
  const t = $('#toast');
  t.innerHTML = html;
  t.className = `toast ${kind}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}
const stack = [];
/** Abre um diálogo modal. Diálogos podem empilhar (Properties › Add... › Advanced...). */
export function openModal(html, cls = '') {
  const ov = document.createElement('div');
  ov.className = 'modal';
  const box = document.createElement('div');
  box.className = `modal-box ${cls}`;
  box.innerHTML = html;
  ov.appendChild(box);
  document.body.appendChild(ov);
  stack.push(ov);
  return box;
}
/** Fecha o diálogo `box` (ou o de cima, sem argumento). */
export function closeModal(box) {
  const ov = box?.closest?.('.modal');
  if (ov) { const i = stack.indexOf(ov); if (i >= 0) stack.splice(i, 1); ov.remove(); return; }
  stack.pop()?.remove();
}
export const modalOpen = () => stack.length > 0;
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeCtx(); if (stack.length) closeModal(); }
});

// ---------------------------------------------------------------- área de trabalho
function renderStage() {
  const stage = $('#stage');
  const active = app.page === 'gpme' ? 'gpmc' : app.page === 'health' ? 'sm' : app.page;
  const d = new Date(app.world.clock);
  stage.innerHTML = `<div class="desk"><div class="wnd" id="wnd"></div>
    <div class="taskbar">
      <button class="start" data-go="sm" title="Iniciar">⊞</button>
      ${TASKBAR.map(([id, ic, label, short]) => `<button data-go="${id}" class="${active === id ? 'on' : ''}" title="${esc(label)}"><span class="tb-ic">${id === 'ps' ? '<b style="font:700 12px var(--mono);background:#012456;color:#fff;padding:1px 4px;border-radius:3px">&gt;_</b>' : ic}</span><span class="tb-lb">${esc(short)}</span></button>`).join('')}
      <button class="ws ${active === 'ws' ? 'on' : ''}" data-go="ws" title="Simula alguém sentando num PC da empresa"><span class="tb-ic">💻</span><span class="tb-lb">Estação de trabalho</span></button>
      <div class="clock">${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}<br>${d.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</div>
    </div></div>`;
  refreshWindow();
}

/** Redesenha só a janela ativa (com elemento novo, para não acumular eventos). */
export function refreshWindow() {
  const old = $('#wnd');
  if (!old) return;
  const fresh = document.createElement('div');
  fresh.className = 'wnd';
  fresh.id = 'wnd';
  old.replaceWith(fresh);
  SCREENS[app.page].render(fresh);
}

/** Barra de título + menu + corpo + status, no formato das janelas do Windows. */
export function frame(el, { icon, title, menu = ['File', 'Action', 'View', 'Help'], tool = '', status = '' }) {
  el.innerHTML = `<div class="wtitle"><span class="ti">${icon}</span><b>${esc(title)}</b><span class="wctl"><span>—</span><span>☐</span><span>✕</span></span></div>
    ${menu.length ? `<div class="wmenu">${menu.map((m) => `<button data-menu="${esc(m)}">${esc(m)}</button>`).join('')}</div>` : ''}
    ${tool ? `<div class="wtool">${tool}</div>` : ''}
    <div class="wbody" id="wbody"></div>
    <div class="wstatus"><span id="wstat">${status}</span>${app.lastPs ? `<span class="ps-eq" title="${esc(app.lastPs)}"><b>⌨️ No PowerShell:</b> ${esc(app.lastPs)}</span>` : ''}</div>`;
  el.querySelector('.wmenu')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-menu]');
    if (b && !['Action'].includes(b.dataset.menu)) toast(`O menu <b>${esc(b.dataset.menu)}</b> existe no Windows, mas aqui use o <b>botão direito</b> nos itens (é onde ficam todas as ações).`, 'ok');
  });
  return el.querySelector('#wbody');
}

$('#stage').addEventListener('click', (e) => {
  const g = e.target.closest('.taskbar [data-go]');
  if (g) app.go(g.dataset.go);
});
$('#show-lesson').addEventListener('click', () => { $('#layout').classList.remove('collapsed'); $('#show-lesson').hidden = true; });
$$('[data-mode]').forEach((b) => b.addEventListener('click', () => app.setMode(b.dataset.mode)));
document.addEventListener('mousedown', (e) => { if (!e.target.closest('.ctx')) closeCtx(); });

// ---------------------------------------------------------------- persistência
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      mode: app.mode, page: app.page, lessonIdx: app.lessonIdx,
      completed: [...app.completed], quizAnswers: app.quizAnswers, lessonPage: app.lessonPage, hintsShown: app.hintsShown, gaveUp: app.gaveUp,
      ctx: { cmds: app.ctx.cmds.slice(-200), logons: app.ctx.logons.slice(-60), access: app.ctx.access.slice(-60), resolves: app.ctx.resolves.slice(-60), gpresults: app.ctx.gpresults.slice(-30), quizDone: [...app.ctx.quizDone], answers: app.ctx.answers },
      world: app.world?.toJSON(),
      other: (app.mode === 'lab' ? app.aulaWorld : app.labWorld)?.toJSON() ?? null,
      term: app.term.slice(-300), lastPs: app.lastPs,
    }));
  } catch { /* sem armazenamento: segue em memória */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!d?.world) return false;
    Object.assign(app, { mode: d.mode ?? 'aula', page: SCREENS[d.page] && d.page !== 'gpme' ? d.page : 'sm', lessonIdx: Math.min(d.lessonIdx ?? 0, LESSONS.length - 1), quizAnswers: d.quizAnswers ?? {}, term: d.term ?? [], lastPs: d.lastPs ?? '' });
    app.completed = new Set(d.completed ?? []);
    const c = d.ctx ?? {};
    app.ctx = { cmds: c.cmds ?? [], logons: c.logons ?? [], access: c.access ?? [], resolves: c.resolves ?? [], gpresults: c.gpresults ?? [], quizDone: new Set(c.quizDone ?? []), answers: c.answers ?? {} };
    app.lessonPage = d.lessonPage ?? {}; app.hintsShown = d.hintsShown ?? {}; app.gaveUp = d.gaveUp ?? {};
    app.world = Directory.fromJSON(d.world);
    if (d.other) { if (app.mode === 'lab') app.aulaWorld = Directory.fromJSON(d.other); else app.labWorld = Directory.fromJSON(d.other); }
    return true;
  } catch { return false; }
}
export function wipeProgress() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  location.reload();
}

// ---------------------------------------------------------------- boot
if (!load()) app.world = startState(0);
$$('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === app.mode));
$('#layout').classList.toggle('lab', app.mode === 'lab');
renderLesson();
renderStage();
window.cracha = app;
