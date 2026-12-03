# ValueLens frontend

Start the [backend](../server/README.md) on port 5000. From the client directory, run `npm ci` and `npm run dev`. Open the URL printed by Vite and use **Create an account**. The server starts with its seeded card catalog and uses its in-memory store when MongoDB is unavailable. In-memory accounts, cards, and transactions are cleared when the server restarts.

Vite proxies `/api` to the local backend. Set `VITE_API_BASE_URL` in `.env.local` to the public API origin followed by `/api` when the API is hosted separately. For a same-origin production build, route `/api` to the backend at the hosting layer. From `client/`, run `npm test` and `npm run build` to verify the client.

Vite forwards `/api` requests to http://127.0.0.1:5000 by default. Set `VALUELENS_API_TARGET` in the client `.env.local` or shell when starting Vite to use a backend on another port.

## Account workflows

- **Sign in or register** through the backend. The JWT is kept in browser session storage and checked via `/api/auth/me` when the tab reloads. Sign-out or a rejected session clears it.
- **My cards** loads the catalog and enrolled cards. Add cards using the last four digits and an optional nickname, or remove a card from benefit tracking.
- **Transactions** shows the authenticated user's history. Add a purchase or refund against an enrolled card to see what the backend maps to a statement credit or purchase protection.
- **Overview** reuses the analytics dashboard, including monthly history and the API's top unclaimed benefits.
- **Recommendations** shows urgency and lets you mark a recommendation read, dismiss it, or mark a redemption you completed. The status update is recorded in ValueLens.
- **Profile** displays account details and saves your preferred reporting currency via `PUT /api/auth/preferences`, updating Overview analytics and transaction defaults.
- **First-time setup** links an empty portfolio to enrollment, statement import, and the benefits page.
- **Import CSV** in Transactions accepts a statement for one enrolled card and previews every row before submission. Use `date,merchant,amount,currency,category,transaction_id`. Date must be YYYY-MM-DD. The final three columns are optional. Supply a unique transaction ID for distinct purchases with the same date, merchant, amount, and currency. The preview excludes invalid and duplicate rows.
- **Benefits** shows cycle balances and reset dates in UTC. Recording a lounge visit updates the current cycle and the analytics dashboard.
- **Claims** is a separate simulated rewards catalog for travel, dining, gift cards, subscriptions, and cashback. Claim a sample offer to see the points balance and recent claims update. Each US dollar in unused statement credits represents 100 demo points, with claim costs deducted from that balance.
- **My cards** shows each card’s annual fee, value used, and net value in the reporting currency.
- Administrators use a dedicated workspace with **Admin overview**, **Users**, **Transactions**, **Claims management**, **Claim offers**, **Admin catalog**, and **Account settings**. The overview shows platform totals and shortcuts to administration controls. Transactions and claims support searching across accounts. Claims management can reverse demo claims and return points once. Claim offers supports creation, pricing, editing, removal, and restoration. The card catalog supports removing existing benefits, with confirmation before saving. These pages require an administrator role. See the server README for administrator setup.

The analytics fixture is available on the development server at `/?demo=1`. Production builds exclude the fixture.

## Live response contract

`GET /api/analytics/underutilization` requires `Authorization: Bearer <token>`. It returns HTTP 401 for missing, rejected, or expired tokens. A successful response has this structure, verified against the live Atlas-backed service.

```text
{ success, analytics: {
  currency, exchangeRate, computedAt,
  summary: {
    totalAnnualFees, totalEntitledValue, totalClaimedValue,
    totalUnclaimedValue, overallUtilizationPercentage,
    netPortfolioValue, isNetPositiveROI
  },
  categoryBreakdown: {
    dining, travel, hotels, entertainment,  # each has entitled, claimed, unclaimed
    lounges: { totalPasses, usedPasses, remainingPasses, unclaimedValue },
    purchaseProtection: {
      activeProtectedItemsCount, protectedGoodsValue, safeguardedCoverageValue
    }
  },
  monthlyUtilization: [{ monthKey, month, label, entitled, claimed, rate }],
  topUnclaimedBenefits: [benefit details with entitled, claimed, unclaimed],
  cardAnalytics: [{ userCardId, cardName, issuer, lastFour,
    annualFeeUSD, entitledUSD, claimedUSD, unclaimedUSD, netValueUSD,
    utilizationPercentage, annualFee, entitled, claimed, unclaimed, netValue,
    benefits: [{ benefitId, category, title, entitledUSD, claimedUSD, unclaimedUSD, … }]
  }]
} }
```

The summary uses server values, including the server-rounded utilization rate. The mapper validates the totals within currency rounding tolerance and checks the rate against the claimed-to-total ratio. The category charts aggregate backend-calculated benefit rows and convert their USD subtotals with the response exchange rate. This supplies both monetary series for lounge and protection, whose compact summary objects have different field sets. Supported category subtotals can also be read from the summary when detailed benefit rows are missing. Missing category values are omitted. Blank and invalid financial summaries never fall back to demo figures.

## Monthly utilization history contract

`GET /api/analytics/underutilization` (and `GET /api/analytics/history?months=6`) returns `monthlyUtilization` as an ordered UTC-month series `[{ monthKey, month, label, entitled, claimed, rate }]` in the requested reporting currency (`analytics.currency` via `analytics.exchangeRate`). Monthly, quarterly, calendar-year, and card-anniversary cycles evaluate cumulative cycle usage through each month-end for cards active by that month, while 90-day purchase protection evaluates the rolling 90-day window at each month-end. `mapAnalytics` maps valid rows into `months` for `MonthlyLineChart`.
