// Server Manager, DNS Manager, File and Storage Services, Event Viewer,
// Relatório de saúde e a Estação de trabalho (teste de logon).
import { app, esc, frame, toast, closeModal, $, $$ } from './main.js';
import { navButtons, contextMenu, dialog, tabbed, confirmBox, errorBox, infoBox, pickObjects, readForm } from './dialogs.js';
import { AdError, WELL_KNOWN } from '../core/directory.js';
import { analyze } from '../core/health.js';
import { fmtDate, gpresultText } from '../core/ps.js';
import { hooksFor } from '../lessons/runner.js';
import { LAB_PASSWORD } from '../core/lab.js';

const d = () => app.world;

// ================================================================= Server Manager
const TOOLS = [['aduc', 'Active Directory Users and Computers'], ['gpmc', 'Group Policy Management'], ['dns', 'DNS'], ['events', 'Event Viewer'], ['files', 'File and Storage Services (FS01)'], ['ps', 'Windows PowerShell'], '-', ['health', '🩺 Relatório de saúde do AD (laboratório)'], ['ws', '💻 Estação de trabalho (teste de logon)']];
export const smState = { nav: 'dash' };
export function renderSm(el) {
  const body = frame(el, { icon: '🧭', title: 'Server Manager', menu: ['Manage', 'Tools', 'View', 'Help'] });
  const dir = d();
  const h = analyze(dir);
  const users = dir.all('user').length, comps = dir.all('computer').length;
  body.innerHTML = `<div class="smgr"><nav class="sm-nav">${[['dash', '▦ Dashboard'], ['local', '▮ Local Server'], ['adds', '🗂️ AD DS'], ['dnsn', '📖 DNS'], ['filesn', '🗄️ File and Storage Services ▸']].map(([k, l]) => `<button data-nav="${k}" class="${smState.nav === k ? 'on' : ''}">${l}</button>`).join('')}</nav>
    <div class="sm-main">${smState.nav === 'local' ? `<h2>PROPERTIES <small style="font-size:12px;color:#777">For DC01</small></h2>
      <div class="wf" style="grid-template-columns:200px 1fr;max-width:640px"><label>Computer name</label><b>DC01</b><label>Domain</label><b>cafebrasil.local</b><label>Ethernet</label><span>192.168.10.5, IPv6 enabled</span><label>DNS servers</label><span>127.0.0.1 (ele mesmo)</span><label>Operating system</label><span>Microsoft Windows Server 2022 Standard</span><label>Roles</label><span>AD DS, DNS Server, File and Storage Services</span></div>`
    : smState.nav === 'adds' ? `<h2>AD DS</h2><p>Controlador de domínio <b>DC01</b> do domínio <b>cafebrasil.local</b>.</p><div class="tiles"><div class="tile" data-go="aduc"><h4>Usuários <b>${users}</b></h4><div><span>Habilitados</span><span>${dir.all('user').filter((u) => u.attrs.enabled).length}</span></div><div><span>Bloqueados</span><span class="${dir.all('user').some((u) => u.attrs.lockedOut) ? 'bad' : 'ok'}">${dir.all('user').filter((u) => u.attrs.lockedOut).length}</span></div></div><div class="tile" data-go="aduc"><h4>Computadores <b>${comps}</b></h4><div><span>Grupos</span><span>${dir.all('group').length}</span></div><div><span>OUs</span><span>${dir.all('ou').length}</span></div></div><div class="tile" data-go="gpmc"><h4>GPOs <b>${Object.keys(dir.gpos).length}</b></h4><div><span>Vínculos</span><span>${dir.links.length}</span></div></div></div>`
    : smState.nav === 'dnsn' ? '<h2>DNS</h2><p>Servidor DNS integrado ao AD (zona <b>cafebrasil.local</b>). Abra o <a data-go="dns" style="cursor:pointer;color:#0b5cad;text-decoration:underline">DNS Manager</a> para gerenciar os registros.</p>'
    : `<h2>WELCOME TO SERVER MANAGER</h2>
      <div class="sm-welcome"><b>QUICK START</b><ol><li><a data-go="aduc">Active Directory Users and Computers</a> — usuários, grupos, OUs e computadores</li><li><a data-go="gpmc">Group Policy Management</a> — GPOs</li><li><a data-go="files">File and Storage Services</a> — pastas compartilhadas do FS01</li><li><a data-go="ps">PowerShell</a> — tudo isso por comando</li><li><a data-go="health">Relatório de saúde do AD</a> — auditoria do laboratório</li></ol></div>
      <h2 style="margin-top:18px;font-size:16px">ROLES AND SERVER GROUPS <small style="font-size:12px;color:#777">Roles: 3 | Server groups: 1 | Servers total: 2</small></h2>
      <div class="tiles">
        <div class="tile" data-go="aduc"><h4>🗂️ AD DS <span>1</span></h4><div><span>Manageability</span><span class="ok">✔</span></div><div><span>Events</span><span>${dir.events.length}</span></div><div><span>Locked accounts</span><span class="${dir.all('user').some((u) => u.attrs.lockedOut) ? 'bad' : 'ok'}">${dir.all('user').filter((u) => u.attrs.lockedOut).length}</span></div></div>
        <div class="tile" data-go="dns"><h4>📖 DNS <span>1</span></h4><div><span>Manageability</span><span class="ok">✔</span></div><div><span>Records</span><span>${(dir.dns['cafebrasil.local'] ?? []).length}</span></div></div>
        <div class="tile" data-go="files"><h4>🗄️ File and Storage Services <span>1</span></h4><div><span>Manageability</span><span class="ok">✔</span></div><div><span>Shares (FS01)</span><span>${Object.keys(dir.shares).length}</span></div></div>
        <div class="tile" data-go="health"><h4>🩺 Saúde do AD <span>${h.score}/100</span></h4><div><span>Problemas graves</span><span class="${h.findings.some((f) => f.sev === 'erro') ? 'bad' : 'ok'}">${h.findings.filter((f) => f.sev === 'erro').length}</span></div><div><span>Avisos</span><span>${h.findings.filter((f) => f.sev === 'aviso').length}</span></div></div>
      </div>`}</div></div>`;
  body.addEventListener('click', (e) => {
    const n = e.target.closest('[data-nav]');
    if (n) { if (n.dataset.nav === 'filesn') { app.go('files'); return; } smState.nav = n.dataset.nav; app.changed(); return; }
    const g = e.target.closest('[data-go]');
    if (g) app.go(g.dataset.go);
  });
  el.querySelector('.wmenu').addEventListener('click', (e) => {
    const b = e.target.closest('[data-menu="Tools"]');
    if (!b) return;
    e.stopPropagation();
    const r = b.getBoundingClientRect();
    contextMenu(r.left, r.bottom, TOOLS.map((t) => (t === '-' ? '-' : { label: t[1], act: () => app.go(t[0]) })));
  }, true);
}

