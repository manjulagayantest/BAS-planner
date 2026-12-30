# BAS planner

Planner for the Book A Scientist live lectures, for two people: Manjula Gayan and Jim Adams.
Developed by Manjula Gayan.

## Put it online

### 1. GitHub
1. Unzip `bas-planner-site.zip`.
2. On github.com choose **New repository**. Name it `bas-planner` and choose **Private**.
3. Choose **uploading an existing file**. Open the unzipped folder and drag everything inside it (the `api`, `lib` and `public` folders and the loose files) onto the page. Choose **Commit changes**.

`api`, `lib`, `public`, `package.json` and `vercel.json` must sit at the top level of the repository, not inside another folder.

Do not upload `bas-planner-data.json`. It holds phone numbers, emails and Zoom links.

### 2. Vercel project
1. On vercel.com choose **Add New**, then **Project**, and import `bas-planner`.
2. Framework preset: **Other**. Leave the build settings empty.
3. Under **Environment Variables** add these two, each at least 10 characters and different from each other:
   - `PASSWORD_MANJULA`
   - `PASSWORD_JIM`
4. Choose **Deploy**.

### 3. Database
1. In the project open **Storage** and add **Upstash** for **Redis** from the Marketplace. Choose the free plan.
2. Connect it to the `bas-planner` project. Vercel adds the database keys by itself.
3. Open **Deployments**, open the menu on the newest one and choose **Redeploy**. The keys work only after this.

### 4. Your data
1. Open the site's `.vercel.app` address and sign in.
2. Choose **Load a data file** and pick `bas-planner-data.json`.

Loading only adds what is missing. It never overwrites anything already in the planner. The same button is under **Changes** (on a phone: **More**).

### 5. The address planner.bookascientist.com
1. In the project open **Settings**, **Domains**, and add `planner.bookascientist.com`.
2. Vercel shows a CNAME value made for this project. Where the domain's DNS is managed, add one record:
   - Type: `CNAME`
   - Name: `planner`
   - Value: the one Vercel shows
3. Wait until Vercel shows the domain as valid.

Leave every other DNS record as it is. They run the main site and the email.

## Good to know
- **Change a password:** edit it in Vercel's environment variables and redeploy. That person is signed out on all devices.
- **Too many wrong passwords:** 8 tries, then a 15-minute wait.
- **Live updates:** the other person's changes appear within about 5 seconds.
- **Backups:** open **Changes** and choose **Download backup** (on a phone: **More**). Keep the file private. **Load a data file** brings back anything missing.
- **Later updates:** replace the changed files in GitHub. Vercel updates the site by itself and your data stays.

## Files
| File | What it does |
| --- | --- |
| `public/index.html`, `public/app.js` | The planner's pages |
| `public/store.js` | Connects the page to the server |
| `public/xlsx.full.min.js` | SheetJS 0.18.5 (Apache 2.0), makes the Excel file |
| `api/session.js` | Signing in and out |
| `api/data.js` | Reading and saving the planner data |
| `lib/auth.js`, `lib/redis.js` | Passwords and the database connection |
| `vercel.json` | Security settings |
