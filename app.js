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
   
