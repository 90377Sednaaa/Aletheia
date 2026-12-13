# Deploying Aletheia to Render (100% Free, No Credit Card)

This repository includes a single-container `Dockerfile` (React SPA + FastAPI + Nmap) and a `render.yaml` Blueprint ready for Render's **Free** tier.

## 1. Deploy on Render

1. Sign in to [dashboard.render.com](https://dashboard.render.com) with your GitHub account.
2. Click **New +** -> **Blueprint** (or **Web Service**).
3. Connect your GitHub repository (`90377Sednaaa/Aletheia`) on branch `main`.
4. Render automatically detects `render.yaml` (free plan, Docker runtime, auto-generated `SECRET_KEY`, `/health` check).
5. Click **Apply** / **Create Web Service**.

First build takes ~3–5 minutes. Once live, you get a public HTTPS URL like `https://aletheia-xxxx.onrender.com`.

## 2. Optional: Persistent Database with Neon (100% Free)

Render Free uses an ephemeral disk, so SQLite resets when the container restarts/sleeps (your 6 demo accounts auto-seed on every boot). To keep targets, assessments, and findings permanently:

1. Create a free project at [neon.tech](https://neon.tech) (no credit card).
2. Copy the PostgreSQL connection string (`postgresql://...`).
3. In Render -> your `aletheia` service -> **Environment**, replace `DATABASE_URL` with your Neon connection string and click **Save Changes**.

## 3. Notes for Your Demo

- **Ready-to-use accounts** (auto-seeded on startup):
  - Admin: `admin@example.com` / `admin123`
  - Assessors: `assessor1@example.com` .. `assessor4@example.com` / `assessor123`
  - Viewer: `viewer1@example.com` / `viewer123`
- **Cold start:** Free Render services sleep after 15 minutes of inactivity; open the URL ~1 minute before your demo so it's warm.
- **Reports:** **HTML Report Preview** works 100% (and can be printed/saved as PDF from the browser). Server-side Playwright Chromium PDF export is disabled on the 512 MB free tier (`INSTALL_PLAYWRIGHT=false`).
- **Live scans:** Register an authorized public test target (e.g. `http://scanme.nmap.org`), or use **Assessments -> Import scan** to upload Nmap XML / OWASP ZAP JSON reports.
