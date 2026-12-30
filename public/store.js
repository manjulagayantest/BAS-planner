/* Connects the planner page to its own server: sign-in, shared data and file downloads. */
{
const LISTS = ['semesters', 'sessions', 'people', 'tasks', 'meetings', 'ideas', 'budget', 'settings'];
let docs = {}, log = [], rev = '', live = false, timer = 0, busy = null, lastTouch = Date.now(), writes = 0, signedOut = () => {};
const subs = [];
async function call(url, opt = {}) {
  if (opt.body) opt = { ...opt, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(opt.body) };
  const r = await fetch(url, { cache: 'no-store', credentials: 'same-origin', ...opt }), j = await r.json().catch(() => ({}));
  if (r.status === 401 && !url.includes('session')) { live = false; clearTimeout(timer); docs = {}; log = []; rev = ''; signedOut(); }
  if (!r.ok) throw Object.assign(new Error(j.error || 'No answer from the server'), { status: r.status });
  return j;
}
const freeze = v => { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
const snap = c => c === 'activity'
  ? { docs: log.map((x, i) => ({ id: 'l' + i, data: () => x })) }
  : { docs: Object.keys(docs).filter(p => p.startsWith(c + '/')).map(p => ({ id: p.slice(c.length + 1), data: () => docs[p] })) };
const tell = which => subs.forEach(s => (!which || s.c === which) && s.cb(snap(s.c)));
function pull() {
  return busy ||= (async () => {
    try {
      let j, w;
      do { w = writes; j = await call('/api/data' + (rev === '' ? '' : '?rev=' + rev)); } while (w !== writes); /* a save happened meanwhile: read again */
      if (j.docs) { docs = freeze(j.docs); log = freeze(j.log); rev = j.rev; tell(); }
      return true;
    } catch (e) { if (rev === '' && e.status !== 401) subs.forEach(s => s.no && s.no(e)); return false; } finally { busy = null; }
  })();
}
/* Looks for the other person's changes every 5 seconds, and every 30 when the page is left alone. */
function loop() { clearTimeout(timer); if (!live) return; timer = setTimeout(async () => { if (!document.hidden) await pull(); loop(); }, Date.now() - lastTouch < 12e4 ? 5000 : 30000); }
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { const idle = Date.now() - lastTouch > 12e4; lastTouch = Date.now(); if (idle && live) { pull(); loop(); } }, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && live) { pull(); loop(); } });
addEventListener('online', () => live && pull());

async function send(body) {
  writes++;
  let j; try { j = await call('/api/data', { method: 'POST', body }); } finally { writes++; }
  if (j.entry) { log = freeze([j.entry, ...log].slice(0, 100)); tell('activity'); }
  if (body.path) { docs = { ...docs }; if (body.op === 'delete') delete docs[body.path]; else docs[body.path] = freeze(j.data); tell(body.path.split('/')[0]); }
  if (j.rev === rev + 1) rev = j.rev; else await pull(); /* the other person changed something too */
}
const query = c => ({
  orderBy() { return this; }, limit() { return this; },
  onSnapshot(cb, no) { subs.push({ c, cb, no }); if (rev !== '') cb(snap(c)); },
  doc: id => c === 'activity' ? { set: d => send({ op: 'log', text: d.text }) } : {
    set: data => send({ op: 'set', path: c + '/' + id, data }),
    update: data => send({ op: 'update', path: c + '/' + id, data }),
    delete: () => send({ op: 'delete', path: c + '/' + id })
  }
});
window.planner = {
  lists: LISTS,
  who: async () => (await call('/api/session')).user,
  signIn: (user, password) => call('/api/session', { method: 'POST', body: { user, password } }),
  signOut: async () => { live = false; clearTimeout(timer); docs = {}; log = []; rev = ''; await call('/api/session', { method: 'DELETE', body: {} }).catch(() => {}); },
  onSignedOut(f) { signedOut = f; },
  open: async () => { live = true; const ok = await pull(); loop(); return ok; },
  load: async file => { const j = JSON.parse(await file.text()); if (!j || typeof j.docs !== 'object') throw new SyntaxError(); const r = await call('/api/data', { method: 'POST', body: { op: 'load', docs: j.docs, log: j.log } }); rev = ''; await pull(); return r.added; },
  refresh: pull,
  backup: () => JSON.stringify({ app: 'BAS planner', saved: new Date().toISOString(), docs, log }, null, 1),
  db: { collection: query },
  save: ({ filename, data }) => { const a = document.createElement('a'), u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); return Promise.resolve(); }
};
}
