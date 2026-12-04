// Active Directory Users and Computers: árvore, lista, botão direito e as janelas de propriedades.
import { app, esc, frame, toast, closeModal, $, $$ } from './main.js';
import { navButtons, contextMenu, dialog, tabbed, confirmBox, errorBox, infoBox, pickObjects, pickContainer, readForm, icon } from './dialogs.js';
import { AdError } from '../core/directory.js';
import { fmtDate } from '../core/ps.js';

export const aducState = { sel: 'domain', open: new Set(['domain']), picked: new Set(), last: null };
const d = () => app.world;
const q = (s) => (/[\s,]/.test(s) ? `"${s}"` : s);
const dnq = (o) => `"${d().dn(o)}"`;
const path = (guid) => (guid === 'domain' || guid == null ? d().domain.dn : d().dn(guid));

export function typeLabel(o) {
  if (o.type === 'ou') return 'Organizational Unit';
  if (o.type === 'container') return 'Container';
  if (o.type === 'builtin') return 'builtinDomain';
  if (o.type === 'user') return 'User';
  if (o.type === 'computer') return 'Computer';
  if (o.type === 'group') return `${o.attrs.category === 'Security' ? 'Security' : 'Distribution'} Group - ${o.attrs.scope === 'DomainLocal' ? 'Domain Local' : o.attrs.scope}`;
  return o.type;
}

export function renderAduc(el) {
  const st = aducState;
  const dir = d();
  if (st.sel !== 'domain' && !dir.get(st.sel)) st.sel = 'domain';
  const selObj = st.sel === 'domain' ? null : dir.get(st.sel);
  const items = dir.children(st.sel === 'domain' ? null : st.sel);
  for (const g of [...st.picked]) if (!dir.get(g)) st.picked.delete(g);
  const tool = `<button data-t="back" title="Voltar">←</button><button data-t="up" title="Subir um nível">↑</button><span class="sep"></span>
    <button data-t="new-user" title="Create a new user in the current container">👤＋</button><button data-t="new-group" title="Create a new group in the current container">👥＋</button><button data-t="new-ou" title="Create a new organizational unit in the current container">📂＋</button>
    <span class="sep"></span><button data-t="find" title="Find objects in Active Directory Domain Services">🔍 Find</button><button data-t="refresh" title="Refresh">↻</button>`;
  const body = frame(el, { icon: '👥', title: 'Active Directory Users and Computers', tool, status: `${items.length} objeto(s) · <span title="DN da pasta selecionada">${esc(path(st.sel))}</span>` });
  const node = (o, lv) => {
    const kids = dir.children(o.guid).filter((k) => dir.isContainer(k));
    const open = st.open.has(o.guid);
    return `<div class="tn ${st.sel === o.guid ? 'on' : ''}" style="--lv:${lv}" data-node="${o.guid}"><span class="tw" data-tw="${o.guid}">${kids.length ? (open ? '▼' : '▶') : ''}</span><span class="ic">${icon(o.type)}</span>${esc(o.name)}</div>${open ? kids.map((k) => node(k, lv + 1)).join('') : ''}`;
  };
  const roots = dir.children(null).filter((o) => dir.isContainer(o));
  body.innerHTML = `<div class="mmc-tree" id="atree">
      <div class="tn" style="--lv:0"><span class="tw">▼</span><span class="ic">🗂️</span>Active Directory Users and Computers [DC01.cafebrasil.local]</div>
      <div class="tn off" style="--lv:1"><span class="tw">▶</span><span class="ic">📁</span>Saved Queries</div>
      <div class="tn ${st.sel === 'domain' ? 'on' : ''}" style="--lv:1" data-node="domain"><span class="tw" data-tw="domain">${st.open.has('domain') ? '▼' : '▶'}</span><span class="ic">🌐</span>cafebrasil.local</div>
      ${st.open.has('domain') ? roots.map((o) => node(o, 2)).join('') : ''}
    </div>
    <div class="mmc-main"><div class="list-wrap" id="alist">
      <table class="grid"><tr><th style="width:42%">Name</th><th>Type</th><th>Description</th></tr>
      ${items.map((o) => `<tr class="row ${st.picked.has(o.guid) ? 'on' : ''} ${o.type === 'user' && o.attrs.lockedOut ? '' : ''}" data-obj="${o.guid}"><td>${icon(o.type, o)} ${esc(o.name)}</td><td>${esc(typeLabel(o))}</td><td>${esc(o.attrs.description ?? '')}</td></tr>`).join('')}
      </table>${items.length ? '' : '<div class="empty-pane">There are no items to show in this view.</div>'}</div></div>`;

  // árvore
  $('#atree', body).addEventListener('click', (e) => {
    const tw = e.target.closest('[data-tw]');
    if (tw) { const g = tw.dataset.tw; if (st.open.has(g)) st.open.delete(g); else st.open.add(g); app.changed(); return; }
    const n = e.target.closest('[data-node]');
    if (n) select(n.dataset.node);
  });
  $('#atree', body).addEventListener('contextmenu', (e) => {
    const n = e.target.closest('[data-node]');
    if (!n) return;
    e.preventDefault();
    select(n.dataset.node, false);
    containerMenu(e.clientX, e.clientY, n.dataset.node);
  });
  // lista
  const list = $('#alist', body);
  list.addEventListener('click', (e) => {
    const r = e.target.closest('[data-obj]');
    if (!r) { st.picked.clear(); $$('.row', list).forEach((x) => x.classList.remove('on')); return; }
    if (e.ctrlKey || e.metaKey) { if (st.picked.has(r.dataset.obj)) st.picked.delete(r.dataset.obj); else st.picked.add(r.dataset.obj); } else if (e.shiftKey && st.last) {
      const rows = $$('[data-obj]', list).map((x) => x.dataset.obj);
      const [a, b] = [rows.indexOf(st.last), rows.indexOf(r.dataset.obj)].sort((x, y) => x - y);
      rows.slice(a, b + 1).forEach((g) => st.picked.add(g));
    } else { st.picked = new Set([r.dataset.obj]); }
    st.last = r.dataset.obj;
    $$('.row', list).forEach((x) => x.classList.toggle('on', st.picked.has(x.dataset.obj)));
  });
  list.addEventListener('dblclick', (e) => {
    const r = e.target.closest('[data-obj]');
    if (!r) return;
    const o = dir.get(r.dataset.obj);
    if (dir.isContainer(o)) { st.open.add(st.sel); select(o.guid); } else properties(o);
  });
  list.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const r = e.target.closest('[data-obj]');
    if (!r) { containerMenu(e.clientX, e.clientY, st.sel); return; }
    if (!st.picked.has(r.dataset.obj)) { st.picked = new Set([r.dataset.obj]); $$('.row', list).forEach((x) => x.classList.toggle('on', st.picked.has(x.dataset.obj))); }
    const objs = [...st.picked].map((g) => dir.get(g)).filter(Boolean);
    if (objs.length === 1 && dir.isContainer(objs[0])) containerMenu(e.clientX, e.clientY, objs[0].guid);
    else objectMenu(e.clientX, e.clientY, objs);
  });
  el.querySelector('.wtool').addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (!t) return;
    if (t === 'up' || t === 'back') { if (selObj) select(selObj.parent ?? 'domain'); }
    if (t === 'new-user') newUser(st.sel);
    if (t === 'new-group') newGroup(st.sel);
    if (t === 'new-ou') newOU(st.sel);
    if (t === 'find') find();
    if (t === 'refresh') app.changed();
  });
  el.querySelector('.wmenu').addEventListener('click', (e) => {
    const b = e.target.closest('[data-menu="Action"]');
    if (!b) return;
    e.stopPropagation();
    const r = b.getBoundingClientRect();
    const objs = [...st.picked].map((g) => dir.get(g)).filter(Boolean);
    if (objs.length && !(objs.length === 1 && dir.isContainer(objs[0]))) objectMenu(r.left, r.bottom, objs); else containerMenu(r.left, r.bottom, objs[0]?.guid ?? st.sel);
  }, true);
}

