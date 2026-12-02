# ValueLens analytics dashboard

From the client directory run `npm ci` and `npm run dev`. The development server proxies `/api` to the backend on port 5000. Set `VITE_API_BASE_URL` in `.env.local` when the API has a separate public origin. For a same-origin production build, route `/api` to the backend at the hosting layer. Run `npm test` and `npm run build` to verify the client.

Mount `AnalyticsDashboard` from `src/dashboard/AnalyticsDashboard.jsx` with the JWT from the shared authentication flow, the optional display name, and an optional `onUnauthorized` callback that opens sign-in when requested. The independent dashboard entry point can connect an existing session token for the current page. It keeps the token in memory and clears it on reload. The optional demo is available only on the development server at `/?demo=1`. Its fixture is excluded from production builds.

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
