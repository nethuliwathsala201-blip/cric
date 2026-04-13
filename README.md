# AstraStream Cricket 🏏

## File Structure
```
astrastream-server/
├── server.js          ← Node.js cache proxy (main backend)
├── package.json
├── cache.json         ← Auto-created on first run (don't edit)
└── public/
    ├── index.html
    ├── css/style.css
    └── js/app.js
```

## How the Cache Works
```
User 1 visits  → cache.json missing → fetch CricAPI → save cache.json
User 2 visits  → cache.json fresh   → serve file    (0 API calls)
User 3–1000    → same cache         → serve file    (0 API calls)
30 min later   → cache expired      → ONE new fetch → save again
```
**Result: Max ~48 API calls/day no matter how many visitors you get.**

## Deploy on Replit
1. Create a new Replit → choose **Node.js**
2. Upload all files (keep folder structure)
3. In Replit Shell: `npm install`
4. Click **Run** → server starts on port 3000
5. Your site is live at `https://yourrepl.replit.app`

## Deploy on Render (free)
1. Push to GitHub
2. New Web Service on Render → connect repo
3. Build command: `npm install`
4. Start command: `node server.js`
5. Done ✅

## Useful URLs (after deploy)
- `/`                  → Your cricket site
- `/api/matches`       → Cached match data (JSON)
- `/api/cache-status`  → See cache age & match count
- `/api/clear-cache`   → Force fresh fetch

## Before Going Live
Open `public/js/app.js` and replace:
```js
ADSTERRA_URL: 'YOUR_ADSTERRA_URL',
```
with your real Adsterra direct link.
