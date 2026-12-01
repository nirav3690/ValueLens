# ValueLens — Credit Card Benefit-Underutilization Analytics

**ValueLens** is a MERN-stack web application designed to help credit card users identify, quantify, and utilize unused card benefits across dining credits, travel credits, airport lounge visits, and purchase protection coverages.

---

## Team Modules & Status

| Member | Module | Scope | Status |
| :--- | :--- | :--- | :--- |
| **Nirav** | **Backend & Analytics** | Express.js REST APIs, JWT Auth & middleware, Entitlement Mapping Algorithm, Underutilization Analytics Engine, Nudge Generator, Currency Service, Unit/API Tests, Postman Collection | Complete |
| **Akshay** | **Database & Dashboard** | MongoDB Atlas integration, Mongoose indexing/aggregations, Dashboard chart components | Pending Integration |
| **Achyut** | **Frontend & User** | React.js + Tailwind CSS UI, Registration/Login, Card Portfolio, Transaction & Nudge Views | Pending Integration |

---

## Repository Structure

```text
ValueLens/
├── PROJECT_DESCRIPTION.md                  # Formal project specification & architecture
├── PRESENTATION.md                         # 12-slide presentation deck outline & script
├── .gitignore
└── server/                                 # Nirav's Backend & Analytics Engine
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
    │   └── utils/seedDatabase.js           # Seed script for MongoDB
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
