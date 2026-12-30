import { buildPushHTTPRequest } from '@pushforge/builder';

// 每日常識：讀者建議 API（Cloudflare Worker + D1）
// GET  /suggestions          公開，列出待採用與已採用
// POST /suggestions          公開，送出建議 {cat, text}；全站每天上限 DAILY_LIMIT 則
// POST /adopt                需 Bearer token，生成流程回報已排入 {items:[{id, date, cat}]}
// POST /push/subscribe       公開，存推播訂閱 {endpoint, keys:{p256dh, auth}}
// POST /push/unsubscribe     公開，刪除訂閱 {endpoint}
// POST /push/send            需 Bearer token，推給所有訂閱者 {title, body, url}

const DAILY_LIMIT = 30;
const MAX_LEN = 100;
// 世界國家、易經、塔羅是固定輪替，不開放建議
const CATS = ['any', 'quote', 'animal', 'nature', 'world', 'tale', 'language', 'mind', 'science', 'food', 'taiwan', 'finance', 'term', 'song'];
const ORIGINS = ['https://simon880502.github.io'];
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+$/;

function taipeiDay(d = new Date()) {
  return new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 10);
}

function cors(req) {
  const o = req.headers.get('Origin');
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) || LOCAL.test(o || '') ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  };
}

function json(req, body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors(req) },
  });
}

async function list(req, env) {
  const pending = await env.DB.prepare(
    "SELECT id, cat, text, created_at FROM suggestions WHERE status = 'pending' ORDER BY id ASC LIMIT 300").all();
  const adopted = await env.DB.prepare(
    "SELECT id, cat, text, created_at, used_date, used_cat FROM suggestions WHERE status = 'adopted' ORDER BY used_date DESC, id DESC LIMIT 100").all();
  const today = await env.DB.prepare('SELECT COUNT(*) AS n FROM suggestions WHERE day = ?').bind(taipeiDay()).first();
  return json(req, { pending: pending.results, adopted: adopted.results, today: today.n, limit: DAILY_LIMIT, cats: CATS });
}

async function submit(req, env) {
  let body;
  try { body = await req.json(); } catch { return json(req, { error: '格式錯誤' }, 400); }
  const cat = String(body.cat || 'any');
  const text = String(body.text || '').replace(/\s+/g, ' ').trim();
  if (!CATS.includes(cat)) return json(req, { error: '這個分類不開放建議' }, 400);
  if (!text) return json(req, { error: '請寫下想知道的主題' }, 400);
  if ([...text].length > MAX_LEN) return json(req, { error: `請在 ${MAX_LEN} 字內` }, 400);
  const day = taipeiDay();
  const n = (await env.DB.prepare('SELECT COUNT(*) AS n FROM suggestions WHERE day = ?').bind(day).first()).n;
  if (n >= DAILY_LIMIT) return json(req, { error: `今天已經收滿 ${DAILY_LIMIT} 則，明天再來` }, 429);
  const r = await env.DB.prepare('INSERT INTO suggestions (cat, text, created_at, day) VALUES (?, ?, ?, ?)')
    .bind(cat, text, new Date().toISOString(), day).run();
  return json(req, { ok: true, id: r.meta.last_row_id });
}

async function adopt(req, env) {
  if (!authed(req, env)) return json(req, { error: 'unauthorized' }, 401);
  const body = await req.json();
  const stmts = (body.items || []).map((it) => env.DB.prepare(
    "UPDATE suggestions SET status = 'adopted', used_date = ?, used_cat = ? WHERE id = ? AND status = 'pending'")
    .bind(String(it.date), String(it.cat), Number(it.id)));
  if (stmts.length) await env.DB.batch(stmts);
  return json(req, { ok: true, n: stmts.length });
}

function authed(req, env) {
  const auth = req.headers.get('Authorization') || '';
  return env.ADMIN_TOKEN && auth === `Bearer ${env.ADMIN_TOKEN}`;
}

const PUSH_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;

async function subscribe(req, env) {
  const b = await req.json().catch(() => ({}));
  const ep = String(b.endpoint || ''), k = b.keys || {};
  if (!PUSH_HOSTS.test(ep) || !k.p256dh || !k.auth) return json(req, { error: '訂閱資料不正確' }, 400);
  const n = (await env.DB.prepare('SELECT COUNT(*) AS n FROM push_subs').first()).n;
  if (n >= 200) return json(req, { error: '訂閱人數已滿' }, 429);
  await env.DB.prepare('INSERT OR REPLACE INTO push_subs (endpoint, p256dh, auth, created_at, fails) VALUES (?, ?, ?, ?, 0)')
    .bind(ep, String(k.p256dh), String(k.auth), new Date().toISOString()).run();
  return json(req, { ok: true });
}

async function unsubscribe(req, env) {
  const b = await req.json().catch(() => ({}));
  await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(String(b.endpoint || '')).run();
  return json(req, { ok: true });
}

async function send(req, env) {
  if (!authed(req, env)) return json(req, { error: 'unauthorized' }, 401);
  const b = await req.json().catch(() => ({}));
  const payload = { title: String(b.title || '每日常識'), body: String(b.body || ''), url: String(b.url || './') };
  const subs = (await env.DB.prepare('SELECT endpoint, p256dh, auth FROM push_subs').all()).results;
  const privateJWK = JSON.parse(env.VAPID_PRIVATE_KEY);
  let ok = 0, gone = 0, failed = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      const r = await buildPushHTTPRequest({
        privateJWK,
        subscription: { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        message: { payload, adminContact: 'https://simon880502.github.io/daily-knowledge/', options: { ttl: 6 * 3600 } },
      });
      const res = await fetch(r.endpoint, { method: 'POST', headers: r.headers, body: r.body });
      if (res.ok) { ok++; return; }
      if (res.status === 404 || res.status === 410) {
        gone++;
        await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(s.endpoint).run();
      } else {
        failed++;
        await env.DB.prepare('UPDATE push_subs SET fails = fails + 1 WHERE endpoint = ?').bind(s.endpoint).run();
      }
    } catch (e) { failed++; }
  }));
  return json(req, { ok: true, sent: ok, removed: gone, failed, total: subs.length });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
    try {
      if (url.pathname === '/suggestions' && req.method === 'GET') return await list(req, env);
      if (url.pathname === '/suggestions' && req.method === 'POST') return await submit(req, env);
      if (url.pathname === '/adopt' && req.method === 'POST') return await adopt(req, env);
      if (url.pathname === '/push/subscribe' && req.method === 'POST') return await subscribe(req, env);
      if (url.pathname === '/push/unsubscribe' && req.method === 'POST') return await unsubscribe(req, env);
      if (url.pathname === '/push/send' && req.method === 'POST') return await send(req, env);
      return json(req, { error: 'not found' }, 404);
    } catch (e) {
      return json(req, { error: 'server error' }, 500);
    }
  },
};
