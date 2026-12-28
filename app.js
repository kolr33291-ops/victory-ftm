/* Victory FTM — Client-Side Web App Logic */
(() => {
  'use strict';

  const STORAGE_KEY = 'victory_ftm_state_v1';
  const UNLOCK_KEY = 'victory_ftm_unlocked_v1';
  const THEME_KEY = 'victory_ftm_theme_v1';
  const DEFAULT_PIN = '2026';

  /* ---------- Utilities ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const esc = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const formatINR = (val) => `₹${Math.max(0, Math.round(Number(val) || 0))}`;

  const toast = (msg, type = 'info') => {
    const region = $('#toast-region');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    region.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2800);
  };

  /* Compress uploaded image to data URL so localStorage stays lightweight */
  const compressImageFile = (file, maxW = 900, quality = 0.8) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  /* ---------- Demo QR Generator (Clearly labeled DEMO) ---------- */
  const createDemoQrDataUrl = (upiId = 'victoryftm@upi', payee = 'Victory FTM') => {
    const size = 360;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    const grid = 21;
    const pad = 28;
    const cell = (size - pad * 2) / grid;

    // Draw deterministic finder patterns + decorative QR matrix
    const drawFinder = (gx, gy) => {
      ctx.fillStyle = '#08124a';
      ctx.fillRect(pad + gx * cell, pad + gy * cell, 7 * cell, 7 * cell);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pad + (gx + 1) * cell, pad + (gy + 1) * cell, 5 * cell, 5 * cell);
      ctx.fillStyle = '#08124a';
      ctx.fillRect(pad + (gx + 2) * cell, pad + (gy + 2) * cell, 3 * cell, 3 * cell);
    };

    drawFinder(0, 0);
    drawFinder(grid - 7, 0);
    drawFinder(0, grid - 7);

    let seed = 4219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    ctx.fillStyle = '#08124a';
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= grid - 8;
        const inBotLeft = r >= grid - 8 && c < 8;
        if (inTopLeft || inTopRight || inBotLeft) continue;
        if (rand() > 0.48) {
          ctx.fillRect(pad + c * cell, pad + r * cell, cell - 0.6, cell - 0.6);
        }
      }
    }

    // Center badge clearly noting demo QR
    ctx.fillStyle = '#e5243b';
    ctx.fillRect(size / 2 - 74, size / 2 - 22, 148, 44);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(size / 2 - 74, size / 2 - 22, 148, 44);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DEMO QR ONLY', size / 2, size / 2 - 6);
    ctx.font = '600 10px sans-serif';
    ctx.fillText('REPLACE IN ADMIN', size / 2, size / 2 + 10);

    // Bottom text
    ctx.fillStyle = '#08124a';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(upiId.slice(0, 26), size / 2, size - 10);
    return canvas.toDataURL('image/png');
  };

  /* ---------- Realistic Football Fantasy Pitch Screenshot Generator ---------- */
  const createPitchScreenshot = ({ match, league, contest, credits, teamAColor, teamBColor, rows, captain, viceCaptain, sport = 'Football' }) => {
    const w = 540;
    const h = 760;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Top bar (fantasy app style)
    ctx.fillStyle = '#08124a';
    ctx.fillRect(0, 0, w, 86);
    ctx.fillStyle = '#e5243b';
    ctx.fillRect(0, 82, w, 4);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(match, 22, 36);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 13px sans-serif';
    ctx.fillText(`${league}  •  ${contest}`, 22, 60);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#f5b942';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('VICTORY FTM', w - 22, 32);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 12px sans-serif';
    ctx.fillText(`CR: ${credits}  •  11 PLAYERS`, w - 22, 58);

    // Pitch stripes
    const pitchY = 86;
    const pitchH = h - pitchY - 46;
    const stripes = 10;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0
        ? (sport === 'Cricket' ? '#1f7a3e' : '#146c38')
        : (sport === 'Cricket' ? '#258c48' : '#197f43');
      ctx.fillRect(0, pitchY + (pitchH / stripes) * i, w, pitchH / stripes + 1);
    }

    // Pitch markings
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(18, pitchY + 18, w - 36, pitchH - 36);

    if (sport === 'Cricket') {
      // Cricket center strip
      ctx.fillStyle = 'rgba(222, 198, 150, 0.35)';
      ctx.fillRect(w / 2 - 22, pitchY + pitchH / 2 - 75, 44, 150);
      ctx.beginPath();
      ctx.ellipse(w / 2, pitchY + pitchH / 2, w / 2 - 58, pitchH / 2 - 70, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Football markings
      const midY = pitchY + pitchH / 2;
      ctx.beginPath();
      ctx.moveTo(18, midY);
      ctx.lineTo(w - 18, midY);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, midY, 64, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeRect(w / 2 - 115, pitchY + 18, 230, 86);
      ctx.strokeRect(w / 2 - 115, pitchY + pitchH - 104, 230, 86);
    }

    // Draw player rows
    const rowStep = (pitchH - 64) / rows.length;
    rows.forEach((row, rIdx) => {
      const y = pitchY + 56 + rowStep * rIdx + rowStep * 0.4;
      // Section label
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(row.label.toUpperCase(), w / 2, y - 34);

      const count = row.players.length;
      const gap = (w - 64) / (count + 1);
      row.players.forEach((p, idx) => {
        const x = 32 + gap * (idx + 1);
        const jerseyColor = p.t === 'A' ? teamAColor : teamBColor;

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(x, y + 18, 20, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        // Jersey circle
        ctx.fillStyle = jerseyColor;
        ctx.beginPath();
        ctx.arc(x, y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Initials
        ctx.fillStyle = jerseyColor === '#f8fafc' ? '#08124a' : '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.n.slice(0, 2).toUpperCase(), x, y + 1);

        // C / VC Badge
        if (p.n === captain || p.n === viceCaptain) {
          const isC = p.n === captain;
          ctx.fillStyle = isC ? '#f5b942' : '#08124a';
          ctx.beginPath();
          ctx.arc(x + 17, y - 16, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = isC ? '#1f1400' : '#ffffff';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText(isC ? 'C' : 'VC', x + 17, y - 15.5);
        }

        // Player name pill
        const pillW = Math.min(112, Math.max(76, p.n.length * 7.8 + 16));
        ctx.fillStyle = p.t === 'A' ? '#08124a' : '#ffffff';
        ctx.fillRect(x - pillW / 2, y + 20, pillW, 20);
        ctx.fillStyle = p.t === 'A' ? '#ffffff' : '#08124a';
        ctx.font = 'bold 11.5px sans-serif';
        ctx.fillText(p.n, x, y + 30.5);

        // Credit tag
        ctx.fillStyle = 'rgba(0,0,0,0.68)';
        ctx.fillRect(x - 24, y + 41, 48, 14);
        ctx.fillStyle = '#fde68a';
        ctx.font = '600 9.5px sans-serif';
        ctx.fillText(`${p.c} Cr`, x, y + 48.5);
      });
    });

    // Bottom footer bar
    ctx.fillStyle = '#060d35';
    ctx.fillRect(0, h - 46, w, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`C: ${captain} (2x)   •   VC: ${viceCaptain} (1.5x)`, 20, h - 22);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f5b942';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('SAMPLE LINEUP', w - 20, h - 22);

    return canvas.toDataURL('image/jpeg', 0.84);
  };

  /* ---------- Seed Default State ---------- */
  const buildDefaultState = () => {
    const sampleTeams = [
      {
        id: 'tm-ars-che',
        match: 'ARS vs CHE',
        league: 'Premier League',
        sport: 'Football',
        contest: 'H2H / SL',
        tier: 'prime',
        price: 79,
        kickoff: 'Today, 9:00 PM IST',
        note: 'High-conviction H2H screenshot. Final XI verified before kickoff.',
        image: createPitchScreenshot({
          match: 'ARS vs CHE', league: 'Premier League', contest: 'H2H / SL', credits: '99.5',
          teamAColor: '#e5243b', teamBColor: '#1d4ed8', captain: 'Saka', viceCaptain: 'Palmer',
          rows: [
            { label: 'Goalkeeper', players: [{ n: 'Raya', t: 'A', c: '8.5' }] },
            { label: 'Defenders', players: [{ n: 'Saliba', t: 'A', c: '8.5' }, { n: 'Gabriel', t: 'A', c: '8.5' }, { n: 'Cucurella', t: 'B', c: '8.0' }] },
            { label: 'Midfielders', players: [{ n: 'Saka', t: 'A', c: '10.0' }, { n: 'Odegaard', t: 'A', c: '9.5' }, { n: 'Palmer', t: 'B', c: '10.0' }, { n: 'Enzo', t: 'B', c: '8.5' }] },
            { label: 'Forwards', players: [{ n: 'Havertz', t: 'A', c: '9.0' }, { n: 'Jackson', t: 'B', c: '9.0' }, { n: 'Trossard', t: 'A', c: '8.5' }] },
          ]
        }),
        createdAt: Date.now() - 500000
      },
      {
        id: 'tm-rma-bar',
        match: 'RMA vs BAR',
        league: 'La Liga',
        sport: 'Football',
        contest: 'Mega GL',
        tier: 'prime',
        price: 149,
        kickoff: 'Today, 11:30 PM IST',
        note: 'El Clasico Grand League differential combo screenshot with risky VC.',
        image: createPitchScreenshot({
          match: 'RMA vs BAR', league: 'La Liga', contest: 'Mega GL', credits: '99.0',
          teamAColor: '#f8fafc', teamBColor: '#a21caf', captain: 'Mbappe', viceCaptain: 'Yamal',
          rows: [
            { label: 'Goalkeeper', players: [{ n: 'Courtois', t: 'A', c: '8.5' }] },
            { label: 'Defenders', players: [{ n: 'Rudiger', t: 'A', c: '8.5' }, { n: 'Kounde', t: 'B', c: '8.5' }, { n: 'Balde', t: 'B', c: '8.0' }] },
            { label: 'Midfielders', players: [{ n: 'Bellingham', t: 'A', c: '9.5' }, { n: 'Valverde', t: 'A', c: '9.0' }, { n: 'Pedri', t: 'B', c: '9.0' }, { n: 'Raphinha', t: 'B', c: '9.5' }] },
            { label: 'Forwards', players: [{ n: 'Mbappe', t: 'A', c: '10.5' }, { n: 'Yamal', t: 'B', c: '9.5' }, { n: 'Vini Jr', t: 'A', c: '10.0' }] },
          ]
        }),
        createdAt: Date.now() - 400000
      },
      {
        id: 'tm-mci-liv',
        match: 'MCI vs LIV',
        league: 'Premier League',
        sport: 'Football',
        contest: 'Small League',
        tier: 'free',
        price: 0,
        kickoff: 'Tomorrow, 7:30 PM IST',
        note: 'Free sample screenshot so you can preview Victory FTM HD quality.',
        image: createPitchScreenshot({
          match: 'MCI vs LIV', league: 'Premier League', contest: 'Small League', credits: '99.5',
          teamAColor: '#0ea5e9', teamBColor: '#dc2626', captain: 'Haaland', viceCaptain: 'Salah',
          rows: [
            { label: 'Goalkeeper', players: [{ n: 'Alisson', t: 'B', c: '8.5' }] },
            { label: 'Defenders', players: [{ n: 'Gvardiol', t: 'A', c: '8.5' }, { n: 'Van Dijk', t: 'B', c: '9.0' }, { n: 'Arnold', t: 'B', c: '9.0' }] },
            { label: 'Midfielders', players: [{ n: 'De Bruyne', t: 'A', c: '9.5' }, { n: 'Foden', t: 'A', c: '9.0' }, { n: 'Salah', t: 'B', c: '10.5' }, { n: 'MacAllist', t: 'B', c: '8.5' }] },
            { label: 'Forwards', players: [{ n: 'Haaland', t: 'A', c: '10.5' }, { n: 'Diaz', t: 'B', c: '9.0' }, { n: 'Doku', t: 'A', c: '8.0' }] },
          ]
        }),
        createdAt: Date.now() - 300000
      },
      {
        id: 'tm-bay-dor',
        match: 'BAY vs DOR',
        league: 'Bundesliga',
        sport: 'Football',
        contest: 'Grand League',
        tier: 'prime',
        price: 99,
        kickoff: 'Tomorrow, 10:00 PM IST',
        note: 'Prime attacking 3-4-3 setup focused on shots-on-target & key passes.',
        image: createPitchScreenshot({
          match: 'BAY vs DOR', league: 'Bundesliga', contest: 'Grand League', credits: '98.5',
          teamAColor: '#be123c', teamBColor: '#eab308', captain: 'Kane', viceCaptain: 'Musiala',
          rows: [
            { label: 'Goalkeeper', players: [{ n: 'Kobel', t: 'B', c: '8.5' }] },
            { label: 'Defenders', players: [{ n: 'Davies', t: 'A', c: '8.5' }, { n: 'Upamecano', t: 'A', c: '8.0' }, { n: 'Schlott', t: 'B', c: '8.5' }] },
            { label: 'Midfielders', players: [{ n: 'Musiala', t: 'A', c: '9.5' }, { n: 'Kimmich', t: 'A', c: '9.0' }, { n: 'Olise', t: 'A', c: '9.0' }, { n: 'Brandt', t: 'B', c: '8.5' }] },
            { label: 'Forwards', players: [{ n: 'Kane', t: 'A', c: '10.5' }, { n: 'Guirassy', t: 'B', c: '9.0' }, { n: 'Adeyemi', t: 'B', c: '8.5' }] },
          ]
        }),
        createdAt: Date.now() - 200000
      },
      {
        id: 'tm-mb-eb',
        match: 'MBSG vs EBFC',
        league: 'ISL India',
        sport: 'Football',
        contest: 'H2H / SL',
        tier: 'prime',
        price: 49,
        kickoff: 'Sunday, 7:30 PM IST',
        note: 'Kolkata Derby budget Prime team. Safe C/VC for 3-member leagues.',
        image: createPitchScreenshot({
          match: 'MBSG vs EBFC', league: 'ISL India', contest: 'H2H / SL', credits: '99.0',
          teamAColor: '#0f766e', teamBColor: '#dc2626', captain: 'Petratos', viceCaptain: 'Cumming',
          rows: [
            { label: 'Goalkeeper', players: [{ n: 'Kaith', t: 'A', c: '8.5' }] },
            { label: 'Defenders', players: [{ n: 'Bose', t: 'A', c: '8.5' }, { n: 'Aldred', t: 'A', c: '8.0' }, { n: 'Hijazi', t: 'B', c: '8.5' }] },
            { label: 'Midfielders', players: [{ n: 'Petratos', t: 'A', c: '10.0' }, { n: 'Colaco', t: 'A', c: '9.0' }, { n: 'Madih', t: 'B', c: '8.5' }, { n: 'Thapa', t: 'A', c: '8.5' }] },
            { label: 'Forwards', players: [{ n: 'Cumming', t: 'A', c: '9.5' }, { n: 'Diamant', t: 'B', c: '9.0' }, { n: 'Maclar', t: 'A', c: '9.0' }] },
          ]
        }),
        createdAt: Date.now() - 100000
      },
      {
        id: 'tm-ind-aus',
        match: 'IND vs AUS',
        league: 'T20 Series',
        sport: 'Cricket',
        contest: 'H2H / SL',
        tier: 'free',
        price: 0,
        kickoff: 'Sunday, 7:00 PM IST',
        note: 'Bonus free Cricket preview screenshot. Admin can post Cricket or Football!',
        image: createPitchScreenshot({
          match: 'IND vs AUS', league: 'T20 Series', contest: 'H2H / SL', credits: '99.5', sport: 'Cricket',
          teamAColor: '#1d4ed8', teamBColor: '#eab308', captain: 'Hardik', viceCaptain: 'Head',
          rows: [
            { label: 'Wicket-Keeper', players: [{ n: 'Samson', t: 'A', c: '8.5' }] },
            { label: 'Batters', players: [{ n: 'SKY', t: 'A', c: '9.5' }, { n: 'Head', t: 'B', c: '9.5' }, { n: 'Tilak', t: 'A', c: '8.5' }] },
            { label: 'All-Rounders', players: [{ n: 'Hardik', t: 'A', c: '9.5' }, { n: 'Axar', t: 'A', c: '8.5' }, { n: 'Maxwell', t: 'B', c: '9.0' }, { n: 'Marsh', t: 'B', c: '8.5' }] },
            { label: 'Bowlers', players: [{ n: 'Bumrah', t: 'A', c: '9.5' }, { n: 'Arshdeep', t: 'A', c: '8.5' }, { n: 'Hazlewood', t: 'B', c: '8.5' }] },
          ]
        }),
        createdAt: Date.now() - 50000
      }
    ];

    return {
      teams: sampleTeams,
      requests: [],
      settings: {
        upiId: 'victoryftm@upi',
        payeeName: 'Victory FTM Official',
        defaultPrice: 99,
        passPrice: 299,
        passTitle: 'Victory FTM Weekly Prime Pass',
        whatsapp: '919876543210',
        telegram: 'https://t.me/victoryftm',
        notice: 'New Prime Football Team Screenshots uploaded 30 mins before kickoff. Instant QR payment & verification.',
        adminPin: DEFAULT_PIN,
        qrImage: '' // empty => show demo QR
      }
    };
  };

  /* ---------- State Load / Save ---------- */
  const loadState = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return buildDefaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.teams) || !parsed.settings) {
        return buildDefaultState();
      }
      return parsed;
    } catch {
      return buildDefaultState();
    }
  };

  const saveState = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      toast('Storage full! Try deleting old screenshots or compressing images.', 'error');
      return false;
    }
  };

  const loadUnlocked = () => {
    try {
      return JSON.parse(localStorage.getItem(UNLOCK_KEY) || '[]');
    } catch {
      return [];
    }
  };

  const saveUnlocked = () => {
    try {
      localStorage.setItem(UNLOCK_KEY, JSON.stringify(unlockedIds));
    } catch {}
  };

  let state = loadState();
  let unlockedIds = loadUnlocked();
  let cloudPendingTargets = [];
  let activeFilter = 'all';
  let searchQuery = '';
  let adminAuthenticated = false;
  let currentPayTarget = null; // { type: 'team'|'pass', teamId?, title, meta, amount }
  let pendingTeamImage = '';
  let pendingProofImage = '';
  let lightboxCurrentUrl = '';
  let lightboxCurrentName = '';

  const cloud = () => window.VictoryCloud || null;
  const isCloudMode = () => !!(cloud() && cloud().isConfigured());

  const syncFromCloud = async (silent = false) => {
    if (!isCloudMode()) return;
    try {
      const data = await cloud().fetchPublicData();
      state.teams = data.teams;
      state.settings = { ...state.settings, ...data.settings };
      unlockedIds = data.unlockedIds || [];
      cloudPendingTargets = data.pendingTargets || [];
      if (adminAuthenticated && cloud().isAdminSignedIn()) {
        try { state.requests = await cloud().fetchRequests(); } catch {}
      }
      renderAll();
      if (!silent) toast('Synced live from Supabase!', 'success');
    } catch (err) {
      if (!silent) toast('Cloud sync error: ' + err.message, 'error');
    }
  };

  const isTeamUnlocked = (team) => team.tier === 'free' || unlockedIds.includes(team.id) || unlockedIds.includes('PASS_ALL');

  const hasPendingRequest = (teamId) => isCloudMode()
   tchScreenshot({
 match: 'RMA vs BAR', league: 'La Liga', contest: 'Mega GL', credits: '99.0',
 teamAColor: '#f8fafc', teamBColor: '#a21caf', captain: 'Mbappe', viceCaptain: 'Yamal',
 rows: [
 { label: 'Goalkeeper', players: [{ n: 'Courtois', t: 'A', c: '8.5' }] },
 { label: 'Defenders', players: [{ n: 'Rudiger', t: 'A', c: '8.5' }, { n: 'Kounde', t: 'B', c: '8.5' }, { n: 'Balde', t: 'B', c: '8.0' }] },
 { label: 'Midfielders', players: [{ n: 'Bellingham', t: 'A', c: '9.5' }, { n: 'Valverde', t: 'A', c: '9.0' }, { n: 'Pedri', t: 'B', c: '9.0' }, { n: 'Raphinha', t: 'B', c: '9.5' }] },
 { label: 'Forwards', players: [{ n: 'Mbappe', t: 'A', c: '10.5' }, { n: 'Yamal', t: 'B', c: '9.5' }, { n: 'Vini Jr', t: 'A', c: '10.0' }] },
 ]
 }),
 createdAt: Date.now() - 400000
 },
 {
 id: 'tm-mci-liv',
 match: 'MCI vs LIV',
 league: 'Premier League',
 sport: 'Football',
 contest: 'Small League',
 tier: 'free',
 price: 0,
 kickoff: 'Tomorrow, 7:30 PM IST',
 note: 'Free sample screenshot so you can preview Victory FTM HD quality.',
 image: createPitchScreenshot({
 match: 'MCI vs LIV', league: 'Premier League', contest: 'Small League', credits: '99.5',
 teamAColor: '#0ea5e9', teamBColor: '#dc2626', captain: 'Haaland', viceCaptain: 'Salah',
 rows: [
 { label: 'Goalkeeper', players: [{ n: 'Alisson', t: 'B', c: '8.5' }] },
 { label: 'Defenders', players: [{ n: 'Gvardiol', t: 'A', c: '8.5' }, { n: 'Van Dijk', t: 'B', c: '9.0' }, { n: 'Arnold', t: 'B', c: '9.0' }] },
 { label: 'Midfielders', players: [{ n: 'De Bruyne', t: 'A', c: '9.5' }, { n: 'Foden', t: 'A', c: '9.0' }, { n: 'Salah', t: 'B', c: '10.5' }, { n: 'MacAllist', t: 'B', c: '8.5' }] },
 { label: 'Forwards', players: [{ n: 'Haaland', t: 'A', c: '10.5' }, { n: 'Diaz', t: 'B', c: '9.0' }, { n: 'Doku', t: 'A', c: '8.0' }] },
 ]
 }),
 createdAt: Date.now() - 300000
 },
 {
 id: 'tm-bay-dor',
 match: 'BAY vs DOR',
 league: 'Bundesliga',
 sport: 'Football',
 contest: 'Grand League',
 tier: 'prime',
 price: 99,
 kickoff: 'Tomorrow, 10:00 PM IST',
 note: 'Prime attacking 3-4-3 setup focused on shots-on-target & key passes.',
 image: createPitchScreenshot({
 match: 'BAY vs DOR', league: 'Bundesliga', contest: 'Grand League', credits: '98.5',
 teamAColor: '#be123c', teamBColor: '#eab308', captain: 'Kane', viceCaptain: 'Musiala',
 rows: [
 { label: 'Goalkeeper', players: [{ n: 'Kobel', t: 'B', c: '8.5' }] },
 { label: 'Defenders', players: [{ n: 'Davies', t: 'A', c: '8.5' }, { n: 'Upamecano', t: 'A', c: '8.0' }, { n: 'Schlott', t: 'B', c: '8.5' }] },
 { label: 'Midfielders', players: [{ n: 'Musiala', t: 'A', c: '9.5' }, { n: 'Kimmich', t: 'A', c: '9.0' }, { n: 'Olise', t: 'A', c: '9.0' }, { n: 'Brandt', t: 'B', c: '8.5' }] },
 { label: 'Forwards', players: [{ n: 'Kane', t: 'A', c: '10.5' }, { n: 'Guirassy', t: 'B', c: '9.0' }, { n: 'Adeyemi', t: 'B', c: '8.5' }] },
 ]
 }),
 createdAt: Date.now() - 200000
 },
 {
 id: 'tm-mb-eb',
 match: 'MBSG vs EBFC',
 league: 'ISL India',
 sport: 'Football',
 contest: 'H2H / SL',
 tier: 'prime',
 price: 49,
 kickoff: 'Sunday, 7:30 PM IST',
 note: 'Kolkata Derby budget Prime team. Safe C/VC for 3-member leagues.',
 image: createPitchScreenshot({
 match: 'MBSG vs EBFC', league: 'ISL India', contest: 'H2H / SL', credits: '99.0',
 teamAColor: '#0f766e', teamBColor: '#dc2626', captain: 'Petratos', viceCaptain: 'Cumming',
 rows: [
 { label: 'Goalkeeper', players: [{ n: 'Kaith', t: 'A', c: '8.5' }] },
 { label: 'Defenders', players: [{ n: 'Bose', t: 'A', c: '8.5' }, { n: 'Aldred', t: 'A', c: '8.0' }, { n: 'Hijazi', t: 'B', c: '8.5' }] },
 { label: 'Midfielders', players: [{ n: 'Petratos', t: 'A', c: '10.0' }, { n: 'Colaco', t: 'A', c: '9.0' }, { n: 'Madih', t: 'B', c: '8.5' }, { n: 'Thapa', t: 'A', c: '8.5' }] },
 { label: 'Forwards', players: [{ n: 'Cumming', t: 'A', c: '9.5' }, { n: 'Diamant', t: 'B', c: '9.0' }, { n: 'Maclar', t: 'A', c: '9.0' }] },
 ]
 }),
 createdAt: Date.now() - 100000
 },
 {
 id: 'tm-ind-aus',
 match: 'IND vs AUS',
 league: 'T20 Series',
 sport: 'Cricket',
 contest: 'H2H / SL',
 tier: 'free',
 price: 0,
 kickoff: 'Sunday, 7:00 PM IST',
 note: 'Bonus free Cricket preview screenshot. Admin can post Cricket or Football!',
 image: createPitchScreenshot({
 match: 'IND vs AUS', league: 'T20 Series', contest: 'H2H / SL', credits: '99.5', sport: 'Cricket',
 teamAColor: '#1d4ed8', teamBColor: '#eab308', captain: 'Hardik', viceCaptain: 'Head',
 rows: [
 { label: 'Wicket-Keeper', players: [{ n: 'Samson', t: 'A', c: '8.5' }] },
 { label: 'Batters', players: [{ n: 'SKY', t: 'A', c: '9.5' }, { n: 'Head', t: 'B', c: '9.5' }, { n: 'Tilak', t: 'A', c: '8.5' }] },
 { label: 'All-Rounders', players: [{ n: 'Hardik', t: 'A', c: '9.5' }, { n: 'Axar', t: 'A', c: '8.5' }, { n: 'Maxwell', t: 'B', c: '9.0' }, { n: 'Marsh', t: 'B', c: '8.5' }] },
 { label: 'Bowlers', players: [{ n: 'Bumrah', t: 'A', c: '9.5' }, { n: 'Arshdeep', t: 'A', c: '8.5' }, { n: 'Hazlewood', t: 'B', c: '8.5' }] },
 ]
 }),
 createdAt: Date.now() - 50000
 }
 ];

 return {
 teams: sampleTeams,
 requests: [],
 settings: {
 upiId: 'victoryftm@upi',
 payeeName: 'Victory FTM Official',
 defaultPrice: 99,
 passPrice: 299,
 passTitle: 'Victory FTM Weekly Prime Pass',
 whatsapp: '919876543210',
 telegram: 'https://t.me/victoryftm',
 notice: 'New Prime Football Team Screenshots uploaded 30 mins before kickoff. Instant QR payment & verification.',
 adminPin: DEFAULT_PIN,
 qrImage: '' // empty => show demo QR
 }
 };
 };

 /* ---------- State Load / Save ---------- */
 const loadState = () => {
 try {
 const raw = localStorage.getItem(STORAGE_KEY);
 if (!raw) return buildDefaultState();
 const parsed = JSON.parse(raw);
 if (!parsed || !Array.isArray(parsed.teams) || !parsed.settings) {
 return buildDefaultState();
 }
 return parsed;
 } catch {
 return buildDefaultState();
 }
 };

 const saveState = () => {
 try {
 localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
 return true;
 } catch (e) {
 toast('Storage full! Try deleting old screenshots or compressing images.', 'error');
 return false;
 }
 };

 const loadUnlocked = () => {
 try {
 return JSON.parse(localStorage.getItem(UNLOCK_KEY) || '[]');
 } catch {
 return [];
 }
 };

 const saveUnlocked = () => {
 try {
 localStorage.setItem(UNLOCK_KEY, JSON.stringify(unlockedIds));
 } catch {}
 };

 let state = loadState();
 let unlockedIds = loadUnlocked();
 let cloudPendingTargets = [];
 let activeFilter = 'all';
 let searchQuery = '';
 let adminAuthenticated = false;
 let currentPayTarget = null; // { type: 'team'|'pass', teamId?, title, meta, amount }
 let pendingTeamImage = '';
 let pendingProofImage = '';
 let lightboxCurrentUrl = '';
 let lightboxCurrentName = '';

 const cloud = () => window.VictoryCloud || null;
 const isCloudMode = () => !!(cloud() && cloud().isConfigured());

 const syncFromCloud = async (silent = false) => {
 if (!isCloudMode()) return;
 try {
 const data = await cloud().fetchPublicData();
 state.teams = data.teams;
 state.settings = { ...state.settings, ...data.settings };
 unlockedIds = data.unlockedIds || [];
 cloudPendingTargets = data.pendingTargets || [];
 if (adminAuthenticated && cloud().isAdminSignedIn()) {
 try { state.requests = await cloud().fetchRequests(); } catch {}
 }
 renderAll();
 if (!silent) toast('Synced live from Supabase!', 'success');
 } catch (err) {
 if (!silent) toast('Cloud sync error: ' + err.message, 'error');
 }
 };

 const isTeamUnlocked = (team) => team.tier === 'free' || unlockedIds.includes(team.id) || unlockedIds.includes('PASS_ALL');

 const hasPendingRequest = (teamId) => isCloudMode()yColor;
        ctx.beginPath();
        ctx.arc(x, y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Initials
        ctx.fillStyle = jerseyColor === '#f8fafc' ? '#08124a' : '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.n.slice(0, 2).toUpperCase(), x, y + 1);

        // C / VC Badge
        if (p.n === captain || p.n === viceCaptain) {
          const isC = p.n === captain;
          ctx.fillStyle = isC ? '#f5b942' : '#08124a';
          ctx.beginPath();
          ctx.arc(x + 17, y - 16, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = isC ? '#1f1400' : '#ffffff';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText(isC ? 'C' : 'VC', x + 17, y - 15.5);
        }

        // Player name pill
        const pillW = Math.min(112, Math.max(76, p.n.length * 7.8 + 16));
        ctx.fillStyle = p.t === 'A' ? '#08124a' : '#ffffff';
        ctx.fillRect(x - pillW / 2, y + 20, pillW, 20);
        ctx.fillStyle = p.t === 'A' ? '#ffffff' : '#08124a';
        ctx.font = 'bold 11.5px sans-serif';
        ctx.fillText(p.n, x, y + 30.5);

        // Credit tag
        ctx.fillStyle = 'rgba(0,0,0,0.68)';
        ctx.fillRect(x - 24, y + 41, 48, 14);
        ctx.fillStyle = '#fde68a';
        ctx.font = '600 9.5px sans-serif';
        ctx.fillText(`${p.c} Cr`, x, y + 48.5);
      });
    });

    // Bottom footer bar
    ctx.fillStyle = '#060d35';
    ctx.fillRect(0, h - 46, w, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`C: ${captain} (2x)   •   VC: ${viceCaptain} (1.5x)`, 20, h - 22);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f5b942';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('SAMPLE LINEUP', w - 20, h - 22);

    return canvas.toDataURL('image/jpeg', 0.84);
  };

  /* ---------- Seed Default State ---------- */
  const buildDefaultState = () => {
    const sampleTeams = [
      {
        id: 'tm-ars-che',
        match: 'ARS vs CHE',
        league: 'Premier League',
        sport: 'Football',
        contest: 'H2H / SL',
        tier: 'prime',
        price: 79,
        kickoff: 'Today, 9:00 PM IST',
tchScreenshot({
 match: 'RMA vs BAR', league: 'La Liga', contest: 'Mega GL', credits: '99.0',
 teamAColor: '#f8fafc', teamBColor: '#a21caf', captain: 'Mbappe', viceCaptain: 'Yamal',
 rows: [
 { label: 'Goalkeeper', players: [{ n: 'Courtois', t: 'A', c: '8.5' }] },
 { label: 'Defenders', players: [{ n: 'Rudiger', t: 'A', c: '8.5' }, { n: 'Kounde', t: 'B', c: '8.5' }, { n: 'Balde', t: 'B', c: '8.0' }] },
 { label: 'Midfielders', players: [{ n: 'Bellingham', t: 'A', c: '9.5' }, { n: 'Valverde', t: 'A', c: '9.0' }, { n: 'Pedri', t: 'B', c: '9.0' }, { n: 'Raphinha', t: 'B', c: '9.5' }] },
 { label: 'Forwards', players: [{ n: 'Mbappe', t: 'A', c: '10.5' }, { n: 'Yamal', t: 'B', c: '9.5' }, { n: 'Vini Jr', t: 'A', c: '10.0' }] },
 ]
 }),
 createdAt: Date.now() - 400000
 },
 {
 id: 'tm-mci-liv',
 match: 'MCI vs LIV',
 league: 'Premier League',
 sport: 'Football',
 contest: 'Small League',
 tier: 'free',
 price: 0,
 kickoff: 'Tomorrow, 7:30 PM IST',
 note: 'Free sample screenshot so you can preview Victory FTM HD quality.',
 image: createPitchScreenshot({
 match: 'MCI vs LIV', league: 'Premier League', contest: 'Small League', credits: '99.5',
 teamAColor: '#0ea5e9', teamBColor: '#dc2626', captain: 'Haaland', viceCaptain: 'Salah',
 rows: [
 { label: 'Goalkeeper', players: [{ n: 'Alisson', t: 'B', c: '8.5' }] },
 { label: 'Defenders', players: [{ n: 'Gvardiol', t: 'A', c: '8.5' }, { n: 'Van Dijk', t: 'B', c: '9.0' }, { n: 'Arnold', t: 'B', c: '9.0' }] },
 { label: 'Midfielders', players: [{ n: 'De Bruyne', t: 'A', c: '9.5' }, { n: 'Foden', t: 'A', c: '9.0' }, { n: 'Salah', t: 'B', c: '10.5' }, { n: 'MacAllist', t: 'B', c: '8.5' }] },
 { label: 'Forwards', players: [{ n: 'Haaland', t: 'A', c: '10.5' }, { n: 'Diaz', t: 'B', c: '9.0' }, { n: 'Doku', t: 'A', c: '8.0' }] },
 ]
 }),
 createdAt: Date.now() - 300000
 },
 {
 id: 'tm-bay-dor',
 match: 'BAY vs DOR',
 league: 'Bundesliga',
 sport: 'Football',
 contest: 'Grand League',
 tier: 'prime',
 price: 99,
 kickoff: 'Tomorrow, 10:00 PM IST',
 note: 'Prime attacking 3-4-3 setup focused on shots-on-target & key passes.',
 image: createPitchScreenshot({
 match: 'BAY vs DOR', league: 'Bundesliga', contest: 'Grand League', credits: '98.5',
 teamAColor: '#be123c', teamBColor: '#eab308', captain: 'Kane', viceCaptain: 'Musiala',
 rows: [
 { label: 'Goalkeeper', players: [{ n: 'Kobel', t: 'B', c: '8.5' }] },
 { label: 'Defenders', players: [{ n: 'Davies', t: 'A', c: '8.5' }, { n: 'Upamecano', t: 'A', c: '8.0' }, { n: 'Schlott', t: 'B', c: '8.5' }] },
 { label: 'Midfielders', players: [{ n: 'Musiala', t: 'A', c: '9.5' }, { n: 'Kimmich', t: 'A', c: '9.0' }, { n: 'Olise', t: 'A', c: '9.0' }, { n: 'Brandt', t: 'B', c: '8.5' }] },
 { label: 'Forwards', players: [{ n: 'Kane', t: 'A', c: '10.5' }, { n: 'Guirassy', t: 'B', c: '9.0' }, { n: 'Adeyemi', t: 'B', c: '8.5' }] },
 ]
 }),
 createdAt: Date.now() - 200000
 },
 {
 id: 'tm-mb-eb',
 match: 'MBSG vs EBFC',
 league: 'ISL India',
 sport: 'Football',
 contest: 'H2H / SL',
 tier: 'prime',
 price: 49,
 kickoff: 'Sunday, 7:30 PM IST',
 note: 'Kolkata Derby budget Prime team. Safe C/VC for 3-member leagues.',
 image: createPitchScreenshot({
 match: 'MBSG vs EBFC', league: 'ISL India', contest: 'H2H / SL', credits: '99.0',
 teamAColor: '#0f766e', teamBColor: '#dc2626', captain: 'Petratos', viceCaptain: 'Cumming',
 rows: [
 { label: 'Goalkeeper', players: [{ n: 'Kaith', t: 'A', c: '8.5' }] },
 { label: 'Defenders', players: [{ n: 'Bose', t: 'A', c: '8.5' }, { n: 'Aldred', t: 'A', c: '8.0' }, { n: 'Hijazi', t: 'B', c: '8.5' }] },
 { label: 'Midfielders', players: [{ n: 'Petratos', t: 'A', c: '10.0' }, { n: 'Colaco', t: 'A', c: '9.0' }, { n: 'Madih', t: 'B', c: '8.5' }, { n: 'Thapa', t: 'A', c: '8.5' }] },
 { label: 'Forwards', players: [{ n: 'Cumming', t: 'A', c: '9.5' }, { n: 'Diamant', t: 'B', c: '9.0' }, { n: 'Maclar', t: 'A', c: '9.0' }] },
 ]
 }),
 createdAt: Date.now() - 100000
 },
 {
 id: 'tm-ind-aus',
 match: 'IND vs AUS',
 league: 'T20 Series',
 sport: 'Cricket',
 contest: 'H2H / SL',
 tier: 'free',
 price: 0,
 kickoff: 'Sunday, 7:00 PM IST',
 note: 'Bonus free Cricket preview screenshot. Admin can post Cricket or Football!',
 image: createPitchScreenshot({
 match: 'IND vs AUS', league: 'T20 Series', contest: 'H2H / SL', credits: '99.5', sport: 'Cricket',
 teamAColor: '#1d4ed8', teamBColor: '#eab308', captain: 'Hardik', viceCaptain: 'Head',
 rows: [
 { label: 'Wicket-Keeper', players: [{ n: 'Samson', t: 'A', c: '8.5' }] },
 { label: 'Batters', players: [{ n: 'SKY', t: 'A', c: '9.5' }, { n: 'Head', t: 'B', c: '9.5' }, { n: 'Tilak', t: 'A', c: '8.5' }] },
 { label: 'All-Rounders', players: [{ n: 'Hardik', t: 'A', c: '9.5' }, { n: 'Axar', t: 'A', c: '8.5' }, { n: 'Maxwell', t: 'B', c: '9.0' }, { n: 'Marsh', t: 'B', c: '8.5' }] },
 { label: 'Bowlers', players: [{ n: 'Bumrah', t: 'A', c: '9.5' }, { n: 'Arshdeep', t: 'A', c: '8.5' }, { n: 'Hazlewood', t: 'B', c: '8.5' }] },
 ]
 }),
 createdAt: Date.now() - 50000
 }
 ];

 return {
 teams: sampleTeams,
 requests: [],
 settings: {
 upiId: 'victoryftm@upi',
 payeeName: 'Victory FTM Official',
 defaultPrice: 99,
 passPrice: 299,
 passTitle: 'Victory FTM Weekly Prime Pass',
 whatsapp: '919876543210',
 telegram: 'https://t.me/victoryftm',
 notice: 'New Prime Football Team Screenshots uploaded 30 mins before kickoff. Instant QR payment & verification.',
 adminPin: DEFAULT_PIN,
 qrImage: '' // empty => show demo QR
 }
 };
 };

 /* ---------- State Load / Save ---------- */
 const loadState = () => {
 try {
 const raw = localStorage.getItem(STORAGE_KEY);
 if (!raw) return buildDefaultState();
 const parsed = JSON.parse(raw);
 if (!parsed || !Array.isArray(parsed.teams) || !parsed.settings) {
 return buildDefaultState();
 }
 return parsed;
 } catch {
 return buildDefaultState();
 }
 };

 const saveState = () => {
 try {
 localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
 return true;
 } catch (e) {
 toast('Storage full! Try deleting old screenshots or compressing images.', 'error');
 return false;
 }
 };

 const loadUnlocked = () => {
 try {
 return JSON.parse(localStorage.getItem(UNLOCK_KEY) || '[]');
 } catch {
 return [];
 }
 };

 const saveUnlocked = () => {
 try {
 localStorage.setItem(UNLOCK_KEY, JSON.stringify(unlockedIds));
 } catch {}
 };

 let state = loadState();
 let unlockedIds = loadUnlocked();
 let cloudPendingTargets = [];
 let activeFilter = 'all';
 let searchQuery = '';
 let adminAuthenticated = false;
 let currentPayTarget = null; // { type: 'team'|'pass', teamId?, title, meta, amount }
 let pendingTeamImage = '';
 let pendingProofImage = '';
 let lightboxCurrentUrl = '';
 let lightboxCurrentName = '';

 const cloud = () => window.VictoryCloud || null;
 const isCloudMode = () => !!(cloud() && cloud().isConfigured());

 const syncFromCloud = async (silent = false) => {
 if (!isCloudMode()) return;
 try {
 const data = await cloud().fetchPublicData();
 state.teams = data.teams;
 state.settings = { ...state.settings, ...data.settings };
 unlockedIds = data.unlockedIds || [];
 cloudPendingTargets = data.pendingTargets || [];
 if (adminAuthenticated && cloud().isAdminSignedIn()) {
 try { state.requests = await cloud().fetchRequests(); } catch {}
 }
 renderAll();
 if (!silent) toast('Synced live from Supabase!', 'success');
 } catch (err) {
 if (!silent) toast('Cloud sync error: ' + err.message, 'error');
 }
 };

 const isTeamUnlocked = (team) => team.tier === 'free' || unlockedIds.includes(team.id) || unlockedIds.includes('PASS_ALL');

 const hasPendingRequest = (teamId) => isCloudMode()yColor;
        ctx.beginPath();
        ctx.arc(x, y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Initials
        ctx.fillStyle = jerseyColor === '#f8fafc' ? '#08124a' : '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.n.slice(0, 2).toUpperCase(), x, y + 1);

        // C / VC Badge
        if (p.n === captain || p.n === viceCaptain) {
          const isC = p.n === captain;
          ctx.fillStyle = isC ? '#f5b942' : '#08124a';
          ctx.beginPath();
          ctx.arc(x + 17, y - 16, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = isC ? '#1f1400' : '#ffffff';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText(isC ? 'C' : 'VC', x + 17, y - 15.5);
        }

        // Player name pill
        const pillW = Math.min(112, Math.max(76, p.n.length * 7.8 + 16));
        ctx.fillStyle = p.t === 'A' ? '#08124a' : '#ffffff';
        ctx.fillRect(x - pillW / 2, y + 20, pillW, 20);
        ctx.fillStyle = p.t === 'A' ? '#ffffff' : '#08124a';
        ctx.font = 'bold 11.5px sans-serif';
        ctx.fillText(p.n, x, y + 30.5);

        // Credit tag
        ctx.fillStyle = 'rgba(0,0,0,0.68)';
        ctx.fillRect(x - 24, y + 41, 48, 14);
        ctx.fillStyle = '#fde68a';
        ctx.font = '600 9.5px sans-serif';
        ctx.fillText(`${p.c} Cr`, x, y + 48.5);
      });
    });

    // Bottom footer bar
    ctx.fillStyle = '#060d35';
    ctx.fillRect(0, h - 46, w, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`C: ${captain} (2x)   •   VC: ${viceCaptain} (1.5x)`, 20, h - 22);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f5b942';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('SAMPLE LINEUP', w - 20, h - 22);

    return canvas.toDataURL('image/jpeg', 0.84);
  };

  /* ---------- Seed Default State ---------- */
  const buildDefaultState = () => {
    const sampleTeams = [
      {
        id: 'tm-ars-che',
        match: 'ARS vs CHE',
        league: 'Premier League',
        sport: 'Football',
        contest: 'H2H / SL',
        tier: 'prime',
        price: 79,
        kickoff: 'Today, 9:00 PM IST',
        note: 'High-conviction H2H screenshot. Final XI verified before kickoff.',
        image: createPitchScreenshot({
          match: 'ARS vs CHE', league: 'Premier League', contest: 'H2H / SL', credits: '99.5',
          teamAColor: '#e5243b', teamBColor: '#1d4ed8', captain: 'Saka', viceCaptain: 'Palmer',
          rows: [
            { label: 'Goalkeeper', players: [{ n: 'Raya', t: 'A', c: '8.5' }] },
            { label: 'Defenders', players: [{ n: 'Saliba', t: 'A', c: '8.5' }, { n: 'Gabriel', t: 'A', c: '8.5' }, { n: 'Cucurella', t: 'B', c: '8.0' }] },
            { label: 'Midfielders', players: [{ n: 'Saka', t: 'A', c: '10.0' }, { n: 'Odegaard', t: 'A', c: '9.5' }, { n: 'Palmer', t: 'B', c: '10.0' }, { n: 'Enzo', t: 'B', c: '8.5' }] },
            { label: 'Forwards', players: [{ n: 'Havertz', t: 'A', c: '9.0' }, { n: 'Jackson', t: 'B', c: '9.0' }, { n: 'Trossard', t: 'A', c: '8.5' }] },
          ]
        }),
        createdAt: Date.now() - 500000
      },
      {
        id: 'tm-rma-bar',
        match: 'RMA vs BAR',
        league: 'La Liga',
        sport: 'Football',
        contest: 'Mega GL',
        tier: 'prime',
        price: 149,
        kickoff: 'Today, 11:30 PM IST',
        note: 'El Clasico Grand League differential combo screenshot with risky VC.',
        image: createPitchScreenshot({
          match: 'RMA vs BAR', league: 'La Liga', contest: 'Mega GL', credits: '99.0',
          teamAColor: '#f8fafc', teamBColor: '#a21caf', captain: 'Mbappe', viceCaptain: 'Yamal',
          rows: [
            { label: 'Goalkeeper', players: [{ n: 'Courtois', t: 'A', c: '8.5' }] },
            { label: 'Defenders', players: [{ n: 'Rudiger', t: 'A', c: '8.5' }, { n: 'Kounde', t: 'B', c: '8.5' }, { n: 'Balde', t: 'B', c: '8.0' }] },
            { label: 'Midfielders', players: [{ n: 'Bellingham', t: 'A', c: '9.5' }, { n: 'Valverde', t: 'A', c: '9.0' }, { n: 'Pedri', t: 'B', c: '9.0' }, { n: 'Raphinha', t: 'B', c: '9.5' }] },
            { label: 'Forwards', players: [{ n: 'Mbappe', t: 'A', c: '10.5' }, { n: 'Yamal', t: 'B', c: '9.5' }, { n: 'Vini Jr', t: 'A', c: '10.0' }] },
          ]
        }),
        createdAt: Date.now() - 400000
      },
      {
        id: 'tm-mci-liv',
        match: 'MCI vs LIV',
        league: 'Premier League',
        sport: 'Football',
        contest: 'Small League',
        tier: 'free',
        price: 0,
        kickoff: 'Tomorrow, 7:30 PM IST',
        note: 'Free sample screenshot so you can preview Victory FTM HD quality.',
        image: createPitchScreenshot({
          match: 'MCI vs LIV', league: 'Premier League', contest: 'Small League', credits: '99.5',
          teamAColor: '#0ea5e9', teamBColor: '#dc2626', captain: 'Haaland', viceCaptain: 'Salah',
          rows: [
            { label: 'Goalkeeper', players: [{ n: 'Alisson', t: 'B', c: '8.5' }] },
            { label: 'Defenders', players: [{ n: 'Gvardiol', t: 'A', c: '8.5' }, { n: 'Van Dijk', t: 'B', c: '9.0' }, { n: 'Arnold', t: 'B', c: '9.0' }] },
            { label: 'Midfielders', players: [{ n: 'De Bruyne', t: 'A', c: '9.5' }, { n: 'Foden', t: 'A', c: '9.0' }, { n: 'Salah', t: 'B', c: '10.5' }, { n: 'MacAllist', t: 'B', c: '8.5' }] },
            { label: 'Forwards', players: [{ n: 'Haaland', t: 'A', c: '10.5' }, { n: 'Diaz', t: 'B', c: '9.0' }, { n: 'Doku', t: 'A', c: '8.0' }] },
          ]
        }),
        createdAt: Date.now() - 300000
      },
      {
        id: 'tm-bay-dor',
        match: 'BAY vs DOR',
        league: 'Bundesliga',
        sport: 'Football',
        contest: 'Grand League',
        tier: 'prime',
        price: 99,
        kickoff: 'Tomorrow, 10:00 PM IST',
        note: 'Prime attacking 3-4-3 setup focused on shots-on-target & key passes.',
        image: createPitchScreenshot({
          match: 'BAY vs DOR', league: 'Bundesliga', contest: 'Grand League', credits: '98.5',
          teamAColor: '#be123c', teamBColor: '#eab308', captain: 'Kane', viceCaptain: 'Musiala',
          rows: [
            { label: 'Goalkeeper', players: [{ n: 'Kobel', t: 'B', c: '8.5' }] },
            { label: 'Defenders', players: [{ n: 'Davies', t: 'A', c: '8.5' }, { n: 'Upamecano', t: 'A', c: '8.0' }, { n: 'Schlott', t: 'B', c: '8.5' }] },
            { label: 'Midfielders', players: [{ n: 'Musiala', t: 'A', c: '9.5' }, { n: 'Kimmich', t: 'A', c: '9.0' }, { n: 'Olise', t: 'A', c: '9.0' }, { n: 'Brandt', t: 'B', c: '8.5' }] },
            { label: 'Forwards', players: [{ n: 'Kane', t: 'A', c: '10.5' }, { n: 'Guirassy', t: 'B', c: '9.0' }, { n: 'Adeyemi', t: 'B', c: '8.5' }] },
          ]
        }),
        createdAt: Date.now() - 200000
      },
      {
        id: 'tm-mb-eb',
        match: 'MBSG vs EBFC',
        league: 'ISL India',
        sport: 'Football',
        contest: 'H2H / SL',
        tier: 'prime',
        price: 49,
        kickoff: 'Sunday, 7:30 PM IST',
        note: 'Kolkata Derby budget Prime team. Safe C/VC for 3-member leagues.',
        image: createPitchScreenshot({
          match: 'MBSG vs EBFC', league: 'ISL India', contest: 'H2H / SL', credits: '99.0',
          teamAColor: '#0f766e', teamBColor: '#dc2626', captain: 'Petratos', viceCaptain: 'Cumming',
          rows: [
            { label: 'Goalkeeper', players: [{ n: 'Kaith', t: 'A', c: '8.5' }] },
            { label: 'Defenders', players: [{ n: 'Bose', t: 'A', c: '8.5' }, { n: 'Aldred', t: 'A', c: '8.0' }, { n: 'Hijazi', t: 'B', c: '8.5' }] },
            { label: 'Midfielders', players: [{ n: 'Petratos', t: 'A', c: '10.0' }, { n: 'Colaco', t: 'A', c: '9.0' }, { n: 'Madih', t: 'B', c: '8.5' }, { n: 'Thapa', t: 'A', c: '8.5' }] },
            { label: 'Forwards', players: [{ n: 'Cumming', t: 'A', c: '9.5' }, { n: 'Diamant', t: 'B', c: '9.0' }, { n: 'Maclar', t: 'A', c: '9.0' }] },
          ]
        }),
        createdAt: Date.now() - 100000
      },
      {
        id: 'tm-ind-aus',
        match: 'IND vs AUS',
        league: 'T20 Series',
        sport: 'Cricket',
        contest: 'H2H / SL',
        tier: 'free',
        price: 0,
        kickoff: 'Sunday, 7:00 PM IST',
        note: 'Bonus free Cricket preview screenshot. Admin can post Cricket or Football!',
        image: createPitchScreenshot({
          match: 'IND vs AUS', league: 'T20 Series', contest: 'H2H / SL', credits: '99.5', sport: 'Cricket',
          teamAColor: '#1d4ed8', teamBColor: '#eab308', captain: 'Hardik', viceCaptain: 'Head',
          rows: [
            { label: 'Wicket-Keeper', players: [{ n: 'Samson', t: 'A', c: '8.5' }] },
            { label: 'Batters', players: [{ n: 'SKY', t: 'A', c: '9.5' }, { n: 'Head', t: 'B', c: '9.5' }, { n: 'Tilak', t: 'A', c: '8.5' }] },
            { label: 'All-Rounders', players: [{ n: 'Hardik', t: 'A', c: '9.5' }, { n: 'Axar', t: 'A', c: '8.5' }, { n: 'Maxwell', t: 'B', c: '9.0' }, { n: 'Marsh', t: 'B', c: '8.5' }] },
            { label: 'Bowlers', players: [{ n: 'Bumrah', t: 'A', c: '9.5' }, { n: 'Arshdeep', t: 'A', c: '8.5' }, { n: 'Hazlewood', t: 'B', c: '8.5' }] },
          ]
        }),
        createdAt: Date.now() - 50000
      }
    ];

    return {
      teams: sampleTeams,
      requests: [],
      settings: {
        upiId: 'victoryftm@upi',
        payeeName: 'Victory FTM Official',
        defaultPrice: 99,
        passPrice: 299,
        passTitle: 'Victory FTM Weekly Prime Pass',
        whatsapp: '919876543210',
        telegram: 'https://t.me/victoryftm',
        notice: 'New Prime Football Team Screenshots uploaded 30 mins before kickoff. Instant QR payment & verification.',
        adminPin: DEFAULT_PIN,
        qrImage: '' // empty => show demo QR
      }
    };
  };

  /* ---------- State Load / Save ---------- */
  const loadState = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return buildDefaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.teams) || !parsed.settings) {
        return buildDefaultState();
      }
      return parsed;
    } catch {
      return buildDefaultState();
    }
  };

  const saveState = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      toast('Storage full! Try deleting old screenshots or compressing images.', 'error');
      return false;
    }
  };

  const loadUnlocked = () => {
    try {
      return JSON.parse(localStorage.getItem(UNLOCK_KEY) || '[]');
    } catch {
      return [];
    }
  };

  const saveUnlocked = () => {
    try {
      localStorage.setItem(UNLOCK_KEY, JSON.stringify(unlockedIds));
    } catch {}
  };

  let state = loadState();
  let unlockedIds = loadUnlocked();
  let cloudPendingTargets = [];
  let activeFilter = 'all';
  let searchQuery = '';
  let adminAuthenticated = false;
  let currentPayTarget = null; // { type: 'team'|'pass', teamId?, title, meta, amount }
  let pendingTeamImage = '';
  let pendingProofImage = '';
  let lightboxCurrentUrl = '';
  let lightboxCurrentName = '';

  const cloud = () => window.VictoryCloud || null;
  const isCloudMode = () => !!(cloud() && cloud().isConfigured());

  const syncFromCloud = async (silent = false) => {
    if (!isCloudMode()) return;
    try {
      const data = await cloud().fetchPublicData();
      state.teams = data.teams;
      state.settings = { ...state.settings, ...data.settings };
      unlockedIds = data.unlockedIds || [];
      cloudPendingTargets = data.pendingTargets || [];
      if (adminAuthenticated && cloud().isAdminSignedIn()) {
        try { state.requests = await cloud().fetchRequests(); } catch {}
      }
      renderAll();
      if (!silent) toast('Synced live from Supabase!', 'success');
    } catch (err) {
      if (!silent) toast('Cloud sync error: ' + err.message, 'error');
    }
  };

  const isTeamUnlocked = (team) => team.tier === 'free' || unlockedIds.includes(team.id) || unlockedIds.includes('PASS_ALL');

  const hasPendingRequest = (teamId) => isCloudMode()
    ? cloudPendingTargets.includes(teamId)
    : state.requests.some(r => r.targetId === teamId && r.status === 'pending');

  /* ---------- Theme ---------- */
  const applyTheme = (theme) => {
    document.documentElement.setAttribute('data-theme', theme);
    $('#theme-icon-moon').classList.toggle('hidden', theme === 'dark');
    $('#theme-icon-sun').classList.toggle('hidden', theme !== 'dark');
    try { localStorage.setItem(THEME_KEY, theme); } catch {}
  };

  /* ---------- Modal Helpers ---------- */
  const openModal = (id) => {
    const el = $('#' + id);
    if (!el) return;
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  };

  const closeModal = (id) => {
    const el = $('#' + id);
    if (!el) return;
    el.classList.add('hidden');
    if ($$('.modal-backdrop:not(.hidden)').length === 0) {
      document.body.style.overflow = '';
    }
  };

  /* ---------- Rendering Public UI ---------- */
  const renderSettingsUI = () => {
    const s = state.settings;
    $('#notice-text').textContent = s.notice || 'New Prime Team Screenshots uploaded before match kickoff.';
    $('#hero-pass-price').textContent = formatINR(s.passPrice);
    $('#pass-title').textContent = s.passTitle || 'Victory FTM Weekly Prime Pass';
    $('#pass-price-display').textContent = formatINR(s.passPrice);

    const waClean = (s.whatsapp || '').replace(/\D/g, '');
    const waHref = waClean ? `https://wa.me/${waClean}?text=${encodeURIComponent('Hi Victory FTM, I want to enquire about Prime Team screenshots.')}` : '#';
    const tgHref = s.telegram || '#';

    ['#hero-whatsapp-link', '#footer-whatsapp-link'].forEach(sel => {
      const a = $(sel);
      a.href = waHref;
      a.classList.toggle('hidden', !waClean);
    });
    ['#hero-telegram-link', '#footer-telegram-link'].forEach(sel => {
      const a = $(sel);
      a.href = tgHref;
      a.classList.toggle('hidden', !s.telegram);
    });

    $('#pin-helper-text').classList.toggle('hidden', s.adminPin !== DEFAULT_PIN);
  };

  const renderStats = () => {
    const total = state.teams.length;
    const primeTeams = state.teams.filter(t => t.tier === 'prime');
    const minPrice = primeTeams.length
      ? Math.min(...primeTeams.map(t => Number(t.price) || 0))
      : state.settings.defaultPrice;

    $('#stat-total-teams').textContent = String(total);
    $('#stat-prime-teams').textContent = String(primeTeams.length);
    $('#stat-min-price').textContent = formatINR(minPrice);

    const unlockedCount = state.teams.filter(t => t.tier === 'prime' && isTeamUnlocked(t)).length;
    $('#unlocked-count').textContent = String(unlockedCount);

    const pendingCount = state.requests.filter(r => r.status === 'pending').length;
    $('#admin-pending-count').textContent = String(pendingCount);
    $('#pending-dot').classList.toggle('hidden', pendingCount === 0);
  };

  const renderTeamsGrid = () => {
    const grid = $('#teams-grid');
    const empty = $('#empty-state');
    const q = searchQuery.trim().toLowerCase();

    const filtered = [...state.teams]
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .filter(team => {
        if (activeFilter === 'prime' && team.tier !== 'prime') return false;
        if (activeFilter === 'free' && team.tier !== 'free') return false;
        if (activeFilter === 'unlocked' && !isTeamUnlocked(team)) return false;
        if ((activeFilter === 'Football' || activeFilter === 'Cricket') && team.sport !== activeFilter) return false;
        if (q) {
          const hay = `${team.match} ${team.league} ${team.contest} ${team.sport} ${team.note || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    if (!filtered.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    grid.innerHTML = filtered.map(team => {
      const unlocked = isTeamUnlocked(team);
      const pending = !unlocked && hasPendingRequest(team.id);
      const badgeHtml = team.tier === 'free'
        ? '<span class="pill-free">FREE</span>'
        : unlocked
          ? '<span class="pill-unlocked">UNLOCKED</span>'
          : pending
            ? '<span class="pill-pending">PENDING</span>'
            : '<span class="pill-prime">PRIME</span>';

      const priceHtml = team.tier === 'free'
        ? '<div class="price-block"><span class="price-label">Access</span><strong class="price-val free">Free</strong></div>'
        : unlocked
          ? '<div class="price-block"><span class="price-label">Status</span><strong class="price-val free">Ready</strong></div>'
          : `<div class="price-block"><span class="price-label">Team Price</span><strong class="price-val">${formatINR(team.price)}</strong></div>`;

      const ctaBtn = unlocked
        ? `<button type="button" class="btn btn-navy btn-sm" data-action="view" data-id="${esc(team.id)}">View HD Team</button>`
        : pending
          ? `<button type="button" class="btn btn-outline btn-sm" data-action="pay" data-id="${esc(team.id)}">Proof Sent</button>`
          : `<button type="button" class="btn btn-primary btn-sm" data-action="pay" data-id="${esc(team.id)}">Unlock ${formatINR(team.price)}</button>`;

      return `
        <article class="team-card" data-team-id="${esc(team.id)}">
          <div class="card-top-bar">
            <span class="badge-sport">${esc(team.sport)}</span>
            ${badgeHtml}
          </div>
          <div class="card-media ${unlocked ? '' : 'locked'}" data-action="${unlocked ? 'view' : 'pay'}" data-id="${esc(team.id)}">
            <img class="card-screenshot" src="${esc(team.image)}" alt="${esc(team.match)} fantasy team screenshot" loading="lazy" />
            ${unlocked ? '' : `
              <div class="lock-overlay">
                <div class="lock-icon-circle" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                </div>
                <strong>${pending ? 'VERIFICATION PENDING' : 'PRIME TEAM LOCKED'}</strong>
                <span>${pending ? 'Tap to view QR or ping WhatsApp' : `Pay ${formatINR(team.price)} via QR to unlock`}</span>
              </div>
            `}
          </div>
          <div class="card-body">
            <div class="card-meta-row">
              <span>${esc(team.league)}</span>
              <span class="card-contest">${esc(team.contest)}</span>
            </div>
            <h3 class="card-title">${esc(team.match)}</h3>
            <p class="card-kickoff">${esc(team.kickoff || 'Lineup updated before match')}</p>
            ${team.note ? `<p class="card-note">${esc(team.note)}</p>` : ''}
            <div class="card-footer">
              ${priceHtml}
              ${ctaBtn}
            </div>
          </div>
        </article>
      `;
    }).join('');
  };

  const renderAll = () => {
    renderSettingsUI();
    renderStats();
    renderTeamsGrid();
    if (adminAuthenticated && !$('#admin-modal').classList.contains('hidden')) {
      renderAdminTeams();
      renderAdminRequests();
      populateSettingsForm();
    }
  };

  /* ---------- Lightbox ---------- */
  const openLightbox = (title, meta, imgUrl, note = '') => {
    $('#lightbox-title').textContent = title;
    $('#lightbox-meta').textContent = meta;
    $('#lightbox-img').src = imgUrl;
    $('#lightbox-note').textContent = note;
    lightboxCurrentUrl = imgUrl;
    lightboxCurrentName = title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-victory-ftm.jpg';
    openModal('lightbox-modal');
  };

  /* ---------- Payment Modal ---------- */
  const openPaymentModal = (target) => {
    currentPayTarget = target;
    pendingProofImage = '';
    $('#payment-proof-form').reset();
    $('#proof-file-status').textContent = 'Attach screenshot for faster verification';

    const s = state.settings;
    const isDemoQr = !s.qrImage;
    const qrSrc = s.qrImage || createDemoQrDataUrl(s.upiId, s.payeeName);

    $('#payment-title').textContent = target.title;
    $('#payment-match-meta').textContent = target.meta;
    $('#payment-amount').textContent = formatINR(target.amount);
    $('#payment-qr-img').src = qrSrc;
    $('#payment-payee-name').textContent = s.payeeName || 'Victory FTM';
    $('#payment-upi-id').textContent = s.upiId || 'victoryftm@upi';
    $('#demo-qr-warning').classList.toggle('hidden', !isDemoQr);

    const upiIntent = `upi://pay?pa=${encodeURIComponent(s.upiId)}&pn=${encodeURIComponent(s.payeeName || 'Victory FTM')}&am=${encodeURIComponent(target.amount)}&cu=INR&tn=${encodeURIComponent('Victory FTM ' + target.title)}`;
    $('#upi-intent-btn').href = upiIntent;

    updateWhatsAppProofLink();
    openModal('payment-modal');
  };

  const updateWhatsAppProofLink = () => {
    if (!currentPayTarget) return;
    const waClean = (state.settings.whatsapp || '').replace(/\D/g, '');
    const btn = $('#send-whatsapp-proof-btn');
    if (!waClean) {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    const name = $('#proof-name').value.trim() || 'Buyer';
    const utr = $('#proof-utr').value.trim() || '(enter UTR)';
    const msg = `Hi Victory FTM! I paid ${formatINR(currentPayTarget.amount)} for "${currentPayTarget.title}".\nName: ${name}\nUTR: ${utr}\nPlease unlock my Prime team screenshot.`;
    btn.href = `https://wa.me/${waClean}?text=${encodeURIComponent(msg)}`;
  };

  /* ---------- Admin Panel Rendering ---------- */
  const renderAdminTeams = () => {
    const container = $('#admin-teams-list');
    if (!state.teams.length) {
      container.innerHTML = '<p class="form-hint">No teams posted yet. Use the form to add your first screenshot.</p>';
      return;
    }

    container.innerHTML = [...state.teams]
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .map(t => {
        const unlocked = isTeamUnlocked(t);
        return `
          <div class="admin-team-row" data-admin-id="${esc(t.id)}">
            <img class="admin-thumb" src="${esc(t.image)}" alt="${esc(t.match)}" />
            <div class="admin-row-info">
              <strong>${esc(t.match)} &bull; ${esc(t.contest)}</strong>
              <span>${esc(t.league)} (${esc(t.sport)}) &bull; ${t.tier === 'free' ? 'Free' : `Prime (${unlocked ? 'Unlocked' : 'Locked'})`}</span>
            </div>
            <div class="admin-row-controls">
              ${t.tier === 'prime' ? `
                <div class="inline-price-editor">
                  <span>&#8377;</span>
                  <input type="number" min="1" max="99999" value="${esc(t.price)}" data-price-input="${esc(t.id)}" aria-label="Price for ${esc(t.match)}" />
                  <button type="button" class="btn btn-navy btn-xs" data-admin-action="save-price" data-id="${esc(t.id)}">Set</button>
                </div>
              ` : '<span class="pill-free">FREE</span>'}
              <div class="admin-row-btns">
                ${t.tier === 'prime' ? `<button type="button" class="btn btn-outline btn-xs" data-admin-action="toggle-unlock" data-id="${esc(t.id)}">${unlocked ? 'Lock' : 'Unlock'}</button>` : ''}
                <button type="button" class="btn btn-outline btn-xs" data-admin-action="edit" data-id="${esc(t.id)}">Edit</button>
                <button type="button" class="btn btn-danger-outline btn-xs" data-admin-action="delete" data-id="${esc(t.id)}">Del</button>
              </div>
            </div>
          </div>
        `;
      }).join('');
  };

  const renderAdminRequests = () => {
    const container = $('#admin-requests-list');
    if (!state.requests.length) {
      container.innerHTML = '<p class="form-hint">No payment proof requests submitted yet. When a user submits UTR from the QR modal, it shows up here for approval.</p>';
      return;
    }

    container.innerHTML = [...state.requests]
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .map(r => {
        const pill = r.status === 'approved'
          ? '<span class="pill-unlocked">Approved</span>'
          : r.status === 'rejected'
            ? '<span class="pill-prime" style="background:#ef4444;color:#fff">Rejected</span>'
            : '<span class="pill-pending">Pending</span>';

        return `
          <div class="request-row">
            ${r.proofImage ? `<img class="req-proof-thumb" src="${esc(r.proofImage)}" alt="Payment proof" data-admin-action="view-proof" data-id="${esc(r.id)}" />` : ''}
            <div class="req-meta">
              <strong>${esc(r.targetTitle)} &bull; ${formatINR(r.amount)} ${pill}</strong>
              <span>Buyer: ${esc(r.name)} (${esc(r.contact)})</span>
              <span>UTR: <code>${esc(r.utr)}</code> &bull; ${esc(new Date(r.createdAt).toLocaleString())}</span>
            </div>
            <div class="req-actions">
              ${r.status === 'pending' ? `
                <button type="button" class="btn btn-primary btn-xs" data-admin-action="approve-req" data-id="${esc(r.id)}">Approve</button>
                <button type="button" class="btn btn-danger-outline btn-xs" data-admin-action="reject-req" data-id="${esc(r.id)}">Reject</button>
              ` : ''}
            </div>
          </div>
        `;
      }).join('');
  };

  const populateSettingsForm = () => {
    const s = state.settings;
    $('#set-upi-id').value = s.upiId || '';
    $('#set-payee-name').value = s.payeeName || '';
    $('#set-default-price').value = s.defaultPrice || 99;
    $('#set-pass-price').value = s.passPrice || 299;
    $('#set-pass-title').value = s.passTitle || '';
    $('#set-whatsapp').value = s.whatsapp || '';
    $('#set-telegram').value = s.telegram || '';
    $('#set-notice').value = s.notice || '';
    $('#set-pin').value = '';
    $('#bulk-price-input').value = s.defaultPrice || 99;

    const qrSrc = s.qrImage || createDemoQrDataUrl(s.upiId, s.payeeName);
    $('#admin-qr-img').src = qrSrc;
    $('#clear-qr-btn').classList.toggle('hidden', !s.qrImage);

    const cfg = cloud()?.getConfig();
    const pill = $('#cloud-status-pill');
    if (pill) {
      if (cfg) {
        pill.className = 'pill-unlocked';
        pill.textContent = cfg.source === 'config.js' ? 'LIVE (config.js)' : 'LIVE (CONNECTED)';
        $('#cloud-url-input').value = cfg.url;
        $('#cloud-key-input').value = cfg.anonKey;
        $('#cloud-disconnect-btn').classList.toggle('hidden', cfg.source === 'config.js');
      } else {
        pill.className = 'pill-pending';
        pill.textContent = 'LOCAL DEMO';
        $('#cloud-url-input').value = '';
        $('#cloud-key-input').value = '';
        $('#cloud-disconnect-btn').classList.add('hidden');
      }
    }
  };

  const resetTeamForm = () => {
    $('#team-form').reset();
    $('#team-edit-id').value = '';
    $('#team-price').value = state.settings.defaultPrice || 99;
    $('#team-price').disabled = false;
    $('#team-form-heading').textContent = 'Add New Team Screenshot';
    $('#save-team-btn').textContent = 'Publish Team Card';
    $('#cancel-edit-btn').classList.add('hidden');
    $('#team-upload-preview-wrap').classList.add('hidden');
    $('#team-image-status').textContent = 'Upload real fantasy app screenshot (auto-compressed)';
    pendingTeamImage = '';
  };

  /* ---------- Event Listeners ---------- */
  const bindEvents = () => {
    // Theme toggle
    $('#theme-toggle-btn').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    });

    // Close modals via [data-close] or backdrop click
    $$('[data-close]').forEach(btn => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    $$('.modal-backdrop').forEach(bd => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) closeModal(bd.id);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const openModals = $$('.modal-backdrop:not(.hidden)');
        if (openModals.length) closeModal(openModals[openModals.length - 1].id);
      }
    });

    // Filters & search
    $$('.filter-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        activeFilter = tab.dataset.filter;
        $$('.filter-tab').forEach(t => {
          const isAct = t === tab;
          t.classList.toggle('active', isAct);
          t.setAttribute('aria-selected', String(isAct));
        });
        renderTeamsGrid();
      });
    });

    $('#search-input').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderTeamsGrid();
    });

    $('#reset-filters-btn').addEventListener('click', () => {
      activeFilter = 'all';
      searchQuery = '';
      $('#search-input').value = '';
      $$('.filter-tab').forEach(t => {
        const isAct = t.dataset.filter === 'all';
        t.classList.toggle('active', isAct);
        t.setAttribute('aria-selected', String(isAct));
      });
      renderTeamsGrid();
    });

    $('#nav-unlocked-btn').addEventListener('click', () => {
      activeFilter = 'unlocked';
      $$('.filter-tab').forEach(t => {
        const isAct = t.dataset.filter === 'unlocked';
        t.classList.toggle('active', isAct);
        t.setAttribute('aria-selected', String(isAct));
      });
      renderTeamsGrid();
      $('#teams-section').scrollIntoView({ behavior: 'smooth' });
    });

    // Prime Pass CTAs
    const openPassPay = () => openPaymentModal({
      type: 'pass',
      targetId: 'PASS_ALL',
      title: state.settings.passTitle || 'Weekly Prime Pass',
      meta: 'Unlocks all Prime team screenshots on this browser',
      amount: state.settings.passPrice || 299
    });
    $('#cta-prime-pass').addEventListener('click', openPassPay);
    $('#buy-pass-btn').addEventListener('click', openPassPay);

    // Card clicks (delegated)
    $('#teams-grid').addEventListener('click', async (e) => {
      const trigger = e.target.closest('[data-action]');
      if (!trigger) return;
      const team = state.teams.find(t => t.id === trigger.dataset.id);
      if (!team) return;

      if (trigger.dataset.action === 'view' && isTeamUnlocked(team)) {
        let imgUrl = team.image;
        if (isCloudMode() && team._cloud && team.tier === 'prime') {
          try {
            const hd = await cloud().fetchUnlockedImage(team.id);
            if (!hd) {
              toast('Not unlocked yet. Waiting for owner approval.', 'error');
              return;
            }
            imgUrl = hd;
          } catch (err) {
            toast('Could not load HD screenshot: ' + err.message, 'error');
            return;
          }
        }
        openLightbox(
          `${team.match} — ${team.contest}`,
          `${team.league} • ${team.sport} • ${team.kickoff || ''}`,
          imgUrl,
          team.note || ''
        );
      } else {
        openPaymentModal({
          type: 'team',
          targetId: team.id,
          title: `${team.match} (${team.contest})`,
          meta: `${team.league} • ${team.sport} • Prime Screenshot`,
          amount: team.price
        });
      }
    });

    // Lightbox download
    $('#lightbox-download-btn').addEventListener('click', () => {
      if (!lightboxCurrentUrl) return;
      const a = document.createElement('a');
      a.href = lightboxCurrentUrl;
      a.download = lightboxCurrentName || 'victory-ftm-team.jpg';
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('Screenshot download started', 'success');
    });

    // Copy UPI ID
    $('#copy-upi-btn').addEventListener('click', async () => {
      const upi = state.settings.upiId || '';
      try {
        await navigator.clipboard.writeText(upi);
        toast(`Copied UPI ID: ${upi}`, 'success');
      } catch {
        toast('UPI ID: ' + upi, 'info');
      }
    });

    // Live WhatsApp proof message updates
    $('#proof-name').addEventListener('input', updateWhatsAppProofLink);
    $('#proof-utr').addEventListener('input', updateWhatsAppProofLink);

    // Payment proof screenshot attach
    $('#proof-file').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        pendingProofImage = await compressImageFile(file, 720, 0.72);
        $('#proof-file-status').textContent = `Attached: ${file.name}`;
      } catch {
        toast('Could not process payment screenshot.', 'error');
      }
    });

    // Submit payment proof
    $('#payment-proof-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentPayTarget) return;

      const req = {
        id: 'req-' + Date.now(),
        targetType: currentPayTarget.type,
        targetId: currentPayTarget.targetId,
        targetTitle: currentPayTarget.title,
        amount: currentPayTarget.amount,
        name: $('#proof-name').value.trim(),
        contact: $('#proof-contact').value.trim(),
        utr: $('#proof-utr').value.trim(),
        proofImage: pendingProofImage || '',
        status: 'pending',
        createdAt: Date.now()
      };

      if (isCloudMode()) {
        try {
          await cloud().submitUnlockRequest(req);
          if (!cloudPendingTargets.includes(req.targetId)) cloudPendingTargets.push(req.targetId);
          closeModal('payment-modal');
          renderAll();
          toast('Payment proof sent live! Owner will approve shortly.', 'success');
        } catch (err) {
          toast('Failed to submit proof: ' + err.message, 'error');
        }
        return;
      }

      state.requests.push(req);
      saveState();
      closeModal('payment-modal');
      renderAll();
      toast('Request sent! Approve it inside Admin Panel → Unlock Requests.', 'success');
    });

    // Open Admin Panel (PIN Gate or Real Supabase Auth)
    const openAdminEntry = async () => {
      if (isCloudMode() && cloud().isAdminSignedIn()) {
        adminAuthenticated = true;
      }
      if (adminAuthenticated) {
        if (isCloudMode()) {
          await syncFromCloud(true);
        }
        renderAdminTeams();
        renderAdminRequests();
        populateSettingsForm();
        openModal('admin-modal');
      } else {
        const useCloud = isCloudMode();
        $('#pin-login-fields').classList.toggle('hidden', useCloud);
        $('#cloud-login-fields').classList.toggle('hidden', !useCloud);
        $('#pin-input').value = '';
        $('#pin-error').classList.add('hidden');
        openModal('pin-modal');
        setTimeout(() => (useCloud ? $('#cloud-login-email') : $('#pin-input')).focus(), 80);
      }
    };
    $('#open-admin-btn').addEventListener('click', openAdminEntry);
    $('#footer-admin-btn').addEventListener('click', openAdminEntry);

    $('#pin-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('#pin-error').classList.add('hidden');

      if (isCloudMode()) {
        const email = $('#cloud-login-email').value.trim();
        const password = $('#cloud-login-pass').value;
        try {
          await cloud().signInAdmin(email, password);
          adminAuthenticated = true;
          await syncFromCloud(true);
          closeModal('pin-modal');
          renderAdminTeams();
          renderAdminRequests();
          populateSettingsForm();
          openModal('admin-modal');
          toast('Signed in live to Supabase!', 'success');
        } catch (err) {
          $('#pin-error').textContent = 'Login failed: ' + err.message;
          $('#pin-error').classList.remove('hidden');
        }
        return;
      }

      if ($('#pin-input').value.trim() === (state.settings.adminPin || DEFAULT_PIN)) {
        adminAuthenticated = true;
        closeModal('pin-modal');
        renderAdminTeams();
        renderAdminRequests();
        populateSettingsForm();
        openModal('admin-modal');
        toast('Admin panel unlocked', 'success');
      } else {
        $('#pin-error').textContent = 'Incorrect PIN. Please try again.';
        $('#pin-error').classList.remove('hidden');
      }
    });

    $('#admin-logout-btn').addEventListener('click', () => {
      adminAuthenticated = false;
      if (cloud()) cloud().signOut();
      closeModal('admin-modal');
      toast('Admin panel locked');
    });

    // Admin Tabs
    $$('.admin-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const key = tab.dataset.adminTab;
        $$('.admin-tab').forEach(t => {
          const isAct = t === tab;
          t.classList.toggle('active', isAct);
          t.setAttribute('aria-selected', String(isAct));
        });
        $$('.admin-pane').forEach(p => p.classList.toggle('hidden', p.id !== `pane-${key}`));
      });
    });

    // Disable price input when Free selected
    $('#team-tier').addEventListener('change', (e) => {
      const isFree = e.target.value === 'free';
      $('#team-price').disabled = isFree;
      if (isFree) $('#team-price').value = 0;
      else if (Number($('#team-price').value) === 0) $('#team-price').value = state.settings.defaultPrice || 99;
    });

    // Team screenshot upload
    $('#team-image-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        pendingTeamImage = await compressImageFile(file, 900, 0.8);
        $('#team-upload-preview').src = pendingTeamImage;
        $('#team-upload-preview-wrap').classList.remove('hidden');
        $('#team-image-status').textContent = `Ready: ${file.name}`;
      } catch {
        toast('Could not load screenshot image.', 'error');
      }
    });

    $('#cancel-edit-btn').addEventListener('click', resetTeamForm);

    // Add / Edit Team Submit
    $('#team-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = $('#team-edit-id').value;
      const match = $('#team-match').value.trim();
      const league = $('#team-league').value.trim();
      const sport = $('#team-sport').value;
      const contest = $('#team-contest').value;
      const tier = $('#team-tier').value;
      const price = tier === 'free' ? 0 : Math.max(1, Math.round(Number($('#team-price').value) || state.settings.defaultPrice || 99));
      const kickoff = $('#team-kickoff').value.trim();
      const note = $('#team-note').value.trim();

      if (editId) {
        if (isCloudMode()) {
          try {
            await cloud().updateTeam(editId, { match, league, sport, contest, tier, price, kickoff, note }, pendingTeamImage || null);
            resetTeamForm();
            await syncFromCloud(true);
            toast('Team updated live!', 'success');
          } catch (err) {
            toast('Update failed: ' + err.message, 'error');
          }
          return;
        }
        const idx = state.teams.findIndex(t => t.id === editId);
        if (idx >= 0) {
          state.teams[idx] = {
            ...state.teams[idx],
            match, league, sport, contest, tier, price, kickoff, note,
            image: pendingTeamImage || state.teams[idx].image
          };
          saveState();
          resetTeamForm();
          renderAll();
          toast('Team updated!', 'success');
        }
        return;
      }

      const image = pendingTeamImage || createPitchScreenshot({
        match, league, contest, credits: '99.5', sport,
        teamAColor: '#e5243b', teamBColor: '#08124a', captain: 'Capt', viceCaptain: 'VC',
        rows: [
          { label: sport === 'Cricket' ? 'WK' : 'GK', players: [{ n: 'GK1', t: 'A', c: '8.5' }] },
          { label: 'DEF', players: [{ n: 'Def1', t: 'A', c: '8.5' }, { n: 'Def2', t: 'B', c: '8.5' }, { n: 'Def3', t: 'A', c: '8.0' }] },
          { label: 'MID', players: [{ n: 'Mid1', t: 'A', c: '9.5' }, { n: 'Capt', t: 'A', c: '10.0' }, { n: 'VC', t: 'B', c: '9.5' }, { n: 'Mid4', t: 'B', c: '8.5' }] },
          { label: 'FWD', players: [{ n: 'Fwd1', t: 'A', c: '9.5' }, { n: 'Fwd2', t: 'B', c: '9.0' }, { n: 'Fwd3', t: 'A', c: '8.5' }] },
        ]
      });

      if (isCloudMode()) {
        try {
          await cloud().createTeam({ match, league, sport, contest, tier, price, kickoff, note }, image);
          resetTeamForm();
          await syncFromCloud(true);
          toast('Team screenshot published live!', 'success');
        } catch (err) {
          toast('Publish failed: ' + err.message, 'error');
        }
        return;
      }

      state.teams.push({
        id: 'tm-' + Date.now(),
        match, league, sport, contest, tier, price, kickoff, note, image,
        createdAt: Date.now()
      });

      if (saveState()) {
        resetTeamForm();
        renderAll();
        toast('New team screenshot published!', 'success');
      }
    });

    // Bulk Price Update
    $('#bulk-price-btn').addEventListener('click', async () => {
      const val = Math.max(1, Math.round(Number($('#bulk-price-input').value) || 0));
      if (!val) return;
      if (isCloudMode()) {
        try {
          await cloud().bulkUpdatePrimePrice(val);
          state.settings.defaultPrice = val;
          await cloud().saveSettings(state.settings);
          await syncFromCloud(true);
          toast(`All Prime prices updated live to ${formatINR(val)}`, 'success');
        } catch (err) {
          toast('Bulk update failed: ' + err.message, 'error');
        }
        return;
      }
      let count = 0;
      state.teams.forEach(t => {
        if (t.tier === 'prime') {
          t.price = val;
          count++;
        }
      });
      state.settings.defaultPrice = val;
      saveState();
      renderAll();
      toast(`Updated ${count} Prime team prices to ${formatINR(val)}`, 'success');
    });

    // Admin Teams List Actions
    $('#admin-teams-list').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-admin-action]');
      if (!btn) return;
      const id = btn.dataset.id;
      const action = btn.dataset.adminAction;
      const team = state.teams.find(t => t.id === id);
      if (!team) return;

      if (action === 'save-price') {
        const input = $(`[data-price-input="${id}"]`);
        const newPrice = Math.max(1, Math.round(Number(input?.value) || 0));
        if (!newPrice) return;
        if (isCloudMode()) {
          try {
            await cloud().updateTeamPrice(id, newPrice);
            await syncFromCloud(true);
            toast(`${team.match} live price → ${formatINR(newPrice)}`, 'success');
          } catch (err) {
            toast('Price update failed: ' + err.message, 'error');
          }
          return;
        }
        team.price = newPrice;
        saveState();
        renderAll();
        toast(`${team.match} price updated to ${formatINR(newPrice)}`, 'success');
      } else if (action === 'toggle-unlock') {
        if (isCloudMode()) {
          toast('In Live mode, approve buyer unlock requests inside Unlock Requests tab.', 'info');
          return;
        }
        if (unlockedIds.includes(id)) {
          unlockedIds = unlockedIds.filter(x => x !== id);
          toast(`${team.match} locked again`);
        } else {
          unlockedIds.push(id);
          toast(`${team.match} unlocked`, 'success');
        }
        saveUnlocked();
        renderAll();
      } else if (action === 'edit') {
        $('#team-edit-id').value = team.id;
        $('#team-match').value = team.match;
        $('#team-league').value = team.league;
        $('#team-sport').value = team.sport;
        $('#team-contest').value = team.contest;
        $('#team-tier').value = team.tier;
        $('#team-price').value = team.price;
        $('#team-price').disabled = team.tier === 'free';
        $('#team-kickoff').value = team.kickoff || '';
        $('#team-note').value = team.note || '';
        $('#team-upload-preview').src = team.image;
        $('#team-upload-preview-wrap').classList.remove('hidden');
        $('#team-image-status').textContent = 'Leave blank to keep existing screenshot';
        pendingTeamImage = '';
        $('#team-form-heading').textContent = `Editing: ${team.match}`;
        $('#save-team-btn').textContent = 'Save Changes';
        $('#cancel-edit-btn').classList.remove('hidden');
      } else if (action === 'delete') {
        if (!confirm(`Delete "${team.match}"?`)) return;
        if (isCloudMode()) {
          try {
            await cloud().deleteTeam(id);
            await syncFromCloud(true);
            toast('Team deleted live');
          } catch (err) {
            toast('Delete failed: ' + err.message, 'error');
          }
          return;
        }
        state.teams = state.teams.filter(t => t.id !== id);
        unlockedIds = unlockedIds.filter(x => x !== id);
        saveUnlocked();
        saveState();
        renderAll();
        toast('Team deleted');
      }
    });

    // Admin QR Upload
    $('#admin-qr-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file, 600, 0.9);
        state.settings.qrImage = dataUrl;
        if (isCloudMode()) {
          await cloud().saveSettings(state.settings);
          toast('Custom UPI QR updated live!', 'success');
        } else {
          saveState();
          toast('Custom UPI QR code saved!', 'success');
        }
        populateSettingsForm();
      } catch (err) {
        toast('Could not save QR image: ' + err.message, 'error');
      }
    });

    $('#clear-qr-btn').addEventListener('click', async () => {
      state.settings.qrImage = '';
      if (isCloudMode()) {
        try { await cloud().saveSettings(state.settings); } catch {}
      } else {
        saveState();
      }
      populateSettingsForm();
      toast('Reverted to demo QR');
    });

    // Settings Form Save
    $('#settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      state.settings.upiId = $('#set-upi-id').value.trim() || 'victoryftm@upi';
      state.settings.payeeName = $('#set-payee-name').value.trim() || 'Victory FTM';
      state.settings.defaultPrice = Math.max(1, Math.round(Number($('#set-default-price').value) || 99));
      state.settings.passPrice = Math.max(1, Math.round(Number($('#set-pass-price').value) || 299));
      state.settings.passTitle = $('#set-pass-title').value.trim() || 'Victory FTM Weekly Prime Pass';
      state.settings.whatsapp = $('#set-whatsapp').value.trim();
      state.settings.telegram = $('#set-telegram').value.trim();
      state.settings.notice = $('#set-notice').value.trim();

      if (isCloudMode()) {
        try {
          await cloud().saveSettings(state.settings);
          await syncFromCloud(true);
          toast('Settings saved live!', 'success');
        } catch (err) {
          toast('Save failed: ' + err.message, 'error');
        }
        return;
      }

      const newPin = $('#set-pin').value.trim();
      if (newPin) {
        if (/^\d{4,10}$/.test(newPin)) {
          state.settings.adminPin = newPin;
          toast('Settings & Admin PIN updated!', 'success');
        } else {
          toast('PIN must be 4-10 digits (other settings saved).', 'error');
        }
      } else {
        toast('Settings saved!', 'success');
      }
      saveState();
      renderAll();
    });

    // Requests Actions
    $('#admin-requests-list').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-admin-action]');
      if (!btn) return;
      const req = state.requests.find(r => r.id === btn.dataset.id);
      if (!req) return;

      if (btn.dataset.adminAction === 'approve-req') {
        if (isCloudMode()) {
          try {
            await cloud().setRequestStatus(req.id, 'approved');
            await syncFromCloud(true);
            toast(`Approved live: ${req.targetTitle}`, 'success');
          } catch (err) {
            toast('Approve failed: ' + err.message, 'error');
          }
          return;
        }
        req.status = 'approved';
        if (!unlockedIds.includes(req.targetId)) {
          unlockedIds.push(req.targetId);
          saveUnlocked();
        }
        saveState();
        renderAll();
        toast(`Approved & unlocked: ${req.targetTitle}`, 'success');
      } else if (btn.dataset.adminAction === 'reject-req') {
        if (isCloudMode()) {
          try {
            await cloud().setRequestStatus(req.id, 'rejected');
            await syncFromCloud(true);
            toast(`Rejected live: ${req.name}`);
          } catch (err) {
            toast('Reject failed: ' + err.message, 'error');
          }
          return;
        }
        req.status = 'rejected';
        saveState();
        renderAll();
        toast(`Rejected request from ${req.name}`);
      } else if (btn.dataset.adminAction === 'view-proof' && req.proofImage) {
        openLightbox(`Payment Proof — ${req.name}`, `UTR: ${req.utr} • ${formatINR(req.amount)}`, req.proofImage);
      }
    });

    $('#clear-requests-btn').addEventListener('click', () => {
      if (isCloudMode()) {
        toast('Manage live requests from Supabase Table Editor.', 'info');
        return;
      }
      state.requests = [];
      saveState();
      renderAll();
      toast('Request history cleared');
    });

    // Cloud Backend Connect / Disconnect
    $('#cloud-config-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const url = $('#cloud-url-input').value.trim();
      const key = $('#cloud-key-input').value.trim();
      if (!url || !key) {
        toast('Enter both Supabase Project URL and Anon Key.', 'error');
        return;
      }
      cloud().saveLocalConfig(url, key);
      adminAuthenticated = false;
      cloud().signOut();
      closeModal('admin-modal');
      await syncFromCloud(false);
    });

    $('#cloud-disconnect-btn')?.addEventListener('click', () => {
      cloud().saveLocalConfig('', '');
      cloud().signOut();
      adminAuthenticated = false;
      unlockedIds = loadUnlocked();
      state = loadState();
      cloudPendingTargets = [];
      renderAll();
      populateSettingsForm();
      toast('Switched back to Local Demo mode');
    });

    // Export / Import / Reset
    $('#export-data-btn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `victory-ftm-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Backup JSON downloaded', 'success');
    });

    $('#import-data-input').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(reader.result);
          if (!imported.teams || !imported.settings) throw new Error('Invalid backup');
          state = imported;
          saveState();
          renderAll();
          toast('Backup restored successfully!', 'success');
        } catch {
          toast('Invalid backup JSON file.', 'error');
        }
      };
      reader.readAsText(file);
    });

    $('#reset-demo-btn').addEventListener('click', () => {
      if (!confirm('Reset all teams, QR code, and settings back to Victory FTM sample data?')) return;
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(UNLOCK_KEY);
      unlockedIds = [];
      state = buildDefaultState();
      saveState();
      renderAll();
      toast('Sample data restored', 'success');
    });
  };

  /* ---------- Init ---------- */
  const init = () => {
    const savedTheme = (() => {
      try { return localStorage.getItem(THEME_KEY); } catch { return null; }
    })();
    applyTheme(savedTheme || 'light');
    bindEvents();
    renderAll();
    if (isCloudMode()) {
      syncFromCloud(true);
    }
  };

  init();
})();
