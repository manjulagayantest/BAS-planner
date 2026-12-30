// Sign-in for the two people. Passwords live only in Vercel's environment variables.
import crypto from 'node:crypto';
import { dbToken } from './redis.js';

export const PEOPLE = { 'Manjula Gayan': 'PASSWORD_MANJULA', 'Jim Adams': 'PASSWORD_JIM' };
const COOKIE = '__Host-bas', DAYS = 30, MIN = 10;
const sha = s => crypto.createHash('sha256').update(s).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

export const passwordFor = user => Object.hasOwn(PEOPLE, user) ? (process.env[PEOPLE[user]] || '') : '';
export const passwordReady = user => passwordFor(user).length >= MIN;
export const checkPassword = (user, given) => passwordReady(user) && same(String(given), passwordFor(user));

// Changing a person's password in Vercel signs that person out everywhere.
const sign = (user, text) => crypto.createHmac('sha256', sha(dbToken() + '|bas-session|' + passwordFor(user))).update(text).digest('base64url');

export function sessionCookie(user) {
  const body = Buffer.from(JSON.stringify({ u: user, e: Date.now() + DAYS * 864e5 })).toString('base64url');
  return `${COOKIE}=${body}.${sign(user, body)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DAYS * 86400}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export function whoIs(req) {
  const m = new RegExp('(?:^|; )' + COOKIE + '=([\\w-]+)\\.([\\w-]+)').exec(req.headers.cookie || '');
  if (!m || !dbToken()) return '';
  try {
    const { u, e } = JSON.parse(Buffer.from(m[1], 'base64url').toString());
    return passwordReady(u) && e > Date.now() && same(m[2], sign(u, m[1])) ? u : '';
  } catch { return ''; }
}
// Changes are accepted only from the planner's own page.
export function ownPage(req) {
  if (!/^application\/json/i.test(req.headers['content-type'] || '')) return false;
  try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
}
export function answer(res, code, body) { res.setHeader('Cache-Control', 'no-store'); res.status(code).json(body); }
