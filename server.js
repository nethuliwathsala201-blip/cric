/* ============================================================
   ASTRASTREAM CRICKET — server.js
   Node.js + Express cache proxy
   
   How it works:
   - First user visits → fetch from CricAPI → save to cache.json
   - Next users → serve from cache.json (no API call)
   - Cache expires after 30 minutes → then one fresh API call
   - ALL users share the same cache file = API calls minimized
   
   Deploy: Replit / Render / Railway / VPS
============================================================ */

const express = require('express');
const fetch   = require('node-fetch');
const fs      = require('fs');
const path    = require('path');

const app = express();

/* ── CONFIG ── */
const API_KEY      = '0754266c-a45c-4bc5-8318-92f2db9f2a14';
const API_ENDPOINT = `https://api.cricapi.com/v1/currentMatches?apikey=${API_KEY}&offset=0`;
const CACHE_FILE   = path.join(__dirname, 'cache.json');
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

/* ── Serve static frontend files ── */
app.use(express.static(path.join(__dirname, 'public')));

/* ── CORS headers (so your frontend JS can call this) ── */
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  next();
});

/* ══════════════════════════════════════════════
   CACHE HELPERS
══════════════════════════════════════════════ */

/** Read cache.json — returns null if missing or expired */
function readCache() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return null;
    const { savedAt, data } = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    const age = Date.now() - savedAt;
    if (age < CACHE_TTL_MS) {
      console.log(`[Cache] HIT — age: ${Math.round(age / 60000)}m / 30m`);
      return data;
    }
    console.log('[Cache] EXPIRED — fetching fresh data');
    return null;
  } catch (e) {
    console.warn('[Cache] Read error:', e.message);
    return null;
  }
}

/** Write fresh data to cache.json */
function writeCache(data) {
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify({ savedAt: Date.now(), data }, null, 2));
    console.log(`[Cache] SAVED — ${data.length} matches at ${new Date().toLocaleTimeString()}`);
  } catch (e) {
    console.warn('[Cache] Write error:', e.message);
  }
}

/* ══════════════════════════════════════════════
   /api/matches  — main endpoint
   Frontend calls this instead of CricAPI directly
══════════════════════════════════════════════ */
app.get('/api/matches', async (req, res) => {
  /* 1. Try cache first */
  const cached = readCache();
  if (cached) {
    return res.json({ status: 'success', source: 'cache', data: cached });
  }

  /* 2. Cache miss → call CricAPI */
  try {
    console.log('[API] Fetching from CricAPI...');
    const response = await fetch(API_ENDPOINT);
    const json     = await response.json();

    if (json.status !== 'success') {
      throw new Error(json.reason || 'CricAPI returned failure');
    }

    const matches = json.data || [];
    writeCache(matches);

    return res.json({ status: 'success', source: 'live', data: matches });

  } catch (err) {
    console.error('[API] Fetch failed:', err.message);

    /* 3. If API fails but we have stale cache — serve it anyway */
    try {
      if (fs.existsSync(CACHE_FILE)) {
        const { data } = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
        console.log('[Cache] Serving stale cache as fallback');
        return res.json({ status: 'success', source: 'stale', data });
      }
    } catch (_) {}

    /* 4. Total failure */
    return res.status(503).json({ status: 'error', reason: err.message });
  }
});

/* ── /api/cache-status — see cache age (useful for debugging) ── */
app.get('/api/cache-status', (req, res) => {
  try {
    if (!fs.existsSync(CACHE_FILE)) {
      return res.json({ exists: false });
    }
    const { savedAt, data } = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    const ageMs  = Date.now() - savedAt;
    const ageMin = Math.round(ageMs / 60000);
    res.json({
      exists:     true,
      savedAt:    new Date(savedAt).toISOString(),
      ageMinutes: ageMin,
      expiresIn:  `${Math.max(0, 30 - ageMin)} minutes`,
      matchCount: data.length,
      expired:    ageMs >= CACHE_TTL_MS,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* ── /api/clear-cache — force fresh fetch on next request ── */
app.get('/api/clear-cache', (req, res) => {
  try {
    if (fs.existsSync(CACHE_FILE)) fs.unlinkSync(CACHE_FILE);
    res.json({ status: 'ok', message: 'Cache cleared. Next request will fetch live data.' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* ── Start ── */
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🏏 AstraStream server running on port ${PORT}`);
  console.log(`   Frontend : http://localhost:${PORT}`);
  console.log(`   Matches  : http://localhost:${PORT}/api/matches`);
  console.log(`   Status   : http://localhost:${PORT}/api/cache-status\n`);
});
