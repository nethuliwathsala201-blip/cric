/* ============================================================
   ASTRASTREAM CRICKET — app.js
   
   Fetch flow:
   Browser → /api/matches (our server)
            → server checks cache.json
            → if fresh: return cached data  (0 API calls)
            → if expired: fetch CricAPI once, save, return
   
   Result: 100s of users = still only ~48 API calls/day max
============================================================ */

'use strict';

/* ── CONFIG ── */
const CONFIG = {
  MATCHES_URL:  '/api/matches',       // our own server endpoint
  ADSTERRA_URL: 'YOUR_ADSTERRA_URL',  // ← replace with your Adsterra link
  NOTIF_DELAY:  45000,
  REFRESH_MS:   5 * 60 * 1000,       // UI re-checks every 5 min (server handles caching)
};

/* ── STATE ── */
let matchData    = [];
let currentMatch = null;
let DEMO_MODE    = false;

/* ── DOM ── */
const $ = id => document.getElementById(id);
const DOM = {
  apiModal:    $('api-modal'),
  apiInput:    $('api-key-input'),
  launchBtn:   $('launch-btn'),
  demoLink:    $('demo-link'),
  liveCount:   $('live-count'),
  matchGrid:   $('match-grid'),
  refreshBtn:  $('refresh-btn'),
  tickerWrap:  $('ticker-wrap'),
  tickerInner: $('ticker-inner'),
  listView:    $('match-list-view'),
  matchCenter: $('match-center'),
  mcSeries:    $('mc-series'),
  mcTitle:     $('mc-title'),
  mcStatus:    $('mc-status'),
  serverGrid:  $('server-grid'),
  backBtn:     $('back-btn'),
  logoLink:    $('logo-link'),
  socialNotif: $('social-notif'),
  notifInner:  $('notif-inner'),
  notifClose:  $('notif-close'),
  schemaOrg:   $('schema-org'),
};

/* ══════════════════════════════════════════════
   BOOT
══════════════════════════════════════════════ */
DOM.launchBtn.addEventListener('click', startApp);
DOM.demoLink.addEventListener('click', useDemoMode);
DOM.apiInput.addEventListener('keydown', e => { if (e.key === 'Enter') startApp(); });

// No API key needed on frontend anymore — server handles it
// Keep modal only so existing UX flows work; auto-dismiss it
document.addEventListener('DOMContentLoaded', () => {
  // Auto-launch after 300ms so user sees the branded modal briefly
  setTimeout(() => {
    DOM.apiModal.style.display = 'none';
    init();
  }, 300);
});

function startApp() {
  DOM.apiModal.style.display = 'none';
  init();
}

function useDemoMode() {
  DEMO_MODE = true;
  DOM.apiModal.style.display = 'none';
  init();
}

/* ══════════════════════════════════════════════
   INIT
══════════════════════════════════════════════ */
function init() {
  fetchMatches();
  scheduleNotif();
  // Auto-refresh every 5 min — server still caches so no extra API hits
  setInterval(() => { if (!currentMatch) fetchMatches(); }, CONFIG.REFRESH_MS);
}

/* ══════════════════════════════════════════════
   FETCH — calls our server, not CricAPI directly
══════════════════════════════════════════════ */
async function fetchMatches() {
  if (DEMO_MODE) {
    matchData = getDemoData();
    renderMatches();
    return;
  }

  try {
    const res  = await fetch(CONFIG.MATCHES_URL);
    if (!res.ok) throw new Error(`Server error ${res.status}`);
    const json = await res.json();
    if (json.status !== 'success') throw new Error(json.reason || 'Server error');

    matchData = json.data || [];

    // Show cache source in console (useful for debugging)
    console.log(`[AstraStream] Data source: ${json.source} — ${matchData.length} matches`);

    renderMatches();
  } catch (err) {
    console.error('[AstraStream] Fetch failed:', err);
    renderError();
  }
}

