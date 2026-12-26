// Cloudflare Worker「daily-knowledge-cron」：每天準時觸發 GitHub Actions 產生當天內容。
// Cron（UTC）：45 21、55 21、15 22 → 台北 05:45、05:55、06:15。後兩次只在還沒有內容時補觸發。
// 需要的 secret：GITHUB_TOKEN（fine-grained，只限本 repo，Actions: Read and write）
const REPO = 'simon880502/daily-knowledge';
const LAST_CRON = '15 22 * * *';
const NTFY_TOPIC = 'hzx_tm';

function taipeiDate(ms) {
  return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

async function hasContent(date) {
  const r = await fetch(`https://raw.githubusercontent.com/${REPO}/main/data/${date}.json`, { method: 'HEAD' });
  if (r.ok) return true;
  if (r.status === 404) return false;
  throw new Error(`check content: HTTP ${r.status}`);
}

async function dispatch(token) {
  if (!token) throw new Error('GITHUB_TOKEN 尚未設定');
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/daily.yml/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'daily-knowledge-cron',
    },
    body: JSON.stringify({ ref: 'main' }),
  });
  if (!r.ok) throw new Error(`GitHub dispatch: HTTP ${r.status}`);
}

async function alertOwner(message) {
  const r = await fetch('https://ntfy.sh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic: NTFY_TOPIC, title: '每日常識到 06:15 還沒更新', message, tags: ['warning'],
      click: `https://github.com/${REPO}/actions`,
    }),
  });
  if (!r.ok) throw new Error(`ntfy: HTTP ${r.status}`);
}

export default {
  async scheduled(event, env) {
    const date = taipeiDate(event.scheduledTime);
    const last = event.cron === LAST_CRON;
    try {
      // 查詢失敗時照樣觸發：workflow 自己會跳過已有的內容
      const done = await hasContent(date).catch((e) => { console.warn(JSON.stringify({ date, warn: String(e) })); return false; });
      if (done) { console.log(JSON.stringify({ date, result: 'already generated' })); return; }
      await dispatch(env.GITHUB_TOKEN);
      console.log(JSON.stringify({ date, result: 'dispatched' }));
      if (last) await alertOwner('已再觸發一次，幾分鐘後還沒有內容的話請看 GitHub Actions 紀錄。');
    } catch (e) {
      console.error(JSON.stringify({ date, error: String(e) }));
      if (last) await alertOwner(`自動觸發失敗：${e.message}。GitHub token 可能過期或未設定。`);
      throw e;
    }
  },
};
