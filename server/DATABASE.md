# ValueLens database reference

## Relationships and data ownership

UserCard joins a User to a catalog Card. Transaction, BenefitClaim and Nudge reference a User and an enrolled UserCard. A claim can reference the MongoDB IDs of its source transactions. A benefit lives inside a Card. Its string ID is local to that card and is used by claims, mapped transactions and nudges. A nudge may have no enrolled card. Cancelled enrollments are hidden from the wallet and kept for historical references.

Transaction IDs are unique within each enrollment. Signed amounts remain valid for refunds and reversals. Applied benefit credits and claim values are nonnegative. Multiple enrollments of the same product are supported. Benefits and balances do not require separate collections.

## Analytics contract

GET /api/analytics/underutilization reads non-cancelled enrollments with their catalog benefits, the user’s transactions, and benefit claims. The response contains analytics.summary, analytics.categoryBreakdown, and analytics.monthlyUtilization (also exposed standalone at GET /api/analytics/history). The engine computes unclaimed value from entitlements and usage. Summary values, category breakdowns, and monthly utilization history drive the dashboard. Claims contribute usage where the engine reads them, while transaction endpoints currently persist mapped transaction fields directly. Mongoose references do not automatically enforce foreign keys. Application entry points verify enrollment ownership and catalog existence.

## User · users

| Field | Type | Required | Default | Reference or checks |
| --- | --- | --- | --- | --- |
| name | String | Yes | — | trimmed |
| email | String | Yes | — | trimmed; lowercase |
| password | String | Yes | — | min length 6; excluded from normal reads; hashed on save |
| preferredCurrency | String | No | "USD" | USD, INR, EUR, GBP, CAD, AUD, SGD; uppercase |
| createdAt | Date | No | Current time | — |
| _id | ObjectId | No | Generated ObjectId | — |
| __v | Number | No | 0 on insert | — |

Indexes include MongoDB’s unique _id index, {"email":1} (unique).

## Card · cards

| Field | Type | Required | Default | Reference or checks |
| --- | --- | --- | --- | --- |
| name | String | Yes | — | — |
| issuer | String | Yes | — | — |
| network | String | No | "Visa" | Visa, Mastercard, Amex, Discover, RuPay |
| annualFee | Number | No | 0 | min 0; finite number |
| tier | String | No | "premium" | standard, premium, ultra_premium |
| imageUrl | String | No | "" | — |
| benefits | Embedded documents[] | No | [] | unique IDs per card |
| benefits[].benefitId | String | Yes | — | — |
| benefits[].title | String | Yes | — | — |
| benefits[].category | String | Yes | — | dining_credit, travel_credit, lounge_visit, protection_coverage, hotel_credit, entertainment_credit, retail_credit |
| benefits[].dollarValueCap | Number | Yes | 0 | min 0; finite number |
| benefits[].unitType | String | No | "currency" | currency, passes, coverage |
| benefits[].totalUnits | Number | No | 1 | min 0; finite number |
| benefits[].unitValueEquivalent | Number | No | 1 | min 0; finite number |
| benefits[].resetPeriod | String | No | "calendar_year" | monthly, quarterly, calendar_year, card_anniversary |
| benefits[].matchingCriteria.mccCodes | String[] | No | [] | — |
| benefits[].matchingCriteria.merchantKeywords | String[] | No | [] | — |
| benefits[].matchingCriteria.eligibleCategories | String[] | No | [] | — |
| benefits[].matchingCriteria.minTransactionAmount | Number | No | 0 | min 0; finite number |
| benefits[].description | String | No | "" | — |
| benefits[].instructions | String | No | "" | — |
| benefits[]._id | ObjectId | No | Generated ObjectId | — |
| createdAt | Date | No | Current time | — |
| _id | ObjectId | No | Generated ObjectId | — |
| __v | Number | No | 0 on insert | — |

Indexes include MongoDB’s unique _id index, {"name":1} (unique).

## UserCard · usercards

| Field | Type | Required | Default | Reference or checks |
| --- | --- | --- | --- | --- |
| userId | ObjectId | Yes | — | User |
| cardId | ObjectId | Yes | — | Card |
| lastFour | String | No | "1234" | — |
| enrolledDate | Date | No | Current time | — |
| renewalDate | Date | No | Current time + 365 days | — |
| customNickname | String | No | "" | — |
| status | String | No | "active" | active, paused, cancelled |
| _id | ObjectId | No | Generated ObjectId | — |
| __v | Number | No | 0 on insert | — |

