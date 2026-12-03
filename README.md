# ValueLens — Credit Card Benefit Underutilization Analytics Engine

ValueLens is a full-stack **MERN** web application (`MongoDB`, `Express.js`, `React 19`, `Node.js`) that tracks credit card statement credits, airport lounge quotas, purchase-protection coverage windows, partner reward redemptions, and behavioral expiration nudges so cardholders recapture hidden card value.

---

## Live Deployment (Render)

| Service | URL | Notes |
| --- | --- | --- |
| **Frontend (Static Site)** | https://valuelens-8mr1.onrender.com/ | React + Vite SPA using `HashRouter` |
| **Backend API (Web Service)** | https://valuelens-api-koih.onrender.com/ | Express REST API (`/api/*`) + `/api/health` |

> **Deployment Note:** Ensure the backend service has `MONGODB_URI`, `JWT_SECRET`, and `CORS_ORIGIN=https://valuelens-8mr1.onrender.com` configured in Render, with `server` database seeded via `npm run seed`. Without `MONGODB_URI` reachable, `/api/health` runs in **Standalone In-Memory Mock** mode.

---

## Key Features

- **Card Benefit Mapping & Rolling Cap Engine**: Matches merchant names, MCC codes, and categories against enrolled card perks with cycle quotas and cap enforcement.
- **Interactive React SPA (`react-router-dom`)**: Landing page (`/`), authentication (`/signin`, `/signup`), analytics dashboard (`/overview`), card wallet (`/cards`), transactions & CSV batch import (`/transactions`, `/import`), cycle benefit tracker (`/benefits`), partner claims (`/claims`), issuer ROI (`/recommendations`), profile/currency preferences (`/profile`), and role-protected admin console (`/admin/*`).
- **Centralized Auth Context (`useContext`) & Route Guards**: Persistent JWT session state, automatic unauthorized recovery, currency preference sync, and member/admin workspace separation.
- **Custom Express Middleware Stack**: Request logging (`requestLogger.js`), CORS origin allow-listing, JSON/URL-encoded parsing, centralized error handler (`errorHandler.js`), JWT protection (`auth.js`), input validation (`validate.js`), and static API documentation (`express.static` serving `/api-guide.html`).
- **Database Dual-Mode Support**: Full MongoDB Atlas persistence across six collections (`User`, `Card`, `UserCard`, `Transaction`, `Nudge`, plus reward/claim models documented in [server/DATABASE.md](server/DATABASE.md)) with deterministic in-memory fallback for zero-setup tests.

---

## Team Module Ownership

| Team Member | Module | Key Responsibilities |
| --- | --- | --- |
| **Nirav** | Backend & Analytics | Express REST API, JWT authentication & RBAC, analytics/mapping/nudge/currency/claim engines, logging middleware, Postman collection, API integration & accuracy benchmark tests |
| **Akshay** | Database & Dashboard | MongoDB Atlas setup, schema validation & indexes ([server/DATABASE.md](server/DATABASE.md)), idempotent seeding, Overview KPI & Recharts analytics visualizations |
| **Achyut** | Frontend UI & Deployment | React pages, landing showcase, CSV import UX, admin views, CSS architecture, and Render deployment configuration ([render.yaml](render.yaml)) |

---

## Project Structure

