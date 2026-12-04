// Registro das "janelas" do DC01.
import { renderAduc, aducState } from './aduc.js';
import { renderGpmc, renderGpme, gpmcState, gpmeState } from './gpmc.js';
import { renderSm, renderDns, renderFiles, renderEvents, renderHealth, renderWs, wsState, evState, dnsState } from './tools.js';
import { renderPs } from './terminal.js';

export const SCREENS = {
  sm: { render: renderSm },
  aduc: { render: renderAduc },
  gpmc: { render: renderGpmc },
  gpme: { render: renderGpme },
  dns: { render: renderDns },
  files: { render: renderFiles },
  events: { render: renderEvents },
  health: { render: renderHealth },
  ps: { render: renderPs },
  ws: { render: renderWs },
};

/** Volta as telas ao estado inicial (ao trocar de capítulo ou recomeçar). */
export function resetScreens() {
  Object.assign(aducState, { sel: 'domain', open: new Set(['domain']), picked: new Set(), last: null });
  Object.assign(gpmcState, { sel: { kind: 'domain' }, open: new Set(['forest', 'domains', 'domain', 'gpos']), tab: 'linked', gtab: 'scope' });
  Object.assign(gpmeState, { gpo: null, node: 'c-pw' });
  Object.assign(wsState, { stage: 'login', steps: [], msg: '', ok: null, session: null, out: null, user: '' });
  Object.assign(evState, { filter: '', sel: null });
  Object.assign(dnsState, { zone: 'cafebrasil.local', sel: null });
}
