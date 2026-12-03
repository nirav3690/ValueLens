# ValueLens Backend & Analytics Engine

## Catalog administration and benefit tracking

With MongoDB configured, register an account and run `npm run admin:promote -- email@example.com` from `server/` as the database operator. Sign in with that account to open **Admin catalog**. Public registration always creates a regular user. Set a private `JWT_SECRET` of at least 32 characters to retain sessions across server instances and restarts. The server uses a process-local random key when a sufficiently long secret is absent.

To try the administrator UI in the in-memory development server, set `NODE_ENV=development`, `VALUELENS_LOCAL_ADMIN_EMAIL`, and `VALUELENS_LOCAL_ADMIN_PASSWORD` (at least 12 characters) before starting the server. With this test account enabled, the server listens on loopback. The account exists in the in-memory store only.

- `GET /api/admin/cards`, `POST /api/admin/cards`, `PUT /api/admin/cards/:id`, and `PATCH /api/admin/cards/:id/archive` require an administrator. Existing enrollments keep archived templates. Template edits apply to the current catalog used by existing enrollments.
- `GET /api/benefits` returns enrolled cards and current UTC cycle balances. Monthly statement credits use one twelfth of their annual catalog allowance.
- `POST /api/benefits/:cardId/:benefitId/visits` records one lounge visit for the signed-in card owner. Send a unique `requestId` for each visit and reuse it when retrying that visit.
- `GET /api/rewards` returns the simulated catalog, current points balance, sources, and 20 recent claims. Demo points are based on current-cycle unused statement credits at 100 points per US dollar. Lounge and purchase protection benefits are excluded.
- `POST /api/rewards/claims` uses a server-priced `offerId` and a client-generated `requestId`. Reusing an ID returns the original receipt. The demo wallet is separate from card balances, and all claims are local simulations.

> **Module Owner:** Nirav (Backend & Analytics)  
> **Tech Stack:** Node.js, Express.js, JWT, ExchangeRate-API, Mongoose (MongoDB)

ValueLens is an intelligent financial analytics platform designed to solve credit card benefit underutilization. This backend serves REST APIs, processes transaction history, maps spend against benefit entitlements, quantifies unclaimed dollar values, and generates behavioral engagement nudges.

---

## 🚀 Quick Start (Running Nirav's Module Standalone)

Nirav's backend is architected to run **100% independently**. It includes built-in in-memory fallback persistence, meaning **you do not need a running MongoDB daemon or frontend to test and verify every endpoint**.

```bash
# 1. Navigate to server directory
cd server

# 2. Run automated Unit Tests (Algorithms & Heuristics)
node tests/analyticsEngine.test.js

# 3. Run Mapping Accuracy & Engagement Uplift Benchmark
npm run benchmark

# 4. Run End-to-End API Integration Tests (15+ REST Flows)
npm test

# 5. Start the development server
npm start
# Server listens on http://localhost:5000
# Health check: http://localhost:5000/api/health
```

---

## 🧠 Core Engineering Modules Delivered by Nirav

### 1. Entitlement & Cross-Card Mapping Engine (`src/services/mappingEngine.js`, `src/services/claimService.js`)
- **MCC & Keyword Matching**: Maps Merchant Category Codes (`5812`/`5814` Dining, `4511` Airlines, `7011` Hotels, `5732` Electronics, `5411` Groceries, etc.) and merchant keywords across 6 seeded cards (including Chase Sapphire Reserve, Amex Platinum, Amex Gold, Capital One Venture X, HDFC Infinia Metal, and Citi Strata Premier).
- **Stateful Rolling Cap Enforcement**: Computes active cycle claimed balances (`BenefitClaim` + cycle transactions) before mapping so repeated spend never exceeds statement credit caps.
- **Cross-Card Opportunity Detection**: Evaluates every transaction against all enrolled cards in the wallet and populates `missedCardRecommendation` whenever another owned card would have unlocked higher statement credits.
- **Refund & Protection Rules**: Enforces non-negative credits on refunds/reversals (`amountUSD <= 0`) and activates 90-day purchase protection anchored to `tx.date` on electronics/durables (\$50+).

### 2. Underutilization, Monthly History & Issuer ROI Engine (`src/services/analyticsEngine.js`)
- Quantifies dollar value across statement credits, airport lounge visits (monetized at \$35/visit, backed by `BenefitClaim`), and rolling 90-day purchase protection coverages.
- Computes historical monthly utilization series (`monthlyUtilization`) and portfolio-wide net ROI (`Total Claimed Benefits - Total Annual Fees`).
- Provides `calculateIssuerInsights` with per-card fee-breakeven status (`net_positive` vs `at_risk`), cross-card missed optimization totals, category gap rankings, and nudge engagement/redemption uplift funnel metrics.

### 3. Behavioral Nudge & Recommendation Engine (`src/services/nudgeEngine.js`)
- **Urgent Expiry (`URGENT_EXPIRY`)**: Alerts users on monthly credits with $\le 10$ UTC days remaining or card-anniversary credits within 30 days of renewal.
- **Cross-Card Optimization (`CATEGORY_OPPORTUNITY`)**: Flags recent spend placed on a lower-value card when another enrolled card has unused credits.
- **Completion Milestones (`UNCLAIMED_MILESTONE`)**: Nudges users at $\ge 50\%$ utilization to finish remaining benefit caps.
- **Lounge Reminders (`LOUNGE_REMINDER`), Protection Alerts (`PROTECTION_ALERT`), & Annual Fee Gap (`STATEMENT_CREDIT_GAP`)**.