function select(guid, render = true) {
  aducState.sel = guid;
  aducState.picked.clear();
  let cur = guid === 'domain' ? null : d().get(guid);
  aducState.open.add('domain');
  while (cur?.parent) { aducState.open.add(cur.parent); cur = d().get(cur.parent); }
  if (render) app.changed();
}

// ---------------------------------------------------------------- menus
function containerMenu(x, y, guid) {
  const o = guid === 'domain' ? null : d().get(guid);
  const canNew = !o || o.type === 'ou' || o.type === 'container';
  const canOU = !o || o.type === 'ou';
  contextMenu(x, y, [
    { label: 'Delegate Control...', disabled: true },
    { label: 'Find...', act: () => find() },
    ...(canNew ? [{ label: 'New', sub: [{ label: 'Computer', act: () => newComputer(guid) }, { label: 'Contact', disabled: true }, { label: 'Group', act: () => newGroup(guid) }, { label: 'InetOrgPerson', disabled: true }, { label: 'Organizational Unit', act: () => newOU(guid), disabled: !canOU }, { label: 'Printer', disabled: true }, { label: 'User', act: () => newUser(guid) }, { label: 'Shared Folder', disabled: true }] }] : []),
    '-',
    ...(o?.type === 'ou' ? [{ label: 'Move...', act: () => moveObjs([o]) }, { label: 'Delete', act: () => deleteObjs([o]) }, { label: 'Rename', act: () => renameObj(o) }] : []),
    { label: 'Refresh', act: () => app.changed() },
    '-',
    { label: 'Properties', act: () => (o ? (o.type === 'ou' ? ouProps(o) : infoBox(o.name, `<p><b>${esc(o.name)}</b> (${esc(typeLabel(o))})</p><p>${esc(o.attrs.description)}</p><p class="small">Containers padrão não recebem GPO. Crie OUs para organizar.</p>`)) : domainProps()) },
  ]);
}

function objectMenu(x, y, objs) {
  const one = objs.length === 1 ? objs[0] : null;
  const allUsers = objs.every((o) => o.type === 'user');
  const accounts = objs.every((o) => o.type === 'user' || o.type === 'computer');
  const anyDisabled = objs.some((o) => !o.attrs.enabled);
  const anyEnabled = objs.some((o) => o.attrs.enabled);
  contextMenu(x, y, [
    ...(one?.type === 'user' ? [{ label: 'Copy...', act: () => newUser(one.parent ?? 'domain', one) }] : []),
    ...(objs.every((o) => o.type !== 'ou') ? [{ label: 'Add to a group...', act: () => addToGroup(objs) }] : []),
    ...(one?.type === 'user' ? [{ label: 'Name Mappings...', disabled: true }] : []),
    ...(accounts && anyDisabled ? [{ label: 'Enable Account', act: () => setEnabled(objs, true) }] : []),
    ...(accounts && anyEnabled ? [{ label: 'Disable Account', act: () => setEnabled(objs, false) }] : []),
    ...(one?.type === 'user' ? [{ label: 'Reset Password...', act: () => resetPassword(one) }] : []),
    ...(one?.type === 'computer' ? [{ label: 'Reset Account', disabled: true }] : []),
    { label: 'Move...', act: () => moveObjs(objs) },
    ...(one?.type === 'user' ? [{ label: 'Open Home Page', disabled: true }, { label: 'Send Mail', disabled: true }] : []),
    '-',
    { label: 'Cut', disabled: true },
    { label: 'Delete', act: () => deleteObjs(objs) },
    ...(one ? [{ label: 'Rename', act: () => renameObj(one) }] : []),
    '-',
    { label: 'Properties', act: () => (one ? properties(one) : allUsers ? multiUserProps(objs) : toast('Selecione um objeto só para ver as propriedades.')) },
  ]);
}

// ---------------------------------------------------------------- ações
function setEnabled(objs, on) {
  app.act(() => {
    for (const o of objs) {
      if (o.type === 'user' && on && !o.attrs.password) throw new AdError('Windows cannot enable object because:\nUnable to update the password. The value provided for the new password does not meet the length, complexity, or history requirements of the domain.', 'A conta não tem senha. Use Reset Password... antes de habilitar.');
      if (o.attrs.sam === 'Administrator' && !on) throw new AdError('Access is denied.', 'Não desabilite o Administrator no laboratório.');
      o.attrs.enabled = on;
    }
  }, `${on ? 'Enable' : 'Disable'}-ADAccount -Identity ${q(objs[0].attrs.sam?.replace(/\$$/, '') ?? objs[0].name)}${objs.length > 1 ? ' (…para cada um)' : ''}`);
  if (objs.length === 1) dialog({ title: 'Active Directory Domain Services', icon: 'ℹ️', body: `<div class="msgbox"><span class="big">ℹ️</span><div>Object ${esc(objs[0].name)} has been ${on ? 'enabled' : 'disabled'}.</div></div>` });
}

function moveObjs(objs) {
  pickContainer({ onPick: (guid) => app.act(() => { for (const o of objs) d().move(o, guid ? d().dn(guid) : 'domain'); }, `Move-ADObject -Identity ${dnq(objs[0])} -TargetPath "${path(guid)}"`) });
}

