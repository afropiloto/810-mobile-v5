#!/usr/bin/env node
// 810 admin CLI — zero dependencies (Node 18+).
//   export ADMIN_API_KEY=...            # the same key set on the server
//   export SWIPE_URL=https://swipe.810.one   # optional, this is the default
//   node scripts/810.mjs <command>
const BASE = (process.env.SWIPE_URL || 'https://swipe.810.one').replace(/\/$/, '');
const KEY = process.env.ADMIN_API_KEY || '';

const HELP = `810 admin CLI  (${BASE})

  status                       admin auth mode + market count
  markets                      list markets (id, status, handle, question)
  create '<json>'              create a market (handle + question required)
  metric <id> <value>          set current metric value
  close  <id> <seconds>        set seconds until close
  status-set <id> LIVE|AWAITING_RESOLVE
  settle <id> YES|NO|auto      settle a market
  settings [json]              show or update settings, e.g. '{"demoTelemetryEnabled":false}'
  sync [marketId]              sync real APIs
  mcp                          show public MCP endpoint info
`;

async function call(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {'content-type': 'application/json', 'x-admin-key': KEY},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) {
    console.error(`HTTP ${res.status}`, typeof data === 'string' ? data.slice(0, 300) : JSON.stringify(data));
    process.exit(1);
  }
  return data;
}

const [cmd, ...a] = process.argv.slice(2);
if (!cmd || cmd === 'help' || cmd === '-h') { console.log(HELP); process.exit(0); }
if (cmd !== 'mcp' && !KEY) { console.error('Set ADMIN_API_KEY first.'); process.exit(1); }

switch (cmd) {
  case 'status': {
    const auth = await call('GET', '/api/admin/auth');
    const m = await call('GET', '/api/admin/markets');
    console.log(`mode: ${auth.mode}  markets: ${m.markets?.length ?? '?'}`);
    break;
  }
  case 'markets': {
    const m = await call('GET', '/api/admin/markets');
    for (const x of m.markets || []) console.log(`${x.id}\t${x.status}\t${x.handle}\t${x.question}`);
    break;
  }
  case 'create':
    console.log(JSON.stringify(await call('POST', '/api/admin/markets', {action: 'create', market: JSON.parse(a[0])}), null, 2).slice(0, 1500));
    break;
  case 'metric':
    console.log((await call('PATCH', '/api/admin/markets', {marketId: a[0], currentMetricValue: Number(a[1])})).ok);
    break;
  case 'close':
    console.log((await call('PATCH', '/api/admin/markets', {marketId: a[0], closesInSeconds: Number(a[1])})).ok);
    break;
  case 'status-set':
    console.log((await call('PATCH', '/api/admin/markets', {marketId: a[0], status: a[1]})).ok);
    break;
  case 'settle': {
    const side = (a[1] || '').toUpperCase();
    const body = side === 'AUTO' ? {action: 'settle', marketId: a[0], autoResolve: true} : {action: 'settle', marketId: a[0], winningSide: side};
    console.log(JSON.stringify(await call('POST', '/api/admin/markets', body)).slice(0, 500));
    break;
  }
  case 'settings':
    if (a[0]) console.log(JSON.stringify((await call('POST', '/api/admin/markets', {action: 'update_settings', ...JSON.parse(a[0])})).settings ?? 'ok'));
    else console.log(JSON.stringify((await call('GET', '/api/admin/markets')).settings ?? {}, null, 2));
    break;
  case 'sync':
    await call('POST', '/api/admin/markets', {action: 'sync_apis', marketId: a[0]});
    console.log('synced');
    break;
  case 'mcp': {
    const r = await fetch(BASE + '/.well-known/mcp.json');
    console.log(await r.text());
    break;
  }
  default:
    console.log(HELP);
    process.exit(1);
}
