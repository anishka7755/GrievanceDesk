# SETUP: from zero to the first chunk (Windows). Each step has a success sign.

## What Docker is (plain words)
Your app needs a database, a web server and a background worker. Docker runs each one in its own sealed box called a container, built from a recipe called an image. `docker compose` starts all boxes together from one file (compose.yaml, created in chunk M1). A volume is a disk that survives restarts (database and uploads live there). So anyone can run the project with one command and get the same result.

## Step 1: check your PC (2 min)
Task Manager > Performance > CPU: "Virtualization: Enabled". If Disabled, turn on "Intel VT-x" or "AMD SVM" in BIOS, then continue.
Success: it says Enabled. Have about 10 GB free disk.

## Step 2: install Git and Docker Desktop (15 min)
Install Git for Windows (git-scm.com). Install Docker Desktop (docker.com), keep "Use WSL 2" ticked, restart the PC, open Docker Desktop and wait.
Success: Docker Desktop shows "Engine running" (green).

## Step 3: test Docker (2 min)
Open PowerShell and run:
  docker --version
  docker compose version
  docker run hello-world
Success: you see "Hello from Docker!". Do this before anything else; it is the biggest start risk.
Low RAM? Create %UserProfile%\.wslconfig with:
  [wsl2]
  memory=3GB
then run `wsl --shutdown` and reopen Docker Desktop.

## Step 4: place the kit (3 min)
Unzip the kit into a short path like C:\dev\grievance-desk (not inside OneDrive). Copy .env.example to .env (keep the fake values).
Success: the folder has AGENTS.md, .agents, docs, SETUP.md.

## Step 5: Git, private (5 min)
In that folder: `git init`, `git add .`, `git status`.
Success: AGENTS.md, .agents and docs/PROGRESS.md do NOT appear in the list (they are ignored on purpose). Then `git commit -m "Initial commit"`. Create an empty PRIVATE repository on GitHub, then follow GitHub's two lines (`git remote add origin ...`, `git push -u origin main`). Never make it public before submission rules say so. Never commit .env.

## Step 6: open in Antigravity and start (5 min)
Open the folder as the workspace root. Start a new conversation and paste the text of docs/FIRST_PROMPT.md.
Success: the agent reports status "no chunk started, next M1" and changes no files. Then type: next.
If it does not know /next, type: use the next skill.

## Docker commands you will use
  docker compose up --build        start everything (first run takes minutes)
  docker compose up --build -d     same, in the background
  docker compose ps                what is running (db, web, worker)
  docker compose logs -f web       watch a service's messages
  docker compose up --build --scale worker=2    two workers (escalation proof)
  docker compose down              stop, keep data
  docker compose down -v           stop AND wipe data (clean reset)
  docker compose run --rm web npm test    run tests inside the box
  docker system prune              free disk (asks first)

## Daily loop (six lines)
1 New Antigravity conversation. 2 `status`. 3 `next`. 4 Approve CORE plans after reading them. 5 Run the tests yourself and try the feature. 6 `explain`, then push to GitHub.

## Troubleshooting
- Docker will not start: re-check Step 1, run `wsl --update` in PowerShell, restart, try again.
- "port is already allocated": something uses the port. Change PORT in .env or stop the other program.
- `exec format error` or `\r` in scripts: a file has Windows line endings. .gitattributes forces LF; run `git add --renormalize .` and rebuild.
- Build is very slow or "no space left": run `docker system prune`.
- Database data looks stale: `docker compose down -v`, then up again.
- Skills or AGENTS.md not seen: open the folder root as workspace; check .agents/skills/next/SKILL.md exists. Antigravity may hide git-ignored files from the agent: look in its settings for an option about gitignored files and allow access, or tell me and we will move the files. (Not tested by me.)
- Agent skipped a step or built two chunks: stop it, paste docs/PROGRESS.md into a fresh conversation and say `status`.
- Docker truly impossible: fallback is native PostgreSQL 16 plus `npm run dev`; tell me and we adapt M1.

## What was not tested
I have not run Docker, Antigravity or the app. Only docs/schema.sql was run, on PostgreSQL 16 in a sandbox.
