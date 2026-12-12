# CampusFlow AI

> **Your Campus. One Smart Platform.**

CampusFlow AI is a full-stack Smart Campus web application uniting students, faculty, club leaders, librarians, and administrators in a modern white, sky-blue, and cyan interface (with Light & Dark theme switching) powered by **Node.js**, **Express**, **SQLite (`node:sqlite`)**, and **Google Gemini (`@google/genai`)**.

---

## Core Modules

### 1. Verified Student Registration, Argon2id Auth & RBAC
- **Real Account Registration & Email Verification**: Students register with their own email address, password, enrollment/Student ID, college, department, academic year, semester, section, and optional profile details (`POST /api/auth/register/email`, `POST /api/auth/verify-email`, `GET /api/auth/verify-email-link`).
- **Configurable Providers**:
  - **Email Verification & Password Reset** via Resend HTTPS API (`RESEND_API_KEY`, `EMAIL_FROM`). In local development without an email key, a local preview verification code is surfaced on screen without logging secrets.
  - **Google Sign-In (OAuth 2.0)** (`GET /api/auth/google`, `/api/auth/google/callback`) enabled when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are configured.
  - **Phone OTP Authentication** (`POST /api/auth/otp/request`, `/api/auth/otp/verify`) enabled when `SMS_WEBHOOK_URL` or `SMS_API_KEY` is configured.
- **Security**: Salted **Argon2id** (`crypto.argon2Sync`) password and verification-code hashing, constant-time `crypto.timingSafeEqual` checks, HMAC-SHA256 signed `HttpOnly` `SameSite=Lax` (`Secure` on HTTPS) session cookies backed by persistent SQLite `sessions`, rate limiting, and RBAC (`student`, `faculty`, `club_leader`, `librarian`, `admin`).

### 2. Interactive Satellite Campus Map & Room Directory
- Bird's-eye **Satellite Campus Map** featuring 19 campus blocks & facilities, zoom/pan navigation, building selection (with zero automatic route lines), and a structured floor-by-floor directory covering 38+ classrooms, laboratories, lecture halls, seminar suites, and support facilities.
- Transparent occupancy & timetable status (`Available`, `Occupied`, `Scheduled`, `Data Unavailable`) with explicit `dataSource` labels and authorized staff update controls (`PATCH /api/rooms/:id`, `PUT /api/rooms/buildings/:id`, `POST /api/rooms/sensor-ingest`).

### 3. Gemini AI Campus Assistant
- Floating assistant widget starts **closed by default** and opens only when clicked.
- Multi-turn conversation grounded in the persistent campus SQLite catalog and active user profile (`POST /api/ask`, `POST /api/ai/chat`).

### 4. Smart Library Catalogue & Shelf Locator
- 35 engineering textbooks and exam prep titles with **Block, Floor, Shelf Number, Rack Number, Book ID**, search & filters, book requests, borrowing history, and librarian issue/return tools.

### 5. Digital Noticeboard & Real-Time SSE Notifications
- Academic notices organized by institution (`RGPV`, `JNCT`, `LNCT Group`, `Campus`), semester, and category with official portal links (`https://www.rgpv.ac.in`), bookmarks, and Gemini AI summarization (`POST /api/ai/summarize-notice`).
- **Server-Sent Events (`GET /api/campus/notifications/stream`)**: Real-time unread notification counter and per-section badges that strictly hide when `0` and automatically mark entity-specific alerts read when you open a notice, engage with a community thread, inspect Smart Library reminders, click a notification, or select **Mark all read**.

### 6. Student Community, Quiz Arena, Clubs & Faculty
- **Student Community**: Discussions, campus FAQs, likes, bookmarks, replies with real-time notifications, reporting, and moderation.
- **Live Branch-Wise MCQ Quiz Arena**: 12 categories (`CSE`, `IT`, `AIML`, `ECE`, `Mechanical`, `Civil`, `Electrical`, `Engineering Mathematics`, `Physics`, `Chemistry`, `Programming`, `General Aptitude`), `Easy`/`Medium`/`Hard`, live timers, instant **Green/Red** answer feedback, forfeit confirmation, and full reviewable results.
- **Clubs & Faculty Directory**: 13 student clubs & organizations, event publishing, and 12 departmental faculty roster entries.

---

## Local Setup & Mobile Wi-Fi Testing

1. Configure `.env` (copy from `.env.example`):
   ```env
   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   HOST=0.0.0.0
   PORT=3000
   SESSION_SECRET=replace_with_a_long_random_secret
   ```
2. Install dependencies & start:
   ```bash
   npm install
   npm start
   ```
3. Open on your computer: `http://localhost:3000`
4. Open on your **mobile phone on the same Wi-Fi network**: check the `Mobile Wi-Fi URL` printed on startup (e.g., `http://192.168.x.x:3000`) and ensure Windows Firewall allows inbound Node/TCP traffic on your configured `PORT`.

---

## Deploying Over Public HTTPS (Render / Docker / Any Cloud)

CampusFlow AI binds to `0.0.0.0`, trusts reverse proxy TLS headers (`app.set("trust proxy", 1)`), redirects HTTP traffic when `FORCE_HTTPS=true`, sets `Secure` (`SameSite=None` when cross-origin HTTPS) session cookies automatically, supports optional split-origin `CORS_ORIGIN`, and includes both a [`Dockerfile`](Dockerfile) and [`render.yaml`](render.yaml) blueprint with persistent SQLite storage (`/var/data/campusflow.db`) and `NODE_VERSION=26.14.0`:

1. **Render Web Service (Recommended)**:
   - Push this project folder to a GitHub repository.
   - In Render Dashboard, select **New -> Blueprint** (or **New -> Web Service**) and connect the repository (`render.yaml` configures `NODE_VERSION=26.14.0`, persistent disk `/var/data`, `FORCE_HTTPS=true`, and `/api/health`).
   - Add your secret environment variables in Render Dashboard (`GEMINI_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, and optionally `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `CORS_ORIGIN`).
   - Open your generated `https://...onrender.com` URL on mobile data, external Wi-Fi, and laptops.
2. **Docker Container**:
   ```bash
   docker build -t jnct-campusflow-ai .
   docker run -p 3000:3000 --env-file .env -v campusflow_data:/app/data jnct-campusflow-ai
   ```
