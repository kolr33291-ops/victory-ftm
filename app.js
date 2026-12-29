/* Victory FTM — Client-Side Web App Logic (Auto Cartoon Pitch + OCR Enabled) */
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
    if (!region) return;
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

  /* Dynamically load Tesseract.js OCR so index.html needs zero edits */
  const loadTesseract = () => new Promise((resolve, reject) => {
    if (window.Tesseract) return resolve(window.Tesseract);
    const existing = document.getElementById('ftm-tesseract-script');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Tesseract));
      existing.addEventListener('error', reject);
      return;
    }
    const script = document.createElement('script');
    script.id = 'ftm-tesseract-script';
    script.src = 'https://jsdelivr.net';
    script.onload = () => resolve(window.Tesseract);
    script.onerror = () => reject(new Error('OCR library failed to load'));
    document.head.appendChild(script);
  });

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

    ctx.fillStyle = '#08124a';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(upiId.slice(0, 26), size / 2, size - 10);
    return canvas.toDataURL('image/png');
  };

  /* ---------- Victory FTM Cartoon Fantasy Pitch Generator ---------- */
  const createPitchScreenshot = ({ match, league, contest, credits, teamAColor, teamBColor, rows, captain, viceCaptain, sport = 'Football' }) => {
    const w = 540;
    const h = 760;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Top bar (Victory FTM style)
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
      ctx.fillStyle = 'rgba(222, 198, 150, 0.35)';
      ctx.fillRect(w / 2 - 22, pitchY + pitchH / 2 - 75, 44, 150);
      ctx.beginPath();
      ctx.ellipse(w / 2, pitchY + pitchH / 2, w / 2 - 58, pitchH / 2 - 70, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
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

    // Draw player rows with Cartoon Player Avatars
    const rowStep = (pitchH - 64) / rows.length;
    rows.forEach((row, rIdx) => {
      const y = pitchY + 56 + rowStep * rIdx + rowStep * 0.4;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(row.label.toUpperCase(), w / 2, y - 34);

      const count = row.players.length;
      const gap = (w - 64) / (count + 1);
      row.players.forEach((p, idx) => {
        const x = 32 + gap * (idx + 1);
        const capColor = p.t === 'A' ? teamAColor : teamBColor;

        // Ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(x, y + 19, 20, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        // Cartoon face circle
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(x, y, 21, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Cartoon team cap
        ctx.fillStyle = capColor;
        ctx.beginPath();
        ctx.arc(x, y - 4, 20, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(x - 22, y - 6, 44, 5);

        // Cartoon eyes
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(x - 6, y + 2, 2.3, 0, Math.PI * 2);
        ctx.arc(x + 6, y + 2, 2.3, 0, Math.PI * 2);
        ctx.fill();

        // Cartoon smile
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(x, y + 6, 6, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();

        // C / VC Badge
        if (p.n === captain || p.n === viceCaptain) {
          const isC = p.n === captain;
          ctx.fillStyle = isC ? '#f5b942' : '#08124a';
          ctx.beginPath();
          ctx.arc(x + 18, y - 16, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = isC ? '#1f1400' : '#ffffff';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isC ? 'C' : 'VC', x + 18, y - 15.5);
        }

        // Player name pill
        const pillW = Math.min(116, Math.max(78, p.n.length * 7.8 + 16));
        ctx.fillStyle = p.t === 'A' ? '#08124a' : '#ffffff';
        ctx.fillRect(x - pillW / 2, y + 20, pillW, 20);
        ctx.fillStyle = p.t === 'A' ? '#ffffff' : '#08124a';
        ctx.font = 'bold 11.5px sans-serif';
        