/* ══════════════════════════════════════════════
   RENDER MATCHES
══════════════════════════════════════════════ */
function renderMatches() {
  DOM.matchGrid.innerHTML = '';

  if (!matchData.length) {
    DOM.matchGrid.innerHTML = `
      <div class="error-state">
        <div class="error-icon">🏏</div>
        <h3>No Matches Right Now</h3>
        <p>Check back later for upcoming fixtures.</p>
      </div>`;
    return;
  }

  const live = matchData.filter(m => m.matchStarted && !m.matchEnded);
  DOM.liveCount.textContent = `${live.length} LIVE`;

  if (matchData[0]) {
    document.title = `${matchData[0].name || 'Cricket'} Live Stream – AstraStream Cricket`;
  }

  updateSchema(live[0] || matchData[0]);
  buildTicker(matchData);

  matchData.forEach(match => {
    const isLive = match.matchStarted && !match.matchEnded;
    const card   = document.createElement('div');
    card.className = 'match-card' + (isLive ? ' is-live' : '');
    card.innerHTML = `
      <div class="card-top">
        <div class="card-series" title="${esc(match.series || '')}">
          ${esc(match.series || match.matchType || 'International')}
        </div>
        ${isLive
          ? `<div class="live-badge"><span class="blink-dot"></span>LIVE</div>`
          : `<div class="upcoming-badge">${match.matchEnded ? 'COMPLETED' : 'UPCOMING'}</div>`
        }
      </div>
      <div class="card-title">${esc(match.name || 'Match')}</div>
      <div class="teams-row">${buildTeamsHTML(match.teams || [])}</div>
      <div class="card-status">
        <span>${esc((match.status || '').substring(0, 60))}</span>
        <span class="watch-btn">Watch ▶</span>
      </div>`;
    card.addEventListener('click', () => openMatchCenter(match));
    DOM.matchGrid.appendChild(card);
  });
}

/* ══════════════════════════════════════════════
   HELPERS
══════════════════════════════════════════════ */
function buildTeamsHTML(teams) {
  return teams.slice(0, 2).map((t, i) =>
    `<div class="team-flag">🏏</div>
     <div class="team-name">${esc(t)}</div>
     ${i === 0 ? '<div class="vs-sep">vs</div>' : ''}`
  ).join('');
}

function renderError() {
  DOM.matchGrid.innerHTML = `
    <div class="error-state">
      <div class="error-icon">📡</div>
      <h3><span class="pulse-dot"></span>Live Updates Paused — Servers Refreshing</h3>
      <p>Our data servers are refreshing. Live scores will resume shortly.</p>
    </div>`;
}

DOM.refreshBtn.addEventListener('click', () => {
  DOM.refreshBtn.classList.add('spinning');
  setTimeout(() => DOM.refreshBtn.classList.remove('spinning'), 600);
  fetchMatches();
});

function buildTicker(matches) {
  if (!matches.length) return;
  const items = [...matches, ...matches].map(m =>
    `<span class="ticker-item"><span class="ti-dot"></span>${esc(m.name || 'Match')} — ${esc(m.status || 'Upcoming')}</span>`
  ).join('');
  DOM.tickerInner.innerHTML = items;
  DOM.tickerWrap.style.display = 'block';
}

/* ══════════════════════════════════════════════
   MATCH CENTER
══════════════════════════════════════════════ */
function openMatchCenter(match) {
  currentMatch = match;
  DOM.mcSeries.textContent = match.series || match.matchType || 'Cricket';
  DOM.mcTitle.textContent  = match.name   || 'Match';
  DOM.mcStatus.textContent = match.status || '';
  document.title = `${match.name || 'Match'} Live Stream – AstraStream Cricket`;
  buildServerButtons();
  showView('center');
}

function buildServerButtons() {
  DOM.serverGrid.innerHTML = '';
  const servers = [
    { label: 'HD Stream 1', icon: '🔴', quality: 'HD 1080p' },
    { label: 'HD Stream 2', icon: '🟠', quality: 'HD 720p'  },
    { label: 'SD Stream',   icon: '🟡', quality: 'SD 480p'  },
    { label: 'Backup 1',    icon: '🟢', quality: 'HD 720p'  },
    { label: 'Backup 2',    icon: '🔵', quality: 'SD 360p'  },
  ];
  servers.forEach((s, i) => {
    const card = document.createElement('div');
    card.className = 'server-card';
    card.innerHTML = `
      <div class="server-num">Server ${i + 1}</div>
      <button class="server-btn" data-index="${i}">${s.icon} ${s.label}</button>
      <div class="server-trust">Opens in a new tab on our secure stream server</div>
      <div class="server-quality">${s.quality}</div>`;
    card.querySelector('.server-btn').addEventListener('click', () => serverClick(i));
    DOM.serverGrid.appendChild(card);
  });
}