```text
.
├── README.md
├── PROJECT_DESCRIPTION.md
├── PRESENTATION.md
├── render.yaml
├── client/
│   ├── package.json
│   └── src/
│       ├── App.jsx
│       ├── Auth.jsx
│       ├── main.jsx
│       ├── styles.css
│       ├── components/ui.jsx
│       ├── context/AuthContext.jsx
│       ├── dashboard/
│       │   ├── AnalyticsDashboard.jsx
│       │   ├── BenefitCharts.jsx
│       │   ├── Dashboard.jsx
│       │   ├── IssuerInsights.jsx
│       │   └── metrics.js
│       ├── data/dashboardDemo.js
│       ├── pages/
│       │   ├── AdminActivity.jsx
│       │   ├── AdminCatalog.jsx
│       │   ├── AdminOffers.jsx
│       │   ├── AdminOverview.jsx
│       │   ├── AdminUsers.jsx
│       │   ├── Benefits.jsx
│       │   ├── Cards.jsx
│       │   ├── Claims.jsx
│       │   ├── ImportStatement.jsx
│       │   ├── Landing.jsx
│       │   ├── Profile.jsx
│       │   ├── Recommendations.jsx
│       │   ├── Transactions.jsx
│       │   └── landing.css
│       ├── preview/Demo.jsx
│       └── services/
│           ├── analyticsService.js
│           ├── api.js
│           ├── rewardImages.js
│           ├── statementCsv.js
│           └── userService.js
└── server/
    ├── DATABASE.md
    ├── README.md
    ├── ValueLens_Postman_Collection.json
    ├── package.json
    ├── server.js
    ├── public/api-guide.html
    ├── tests/
    │   ├── accuracyBenchmark.js
    │   ├── analyticsEngine.test.js
    │   └── api.test.js
    └── src/
        ├── config/
        │   ├── db.js
        │   └── jwtSecret.js
        ├── controllers/
        │   ├── analyticsController.js
        │   ├── authController.js
        │   ├── cardController.js
        │   ├── nudgeController.js
        │   └── transactionController.js
        ├── data/
        │   ├── rewardOffers.js
        │   └── seedData.js
        ├── middleware/
        │   ├── auth.js
        │   ├── errorHandler.js
        │   ├── requestLogger.js
        │   └── validate.js
        ├── models/
        │   ├── BenefitClaim.js
        │   ├── Card.js
        │   ├── Nudge.js
        │   ├── RewardOffer.js
        │   ├── RewardWallet.js
        │   ├── Transaction.js
        │   ├── User.js
        │   ├── UserCard.js
        │   └── inMemoryStore.js
        ├── routes/
        │   ├── adminRoutes.js
        │   ├── analyticsRoutes.js
        │   ├── authRoutes.js
        │   ├── benefitRoutes.js
        │   ├── cardRoutes.js
        │   ├── nudgeRoutes.js
        │   ├── rewardRoutes.js
        │   └── transactionRoutes.js
        ├── services/
        │   ├── adminActivity.js
        │   ├── adminReporting.js
        │   ├── analyticsEngine.js
        │   ├── benefitCycles.js
        │   ├── claimService.js
        │   ├── currencyService.js
        │   ├── mappingEngine.js
        │   ├── nudgeEngine.js
        │   └── rewardCatalog.js
        └── utils/
            ├── cycleUtils.js
            ├── promoteAdmin.js
            └── seedDatabase.js
```

---

## Environment Variables

### Backend (`server/.env`)

Copy [server/.env.example](server/.env.example) to `server/.env`:

| Variable | Required | Default / Example | Description |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | Express server port (`10000` on Render) |
| `NODE_ENV` | No | `development` | `development` or `production` |
| `MONGODB_URI` | Prod | `mongodb://127.0.0.1:27017/valuelens` | MongoDB local or Atlas SRV connection string |
| `JWT_SECRET` | Prod | *(32+ char secret)* | Signing secret for JWT tokens |
| `JWT_EXPIRE` | No | `30d` | JWT expiration window |
| `EXCHANGE_RATE_API_KEY` | No | `mock_key` | Currency conversion key (built-in rates supported) |
| `BASE_CURRENCY` | No | `USD` | Default base reporting currency |
| `CORS_ORIGIN` | Prod | `https://valuelens-8mr1.onrender.com` | Comma-separated allowed CORS origins |

### Frontend (`client/.env.local`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Prod | `/api` | Override API base URL (e.g. `https://valuelens-api-koih.onrender.com/api`) |

---

## Installation & Running Locally

### 1. Backend API (`server/`)

```bash
cd server
npm install
npm run seed    # Optional when MONGODB_URI is configured
npm run dev     # Starts API on http://localhost:5000
```

### 2. Frontend Client (`client/`)

