// Group Policy Management (GPMC) e o Group Policy Management Editor.
import { app, esc, frame, toast, $, $$ } from './main.js';
import { contextMenu, dialog, confirmBox, errorBox, infoBox, pickObjects, readForm, icon } from './dialogs.js';
import { AdError, WELL_KNOWN, SETTINGS } from '../core/directory.js';
import { inheritedLinks, describeSettings, fmtDate } from '../core/ps.js';

export const gpmcState = { sel: { kind: 'domain' }, open: new Set(['forest', 'domains', 'domain', 'gpos']), tab: 'linked', gtab: 'scope' };
export const gpmeState = { gpo: null, node: 'c-pw' };
const d = () => app.world;
const q = (s) => (/[\s,]/.test(s) ? `"${s}"` : s);
const targetDn = (t) => (t === 'domain' ? d().domain.dn : d().dn(t));
const STATUS = { enabled: 'Enabled', disabled: 'All settings disabled', 'user-disabled': 'User configuration settings disabled', 'computer-disabled': 'Computer configuration settings disabled' };

export function renderGpmc(el) {
  const st = gpmcState;
  const dir = d();
  // valida seleção
  if (st.sel.kind === 'ou' && !dir.get(st.sel.id)) st.sel = { kind: 'domain' };
  if ((st.sel.kind === 'gpo' || st.sel.kind === 'link') && !dir.gpos[st.sel.id]) st.sel = { kind: 'domain' };
  if (st.sel.kind === 'link' && !dir.links.some((l) => l.gpo === st.sel.id && l.target === st.sel.target)) st.sel = { kind: 'gpo', id: st.sel.id };
  const body = frame(el, { icon: '📜', title: 'Group Policy Management', tool: '<button data-t="refresh" title="Refresh">↻</button><span class="sep"></span><span style="color:#666">Botão direito nos itens da árvore para criar, vincular, editar e impor GPOs.</span>' });
  const linksOf = (t) => dir.links.filter((l) => l.target === t).sort((a, b) => a.order - b.order);
  const linkNode = (l, lv) => { const g = dir.gpos[l.gpo]; const on = st.sel.kind === 'link' && st.sel.id === l.gpo && st.sel.target === l.target; return `<div class="tn ${on ? 'on' : ''} ${l.enabled ? '' : 'off'}" style="--lv:${lv}" data-link="${l.gpo}|${l.target}"><span class="tw"></span><span class="ic">📜</span>${esc(g.name)}${l.enforced ? ' <span class="badge" title="Enforced">🔒</span>' : ''}</div>`; };
  const ouNode = (o, lv) => {
    const kids = dir.children(o.guid).filter((k) => k.type === 'ou');
    const ls = linksOf(o.guid);
    const open = st.open.has(o.guid);
    const has = kids.length || ls.length;
    return `<div class="tn ${st.sel.kind === 'ou' && st.sel.id === o.guid ? 'on' : ''}" style="--lv:${lv}" data-ou="${o.guid}"><span class="tw" data-tw="${o.guid}">${has ? (open ? '▼' : '▶') : ''}</span><span class="ic">📂</span>${esc(o.name)}${o.attrs.blockInheritance ? ' <span class="badge" title="Block Inheritance">❗</span>' : ''}</div>${open ? ls.map((l) => linkNode(l, lv + 1)).join('') + kids.map((k) => ouNode(k, lv + 1)).join('') : ''}`;
  };
  const gposOpen = st.open.has('gpos');
  body.innerHTML = `<div class="mmc-tree" id="gtree" style="width:300px">
      <div class="tn" style="--lv:0"><span class="tw">▼</span><span class="ic">📜</span>Group Policy Management</div>
      <div class="tn" style="--lv:1"><span class="tw">▼</span><span class="ic">🌲</span>Forest: cafebrasil.local</div>
      <div class="tn" style="--lv:2"><span class="tw">▼</span><span class="ic">📁</span>Domains</div>
      <div class="tn ${st.sel.kind === 'domain' ? 'on' : ''}" style="--lv:3" data-dom="1"><span class="tw" data-tw="domain">${st.open.has('domain') ? '▼' : '▶'}</span><span class="ic">🌐</span>cafebrasil.local</div>
      ${st.open.has('domain') ? `${linksOf('domain').map((l) => linkNode(l, 4)).join('')}${dir.children(null).filter((o) => o.type === 'ou').map((o) => ouNode(o, 4)).join('')}
        <div class="tn ${st.sel.kind === 'gpos' ? 'on' : ''}" style="--lv:4" data-gpos="1"><span class="tw" data-tw="gpos">${gposOpen ? '▼' : '▶'}</span><span class="ic">📦</span>Group Policy Objects</div>
        ${gposOpen ? Object.values(dir.gpos).sort((a, b) => a.name.localeCompare(b.name)).map((g) => `<div class="tn ${st.sel.kind === 'gpo' && st.sel.id === g.guid ? 'on' : ''}" style="--lv:5" data-gpo="${g.guid}"><span class="tw"></span><span class="ic">📜</span>${esc(g.name)}</div>`).join('') : ''}
        <div class="tn off" style="--lv:4"><span class="tw">▶</span><span class="ic">📁</span>WMI Filters</div><div class="tn off" style="--lv:4"><span class="tw">▶</span><span class="ic">📁</span>Starter GPOs</div>` : ''}
      <div class="tn off" style="--lv:2"><span class="tw">▶</span><span class="ic">📁</span>Sites</div>
      <div class="tn off" style="--lv:1"><span class="tw"></span><span class="ic">🧮</span>Group Policy Modeling</div>
      <div class="tn off" style="--lv:1"><span class="tw"></span><span class="ic">📊</span>Group Policy Results</div>
    </div><div class="mmc-main" id="gmain"></div>`;
  renderPane($('#gmain', body));

  const tree = $('#gtree', body);
  tree.addEventListener('click', (e) => {
    const tw = e.target.closest('[data-tw]');
    if (tw && tw.textContent) { const k = tw.dataset.tw; if (st.open.has(k)) st.open.delete(k); else st.open.add(k); app.changed(); return; }
    const s = selFrom(e.target);
    if (s) { st.sel = s; app.changed(); }
  });
  tree.addEventListener('dblclick', (e) => { const s = selFrom(e.target); if (s?.kind === 'link' || s?.kind === 'gpo') openEditor(s.id); });
  tree.addEventListener('contextmenu', (e) => {
    const s = selFrom(e.target);
    if (!s) return;
    e.preventDefault();
    st.sel = s;
    app.changed();
    menuFor(e.clientX, e.clientY, s);
  });
  el.querySelector('.wtool').addEventListener('click', (e) => { if (e.target.closest('[data-t=refresh]')) app.changed(); });
}

