// The planner's shared data. Only a signed-in person can read or change it.
import { redis, atomic } from '../lib/redis.js';
import { whoIs, ownPage, answer } from '../lib/auth.js';

const DOCS = 'bas:docs', REV = 'bas:rev', LOG = 'bas:log', KEEP = 300;
const LISTS = new Set(['semesters', 'sessions', 'people', 'tasks', 'meetings', 'ideas', 'budget', 'settings']);
const PATH = /^([a-z]+)\/([a-z0-9][a-z0-9-]{0,63})$/, MAX = 40000;
const okPath = p => typeof p === 'string' && LISTS.has((PATH.exec(p) || [])[1]);
const okDoc = d => d && typeof d === 'object' && !Array.isArray(d) && JSON.stringify(d).length <= MAX;
// Saves only if nobody changed the record in between.
const SWAP = "if redis.call('HGET',KEYS[1],ARGV[1])~=ARGV[2] then return -1 end redis.call('HSET',KEYS[1],ARGV[1],ARGV[3]) return redis.call('INCR',KEYS[2])";

async function everything() {
  const [rev, flat, log] = await atomic([['GET', REV], ['HGETALL', DOCS], ['LRANGE', LOG, 0, 99]]);
  const docs = {};
  if (Array.isArray(flat)) for (let i = 0; i < flat.length; i += 2) docs[flat[i]] = JSON.parse(flat[i + 1]);
  else for (const k in flat || {}) docs[k] = JSON.parse(flat[k]);
  return { rev: +rev || 0, docs, log: (log || []).map(x => JSON.parse(x)) };
}

async function change(user, b) {
  if (b.op === 'log') {
    const entry = { ts: Date.now(), by: user, text: String(b.text || '').slice(0, 600) }, line = JSON.stringify(entry);
    const r = await atomic([['LPUSH', LOG, line], ['LTRIM', LOG, 0, KEEP - 1], ['INCR', REV]]);
    return { rev: r[2], entry };
  }
  if (b.op === 'load') {
    const rows = Object.entries(b.docs || {});
    if (!rows.length || rows.length > 3000 || !rows.every(([p, d]) => okPath(p) && okDoc(d))) return { code: 400, error: 'This is not a planner data file.' };
    // Adds what is missing. Anything already in the planner is kept as it is.
    const fresh = !(await redis('HLEN', DOCS));
    const r = await atomic([...rows.map(([p, d]) => ['HSETNX', DOCS, p, JSON.stringify(d)]), ['INCR', REV]]);
    const rev = r.pop(), added = r.filter(x => +x === 1).length;
    const old = fresh ? (Array.isArray(b.log) ? b.log : []).slice(0, KEEP).filter(x => x && typeof x.text === 'string').map(x => JSON.stringify({ ts: +x.ts || 0, by: String(x.by || '').slice(0, 60), text: x.text.slice(0, 600) })) : [];
    if (added) await atomic([...(old.length ? [['RPUSH', LOG, ...old]] : []), ['LPUSH', LOG, JSON.stringify({ ts: Date.now(), by: user, text: `Loaded ${added} records from a data file` })]]);
    return { rev, added };
  }
  if (!okPath(b.path)) return { code: 400, error: 'Unknown record.' };
  if (b.op === 'delete') return { rev: (await atomic([['HDEL', DOCS, b.path], ['INCR', REV]]))[1] };
  if (!okDoc(b.data)) return { code: 400, error: 'This entry is too long to save.' };
  if (b.op === 'set') return { rev: (await atomic([['HSET', DOCS, b.path, JSON.stringify(b.data)], ['INCR', REV]]))[1], data: b.data };
  if (b.op === 'update') for (let i = 0; i < 6; i++) {
    const old = await redis('HGET', DOCS, b.path);
    if (old == null) return { code: 404, error: 'This entry was deleted.' };
    const data = { ...JSON.parse(old), ...b.data };
    if (!okDoc(data)) return { code: 400, error: 'This entry is too long to save.' };
    const rev = await redis('EVAL', SWAP, 2, DOCS, REV, b.path, old, JSON.stringify(data));
    if (rev !== -1) return { rev, data };
  }
  return { code: b.op === 'update' ? 409 : 400, error: 'That did not save. Please try again.' };
}

export default async function handler(req, res) {
  const user = whoIs(req);
  if (!user) return answer(res, 401, { error: 'Please sign in.' });
  try {
    if (req.method === 'GET') {
      const seen = req.query?.rev;
      if (seen && +seen === (+(await redis('GET', REV)) || 0)) return answer(res, 200, { rev: +seen });
      return answer(res, 200, await everything());
    }
    if (req.method !== 'POST') return answer(res, 405, { error: 'Not allowed.' });
    if (!ownPage(req)) return answer(res, 403, { error: 'Please use the planner page.' });
    const { code = 200, ...out } = await change(user, req.body || {});
    return answer(res, code, out);
  } catch (e) {
    console.error(e);
    return answer(res, 503, { error: 'The database did not answer. Please try again.' });
  }
}