### 4. Currency Exchange Normalization (`src/services/currencyService.js`)
- Integrates with live exchange rates with 1-hour caching and resilient offline fallback across `USD`, `INR`, `EUR`, `GBP`, `CAD`, `AUD`, `SGD`.

---

## 📡 REST API Reference

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Service health & database connectivity status |
| `POST` | `/api/auth/register` | Public | Register new user, returns JWT token |
| `POST` | `/api/auth/login` | Public | Authenticate user, returns JWT token |
| `GET` | `/api/auth/me` | Bearer | Retrieve authenticated user profile |
| `PUT` | `/api/auth/preferences` | Bearer | Update user currency preference |
| `GET` | `/api/admin/overview` | Admin | Platform account and activity totals plus recent registrations |
| `GET` | `/api/admin/users` | Admin | Search accounts with `search` and `page`, returning 20 accounts per page |
| `GET` | `/api/admin/users/:id` | Admin | Account profile, enrolled cards, and up to 10 recent transactions and demo claims |
| `GET` | `/api/admin/transactions` | Admin | All-account transaction search with `search`, optional `userId`, and `page` |
| `GET` | `/api/admin/claims` | Admin | All-account demo claim search with `search`, optional `userId`, and `page` |
| `POST` | `/api/admin/claims/:userId/:id/reverse` | Admin | Reverse a demo claim and return its points once, retaining the receipt |
| `GET` | `/api/admin/offers` | Admin | Available and removed demo reward offers |
| `POST` | `/api/admin/offers` | Admin | Create an offer with title, description, category, valueUSD, and points |
| `PUT` | `/api/admin/offers/:id` | Admin | Edit an offer, retaining the price recorded on previous receipts |
| `PATCH` | `/api/admin/offers/:id/availability` | Admin | Remove or restore an offer using boolean `archived` |
| `GET` | `/api/cards` | Public | Fetch master credit card catalog with preset benefits |
| `GET` | `/api/cards/my-cards` | Bearer | Get cards currently in user's portfolio |
| `POST` | `/api/cards/my-cards` | Bearer | Enroll a credit card into user's wallet |
| `DELETE` | `/api/cards/my-cards/:id` | Bearer | Remove card from portfolio |
| `POST` | `/api/transactions` | Bearer | Add single transaction with rolling caps & cross-card check |
| `POST` | `/api/transactions/batch` | Bearer | Bulk upload transaction statement with rolling caps |
| `POST` | `/api/transactions/demo-seed` | Bearer | Seed 3 cards, 6-month transactions & 2 lounge visits for demo |
| `GET` | `/api/transactions` | Bearer | Get transaction history with benefit & missed-card tags |
| `GET` | `/api/analytics/underutilization`| Bearer | Get full dollar analytics (snapshot + `monthlyUtilization`) |
| `GET` | `/api/analytics/history` | Bearer | Get monthly utilization history (`?months=6&currency=USD`) |
| `GET` | `/api/analytics/issuer-insights` | Bearer | Get card ROI, cross-card misses, and nudge uplift metrics |
| `GET` | `/api/analytics/lounges` | Bearer | Lounge pass count, used passes, and remaining value |
| `POST` | `/api/analytics/lounges/use` | Bearer | Log airport lounge visits into `BenefitClaim` |
| `GET` | `/api/analytics/protections` | Bearer | Active protected items, coverage & `daysRemaining` |
| `GET` | `/api/analytics/claims` | Bearer | List active cycle `BenefitClaim` records |
| `POST` | `/api/analytics/claims` | Bearer | Record a manual benefit redemption into `BenefitClaim` |
| `GET` | `/api/nudges` | Bearer | Get personalized smart nudges sorted by urgency |
| `PUT` | `/api/nudges/:id/status` | Bearer | Update nudge status (`read`, `dismissed`, `redeemed`; optional `syncClaim: true`) |

---

## 📋 Follow-Up Integration Notes for Team Members

### **Akshay (Database & Dashboard)**:
1. Re-run `npm run seed` against MongoDB Atlas to upsert the 3 newly added catalog cards (`American Express Gold`, `HDFC Infinia Metal`, `Citi Strata Premier`).
2. Update `server/DATABASE.md` for `Transaction.missedCardRecommendation` and `Nudge.statusUpdatedAt`.
3. Surface `summary.netPortfolioValue` / `cardAnalytics` ROI and consume `GET /api/analytics/issuer-insights`, `GET /api/analytics/lounges`, and `GET /api/analytics/protections` on the Overview/Insights dashboard.

### **Achyut (Frontend & User Module)**:
1. Add a **Per-Card Benefits & Fee-Breakeven ROI** view on `My cards` using `cardAnalytics` + a **Log Lounge Visit** action (`POST /api/analytics/lounges/use`).
2. Add **CSV/JSON Statement Upload** (`POST /api/transactions/batch`), a **"Load Demo Data"** button (`POST /api/transactions/demo-seed`), and display `tx.missedCardRecommendation` badges on `Transactions`.
3. Add a **Protection Vault** / **Lounge Tracker** panel using `/api/analytics/protections` & `/api/analytics/lounges`, and pass `syncClaim: true` when marking actionable nudges redeemed.