function selFrom(t) {
  const n = t.closest('[data-dom],[data-ou],[data-link],[data-gpos],[data-gpo]');
  if (!n) return null;
  if (n.dataset.dom) return { kind: 'domain' };
  if (n.dataset.ou) return { kind: 'ou', id: n.dataset.ou };
  if (n.dataset.link) { const [id, target] = n.dataset.link.split('|'); return { kind: 'link', id, target }; }
  if (n.dataset.gpos) return { kind: 'gpos' };
  return { kind: 'gpo', id: n.dataset.gpo };
}

function menuFor(x, y, s) {
  const dir = d();
  if (s.kind === 'domain' || s.kind === 'ou') {
    const t = s.kind === 'domain' ? 'domain' : s.id;
    const ou = s.kind === 'ou' ? dir.get(s.id) : null;
    contextMenu(x, y, [
      { label: 'Create a GPO in this domain, and Link it here...', act: () => newGpo(t) },
      { label: 'Link an Existing GPO...', act: () => linkExisting(t) },
      ...(ou ? [{ label: 'Block Inheritance', checked: ou.attrs.blockInheritance, act: () => app.act(() => dir.setBlock(dir.dn(ou), !ou.attrs.blockInheritance), `Set-GPInheritance -Target "${dir.dn(ou)}" -IsBlocked ${ou.attrs.blockInheritance ? 'No' : 'Yes'}`) }] : []),
      { label: 'Group Policy Modeling Wizard...', disabled: true },
      '-',
      { label: 'New Organizational Unit', disabled: true },
      { label: 'Refresh', act: () => app.changed() },
      { label: 'Properties', disabled: true },
    ]);
  } else if (s.kind === 'link') {
    const l = dir.links.find((k) => k.gpo === s.id && k.target === s.target);
    const g = dir.gpos[s.id];
    contextMenu(x, y, [
      { label: 'Edit...', act: () => openEditor(g.guid) },
      { label: 'Enforced', checked: l.enforced, act: () => app.act(() => { l.enforced = !l.enforced; }, `Set-GPLink -Name ${q(g.name)} -Target "${targetDn(l.target)}" -Enforced ${l.enforced ? 'No' : 'Yes'}`) },
      { label: 'Link Enabled', checked: l.enabled, act: () => app.act(() => { l.enabled = !l.enabled; }, `Set-GPLink -Name ${q(g.name)} -Target "${targetDn(l.target)}" -LinkEnabled ${l.enabled ? 'No' : 'Yes'}`) },
      { label: 'Save Report...', disabled: true },
      '-',
      { label: 'Delete', act: () => confirmBox('Group Policy Management', `Do you want to delete this link? This will not delete the GPO itself.`, () => app.act(() => dir.unlink(g.name, l.target === 'domain' ? 'domain' : dir.dn(l.target)), `Remove-GPLink -Name ${q(g.name)} -Target "${targetDn(l.target)}"`)) },
      { label: 'Rename', disabled: true },
      { label: 'Refresh', act: () => app.changed() },
    ]);
  } else if (s.kind === 'gpos') {
    contextMenu(x, y, [{ label: 'New', act: () => newGpo(null) }, { label: 'Back Up All...', disabled: true }, { label: 'Refresh', act: () => app.changed() }]);
  } else if (s.kind === 'gpo') {
    const g = dir.gpos[s.id];
    contextMenu(x, y, [
      { label: 'Edit...', act: () => openEditor(g.guid) },
      { label: 'GPO Status', sub: Object.entries(STATUS).map(([k, v]) => ({ label: v, checked: g.status === k, act: () => app.act(() => { g.status = k; }, `(Get-GPO ${q(g.name)}).GpoStatus = "${{ enabled: 'AllSettingsEnabled', disabled: 'AllSettingsDisabled', 'user-disabled': 'UserSettingsDisabled', 'computer-disabled': 'ComputerSettingsDisabled' }[k]}"`) })) },
      { label: 'Back Up...', disabled: true },
      '-',
      { label: 'Delete', act: () => (g.builtin ? errorBox(new AdError('The Default Domain Policy cannot be deleted.', 'GPOs padrão do domínio não devem ser apagadas.')) : confirmBox('Group Policy Management', `Do you want to delete this GPO and all links to it in this domain? This will not delete links in other domains.`, () => app.act(() => { dir.removeGPO(g.guid); gpmcState.sel = { kind: 'gpos' }; }, `Remove-GPO -Name ${q(g.name)}`))) },
      { label: 'Rename', act: () => renameGpo(g) },
      { label: 'Refresh', act: () => app.changed() },
    ]);
  }
}

