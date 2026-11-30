# fishbattery-web

Standalone website for Fishbattery Launcher.

## Pages

- `/` -> simple front page (`index.html`)
- `/download.html` -> latest stable download page from GitHub releases
- `/login.html` -> sign in / create launcher account
- `/account.html` -> account settings (display name/profile picture)
- `/upgrade.html` -> upgrade and billing actions against your auth API

## Run locally

```powershell
cd fishbattery-web
npm run dev
```

Then open:

- `http://localhost:5176/`
- `http://localhost:5176/download.html`
- `http://localhost:5176/login.html`
- `http://localhost:5176/account.html`
- `http://localhost:5176/upgrade.html`

## API configuration

The API address is set in one place, `config.js` (`API_BASE`), which every page loads first.
It currently points at `https://fishbattery-auth-api-production.up.railway.app`; when the site
runs on `localhost`, a local API on `http://localhost:3000` is tried as a fallback. If you move
the API to another host, also add the site's origin to the API's `CORS_ORIGIN`.

Homepage behavior:
- Primary download button tries to fetch latest stable Windows `.exe` from GitHub releases.
- If fetch fails, it falls back to `/download.html`.

## Deploy

Deploy this folder as a static site (Cloudflare Pages, Netlify, Vercel static, GitHub Pages, etc.).

