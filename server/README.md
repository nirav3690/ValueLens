# ValueLens Backend & Analytics Engine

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

# 3. Run End-to-End API Integration Tests (13 REST Endpoints)
npm test

# 4. Start the development server
npm start
# Server listens on http://localhost:5000
# Health check: http://localhost:5000/api/health
```

---

## 🧠 Core Engineering Modules Delivered by Nirav

### 1. Entitlement & Transaction Mapping Algorithm (`src/services/mappingEngine.js`)
- **MCC Matching**: Maps Merchant Category Codes (e.g. `5812`/`5814` for Dining, `4511` for Airlines, `5732` for Electronics).
- **Merchant Keyword Regex**: Detects vendors (Uber, DoorDash, Apple, Delta, Marriott, etc.).
- **Dynamic Cap Allocation**: Tracks consumed credits vs. remaining cycle allowance to prevent over-crediting.
- **Protection Detection**: Identifies durable electronic purchases (\$50+) and activates 90-day purchase protection against accidental damage/theft.

### 2. Underutilization Analytics Engine (`src/services/analyticsEngine.js`)
- Quantifies dollar value left on the table across:
  - Statement credits (dining, travel, hotel, entertainment).
  - Airport lounge visits (monetized at \$35 benchmark per visit).
  - Purchase protection coverage active on recent purchases.
- Calculates portfolio-wide ROI: $\text{Net Value} = \text{Total Claimed Benefits} - \text{Total Annual Fees}$.
- Identifies Top Unclaimed Perks sorted by highest missed value and cycle urgency.

### 3. Behavioral Nudge & Recommendation Engine (`src/services/nudgeEngine.js`)
- **Urgent Expiry Nudges**: Alerts users when monthly credits have $\le 10$ days remaining before resetting.
- **Spending Pattern Alignment**: Detects recent flight/hotel bookings and triggers reminders to use complimentary lounge passes.
- **Protection Confirmation**: Alerts users when a recent high-ticket purchase is safeguarded by card protection.
- **Annual Fee Gap Warning**: Prompts cardholders with heavy unclaimed balances to turn their membership net-positive.

### 4. Currency Exchange Normalization (`src/services/currencyService.js`)
- Integrates with live exchange rates with 1-hour caching and resilient offline fallback.
- Enables multi-currency evaluation (USD, INR, EUR, GBP, CAD, AUD).

---

## 📡 REST API Reference

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Service health & database connectivity status |
| `POST` | `/api/auth/register` | Public | Register new user, returns JWT token |
| `POST` | `/api/auth/login` | Public | Authenticate user, returns JWT token |
| `GET` | `/api/auth/me` | Bearer | Retrieve authenticated user profile |
| `PUT` | `/api/auth/preferences` | Bearer | Update user currency preference |
| `GET` | `/api/cards` | Public | Fetch master credit card catalog with preset benefits |
| `GET` | `/api/cards/my-cards` | Bearer | Get cards currently in user's portfolio |
| `POST` | `/api/cards/my-cards` | Bearer | Enroll a credit card into user's wallet |
| `DELETE` | `/api/cards/my-cards/:id` | Bearer | Remove card from portfolio |
| `POST` | `/api/transactions` | Bearer | Add single transaction & trigger auto-mapping |
| `POST` | `/api/transactions/batch` | Bearer | Bulk upload transaction statement |
| `GET` | `/api/transactions` | Bearer | Get transaction history with benefit match tags |
| `GET` | `/api/analytics/underutilization`| Bearer | Get full dollar analytics (snapshot + `monthlyUtilization`) |
| `GET` | `/api/analytics/history` | Bearer | Get monthly utilization history (`?months=6&currency=USD`) |
| `GET` | `/api/analytics/lounges` | Bearer | Lounge pass count, value, and access status |
| `GET` | `/api/analytics/protections` | Bearer | Active protected items & dollar coverage |
| `GET` | `/api/nudges` | Bearer | Get personalized smart nudges sorted by urgency |
| `PUT` | `/api/nudges/:id/status` | Bearer | Mark nudge as `read`, `dismissed`, or `redeemed` |

---

## 📋 Handoff Requirements for Team Members

### What **Akshay (Database & Dashboard)** Needs to Complete:
1. **Connect MongoDB Atlas**:
   - Provide the MongoDB Atlas connection URI string in `.env` (`MONGODB_URI=mongodb+srv://...`).
   - Run `npm run seed` to populate the `cards` collection on Atlas.
2. **Database Management**:
   - Verify indexing on `Transaction` (`userId`, `date`, `category`) and `UserCard` (`userId`, `cardId`).
   - If desired, create native MongoDB aggregation pipelines for historical monthly spend trends.
3. **Dashboard Visualizations**:
   - Consume the `/api/analytics/underutilization` endpoint to build charts (e.g. Recharts/Chart.js):
     - Donut chart: Claimed vs. Unclaimed Dollar Value.
     - Bar chart: Category breakdown (Dining, Travel, Lounge, Protection).
     - Net Value Card: Claimed Value minus Annual Fees.

### What **Achyut (Frontend & User Module)** Needs to Complete:
1. **Authentication UI**:
   - Build Register & Login pages calling `/api/auth/register` and `/api/auth/login`.
   - Store JWT token in `localStorage` or React Auth Context and attach header `Authorization: Bearer <token>`.
2. **Card Portfolio View**:
   - Fetch available cards from `/api/cards` and display cards currently owned via `/api/cards/my-cards`.
   - Provide a "Add Card" modal calling `POST /api/cards/my-cards`.
3. **Personalized Dashboard & Nudge Feed**:
   - Display the Top Unclaimed Benefits banner and Urgency badges.
   - Render the Nudge cards from `/api/nudges` with actionable buttons ("Dismiss" or "Claim").
4. **Transaction History View**:
   - Call `/api/transactions` and display transactions with badges (e.g., *+$38.50 Statement Credit Applied*, *Protected for 90 Days*).

