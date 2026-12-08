# GoodDay IT — Self-Service Onboarding & Troubleshooting Portal

A friendly, mobile-ready help portal for everyday work technology. Staff can search plain-language guides, follow interactive yes/no troubleshooting, and prepare a useful support request when self-service is not enough. Teams can see guide use, feedback, prepared escalations, and searches that found no answer.

## UX principles

- **People first:** acknowledge the problem and give a next step without blame.
- **Plain language:** use everyday words, explain what to do, and avoid unexplained technical terms.
- **Small, safe steps:** number actions and avoid asking users to disable security or share passwords.
- **A clear handoff:** when a guided fix is not enough, prepare a short summary of the checks already tried.
- **Useful measurement:** log searches with no matches as well as guide views, feedback, and explicit escalation requests.

### Before vs. after

| Before (technical) | After (plain language) |
| --- | --- |
| “Re-authenticate to the VPN client.” | “Open your company-approved secure connection app, disconnect, then sign in and connect again.” |
| “Configure MFA for your identity provider.” | “Connect your work account to the company-approved sign-in app on your phone. Approve a sign-in only when you started it.” |
| “Enable endpoint backup synchronization.” | “Choose your work folders in the approved storage app, then check that a recent file shows as uploaded.” |

## Project structure

```text
self-service-it-portal/
├── backend/
│   ├── app/
│   │   ├── database.py       # SQLite schema and persistence helpers
│   │   ├── logic.py          # Search ranking, flow traversal, analytics
│   │   └── main.py           # FastAPI routes and report export
│   ├── tests/
│   │   └── test_logic.py
│   └── requirements.txt
├── content/
│   ├── flows/flows.json      # Four guided decision trees
│   └── guides/               # Nine editable, structured JSON guides
└── frontend/
    ├── src/App.jsx           # React portal, guide, flow, and analytics views
    ├── src/styles.css        # Tailwind base plus responsive component styling
    └── package.json
```

## Data model

Guide and troubleshooting content stays in JSON so content owners can update wording without changing database records. SQLite stores activity:

- `guide_views`: one row each time a guide is opened.
- `searches`: the entered query and number of matches, including zero-result searches.
- `feedback`: yes/no rating and optional comment for a guide or flow.
- `escalations`: a flow identifier and the summary prepared for the user to share with IT.

“Self-service resolutions” count Yes feedback. The estimated ticket-deflection rate is `resolutions / (resolutions + prepared escalations)`. It is an estimate based on activity recorded in this portal, not a count of tickets in an external support system. Metrics include activity recorded since the database was created.

## Run locally (Windows)

Use two PowerShell terminals from the project directory.

### 1. Start the API

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --port 8015
```

The API is available at `http://127.0.0.1:8015`; interactive API documentation is at `http://127.0.0.1:8015/docs`. The SQLite database is created at `backend/portal.db` on first startup. Set `PORTAL_DB_PATH` to use another database file.

### 2. Start the web app

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). Vite forwards `/api` requests to the FastAPI server on port `8015`.

### Run the tests

```powershell
cd backend
python -m pytest
```

## API highlights

- `GET /api/guides`, `GET /api/guides/{slug}` — list and open guides.
- `GET /api/search?q=...` — ranked keyword search; non-empty queries are logged even when there are no matches.
- `GET /api/flows`, `POST /api/flows/{flow_id}/answer` — load and traverse the yes/no flows.
- `POST /api/feedback`, `POST /api/escalations` — record ratings and prepared support requests.
- `POST /api/ask` — retrieves a relevant guide summary and matching steps. It only uses portal content and needs no external model or API key.
- `GET /api/analytics` — adoption and content-gap metrics.
- `GET /api/analytics/export?format=markdown` (or `csv`) — download a QBR-ready snapshot.

The sample app is designed as a starter portal. Connect the escalation action to your organization’s approved ticketing workflow before using it as a support intake system.
