# Victory FTM — Real Multi-User Fantasy Teams Web App

**Victory FTM** ab **Local Demo Mode** ke saath-saath **Real Supabase Cloud Backend** support karta hai — jisse aapke upload kiye hue Prime screenshots, UPI QR code, prices, aur payment approvals **har customer ke phone** par live sync hote hain, aur locked Prime screenshots server par **securely protected** rehte hain jab tak aap approve na karo!

## Files
- `index.html`, `styles.css`, `app.js`, `manifest.json` — Main mobile-friendly PWA website.
- `assets/` — Aapka Victory FTM logo (`logo.png`, `logo-192.png`, `logo-256.png`, `logo-512.png`).
- `supabase-setup.sql` — Real PostgreSQL tables, Row Level Security (RLS), aur protected HD image unlock RPC functions.
- `cloud.js` — Zero-dependency Supabase REST & Auth client (pure `fetch()`).
- `config.js` — Yahan apna Supabase `SUPABASE_URL` aur `SUPABASE_ANON_KEY` daalein.

## Step 1: Real Cloud Backend Chalu Karna (Free Supabase — 5 Minutes)
1. [supabase.com](https://supabase.com) par free account banao → **New Project**.
2. Left menu → **SQL Editor** → **New Query** → `supabase-setup.sql` ka poora code paste karke **Run** dabao.
3. **Authentication → Users → Add user** me apna owner Email aur strong Password banao.
4. Naye user ka **UUID** copy karke SQL Editor me run karo:
   ```sql
   insert into public.admin_users (user_id) values ('APNA-USER-UUID-YAHAN');
   ```
5. **Project Settings → API** se **Project URL** aur **anon public key** copy karke `config.js` me paste kar do.

> **Security:** Locked Prime teams ka real HD screenshot `teams_private` table me rehta hai. Public visitors ko sirf pre-blurred thumbnail dikhta hai — clear HD screenshot sirf tab milta hai jab Owner Admin Panel se request **Approve** karta hai!

## Step 2: Permanent Direct Live Link Banana (Free)
- **GitHub Pages:** Is `victory-ftm` folder ko GitHub repo par push karo → Settings → Pages → Deploy from branch (`main`). Link: `https://<username>.github.io/victory-ftm/`
- **Netlify Drop:** `victory-ftm` folder (ya `victory-ftm.zip`) ko [app.netlify.com/drop](https://app.netlify.com/drop) par drag-and-drop karo.