// ================================================================= DNS Manager
export const dnsState = { zone: 'cafebrasil.local', sel: null };
const RTYPE = { SOA: 'Start of Authority (SOA)', NS: 'Name Server (NS)', A: 'Host (A)', CNAME: 'Alias (CNAME)', SRV: 'Service Location (SRV)' };
export function renderDns(el) {
  const dir = d();
  const st = dnsState;
  const body = frame(el, { icon: '📖', title: 'DNS Manager', tool: '<button data-t="newa">➕ New Host (A)</button><button data-t="newc">➕ New Alias (CNAME)</button><button data-t="refresh">↻</button>' });
  const recs = st.zone === 'cafebrasil.local' ? dir.dns['cafebrasil.local'] : [{ name: '@', type: 'SOA', data: '[1], dc01.cafebrasil.local., hostmaster.cafebrasil.local.', sys: true }, { name: '@', type: 'NS', data: 'dc01.cafebrasil.local.', sys: true }, { name: '_ldap._tcp.dc', type: 'SRV', data: '[0][100][389] dc01.cafebrasil.local.', sys: true }];
  body.innerHTML = `<div class="mmc-tree" id="dtree"><div class="tn" style="--lv:0"><span class="tw">▼</span><span class="ic">📖</span>DNS</div><div class="tn" style="--lv:1"><span class="tw">▼</span><span class="ic">🖥️</span>DC01</div><div class="tn" style="--lv:2"><span class="tw">▼</span><span class="ic">📁</span>Forward Lookup Zones</div>
      ${['_msdcs.cafebrasil.local', 'cafebrasil.local'].map((z) => `<div class="tn ${st.zone === z ? 'on' : ''}" style="--lv:3" data-z="${z}"><span class="tw"></span><span class="ic">🗂️</span>${z}</div>`).join('')}
      <div class="tn off" style="--lv:2"><span class="tw">▶</span><span class="ic">📁</span>Reverse Lookup Zones</div><div class="tn off" style="--lv:2"><span class="tw">▶</span><span class="ic">📁</span>Conditional Forwarders</div></div>
    <div class="mmc-main"><div class="list-wrap" id="dlist"><table class="grid"><tr><th>Name</th><th>Type</th><th>Data</th><th>Timestamp</th></tr>
    ${recs.map((r, i) => `<tr class="row ${st.sel === i ? 'on' : ''}" data-r="${i}"><td>${r.name === '@' ? '(same as parent folder)' : esc(r.name)}</td><td>${RTYPE[r.type] ?? r.type}</td><td>${esc(r.data)}</td><td>${r.sys ? 'static' : '04/12/2026 12:00:00'}</td></tr>`).join('')}</table></div></div>`;
  $('#dtree', body).addEventListener('click', (e) => { const z = e.target.closest('[data-z]'); if (z) { st.zone = z.dataset.z; st.sel = null; app.changed(); } });
  const list = $('#dlist', body);
  list.addEventListener('click', (e) => { const r = e.target.closest('[data-r]'); st.sel = r ? Number(r.dataset.r) : null; $$('[data-r]', list).forEach((x) => x.classList.toggle('on', x === r)); });
  list.addEventListener('dblclick', (e) => { const r = e.target.closest('[data-r]'); if (r) recordProps(recs[Number(r.dataset.r)]); });
  list.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const r = e.target.closest('[data-r]');
    const rec = r ? recs[Number(r.dataset.r)] : null;
    if (st.zone !== 'cafebrasil.local') { toast('No laboratório, gerencie a zona cafebrasil.local.'); return; }
    contextMenu(e.clientX, e.clientY, rec ? [{ label: 'Delete', disabled: rec.sys, act: () => confirmBox('DNS', `Do you want to delete the ${RTYPE[rec.type]} record ${esc(rec.name)}.cafebrasil.local from the server?`, () => app.act(() => dir.dnsRemove('cafebrasil.local', rec.name, rec.type), `Remove-DnsServerResourceRecord -ZoneName cafebrasil.local -Name ${rec.name} -RRType ${rec.type} -Force`)) }, '-', { label: 'Properties', act: () => recordProps(rec) }]
      : [{ label: 'New Host (A or AAAA)...', act: newHost }, { label: 'New Alias (CNAME)...', act: newAlias }, { label: 'New Mail Exchanger (MX)...', disabled: true }, '-', { label: 'Refresh', act: () => app.changed() }]);
  });
  el.querySelector('.wtool').addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (st.zone !== 'cafebrasil.local' && t !== 'refresh') { toast('Selecione a zona cafebrasil.local.'); return; }
    if (t === 'newa') newHost();
    if (t === 'newc') newAlias();
    if (t === 'refresh') app.changed();
  });
}
function newHost() {
  dialog({
    title: 'New Host', icon: '📖',
    body: `<div class="wf" style="grid-template-columns:1fr"><label>Name (uses parent domain name if blank):</label><input class="win-in" id="hn" spellcheck="false" /><label>Fully qualified domain name (FQDN):</label><input class="win-in" id="hf" readonly value="cafebrasil.local." /><label>IP address:</label><input class="win-in" id="hi" spellcheck="false" placeholder="192.168.20.10" /><div class="wck"><input type="checkbox" disabled /><label style="color:#999">Create associated pointer (PTR) record (sem zona reversa no laboratório)</label></div></div>`,
    buttons: [{ label: 'Add Host', primary: true, act: (box) => {
      const n = $('#hn', box).value.trim().toLowerCase(), ip = $('#hi', box).value.trim();
      const ok = app.act(() => {
        if (!n) throw new AdError('Digite o nome do host.');
        if (!/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(ip) || ip.split('.').some((x) => +x > 255)) throw new AdError('The IP address is invalid.', 'Quatro números de 0 a 255 separados por ponto.');
        d().dnsAdd('cafebrasil.local', n, 'A', ip);
      }, `Add-DnsServerResourceRecordA -ZoneName cafebrasil.local -Name ${n} -IPv4Address ${ip}`);
      if (ok) infoBox('DNS', `The host record ${esc(n)}.cafebrasil.local was successfully created.`);
      return ok !== false;
    } }, { label: 'Cancel' }],
    onMount: (box) => { $('#hn', box).addEventListener('input', (e) => { $('#hf', box).value = `${e.target.value ? `${e.target.value}.` : ''}cafebrasil.local.`; }); },
  });
}
function newAlias() {
  dialog({
    title: 'New Resource Record', icon: '📖',
    body: `<div class="wtabs"><button class="on">Alias (CNAME)</button></div><div class="tabpage" style="min-height:0"><div class="wf" style="grid-template-columns:1fr"><label>Alias name (uses parent domain if left blank):</label><input class="win-in" id="an" spellcheck="false" /><label>Fully qualified domain name (FQDN):</label><input class="win-in" id="af" readonly value="cafebrasil.local." /><label>Fully qualified domain name (FQDN) for target host:</label><input class="win-in" id="at" spellcheck="false" placeholder="erp.cafebrasil.local" /></div></div>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => {
      const n = $('#an', box).value.trim().toLowerCase(), t = $('#at', box).value.trim().replace(/\.$/, '').toLowerCase();
      return app.act(() => {
        if (!n || !t) throw new AdError('Preencha o apelido e o nome de destino.');
        if (/^\d+\.\d+\.\d+\.\d+$/.test(t)) throw new AdError('The target host must be a name, not an IP address.', 'CNAME aponta para um NOME (ex.: erp.cafebrasil.local). Para nome → IP, crie um registro A.');
        d().dnsAdd('cafebrasil.local', n, 'CNAME', t.includes('.') ? t : `${t}.cafebrasil.local`);
      }, `Add-DnsServerResourceRecordCName -ZoneName cafebrasil.local -Name ${n} -HostNameAlias ${t}`) !== false;
    } }, { label: 'Cancel' }],
    onMount: (box) => { $('#an', box).addEventListener('input', (e) => { $('#af', box).value = `${e.target.value ? `${e.target.value}.` : ''}cafebrasil.local.`; }); },
  });
}
function recordProps(rec) {
  if (rec.sys || !['A', 'CNAME'].includes(rec.type)) { infoBox(`${rec.name} Properties`, `<p>${RTYPE[rec.type]}</p><code>${esc(rec.data)}</code><p class="small">Registro criado pelo próprio AD (não edite).</p>`); return; }
  dialog({
    title: `${rec.name} Properties`, icon: '📖',
    body: `<div class="wtabs"><button class="on">${rec.type === 'A' ? 'Host (A)' : 'Alias (CNAME)'}</button></div><div class="tabpage" style="min-height:0"><div class="wf" style="grid-template-columns:1fr"><label>Host (uses parent domain if left blank):</label><input class="win-in" readonly value="${esc(rec.name)}" /><label>${rec.type === 'A' ? 'IP address:' : 'Fully qualified domain name (FQDN) for target host:'}</label><input class="win-in" id="rv" value="${esc(rec.data)}" spellcheck="false" /></div></div>`,
    buttons: [{ label: 'OK', primary: true, act: (box) => {
      const v = $('#rv', box).value.trim();
      return app.act(() => {
        if (rec.type === 'A' && (!/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(v) || v.split('.').some((x) => +x > 255))) throw new AdError('The IP address is invalid.');
        const r = d().dns['cafebrasil.local'].find((x) => x.name === rec.name && x.type === rec.type && x.data === rec.data);
        r.data = rec.type === 'CNAME' ? v.replace(/\.$/, '').toLowerCase() : v;
      }, rec.type === 'A' ? `Remove-DnsServerResourceRecord -ZoneName cafebrasil.local -Name ${rec.name} -RRType A -Force; Add-DnsServerResourceRecordA -ZoneName cafebrasil.local -Name ${rec.name} -IPv4Address ${v}` : `(CNAME ${rec.name} → ${v})`) !== false;
    } }, { label: 'Cancel' }],
  });
}

// ================================================================= File and Storage Services
export const filesState = { sel: null };
export function renderFiles(el) {
  const dir = d();
  const body = frame(el, { icon: '🗄️', title: 'Server Manager • File and Storage Services › Shares (FS01)', menu: ['Manage', 'Tools', 'View', 'Help'], tool: '<button data-t="new">TASKS ▾ New Share...</button><button data-t="refresh">↻ Refresh</button>' });
  const shares = Object.values(dir.shares);
  body.innerHTML = `<nav class="sm-nav">${['Servers', 'Volumes', 'Disks', 'Storage Pools', 'Shares', 'iSCSI', 'Work Folders'].map((n) => `<button class="${n === 'Shares' ? 'on' : ''}" ${n === 'Shares' ? '' : 'data-off="1"'}>${n === 'Shares' ? '📁 ' : ''}${n}</button>`).join('')}</nav>
    <div class="mmc-main"><div class="pane-title">SHARES <small>All shares | ${shares.length} total · servidor FS01 (192.168.10.6)</small></div><div class="list-wrap" id="slist"><table class="grid"><tr><th>Share</th><th>Local Path</th><th>Protocol</th><th>Availability Type</th></tr>
    ${shares.map((s) => `<tr class="row ${filesState.sel === s.name ? 'on' : ''}" data-s="${esc(s.name)}"><td>📁 ${esc(s.name)}</td><td>${esc(s.path)}</td><td>SMB</td><td>Not Clustered</td></tr>`).join('')}</table>
    <p class="small" style="color:#666;padding:8px 12px">Clique duplo num compartilhamento para ver as permissões (Share, NTFS) e o <b>Effective Access</b>. Novo: TASKS › New Share...</p></div></div>`;
  body.querySelector('.sm-nav').addEventListener('click', (e) => { if (e.target.closest('[data-off]')) toast('Só a parte de Shares é simulada no laboratório.'); });
  const list = $('#slist', body);
  list.addEventListener('click', (e) => { const r = e.target.closest('[data-s]'); filesState.sel = r?.dataset.s ?? null; $$('[data-s]', list).forEach((x) => x.classList.toggle('on', x === r)); });
  list.addEventListener('dblclick', (e) => { const r = e.target.closest('[data-s]'); if (r) shareProps(dir.share(r.dataset.s)); });
  list.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const r = e.target.closest('[data-s]');
    contextMenu(e.clientX, e.clientY, r ? [{ label: 'Stop Sharing', act: () => confirmBox('Stop Sharing', `Are you sure you want to stop sharing ${esc(r.dataset.s)}? (A pasta e os arquivos continuam no disco.)`, () => app.act(() => { delete dir.shares[r.dataset.s.toLowerCase()]; }, `Remove-SmbShare -Name ${r.dataset.s} -Force`)) }, '-', { label: 'Properties', act: () => shareProps(dir.share(r.dataset.s)) }] : [{ label: 'New Share...', act: newShare }]);
  });
  el.querySelector('.wtool').addEventListener('click', (e) => { const t = e.target.closest('[data-t]')?.dataset.t; if (t === 'new') newShare(); if (t === 'refresh') app.changed(); });
}

const SH_LV = ['Read', 'Change', 'Full'];
const NT_LV = [['R', 'Read & execute'], ['M', 'Modify'], ['F', 'Full control']];
function aclEditor(entries, kind) {
  const lv = kind === 'share' ? SH_LV.map((x) => [x, x === 'Full' ? 'Full Control' : x]) : NT_LV;
  return `<div class="wbox" style="height:150px"><table class="grid"><tr><th>Group or user name</th><th>Type</th><th>Access</th><th></th></tr>${entries.map((e, i) => `<tr class="row"><td>👥 ${esc(d().principalName(e.principal))}</td><td><select class="win-in" data-acl="${i}" data-k="type" style="width:80px">${['Allow', 'Deny'].map((t) => `<option ${e.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></td><td><select class="win-in" data-acl="${i}" data-k="lvl" style="width:140px">${lv.map(([v, l]) => `<option value="${v}" ${(e.access ?? e.rights) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td><td><button class="wbtn sm" data-rm="${i}" title="Remove">✕</button></td></tr>`).join('') || '<tr><td colspan="4"><i>(vazio: ninguém tem acesso)</i></td></tr>'}</table></div><div class="btnrow"><button class="wbtn" data-addacl="1">Add...</button></div>`;
}
function mountAcl(page, entries, kind, redraw) {
  page.addEventListener('change', (e) => {
    const s = e.target.closest('[data-acl]');
    if (!s) return;
    const en = entries[Number(s.dataset.acl)];
    if (s.dataset.k === 'type') en.type = s.value; else if (kind === 'share') en.access = s.value; else en.rights = s.value;
  });
  page.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-rm]');
    if (rm) { entries.splice(Number(rm.dataset.rm), 1); redraw(); return; }
    if (e.target.closest('[data-addacl]')) pickObjects({ wellKnown: true, onPick: (list) => { for (const o of list) if (!entries.some((x) => x.principal === o.guid && x.type === 'Allow')) entries.push(kind === 'share' ? { principal: o.guid, access: 'Read', type: 'Allow' } : { principal: o.guid, rights: 'R', type: 'Allow' }); redraw(); } });
  });
}
const aclPs = (s, share, ntfs) => {
  const parts = [];
  for (const e of share) parts.push(e.type === 'Deny' ? `Block-SmbShareAccess -Name ${s} -AccountName "${d().principalName(e.principal)}" -Force` : `Grant-SmbShareAccess -Name ${s} -AccountName "${d().principalName(e.principal)}" -AccessRight ${e.access} -Force`);
  for (const e of ntfs) parts.push(`icacls <pasta> /${e.type === 'Deny' ? 'deny' : 'grant'} "${d().principalName(e.principal)}:(OI)(CI)${e.rights === 'R' ? 'RX' : e.rights}"`);
  return parts.slice(0, 3).join('; ') + (parts.length > 3 ? '; …' : '');
};

function newShare() {
  const draft = { name: '', path: '', share: [{ principal: WELL_KNOWN.EVERYONE.guid, access: 'Read', type: 'Allow' }], ntfs: [] };
  let step = 1;
  const box = dialog({ title: 'New Share Wizard', icon: '📁', wide: true, body: '', buttons: [] });
  const draw = () => {
    const b = box.querySelector('.dbody');
    b.innerHTML = `<div class="wizard-side"><div class="wsteps">${['Share Name', 'Permissions', 'Confirmation'].map((s, i) => `<div class="${step === i + 1 ? 'on' : ''}">${s}</div>`).join('')}</div><div class="content">
      ${step === 1 ? `<div class="wf" style="grid-template-columns:1fr"><label>Server: <b>FS01</b> · perfil: <b>SMB Share - Quick</b></label><label>Share name:</label><input class="win-in" data-f="name" value="${esc(draft.name)}" spellcheck="false" /><label>Local path to share:</label><input class="win-in" data-f="path" value="${esc(draft.path)}" placeholder="D:\\Dados\\Nome" spellcheck="false" /><label>Remote path to share:</label><input class="win-in" readonly id="rp" value="\\\\FS01\\${esc(draft.name)}" /></div>`
      : step === 2 ? `<p><b>Share permissions</b> (valem só pela rede):</p><div id="acl-s">${aclEditor(draft.share, 'share')}</div><p style="margin-top:12px"><b>NTFS permissions</b> (aba Security da pasta; valem sempre). Administrators já tem Full control.</p><div id="acl-n">${aclEditor(draft.ntfs, 'ntfs')}</div><div class="wnote info small">Boa prática: Share aberto (Authenticated Users = Full Control) e o controle real no NTFS, com grupos DL_.</div>`
      : `<p>Confirme:</p><div class="wbox" style="height:auto;padding:8px">Share: <b>${esc(draft.name)}</b> (\\\\FS01\\${esc(draft.name)})<br>Path: ${esc(draft.path)}<br><br>Share: ${draft.share.map((e) => `${esc(d().principalName(e.principal))} = ${e.type} ${e.access}`).join(' · ') || '(ninguém)'}<br>NTFS: ${draft.ntfs.map((e) => `${esc(d().principalName(e.principal))} = ${e.type} ${{ R: 'Read & execute', M: 'Modify', F: 'Full control' }[e.rights]}`).join(' · ') || '(só Administrators)'}</div>`}</div></div>`;
    navButtons(box, step, 3, 'Create', '&lt; Previous');
    if (step === 1) {
      $('[data-f=path]', b).addEventListener('input', () => { draft.pathTouched = true; });
      $('[data-f=name]', b).addEventListener('input', (e) => {
        draft.name = e.target.value;
        $('#rp', b).value = `\\\\FS01\\${draft.name}`;
        if (!draft.pathTouched) { draft.path = draft.name ? `D:\\Dados\\${draft.name}` : ''; $('[data-f=path]', b).value = draft.path; }
      });
    }
    if (step === 2) { mountAcl($('#acl-s', b), draft.share, 'share', draw); mountAcl($('#acl-n', b), draft.ntfs, 'ntfs', draw); }
  };
  box.addEventListener('click', (e) => {
    const n = e.target.closest('[data-nav]')?.dataset.nav;
    if (!n) return;
    if (step === 1) Object.assign(draft, readForm(box.querySelector('.dbody')));
    if (n === 'cancel') { closeModal(box); return; }
    if (n === 'back') { step--; draw(); return; }
    if (step === 1) {
      if (!draft.name.trim() || /[\\/:*?"<>|]/.test(draft.name)) return errorBox(new AdError('The share name is not valid.', 'Use um nome simples, sem barras (ex.: Financeiro).'));
      if (!/^[a-z]:\\/i.test(draft.path)) return errorBox(new AdError('The local path is not valid.', 'Ex.: D:\\Dados\\Financeiro'));
      if (d().shares[draft.name.trim().toLowerCase()]) return errorBox(new AdError('The name has already been shared.', 'Já existe um compartilhamento com esse nome.'));
      step = 2; draw(); return;
    }
    if (step === 2) { step = 3; draw(); return; }
    const ok = app.act(() => {
      const s = d().addShare(draft.name.trim(), draft.path.trim(), draft.share);
      s.ntfs.push(...draft.ntfs);
    }, `New-SmbShare -Name ${draft.name.trim()} -Path ${draft.path.trim()}${draft.share.filter((x) => x.type === 'Allow').map((x) => ` -${x.access === 'Full' ? 'Full' : x.access}Access "${d().principalName(x.principal)}"`).join('')}`);
    if (ok) closeModal(box);
  });
  draw();
}

function shareProps(s) {
  const share = structuredClone(s.share);
  const ntfs = structuredClone(s.ntfs);
  let effUser = '';
  tabbed({
    title: `${s.name} Properties`, icon: '📁', wide: true,
    tabs: [
      { id: 'gen', label: 'General', html: `<div class="wf" style="grid-template-columns:150px 1fr"><label>Share name:</label><input class="win-in" readonly value="${esc(s.name)}" /><label>Network path:</label><input class="win-in" readonly value="\\\\FS01\\${esc(s.name)}" /><label>Local path:</label><input class="win-in" readonly value="${esc(s.path)}" /><label>Protocol:</label><input class="win-in" readonly value="SMB" /></div>` },
      { id: 'shp', label: 'Share Permissions', html: `<div id="acl-s">${aclEditor(share, 'share')}</div><p class="small" style="color:#555">Valem quando alguém acessa \\\\FS01\\${esc(s.name)} pela rede.</p>`, mount: (p) => { const redraw = () => { $('#acl-s', p).innerHTML = aclEditor(share, 'share'); }; mountAcl(p, share, 'share', redraw); } },
      { id: 'sec', label: 'Security', html: `<p>Object name: ${esc(s.path)}</p><div id="acl-n">${aclEditor(ntfs, 'ntfs')}</div><p class="small" style="color:#555">Permissões NTFS (com herança <code>(OI)(CI)</code> para arquivos e subpastas). Deny vence Allow.</p>`, mount: (p) => { const redraw = () => { $('#acl-n', p).innerHTML = aclEditor(ntfs, 'ntfs'); }; mountAcl(p, ntfs, 'ntfs', redraw); } },
      { id: 'eff', label: 'Effective Access', html: `<p>Veja o que um usuário consegue fazer nesta pasta pela rede (considera os grupos aninhados, o Share e o NTFS). <b>Clique em OK/Apply antes</b> se você mudou permissões nas outras abas.</p><div style="display:flex;gap:6px"><input class="win-in" id="eu" placeholder="logon do usuário (ex.: ana.souza)" spellcheck="false" /><button class="wbtn" id="eup">Select a user</button><button class="wbtn pri" id="eugo">View effective access</button></div><div id="eres" style="margin-top:10px"></div>`, mount: (p) => {
        $('#eup', p).addEventListener('click', () => pickObjects({ title: 'Select User', types: ['user'], multi: false, onPick: ([u]) => { $('#eu', p).value = u.sam; } }));
        $('#eu', p).dataset.noenter = '1';
        const run = () => {
          effUser = $('#eu', p).value.trim();
          try {
            const rr = d().access(effUser, s.name, 'read'), rw = d().access(effUser, s.name, 'write');
            const hk = hooksFor(app.ctx);
            hk.onAccess(effUser, s.name, 'read', rr); hk.onAccess(effUser, s.name, 'write', rw);
            app.changed({ screen: false });
            const u = d().find(effUser, ['user']);
            $('#eres', p).innerHTML = `<table class="grid"><tr><th>Effective access</th><th>Permission</th><th>Limited by</th></tr><tr class="row"><td>${rr.ok ? '✅' : '❌'}</td><td>Ler (abrir, copiar)</td><td>${esc(rr.reason)}</td></tr><tr class="row"><td>${rw.ok ? '✅' : '❌'}</td><td>Gravar (criar, alterar, apagar)</td><td>${esc(rw.reason)}</td></tr></table><p class="small" style="color:#555">Grupos de ${esc(u.name)}: ${d().groupsOf(u, true).map((g) => esc(g.name)).join(', ')}, Authenticated Users, Everyone</p>`;
          } catch (er) { $('#eres', p).innerHTML = `<div class="wnote bad">${esc(er.hint ?? er.message)}</div>`; }
        };
        $('#eugo', p).addEventListener('click', run);
        $('#eu', p).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
      } },
    ],
    onOk: () => app.act(() => { s.share = structuredClone(share); s.ntfs = structuredClone(ntfs); }, aclPs(s.name, share, ntfs)) !== false,
  });
}

// ================================================================= Event Viewer
export const evState = { filter: '', sel: null };
export function eventText(e) {
  const t = fmtDate(new Date(e.t));
  if (e.id === 4624) return `An account was successfully logged on.\n\nNew Logon:\n\tAccount Name:\t\t${e.user}\n\tAccount Domain:\t\tCAFEBRASIL\n\tLogon Type:\t\t2 (Interactive)\n\nNetwork Information:\n\tWorkstation Name:\t${e.pc}\n\nLogged: ${t}`;
  if (e.id === 4625) return `An account failed to log on.\n\nAccount For Which Logon Failed:\n\tAccount Name:\t\t${e.user}\n\tAccount Domain:\t\tCAFEBRASIL\n\nFailure Information:\n\tFailure Reason:\t\t${/desabilitada/.test(e.msg) ? 'Account currently disabled.' : /bloqueada/.test(e.msg) ? 'Account locked out.' : /inexistente/.test(e.msg) ? 'Unknown user name or bad password.' : 'Unknown user name or bad password.'}\n\nNetwork Information:\n\tWorkstation Name:\t${e.pc}\n\nLogged: ${t}`;
  if (e.id === 4740) return `A user account was locked out.\n\nSubject:\n\tSecurity ID:\t\tSYSTEM\n\tAccount Name:\t\tDC01$\n\tAccount Domain:\t\tCAFEBRASIL\n\nAccount That Was Locked Out:\n\tSecurity ID:\t\tCAFEBRASIL\\${e.user}\n\tAccount Name:\t\t${e.user}\n\nAdditional Information:\n\tCaller Computer Name:\t${e.pc}\n\nLogged: ${t}`;
  return e.msg;
}
const CAT = { 4624: 'Logon', 4625: 'Logon', 4740: 'User Account Management' };
export function renderEvents(el) {
  const dir = d();
  const st = evState;
  const ids = st.filter.split(',').map((x) => Number(x.trim())).filter(Boolean);
  const evs = [...dir.events].map((e, i) => ({ ...e, i })).reverse().filter((e) => !ids.length || ids.includes(e.id));
  const body = frame(el, { icon: '📋', title: 'Event Viewer', tool: `<span>Filter Current Log › Event IDs:</span> <input class="win-in" id="evf" style="width:160px" value="${esc(st.filter)}" placeholder="ex.: 4740 ou 4624,4625" /><button data-t="apply">Apply</button><button data-t="clear">Clear Filter</button><span class="sep"></span><button data-t="refresh">↻</button>` });
  const sel = evs.find((e) => e.i === st.sel) ?? null;
  body.innerHTML = `<div class="mmc-tree" style="width:220px"><div class="tn" style="--lv:0"><span class="tw">▼</span><span class="ic">📋</span>Event Viewer (Local)</div><div class="tn off" style="--lv:1"><span class="tw">▶</span><span class="ic">📁</span>Custom Views</div><div class="tn" style="--lv:1"><span class="tw">▼</span><span class="ic">📁</span>Windows Logs</div><div class="tn off" style="--lv:2"><span class="tw"></span><span class="ic">📄</span>Application</div><div class="tn on" style="--lv:2"><span class="tw"></span><span class="ic">🔐</span>Security</div><div class="tn off" style="--lv:2"><span class="tw"></span><span class="ic">📄</span>System</div></div>
    <div class="mmc-main"><div class="pane-title">🔐 Security <small>Number of events: ${evs.length}${ids.length ? ` (filtered: ${ids.join(', ')})` : ''}</small></div>
    <div class="list-wrap" id="evl"><table class="grid"><tr><th>Keywords</th><th>Date and Time</th><th>Source</th><th>Event ID</th><th>Task Category</th></tr>
    ${evs.map((e) => `<tr class="row ${st.sel === e.i ? 'on' : ''}" data-e="${e.i}"><td>${e.id === 4625 ? '🔒 Audit Failure' : '🔑 Audit Success'}</td><td>${fmtDate(new Date(e.t))}</td><td>Microsoft Windows security auditing.</td><td>${e.id}</td><td>${CAT[e.id] ?? ''}</td></tr>`).join('')}</table>${evs.length ? '' : '<div class="empty-pane">Nenhum evento. (Os eventos aparecem quando alguém faz logon, erra a senha ou é bloqueado. Teste na Estação de trabalho.)</div>'}</div>
    <div class="ev-detail">${sel ? `<b>Event ${sel.id}, Microsoft Windows security auditing.</b><pre>${esc(eventText(sel))}</pre>` : '<span style="color:#777">Clique num evento para ver os detalhes.</span>'}</div></div>`;
  $('#evl', body).addEventListener('click', (e) => { const r = e.target.closest('[data-e]'); if (r) { st.sel = Number(r.dataset.e); app.changed(); } });
  const apply = () => { st.filter = $('#evf', el).value; st.sel = null; app.record(`gui:events-filter:${st.filter}`); app.changed(); };
  el.querySelector('.wtool').addEventListener('click', (e) => { const t = e.target.closest('[data-t]')?.dataset.t; if (t === 'apply') apply(); if (t === 'clear') { st.filter = ''; app.changed(); } if (t === 'refresh') app.changed(); });
  $('#evf', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
}

// ================================================================= Relatório de saúde
export function renderHealth(el) {
  const h = analyze(d());
  const color = h.score >= 90 ? '#107c10' : h.score >= 60 ? '#d08a00' : '#c42b1c';
  const body = frame(el, { icon: '🩺', title: 'Relatório de saúde do AD (laboratório)', menu: [], tool: '<button data-t="refresh">↻ Analisar de novo</button><button data-t="back">← Server Manager</button>' });
  body.innerHTML = `<div class="health"><div class="hscore"><div class="ring" style="background:${color}">${h.score}</div><div><b style="font-size:16px">Nota de segurança do domínio cafebrasil.local</b><br><span style="color:#555">${h.findings.length ? `${h.findings.length} item(ns) para corrigir. Erros tiram 20 pontos, avisos 8, dicas 3.` : '🎉 Nenhum problema encontrado. Domínio arrumado!'}</span><br><span class="small" style="color:#777">Inspirado em ferramentas reais de auditoria de AD (ex.: PingCastle, Purple Knight).</span></div></div>
    ${h.findings.map((f) => `<div class="hf ${f.sev}"><b><span class="sevtag ${f.sev}">${f.sev.toUpperCase()}</span>${esc(f.title)}</b><p>${esc(f.detail)}</p><p class="fix">🔧 ${esc(f.fix)}</p></div>`).join('')}</div>`;
  el.querySelector('.wtool').addEventListener('click', (e) => { const t = e.target.closest('[data-t]')?.dataset.t; if (t === 'refresh') { app.record('gui:health'); app.changed(); } if (t === 'back') app.go('sm'); });
}

// ================================================================= Estação de trabalho
export const wsState = { pc: 'PC-ANA', user: '', stage: 'login', steps: [], msg: '', ok: null, session: null, out: null, path: '', ping: '' };
const hk = () => hooksFor(app.ctx);
function stations() { return d().all('computer').filter((c) => !/Server/.test(c.attrs.os)).map((c) => c.name).sort(); }

export function renderWs(el) {
  const st = wsState;
  const dir = d();
  const body = frame(el, { icon: '💻', title: `Estação de trabalho — ${st.session ? dir.get(st.session.c)?.name ?? st.pc : st.pc}`, menu: [], status: 'Simula alguém sentando num computador da empresa: o logon passa pelo DC01 e as GPOs são aplicadas.' });
  if (st.session && (!dir.get(st.session.u) || !dir.get(st.session.c))) { st.session = null; st.stage = 'login'; }
  if (st.stage === 'desktop' && st.session) return desktop(body);
  const list = stations();
  if (!list.includes(st.pc)) st.pc = list[0];
  body.innerHTML = `<div class="wsx"><div class="lock">
    <div class="avatar">👤</div>
    ${st.stage === 'change' ? `<h2>Alterar a senha</h2><p style="opacity:.85">${esc(st.user)}<br>A senha do usuário deve ser alterada antes de entrar.</p>
      <input type="password" id="np1" placeholder="Nova senha" autocomplete="new-password" /><input type="password" id="np2" placeholder="Confirmar senha" autocomplete="new-password" /><button class="go" id="chg">Alterar e entrar →</button><button class="go" id="cancel" style="background:#ffffff33;color:#fff">Cancelar</button>
      <div class="tiny">Política atual: mínimo de ${dir.pwPolicy().minLength} caracteres${dir.pwPolicy().complexity ? ', 3 tipos (minúscula, MAIÚSCULA, número, símbolo) e sem o nome do usuário' : ''}.</div>`
    : `<h2>Outro usuário</h2>
      <select id="pc" title="Computador">${list.map((n) => `<option ${n === st.pc ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <input id="un" placeholder="Nome de usuário (ex.: ana.souza)" value="${esc(st.user)}" spellcheck="false" autocomplete="off" />
      <input id="pw" type="password" placeholder="Senha" autocomplete="off" />
      <button class="go" id="signin">Entrar →</button>
      <div class="tiny">Entrar em: CAFEBRASIL · Senha padrão do laboratório: <code>${LAB_PASSWORD}</code> (se você resetou, use a nova)</div>`}
    ${st.msg ? `<div class="msg ${st.ok === false ? 'bad' : ''}">${esc(st.msg)}</div>` : ''}
    ${st.steps.length ? `<ul class="dcsteps">${st.steps.map((s) => `<li class="${s.ok === false ? 'bad' : s.ok === null ? 'warn' : ''}"><b>${s.ok === false ? '✖' : s.ok === null ? '!' : '✔'} ${esc(s.title)}</b>${s.detail ? `<span>${esc(s.detail)}</span>` : ''}</li>`).join('')}</ul>` : ''}
  </div></div>`;
  const doLogon = (newPassword) => {
    const user = st.user.trim().replace(/^CAFEBRASIL\\/i, '').replace(/@cafebrasil\.local$/i, '');
    let r;
    app.act(() => { r = dir.logon(user, st.pc, st.pw ?? '', { newPassword }); });
    hk().onLogon(user, st.pc, r);
    st.steps = r.steps; st.msg = r.message; st.ok = r.ok;
    if (r.ok) { st.session = { u: r.user.guid, c: r.computer.guid }; st.stage = 'desktop'; st.out = null; st.pw = ''; } else if (r.needChange) st.stage = 'change'; else st.stage = 'login';
    app.changed();
  };
  if (st.stage === 'change') {
    $('#chg', body).addEventListener('click', () => {
      const a = $('#np1', body).value, b = $('#np2', body).value;
      if (a !== b) { st.msg = 'As senhas não coincidem.'; st.ok = false; app.changed(); return; }
      doLogon(a);
    });
    $('#cancel', body).addEventListener('click', () => { st.stage = 'login'; st.msg = ''; st.steps = []; app.changed(); });
    $('#np2', body).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#chg', body).click(); });
    return;
  }
  $('#pc', body).addEventListener('change', (e) => { st.pc = e.target.value; });
  $('#un', body).addEventListener('input', (e) => { st.user = e.target.value; });
  $('#signin', body).addEventListener('click', () => { st.pw = $('#pw', body).value; st.user = $('#un', body).value; if (!st.user.trim()) { st.msg = 'Digite o nome de usuário.'; st.ok = false; app.changed(); return; } doLogon(); });
  for (const id of ['#un', '#pw']) $(id, body).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#signin', body).click(); });
}

function desktop(body) {
  const st = wsState;
  const dir = d();
  const u = dir.get(st.session.u), c = dir.get(st.session.c);
  const ru = dir.rsop(u), rc = dir.rsop(c);
  const us = ru.settings, cs = rc.settings;
  const drives = Object.values(us.driveMaps ?? {}).sort((a, b) => a.letter.localeCompare(b.letter));
  const printers = Object.values(us.printers ?? {});
  const from = (k, r) => r.from[k] ?? '';
  body.innerHTML = `<div class="wsx" style="background:${us.wallpaper ? 'linear-gradient(135deg,#6b3f1d,#c08a4a 55%,#2e1a0b)' : ''}"><div class="wsd">
    <div class="wp"><span>👤 <b>${esc(u.name)}</b> (CAFEBRASIL\\${esc(u.attrs.sam)}) em <b>${esc(c.name)}</b>${us.wallpaper ? ` · 🖼️ papel de parede: ${esc(us.wallpaper)} <i>(GPO ${esc(from('wallpaper', ru))})</i>` : ''}</span><span>${cs.screenLock ? `🔒 bloqueia a tela em ${Math.round(cs.screenLock / 60)} min · ` : ''}<button class="wbtn sm" id="logoff">⏻ Sair</button></span></div>
    <div class="card2"><h4>🖥️ Este Computador</h4><div class="drives"><div class="drive"><span class="di">💽</span><div>Disco Local (C:)<small>120 GB livres de 256 GB</small></div></div>
      ${drives.map((dr) => `<div class="drive" title="GPO ${esc(dr.gpo)}"><span class="di">🗂️</span><div>${esc(dr.label || dr.path.split('\\').pop())} (${esc(dr.path.replace(/^\\\\/, '\\\\').split('\\').filter(Boolean)[0])}) (${dr.letter}:)<small>${esc(dr.path)}</small><div class="row2"><button class="wbtn sm" data-open="${esc(dr.path)}" data-op="read">Abrir</button><button class="wbtn sm" data-open="${esc(dr.path)}" data-op="write">Salvar arquivo</button></div></div></div>`).join('')}</div>
      ${drives.length ? '' : '<p class="small" style="color:#666">Nenhuma unidade de rede mapeada para este usuário.</p>'}
      <h4 style="margin-top:10px">🖨️ Impressoras</h4>${printers.length ? printers.map((p) => `<div class="small">🖨️ ${esc(p.path)} <i style="color:#666">(GPO ${esc(p.gpo)})</i></div>`).join('') : '<p class="small" style="color:#666">Nenhuma impressora de rede.</p>'}
      <div id="out">${st.out ? `<div class="wsout ${st.out.kind}">${esc(st.out.text)}</div>` : ''}</div></div>
    <div class="card2"><h4>🧪 Testes nesta estação</h4><div class="apps">
      <button data-app="cp">⚙️ Painel de Controle</button><button data-app="cmd">⬛ Prompt de Comando</button><button data-app="usb">🔌 Conectar pendrive</button><button data-app="gpr">📜 gpresult /r</button></div>
      <h4 style="margin-top:10px">📂 Abrir caminho de rede</h4><div class="row2"><input class="win-in" id="unc" placeholder="\\\\FS01\\Financeiro" value="${esc(st.path)}" spellcheck="false" /></div><div class="row2"><button class="wbtn sm" data-unc="read">Abrir (ler)</button><button class="wbtn sm" data-unc="write">Salvar arquivo (gravar)</button></div>
      <h4 style="margin-top:10px">🔎 Testar nome (ping)</h4><div class="row2"><input class="win-in" id="pingn" placeholder="sistema" value="${esc(st.ping)}" spellcheck="false" /><button class="wbtn sm" id="pinggo" style="flex:none">ping</button></div>
    </div></div></div>`;
  const out = (kind, text) => { st.out = { kind, text }; app.changed(); };
  const openPath = (unc, op) => {
    st.path = unc;
    const m = unc.trim().match(/^\\\\([^\\]+)\\([^\\]+)/);
    if (!m) return out('bad', `O Windows não consegue acessar ${unc}\nVerifique a ortografia do nome. Formato: \\\\servidor\\compartilhamento`);
    const r = dir.resolve(m[1]);
    hk().onResolve(m[1], r);
    if (!r.ok || !r.ips.includes('192.168.10.6')) return out('bad', `O Windows não consegue acessar \\\\${m[1]}\n\nO nome "${m[1]}" ${r.ok ? `aponta para ${r.ips.join(', ')}, que não é o servidor de arquivos` : 'não foi encontrado no DNS'}. (Código de erro 0x80070035: O caminho da rede não foi encontrado.)`);
    if (!dir.shares[m[2].toLowerCase()]) return out('bad', `O Windows não consegue acessar \\\\${m[1]}\\${m[2]}\n\nO compartilhamento "${m[2]}" não existe no FS01.`);
    const res = dir.access(u, m[2], op);
    hk().onAccess(u.attrs.sam, m[2], op, res);
    app.record(`ws:${op}:${m[2]}`);
    out(res.ok ? 'ok' : 'bad', res.ok ? `${op === 'write' ? '💾 Arquivo salvo em' : '📂 Pasta aberta:'} \\\\${m[1]}\\${m[2]}\n${res.reason}` : `⛔ Acesso negado: \\\\${m[1]}\\${m[2]}\nVocê não tem permissão para ${op === 'write' ? 'gravar' : 'abrir'} esta pasta. Contate o administrador.\n\n🔎 Por quê: ${res.reason}`);
  };
  body.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open]');
    if (o) return openPath(o.dataset.open, o.dataset.op);
    const un = e.target.closest('[data-unc]');
    if (un) return openPath($('#unc', body).value, un.dataset.unc);
    const a = e.target.closest('[data-app]')?.dataset.app;
    if (a === 'cp') return out(us.noControlPanel ? 'bad' : 'ok', us.noControlPanel ? `⛔ Restrições\nEsta operação foi cancelada devido a restrições em vigor neste computador. Contate o administrador do sistema.\n\n(GPO "${from('noControlPanel', ru)}": Prohibit access to Control Panel)` : '⚙️ Painel de Controle aberto.');
    if (a === 'cmd') return out(us.noCmd ? 'bad' : 'ok', us.noCmd ? `⛔ O prompt de comando foi desabilitado pelo administrador.\n\nPressione qualquer tecla para continuar . . .\n\n(GPO "${from('noCmd', ru)}": Prevent access to the command prompt)` : `Microsoft Windows [versão 10.0.22631]\nC:\\Users\\${u.attrs.sam}> _`);
    if (a === 'usb') return out(cs.usbBlock ? 'bad' : 'ok', cs.usbBlock ? `⛔ E:\\ não está acessível.\nAcesso negado.\n\n(GPO "${from('usbBlock', rc)}" no COMPUTADOR ${c.name}: All Removable Storage classes: Deny all access)` : '🔌 Pendrive (E:) aberto normalmente. Nenhuma GPO bloqueia armazenamento removível neste computador.');
    if (a === 'gpr') { hk().onGpresult(u, c); app.record('gpresult /r'); return out('mono', gpresultText(dir, u, c)); }
  });
  $('#pinggo', body).addEventListener('click', () => {
    const n = $('#pingn', body).value.trim();
    st.ping = n;
    if (!n) return;
    const r = dir.resolve(n);
    hk().onResolve(n, r);
    out(r.ok ? 'ok' : 'bad', r.ok ? `Disparando ${r.name} [${r.ips[0]}] com 32 bytes de dados:\nResposta de ${r.ips[0]}: bytes=32 tempo<1ms TTL=128\nResposta de ${r.ips[0]}: bytes=32 tempo<1ms TTL=128\n\n(${r.chain.join(' → ')})` : `A solicitação ping não pôde encontrar o host ${n}. Verifique o nome e tente novamente.\n\n(${r.error})`);
  });
  $('#pingn', body).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#pinggo', body).click(); });
  $('#logoff', body).addEventListener('click', () => { st.session = null; st.stage = 'login'; st.steps = []; st.msg = ''; st.out = null; app.changed(); });
}
