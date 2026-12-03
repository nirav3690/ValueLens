# ValueLens: Presentation Deck Outline & Script
## Benefit-Underutilization Analytics Engine

---

### Slide 1: Title & Team
- **Title**: ValueLens — Turning Unclaimed Credit Card Benefits into Engagement & ROI
- **Subtitle**: MERN-Stack Benefit-Underutilization Analytics & Behavioral Nudge Platform
- **Team Members & Roles**:
  - **Nirav** – Backend Architecture & Analytics Engine
  - **Akshay** – Database Architecture & Dashboard Analytics
  - **Achyut** – Frontend Experience & User Interface
- **Course**: Web and Mobile Development

---

### Slide 2: The Problem — The "$3 Billion" Table
- **The Issue**: Premium cards promise \$1,000+ in annual perks (dining, travel, streaming, lounges, protection).
- **The Reality**: The average cardholder leaves over \$400/year in unclaimed benefits on the table due to obscure reset dates, fine print, and lack of real-time visibility.
- **The Pain Points**:
  - **Cardholders**: Frustrated by paying \$395–\$695 annual fees without seeing positive ROI.
  - **Card Issuers**: Suffer high churn and inability to demonstrate value retention.

---

### Slide 3: The ValueLens Solution
- **Core Value Proposition**:
  1. **Automated Entitlement Mapping**: Links every card transaction to eligible statement credits.
  2. **Dollar Quantification**: Calculates exact claimed vs. unclaimed dollars in real time.
  3. **Behavioral Nudge Engine**: Sends smart, non-intrusive prompts before monthly/annual benefits expire.
  4. **Holistic Coverage**: Tracks statement credits, airport lounge passes, and 90-day purchase protections.

---

### Slide 4: System Architecture
- **MERN Stack**:
  - **Frontend**: React.js, Tailwind CSS, Lucide Icons, Responsive Mobile-First Design.
  - **Backend**: Node.js, Express.js, RESTful Architecture, JWT Token Authentication.
  - **Database**: MongoDB Atlas, Mongoose ODM schemas.
  - **External Services**: Currency Exchange Rate API (Live normalization between USD, INR, EUR, etc.).

---

### Slide 5: The Entitlement Mapping Algorithm (Nirav's Core Module)
- **Multi-Factor Transaction Classification**:
  - **ISO MCC Codes**: Automatically categorizes Dining (`5812`, `5814`), Flights (`4511`), Hotels (`7011`), Electronics (`5732`).
  - **Merchant Keyword Regex**: Flexible pattern matching for modern merchants (Uber, DoorDash, Apple, Delta).
  - **Dynamic Credit Cap Tracking**: Deducts statement credits from rolling cycle budgets without over-allocating.
  - **Protection Classifier**: Automatically detects durable consumer electronics and activates 90-day purchase protection.

---

### Slide 6: Quantifying Unclaimed Value in Dollar Terms
- **Unified Valuation Metrics**:
  - **Direct Statement Credits**: \$1-for-\$1 cash equivalence.
  - **Airport Lounge Passes**: Standardized \$35 benchmark per unused visit.
  - **Purchase Protection Coverage**: Safeguarded dollar value of recently purchased goods.
- **ROI Formula**:
  $$\text{Net Value} = \text{Total Claimed Benefits} - \text{Total Annual Fees}$$
  *Shows cardholders instantly whether their card portfolio is net-positive or losing money.*

---

### Slide 7: Behavioral Nudge & Recommendation Engine
- **Trigger Types**:
  1. **Urgent Expiry**: *"Your \$15 monthly DoorDash credit expires in 4 days!"*
  2. **Travel Optimization**: *"You booked a flight recently — you have 3 complimentary lounge passes ready."*
  3. **Protection Assurance**: *"Your \$899 Apple purchase is automatically protected against damage for 90 days."*
  4. **Fee Breakeven**: *"Claim \$120 in available credits to offset your upcoming renewal fee."*

---

### Slide 8: Database & Data Modeling (Akshay's Scope)
- Structured collections: `Users`, `CardsCatalog`, `UserCards`, `Transactions`, `BenefitClaims`, `Nudges`.
- Fast queries through compound indexing (`userId + date`, `userId + category`).
- Aggregation pipelines to support dashboard trends (monthly burn rates, category distributions).

---

### Slide 9: User Experience & Dashboard (Achyut's Scope)
- Clean, personalized financial dashboard:
  - **Top Hero Meter**: Unclaimed Dollar Value Left Behind with urgency badges.
  - **Interactive Category Breakdown**: Dining, Travel, Lounges, Protection.
  - **Smart Nudge Carousel**: Actionable cards with one-click dismiss or claim.
  - **Transaction Ledger**: Visual indicators showing applied credits and active warranties.

---

### Slide 10: Testing, Accuracy Benchmark & API Verification
- **Entitlement Mapping Benchmark (`accuracyBenchmark.js`)**: **100% Precision, 100% Recall, 100% Rolling-Cap Accuracy** across labeled transactions, refunds, and cross-card cases.
- **End-to-End Backend API Suite (`api.test.js`)**: All 15+ REST flows verified (auth, cards, rolling caps, cross-card detection, lounge logging, issuer insights, monthly history, demo seeder).
- **Frontend Test Suite & Build**: 15/15 client unit tests passing + clean Vite production bundle.
- **Multi-Currency Validation**: Live USD/INR/EUR/GBP/CAD/AUD/SGD normalization verified.

---

### Slide 11: Business Impact & Issuer ROI
- **Measurable Engagement Uplift**: **+20% simulated uplift** in claimed benefit value (+\$470 recovered) from redeeming targeted nudges in our benchmark.
- **Issuer ROI & Retention Visibility**: Tracks net-positive vs. at-risk cardholders (`Net Value = Claimed - Annual Fee`), cross-card missed credits, and nudge conversion rates via `/api/analytics/issuer-insights`.
- **Cross-Market Card Support**: Seeded US and Indian flagship cards (`Chase Sapphire Reserve`, `Amex Platinum`, `Amex Gold`, `Capital One Venture X`, `HDFC Infinia Metal`, `Citi Strata Premier`).

---

### Slide 12: Summary & Live Demo
- **Current Status**:
  - **Backend & Analytics Engine (Nirav)**: **Complete** — stateful rolling caps, cross-card optimization, lounge/claim ledger, issuer insights, monthly history, accuracy benchmark, and Render config.
  - **Database & Dashboard (Akshay)**: **Merged to `main`** — MongoDB Atlas schemas/indexes and Recharts visualizations (`Overview`, monthly history, category breakdown).
  - **Frontend & User (Achyut)**: **Merged to `main`** — Auth, `My cards`, `Transactions`, `Recommendations`, and `Profile` currency switcher.
- **Live Demo Flow**: Register $\rightarrow$ Seed/Enroll Cards $\rightarrow$ Ingest Transactions (with cross-card insight & protection) $\rightarrow$ Overview Charts & Monthly History $\rightarrow$ Log Lounge Visit & Redeem Nudges.
- **Q&A**: Thank you!

