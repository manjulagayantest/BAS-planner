const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOK = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const seed = require("./_seed.js");
const FIELDS = ["project", "date", "status", "speaker", "org", "topic", "who", "inv", "zoom", "notes"];
const STATUS = ["Idea", "Invited", "Accepted", "Confirmed", "Declined", "Backup"];

async function redis(cmds) {
  const r = await fetch(URL_ + "/pipeline", {
    method: "POST",
    headers: { Authorization: "Bearer " + TOK, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error("redis " + r.status);
  return (await r.json()).map((x) => x.result);
}
const unpack = (a) => { const o = []; for (let i = 1; i < (a || []).length; i += 2) o.push(JSON.parse(a[i])); return o; };
const enc = (o) => JSON.stringify(o);

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!URL_ || !TOK) return res.status(500).json({ error: "Redis not connected" });
  try {
    if (req.method === "GET") {
      const [first] = await redis([["SETNX", "bas:seeded", "1"]]);
      if (first === 1) {
        await redis([
          ["HSET", "bas:projects", ...seed.projects.flatMap((p) => [p.id, enc(p)])],
          ["HSET", "bas:sessions", ...seed.sessions.flatMap((s) => [s.id, enc(s)])],
        ]);
      }
      const [p, s] = await redis([["HGETALL", "bas:projects"], ["HGETALL", "bas:sessions"]]);
      return res.status(200).json({ projects: unpack(p), sessions: unpack(s) });
    }
    if (req.method === "POST") {
      const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
      if (b.action === "saveProject") {
        const p = b.project || {};
        if (!/^[a-z]+-\d{4}$/.test(p.id || "")) return res.status(400).json({ error: "bad id" });
        const clean = { id: p.id, season: String(p.season).slice(0, 12), year: Number(p.year), name: String(p.name).slice(0, 40), created: Date.now() };
        await redis([["HSETNX", "bas:projects", clean.id, enc(clean)]]);
      } else if (b.action === "saveSession") {
        if (!/^[A-Za-z0-9]{1,30}$/.test(b.id || "")) return res.status(400).json({ error: "bad id" });
        const [cur] = await redis([["HGET", "bas:sessions", b.id]]);
        const merged = cur ? JSON.parse(cur) : { id: b.id };
        for (const k of FIELDS) if (b.fields && k in b.fields) merged[k] = String(b.fields[k]).slice(0, 2000);
        if (merged.zoom && !/^https:\/\//i.test(merged.zoom)) merged.zoom = "";
        if (!STATUS.includes(merged.status)) merged.status = "Idea";
        merged.updated = Date.now();
        await redis([["HSET", "bas:sessions", b.id, enc(merged)]]);
      } else if (b.action === "deleteSession") {
        await redis([["HDEL", "bas:sessions", String(b.id)]]);
      } else return res.status(400).json({ error: "unknown action" });
      return res.status(200).json({ ok: true });
    }
    res.status(405).end();
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
};
