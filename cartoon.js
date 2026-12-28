// Victory FTM: Admin upload par chehre apne aap cartoon
(function () {
  let skip = false;
  document.addEventListener('change', function (e) {
    const input = e.target;
    if (input.id !== 'team-image-input' || skip || !input.files[0]) return;
    e.stopImmediatePropagation();
    const file = input.files[0];
    const send = (f, msg) => {
      const dt = new DataTransfer();
      dt.items.add(f);
      input.files = dt.files;
      skip = true;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      skip = false;
      setTimeout(() => {
        const s = document.getElementById('team-image-status');
        if (s) s.textContent = msg;
      }, 800);
    };
    const im = new Image();
    im.onerror = () => send(file, 'Cartoon nahi bana, original image lagi hai');
    im.onload = () => {
      const { canvas, count } = cartoon(im);
      URL.revokeObjectURL(im.src);
      if (count !== 11) return send(file, 'Cartoon nahi bana (' + count + ' players mile), original image lagi hai');
      canvas.toBlob(b => send(new File([b], 'team.jpg', { type: 'image/jpeg' }), 'Cartoon ban gaya. Preview check karo.'), 'image/jpeg', 0.92);
    };
    im.src = URL.createObjectURL(file);
  }, true);

  function cartoon(im) {
    const W = 720, H = Math.round(im.height * W / im.width);
    const c = document.createElement('canvas'), o = document.createElement('canvas');
    c.width = o.width = W; c.height = o.height = H;
    const g = c.getContext('2d'), og = o.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0, W, H);
    og.drawImage(im, 0, 0, W, H);
    const px = og.getImageData(0, 0, W, H).data, seen = new Uint8Array(W * H), found = [];
    const kind = i => {
      const r = px[i * 4], gr = px[i * 4 + 1], b = px[i * 4 + 2];
      return r < 35 && gr < 35 && b < 35 ? 1 : r > 225 && gr > 75 && gr < 135 && b < 50 ? 2 : 0;
    };
    for (let s = 0; s < W * H; s++) {
      const k = kind(s);
      if (!k || seen[s]) continue;
      const st = [s];
      let x0 = W, x1 = 0, y0 = H, y1 = 0;
      seen[s] = 1;
      while (st.length) {
        const p = st.pop(), x = p % W, y = p / W | 0;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W])
          if (n >= 0 && n < W * H && !seen[n] && kind(n) === k) { seen[n] = 1; st.push(n); }
      }
      const w = x1 - x0, h = y1 - y0;
      if (w > 100 && w < 150 && h > 25 && h < 48 && y0 > 90) found.push({ x: (x0 + x1) >> 1, y: y0 });
    }
    const shape = (col, fn) => { g.fillStyle = col; g.beginPath(); fn(); g.fill(); g.stroke(); };
    found.forEach(({ x, y }) => {
      const s = og.getImageData(x, y - 5, 1, 1).data;
      g.strokeStyle = '#08124a'; g.lineWidth = 3;
      shape(`rgb(${s[0]},${s[1]},${s[2]})`, () => g.ellipse(x, y, 48, 30, 0, Math.PI, 0));
      shape('#f0c296', () => g.ellipse(x, y - 45, 30, 33, 0, 0, 7));
      shape('#08124a', () => g.ellipse(x, y - 57, 36, 30, 0, Math.PI, 0));
      shape('#ffc83c', () => g.rect(x - 5, y - 64, 48, 8));
      g.fillStyle = '#14141e'; g.fillRect(x - 24, y - 50, 48, 13);
      g.beginPath(); g.arc(x, y - 33, 12, 0.3, 2.8); g.stroke();
      // C / VC badge wapas
      const bx = x - 42, by = y - 14, q = og.getImageData(bx - 18, by - 4, 6, 8).data;
      for (let i = 0; i < q.length; i += 4) {
        if (q[i] > 200 && q[i + 1] > 200 && q[i + 2] > 200) {
          g.save(); g.beginPath(); g.arc(bx, by, 19, 0, 7); g.clip(); g.drawImage(o, 0, 0); g.restore();
          break;
        }
      }
    });
    g.save(); g.globalAlpha = 0.22; g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center';
    g.translate(W / 2, H / 2); g.rotate(-0.5);
    for (let j = -800; j < 800; j += 220) for (let i = -500; i < 600; i += 340) g.fillText('Victory FTM', i, j);
    g.restore();
    return { canvas: c, count: found.length };
  }
})();