function deleteObjs(objs) {
  const one = objs.length === 1 ? objs[0] : null;
  const msg = one ? `Are you sure you want to delete the ${typeLabel(one).replace(/ - .*/, '')} named '${esc(one.name)}'?` : `Are you sure you want to delete these ${objs.length} objects?`;
  confirmBox('Active Directory Domain Services', msg, () => {
    const kids = objs.filter((o) => d().all().some((x) => x.parent === o.guid));
    const go = () => app.act(() => { for (const o of objs) d().remove(o, { recursive: true }); aducState.picked.clear(); }, `${one?.type === 'user' ? 'Remove-ADUser' : one?.type === 'group' ? 'Remove-ADGroup' : one?.type === 'computer' ? 'Remove-ADComputer' : one?.type === 'ou' ? 'Remove-ADOrganizationalUnit' : 'Remove-ADObject'} -Identity ${dnq(objs[0])}${kids.length ? ' -Recursive' : ''}`);
    if (kids.length) confirmBox('Confirm Subtree Deletion', `Object '${esc(kids[0].name)}' contains other objects. Are you sure you want to delete object '${esc(kids[0].name)}' and all of the objects it contains?`, go);
    else go();
  });
}

function renameObj(o) {
  dialog({
    title: 'Rename', icon: '✏️', body: `<div class="wf"><label>New name:</label><input class="win-in" id="rn" value="${esc(o.name)}" /></div>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => app.act(() => { const n = $('#rn', box).value.trim(); if (!n) throw new AdError('The name cannot be empty.'); if (d().all().some((x) => x.parent === o.parent && x.guid !== o.guid && x.name.toLowerCase() === n.toLowerCase())) throw new AdError('An object with this name already exists.', 'Já existe um objeto com esse nome aqui.'); o.name = n; if (o.type === 'user') o.attrs.displayName = n; }, `Rename-ADObject -Identity ${dnq(o)} -NewName ${q($('#rn', box).value.trim())}`) }, { label: 'Cancel' }],
  });
}

function addToGroup(objs) {
  pickObjects({
    title: 'Select Groups', types: ['group'],
    onPick: (gs) => app.act(() => {
      for (const g of gs) for (const o of objs) d().member(d().get(g.guid), o, true);
      infoBox('Active Directory Domain Services', 'The Add to Group operation was successfully completed.');
    }, `Add-ADGroupMember -Identity ${q(gs[0].name)} -Members ${objs.map((o) => o.attrs.sam?.replace(/\$$/, '') ?? o.name).join(',')}`),
  });
}

function resetPassword(u) {
  const locked = u.attrs.lockedOut;
  dialog({
    title: 'Reset Password', icon: '🔑',
    body: `<div class="wf"><label>New password:</label><input class="win-in" type="password" id="p1" autocomplete="new-password" />
      <label>Confirm password:</label><input class="win-in" type="password" id="p2" autocomplete="new-password" />
      <div class="full wck"><input type="checkbox" id="mc" checked /><label for="mc">User must change password at next logon</label></div>
      <div class="full small" style="color:#555">The user must logoff and then logon again for the change to take effect.</div>
      <div class="full wgroup"><span class="lg">Account Lockout Status on this Domain Controller: <b>${locked ? 'Locked out' : 'Unlocked'}</b></span>
        <div class="wck"><input type="checkbox" id="ul" ${locked ? '' : 'disabled'} /><label for="ul">Unlock the user's account</label></div></div></div>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => {
      const p1 = $('#p1', box).value, p2 = $('#p2', box).value;
      if (p1 !== p2) { errorBox(new AdError('The passwords do not match.', 'As duas senhas digitadas não são iguais.')); return false; }
      const ok = app.act(() => {
        const mc = $('#mc', box).checked;
        if (mc && u.attrs.neverExpires) throw new AdError('You specified that the password should never expire. The user will not be required to change the password at next logon.', 'Desmarque "Password never expires" na aba Account para poder exigir a troca.');
        d().setPassword(u, p1, { mustChange: mc });
        if ($('#ul', box).checked) d().unlock(u);
      }, `Set-ADAccountPassword -Identity ${u.attrs.sam} -Reset -NewPassword (ConvertTo-SecureString "${p1.replace(/"/g, '`"')}" -AsPlainText -Force)${$('#mc', box).checked ? `; Set-ADUser ${u.attrs.sam} -ChangePasswordAtLogon $true` : ''}`);
      if (ok) infoBox('Active Directory Domain Services', `The password for ${esc(u.name)} has been changed.`);
      return ok !== false;
    } }, { label: 'Cancel' }],
  });
}

// ---------------------------------------------------------------- criação
export function newUser(containerGuid, template = null) {
  const c = containerGuid === 'domain' ? null : d().get(containerGuid);
  if (c && !['ou', 'container'].includes(c.type)) { toast('Escolha uma OU ou container para criar o usuário.'); return; }
  const where = c ? d().canonical(c) : d().domain.dns;
  const draft = { given: '', surname: '', name: '', upn: '', sam: '', p1: '', p2: '', mustChange: true, cannotChange: template?.attrs.cannotChange ?? false, neverExpires: false, disabled: template ? !template.attrs.enabled : false };
  let step = 1;
  const title = template ? 'Copy Object - User' : 'New Object - User';
  const draw = (box) => {
    const b = box.querySelector('.dbody');
    b.innerHTML = `<div style="margin-bottom:10px">👤 Create in: <b>${esc(where)}</b>${template ? `<br><small>Copiando de <b>${esc(template.name)}</b>: OU, grupos (Member Of), departamento, empresa e gerente.</small>` : ''}</div>
      ${step === 1 ? `<div class="wf" style="grid-template-columns:150px 1fr">
        <label>First name:</label><input class="win-in" data-f="given" value="${esc(draft.given)}" />
        <label>Last name:</label><input class="win-in" data-f="surname" value="${esc(draft.surname)}" />
        <label>Full name:</label><input class="win-in" data-f="name" value="${esc(draft.name)}" />
        <label>User logon name:</label><div style="display:flex;gap:4px"><input class="win-in" data-f="upn" value="${esc(draft.upn)}" spellcheck="false" /><select class="win-in" style="width:170px"><option>@cafebrasil.local</option></select></div>
        <label class="full" style="margin-top:4px">User logon name (pre-Windows 2000):</label>
        <div class="full" style="display:flex;gap:4px"><input class="win-in" value="CAFEBRASIL\\" readonly style="width:150px" /><input class="win-in" data-f="sam" value="${esc(draft.sam)}" spellcheck="false" /></div></div>`
      : step === 2 ? `<div class="wf" style="grid-template-columns:150px 1fr">
        <label>Password:</label><input class="win-in" type="password" data-f="p1" value="${esc(draft.p1)}" autocomplete="new-password" />
        <label>Confirm password:</label><input class="win-in" type="password" data-f="p2" value="${esc(draft.p2)}" autocomplete="new-password" />
        <div class="full">${[['mustChange', 'User must change password at next logon'], ['cannotChange', 'User cannot change password'], ['neverExpires', 'Password never expires'], ['disabled', 'Account is disabled']].map(([k, l]) => `<div class="wck"><input type="checkbox" data-f="${k}" id="nu-${k}" ${draft[k] ? 'checked' : ''} /><label for="nu-${k}">${l}</label></div>`).join('')}</div></div>
        <div class="wnote info small">Política atual: mínimo de ${d().pwPolicy().minLength} caracteres${d().pwPolicy().complexity ? ' e 3 destes 4: minúscula, MAIÚSCULA, número, símbolo' : ''}.</div>`
      : `<p>When you click Finish, the following object will be created:</p><div class="wbox" style="height:auto;padding:8px">Full name: ${esc(draft.name)}<br><br>User logon name: ${esc(draft.upn)}@cafebrasil.local<br><br>${draft.mustChange ? 'The user must change the password at next logon.<br>' : ''}${draft.neverExpires ? 'The password never expires.<br>' : ''}${draft.disabled ? 'The account is disabled.<br>' : ''}</div>`}`;
    navButtons(box, step, 3, 'Finish', '&lt; Back');
    if (!b.dataset.bound) {
      // liga uma vez só (o corpo é redesenhado a cada passo do assistente)
      b.dataset.bound = '1';
      b.addEventListener('input', (e) => {
        Object.assign(draft, readForm(b));
        const f = e.target.dataset.f;
        const nameEl = $('[data-f=name]', b), samEl = $('[data-f=sam]', b);
        if ((f === 'given' || f === 'surname') && nameEl) { draft.name = `${draft.given} ${draft.surname}`.trim(); nameEl.value = draft.name; }
        if (f === 'upn' && samEl) { draft.sam = draft.upn.slice(0, 20); samEl.value = draft.sam; }
      });
      b.addEventListener('change', () => Object.assign(draft, readForm(b)));
    }
    setTimeout(() => { if (!b.contains(document.activeElement)) b.querySelector('input:not([readonly])')?.focus(); }, 20);
  };
  const box = dialog({ title, icon: '👤', body: '', buttons: [] });
  box.addEventListener('click', (e) => {
    const n = e.target.closest('[data-nav]')?.dataset.nav;
    if (!n) return;
    Object.assign(draft, readForm(box.querySelector('.dbody')));
    if (n === 'cancel') { closeModal(box); return; }
    if (n === 'back') { step--; draw(box); return; }
    if (step === 1) {
      if (!draft.name.trim()) return errorBox(new AdError('The Full name field is required.', 'Preencha First name/Last name (o Full name é montado sozinho).'));
      if (!draft.upn.trim() || !draft.sam.trim()) return errorBox(new AdError('The user logon name is required.', 'Preencha o User logon name (ex.: lucas.ferreira).'));
      if (d().find(draft.sam, ['user', 'group', 'computer'])) return errorBox(new AdError(`The user logon name you have chosen is already in use in this domain.`, 'Já existe uma conta com esse logon. Escolha outro (ex.: nome.sobrenome2).'));
      step = 2; draw(box); return;
    }
    if (step === 2) {
      if (draft.p1 !== draft.p2) return errorBox(new AdError('The passwords do not match.', 'Digite a mesma senha nos dois campos.'));
      if (draft.mustChange && draft.neverExpires) return errorBox(new AdError('You specified that the password should never expire. The user will not be required to change the password at next logon.', 'Escolha só uma das duas opções.'));
      if (draft.mustChange && draft.cannotChange) return errorBox(new AdError('You cannot check both User must change password at next logon and User cannot change password for the same user.', 'Escolha só uma das duas opções.'));
      try { d().checkPassword(draft.p1, draft.sam); } catch (er) { return errorBox(new AdError(`Windows cannot set the password for ${draft.name} because:\n${er.message}`, er.hint)); }
      step = 3; draw(box); return;
    }
    const ok = app.act(() => {
      const u = d().addUser({ name: draft.name.trim(), sam: draft.sam.trim(), given: draft.given.trim(), surname: draft.surname.trim(), path: c ? d().dn(c) : 'domain', password: draft.p1, enabled: !draft.disabled, mustChange: draft.mustChange, neverExpires: draft.neverExpires, cannotChange: draft.cannotChange });
      u.attrs.upn = `${draft.upn.trim()}@cafebrasil.local`;
      if (template) {
        for (const k of ['department', 'company', 'manager', 'office']) u.attrs[k] = template.attrs[k];
        for (const g of d().groupsOf(template)) if (g.name !== 'Domain Users') d().member(g, u, true);
      }
    }, `New-ADUser -Name ${q(draft.name.trim())} -GivenName ${q(draft.given)} -Surname ${q(draft.surname)} -SamAccountName ${draft.sam} -UserPrincipalName ${draft.upn}@cafebrasil.local -Path "${c ? d().dn(c) : d().domain.dn}" -AccountPassword (ConvertTo-SecureString "…" -AsPlainText -Force) -Enabled $${!draft.disabled}${draft.mustChange ? ' -ChangePasswordAtLogon $true' : ''}`);
    if (ok) closeModal(box);
  });
  draw(box);
}

function newGroup(containerGuid) {
  const c = containerGuid === 'domain' ? null : d().get(containerGuid);
  dialog({
    title: 'New Object - Group', icon: '👥',
    body: `<div style="margin-bottom:10px">👥 Create in: <b>${esc(c ? d().canonical(c) : d().domain.dns)}</b></div>
      <div class="wf" style="grid-template-columns:1fr"><label>Group name:</label><input class="win-in" id="gn" spellcheck="false" />
      <label>Group name (pre-Windows 2000):</label><input class="win-in" id="gs" spellcheck="false" /></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <fieldset class="wgroup"><legend>Group scope</legend>${[['DomainLocal', 'Domain local'], ['Global', 'Global'], ['Universal', 'Universal']].map(([v, l]) => `<div class="wck"><input type="radio" name="gscope" id="sc-${v}" value="${v}" ${v === 'Global' ? 'checked' : ''}/><label for="sc-${v}">${l}</label></div>`).join('')}</fieldset>
        <fieldset class="wgroup"><legend>Group type</legend>${['Security', 'Distribution'].map((v) => `<div class="wck"><input type="radio" name="gtype" id="ty-${v}" value="${v}" ${v === 'Security' ? 'checked' : ''}/><label for="ty-${v}">${v}</label></div>`).join('')}</fieldset></div>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => {
      const name = $('#gn', box).value.trim();
      const scope = $('[name=gscope]:checked', box).value, category = $('[name=gtype]:checked', box).value;
      return app.act(() => { if (!name) throw new AdError('The group name is required.', 'Digite o nome do grupo (ex.: GG_Financeiro).'); d().addGroup({ name, sam: $('#gs', box).value.trim() || name, scope, category, path: c ? d().dn(c) : 'domain' }); }, `New-ADGroup -Name ${q(name)} -GroupScope ${scope} -GroupCategory ${category} -Path "${path(containerGuid)}"`) !== false;
    } }, { label: 'Cancel' }],
    onMount: (box) => { $('#gn', box).addEventListener('input', (e) => { $('#gs', box).value = e.target.value.slice(0, 64); }); },
  });
}

