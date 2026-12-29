/* Victory FTM — Zero-Dependency Supabase REST & Auth Client
 * Supports BOTH legacy anon JWT keys (eyJ...) AND new publishable keys (sb_publishable_...).
 * Includes automatic token refresh, Android-safe screenshot blur preview, and clear diagnostics.
 */
(() => {
  'use strict';

  const CLOUD_CFG_KEY = 'victory_ftm_cloud_cfg_v1';
  const CLOUD_SESSION_KEY = 'victory_ftm_cloud_session_v1';
  const BUYER_TOKEN_KEY = 'victory_ftm_buyer_token_v1';

  const isJwt = (tok) => typeof tok === 'string' && /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\./.test(tok);

  const getBuyerToken = () => {
    try {
      let tok = localStorage.getItem(BUYER_TOKEN_KEY);
      if (!tok) {
        const arr = new Uint8Array(16);
        if (window.crypto && window.crypto.getRandomValues) {
          crypto.getRandomValues(arr);
        } else {
          for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
        }
        tok = Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
        localStorage.setItem(BUYER_TOKEN_KEY, tok);
      }
      return tok;
    } catch {
      return 'guest-' + Math.random().toString(36).slice(2, 12);
    }
  };

  const getConfig = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(CLOUD_CFG_KEY) || 'null');
      if (raw?.url && raw?.anonKey) {
        return { url: raw.url.replace(/\/+$/, ''), anonKey: raw.anonKey.trim(), source: 'local' };
      }
    } catch {}
    const fileCfg = window.VICTORY_FTM_CONFIG || {};
    if (fileCfg.SUPABASE_URL && fileCfg.SUPABASE_ANON_KEY) {
      return {
        url: String(fileCfg.SUPABASE_URL).replace(/\/+$/, ''),
        anonKey: String(fileCfg.SUPABASE_ANON_KEY).trim(),
        source: 'config.js'
      };
    }
    return null;
  };

  const saveLocalConfig = (url, anonKey) => {
    const clean = { url: (url || '').trim().replace(/\/+$/, ''), anonKey: (anonKey || '').trim() };
    try {
      if (!clean.url || !clean.anonKey) localStorage.removeItem(CLOUD_CFG_KEY);
      else localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify(clean));
    } catch {}
  };

  const getSession = () => {
    try { return JSON.parse(localStorage.getItem(CLOUD_SESSION_KEY) || 'null'); } catch { return null; }
  };

  const saveSession = (sess) => {
    try {
      if (sess) localStorage.setItem(CLOUD_SESSION_KEY, JSON.stringify(sess));
      else localStorage.removeItem(CLOUD_SESSION_KEY);
    } catch {}
  };

  const isSessionExpired = (sess) => {
    if (!sess?.access_token) return true;
    if (!sess.expires_at) return false;
    return Date.now() >= (Number(sess.expires_at) - 30000);
  };

  const headers = (cfg, useAuth = false) => {
    const h = {
      'apikey': cfg.anonKey,
      'Content-Type': 'application/json'
    };
    const sess = getSession();
    // Only send Authorization: Bearer when we have a real JWT.
    // New Supabase sb_publishable_... keys MUST NOT be sent as Bearer JWTs.
    if (useAuth && sess?.access_token) {
      h['Authorization'] = `Bearer ${sess.access_token}`;
    } else if (!useAuth && isJwt(cfg.anonKey)) {
      h['Authorization'] = `Bearer ${cfg.anonKey}`;
    }
    return h;
  };

  const parseError = async (res) => {
    let msg = `HTTP ${res.status}`;
    let code = '';
    try {
      const body = await res.json();
      code = body.code || body.error_code || '';
      msg = body.message || body.msg || body.error_description || body.hint || body.error || msg;
    } catch {
      try {
        const txt = await res.text();
        if (txt) msg = txt.slice(0, 180);
      } catch {}
    }
    const err = new Error(msg);
    err.status = res.status;
    err.code = code;
    return err;
  };

  const friendlyError = (err) => {
    const m = String(err?.message || '').toLowerCase();
    const c = String(err?.code || '').toUpperCase();
    if (c === 'PGRST205' || m.includes('could not find the table') || m.includes('does not exist') || m.includes('get_my_unlock_state')) {
      return 'Supabase database tables abhi nahi bane hain. SQL Editor me supabase-setup.sql paste karke Run karo.';
    }
    if (m.includes('row-level security') || m.includes('violates row-level security') || err?.status === 403) {
      return 'Permission denied! Apna Supabase Auth user UUID public.admin_users table me add karo.';
    }
    if (m.includes('jwt expired') || (err?.status === 401 && m.includes('jwt'))) {
      return 'Owner login expire ho gaya. Admin se dubara sign in karo.';
    }
    if (m.includes('invalid login credentials')) {
      return 'Email ya password galat hai. Supabase → Authentication → Users check karo.';
    }
    if (m.includes('email not confirmed')) {
      return 'Email verify nahi hua. Supabase → Users me "Auto Confirm" enable karo.';
    }
    if (m.includes('failed to fetch') || m.includes('networkerror')) {
      return 'Internet ya Supabase project unreachable hai. Check karo ki Supabase project paused nahi hai.';
    }
    return err?.message || 'Unknown error';
  };

  let refreshingPromise = null;

  const refreshSession = async () => {
    if (refreshingPromise) return refreshingPromise;
    const cfg = getConfig();
    const sess = getSession();
    if (!cfg || !sess?.refresh_token) return null;

    refreshingPromise = (async () => {
      try {
        const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
          method: 'POST',
          headers: headers(cfg, false),
          body: JSON.stringify({ refresh_token: sess.refresh_token })
        });
        if (!res.ok) {
          saveSession(null);
          return null;
        }
        const data = await res.json();
        const next = {
          access_token: data.access_token,
          refresh_token: data.refresh_token,
          user: data.user,
          expires_at: Date.now() + ((data.expires_in || 3600) * 1000)
        };
        saveSession(next);
        return next;
      } catch {
        return null;
      } finally {
        refreshingPromise = null;
      }
    })();

    return refreshingPromise;
  };

  const request = async (path, opts = {}, retried = false) => {
    const cfg = getConfig();
    if (!cfg) throw new Error('Cloud backend not configured');

    if (opts.auth && isSessionExpired(getSession())) {
      await refreshSession();
    }

    const res = await fetch(`${cfg.url}${path}`, {
      ...opts,
      headers: { ...headers(cfg, !!opts.auth), ...(opts.headers || {}) }
    });

    if (res.status === 401 && opts.auth && !retried) {
      const refreshed = await refreshSession();
      if (refreshed) return request(path, opts, true);
    }

    if (!res.ok) {
      throw await parseError(res);
    }

    const text = await res.text();
    return text ? JSON.parse(text) : null;
  };

  /* Multi-pass downscale + upscale blur works reliably on ALL Android WebViews
   * (even older WebViews that ignore ctx.filter = 'blur(...)').
   * Genuinely destroys readable player names so locked Prime screenshots are safe!
   */
  const makeBlurredPreview = (dataUrl) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = 180;
        const h = Math.max(220, Math.round((img.height / img.width) * w));

        // Step 1: extreme downscale destroys all text/faces
        const small = document.createElement('canvas');
        small.width = 14;
        small.height = Math.max(18, Math.round((h / w) * 14));
        const sctx = small.getContext('2d');
        sctx.imageSmoothingEnabled = true;
        sctx.drawImage(img, 0, 0, small.width, small.height);

        // Step 2: smooth upscale back to preview dimensions
        const out = document.createElement('canvas');
        out.width = w;
        out.height = h;
        const octx = out.getContext('2d');
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(small, 0, 0, w, h);

        // Step 3: extra soft overlay tint
        octx.fillStyle = 'rgba(8, 18, 74, 0.28)';
        octx.fillRect(0, 0, w, h);
        resolve(out.toDataURL('image/jpeg', 0.6));
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });

  window.VictoryCloud = {
    isConfigured: () => !!getConfig(),
    getConfig,
    saveLocalConfig,
    getBuyerToken,
    getSession,
    friendlyError,
    isAdminSignedIn: () => !!getSession()?.access_token,
    signOut: () => saveSession(null),
    makeBlurredPreview,

    async testConnection() {
      const cfg = getConfig();
      if (!cfg) return { ok: false, state: 'unconfigured', message: 'Supabase URL/key set nahi hai.' };
      try {
        await request('/rest/v1/teams?select=id&limit=1');
        await request('/rest/v1/settings?select=id&limit=1');
        return { ok: true, state: 'ready', message: 'Supabase live & ready!' };
      } catch (err) {
        const m = String(err?.message || '').toLowerCase();
        const c = String(err?.code || '').toUpperCase();
        if (c === 'PGRST205' || m.includes('could not find the table') || m.includes('does not exist')) {
          return { ok: false, state: 'tables_missing', message: friendlyError(err), raw: err.message };
        }
        return { ok: false, state: 'error', message: friendlyError(err), raw: err.message };
      }
    },

    async signInAdmin(email, password) {
      const data = await request('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      const sess = {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        user: data.user,
        expires_at: Date.now() + ((data.expires_in || 3600) * 1000)
      };
      saveSession(sess);
      // Verify the user is actually allowlisted in admin_users
      try {
        const rows = await request('/rest/v1/admin_users?select=user_id&limit=1', { auth: true });
        if (!Array.isArray(rows) || rows.length === 0) {
          console.warn('Signed in, but user UUID not yet found in public.admin_users');
        }
      } catch {}
      return data;
    },

    async checkIsAdmin() {
      if (!getSession()?.access_token) return false;
      try {
        const res = await request('/rest/v1/rpc/is_admin', { method: 'POST', auth: true, body: '{}' });
        return res === true;
      } catch {
        return false;
      }
    },

    async fetchPublicData() {
      const [teamsRows, settingsRows, unlockState] = await Promise.all([
        request('/rest/v1/teams?select=*&order=created_at.desc'),
        request('/rest/v1/settings?id=eq.1&select=*'),
        request('/rest/v1/rpc/get_my_unlock_state', {
          method: 'POST',
          body: JSON.stringify({ p_buyer_token: getBuyerToken() })
        })
      ]);

      const teams = (teamsRows || []).map(r => ({
        id: r.id,
        match: r.match_title,
        league: r.league,
        sport: r.sport,
        contest: r.contest,
        tier: r.tier,
        price: r.price,
        kickoff: r.kickoff,
        note: r.note,
        image: r.preview_image,
        createdAt: new Date(r.created_at).getTime(),
        _cloud: true
      }));

      const s = settingsRows?.[0] || {};
      const settings = {
        upiId: s.upi_id || 'victoryftm@upi',
        payeeName: s.payee_name || 'Victory FTM Official',
        defaultPrice: s.default_price ?? 99,
        passPrice: s.pass_price ?? 299,
        passTitle: s.pass_title || 'Victory FTM Weekly Prime Pass',
        whatsapp: s.whatsapp || '',
        telegram: s.telegram || '',
        notice: s.notice || '',
        qrImage: s.qr_image || '',
        adminPin: '2026'
      };

      const unlockedIds = [];
      if (unlockState?.hasPass) unlockedIds.push('PASS_ALL');
      if (Array.isArray(unlockState?.approvedTeams)) unlockedIds.push(...unlockState.approvedTeams);
      const pendingTargets = Array.isArray(unlockState?.pendingTargets) ? unlockState.pendingTargets : [];

      return { teams, settings, unlockedIds, pendingTargets };
    },

    async fetchUnlockedImage(teamId) {
      return request('/rest/v1/rpc/get_unlocked_team_image', {
        method: 'POST',
        auth: !!getSession()?.access_token,
        body: JSON.stringify({ p_team_id: teamId, p_buyer_token: getBuyerToken() })
      });
    },

    async submitUnlockRequest(payload) {
      return request('/rest/v1/unlock_requests', {
        method: 'POST',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({
          target_type: payload.targetType,
          team_id: payload.targetType === 'team' ? payload.targetId : null,
          buyer_token: getBuyerToken(),
          buyer_name: payload.name,
          contact: payload.contact,
          utr: payload.utr,
          amount: payload.amount,
          proof_image: payload.proofImage || '',
          status: 'pending'
        })
      });
    },

    async saveSettings(s) {
      return request('/rest/v1/settings?id=eq.1', {
        method: 'PATCH',
        auth: true,
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({
          upi_id: s.upiId,
          payee_name: s.payeeName,
          default_price: s.defaultPrice,
          pass_price: s.passPrice,
          pass_title: s.passTitle,
          whatsapp: s.whatsapp,
          telegram: s.telegram,
          notice: s.notice,
          qr_image: s.qrImage || '',
          updated_at: new Date().toISOString()
        })
      });
    },

    async createTeam(team, hdImage) {
      const previewImage = team.tier === 'prime'
        ? await makeBlurredPreview(hdImage)
        : hdImage;

      const created = await request('/rest/v1/teams', {
        method: 'POST',
        auth: true,
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify({
          match_title: team.match,
          league: team.league,
          sport: team.sport,
          contest: team.contest,
          tier: team.tier,
          price: team.price,
          kickoff: team.kickoff || '',
          note: team.note || '',
          preview_image: previewImage
        })
      });

      const row = created?.[0];
      if (!row?.id) throw new Error('Team insert returned no ID');

      try {
        await request('/rest/v1/teams_private', {
          method: 'POST',
          auth: true,
          headers: { 'Prefer': 'return=minimal' },
          body: JSON.stringify({ team_id: row.id, hd_image: hdImage })
        });
      } catch (err) {
        // Clean up orphan metadata row if private image insert fails
        try { await request(`/rest/v1/teams?id=eq.${encodeURIComponent(row.id)}`, { method: 'DELETE', auth: true }); } catch {}
        throw err;
      }
      return row.id;
    },

    async updateTeam(id, team, newHdImage = null) {
      const patch = {
        match_title: team.match,
        league: team.league,
        sport: team.sport,
        contest: team.contest,
        tier: team.tier,
        price: team.price,
        kickoff: team.kickoff || '',
        note: team.note || '',
        updated_at: new Date().toISOString()
      };
      if (newHdImage) {
        patch.preview_image = team.tier === 'prime' ? await makeBlurredPreview(newHdImage) : newHdImage;
      }
      await request(`/rest/v1/teams?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        auth: true,
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify(patch)
      });
      if (newHdImage) {
        await request(`/rest/v1/teams_private`, {
          method: 'POST',
          auth: true,
          headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({ team_id: id, hd_image: newHdImage, updated_at: new Date().toISOString() })
        });
      }
    },

    async updateTeamPrice(id, price) {
      return request(`/rest/v1/teams?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        auth: true,
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ price, updated_at: new Date().toISOString() })
      });
    },

    async bulkUpdatePrimePrice(price) {
      return request('/rest/v1/teams?tier=eq.prime', {
        method: 'PATCH',
        auth: true,
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ price, updated_at: new Date().toISOString() })
      });
    },

    async deleteTeam(id) {
      return request(`/rest/v1/teams?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        auth: true
      });
    },

    async fetchRequests() {
      const rows = await request('/rest/v1/unlock_requests?select=*,teams(match_title,contest)&order=created_at.desc', { auth: true });
      return (rows || []).map(r => ({
        id: r.id,
        targetType: r.target_type,
        targetId: r.target_type === 'pass' ? 'PASS_ALL' : r.team_id,
        targetTitle: r.target_type === 'pass' ? 'Weekly Prime Pass' : `${r.teams?.match_title || 'Match'} (${r.teams?.contest || 'Prime'})`,
        amount: r.amount,
        name: r.buyer_name,
        contact: r.contact,
        utr: r.utr,
        proofImage: r.proof_image || '',
        status: r.status,
        createdAt: new Date(r.created_at).getTime()
      }));
    },

    async setRequestStatus(id, status) {
      return request(`/rest/v1/unlock_requests?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        auth: true,
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ status, reviewed_at: new Date().toISOString() })
      });
    }
  };
})();
