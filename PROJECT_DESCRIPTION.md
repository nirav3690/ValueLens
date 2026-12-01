# ValueLens: Benefit-Underutilization Analytics Engine
## Formal Project Description

---

## 1. Executive Summary
**ValueLens** is an intelligent MERN-stack financial technology web application engineered to solve a multi-billion-dollar inefficiency in consumer credit: **benefit underutilization**. Modern credit cards entice consumers with generous statement credits (dining, travel, streaming), VIP lounge access, and purchase protections. However, due to fragmented terms, obscure redemption cycles, and lack of visibility, consumers leave billions of dollars in entitled card perks unclaimed every year.

ValueLens bridges this gap by ingesting cardholder transaction history, executing rule-based and heuristic entitlement mapping algorithms, quantifying unclaimed dollar values in real time, and delivering targeted behavioral nudges that encourage timely utilization.

---

## 2. Problem Statement & Market Opportunity
- **Issuer Dilemma**: Card issuers invest heavily into premium benefit partnerships (e.g., DoorDash, Uber, Priority Pass, Saks), but struggle to quantify how much value cardholders actually extract. Low perceived benefit value directly correlates with cardholder churn and cancelled renewals.
- **Cardholder Friction**: Card members are overwhelmed by fine print, monthly caps, and calendar reset dates. Without proactive alerts, users pay $395 to $695 in annual fees while leaving $400+ in tangible value on the table.
- **The ValueLens Solution**: A unified dashboard and analytics engine that transforms static card benefits into proactive, dollar-quantified savings opportunities.

---

## 3. System Architecture & Methodology

```
┌────────────────────────────────────────────────────────┐
│             Frontend UI (React + Tailwind)             │
│        Dashboard • Nudges • Cards • Transactions       │
└───────────────────────────▲────────────────────────────┘
                            │ REST / JSON (JWT Auth)
┌───────────────────────────▼────────────────────────────┐
│              Backend REST API (Node.js/Express)        │
├────────────────────────────────────────────────────────┤
│ • Auth & Validation Middleware                         │
│ • Currency Conversion Engine (ExchangeRate API)        │
│ • Transaction Ingestion & Categorization               │
├────────────────────────────────────────────────────────┤
│                 ANALYTICS ENGINE CORE                  │
│ 1. Entitlement Mapping Algorithm (MCC & Keyword Regex) │
│ 2. Unclaimed Dollar Value Calculator                   │
│ 3. Behavioral Nudge & Recommendation Generator        │
└───────────────────────────▲────────────────────────────┘
                            │ Mongoose ODM
┌───────────────────────────▼────────────────────────────┐
│               MongoDB Database (Atlas)                 │
│ Users • Cards • UserCards • Transactions • Nudges     │
└────────────────────────────────────────────────────────┘
```

### 3.1. Entitlement Mapping Algorithm
The engine evaluates each incoming transaction against card benefit criteria:
1. **Merchant Category Code (MCC) Filter**: Analyzes ISO MCC codes (`5812` Dining, `4511` Airlines, `7011` Hotels, `5732` Electronics).
2. **Merchant Keyword Normalization**: Text pattern matching across clean merchant descriptors (`Uber`, `DoorDash`, `Delta`, `Apple`, `Disney+`).
3. **Dynamic Budget Cap Enforcement**: Maintains rolling cycle balances (monthly, quarterly, annual) to allocate statement credits without exceeding perk caps.
4. **Purchase Protection Qualification**: Detects durable electronic/appliance purchases exceeding \$50 and activates 90-day purchase protection against accidental damage and theft.

### 3.2. Dollar Value Quantification Formula
$$\text{Total Entitled Value} = \sum \text{Credit Caps} + (\text{Lounge Passes} \times \$35) + \text{Protected Asset Value}$$
$$\text{Total Unclaimed Value} = \text{Total Entitled Value} - \text{Total Claimed Value}$$
$$\text{Net Card ROI} = \text{Total Claimed Value} - \text{Total Annual Fees}$$

### 3.3. Behavioral Nudge Logic
The nudge engine classifies cardholder behavior and triggers timely notifications:
- **Urgent Expiration**: Fires when monthly credits (e.g., \$15 Uber Cash) have $\le 10$ days before reset.
- **Spending Opportunity**: Detects travel transactions and triggers reminders to utilize remaining airport lounge passes.
- **Protection Alerts**: Confirms automatic insurance coverage following high-value consumer electronics purchases.
- **Annual Fee Breakeven**: Guides users whose claimed perks are below their annual card fee to ensure positive ROI.

---

## 4. Team Roles & Contributions

| Member | Module | Specific Deliverables | Status |
| :--- | :--- | :--- | :--- |
| **Nirav** | **Backend & Analytics** | Express REST APIs, JWT Auth middleware, Entitlement Mapping Algorithm, Underutilization Analytics Engine, Nudge Logic, Currency Service, Unit & API Integration Test Suite, Postman Collection. | **100% Completed** |
| **Akshay** | **Database & Dashboard** | MongoDB Schemas (User, Card, Transaction, Nudge), Atlas Cloud Cluster, Aggregation pipelines, Dashboard visualizations (Claimed vs Unclaimed Donut, Category Bar Chart). | Ready for integration |
| **Achyut** | **Frontend & User** | React.js UI, Tailwind CSS layouts, User Auth flows (Login/Register), Card Portfolio manager, Transaction feed with benefit mapping tags, Responsive Nudge banner. | Ready for integration |

---

## 5. Testing & Verification Results
- **Unit Tests (`server/tests/analyticsEngine.test.js`)**:
  - Dining entitlement mapped with 100% confidence score.
  - Travel credit applied accurately up to card cap.
  - Purchase protection triggered for Apple Store MacBook purchase.
  - Nudge heuristics generated high-priority alerts based on calendar cycle.
- **REST API Integration Tests (`server/tests/api.test.js`)**:
  - 13 out of 13 endpoints verified with 0 failures.
  - Multi-currency normalization verified (USD converted to INR live).