function newOU(containerGuid) {
  const c = containerGuid === 'domain' ? null : d().get(containerGuid);
  if (c && c.type !== 'ou') { errorBox(new AdError('Organizational units can only be created in the domain or inside other organizational units.', `"${c.name}" é um container padrão: não aceita OU dentro. Crie no domínio (cafebrasil.local) ou dentro de outra OU.`)); return; }
  dialog({
    title: 'New Object - Organizational Unit', icon: '📂',
    body: `<div style="margin-bottom:10px">📂 Create in: <b>${esc(c ? d().canonical(c) : d().domain.dns)}</b></div><div class="wf" style="grid-template-columns:1fr"><label>Name:</label><input class="win-in" id="on" spellcheck="false" /><div class="wck"><input type="checkbox" id="op" checked /><label for="op">Protect container from accidental deletion</label></div></div>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => {
      const name = $('#on', box).value.trim();
      if (c) aducState.open.add(c.guid);
      const ok = app.act(() => { if (!name) throw new AdError('The name is required.', 'Digite o nome da OU.'); d().addOU(name, c ? d().dn(c) : null, { protect: $('#op', box).checked }); }, `New-ADOrganizationalUnit -Name ${q(name)} -Path "${path(containerGuid)}"${$('#op', box).checked ? '' : ' -ProtectedFromAccidentalDeletion $false'}`);
      return ok !== false;
    } }, { label: 'Cancel' }],
  });
}

function newComputer(containerGuid) {
  const c = containerGuid === 'domain' ? null : d().get(containerGuid);
  dialog({
    title: 'New Object - Computer', icon: '🖥️',
    body: `<div style="margin-bottom:10px">🖥️ Create in: <b>${esc(c ? d().canonical(c) : d().domain.dns)}</b></div><div class="wf" style="grid-template-columns:1fr"><label>Computer name:</label><input class="win-in" id="cn" spellcheck="false" /><label>Computer name (pre-Windows 2000):</label><input class="win-in" id="cs" readonly /></div><p class="small" style="color:#555">Pré-criar a conta (pre-staging) faz o PC já nascer nesta OU quando entrar no domínio com esse nome.</p>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => {
      const name = $('#cn', box).value.trim();
      return app.act(() => { if (!name) throw new AdError('The computer name is required.'); if (name.length > 15) throw new AdError('The computer name is too long.', 'Nomes de computador têm no máximo 15 caracteres.'); const pc = d().addComputer({ name, path: c ? d().dn(c) : 'domain' }); d().member('Domain Computers', pc, true); }, `New-ADComputer -Name ${name.toUpperCase()} -Path "${path(containerGuid)}"`) !== false;
    } }, { label: 'Cancel' }],
    onMount: (box) => { $('#cn', box).addEventListener('input', (e) => { $('#cs', box).value = e.target.value.toUpperCase().slice(0, 15); }); },
  });
}

