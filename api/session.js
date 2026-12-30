// GET: who is signed in. POST: sign in. DELETE: sign out.
import { redis } from '../lib/redis.js';
import { PEOPLE, passwordReady, checkPassword, sessionCookie, clearCookie, whoIs, ownPage, answer } from '../lib/auth.js';

const TRIES = 8, MINUTES = 15;

export default async function handler(req, res) {
  if (req.method === 'GET') return answer(res, 200, { user: whoIs(req) });
  if (!ownPage(req)) return answer(res, 403, { error: 'Please use the planner page.' });
  if (req.method === 'DELETE') { res.setHeader('Set-Cookie', clearCookie()); return answer(res, 200, {}); }
  if (req.method !== 'POST') return answer(res, 405, { error: 'Not allowed.' });
  try {
    const { user, password } = req.body || {};
    if (typeof user !== 'string' || !Object.hasOwn(PEOPLE, user) || typeof password !== 'string') return answer(res, 400, { error: 'Choose your name and enter your password.' });
    if (!passwordReady(user)) return answer(res, 503, { error: `Setup is not finished: add ${PEOPLE[user]} (at least 10 characters) in Vercel, then redeploy.` });
    const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
    const key = `bas:tries:${user}:${ip}`, n = await redis('INCR', key);
    if (n === 1) await redis('EXPIRE', key, MINUTES * 60);
    if (n > TRIES) return answer(res, 429, { error: `Too many tries. Wait ${MINUTES} minutes, then try again.` });
    if (!checkPassword(user, password)) return answer(res, 401, { error: 'That password is not right.' });
    await redis('DEL', key);
    res.setHeader('Set-Cookie', sessionCookie(user));
    return answer(res, 200, { user });
  } catch (e) {
    console.error(e);
    return answer(res, 503, { error: e.setup ? 'Setup is not finished: connect an Upstash Redis database to this project in Vercel, then redeploy.' : 'The database did not answer. Please try again.' });
  }
}
