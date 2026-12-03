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

### 3.1. Entitlement & Cross-Card Mapping Algorithm
The engine evaluates each incoming transaction against card benefit criteria:
1. **Merchant Category Code (MCC) Filter**: Analyzes ISO MCC codes (`5812` Dining, `4511` Airlines, `7011` Hotels, `5732` Electronics, `5411` Groceries, etc.).
2. **Merchant Keyword Normalization**: Text pattern matching across clean merchant descriptors (`Uber`, `DoorDash`, `Delta`, `Apple`, `Disney+`, `Swiggy`, `SmartBuy`).
3. **Stateful Rolling Cycle Cap Enforcement**: Reads active `BenefitClaim` ledgers and cycle transactions prior to mapping so statement credits never exceed remaining monthly, quarterly, or annual caps.
4. **Cross-Card Opportunity Detection**: Evaluates every transaction against all other enrolled cards in the user's wallet to flag missed statement credits (`missedCardRecommendation`).
5. **Purchase Protection & Refund Guard**: Ignores negative/refund amounts (`amountUSD <= 0`) and activates 90-day purchase protection anchored to `tx.date` for eligible electronics/durables ($\ge \$50$).

### 3.2. Dollar Value Quantification & Issuer ROI Formulas
$$\text{Total Entitled Value} = \sum \text{Credit Caps} + (\text{Lounge Passes} \times \$35) + \text{Protected Cap}$$
$$\text{Total Unclaimed Value} = \text{Total Entitled Value} - \text{Total Claimed Value}$$
$$\text{Net Card ROI} = \text{Total Claimed Value} - \text{Total Annual Fees}$$

### 3.3. Behavioral Nudge Logic
The nudge engine classifies cardholder behavior across 6 trigger types:
- **Urgent Expiration (`URGENT_EXPIRY`)**: Fires when monthly credits have $\le 10$ UTC days left or card-anniversary credits are within 30 days of renewal.
- **Cross-Card Opportunity (`CATEGORY_OPPORTUNITY`)**: Surfaces recent transactions where switching to another owned card unlocks unused credits.
- **Completion Milestones (`UNCLAIMED_MILESTONE`)**: Prompts users at $\ge 50\%$ benefit utilization to finish remaining credit caps.
- **Lounge Reminders (`LOUNGE_REMINDER`)**: Detects travel spend and surfaces remaining airport lounge visits from `BenefitClaim`.
- **Protection Alerts (`PROTECTION_ALERT`)**: Confirms 90-day coverage following eligible electronics purchases.
- **Annual Fee Breakeven (`STATEMENT_CREDIT_GAP`)**: Guides net-negative cardholders toward high-value unclaimed credits.

---

## 4. Team Roles & Contributions

| Member | Module | Specific Deliverables | Status |
| :--- | :--- | :--- | :--- |
| **Nirav** | **Backend & Analytics** | Express REST APIs, JWT Auth & preferences, Stateful Rolling-Cap & Cross-Card Mapping Engine, Underutilization & Monthly History Analytics, Lounge/Claim Ledgers, Issuer ROI & Uplift Insights, Nudge Engine, Accuracy Benchmark, Postman Collection. | **Completed** |
| **Akshay** | **Database & Dashboard** | MongoDB Atlas schema hardening, validation & compound indexes (`DATABASE.md`), idempotent seed script, Recharts Analytics Dashboard (`Overview`, summary cards, monthly trend, donut/bar/breakdown charts). | **Merged to `main`** |
| **Achyut** | **Frontend & User** | React.js + Tailwind CSS Auth UI, `My cards` portfolio, `Transactions` ledger & add modal, `Recommendations` feed, `Profile` currency switcher, 15 client unit tests & Vite build. | **Merged to `main`** |

---

## 5. Testing & Verification Results
- **Entitlement Accuracy & Uplift Benchmark (`server/tests/accuracyBenchmark.js`)**:
  - **100.0% Precision, 100.0% Recall, 100.0% F1 Score** across an 18-transaction labeled suite (including rolling-cap exhaustion, refunds, protection thresholds, and cross-card missed credits).
  - Simulated nudge redemption lifted portfolio claimed value by **+20%** (+\$470 recovered).
- **Unit & API Integration Tests (`server/tests/analyticsEngine.test.js`, `server/tests/api.test.js`)**:
  - Verified auth/preferences, 6-card catalog, rolling cap clamping, cross-card recommendations, lounge visit logging, issuer insights, monthly history, refund guard, and demo portfolio seeding.
- **Frontend Tests & Build (`client/`)**:
  - 15/15 Node unit tests passing and clean Vite production build.