function find() {
  dialog({
    title: 'Find Users, Contacts, and Groups', icon: '🔍', wide: true,
    body: `<div class="wf" style="grid-template-columns:80px 1fr auto"><label>Name:</label><input class="win-in" id="fq" spellcheck="false" placeholder="parte do nome ou do logon" /><button class="wbtn" id="fgo">Find Now</button></div><div class="wbox" style="margin-top:8px;height:220px"><table class="grid" id="fres"></table></div><p class="small" style="color:#555">Clique duplo num resultado para abrir as propriedades.</p>`,
    buttons: [{ label: 'Close' }],
    onMount: (box) => {
      const run = () => {
        const v = $('#fq', box).value.toLowerCase();
        const res = d().all().filter((o) => ['user', 'group', 'computer'].includes(o.type) && (!v || o.name.toLowerCase().includes(v) || (o.attrs.sam ?? '').toLowerCase().includes(v)));
        $('#fres', box).innerHTML = `<tr><th>Name</th><th>Type</th><th>In Folder</th></tr>${res.map((o) => `<tr class="row" data-o="${o.guid}"><td>${icon(o.type, o)} ${esc(o.name)}</td><td>${esc(typeLabel(o))}</td><td>${esc(d().canonical(o).split('/').slice(0, -1).join('/'))}</td></tr>`).join('')}`;
      };
      $('#fgo', box).addEventListener('click', run);
      $('#fq', box).dataset.noenter = '1';
      $('#fq', box).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
      $('#fres', box).addEventListener('dblclick', (e) => { const r = e.target.closest('[data-o]'); if (r) properties(d().get(r.dataset.o)); });
      run();
    },
  });
}

// ---------------------------------------------------------------- propriedades
export function properties(o) {
  if (o.type === 'user') return userProps(o);
  if (o.type === 'group') return groupProps(o);
  if (o.type === 'computer') return computerProps(o);
  if (o.type === 'ou') return ouProps(o);
}

const memberOfHtml = (o) => `<p>Member of:</p><div class="wbox"><table class="grid"><tr><th>Name</th><th>Active Directory Domain Services Folder</th></tr>${d().groupsOf(o).map((g) => `<tr class="row" data-g="${g.guid}"><td>👥 ${esc(g.name)}</td><td>${esc(d().canonical(g).split('/').slice(0, -1).join('/'))}</td></tr>`).join('')}</table></div>
  <div class="btnrow"><button class="wbtn" data-mo="add">Add...</button><button class="wbtn" data-mo="rm">Remove</button></div>
  ${o.type === 'user' ? '<p class="small" style="color:#555;margin-top:10px">Primary group: Domain Users (não pode ser removido).</p>' : ''}`;
