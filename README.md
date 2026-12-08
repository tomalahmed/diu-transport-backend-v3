# DIU Smart Transport (Backend)

Express API, MongoDB, and Socket.io realtime layer for DIU campus bus tracking, bookings, fines, and GPS simulation.

> Final Defense Project · Backend (Node + Express)

## Live demo

**Frontend:** [https://diu-smart-transport.vercel.app/](https://diu-smart-transport.vercel.app/)

| Side | URL |
|---|---|
| Frontend (Vercel) | https://diu-smart-transport.vercel.app/ |
| Backend (this repo, Render) | https://diu-transport-backend-v3.onrender.com |
| Health | https://diu-transport-backend-v3.onrender.com/api/health |

Deploy pairing: set `FRONTEND_URL` on Render to the Vercel origin; set `VITE_API_URL` / `VITE_SOCKET_URL` on Vercel to this API. See workspace `docs/DEPLOY_VERCEL_RENDER.md`.

---

## Screenshots

Ops / API surfaces are usually shown from the **admin UI**. Drop matching shots into `docs/screenshots/` with these **exact filenames** (same names as the client README so the gallery stays consistent).

| Filename | Screen |
|---|---|
| `ss-home.png` | Home / hero (frontend) |
| `ss-live-tracking.png` | Live Tracking map + socket updates |
| `ss-booking.png` | Seat booking |
| `ss-my-bookings.png` | My Bookings |
| `ss-notifications.png` | Arrival / fine notifications |
| `ss-admin-dashboard.png` | Admin dashboard |
| `ss-admin-trips.png` | Trips — Depart / Complete (starts GPS sim) |
| `ss-admin-boarding.png` | Boarding — Boarded / Not boarded |
| `ss-admin-fines.png` | Fines — Mark Paid |
| `ss-api-health.png` | Optional: `/api/health` browser or Postman |

```text
docs/screenshots/
  ss-home.png
  ss-live-tracking.png
  ss-booking.png
  ss-my-bookings.png
  ss-notifications.png
  ss-admin-dashboard.png
  ss-admin-trips.png
  ss-admin-boarding.png
  ss-admin-fines.png
  ss-api-health.png
```

### Preview (add files later)

![Live Tracking — ss-live-tracking.png](docs/screenshots/ss-live-tracking.png)

![Admin Trips — ss-admin-trips.png](docs/screenshots/ss-admin-trips.png)

![Admin Boarding — ss-admin-boarding.png](docs/screenshots/ss-admin-boarding.png)

![Admin Fines — ss-admin-fines.png](docs/screenshots/ss-admin-fines.png)

![API Health — ss-api-health.png](docs/screenshots/ss-api-health.png)

---

## What this API does

- REST under `/api/*` (routes, schedules, buses, auth, trips, bookings, fines, subscriptions, assistant, …)
- Socket.io: `busLocationUpdated`, `busStatusChanged`, `arrivalAlert`, `fineAdded`, `finePaid`, trip seat rooms
- GPS simulator: always-on **BUS-003** Route 3 demo; **Depart** starts a separate trip-bus sim from that trip’s route stops; **Complete** stops it (restores BUS-003 only if that was the trip bus)
- Arrival notifier with stop / phase / waypoint-rich payload
- No-show fines on Depart / Mark Not Boarded; unpaid fine can block booking
- Optional Gemini assistant (`GEMINI_API_KEY`) with rule-based fallback

---

## Tech stack

- Node.js (CommonJS) + Express 5
- MongoDB + Mongoose
- Socket.io
- bcryptjs sessions (bearer token)
- Nodemailer for local SMTP, Brevo HTTPS for Render free
- Better Auth for Google sign-in
- dotenv

---

## Getting started

### Prerequisites

- Node.js 18+
- MongoDB (local or Atlas)

### Install

```bash
cd diu-transport-backend-v3
npm install
cp .env.example .env   # Windows: copy .env.example .env
```

### Environment

Copy `.env.example` to `.env`. Leave secrets out of git. Render sets `PORT` and `NODE_ENV`; put the other values in the Render environment, not in the repo.

Local minimum:

```env
MONGO_URI=mongodb://127.0.0.1:27017/diu-transport
FRONTEND_URL=http://localhost:5173
SESSION_SECRET=change-this-to-a-random-string
```

`ADMIN_EMAIL` and `ADMIN_PASSWORD` are only for `npm run seed`.

Verification email:

- **Local:** Gmail SMTP (`SMTP_HOST`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`). App-password spaces are ignored. If SMTP is empty, the code is printed in the server log.
- **Render free:** SMTP ports 25, 465, and 587 are blocked. Set `BREVO_API_KEY` and `MAIL_FROM` (a sender verified in Brevo). Leave the SMTP variables empty. Registration saves the account and answers immediately; the code is sent after that.

Google sign-in needs `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL` (API origin, no path, no trailing slash). The Google redirect URI is `{BETTER_AUTH_URL}/api/auth/oauth/callback/google`.

Production `FRONTEND_URL` must be the Vercel origin (no trailing slash), comma-separated if you allow preview URLs. `GEMINI_API_KEY` is optional; without it the assistant uses rule-based answers.

### Seed & run

```bash
npm run seed
npm run dev      # node --watch server.js
npm start        # production
```

API base: `http://localhost:5000/api`  
Socket origin: `http://localhost:5000`

---

## Key routes (sample)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | Liveness |
| GET | `/api/buses/active` | Live fleet. The website asks for a student or teacher login before showing the map |
| POST | `/api/auth/register` | DIU email account. Sends a 6-digit code |
| POST | `/api/auth/verify-email` | Confirms the code and starts a session |
| POST | `/api/auth/login` | Student / teacher / admin. Email must be verified |
| GET/POST | `/api/bookings/*` | Seat booking + boarding helpers |
| GET/PATCH | `/api/fines/*` | Student fines / admin Mark Paid |
| POST | `/api/trips/:id/depart` | Running + start trip GPS sim |
| POST | `/api/subscriptions` | Arrival Wakeup Ping (auth) |

---

## Related frontend

UI lives in **`diu-transport-client-v3`**.

Live site: https://diu-smart-transport.vercel.app/

---

**Last updated:** 2026-12-08