function newGpo(target) {
  dialog({
    title: 'New GPO', icon: '📜',
    body: `<div class="wf" style="grid-template-columns:1fr"><label>Name:</label><input class="win-in" id="gname" spellcheck="false" /><label>Source Starter GPO:</label><select class="win-in"><option>(none)</option></select></div>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => {
      const name = $('#gname', box).value.trim();
      return app.act(() => {
        if (!name) throw new AdError('The GPO name cannot be empty.', 'Dê um nome descritivo, ex.: "Mapear unidades".');
        const g = d().newGPO(name);
        if (target) { d().link(g.guid, target === 'domain' ? 'domain' : d().dn(target)); gpmcState.open.add(target); gpmcState.sel = { kind: 'link', id: g.guid, target }; } else gpmcState.sel = { kind: 'gpo', id: g.guid };
      }, target ? `New-GPO -Name ${q(name)} | New-GPLink -Target "${targetDn(target)}"` : `New-GPO -Name ${q(name)}`) !== false;
    } }, { label: 'Cancel' }],
  });
}

function linkExisting(target) {
  const gpos = Object.values(d().gpos).sort((a, b) => a.name.localeCompare(b.name));
  let sel = null;
  dialog({
    title: 'Select GPO', icon: '🔗',
    body: `<p>Look in this domain: <b>cafebrasil.local</b></p><p>Group Policy objects:</p><div class="wbox" style="height:220px"><table class="grid"><tr><th>Name</th></tr>${gpos.map((g) => `<tr class="row" data-g="${g.guid}"><td>📜 ${esc(g.name)}</td></tr>`).join('')}</table></div>`,
    buttons: [{ label: 'OK', primary: true, act: () => {
      if (!sel) return false;
      const g = d().gpos[sel];
      return app.act(() => { d().link(sel, target === 'domain' ? 'domain' : d().dn(target)); gpmcState.open.add(target); }, `New-GPLink -Name ${q(g.name)} -Target "${targetDn(target)}"`) !== false;
    } }, { label: 'Cancel' }],
    onMount: (box) => {
      box.querySelector('.wbox').addEventListener('click', (e) => { const r = e.target.closest('[data-g]'); if (!r) return; sel = r.dataset.g; $$('[data-g]', box).forEach((x) => x.classList.toggle('on', x === r)); });
      box.querySelector('.wbox').addEventListener('dblclick', (e) => { if (e.target.closest('[data-g]')) box.querySelector('[data-b="0"]').click(); });
    },
  });
}

function renameGpo(g) {
  dialog({ title: 'Rename GPO', icon: '✏️', body: `<div class="wf"><label>New name:</label><input class="win-in" id="rn" value="${esc(g.name)}" /></div>`, buttons: [{ label: 'OK', primary: true, act: (box) => app.act(() => { const n = $('#rn', box).value.trim(); if (!n) throw new AdError('Name required.'); if (Object.values(d().gpos).some((x) => x !== g && x.name.toLowerCase() === n.toLowerCase())) throw new AdError('A GPO with this name already exists.'); g.name = n; }, `Rename-GPO -Name ${q(g.name)} -TargetName ${q($('#rn', box).value.trim())}`) !== false }, { label: 'Cancel' }] });
}

// ---------------------------------------------------------------- painel direito
function renderPane(el) {
  const st = gpmcState;
  const dir = d();
  const s = st.sel;
  if (s.kind === 'domain' || s.kind === 'ou') {
    const t = s.kind === 'domain' ? 'domain' : s.id;
    const ou = s.kind === 'ou' ? dir.get(s.id) : null;
    const name = ou ? ou.name : 'cafebrasil.local';
    const ls = dir.links.filter((l) => l.target === t).sort((a, b) => a.order - b.order);
    const inh = inheritedLinks(dir, ou);
    el.innerHTML = `<div class="pane-title">${ou ? '📂' : '🌐'} ${esc(name)}</div>
      <div class="wtabs">${[['linked', 'Linked Group Policy Objects'], ['inh', 'Group Policy Inheritance'], ['del', 'Delegation']].map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? 'on' : ''} ${k === 'del' ? 'off' : ''}">${l}</button>`).join('')}</div>
      <div class="tabbody">${ou?.attrs.blockInheritance ? '<div class="wnote">❗ <b>Block inheritance</b> está ligado nesta OU: ela não recebe as GPOs vinculadas acima (exceto as Enforced).</div>' : ''}
      ${st.tab === 'inh' ? `<p class="small" style="color:#555">GPOs que se aplicam a objetos nesta ${ou ? 'OU' : 'raiz'}, da maior para a menor precedência (a 1 vence conflitos):</p>
        <table class="grid"><tr><th>Precedence</th><th>GPO</th><th>Location</th><th>GPO Status</th><th>WMI Filter</th></tr>${inh.map((x, i) => `<tr class="row"><td>${i + 1}</td><td>📜 ${esc(x.name)}${x.enforced ? ' 🔒' : ''}</td><td>${esc(x.from)}</td><td>${STATUS[dir.gpos[x.gpo].status]}</td><td>None</td></tr>`).join('') || '<tr><td colspan="5"><i>nenhuma</i></td></tr>'}</table>`
      : st.tab === 'del' ? '<p class="empty-pane">Delegação não é simulada no laboratório.</p>'
      : `<div class="wtool" style="background:none;border:0;padding:0 0 6px"><button data-ord="up" title="Move link up">▲</button><button data-ord="down" title="Move link down">▼</button><span style="color:#666">Link Order 1 tem a maior precedência nesta OU.</span></div>
        <table class="grid" id="ltab"><tr><th>Link Order</th><th>GPO</th><th>Enforced</th><th>Link Enabled</th><th>GPO Status</th><th>WMI Filter</th><th>Modified</th></tr>${ls.map((l) => `<tr class="row ${st.lsel === l.gpo ? 'on' : ''}" data-l="${l.gpo}"><td>${l.order}</td><td>📜 ${esc(dir.gpos[l.gpo].name)}</td><td>${l.enforced ? 'Yes' : 'No'}</td><td>${l.enabled ? 'Yes' : 'No'}</td><td>${STATUS[dir.gpos[l.gpo].status]}</td><td>None</td><td>${fmtDate(new Date(dir.clock)).slice(0, 10)}</td></tr>`).join('') || '<tr><td colspan="7"><i>Nenhuma GPO vinculada aqui. Botão direito na árvore › Create a GPO in this domain, and Link it here...</i></td></tr>'}</table>`}</div>`;
    el.querySelector('.wtabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b && !b.classList.contains('off')) { st.tab = b.dataset.tab; app.changed(); } });
    el.querySelector('#ltab')?.addEventListener('click', (e) => { const r = e.target.closest('[data-l]'); if (r) { st.lsel = r.dataset.l; $$('[data-l]', el).forEach((x) => x.classList.toggle('on', x === r)); } });
    el.querySelector('#ltab')?.addEventListener('dblclick', (e) => { const r = e.target.closest('[data-l]'); if (r) { st.sel = { kind: 'link', id: r.dataset.l, target: t }; app.changed(); } });
    el.querySelector('#ltab')?.addEventListener('contextmenu', (e) => { const r = e.target.closest('[data-l]'); if (!r) return; e.preventDefault(); menuFor(e.clientX, e.clientY, { kind: 'link', id: r.dataset.l, target: t }); });
    el.querySelector('[data-ord]')?.parentElement.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ord]');
      if (!b || !st.lsel) return;
      const l = ls.find((x) => x.gpo === st.lsel);
      if (!l) return;
      const n = l.order + (b.dataset.ord === 'up' ? -1 : 1);
      if (n < 1 || n > ls.length) return;
      app.act(() => dir.setLinkOrder(l.gpo, t === 'domain' ? 'domain' : dir.dn(t), n), `Set-GPLink -Name ${q(dir.gpos[l.gpo].name)} -Target "${targetDn(t)}" -Order ${n}`);
    });
    return;
  }
  if (s.kind === 'gpos') {
    el.innerHTML = `<div class="pane-title">📦 Group Policy Objects in cafebrasil.local</div><div class="list-wrap"><table class="grid"><tr><th>Name</th><th>GPO Status</th><th>WMI Filter</th><th>Links</th><th>Owner</th></tr>${Object.values(dir.gpos).sort((a, b) => a.name.localeCompare(b.name)).map((g) => `<tr class="row" data-g="${g.guid}"><td>📜 ${esc(g.name)}</td><td>${STATUS[g.status]}</td><td>None</td><td>${dir.links.filter((l) => l.gpo === g.guid).length || '<b style="color:#c42b1c">0 (não se aplica a ninguém)</b>'}</td><td>Domain Admins (CAFEBRASIL\\Domain Admins)</td></tr>`).join('')}</table></div>`;
    el.querySelector('.grid').addEventListener('dblclick', (e) => { const r = e.target.closest('[data-g]'); if (r) { st.sel = { kind: 'gpo', id: r.dataset.g }; app.changed(); } });
    el.querySelector('.grid').addEventListener('contextmenu', (e) => { const r = e.target.closest('[data-g]'); e.preventDefault(); if (r) menuFor(e.clientX, e.clientY, { kind: 'gpo', id: r.dataset.g }); else menuFor(e.clientX, e.clientY, { kind: 'gpos' }); });
    return;
  }
  // GPO ou link
  const g = dir.gpos[s.id];
  const links = dir.links.filter((l) => l.gpo === g.guid);
  el.innerHTML = `<div class="pane-title">📜 ${esc(g.name)}</div>
    <div class="wtabs">${[['scope', 'Scope'], ['details', 'Details'], ['settings', 'Settings'], ['del', 'Delegation']].map(([k, l]) => `<button data-gt="${k}" class="${st.gtab === k ? 'on' : ''} ${k === 'del' ? 'off' : ''}">${l}</button>`).join('')}</div>
    <div class="tabbody">${st.gtab === 'details' ? `<div class="wf" style="grid-template-columns:150px 1fr;max-width:620px"><label>Domain:</label><span>cafebrasil.local</span><label>Owner:</label><span>Domain Admins (CAFEBRASIL\\Domain Admins)</span><label>Created:</label><span>${fmtDate(new Date(g.created))}</span><label>User version:</label><span>${Object.keys(g.settings.user).length} (AD), ${Object.keys(g.settings.user).length} (SYSVOL)</span><label>Computer version:</label><span>${Object.keys(g.settings.computer).length} (AD), ${Object.keys(g.settings.computer).length} (SYSVOL)</span><label>Unique ID:</label><code>${g.guid}</code><label>Comment:</label><span>${esc(g.comment || '')}</span><label>GPO Status:</label><select class="win-in" id="gstat" style="width:320px">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${g.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>`
    : st.gtab === 'settings' ? `<div class="wtool" style="background:none;border:0;padding:0 0 6px"><button data-edit="1">✏️ Edit...</button></div><pre style="white-space:pre-wrap;font:12px/1.5 var(--mono);background:#fafafa;border:1px solid #eee;padding:10px">${esc(describeSettings(dir, g))}</pre>`
    : st.gtab === 'del' ? '<p class="empty-pane">Delegação não é simulada no laboratório.</p>'
    : `<b>Links</b><p class="small" style="color:#555;margin:2px 0">The following sites, domains, and OUs are linked to this GPO:</p>
      <table class="grid" style="margin-bottom:12px"><tr><th>Location</th><th>Enforced</th><th>Link Enabled</th><th>Path</th></tr>${links.map((l) => `<tr class="row"><td>${l.target === 'domain' ? '🌐 cafebrasil.local' : `📂 ${esc(dir.get(l.target).name)}`}</td><td>${l.enforced ? 'Yes' : 'No'}</td><td>${l.enabled ? 'Yes' : 'No'}</td><td>${l.target === 'domain' ? 'cafebrasil.local' : esc(dir.canonical(l.target))}</td></tr>`).join('') || '<tr><td colspan="4"><i>nenhum: esta GPO não se aplica a ninguém</i></td></tr>'}</table>
      <b>Security Filtering</b><p class="small" style="color:#555;margin:2px 0">The settings in this GPO can only apply to the following groups, users, and computers:</p>
      <div class="wbox" style="height:110px;max-width:520px"><table class="grid" id="sflist"><tr><th>Name</th></tr>${g.filter.map((p) => `<tr class="row ${st.fsel === p ? 'on' : ''}" data-p="${p}"><td>${p.startsWith('wk-') ? '👥' : icon(dir.get(p)?.type, dir.get(p))} ${esc(dir.principalName(p))}</td></tr>`).join('')}</table></div>
      <div class="btnrow"><button class="wbtn" data-sf="add">Add...</button><button class="wbtn" data-sf="rm">Remove</button><button class="wbtn" disabled>Properties</button></div>
      <p style="margin-top:12px"><b>WMI Filtering</b><br><span class="small" style="color:#555">This GPO is linked to the following WMI filter:</span><br><select class="win-in" style="width:260px" disabled><option>&lt;none&gt;</option></select></p>`}</div>`;
  el.querySelector('.wtabs').addEventListener('click', (e) => { const b = e.target.closest('[data-gt]'); if (b && !b.classList.contains('off')) { st.gtab = b.dataset.gt; app.changed(); } });
  el.querySelector('#gstat')?.addEventListener('change', (e) => app.act(() => { g.status = e.target.value; }, `(Get-GPO ${q(g.name)}).GpoStatus = …`));
  el.querySelector('[data-edit]')?.addEventListener('click', () => openEditor(g.guid));
  el.querySelector('#sflist')?.addEventListener('click', (e) => { const r = e.target.closest('[data-p]'); if (r) { st.fsel = r.dataset.p; $$('[data-p]', el).forEach((x) => x.classList.toggle('on', x === r)); } });
  el.querySelector('[data-sf]')?.parentElement.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sf]')?.dataset.sf;
    if (b === 'add') pickObjects({ wellKnown: true, onPick: (list) => app.act(() => { for (const o of list) if (!g.filter.includes(o.guid)) g.filter.push(o.guid); }, `Set-GPPermission -Name ${q(g.name)} -TargetName ${q(list[0].sam ?? list[0].name)} -TargetType ${list[0].type === 'user' ? 'User' : list[0].type === 'computer' ? 'Computer' : 'Group'} -PermissionLevel GpoApply`) });
    if (b === 'rm' && st.fsel && g.filter.includes(st.fsel)) {
      const p = st.fsel;
      const name = dir.principalName(p);
      confirmBox('Group Policy Management', `Do you want to remove this delegation privilege?`, () => {
        app.act(() => { g.filter = g.filter.filter((x) => x !== p); }, `Set-GPPermission -Name ${q(g.name)} -TargetName ${q(name.replace(/^CAFEBRASIL\\/, ''))} -TargetType Group -PermissionLevel GpoRead -Replace`);
        if (p === WELL_KNOWN.AUTH.guid) infoBox('Group Policy Management', 'Se você remover o Authenticated Users do filtro, garanta que ele (ou Domain Computers) continue com permissão de <b>Read</b> na aba Delegation: desde a MS16-072 os computadores leem a GPO com a conta da máquina.<br><br><i>No laboratório, o Read é mantido automaticamente (é o equivalente a -PermissionLevel GpoRead -Replace).</i>');
      });
    }
  });
}

// ---------------------------------------------------------------- editor de GPO
const DECOY = {
  'c-sec': ['Accounts: Guest account status', 'Interactive logon: Message text for users attempting to log on', 'Interactive logon: Do not display last user name'],
  'c-usb': ['CD and DVD: Deny read access', 'Removable Disks: Deny write access'],
  'u-cp': ['Show only specified Control Panel items', 'Hide specified Control Panel items'],
  'u-desk': ['Desktop Wallpaper (theme)', 'Enable Active Desktop'],
  'u-sys': ["Don't run specified Windows applications", 'Prevent access to registry editing tools'],
};
export const GPME_TREE = [
  ['Computer Configuration', 0, null], ['Policies', 1, null], ['Windows Settings', 2, null], ['Security Settings', 3, null], ['Account Policies', 4, null],
  ['Password Policy', 5, 'c-pw'], ['Account Lockout Policy', 5, 'c-lock'], ['Local Policies', 4, null], ['Security Options', 5, 'c-sec'],
  ['Administrative Templates', 2, null], ['System', 3, null], ['Removable Storage Access', 4, 'c-usb'],
  ['Preferences', 1, null], ['Control Panel Settings', 2, null], ['Local Users and Groups', 3, 'c-lug'],
  ['User Configuration', 0, null], ['Policies', 1, null], ['Administrative Templates', 2, null], ['Control Panel', 3, 'u-cp'], ['Desktop', 3, null], ['Desktop', 4, 'u-desk'], ['System', 3, 'u-sys'],
  ['Preferences', 1, null], ['Windows Settings', 2, null], ['Drive Maps', 3, 'u-drv'], ['Control Panel Settings', 2, null], ['Printers', 3, 'u-prn'],
];
const NODE_SETTINGS = { 'c-sec': ['screenLock'], 'c-usb': ['usbBlock'], 'u-cp': ['noControlPanel'], 'u-desk': ['wallpaper'], 'u-sys': ['noCmd'], 'c-lug': ['localAdmins'] };
const HELP = {
  usbBlock: 'Enabled: o Windows nega acesso de leitura e gravação a qualquer pendrive, HD externo ou cartão de memória. Vale para COMPUTADORES (vincule a GPO na OU onde estão as máquinas).',
  screenLock: 'Bloqueia a sessão depois de X segundos sem uso de teclado/mouse. 600 = 10 minutos.',
  noControlPanel: 'Enabled: o usuário não consegue abrir o Painel de Controle nem as Configurações do PC.',
  noCmd: 'Enabled: o usuário não consegue abrir o Prompt de Comando (cmd.exe).',
  wallpaper: 'Define o papel de parede. O usuário não consegue trocar. Use um caminho que todos leem (ex.: \\\\FS01\\Publico\\papel-de-parede.jpg).',
  localAdmins: 'Adiciona um grupo do domínio ao grupo Administrators local de cada PC (ex.: GG_TI, para o suporte instalar programas).',
};

export function openEditor(guid) {
  gpmeState.gpo = guid;
  app.go('gpme');
}

export function renderGpme(el) {
  const dir = d();
  const g = dir.gpos[gpmeState.gpo];
  if (!g) { app.page = 'gpmc'; return renderGpmc(el); }
  const node = gpmeState.node;
  const body = frame(el, { icon: '📝', title: 'Group Policy Management Editor', tool: '<button data-t="back">← Voltar ao Group Policy Management</button>', status: `Editando: ${esc(g.name)}` });
  body.innerHTML = `<div class="mmc-tree" style="width:300px" id="etree"><div class="tn" style="--lv:0"><span class="tw">▼</span><span class="ic">📜</span>${esc(g.name)} [DC01.CAFEBRASIL.LOCAL] Policy</div>
    ${GPME_TREE.map(([label, lv, id]) => `<div class="tn ${id && id === node ? 'on' : ''} ${id ? '' : ''}" style="--lv:${lv + 1}" ${id ? `data-n="${id}"` : ''}><span class="tw">${id ? '' : '▼'}</span><span class="ic">${lv === 0 ? (label.startsWith('Computer') ? '🖥️' : '👤') : id ? '📄' : '📁'}</span>${esc(label)}</div>`).join('')}</div>
    <div class="mmc-main" id="emain"></div>`;
  $('#etree', body).addEventListener('click', (e) => { const n = e.target.closest('[data-n]'); if (n) { gpmeState.node = n.dataset.n; app.changed(); } });
  el.querySelector('.wtool').addEventListener('click', (e) => { if (e.target.closest('[data-t=back]')) app.go('gpmc'); });
  const main = $('#emain', body);
  const part = node.startsWith('c-') ? 'computer' : 'user';
  const st = g.settings[part];
  if (node === 'c-pw' || node === 'c-lock') {
    const pp = g.settings.computer.passwordPolicy;
    const rows = node === 'c-pw'
      ? [['historyCount', 'Enforce password history', (v) => `${v} passwords remembered`], ['maxAgeDays', 'Maximum password age', (v) => `${v} days`], [null, 'Minimum password age', () => '1 days'], ['minLength', 'Minimum password length', (v) => `${v} characters`], ['complexity', 'Password must meet complexity requirements', (v) => (v ? 'Enabled' : 'Disabled')], [null, 'Store passwords using reversible encryption', () => 'Disabled']]
      : [['lockoutMinutes', 'Account lockout duration', (v) => `${v} minutes`], ['lockoutThreshold', 'Account lockout threshold', (v) => `${v} invalid logon attempts`], ['lockoutMinutes', 'Reset account lockout counter after', (v) => `${v} minutes`]];
    const isDomain = dir.links.some((l) => l.gpo === g.guid && l.target === 'domain');
    main.innerHTML = `<div class="pane-title">📄 ${node === 'c-pw' ? 'Password Policy' : 'Account Lockout Policy'}</div>${!isDomain ? '<div class="wnote" style="margin:8px">⚠️ Esta GPO <b>não está vinculada no domínio</b>. Para as contas do domínio, a política de senha/bloqueio só vale vinda de uma GPO vinculada no domínio (normalmente a Default Domain Policy).</div>' : ''}
      <div class="list-wrap"><table class="grid gpset"><tr><th style="width:60%">Policy</th><th>Policy Setting</th></tr>${rows.map(([k, l, f], i) => `<tr class="row ${k ? '' : 'dim'}" data-pw="${i}"><td>📄 ${l}</td><td class="st">${pp ? f(k ? pp[k] : null) : 'Not Defined'}</td></tr>`).join('')}</table></div>`;
    main.querySelector('.grid').addEventListener('dblclick', (e) => {
      const r = e.target.closest('[data-pw]');
      if (!r) return;
      const [k, l] = rows[Number(r.dataset.pw)];
      if (!k) { toast('Essa política existe, mas não é simulada no laboratório.'); return; }
      editPw(g, k, l);
    });
    return;
  }
  if (node === 'u-drv' || node === 'u-prn') {
    const isDrv = node === 'u-drv';
    const arr = st[isDrv ? 'driveMaps' : 'printers'] ?? [];
    main.innerHTML = `<div class="pane-title">${isDrv ? '🗂️ Drive Maps' : '🖨️ Printers'}</div><div class="wtool"><button data-new="1">➕ New › ${isDrv ? 'Mapped Drive' : 'Shared Printer'}</button><span style="color:#666">Clique duplo para editar · botão direito para apagar</span></div>
      <div class="list-wrap" id="plist"><table class="grid"><tr>${isDrv ? '<th>Name</th><th>Order</th><th>Action</th><th>Path</th><th>Filters</th>' : '<th>Name</th><th>Order</th><th>Action</th><th>Path</th><th>Filters</th>'}</tr>${arr.map((x, i) => `<tr class="row" data-i="${i}"><td>${isDrv ? `🗂️ ${x.letter}:` : `🖨️ ${esc(x.path.split('\\').pop())}`}</td><td>${i + 1}</td><td>${esc(x.action ?? 'Update')}</td><td>${esc(x.path)}</td><td>${x.targetGroup ? `the user is a member of the security group CAFEBRASIL\\${esc(x.targetGroup)}` : ''}</td></tr>`).join('')}</table>${arr.length ? '' : '<div class="empty-pane">There are no items to show in this view. Clique em New.</div>'}</div>`;
    main.querySelector('[data-new]').addEventListener('click', () => editPref(g, isDrv, null));
    const pl = $('#plist', main);
    pl.addEventListener('dblclick', (e) => { const r = e.target.closest('[data-i]'); if (r) editPref(g, isDrv, Number(r.dataset.i)); });
    pl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const r = e.target.closest('[data-i]');
      contextMenu(e.clientX, e.clientY, r ? [{ label: 'Properties', act: () => editPref(g, isDrv, Number(r.dataset.i)) }, { label: 'Delete', act: () => app.act(() => { const a = g.settings.user[isDrv ? 'driveMaps' : 'printers']; a.splice(Number(r.dataset.i), 1); if (!a.length) delete g.settings.user[isDrv ? 'driveMaps' : 'printers']; }, isDrv ? `Set-LabGPDriveMap -Name ${q(g.name)} -Letter ${arr[Number(r.dataset.i)].letter} -Remove` : `Set-LabGPPrinter -Name ${q(g.name)} -Path ${arr[Number(r.dataset.i)].path} -Remove`) }] : [{ label: `New › ${isDrv ? 'Mapped Drive' : 'Shared Printer'}`, act: () => editPref(g, isDrv, null) }]);
    });
    return;
  }
  const keys = NODE_SETTINGS[node] ?? [];
  main.innerHTML = `<div class="pane-title">📄 ${esc(GPME_TREE.find((x) => x[2] === node)?.[0] ?? '')}</div><div class="list-wrap"><table class="grid gpset"><tr><th style="width:62%">Setting</th><th>State</th><th>Comment</th></tr>
    ${keys.map((k) => `<tr class="row" data-k="${k}"><td>📄 ${esc(SETTINGS[k].label)}</td><td class="st">${st[k] === undefined ? 'Not configured' : st[k] === false ? 'Disabled' : 'Enabled'}</td><td>No</td></tr>`).join('')}
    ${(DECOY[node] ?? []).map((l) => `<tr class="row decoy" data-decoy="1"><td>📄 ${esc(l)}</td><td>Not configured</td><td>No</td></tr>`).join('')}</table></div><p class="small" style="color:#666;padding:6px 12px">Clique duplo numa configuração para editar. (As acinzentadas existem no Windows, mas não são simuladas aqui.)</p>`;
  main.querySelector('.grid').addEventListener('dblclick', (e) => {
    const r = e.target.closest('[data-k],[data-decoy]');
    if (!r) return;
    if (r.dataset.decoy) { toast('Essa configuração existe no Windows, mas não é simulada no laboratório.'); return; }
    editSetting(g, r.dataset.k);
  });
}

function editSetting(g, key) {
  const s = SETTINGS[key];
  const cur = g.settings[s.part][key];
  const state = cur === undefined ? 'nc' : cur === false ? 'dis' : 'en';
  const opt = s.kind === 'number' ? `<label>${esc(s.label.split(':').pop())} (segundos):</label><input class="win-in" type="number" min="1" max="599940" data-f="v" value="${esc(typeof cur === 'number' ? cur : 600)}" />`
    : s.kind === 'text' ? `<label>${key === 'wallpaper' ? 'Wallpaper Name:' : 'Grupo a adicionar:'}</label><input class="win-in" data-f="v" value="${esc(typeof cur === 'string' ? cur : '')}" placeholder="${esc(s.placeholder ?? '')}" spellcheck="false" />` : '';
  dialog({
    title: s.label, icon: '📄', wide: true,
    body: `<div style="display:grid;grid-template-columns:170px 1fr;gap:12px"><div>${[['nc', 'Not Configured'], ['en', 'Enabled'], ['dis', 'Disabled']].map(([v, l]) => `<div class="wck"><input type="radio" name="gs" data-f="state" value="${v}" id="gs-${v}" ${state === v ? 'checked' : ''}/><label for="gs-${v}">${l}</label></div>`).join('')}</div>
      <div><div class="wf" style="grid-template-columns:1fr">${opt || '<span style="color:#777">(sem opções)</span>'}</div><div class="wnote info" style="margin-top:10px"><b>Help:</b> ${esc(HELP[key] ?? '')}</div><p class="small" style="color:#666">${esc(s.path)}</p></div></div>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => {
      const f = readForm(box);
      return app.act(() => {
        const bag = g.settings[s.part];
        if (f.state === 'nc') delete bag[key];
        else if (f.state === 'dis') { if (s.kind === 'bool') bag[key] = false; else delete bag[key]; }
        else if (s.kind === 'bool') bag[key] = true;
        else if (s.kind === 'number') { const n = Number(f.v); if (!(n > 0)) throw new AdError('Informe um número de segundos maior que zero.'); bag[key] = n; }
        else { if (!f.v?.trim()) throw new AdError('Preencha o valor da configuração.', key === 'wallpaper' ? 'Ex.: \\\\FS01\\Publico\\papel-de-parede.jpg' : 'Ex.: CAFEBRASIL\\GG_TI'); bag[key] = f.v.trim(); }
      }, s.key ? `Set-GPRegistryValue -Name ${q(g.name)} -Key "${s.key}" -ValueName ${s.value} -Type ${s.kind === 'text' ? 'String' : 'DWord'} -Value ${s.kind === 'bool' ? (f.state === 'en' ? 1 : 0) : q(f.v ?? '')}` : `Set-LabGPSetting -Name ${q(g.name)} -Setting ${key} -Value ${q(f.v ?? '')}`) !== false;
    } }, { label: 'Cancel' }],
  });
}