Indexes include MongoDB’s unique _id index, {"userId":1,"status":1}.

## Transaction · transactions

| Field | Type | Required | Default | Reference or checks |
| --- | --- | --- | --- | --- |
| userId | ObjectId | Yes | — | User |
| userCardId | ObjectId | Yes | — | UserCard |
| transactionId | String | Yes | — | trimmed |
| date | Date | Yes | Current time | — |
| merchant | String | Yes | — | trimmed |
| mcc | String | No | "0000" | — |
| category | String | No | "general" | dining, travel, groceries, entertainment, electronics, utilities, shopping, general |
| amount | Number | Yes | — | finite number |
| currency | String | No | "USD" | — |
| amountUSD | Number | Yes | — | finite number |
| mappedBenefitId | String | No | null | — |
| benefitCreditApplied | Number | No | 0 | min 0; finite number |
| isProtectionEligible | Boolean | No | false | — |
| protectionExpiryDate | Date | No | null | — |
| missedCardRecommendation | Embedded document | No | null | Cross-card alternative with no separate MongoDB ID |
| missedCardRecommendation.recommendedUserCardId | ObjectId | No | null | References UserCard |
| missedCardRecommendation.recommendedCardName | String | No | "" | Name of the suggested card |
| missedCardRecommendation.benefitId | String | No | "" | Benefit ID on the suggested card |
| missedCardRecommendation.benefitTitle | String | No | "" | Name of the suggested benefit |
| missedCardRecommendation.potentialCreditUSD | Number | No | 0 | Finite and nonnegative |
| missedCardRecommendation.reason | String | No | "" | Explanation for suggesting the alternative |
| status | String | No | "settled" | settled, pending |
| _id | ObjectId | No | Generated ObjectId | — |
| __v | Number | No | 0 on insert | — |

Indexes include MongoDB’s unique _id index, {"userId":1,"date":-1}, {"userCardId":1,"transactionId":1} (unique).

## BenefitClaim · benefitclaims

| Field | Type | Required | Default | Reference or checks |
| --- | --- | --- | --- | --- |
| userId | ObjectId | Yes | — | User |
| userCardId | ObjectId | Yes | — | UserCard |
| benefitId | String | Yes | — | — |
| cycleStart | Date | Yes | — | — |
| cycleEnd | Date | Yes | — | on or after cycle start |
| claimedValue | Number | No | 0 | min 0; finite number |
| claimedUnits | Number | No | 0 | min 0; finite number |
| transactionIds | ObjectId[] | No | [] | Transaction |
| lastUpdated | Date | No | Current time | — |
| _id | ObjectId | No | Generated ObjectId | — |
| __v | Number | No | 0 on insert | — |

Indexes include MongoDB’s unique _id index, {"userId":1}.

## Nudge · nudges

| Field | Type | Required | Default | Reference or checks |
| --- | --- | --- | --- | --- |
| userId | ObjectId | Yes | — | User |
| userCardId | ObjectId | No | null | UserCard |
| benefitId | String | Yes | — | — |
| type | String | Yes | — | URGENT_EXPIRY, CATEGORY_OPPORTUNITY, UNCLAIMED_MILESTONE, PROTECTION_ALERT, LOUNGE_REMINDER, STATEMENT_CREDIT_GAP |
| title | String | Yes | — | — |
| message | String | Yes | — | — |
| potentialValue | Number | Yes | 0 | — |
| urgency | String | No | "medium" | high, medium, low |
| actionPrompt | String | No | "View Details" | — |
| status | String | No | "active" | active, read, dismissed, redeemed |
| statusUpdatedAt | Date | No | null | Timestamp set by the nudge status endpoint |
| expiresAt | Date | No | Current time + 14 days | — |
| createdAt | Date | No | Current time | — |
| _id | ObjectId | No | Generated ObjectId | — |
| __v | Number | No | 0 on insert | — |

Indexes include MongoDB’s unique _id index, {"userId":1,"title":1}.
