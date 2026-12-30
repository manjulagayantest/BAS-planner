// Talks to the Upstash Redis database that Vercel connects to this project.
function find(...ends) {
  for (const end of ends) {
    if (process.env[end]) return process.env[end];
    const key = Object.keys(process.env).find(k => k.endsWith('_' + end) && process.env[k]);
    if (key) return process.env[key];
  }
  return '';
}
export const dbUrl = () => find('KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL', 'REDIS_REST_URL').replace(/\/$/, '');
export const dbToken = () => find('KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN', 'REDIS_REST_TOKEN');

async function post(path, body) {
  const url = dbUrl(), token = dbToken();
  if (!url || !token) { const e = new Error('No database connected'); e.setup = true; throw e; }
  const r = await fetch(url + path, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error('Database error: ' + (j.error || r.status));
  return j;
}
export const redis = async (...cmd) => (await post('', cmd.map(String))).result;
// All commands run together, as one step.
export async function atomic(cmds) {
  const rows = await post('/multi-exec', cmds.map(c => c.map(String)));
  for (const x of rows) if (x.error) throw new Error('Database error: ' + x.error);
  return rows.map(x => x.result);
}