function serverClick(index) {
  const url = CONFIG.ADSTERRA_URL;
  if (url && url !== 'YOUR_ADSTERRA_URL') {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else {
    alert('⚠️ Stream URL not configured.\nOpen app.js and set CONFIG.ADSTERRA_URL.');
  }
}

function showView(view) {
  if (view === 'center') {
    DOM.listView.style.display    = 'none';
    DOM.matchCenter.style.display = 'block';
  } else {
    DOM.matchCenter.style.display = 'none';
    DOM.listView.style.display    = 'block';
    document.title = 'AstraStream Cricket – Free Live Cricket Streaming';
    currentMatch   = null;
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

DOM.backBtn.addEventListener('click',  () => showView('list'));
DOM.logoLink.addEventListener('click', e => { e.preventDefault(); showView('list'); });

/* ══════════════════════════════════════════════
   SCHEMA.ORG
══════════════════════════════════════════════ */
function updateSchema(match) {
  if (!match) return;
  DOM.schemaOrg.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type':    'SportsEvent',
    'name':     match.name || 'Cricket Match',
    'description': match.status || 'Live cricket on AstraStream',
    'sport':    'Cricket',
    'organizer': { '@type': 'Organization', 'name': match.series || 'Cricket Board' },
    'location':  { '@type': 'Place', 'name': match.venue || 'Cricket Stadium' },
    'competitor': (match.teams || []).map(t => ({ '@type': 'SportsTeam', 'name': t })),
  }, null, 2);
}

/* ══════════════════════════════════════════════
   SOCIAL NOTIFICATION
══════════════════════════════════════════════ */
function scheduleNotif() {
  setTimeout(() => { DOM.socialNotif.style.display = 'block'; }, CONFIG.NOTIF_DELAY);
}
DOM.notifInner.addEventListener('click', () => {
  if (CONFIG.ADSTERRA_URL !== 'YOUR_ADSTERRA_URL') {
    window.open(CONFIG.ADSTERRA_URL, '_blank', 'noopener,noreferrer');
  }
  DOM.socialNotif.style.display = 'none';
});
DOM.notifClose.addEventListener('click', e => {
  e.stopPropagation();
  DOM.socialNotif.style.display = 'none';
});

/* ══════════════════════════════════════════════
   DEMO DATA
══════════════════════════════════════════════ */
function getDemoData() {
  return [
    { id:'d1', name:'Mumbai Indians vs Chennai Super Kings', series:'IPL 2026', matchType:'T20', status:'MI: 186/4 (18.2 ov)', teams:['Mumbai Indians','Chennai Super Kings'], matchStarted:true, matchEnded:false },
    { id:'d2', name:'India vs England – 2nd ODI', series:'India tour of England 2026', matchType:'ODI', status:'ENG: 245/7 (45 ov)', teams:['India','England'], matchStarted:true, matchEnded:false },
    { id:'d3', name:'RCB vs KKR', series:'IPL 2026', matchType:'T20', status:'KKR won by 14 runs', teams:['Royal Challengers Bengaluru','Kolkata Knight Riders'], matchStarted:true, matchEnded:true },
    { id:'d4', name:'Australia vs Pakistan – T20', series:'T20 Tri-Series 2026', matchType:'T20', status:'Match starts in 2 hours', teams:['Australia','Pakistan'], matchStarted:false, matchEnded:false },
    { id:'d5', name:'SRH vs DC', series:'IPL 2026', matchType:'T20', status:'SRH: 201/6 (20 ov) – DC chasing', teams:['Sunrisers Hyderabad','Delhi Capitals'], matchStarted:true, matchEnded:false },
  ];
}

/* ── UTILITY ── */
function esc(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