function editPw(g, k, label) {
  const pp = g.settings.computer.passwordPolicy;
  const isBool = k === 'complexity';
  const unit = { historyCount: 'passwords remembered', maxAgeDays: 'days', minLength: 'characters', lockoutMinutes: 'minutes', lockoutThreshold: 'invalid logon attempts' }[k];
  dialog({
    title: `${label} Properties`, icon: '📄',
    body: `<div class="wck"><input type="checkbox" id="def" ${pp ? 'checked' : ''} /><label for="def">Define this policy setting</label></div>
      <div style="margin:10px 0 0 22px">${isBool ? `<div class="wck"><input type="radio" name="pb" id="pb1" value="1" ${pp?.complexity !== false ? 'checked' : ''}/><label for="pb1">Enabled</label></div><div class="wck"><input type="radio" name="pb" id="pb0" value="0" ${pp?.complexity === false ? 'checked' : ''}/><label for="pb0">Disabled</label></div>` : `<input class="win-in" type="number" id="pv" style="width:110px" value="${pp ? pp[k] : ''}" /> ${unit}`}</div>
      ${k === 'lockoutThreshold' ? '<div class="wnote info">0 = a conta nunca é bloqueada (força bruta liberada). Recomendado: 5 a 10.</div>' : ''}${k === 'minLength' ? '<div class="wnote info">Na política do domínio o máximo é 14. Recomendado: 10 a 14.</div>' : ''}`,
    buttons: [{ label: 'OK', primary: true, act: (box) => {
      if (!$('#def', box).checked) { toast('No laboratório, a política de senha não pode ficar "Not Defined" (deixe marcado e ajuste o valor).'); return false; }
      const v = isBool ? $('[name=pb]:checked', box).value === '1' : Number($('#pv', box).value);
      return app.act(() => {
        if (!isBool && !(v >= 0)) throw new AdError('Valor inválido.');
        if (k === 'minLength' && v > 14) throw new AdError('The value must be between 0 and 14.', 'O máximo para a política do domínio é 14.');
        if (k === 'maxAgeDays' && v > 999) throw new AdError('The value must be between 0 and 999.');
        g.settings.computer.passwordPolicy = { ...(pp ?? d().pwPolicy()), [k]: v };
      }, `Set-ADDefaultDomainPasswordPolicy -Identity cafebrasil.local -${{ historyCount: 'PasswordHistoryCount', maxAgeDays: 'MaxPasswordAge', minLength: 'MinPasswordLength', complexity: 'ComplexityEnabled', lockoutMinutes: 'LockoutDuration', lockoutThreshold: 'LockoutThreshold' }[k]} ${isBool ? `$${v}` : k === 'maxAgeDays' ? `${v}.00:00:00` : k === 'lockoutMinutes' ? `00:${String(v).padStart(2, '0')}:00` : v}`) !== false;
    } }, { label: 'Cancel' }],
  });
}

