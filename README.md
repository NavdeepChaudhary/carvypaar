<p align="center">
  <img src="frontend/public/brand/carvypaar-logo.png" alt="CarVypaar" width="360">
</p>

<h3 align="center">Buy, sell and bid on used cars, live, with an AI that tells you what a car is really worth.</h3>

<p align="center">
  <a href="https://carvypaar.vercel.app"><b>Website</b></a> ·
  <a href="https://carvypaar-api.onrender.com/docs"><b>API docs</b></a> ·
  <a href="#5-how-it-is-built">Architecture</a> ·
  <a href="#11-run-it-on-your-computer">Run it locally</a> ·
  <a href="#15-api-reference">API reference</a>
</p>

---

## Contents

1. [CarVypaar in one minute](#1-carvypaar-in-one-minute)
2. [Who uses it, and what they can do](#2-who-uses-it-and-what-they-can-do)
3. [A tour of the website](#3-a-tour-of-the-website)
4. [How the main features work](#4-how-the-main-features-work)
5. [How it is built](#5-how-it-is-built)
6. [How signing in works](#6-how-signing-in-works)
7. [The technology, in plain words](#7-the-technology-in-plain-words)
8. [What the database stores](#8-what-the-database-stores)
9. [Where it runs (hosting)](#9-where-it-runs-hosting)
10. [How it is kept safe](#10-how-it-is-kept-safe)
11. [Run it on your computer](#11-run-it-on-your-computer)
12. [Tests and quality checks](#12-tests-and-quality-checks)
13. [Project folders](#13-project-folders)
14. [The mobile app](#14-the-mobile-app)
15. [API reference](#15-api-reference)
16. [Glossary](#16-glossary)
17. [Frequently asked questions](#17-frequently-asked-questions)
18. [Status and roadmap](#18-status-and-roadmap)

---

## 1. CarVypaar in one minute

**CarVypaar** ("vypaar" means *trade* in Hindi) is an online marketplace for used cars in India. It does three things:

| | What it means for people |
|---|---|
| 🚗 **Buy and sell** | Sellers list a car with photos and details. Buyers search and filter, save favourites, message the seller and make offers. |
| 🔨 **Live auctions** | A seller can auction a car instead of setting a fixed price. Bidders compete in real time: every bid shows up instantly on everyone's screen, with a countdown clock. |
| 🤖 **AI price check** | A machine-learning model estimates a fair market price for any car, with a likely price range and the reasons behind it. Every listing gets a badge: **Great deal**, **Fair price** or **Overpriced**. |

An **admin dashboard** lets the CarVypaar team approve new listings, manage users and auctions, and follow sales and growth.

**Think of it as** a classifieds site like OLX or CarDekho, combined with a live auction house and an independent price advisor.

> **Payments:** CarVypaar connects buyers and sellers but does not move money. When a sale is agreed (an accepted offer or a won auction), the two parties arrange payment and handover themselves. The platform records each sale and the commission it would earn (2% by default) for the admin's sales report.

---

## 2. Who uses it, and what they can do

There are three kinds of account. Everyone signs up as a **buyer**; any buyer can become a **seller** in one click; **admins** are appointed.

```mermaid
flowchart LR
    V([Visitor<br/>not signed in]) -->|sign up| B([Buyer])
    B -->|clicks Become a seller| S([Seller])
    A([Admin<br/>appointed by the team])
```

| Role | Can do |
|---|---|
| **Visitor** (not signed in) | Browse and search cars, watch live auctions, use the AI price check, read seller profiles |
| **Buyer** | Everything above, plus: save cars to favourites, make offers, message sellers, **bid in auctions**, get notifications (outbid, won, offer accepted…), and see their bids and offers in **My garage** |
| **Seller** | Everything a buyer can, plus: list cars for sale (up to 10 photos each), get an AI price suggestion while writing the listing, **start an auction** on their car, accept or reject offers, and reply to messages |
| **Admin** | Everything, plus the **admin dashboard**: approve or reject new listings, change roles or deactivate users, cancel auctions, and see statistics and sales |

---

## 3. A tour of the website

| Page | Address | What you see there |
|---|---|---|
| Home | `/` | Hero banner, live counters (cars for sale, live auctions, members), "Ending soon" auctions, newest cars |
| Buy a car | `/cars` | Search box, filters (make, model, price, year, km driven, fuel, gearbox, body type, condition, city), sorting, pages of car cards with deal badges |
| Car details | `/cars/123` | Photo gallery and a **360° spin view** (when there are 3+ photos), specs, seller, AI price check panel, save / offer / message buttons |
| Auctions | `/auctions` | Tabs: **Live**, **Upcoming**, **Ended**, each card with a countdown |
| Auction room | `/auctions/45` | Current bid, countdown, quick-bid buttons, live bid history, reserve status, connection indicator |
| Price check | `/price-check` | "What's my car worth?" form with a speedometer-style result |
| Sell | `/sell` | Listing form with live AI price suggestion and photo upload (sellers) |
| My garage | `/garage` | Your listings, favourites, bids (leading / outbid / won / lost), offers and messages |
| Profile | `/profile` | Name, phone, city, bio; "Become a seller" |
| Admin | `/admin` | Overview charts, listing review queue, users, auctions, sales (admins only) |
| Sign in / Register | `/login`, `/register` | Clerk sign-in (email + password, Google…) |
| Info pages | `/about`, `/auction-rules`, `/contact`, `/privacy`, `/terms` | Static information |

The site has a **light and a dark theme**, works on phones, respects the "reduce motion" accessibility setting, and has proper page titles, a sitemap and social-media preview images for search engines.

---

## 4. How the main features work

### 4.1 Listing a car (seller)

```mermaid
flowchart LR
    A[Seller fills in<br/>the sell form] --> B[AI suggests a price<br/>while they type]
    B --> C[Uploads up to 10 photos]
    C --> D{Approval<br/>required?}
    D -- yes --> E[Status: <b>pending</b><br/>only the seller sees it]
    E --> F{Admin reviews}
    F -- approve --> G[Status: <b>active</b><br/>visible to everyone]
    F -- reject with a reason --> H[Status: <b>rejected</b><br/>seller edits and resubmits]
    H --> E
    D -- no --> G
    G --> I[Sold / hidden / auctioned]
```

* Photos are checked to be real images, resized, converted to WebP and stripped of hidden data such as GPS location.
* **Approval** is on by default (`REQUIRE_LISTING_APPROVAL=true`), so spam never reaches the public site. Admins' own listings publish straight away.
* A listing is `pending`, `active`, `sold`, `inactive` (hidden by the seller) or `rejected`.

### 4.2 Buying at a fixed price

1. The buyer finds a car (search, filters, deal badges help).
2. They **save** it, **message** the seller ("Can I see it on Saturday?") or **make an offer** (an amount plus a note).
3. The seller is notified instantly and can **accept** or **reject**; the buyer can **withdraw**.
4. Once they agree, they meet and pay each other directly. The seller marks the car **sold**.

**View counts** are honest: a car's views go up once per device (a browser or the phone app), not on every refresh.

### 4.3 Live auctions

A seller turns their listing into an auction by choosing a **starting price**, a **bid increment** (minimum step between bids), an optional secret **reserve price** (the lowest price they will accept), and start and end times.

```mermaid
sequenceDiagram
    participant A as Bidder A (phone)
    participant S as CarVypaar server
    participant B as Bidder B (laptop)
    Note over A,B: Both have the auction room open, each with a live connection (WebSocket)
    A->>S: bid ₹5,10,000
    S->>S: checks the rules, saves the bid
    S-->>A: ✓ you're leading
    S-->>B: new bid ₹5,10,000 (screen updates instantly)
    B->>S: bid ₹5,20,000 with 90 s left
    S->>S: less than 2 minutes left → extend end time by 2 minutes
    S-->>A: you've been outbid · auction extended
    S-->>B: ✓ you're leading
    Note over S: At the end time the server closes the auction automatically
    S-->>B: 🏆 You won!
    S-->>A: Auction ended
```

The rules, in plain words:

| Rule | Why |
|---|---|
| The first bid must be at least the starting price; each later bid must beat the current one by at least the increment | Keeps bids meaningful |
| Sellers can't bid on their own car; the leader can't outbid themselves | Prevents price pumping |
| **Anti-sniping:** a bid in the last 2 minutes extends the auction by 2 minutes | Nobody can win by bidding in the final second; everyone gets a fair chance to respond |
| **Reserve price:** bidders only see *whether* it was met, not the amount. Below the reserve there is no sale, and the car goes back to a normal listing | Protects the seller |
| The server opens and closes auctions on its own, every second, and notifies the winner, the seller and everyone who lost | No one has to press "end" |
| Two bids at the same instant can't both win: each bid is saved with a "version check", so exactly one succeeds | Correctness under pressure (tested with 6 simultaneous bids) |

If the live connection drops (bad network), the page reconnects by itself, and bids still go through over a normal web request.

### 4.4 AI price check

```mermaid
flowchart LR
    I["Car details<br/>make · model · year · km · fuel · gearbox<br/>body type · condition · city"] --> M[Trained model]
    M --> E["Estimated price<br/>e.g. ₹6,40,000"]
    M --> R["Likely range (80% sure)<br/>₹5,90,000 – ₹6,95,000"]
    M --> F["Top reasons, e.g.<br/>+₹40k low km · −₹55k high age"]
    E --> D{"Compare with<br/>asking price"}
    D --> G["Great deal / Fair / Overpriced"]
```

* **What it learned from:** tens of thousands of example cars, both real Indian listings (the public CarDekho dataset) and a documented synthetic market, plus CarVypaar's own listings and sold auctions as they grow.
* **How it works:** a *gradient-boosted decision tree* model (scikit-learn). It looks at many small "if this, then that" rules learned from the examples and adds them up into a price.
* **The range is calibrated:** it was tested on cars the model had never seen and widened until about **80%** of real prices fall inside it ("conformal prediction"), so "likely range" means what it says.
* **Reasons:** for each feature, the app asks "how would the price change if this were a typical car?" and shows the biggest effects in rupees.
* **Badges:** **Great deal** when the asking price is at least 10% under the estimate, **Overpriced** at 12% or more over, otherwise **Fair price**.
* **Accuracy (hold-out test):** typical error ≈ ₹1.24 lakh (MAPE ≈ 18%), against ₹2.07 lakh for a naive "average price of that model" guess. Details: [ml/README.md](ml/README.md).

### 4.5 Notifications

Outbid, auction won or ended, new offer, offer accepted or rejected, new message, listing approved or rejected: each creates a notification. It appears **instantly** in the bell icon if you're online (over a live connection) and waits in your list if you're not.

---

## 5. How it is built

CarVypaar has the classic three layers: what you see (**frontend**), the brain that enforces the rules (**backend API**), and the memory (**database**). Around them sit a sign-in service, an AI model, and a few helpers.

```mermaid
flowchart TB
    subgraph Users
        W[💻 Web browser]
        P[📱 Phone app<br/>iOS / Android]
    end

    subgraph Vercel["Vercel (Mumbai)"]
        FE["<b>Website</b><br/>Next.js + React<br/>carvypaar.vercel.app"]
    end

    subgraph Render["Render (Singapore)"]
        API["<b>Backend API</b><br/>Python · FastAPI<br/>carvypaar-api.onrender.com"]
        ML[("AI price model<br/>(file loaded by the API)")]
        DB[("<b>PostgreSQL</b><br/>users, cars, bids…")]
        RD[("Redis<br/>live-event relay,<br/>rate limits")]
    end

    CL["<b>Clerk</b><br/>sign-in service"]
    GH["GitHub Actions<br/>tests on every change,<br/>keep-awake ping every 10 min"]

    W -- "pages" --> FE
    FE -- "/api/... (forwarded)" --> API
    W -. "live auction connection<br/>(WebSocket)" .-> API
    P -- "API calls + WebSocket" --> API
    W -- "sign in" --> CL
    P -- "sign in" --> CL
    API -- "checks sign-in tokens" --> CL
    API --- ML
    API --- DB
    API --- RD
    GH -. ping .-> API
```

**What each part does:**

* **Website (frontend):** the pages you see, built with **Next.js** (a React framework) and hosted on **Vercel**. Requests to `/api/...` are forwarded to the backend, so the site and its data appear to come from one address (this keeps the login cookie first-party and simple).
* **Backend API:** a **Python / FastAPI** server, and the only part allowed to change data. It checks who you are and what you're allowed to do, enforces the auction rules, runs the price model, stores photos, and pushes live updates over **WebSockets** (always-open connections, used for bids and notifications).
* **Database:** **PostgreSQL** keeps everything permanent: users, listings, photos, auctions, bids, offers, messages, notifications.
* **Redis:** a fast in-memory store used to relay live events between server processes and to count requests for rate limiting.
* **Clerk:** a specialist sign-in service. It handles passwords, "Continue with Google", email verification and password resets, so CarVypaar never stores a password.
* **AI model:** trained separately (in `ml/`) and saved as a file that the API loads and reloads when a new version appears.
* **GitHub Actions:** runs all the tests on every change, and pings the API every 10 minutes so the free server doesn't fall asleep.
* **Phone app:** a separate React Native app (in `mobile/`) that talks to the same API. See [section 14](#14-the-mobile-app).

**What happens when you open a car page:**

1. Your browser asks Vercel for `/cars/123`. Vercel returns the page.
2. The page asks for `/api/listings/123`. Vercel forwards that to the backend on Render.
3. The backend reads the car from PostgreSQL, adds the AI price insight, and returns it as JSON (structured data).
4. The page shows it, then sends `POST /api/listings/123/view` to count your view (once per device).

---

## 6. How signing in works

CarVypaar uses **Clerk** to prove who you are, then gives you its **own session** for everything else. This keeps passwords entirely out of CarVypaar while the API stays in control of roles and permissions.

```mermaid
sequenceDiagram
    participant U as You (browser/app)
    participant C as Clerk
    participant A as CarVypaar API
    U->>C: email + password (or Google)
    C-->>U: Clerk session token ("this is user X")
    U->>A: POST /api/auth/clerk with that token
    A->>A: verify signature, expiry, issuing site
    A->>C: look up X's verified email
    A->>A: find or create the CarVypaar account (new users are buyers)
    A-->>U: access token (15 min) + refresh token (7 days)
    Note over U,A: Every request carries the access token.<br/>Before it expires, the refresh token quietly gets a new pair.
```

* The **access token** is kept only in memory (never in storage a malicious script could read).
* The **refresh token** sits in a secure, script-proof cookie on the website (in the phone's encrypted keychain in the app). It is **rotated** on every use; if an old one is ever reused, all of that user's sessions are revoked (a sign that it was stolen).
* Admins are appointed by email (`ADMIN_EMAILS`) or created with a command-line tool.
* While the free server is waking up, sign-in keeps retrying for up to 90 seconds instead of failing.

---

## 7. The technology, in plain words

| Area | Technology | What it is / why it's used |
|---|---|---|
| Website | **Next.js 15**, **React 19**, **TypeScript** | React builds the screens from reusable pieces; Next.js adds routing, fast page loads and SEO; TypeScript catches mistakes before the code runs |
| Styling and motion | **Tailwind CSS**, **Framer Motion** | Consistent design with light/dark themes; smooth animations that respect "reduce motion" |
| Backend | **Python 3.11+**, **FastAPI**, **Pydantic v2** | A fast web framework that checks every incoming request against a strict schema and auto-generates the [interactive API docs](https://carvypaar-api.onrender.com/docs) |
| Database | **PostgreSQL** (SQLite for local development), **SQLAlchemy 2**, **Alembic** | SQLAlchemy maps Python classes to tables; Alembic applies database changes (migrations) safely and repeatably |
| Real time | **WebSockets**, **Redis** pub/sub | Instant bid and notification updates across several server processes |
| Sign-in | **Clerk** + CarVypaar JWT tokens | Outsourced, secure identity; CarVypaar's own short-lived tokens for permissions |
| AI | **scikit-learn**, **pandas**, **joblib** | Training and serving the price model |
| Mobile | **React Native**, **Expo** | One codebase for iOS and Android |
| Hosting | **Vercel** (website), **Render** (API, database, Redis), **GitHub Pages** (static preview) | Free tiers for a small launch |
| Quality | **pytest**, **Vitest**, **GitHub Actions** CI, `pip-audit`, `npm audit` | Automatic tests and security scans on every change |
| Packaging | **Docker**, docker-compose, **Caddy** | Run the whole stack anywhere with one command; automatic HTTPS on your own server |

---

## 8. What the database stores

```mermaid
erDiagram
    USER ||--o{ LISTING : sells
    USER ||--o{ FAVORITE : saves
    USER ||--o{ BID : places
    USER ||--o{ OFFER : makes
    USER ||--o{ MESSAGE : "sends / receives"
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ REFRESH_TOKEN : "has sessions"
    LISTING ||--o{ LISTING_IMAGE : "has photos"
    LISTING ||--o| AUCTION : "may be auctioned"
    LISTING ||--o{ FAVORITE : "saved by"
    LISTING ||--o{ OFFER : receives
    LISTING ||--o{ MESSAGE : "is about"
    LISTING ||--o{ LISTING_VIEW : "viewed by devices"
    AUCTION ||--o{ BID : collects
```

| Table | Holds |
|---|---|
| **User** | Name, email, phone, city, role (buyer/seller/admin), active flag, Clerk link |
| **Listing** | The car: title, make, model, year, km, fuel, gearbox, body type, condition, colour, city, price, description, features, status, views |
| **ListingImage** | Photo files and their order (the first is the cover) |
| **Auction** | Starting price, increment, secret reserve, start/end times, status, current price, winner |
| **Bid** | Who bid how much on which auction, and when |
| **Offer** | A buyer's offer on a fixed-price car and its status |
| **Message** | Buyer–seller conversations about a car |
| **Notification** | Alerts shown in the bell |
| **Favorite**, **ListingView**, **RefreshToken** | Saved cars, per-device view counting, login sessions |

---

## 9. Where it runs (hosting)

| Piece | Service | Notes |
|---|---|---|
| Website | **Vercel**, Mumbai region | `frontend/`, deployed automatically from GitHub |
| API | **Render** free web service, Singapore | Docker image from `deploy/render/api.Dockerfile`, health check `/api/health` |
| Database | Render free PostgreSQL | |
| Redis | Render free key-value store | |
| Sign-in | **Clerk** | Currently a *development* instance; switch to production keys before a public launch |
| Preview | **GitHub Pages** | A static, backend-less preview of the pages, published on every push to `main` |

**About the free server sleeping:** Render's free plan puts the API to sleep after about 15 minutes without traffic, and waking it takes 30–60 seconds. CarVypaar handles this in three ways:

1. A GitHub Actions job pings the API every 10 minutes to keep it awake ([keep-warm.yml](.github/workflows/keep-warm.yml)).
2. The website and the app **retry for up to 90 seconds** and show a "Waking up the server…" message.
3. A paid Render plan removes the problem entirely.

To host everything on your own server instead (one machine, automatic HTTPS with Caddy, two API workers sharing Redis), follow **[DEPLOYMENT.md](DEPLOYMENT.md)**. It covers setup, configuration, upgrades, backups, monitoring, scaling and a security checklist.

---

## 10. How it is kept safe

| Threat | Protection |
|---|---|
| Stolen passwords | No passwords stored at all (Clerk handles them, with brute-force protection and email verification) |
| Stolen sessions | 15-minute access tokens in memory only; refresh tokens in script-proof cookies, rotated on every use, with reuse detection that revokes every session |
| Someone giving themselves admin | New accounts are always buyers; role fields sent by users are ignored; every admin endpoint checks the role on the server |
| Malicious uploads | Only real JPEG/PNG/WebP accepted, size and pixel limits, everything re-encoded to WebP, hidden metadata (EXIF, GPS) removed |
| SQL injection | Only parameterised database queries; search text is escaped |
| Request flooding | Rate limits on every route, stricter on sign-in and bidding (10 bids per 10 s per connection) |
| Cross-site attacks | Strict CORS allow-list, Content-Security-Policy and other security headers, WebSocket origin checks, tokens never in URLs |
| Bad configuration in production | The API refuses to start with a weak secret, insecure cookies or a non-HTTPS origin |

The full list is in [Security notes](#security-notes) below.

---

## 11. Run it on your computer

### Option A: Docker (closest to production, uses PostgreSQL)

```bash
cp .env.example .env          # then set SECRET_KEY and POSTGRES_PASSWORD (and Clerk keys to sign in)
docker compose up --build
```

* Website: http://localhost:3000
* API docs: http://localhost:8000/docs
* Create an admin: `docker compose exec backend python -m app.cli create-admin --email you@example.com --name "Admin"`
* Demo data: `docker compose exec backend python -m app.cli seed --count 36`

### Option B: without Docker (SQLite)

**Backend** (Windows PowerShell shown; on macOS/Linux use `source .venv/bin/activate`):

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
alembic upgrade head                      # creates backend/carvypaar.db
python -m app.cli create-admin --email admin@example.com --name "Admin"
python ..\ml\scripts\train.py             # train the AI price model (~25 s); do this before seeding
python ..\ml\scripts\download_data.py     # optional: real CarDekho data
python -m app.cli seed --count 36         # optional demo sellers + listings
python -m app.cli seed-auctions --count 6 # optional demo auctions
uvicorn app.main:app --reload --port 8000
```

**Website** (new terminal):

```powershell
cd frontend
npm install
copy .env.example .env.local              # add NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY to enable sign-in
npm run dev                               # http://localhost:3000
```

**Phone app:** see [mobile/README.md](mobile/README.md).

### Setting up sign-in (Clerk)

1. Create an application at [dashboard.clerk.com](https://dashboard.clerk.com) and turn on the sign-in methods you want (email + password, Google…).
2. Copy the keys from **API keys**:
   * API (`.env`, Render): `CLERK_PUBLISHABLE_KEY=pk_...` and `CLERK_SECRET_KEY=sk_...`
   * Website (`frontend/.env.local`, Vercel): `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_...`
   * Phone app (`mobile/.env`): `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_...`, and enable **Native API** under *Native applications*
3. Restart the API and rebuild the website.

---

## 12. Tests and quality checks

```bash
cd backend
pytest --cov=app                 # auth, listings, auctions, WebSockets, ML, admin, security (90% coverage floor in CI)
python scripts/e2e_auction.py    # live end-to-end auction check (needs the API running)
cd ../ml && pytest               # ML pipeline tests
cd ../frontend && npm test       # unit tests (Vitest)
npm run typecheck && npm run build
cd ../mobile && npx tsc --noEmit # phone app typecheck
pip-audit -r ../backend/requirements.txt && npm audit --omit=dev   # dependency vulnerability scan
```

**Continuous integration** ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs on every push:

* backend tests with a 90% coverage floor;
* database migrations up, down and up again on real PostgreSQL, plus a seeded smoke test of the API;
* ML tests and a scikit-learn version check;
* website typecheck, unit tests and production build;
* `pip-audit` and `npm audit`;
* Docker image builds and docker-compose validation.

---

## 13. Project folders

```
CARVYPAAR/
├── frontend/                 # the website (Next.js)
│   └── src/
│       ├── app/              # one folder per page: cars, auctions, price-check, sell, garage, admin…
│       ├── components/       # Navbar, Hero, auction pieces, price gauge, admin charts, ui/ kit
│       ├── context/          # AuthContext (sign-in state), ThemeContext (light/dark)
│       ├── hooks/            # useSocket, useLiveAuction, useCountdown…
│       └── lib/              # API client, types, formatting, validation, SEO
├── backend/                  # the API (FastAPI)
│   ├── alembic/              # database migrations
│   ├── app/
│   │   ├── main.py           # app setup: CORS, rate limits, security headers, routes
│   │   ├── cli.py            # admin tools: create-admin, seed, export-training-data…
│   │   ├── core/             # settings, security (JWT), rate limiting
│   │   ├── models/           # database tables (User, Listing, Auction, Bid…)
│   │   ├── schemas/          # request/response shapes (Pydantic)
│   │   ├── services/         # business logic: auctions, listings, Clerk sign-in, storage, pricing
│   │   ├── realtime.py       # WebSocket rooms + Redis fan-out
│   │   └── api/routes/       # auth, users, listings, auctions, price, admin, ws
│   └── tests/                # pytest suite
├── ml/                       # AI price model: data, training, evaluation (see ml/README.md)
├── mobile/                   # iOS + Android app (Expo / React Native; see mobile/README.md)
├── deploy/                   # Render Dockerfile, Caddy config for self-hosting
├── .github/workflows/        # CI, keep-awake ping, GitHub Pages preview
├── docker-compose.yml        # local stack: database + API + website
├── docker-compose.prod.yml   # self-hosted production stack (Caddy, PostgreSQL, Redis)
├── render.yaml               # Render blueprint (API, database, Redis)
└── DEPLOYMENT.md             # production deployment guide
```

---

## 14. The mobile app

`mobile/` contains a native **iOS and Android** app built with **Expo** (React Native, TypeScript). It talks to the same API and uses the same accounts:

* Home, Buy (search, filters, car details, save, offers), Auctions with **live bidding**, Price check, My garage, Sign in.
* The refresh token is stored in the phone's encrypted keychain / keystore.
* It retries while the free server wakes and shows the same "Waking up the server…" banner.
* Store builds for Google Play and the App Store are made in the cloud with **EAS**, so no Mac is needed.

It is in testing (Expo Go on real phones); see [mobile/README.md](mobile/README.md) for running and building it.

---

## 15. API reference

Interactive docs with every field: **https://carvypaar-api.onrender.com/docs**. "Bearer" means the request must carry the access token.

### Accounts

| Method | Path | Auth | Notes |
|--------|------|------|-------|
| GET    | `/api/health` | – | liveness + database check |
| POST   | `/api/auth/clerk` | Clerk session token | sign in (creates or links the account); 20/min per IP |
| POST   | `/api/auth/refresh` | cookie or body | rotates the refresh token |
| POST   | `/api/auth/logout` | cookie or body | revokes the refresh token |
| GET / PATCH | `/api/users/me` | Bearer | own profile (name, phone, bio, location) |
| GET    | `/api/users/{id}` | – | public profile (no email/phone) |
| POST   | `/api/users/me/become-seller` | Bearer | buyer → seller |
| GET    | `/api/users/me/listings` · `/me/favorites` · `/me/bids` | Bearer | My garage |

### Listings, offers and messages

| Method | Path | Auth | Notes |
|--------|------|------|-------|
| GET    | `/api/listings` | optional | filters: `q, make, model, min/max_price, min/max_year, max_mileage, fuel_type, transmission, body_type, condition, location, listing_type, seller_id`; `sort`; `page`, `page_size` (≤48) |
| GET    | `/api/listings/makes` | – | makes → models for dropdowns |
| GET    | `/api/listings/{id}` | optional | hidden listings only visible to the owner/admin |
| POST   | `/api/listings/{id}/view` | optional | counts a view once per device (`cv_device` cookie) |
| POST   | `/api/listings` | seller/admin | 20/hour |
| PATCH / DELETE | `/api/listings/{id}` | owner/admin | `status`: active / inactive / sold; delete also removes photos |
| POST   | `/api/listings/{id}/images` | owner/admin | multipart `files`; max 10 per listing, 8 MB each |
| PUT    | `/api/listings/{id}/images/order` | owner/admin | `{image_ids: [...]}`; first is the cover |
| DELETE | `/api/listings/{id}/images/{image_id}` | owner/admin | |
| POST / DELETE | `/api/listings/{id}/favorite` | Bearer | idempotent |
| POST   | `/api/listings/{id}/offers` | Bearer | make an offer; notifies the seller |
| POST   | `/api/listings/{id}/messages` | Bearer | contact the seller |
| GET / PATCH | `/api/offers?box=received\|sent` · `/api/offers/{id}` | Bearer | seller: accepted/rejected · buyer: withdrawn |
| GET / POST | `/api/messages` · `/{id}/reply` · `/{id}/read` | Bearer | |
| GET / POST | `/api/notifications` · `/{id}/read` · `/read-all` | Bearer | |

### Auctions

| Method | Path | Auth | Notes |
|--------|------|------|-------|
| POST | `/api/listings/{id}/auction` | owner | `starting_price, bid_increment, reserve_price?, start_time?, end_time` |
| GET  | `/api/auctions?tab=live\|upcoming\|ended` | optional | live = ending soonest first |
| GET  | `/api/auctions/{id}` · `/bids` | optional | state, listing, recent bids, `my_max_bid` |
| POST | `/api/auctions/{id}/bids` | Bearer | `{amount}`: fallback when the WebSocket is down; 30/min |
| POST | `/api/auctions/{id}/cancel` | seller | only while there are no bids |
| WS   | `/api/ws/auctions/{id}` | auth message to bid | events: `snapshot`, `bid`, `status`, `bid_ok`, `error` |
| WS   | `/api/ws/notifications` | auth message first | events: `notification` |

**WebSocket protocol:** send `{"type":"auth","token":"<access>"}` first (tokens never go in the URL, where they'd end up in logs), then `{"type":"bid","amount":1250000,"ref":"x1"}`; `ref` comes back in `bid_ok` or `error`. `{"type":"ping"}` gets a `pong`.

### AI price predictor

| Method | Path | Notes |
|--------|------|-------|
| POST | `/api/predict-price` | public, 30/min. Body: `make, model, year, mileage, fuel_type, transmission, body_type, condition, location, asking_price?` → `estimated_price`, `low`/`high` (calibrated 80% range), `confidence`, top `factors` (₹ impact each), `deal` |
| GET  | `/api/predict-price/model` | model version, training data, hold-out metrics |

### Admin (admins only; everyone else gets 403)

| Method | Path |
|--------|------|
| GET | `/api/admin/stats` |
| GET | `/api/admin/listings?status=pending\|active\|sold\|rejected\|inactive\|all&q=&page=` |
| POST / DELETE | `/api/admin/listings/{id}/approve` · `/reject` (`{reason}`) · `/api/admin/listings/{id}` |
| GET / PATCH | `/api/admin/users` · `/api/admin/users/{id}` (`{role?, is_active?}`) |
| GET / POST | `/api/admin/auctions?status=` · `/api/admin/auctions/{id}/cancel` |
| GET | `/api/stats` (public homepage counters) |

### Security notes

* **Tokens:** 15-minute access JWT (memory only) plus a 7-day refresh JWT in an `httpOnly`, `SameSite=Lax` cookie scoped to `/api/auth`, stored by `jti` and **rotated** on every use; replaying a rotated token revokes every session for that user. Issuer and audience are verified.
* **Clerk tokens:** RS256 signature checked against the instance's published keys, plus issuer, expiry and that they were issued for one of our `CORS_ORIGINS`; only Clerk-verified emails can create or link an account.
* **Validation:** all input passes through Pydantic; unknown fields (such as `role`) are ignored on profile update.
* **Requests:** size limits (413 before parsing, including chunked uploads), rate limits (slowapi, Redis-backed in production), request IDs and access logs, trusted-proxy handling for real client IPs.
* **Headers:** CSP on the website and the API, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP, HSTS in production, and a sandboxed CSP on uploaded files.
* **Uploads:** content-type allow-list, bounded chunked reads, Pillow must parse the bytes, pixel cap against decompression bombs, re-encoded to WebP (strips EXIF/GPS); a batch with one bad file is rejected whole. Storage uses random file names and blocks path traversal.
* **WebSockets:** `Origin` checked against `CORS_ORIGINS` (blocks cross-site WebSocket hijacking), auth in the first message, 4 KB frame cap, 10 bids per 10 s per socket.
* **Production guards:** refuses to start with a weak `SECRET_KEY`, insecure cookies, non-HTTPS CORS or a non-PostgreSQL database.
* **Concurrency:** each bid is a compare-and-swap `UPDATE` guarded by `bid_count`, so simultaneous bids can't both win and a last-second bid can't be lost to the closer.

---

## 16. Glossary

| Term | Meaning |
|---|---|
| **API** | The set of web addresses the website and app call to read or change data (e.g. `GET /api/listings`) |
| **Frontend / backend** | Frontend = what runs in your browser or phone; backend = the server that holds the rules and the data |
| **JSON** | The text format the API uses to send data |
| **WebSocket** | A connection that stays open, so the server can push updates (new bids) instantly instead of waiting to be asked |
| **JWT (token)** | A signed digital pass that proves who you are on each request; it expires after a set time |
| **Refresh token / rotation** | A longer-lived pass used only to get new short-lived passes; it's replaced every time it's used |
| **Clerk** | The external service that handles sign-up, passwords and Google sign-in |
| **Migration** | A versioned, repeatable change to the database structure |
| **Reserve price** | The secret minimum a seller will accept in an auction |
| **Bid increment** | The minimum amount a new bid must beat the current one by |
| **Anti-sniping** | Extending an auction when someone bids in its final minutes |
| **Gradient boosting** | A machine-learning method that combines many small decision trees into one accurate predictor |
| **Conformal prediction** | A way to make a model's price range honest: tested on unseen cars and widened until it really covers 80% of them |
| **MAE / MAPE / R²** | Accuracy measures: average error in ₹, average error in %, and how much of the price variation the model explains (1.0 = perfect) |
| **CORS** | Browser rule controlling which websites may call the API |
| **Rate limiting** | Capping how many requests one person can make per minute, to stop abuse |
| **CI** | Continuous integration: automatic tests on every code change |
| **Expo / EAS** | Tools for building the phone app and producing App Store / Play Store builds in the cloud |

---

## 17. Frequently asked questions

**Why does the site sometimes take a minute to load data?**
The API runs on a free server that sleeps when unused. The first visitor wakes it (30–60 s); the site shows "Waking up the server…" and retries. A 10-minute ping keeps it awake most of the time.

**Does CarVypaar take payments?**
No. It connects buyers and sellers, and records each sale and the 2% commission it would earn in the admin's sales report. Online payments would be a future step.

**How accurate is the AI price?**
On cars it never saw during training, it is off by about ₹1.24 lakh on average (≈18%). It also shows an 80% range and a confidence level, so treat it as a well-informed second opinion, not a guarantee.

**Can a seller bid on their own car to push the price up?**
No. The server rejects it, and the leading bidder can't raise their own bid either.

**What if two people bid at exactly the same moment?**
Only one bid can win. The other is rejected with the new minimum ("Your bid must be at least ₹…"), so that bidder can simply bid again. This is tested automatically.

**What happens if nobody meets the reserve?**
The auction ends with no winner, and the car returns to the site as a normal listing.

**Who can see my phone number and email?**
Only you and admins. Public profiles show your name, city and photo.

**Can it run without Vercel and Render?**
Yes. `docker compose up` runs everything on one machine, and [DEPLOYMENT.md](DEPLOYMENT.md) covers a full production setup on your own server.

---

## 18. Status and roadmap

1. ✅ Project structure, Docker, database models, sign-in
2. ✅ Car listings: browse, details, sell, My garage
3. ✅ Live auctions with WebSockets (anti-sniping, auto-close, live notifications)
4. ✅ AI price predictor (training, calibrated ranges, explanations, deal badges)
5. ✅ Design polish, animations, admin dashboard
6. ✅ Tests, security hardening, CI, deployment guide
7. ✅ Free-tier hosting: Vercel + Render + Clerk, keep-awake ping, retry while waking
8. 🚧 iOS and Android app (Expo): built, now being tested on real phones
9. ⏭️ Next: Clerk production keys, Play Store / App Store release, online payments, retrained price model with more real data
