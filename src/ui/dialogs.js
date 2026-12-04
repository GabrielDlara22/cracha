// Peças de interface no formato do Windows: menu de contexto, diálogos, caixa de erro,
// seletor de objetos ("Select Users, Computers, or Groups") e seletor de OU (Move...).
import { app, esc, openModal, closeModal, $, $$ } from './main.js';

// ---------------------------------------------------------------- menu de contexto
export function closeCtx() { document.querySelector('.ctx')?.remove(); }
/** items: [{ label, act, disabled, checked, sub: [...] } | '-'] */
export function contextMenu(x, y, items) {
  closeCtx();
  const el = document.createElement('div');
  el.className = 'ctx';
  const build = (list) => list.map((it, i) => {
    if (it === '-') return '<hr>';
    if (it.sub) return `<div class="has-sub"><button tabindex="0">${esc(it.label)}<span class="arr">▸</span></button><div class="ctx sub">${build(it.sub)}</div></div>`;
    return `<button data-i="${registry.push(it) - 1}" ${it.disabled ? 'disabled' : ''}>${it.checked ? '<span class="chk">✔</span>' : ''}${esc(it.label)}</button>`;
  }).join('');
  const registry = [];
  el.innerHTML = build(items);
  document.body.appendChild(el);
  const r = el.getBoundingClientRect();
  el.style.left = `${Math.min(x, innerWidth - r.width - 8)}px`;
  el.style.top = `${Math.min(y, innerHeight - r.height - 8)}px`;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b || b.disabled) return;
    closeCtx();
    registry[Number(b.dataset.i)].act?.();
  });
}

// ---------------------------------------------------------------- diálogo genérico
/**
 * dialog({ title, icon, body, buttons: [{ label, primary, act(box) → false mantém aberto }], wide, onMount(box) })
 */
export function dialog({ title, icon = '', body, buttons = [{ label: 'OK', primary: true }], wide = false, foot = '', onMount }) {
  const box = openModal(`<div class="dtitle">${icon ? `<span>${icon}</span>` : ''}<span>${esc(title)}</span><button class="x" data-x title="Fechar">✕</button></div>
    <div class="dbody">${body}</div>
    <div class="dfoot">${foot ? `<span class="lft">${foot}</span>` : ''}${buttons.map((b, i) => `<button class="wbtn ${b.primary ? 'pri' : ''}" data-b="${i}">${esc(b.label)}</button>`).join('')}</div>`, `wdlg ${wide ? 'wide' : ''}`);
  box.addEventListener('click', (e) => {
    if (e.target.closest('[data-x]')) { closeModal(box); return; }
    const b = e.target.closest('[data-b]');
    if (!b) return;
    const spec = buttons[Number(b.dataset.b)];
    const r = spec.act ? spec.act(box) : undefined;
    if (r !== false) closeModal(box);
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.target.dataset.noenter) {
      const i = buttons.findIndex((b) => b.primary);
      if (i >= 0) { e.preventDefault(); box.querySelector(`[data-b="${i}"]`).click(); }
    }
  });
  onMount?.(box);
  setTimeout(() => { if (!box.contains(document.activeElement)) box.querySelector('input:not([type=checkbox]):not([type=radio]):not([readonly]):not(:disabled), select')?.focus(); }, 30);
  return box;
}

/** Diálogo com abas (Properties). tabs: [{ id, label, html, mount(box) }] */
export function tabbed({ title, icon, tabs, onOk, wide = false, apply = true }) {
  let cur = tabs[0].id;
  const box = dialog({
    title, icon, wide,
    body: `<div class="wtabs">${tabs.map((t) => `<button data-tab="${t.id}" class="${t.id === cur ? 'on' : ''}">${esc(t.label)}</button>`).join('')}</div>${tabs.map((t) => `<div class="tabpage" data-page="${t.id}" ${t.id === cur ? '' : 'hidden'}>${t.html}</div>`).join('')}`,
    buttons: [{ label: 'OK', primary: true, act: (b) => onOk(b) }, { label: 'Cancel' }, ...(apply ? [{ label: 'Apply', act: (b) => { onOk(b); return false; } }] : [])],
  });
  box.querySelector('.wtabs').addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]');
    if (!t) return;
    cur = t.dataset.tab;
    $$('[data-tab]', box).forEach((x) => x.classList.toggle('on', x === t));
    $$('[data-page]', box).forEach((p) => { p.hidden = p.dataset.page !== cur; });
  });
  for (const t of tabs) t.mount?.(box.querySelector(`[data-page="${t.id}"]`), box);
  return box;
}

