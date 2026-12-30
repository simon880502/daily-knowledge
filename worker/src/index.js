// 每日常識：讀者建議 API（Cloudflare Worker + D1）
// GET  /suggestions          公開，列出待採用與已採用
// POST /suggestions          公開，送出建議 {cat, text}；全站每天上限 DAILY_LIMIT 則
// POST /adopt                需 Bearer token，生成流程回報已排入 {items:[{id, date, cat}]}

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
  const auth = req.headers.get('Authorization') || '';
  if (!env.ADMIN_TOKEN || auth !== `Bearer ${env.ADMIN_TOKEN}`) return json(req, { error: 'unauthorized' }, 401);
  const body = await req.json();
  const stmts = (body.items || []).map((it) => env.DB.prepare(
    "UPDATE suggestions SET status = 'adopted', used_date = ?, used_cat = ? WHERE id = ? AND status = 'pending'")
    .bind(String(it.date), String(it.cat), Number(it.id)));
  if (stmts.length) await env.DB.batch(stmts);
  return json(req, { ok: true, n: stmts.length });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
    try {
      if (url.pathname === '/suggestions' && req.method === 'GET') return await list(req, env);
      if (url.pathname === '/suggestions' && req.method === 'POST') return await submit(req, env);
      if (url.pathname === '/adopt' && req.method === 'POST') return await adopt(req, env);
      return json(req, { error: 'not found' }, 404);
    } catch (e) {
      return json(req, { error: 'server error' }, 500);
    }
  },
};