function mountMemberOf(page, o, draft) {
  let sel = null;
  const redraw = () => { page.innerHTML = memberOfHtml({ ...o, guid: o.guid }); bind(); };
  const bind = () => {
    page.querySelector('.wbox').addEventListener('click', (e) => { const r = e.target.closest('[data-g]'); if (!r) return; sel = r.dataset.g; $$('[data-g]', page).forEach((x) => x.classList.toggle('on', x === r)); });
    page.querySelector('.btnrow').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mo]')?.dataset.mo;
      if (b === 'add') pickObjects({ title: 'Select Groups', types: ['group'], onPick: (gs) => { if (app.act(() => { for (const g of gs) d().member(d().get(g.guid), o, true); }, `Add-ADGroupMember -Identity ${q(gs[0].name)} -Members ${o.attrs.sam?.replace(/\$$/, '') ?? o.name}`)) redraw(); } });
      if (b === 'rm' && sel) {
        const g = d().get(sel);
        if (g.name === 'Domain Users' || g.name === 'Domain Computers') { errorBox(new AdError('The primary group cannot be removed. Set another group as primary if you want to remove this one.', 'O grupo primário (Domain Users) não sai.')); return; }
        confirmBox('Remove user from group', `Do you want to remove ${esc(o.name)} from the selected group(s)?`, () => { if (app.act(() => d().unmember(g, o), `Remove-ADGroupMember -Identity ${q(g.name)} -Members ${o.attrs.sam?.replace(/\$$/, '') ?? o.name}`)) redraw(); });
      }
    });
  };
  bind();
  draft._memberOf = true;
}

function userProps(u) {
  const a = u.attrs;
  const exp = a.accountExpires ? new Date(a.accountExpires).toISOString().slice(0, 10) : '';
  tabbed({
    title: `${u.name} Properties`, icon: '👤',
    tabs: [
      { id: 'gen', label: 'General', html: `<div style="display:flex;gap:10px;align-items:center;margin-bottom:10px"><span style="font-size:30px">👤</span><input class="win-in" value="${esc(u.name)}" readonly /></div>
        <div class="wf" style="grid-template-columns:120px 1fr"><label>First name:</label><input class="win-in" data-f="given" value="${esc(a.given)}" /><label>Last name:</label><input class="win-in" data-f="surname" value="${esc(a.surname)}" /><label>Display name:</label><input class="win-in" data-f="displayName" value="${esc(a.displayName)}" /><label>Description:</label><input class="win-in" data-f="description" value="${esc(a.description)}" /><label>Office:</label><input class="win-in" data-f="office" value="${esc(a.office)}" /><label>E-mail:</label><input class="win-in" data-f="mail" value="${esc(a.mail)}" /></div>` },
      { id: 'acc', label: 'Account', html: `<div class="wf" style="grid-template-columns:1fr"><label>User logon name:</label><div style="display:flex;gap:4px"><input class="win-in" data-f="upnp" value="${esc((a.upn ?? '').split('@')[0])}" /><select class="win-in" style="width:170px"><option>@cafebrasil.local</option></select></div>
        <label>User logon name (pre-Windows 2000):</label><div style="display:flex;gap:4px"><input class="win-in" value="CAFEBRASIL\\" readonly style="width:150px" /><input class="win-in" value="${esc(a.sam)}" readonly /></div></div>
        ${a.lockedOut ? '<div class="wck wnote" style="margin-top:8px"><input type="checkbox" data-f="unlock" id="ua" /><label for="ua">Unlock account. This account is currently locked out on this Active Directory Domain Controller.</label></div>' : '<div class="wck" style="margin-top:8px;color:#999"><input type="checkbox" disabled /><label>Unlock account</label></div>'}
        <fieldset class="wgroup"><legend>Account options:</legend>${[['mustChange', 'User must change password at next logon', a.mustChange || a.pwdLastSet === 0], ['cannotChange', 'User cannot change password', a.cannotChange], ['neverExpires', 'Password never expires', a.neverExpires], ['disabled', 'Account is disabled', !a.enabled]].map(([k, l, v]) => `<div class="wck"><input type="checkbox" data-f="${k}" id="ao-${k}" ${v ? 'checked' : ''} /><label for="ao-${k}">${l}</label></div>`).join('')}</fieldset>
        <fieldset class="wgroup"><legend>Account expires</legend><div class="wck"><input type="radio" name="ae" data-f="expMode" value="never" id="ae1" ${exp ? '' : 'checked'} /><label for="ae1">Never</label></div><div class="wck"><input type="radio" name="ae" data-f="expMode" value="end" id="ae2" ${exp ? 'checked' : ''} /><label for="ae2">End of:</label><input type="date" class="win-in" data-f="exp" value="${exp}" style="width:160px" /></div></fieldset>
        <div class="small" style="color:#555">Último logon: ${a.lastLogon ? fmtDate(new Date(a.lastLogon)) : 'nunca'} · senha definida em: ${a.pwdLastSet ? fmtDate(new Date(a.pwdLastSet)) : '(troca obrigatória)'} · senhas erradas seguidas: ${a.badPwd ?? 0}</div>` },
      { id: 'org', label: 'Organization', html: `<div class="wf" style="grid-template-columns:120px 1fr"><label>Job Title:</label><input class="win-in" data-f="title" value="${esc(a.title)}" /><label>Department:</label><input class="win-in" data-f="department" value="${esc(a.department)}" /><label>Company:</label><input class="win-in" data-f="company" value="${esc(a.company ?? '')}" /><label>Manager:</label><input class="win-in" data-f="manager" value="${esc(a.manager ? d().get(a.manager)?.attrs.sam ?? '' : '')}" placeholder="logon do gestor (ex.: roberto.alves)" /></div>` },
      { id: 'mof', label: 'Member Of', html: memberOfHtml(u), mount: (p) => mountMemberOf(p, u, {}) },
      { id: 'obj', label: 'Object', html: `<div class="wf" style="grid-template-columns:150px 1fr"><label>Canonical name:</label><input class="win-in" readonly value="${esc(d().canonical(u))}" /><label>Distinguished name:</label><input class="win-in" readonly value="${esc(d().dn(u))}" /><label>Object class:</label><input class="win-in" readonly value="User" /><label>Created:</label><input class="win-in" readonly value="${fmtDate(new Date(u.created))}" /></div>` },
    ],
    onOk: (box) => {
      const f = {};
      for (const p of $$('.tabpage', box)) Object.assign(f, readForm(p));
      const ps = [];
      const ok = app.act(() => {
        const at = u.attrs;
        for (const k of ['given', 'surname', 'displayName', 'description', 'office', 'mail', 'title', 'department', 'company']) if (f[k] !== undefined && f[k] !== (at[k] ?? '')) { at[k] = f[k]; ps.push(`-${{ given: 'GivenName', surname: 'Surname', displayName: 'DisplayName', description: 'Description', office: 'Office', mail: 'EmailAddress', title: 'Title', department: 'Department', company: 'Company' }[k]} ${q(f[k] || '$null')}`); }
        if (f.manager !== undefined) { const m = f.manager.trim(); const mg = m ? d().find(m, ['user']) : null; if (m && !mg) throw new AdError(`The manager "${m}" was not found.`, 'Use o logon do gestor (ex.: roberto.alves).'); at.manager = mg?.guid ?? null; }
        if (f.upnp && `${f.upnp}@cafebrasil.local` !== at.upn) at.upn = `${f.upnp}@cafebrasil.local`;
        if (f.mustChange && f.neverExpires) throw new AdError('You specified that the password should never expire. The user will not be required to change the password at next logon.', 'Escolha só uma: "must change" ou "never expires".');
        if (f.mustChange && f.cannotChange) throw new AdError('You cannot check both User must change password at next logon and User cannot change password for the same user.');
        if (f.neverExpires !== at.neverExpires) { at.neverExpires = f.neverExpires; ps.push(`-PasswordNeverExpires $${f.neverExpires}`); }
        at.cannotChange = f.cannotChange;
        const mc = !!(at.mustChange || at.pwdLastSet === 0);
        if (f.mustChange !== mc) { at.mustChange = f.mustChange; at.pwdLastSet = f.mustChange ? 0 : d().clock; ps.push(`-ChangePasswordAtLogon $${f.mustChange}`); }
        if (f.disabled === at.enabled) {
          if (!f.disabled && !at.password && at.sam !== 'Guest') throw new AdError('Unable to update the password. The value provided for the new password does not meet the length, complexity, or history requirements of the domain.', 'Sem senha a conta não pode ser habilitada: use Reset Password...');
          if (f.disabled && at.sam === 'Administrator') throw new AdError('Access is denied.', 'Não desabilite o Administrator no laboratório.');
          at.enabled = !f.disabled; ps.push(`-Enabled $${!f.disabled}`);
        }
        if (f.unlock) { d().unlock(u); ps.unshift('UNLOCK'); }
        at.accountExpires = f.expMode === 'end' && f.exp ? new Date(`${f.exp}T23:59:59Z`).getTime() : null;
      }, (() => '')());
      if (ok) {
        const set = ps.filter((x) => x !== 'UNLOCK');
        app.lastPs = [ps.includes('UNLOCK') ? `Unlock-ADAccount -Identity ${u.attrs.sam}` : '', set.length ? `Set-ADUser -Identity ${u.attrs.sam} ${set.join(' ')}` : ''].filter(Boolean).join('; ') || app.lastPs;
        app.changed();
      }
      return ok !== false;
    },
  });
}

