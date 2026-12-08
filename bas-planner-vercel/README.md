# Book A Scientist Planner: deploy on Vercel (no Supabase)

Files: `index.html` (the app), `api/data.js` (small server function), `api/_seed.js` (your starting data), `vercel.json`, `package.json`.

## 1. Deploy
Push this folder to a GitHub repo, then in Vercel choose Add New > Project, import the repo, keep all defaults (Framework: Other, no build command) and click Deploy.
(Or run `vercel` inside this folder with the Vercel CLI.)

## 2. Add the database (one time, free)
In your Vercel project open the Storage tab (or Marketplace) and add **Upstash Redis**. Create it on the free plan and connect it to this project. Vercel adds the connection settings automatically.
Then redeploy once (Deployments > the latest one > Redeploy).

## 3. Open the site
Your Fall 2026 and Spring 2027 sessions load automatically the first time.

## Notes
- No login. Anyone with the address can view and edit everything, including Zoom links. Keep the address private.
- Two people can edit at once. The page checks for changes every 5 seconds.
- Menu names in Vercel can change slightly over time. If you cannot find Upstash Redis, search for it in the Marketplace.
