# ValueLens — Credit Card Benefit-Underutilization Analytics

**ValueLens** is a MERN-stack web application designed to help credit card users identify, quantify, and utilize unused card benefits across dining credits, travel credits, airport lounge visits, and purchase protection coverages.

---

## Team Modules & Status

| Member | Module | Scope | Status |
| :--- | :--- | :--- | :--- |
| **Nirav** | **Backend & Analytics** | Express.js REST APIs, JWT Auth & middleware, Entitlement Mapping Algorithm, Underutilization Analytics Engine, Monthly History API, Nudge Generator, Currency Service, Unit/API Tests, Postman Collection | Complete |
| **Akshay** | **Database & Dashboard** | MongoDB Atlas schema hardening & indexing, `DATABASE.md`, Analytics Dashboard (`client/`) | Integrated into `main` |
| **Achyut** | **Frontend & User** | React.js + Tailwind CSS authentication, card portfolio, transaction history, recommendations, and profile preferences | Implemented |

---

## Repository Structure

```text
ValueLens/
├── PROJECT_DESCRIPTION.md                  # Formal project specification & architecture
├── PRESENTATION.md                         # 12-slide presentation deck outline & script
├── .gitignore
├── client/                                 # React + Tailwind frontend and analytics dashboard
│   ├── README.md                           # Local setup and dashboard API contract
│   ├── src/dashboard/                      # AnalyticsDashboard, BenefitCharts, metrics
│   ├── src/pages/                          # Cards, transactions, recommendations, and profile
│   └── src/services/                       # API client and analytics response mapper
└── server/                                 # Nirav's Backend & Analytics Engine
    ├── DATABASE.md                         # Mongoose schemas, validations, & indexes
    ├── server.js                           # Express entry point
    ├── package.json
    ├── .env.example                        # Environment variable template
    ├── README.md                           # Detailed backend API & handoff guide
    ├── ValueLens_Postman_Collection.json   # Postman collection for API testing
    ├── src/
    │   ├── config/db.js                    # MongoDB connection + in-memory fallback
    │   ├── controllers/                    # Auth, Card, Transaction, Analytics, Nudge
    │   ├── data/seedData.js                # Preset card & benefit catalog
    │   ├── middleware/                     # JWT auth, validation, error handling
    │   ├── models/                         # Mongoose schemas + inMemoryStore
    │   ├── routes/                         # Express route definitions
    │   ├── services/                       # Mapping, Analytics, Nudge, Currency engines
    │   └── utils/seedDatabase.js           # Idempotent seed script for MongoDB
    └── tests/
        ├── analyticsEngine.test.js         # Core algorithm unit tests
        └── api.test.js                     # End-to-end REST API integration tests
```

---

## Quick Start (Backend & Analytics)

```bash
cd server
npm install
cp .env.example .env

# Run core algorithm unit tests
node tests/analyticsEngine.test.js

# Run end-to-end API integration tests
npm test

# Start the server (http://localhost:5000)
npm start
```

> **Note:** The backend includes an automatic in-memory fallback (`src/models/inMemoryStore.js`) so all endpoints and analytics tests work standalone even when no local MongoDB instance is running.

See [server/README.md](server/README.md) for the complete REST API endpoint reference and teammate handoff instructions.

## Run the frontend

Start the backend on port 5000, then run these commands from the repository root in a second terminal.

```bash
cd client
npm ci
npm run dev
```

Open the URL printed by Vite and create an account. See [client/README.md](client/README.md) for API configuration and checks.