export function errorBox(e, title = 'Active Directory Domain Services') {
  dialog({
    title, icon: '⛔',
    body: `<div class="msgbox"><span class="big">⛔</span><div><pre>${esc(e.message)}</pre>${e.hint ? `<div class="hintpt">💡 ${esc(e.hint)}</div>` : ''}</div></div>`,
  });
}
export function infoBox(title, html, icon = 'ℹ️') {
  dialog({ title, icon, body: `<div class="msgbox"><span class="big">${icon}</span><div>${html}</div></div>` });
}
export function confirmBox(title, html, onYes, icon = '⚠️') {
  dialog({ title, icon, body: `<div class="msgbox"><span class="big">${icon}</span><div>${html}</div></div>`, buttons: [{ label: 'Yes', primary: true, act: () => { setTimeout(onYes, 0); } }, { label: 'No' }] });
}

// ---------------------------------------------------------------- seletor de objetos
const TYPE_LABEL = { user: 'User', group: 'Group', computer: 'Computer' };
/**
 * "Select Users, Computers, Service Accounts, or Groups". types: ['user','group','computer'].
 * wellKnown: inclui Authenticated Users / Everyone. onPick(list de { guid, name, type })
 */
export function pickObjects({ title = 'Select Users, Contacts, Computers, Service Accounts, or Groups', types = ['user', 'group', 'computer'], wellKnown = false, multi = true, onPick }) {
  const d = app.world;
  const pool = () => [
    ...(wellKnown ? [{ guid: 'wk-auth', name: 'Authenticated Users', type: 'wellknown', sam: 'Authenticated Users' }, { guid: 'wk-everyone', name: 'Everyone', type: 'wellknown', sam: 'Everyone' }] : []),
    ...d.all().filter((o) => types.includes(o.type)).map((o) => ({ guid: o.guid, name: o.name, type: o.type, sam: o.attrs.sam?.replace(/\$$/, '') ?? o.name, where: d.canonical(o).split('/').slice(0, -1).join('/') })),
  ];
  const resolve = (txt) => {
    const out = [];
    const bad = [];
    for (const raw of txt.split(';').map((s) => s.trim().replace(/^CAFEBRASIL\\/i, '')).filter(Boolean)) {
      const p = pool();
      const exact = p.filter((o) => o.sam.toLowerCase() === raw.toLowerCase() || o.name.toLowerCase() === raw.toLowerCase());
      const part = exact.length ? exact : p.filter((o) => o.name.toLowerCase().startsWith(raw.toLowerCase()) || o.sam.toLowerCase().startsWith(raw.toLowerCase()));
      if (part.length === 1) out.push(part[0]); else bad.push([raw, part.length]);
    }
    return { out, bad };
  };
  let picked = [];
  dialog({
    title, icon: '🔎', wide: false,
    body: `<div class="wf" style="grid-template-columns:1fr">
      <div>Select this object type: <div class="win-in" style="background:#f3f3f3">${types.map((t) => `${TYPE_LABEL[t]}s`).join(', ')}${wellKnown ? ', Built-in security principals' : ''}</div></div>
      <div>From this location: <div class="win-in" style="background:#f3f3f3">cafebrasil.local</div></div>
      <div>Enter the object names to select (<u>examples</u>):
        <div style="display:flex;gap:6px;align-items:flex-start"><textarea class="win-in" id="pk-names" rows="3" spellcheck="false" placeholder="ex.: ana.souza; GG_Financeiro"></textarea>
        <div style="display:grid;gap:4px"><button class="wbtn" id="pk-check">Check Names</button><button class="wbtn" id="pk-adv">Advanced...</button></div></div></div>
      <div id="pk-msg"></div>
      <div id="pk-adv-box" hidden><input class="win-in" id="pk-q" placeholder="🔍 filtrar pelo nome" /><div class="wbox" style="margin-top:4px"><table class="grid" id="pk-list"></table></div></div></div>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => {
      const { out, bad } = resolve($('#pk-names', box).value);
      if (bad.length) { $('#pk-msg', box).innerHTML = `<div class="wnote bad">Name Not Found: ${bad.map(([n, c]) => `"${esc(n)}"${c > 1 ? ' (mais de um encontrado: digite mais letras)' : ''}`).join(', ')}</div>`; return false; }
      picked = out;
      if (!picked.length) return false;
      if (!multi && picked.length > 1) { $('#pk-msg', box).innerHTML = '<div class="wnote bad">Escolha só um.</div>'; return false; }
      setTimeout(() => onPick(picked), 0);
      return true;
    } }, { label: 'Cancel' }],
    onMount: (box) => {
      const names = $('#pk-names', box);
      names.dataset.noenter = '1';
      names.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); box.querySelector('[data-b="0"]').click(); } });
      $('#pk-check', box).addEventListener('click', () => {
        const { out, bad } = resolve(names.value);
        names.value = out.map((o) => o.name).join('; ') + (bad.length ? `${out.length ? '; ' : ''}${bad.map(([n]) => n).join('; ')}` : '');
        $('#pk-msg', box).innerHTML = bad.length ? `<div class="wnote bad">Não encontrado: ${bad.map(([n, c]) => `"${esc(n)}"${c > 1 ? ` (${c} parecidos)` : ''}`).join(', ')}</div>` : out.length ? `<div class="wnote info">✔ ${out.map((o) => `<span class="uline">${esc(o.name)}</span>`).join('; ')}</div>` : '';
      });
      const drawList = () => {
        const q = $('#pk-q', box).value.toLowerCase();
        $('#pk-list', box).innerHTML = `<tr><th>Name</th><th>Type</th><th>In Folder</th></tr>${pool().filter((o) => !q || o.name.toLowerCase().includes(q) || o.sam.toLowerCase().includes(q)).map((o) => `<tr class="row" data-add="${esc(o.sam)}"><td>${icon(o.type)} ${esc(o.name)}</td><td>${o.type === 'wellknown' ? 'Built-in' : TYPE_LABEL[o.type]}</td><td>${esc(o.where ?? '')}</td></tr>`).join('')}`;
      };
      $('#pk-adv', box).addEventListener('click', () => { $('#pk-adv-box', box).hidden = false; drawList(); $('#pk-q', box).focus(); });
      $('#pk-q', box).addEventListener('input', drawList);
      $('#pk-list', box).addEventListener('dblclick', (e) => {
        const r = e.target.closest('[data-add]');
        if (!r) return;
        const cur = names.value.split(';').map((s) => s.trim()).filter(Boolean);
        if (!cur.includes(r.dataset.add)) cur.push(r.dataset.add);
        names.value = cur.join('; ');
      });
      $('#pk-list', box).addEventListener('click', (e) => { const r = e.target.closest('[data-add]'); if (r) { $$('#pk-list .row', box).forEach((x) => x.classList.toggle('on', x === r)); } });
      $('#pk-q', box).dataset.noenter = '1';
    },
  });
}
export const icon = (type, o) => {
  if (type === 'wellknown') return '👥';
  if (type === 'user') return o && !o.attrs.enabled ? '<span class="ic">👤<span class="dn">⬇</span></span>' : '👤';
  if (type === 'group') return '👥';
  if (type === 'computer') return o && !o.attrs.enabled ? '<span class="ic">🖥️<span class="dn">⬇</span></span>' : '🖥️';
  if (type === 'ou') return '📂';
  if (type === 'builtin') return '🗃️';
  return '📁';
};

/** Seletor de container (Move...). onPick(guid|null para o domínio) */
export function pickContainer({ title = 'Move', text = 'Move object into container:', onPick, ousOnly = false }) {
  const d = app.world;
  let sel = null;
  const tree = (parent, lv) => d.children(parent).filter((o) => (ousOnly ? o.type === 'ou' : d.isContainer(o)) && o.type !== 'builtin').map((o) => `<div class="tn" style="--lv:${lv}" data-c="${o.guid}"><span class="tw"></span><span class="ic">${icon(o.type)}</span>${esc(o.name)}</div>${tree(o.guid, lv + 1)}`).join('');
  dialog({
    title, icon: '📦',
    body: `<p style="margin:0 0 6px">${esc(text)}</p><div class="wbox" style="height:240px"><div class="tn" style="--lv:0" data-c="domain"><span class="tw"></span><span class="ic">🌐</span>cafebrasil.local</div>${tree(null, 1)}</div>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => { if (sel === undefined || sel === null && !box.querySelector('.tn.on')) return false; setTimeout(() => onPick(sel), 0); return true; } }, { label: 'Cancel' }],
    onMount: (box) => {
      box.querySelector('.wbox').addEventListener('click', (e) => {
        const n = e.target.closest('[data-c]');
        if (!n) return;
        $$('.tn', box).forEach((x) => x.classList.toggle('on', x === n));
        sel = n.dataset.c === 'domain' ? null : n.dataset.c;
      });
      box.querySelector('.wbox').addEventListener('dblclick', (e) => { if (e.target.closest('[data-c]')) box.querySelector('[data-b="0"]').click(); });
    },
  });
}

/** Botões Back/Next/Finish de um assistente, atualizados no lugar (sem recriar). */
export function navButtons(box, step, last, finish, back) {
  const foot = box.querySelector('.dfoot');
  if (!foot.querySelector('[data-nav]')) foot.innerHTML = `<button class="wbtn" data-nav="back">${back}</button><button class="wbtn pri" data-nav="next"></button><button class="wbtn" data-nav="cancel">Cancel</button>`;
  foot.querySelector('[data-nav=back]').disabled = step === 1;
  foot.querySelector('[data-nav=next]').innerHTML = step === last ? finish : 'Next &gt;';
}

/** Lê um formulário: todos os [data-f] viram chaves (checkbox → boolean). */
export function readForm(root) {
  const o = {};
  for (const el of root.querySelectorAll('[data-f]')) {
    if (el.type === 'checkbox') o[el.dataset.f] = el.checked;
    else if (el.type === 'radio') { if (el.checked) o[el.dataset.f] = el.value; }
    else o[el.dataset.f] = el.value;
  }
  return o;
}
export { $, $$ };