function multiUserProps(us) {
  dialog({
    title: 'Properties for Multiple Items', icon: '👥',
    body: `<p>Altera o campo marcado em todos os ${us.length} usuários selecionados.</p><div class="wf" style="grid-template-columns:24px 120px 1fr">${[['description', 'Description'], ['title', 'Job Title'], ['department', 'Department'], ['company', 'Company'], ['office', 'Office']].map(([k, l]) => `<input type="checkbox" id="mu-${k}" /><label for="mu-${k}">${l}:</label><input class="win-in" data-f="${k}" />`).join('')}</div>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => app.act(() => { for (const k of ['description', 'title', 'department', 'company', 'office']) if ($(`#mu-${k}`, box).checked) for (const u of us) u.attrs[k] = $(`[data-f=${k}]`, box).value; }, 'Get-ADUser … | Set-ADUser -Department …') !== false }, { label: 'Cancel' }],
  });
}

function groupProps(g) {
  let selMember = null;
  const membersHtml = () => `<p>Members:</p><div class="wbox"><table class="grid"><tr><th>Name</th><th>Active Directory Domain Services Folder</th></tr>${g.attrs.members.map((m) => d().get(m)).filter(Boolean).map((m) => `<tr class="row" data-m="${m.guid}"><td>${icon(m.type, m)} ${esc(m.name)}</td><td>${esc(d().canonical(m).split('/').slice(0, -1).join('/'))}</td></tr>`).join('')}</table></div><div class="btnrow"><button class="wbtn" data-mm="add">Add...</button><button class="wbtn" data-mm="rm">Remove</button></div>`;
  tabbed({
    title: `${g.name} Properties`, icon: '👥',
    tabs: [
      { id: 'gen', label: 'General', html: `<div style="display:flex;gap:10px;align-items:center;margin-bottom:10px"><span style="font-size:30px">👥</span><input class="win-in" value="${esc(g.name)}" readonly /></div>
        <div class="wf" style="grid-template-columns:160px 1fr"><label>Group name (pre-Windows 2000):</label><input class="win-in" value="${esc(g.attrs.sam)}" readonly /><label>Description:</label><input class="win-in" data-f="description" value="${esc(g.attrs.description)}" /></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <fieldset class="wgroup"><legend>Group scope</legend>${[['DomainLocal', 'Domain local'], ['Global', 'Global'], ['Universal', 'Universal']].map(([v, l]) => `<div class="wck"><input type="radio" name="gp-sc" data-f="scope" value="${v}" id="gp-${v}" ${g.attrs.scope === v ? 'checked' : ''} ${g.builtin ? 'disabled' : ''}/><label for="gp-${v}">${l}</label></div>`).join('')}</fieldset>
        <fieldset class="wgroup"><legend>Group type</legend>${['Security', 'Distribution'].map((v) => `<div class="wck"><input type="radio" name="gp-ty" data-f="category" value="${v}" id="gt-${v}" ${g.attrs.category === v ? 'checked' : ''} ${g.builtin ? 'disabled' : ''}/><label for="gt-${v}">${v}</label></div>`).join('')}</fieldset></div>` },
      { id: 'mem', label: 'Members', html: membersHtml(), mount: (page) => {
        const redraw = () => { page.innerHTML = membersHtml(); };
        page.addEventListener('click', (e) => {
          const r = e.target.closest('[data-m]');
          if (r) { selMember = r.dataset.m; $$('[data-m]', page).forEach((x) => x.classList.toggle('on', x === r)); return; }
          const b = e.target.closest('[data-mm]')?.dataset.mm;
          if (b === 'add') pickObjects({ onPick: (list) => { if (app.act(() => { for (const m of list) d().member(g, d().get(m.guid), true); }, `Add-ADGroupMember -Identity ${q(g.name)} -Members ${list.map((m) => d().get(m.guid).attrs.sam?.replace(/\$$/, '') ?? m.name).join(',')}`)) redraw(); } });
          if (b === 'rm' && selMember) { const m = d().get(selMember); confirmBox('Active Directory Domain Services', `Do you want to remove the selected member(s) from the group?`, () => { if (app.act(() => d().unmember(g, m), `Remove-ADGroupMember -Identity ${q(g.name)} -Members ${m.attrs.sam?.replace(/\$$/, '') ?? m.name}`)) redraw(); }); }
        });
      } },
      { id: 'mof', label: 'Member Of', html: memberOfHtml(g), mount: (p) => mountMemberOf(p, g, {}) },
    ],
    onOk: (box) => {
      const f = readForm(box);
      return app.act(() => {
        if (f.description !== undefined) g.attrs.description = f.description;
        if (f.category && f.category !== g.attrs.category) g.attrs.category = f.category;
        if (f.scope && f.scope !== g.attrs.scope) {
          const from = g.attrs.scope, to = f.scope;
          if ((from === 'Global' && to === 'DomainLocal') || (from === 'DomainLocal' && to === 'Global')) throw new AdError(`The group scope cannot be changed directly from ${from} to ${to}.`, 'Converta para Universal primeiro, aplique, e depois converta para o escopo desejado.');
          const ms = g.attrs.members.map((m) => d().get(m)).filter(Boolean);
          if (to === 'Global' && ms.some((m) => m.type === 'group' && m.attrs.scope !== 'Global')) throw new AdError('A group with Universal members cannot be changed to Global.', 'Tire os grupos Universal de dentro dele antes.');
          if (to === 'Universal' && ms.some((m) => m.type === 'group' && m.attrs.scope === 'DomainLocal')) throw new AdError('A group with Domain Local members cannot be changed to Universal.');
          g.attrs.scope = to;
        }
      }, `Set-ADGroup -Identity ${q(g.name)} -GroupScope ${f.scope ?? g.attrs.scope}`) !== false;
    },
  });
}

