# Deploying Aletheia to Hugging Face Spaces (100% Free)

Hugging Face Spaces' free Docker tier provides **2 vCPU and 16 GB RAM** with no credit card required — enough to run the React frontend, FastAPI backend, **live Nmap scans**, and **Playwright Chromium PDF report generation** in a single container.

## 1. Create a Space on Hugging Face

1. Go to [huggingface.co/new-space](https://huggingface.co/new-space).
2. Enter a Space name (e.g. `aletheia-security`).
3. Choose **Docker** as the Space SDK, and pick the **Blank** template.
4. Keep **CPU basic (2 vCPU, 16 GB RAM) — Free**.
5. Set visibility to **Public** (so your professor can open the URL directly).
6. Click **Create Space**.

## 2. Configure Secrets (Settings tab of your Space)

Open your Space -> **Settings** -> **Variables and secrets** -> **New secret**:

| Secret name | Required? | Value |
|---|---|---|
| `SECRET_KEY` | **Yes** | Any long random string (32+ chars), e.g. from `python -c "import secrets; print(secrets.token_hex(32))"` |
| `DATABASE_URL` | Recommended | Free PostgreSQL connection string from [neon.tech](https://neon.tech) so targets, assessments, and findings persist across Space restarts. If omitted, SQLite is used (resets on Space restart; all 6 demo accounts auto-seed every boot). |
| `ADMIN_PASSWORD` | Optional | Custom password for `admin@example.com` (defaults to `admin123`) |

> **AI features:** You don't need to put LLM API keys in Space secrets — sign in as `admin@example.com`, open **Settings**, and add your OpenRouter/OpenAI key there (it is encrypted at rest).

## 3. Push this repository to your Space

Hugging Face Spaces requires a small YAML header at the top of `README.md` on the Space repo (pointing to port `7860`). The cleanest way is to push your `main` branch to the Space remote:

```powershell
# 1. Add your Hugging Face Space as a git remote (replace YOUR_USER and YOUR_SPACE)
git remote add hf https://huggingface.co/spaces/YOUR_USER/YOUR_SPACE

# 2. Push main to the Space
git push hf main
```

When prompted for credentials, use your Hugging Face username and a **Write** access token from [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens).

Once pushed, open the Space's **Files -> README.md** in the Hugging Face web UI (or edit it on a `hf-deploy` branch) and prepend this frontmatter if Hugging Face asks for it:

```yaml
---
title: Aletheia
emoji: 🛡️
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
---
```

Hugging Face will automatically build the `Dockerfile` (~3–5 minutes on the first build) and serve the app at:

```
https://YOUR_USER-YOUR_SPACE.hf.space
```

## 4. Demo checklist for your professor

- **Ready-to-use accounts** (auto-seeded on startup):
  - Admin: `admin@example.com` / `admin123`
  - Assessors: `assessor1@example.com` .. `assessor4@example.com` / `assessor123`
  - Viewer: `viewer1@example.com` / `viewer123`
- **Public test target for live scans:** Register an authorized public test target such as `http://scanme.nmap.org` (cloud containers cannot reach your laptop's `localhost`).
- **Dual Mode:** You can also upload Nmap XML or OWASP ZAP JSON scan reports directly via **Assessments -> Import scan**.
