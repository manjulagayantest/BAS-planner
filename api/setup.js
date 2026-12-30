// Temporary: brings the first data in, encrypted so that only this site can open it. Removed after use.
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { redis, atomic } from '../lib/redis.js';
import { answer } from '../lib/auth.js';
import seed from '../lib/seed.js';

const KEY = 'bas:setup:key', DONE = 'bas:setup:done', DOCS = 'bas:docs', REV = 'bas:rev', LOG = 'bas:log';
const PATH = /^(semesters|sessions|people|tasks|meetings|ideas|budget|settings)\/[a-z0-9][a-z0-9-]{0,63}$/;

export default async function handler(req, res) {
  if (req.method !== 'GET') return answer(res, 405, {});
  try {
    const done = await redis('GET', DONE);
    if (done != null) return answer(res, 200, { done: +done, records: await redis('HLEN', DOCS) });
    let priv = await redis('GET', KEY);
    if (!priv) {
      const made = crypto.generateKeyPairSync('rsa', { modulusLength: 3072 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
      await redis('SET', KEY, made, 'NX');
      priv = await redis('GET', KEY);
    }
    const key = crypto.createPublicKey(priv).export({ type: 'spki', format: 'der' }).toString('base64');
    const id = crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
    if (!seed || seed.id !== id) return answer(res, 200, { id, key, records: await redis('HLEN', DOCS) });

    const b = s => Buffer.from(s, 'base64');
    const aes = crypto.privateDecrypt({ key: priv, oaepHash: 'sha256' }, b(seed.key));
    const d = crypto.createDecipheriv('aes-256-gcm', aes, b(seed.iv)); d.setAuthTag(b(seed.tag));
    const { docs, log } = JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(b(seed.data)), d.final()])));
    const rows = Object.entries(docs).filter(([p]) => PATH.test(p));
    const fresh = !(await redis('HLEN', DOCS));
    const r = await atomic([...rows.map(([p, x]) => ['HSETNX', DOCS, p, JSON.stringify(x)]), ['INCR', REV]]);
    const added = r.slice(0, -1).filter(x => +x === 1).length;
    if (fresh && log.length) await redis('RPUSH', LOG, ...log.map(x => JSON.stringify(x)));
    await atomic([['LPUSH', LOG, JSON.stringify({ ts: Date.now(), by: 'Manjula Gayan', text: `Loaded ${added} records from the planning file` })], ['INCR', REV], ['SET', DONE, added], ['DEL', KEY]]);
    return answer(res, 200, { done: added, records: await redis('HLEN', DOCS) });
  } catch (e) {
    console.error(e);
    return answer(res, 503, { error: e.setup ? 'No database is connected yet.' : 'It did not work.' });
  }
}