function computerProps(c) {
  tabbed({
    title: `${c.name} Properties`, icon: '🖥️',
    tabs: [
      { id: 'gen', label: 'General', html: `<div style="display:flex;gap:10px;align-items:center;margin-bottom:10px"><span style="font-size:30px">🖥️</span><input class="win-in" value="${esc(c.name)}" readonly /></div><div class="wf" style="grid-template-columns:170px 1fr"><label>Computer name (pre-Windows 2000):</label><input class="win-in" value="${esc(c.attrs.sam.replace(/\$$/, ''))}" readonly /><label>DNS name:</label><input class="win-in" value="${esc(c.attrs.dnsHostName)}" readonly /><label>Description:</label><input class="win-in" data-f="description" value="${esc(c.attrs.description)}" /></div><p class="small" style="color:#555">Status: ${c.attrs.enabled ? 'habilitado' : '<b>desabilitado</b>'} · último contato com o domínio: ${c.attrs.lastLogon ? fmtDate(new Date(c.attrs.lastLogon)) : 'nunca'}</p>` },
      { id: 'os', label: 'Operating System', html: `<div class="wf" style="grid-template-columns:120px 1fr"><label>Name:</label><input class="win-in" value="${esc(c.attrs.os)}" readonly /></div>${/Windows 7/.test(c.attrs.os) ? '<div class="wnote bad">⚠️ Windows 7 não recebe atualizações de segurança desde 2020.</div>' : ''}` },
      { id: 'mof', label: 'Member Of', html: memberOfHtml(c), mount: (p) => mountMemberOf(p, c, {}) },
    ],
    onOk: (box) => app.act(() => { c.attrs.description = readForm(box).description ?? c.attrs.description; }, `Set-ADComputer -Identity ${c.name} -Description …`) !== false,
  });
}

function ouProps(o) {
  tabbed({
    title: `${o.name} Properties`, icon: '📂',
    tabs: [
      { id: 'gen', label: 'General', html: `<div style="display:flex;gap:10px;align-items:center;margin-bottom:10px"><span style="font-size:30px">📂</span><input class="win-in" value="${esc(o.name)}" readonly /></div><div class="wf" style="grid-template-columns:120px 1fr"><label>Description:</label><input class="win-in" data-f="description" value="${esc(o.attrs.description)}" /></div>` },
      { id: 'obj', label: 'Object', html: `<div class="wf" style="grid-template-columns:150px 1fr"><label>Canonical name:</label><input class="win-in" readonly value="${esc(d().canonical(o))}" /><label>Distinguished name:</label><input class="win-in" readonly value="${esc(d().dn(o))}" /><label>Object class:</label><input class="win-in" readonly value="Organizational Unit" /></div><div class="wck" style="margin-top:12px"><input type="checkbox" data-f="protected" id="opp" ${o.attrs.protected ? 'checked' : ''} ${o.builtin ? 'disabled' : ''}/><label for="opp">Protect object from accidental deletion</label></div><p class="small" style="color:#555">(No Windows real esta aba aparece com View › Advanced Features ligado.)</p>` },
      { id: 'gp', label: 'Group Policy', html: `<p>GPOs vinculadas a esta OU (gerencie no <b>Group Policy Management</b>):</p><ul>${d().links.filter((l) => l.target === o.guid).map((l) => `<li>${esc(d().gpos[l.gpo]?.name)}</li>`).join('') || '<li><i>nenhuma</i></li>'}</ul>` },
    ],
    onOk: (box) => { const f = readForm(box); return app.act(() => { o.attrs.description = f.description ?? o.attrs.description; if (!o.builtin && f.protected !== undefined) o.attrs.protected = f.protected; }, `Set-ADOrganizationalUnit -Identity "${d().dn(o)}" -ProtectedFromAccidentalDeletion $${f.protected}`) !== false; },
  });
}

function domainProps() {
  infoBox('cafebrasil.local Properties', `<div class="wf" style="grid-template-columns:200px 1fr"><label>Domain name (pre-Windows 2000):</label><b>CAFEBRASIL</b><label>DNS name:</label><b>cafebrasil.local</b><label>Distinguished name:</label><code>${esc(d().domain.dn)}</code><label>Domain functional level:</label><span>Windows Server 2016</span><label>Domain controllers:</label><span>DC01 (192.168.10.5)</span></div>`, '🌐');
}
