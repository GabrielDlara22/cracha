// Janela do PowerShell: histórico, Tab, colar várias linhas e "digitar" a resposta oficial.
import { app, $, esc, frame, toast } from './main.js';
import { completions } from '../core/ps.js';

const history = [];
let hIdx = 0;
const push = (text, cls = '') => { app.term.push({ text, cls }); if (app.term.length > 900) app.term.splice(0, 300); };
const BANNER = 'Windows PowerShell (laboratório Crachá) · módulos ActiveDirectory, GroupPolicy, DnsServer e SmbShare carregados.\nDigite Get-Help para ver os comandos. Tab completa · ↑/↓ histórico · cls limpa · dá para colar várias linhas.\n';

export function renderPs(el) {
  const body = frame(el, { icon: '<b style="font:700 11px var(--mono);background:#012456;color:#fff;padding:1px 4px;border-radius:3px">&gt;_</b>', title: 'Administrator: Windows PowerShell', menu: [] });
  if (!app.term.length) push(BANNER, 'd');
  body.innerHTML = `<div class="psw"><div class="pscroll" id="pscroll"><pre id="pout"></pre><form id="pform"><span id="pprompt"></span><textarea id="pin" rows="1" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Comando do PowerShell"></textarea></form></div>
    <div class="ps-help"><span>Exemplos:</span><code>Get-ADUser -Filter *</code><code>Search-ADAccount -LockedOut</code><code>Get-GPO -All | ft DisplayName</code><code>Get-Help New-ADUser</code></div></div>`;
  draw();
  const input = $('#pin', body);
  const grow = () => { input.style.height = 'auto'; input.style.height = `${input.scrollHeight}px`; };
  input.addEventListener('input', grow);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const text = input.value;
      input.value = '';
      grow();
      for (const line of text.split('\n')) run(line);
      return;
    }
    if (e.key === 'ArrowUp' && !input.value.includes('\n') && hIdx > 0) { input.value = history[--hIdx]; e.preventDefault(); }
    else if (e.key === 'ArrowDown' && !input.value.includes('\n')) { hIdx = Math.min(history.length, hIdx + 1); input.value = history[hIdx] ?? ''; e.preventDefault(); }
    else if (e.key === 'Tab') {
      e.preventDefault();
      const cands = completions(app.shell(), input.value);
      if (cands.length === 1) input.value = input.value.replace(/\S*$/, '') + cands[0] + ' ';
      else if (cands.length > 1) {
        const pre = cands.reduce((a, b) => { let i = 0; while (i < a.length && a[i].toLowerCase() === b[i]?.toLowerCase()) i++; return a.slice(0, i); });
        if (pre.length > (input.value.match(/\S*$/)[0].length)) input.value = input.value.replace(/\S*$/, '') + pre;
        else { push(app.shell().prompt() + input.value, 'c'); push(cands.slice(0, 40).join('   '), 'd'); draw(); }
      }
    } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); app.term = []; draw(); }
  });
  input.addEventListener('paste', () => setTimeout(grow, 0));
  body.querySelector('#pscroll').addEventListener('mouseup', () => { if (!getSelection().toString()) input.focus(); });
  setTimeout(() => input.focus(), 20);
}

function draw() {
  const out = $('#pout');
  if (!out) return;
  out.innerHTML = app.term.map((l) => (l.cls ? `<span class="${l.cls}">${esc(l.text)}</span>` : esc(l.text))).join('\n');
  const sc = $('#pscroll');
  if (sc) sc.scrollTop = sc.scrollHeight;
  const p = $('#pprompt');
  if (p) p.textContent = app.shell().prompt();
}

/** Executa uma linha no PowerShell do laboratório. Devolve true se deu erro. */
export function run(line) {
  const sh = app.shell();
  push(sh.prompt() + line, 'c');
  const t = line.trim();
  if (t) { history.push(t); hIdx = history.length; }
  const r = sh.exec(line);
  if (r.clear) app.term = [];
  if (r.out) push(r.out, r.error ? 'e' : '');
  if (r.hint) push(`💡 ${r.hint}`, 'h');
  if (t) app.record(t);
  if (t && !r.error) app.lastPs = '';
  draw();
  app.changed({ screen: false });
  return r.error;
}

/** "Digita" a resposta oficial no PowerShell, linha por linha. */
export async function typeScript(script) {
  if (app.page !== 'ps') app.go('ps');
  for (const raw of script.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    await new Promise((r) => setTimeout(r, 120));
    if (run(line)) {
      toast('⚠️ A resposta oficial não encaixou no seu laboratório (você criou algo com outro nome, ou já tinha feito essa parte). Veja o erro no PowerShell, ou use <b>↺ Recomeçar este capítulo</b>.', 'err', 9000);
      return;
    }
  }
}