```bash
cd client
npm install
npm run dev     # Starts Vite dev server on http://localhost:5173
```

---

## Verification & Testing

### Backend Checks (`server/`)

```bash
cd server
npm test                              # End-to-end Express API integration suite
node tests/analyticsEngine.test.js    # Analytics calculation unit tests
npm run benchmark                     # Mapping & benefit accuracy benchmark
```

### Frontend Checks (`client/`)

```bash
cd client
npm test        # Runs client unit tests (node --test)
npm run build   # Builds production bundle into client/dist
```

---

## REST API Endpoints Summary

Import [server/ValueLens_Postman_Collection.json](server/ValueLens_Postman_Collection.json) into Postman for ready-to-run requests (including `400`, `401`, and `403` error test cases).

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/` | Public | API welcome metadata |
| `GET` | `/api-guide.html` | Public | Static API guide served via `express.static` |
| `GET` | `/api/health` | Public | Server & MongoDB connection health |
| `POST` | `/api/auth/register` | Public | Register a new member account |
| `POST` | `/api/auth/login` | Public | Authenticate user and issue JWT |
| `GET` | `/api/auth/me` | Bearer | Get current authenticated profile |
| `PUT` | `/api/auth/preferences` | Bearer | Update user currency & alert settings |
| `GET` | `/api/cards` | Public | Browse card catalog & benefit perks |
| `GET` | `/api/cards/my-cards` | Bearer | List user's enrolled cards |
| `POST` | `/api/cards/my-cards` | Bearer | Add a catalog card to user's wallet |
| `DELETE` | `/api/cards/my-cards/:id` | Bearer | Remove card (retains transaction history) |
| `POST` | `/api/transactions` | Bearer | Record transaction & map qualifying credits |
| `GET` | `/api/transactions` | Bearer | Retrieve user transaction history |
| `POST` | `/api/transactions/batch` | Bearer | Atomic CSV/batch transaction import |
| `POST` | `/api/transactions/demo-seed` | Bearer | Generate 6-month sample spend history |
| `GET` | `/api/benefits` | Bearer | Cycle benefit utilization per card |
| `POST` | `/api/benefits/:cardId/:benefitId/visits` | Bearer | Idempotently redeem a visit-based perk |
| `GET` | `/api/rewards` | Bearer | Points balance, reward catalog & claim receipts |
| `POST` | `/api/rewards/claims` | Bearer | Claim a partner reward offer |
| `GET` | `/api/analytics/underutilization` | Bearer | Full utilization summary & unused-credit breakdown |
| `GET` | `/api/analytics/history` | Bearer | Monthly utilization rate trend (`?months=6`) |
| `GET` | `/api/analytics/issuer-insights` | Bearer | Portfolio net value vs annual fees |
| `GET` | `/api/analytics/lounges` | Bearer | Airport lounge allocation status |
| `POST` | `/api/analytics/lounges/use` | Bearer | Record airport lounge visit |
| `GET` | `/api/analytics/protections` | Bearer | Purchase-protection coverage tracker |
| `GET` | `/api/analytics/claims` | Bearer | Benefit claims ledger |
| `POST` | `/api/analytics/claims` | Bearer | Record benefit claim |
| `GET` | `/api/nudges` | Bearer | Personalized expiration & optimization nudges |
| `PUT` | `/api/nudges/:id/status` | Bearer | Update nudge status (`read` / `dismissed`) |
| `GET` | `/api/admin/overview` | Admin | Platform metrics summary |
| `GET` | `/api/admin/users`, `/api/admin/users/:id` | Admin | User directory & account inspection |
| `GET` | `/api/admin/transactions`, `/api/admin/claims` | Admin | Cross-account activity logs |
| `POST` | `/api/admin/claims/:userId/:id/reverse` | Admin | Reverse a partner reward claim |
| `GET` / `POST` / `PUT` / `PATCH` | `/api/admin/offers*` | Admin | Manage reward offers & availability |
| `GET` / `POST` / `PUT` / `PATCH` | `/api/admin/cards*` | Admin | Manage card catalog & archive state |
