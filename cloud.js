/* Victory FTM — Zero-Dependency Supabase REST & Auth Client
 * Works directly with pure fetch() so no external SDK CDN is required.
 */
(() => {
  'use strict';

  const CLOUD_CFG_KEY = 'victory_ftm_cloud_cfg_v1';
  const CLOUD_SESSION_KEY = 'victory_ftm_cloud_session_v1';
  const BUYER_TOKEN_KEY = 'victory_ftm_buyer_token_v1';

  const getBuyerToken = () => {
    try {
      let tok = localStorage.getItem(BUYER_TOKEN_KEY);
      if (!tok) {
        const arr = new Uint8Array(16);
        crypto.getRandomValues(arr);
        tok = Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
        localStorage.setItem(BUYER_TOKEN_KEY, tok);
      }
      return tok;
    } catch {
      return 'guest-' + Math.random().toString(36).slice(2, 12);
    }
  };

  const getConfig = () => {
    const fileCfg = window.VICTORY_FTM_CONFIG || {};
    if (fileCfg.SUPABASE_URL && fileCfg.SUPABASE_ANON_KEY) {
      return {
        url: fileCfg.SUPABASE_URL.replace(/\/+$/, ''),
        anonKey: fileCfg.SUPABASE_ANON_KEY.trim(),
        source: 'config.js'
      };
    }
    try {
      const raw = JSON.parse(localStorage.getItem(CLOUD_CFG_KEY) || 'null');
      if (raw?.url && raw?.anonKey) {
        return { url: raw.url.replace(/\/+$/, ''), anonKey: raw.anonKey.trim(), source: 'local' };
      }
    } catch {}
    return null;
  };

  const saveLocalConfig = (url, anonKey) => {
    const clean = { url: (url || '').trim().replace(/\/+$/, ''), anonKey: (anonKey || '').trim() };
    if (!clean.url || !clean.anonKey) {
      localStorage.removeItem(CLOUD_CFG_KEY);
    } else {
      localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify(clean));
    }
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

  const headers = (cfg, useAuth = false) => {
    const h = {
      'apikey': cfg.anonKey,
      'Content-Type': 'application/json'
    };
    const sess = getSession();
    h['Authorization'] = `Bearer ${(useAuth && sess?.access_token) ? sess.access_token : cfg.anonKey}`;
    return h;
  };

  const request = async (path, opts = {}) => {
    const cfg = getConfig();
    if (!cfg) throw new Error('Cloud backend not configured');
    const res = await fetch(`${cfg.url}${path}`, {
      ...opts,
      headers: { ...headers(cfg, !!opts.auth), ...(opts.headers || {}) }
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        msg = body.msg || body.message || body.error_description || body.error || msg;
      } catch {}
      throw new Error(msg);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  };

  /* Generate a genuinely blurred low-res preview JPEG so clear Prime screenshots are never exposed to the public */
  const makeBlurredPreview = (dataUrl) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = 180;
      const h = Math.max(220, Math.round((img.height / img.width) * w));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.filter = 'blur(12px)';
      ctx.drawImage(img, -16, -16, w + 32, h + 32);
      ctx.filter = 'none';
      ctx.fillStyle = 'rgba(8, 18, 74, 0.25)';
      ctx.fillRect(0, 0, w, h);
      resolve(c.toDataURL('image/jpeg', 0.6));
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
    isAdminSignedIn: () => !!getSession()?.access_token,
    signOut: () => saveSession(null),
    makeBlurredPreview,

    async signInAdmin(email, password) {
      const data = await request('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      saveSession({ access_token: data.access_token, refresh_token: data.refresh_token, user: data.user });
      return data;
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
        auth: getSession()?.access_token ? true : false,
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

      await request('/rest/v1/teams_private', {
        method: 'POST',
        auth: true,
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ team_id: row.id, hd_image: hdImage })
      });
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