function editPref(g, isDrv, idx) {
  const key = isDrv ? 'driveMaps' : 'printers';
  const cur = idx != null ? g.settings.user[key][idx] : { letter: 'F', path: '', label: '', targetGroup: null, action: 'Update' };
  dialog({
    title: isDrv ? 'New Drive Properties' : 'New Shared Printer Properties', icon: isDrv ? '🗂️' : '🖨️', wide: true,
    body: `<div class="wtabs"><button class="on">General</button><button class="off">Common</button></div><div class="tabpage"><div class="wf" style="grid-template-columns:150px 1fr">
      <label>Action:</label><select class="win-in" data-f="action">${['Create', 'Replace', 'Update', 'Delete'].map((a) => `<option ${cur.action === a ? 'selected' : ''}>${a}</option>`).join('')}</select>
      <label>${isDrv ? 'Location:' : 'Share path:'}</label><input class="win-in" data-f="path" value="${esc(cur.path)}" placeholder="${isDrv ? '\\\\FS01\\Financeiro' : '\\\\FS01\\HP-Diretoria'}" spellcheck="false" />
      ${isDrv ? `<label>Label as:</label><input class="win-in" data-f="label" value="${esc(cur.label ?? '')}" /><label>Drive Letter:</label><select class="win-in" data-f="letter" style="width:90px">${'DEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => `<option ${cur.letter === l ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
      </div>
      <fieldset class="wgroup" style="margin-top:12px"><legend>Common › Item-level targeting</legend><div class="wck"><input type="checkbox" id="ilt" ${cur.targetGroup ? 'checked' : ''}/><label for="ilt">Item-level targeting: aplicar só se o usuário for membro do grupo</label></div>
      <div style="display:flex;gap:6px;margin-top:4px"><input class="win-in" id="tg" value="${esc(cur.targetGroup ?? '')}" placeholder="ex.: GG_Financeiro" spellcheck="false" /><button class="wbtn" id="tgp">Targeting...</button></div></fieldset></div>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => {
      const f = readForm(box);
      const tg = $('#ilt', box).checked ? $('#tg', box).value.trim().replace(/^CAFEBRASIL\\/i, '') : null;
      const letter = f.letter;
      return app.act(() => {
        if (!/^\\\\[^\\]+\\[^\\]+/.test(f.path ?? '')) throw new AdError('The path is not a valid UNC path.', 'Use o caminho de rede: \\\\FS01\\NomeDoCompartilhamento');
        if (tg && !d().find(tg, ['group'])) throw new AdError(`The group "${tg}" was not found.`, 'Digite o nome de um grupo existente (ex.: GG_Financeiro) ou use Targeting...');
        const arr = [...(g.settings.user[key] ?? [])];
        const item = isDrv ? { letter, path: f.path.trim(), label: f.label ?? '', targetGroup: tg, action: f.action } : { path: f.path.trim(), targetGroup: tg, action: f.action };
        if (idx != null) arr.splice(idx, 1);
        const dup = arr.findIndex((x) => (isDrv ? x.letter === letter : x.path.toLowerCase() === item.path.toLowerCase()));
        if (dup >= 0) arr.splice(dup, 1);
        arr.push(item);
        g.settings.user[key] = arr;
      }, isDrv ? `Set-LabGPDriveMap -Name ${q(g.name)} -Letter ${letter} -Path ${f.path}${tg ? ` -TargetGroup ${tg}` : ''}` : `Set-LabGPPrinter -Name ${q(g.name)} -Path ${f.path}${tg ? ` -TargetGroup ${tg}` : ''}`) !== false;
    } }, { label: 'Cancel' }],
    onMount: (box) => { $('#tgp', box).addEventListener('click', () => pickObjects({ title: 'Select Group', types: ['group'], multi: false, onPick: ([gg]) => { $('#tg', box).value = gg.name; $('#ilt', box).checked = true; } })); },
  });
}
