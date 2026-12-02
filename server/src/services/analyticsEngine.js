/**
 * Benefit-Underutilization Analytics Engine
 * Calculates the exact dollar value of claimed and unclaimed benefits across
 * statement credits, lounge visits, and active protection coverages.
 * Computes ROI vs. annual fees and identifies the top value left on the table.
 */

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

function getCycleStartUTC(resetPeriod, enrolledDate, year, monthIndex, effectiveEnd) {
  if (resetPeriod === 'quarterly') {
    const qStartMonth = Math.floor(monthIndex / 3) * 3;
    return Date.UTC(year, qStartMonth, 1, 0, 0, 0, 0);
  }
  if (resetPeriod === 'card_anniversary' && enrolledDate) {
    const enrolled = new Date(enrolledDate);
    if (Number.isFinite(enrolled.getTime()) && enrolled.getTime() <= effectiveEnd.getTime()) {
      const annivMonth = enrolled.getUTCMonth();
      const annivDay = enrolled.getUTCDate();
      let candidate = Date.UTC(year, annivMonth, annivDay, 0, 0, 0, 0);
      if (candidate > effectiveEnd.getTime()) {
        candidate = Date.UTC(year - 1, annivMonth, annivDay, 0, 0, 0, 0);
      }
      return candidate;
    }
  }
  return Date.UTC(year, 0, 1, 0, 0, 0, 0);
}

class AnalyticsEngine {
  /**
   * Computes historical monthly utilization series (UTC month buckets) for a portfolio.
   * Each month reflects active enrollments as of that month-end, cumulative cycle credits,
   * lounge claims, and rolling 90-day purchase protection coverage.
   */
  calculateMonthlyUtilization(
    userCards = [],
    transactions = [],
    claims = [],
    exchangeRate = 1.0,
    options = {}
  ) {
    if (!Array.isArray(userCards) || userCards.length === 0) {
      return [];
    }

    const refDate = options.referenceDate ? new Date(options.referenceDate) : new Date();
    const parsedCount = Number.parseInt(options.monthsCount, 10);
    const monthsCount = Number.isFinite(parsedCount) ? Math.min(12, Math.max(1, parsedCount)) : 6;
    const conv = (valUSD) => Math.round(valUSD * exchangeRate * 100) / 100;

    // Precompute earliest observed activity timestamp per enrolled card
    const cardEarliestMap = new Map();
    for (const uc of userCards) {
      const ucId = uc._id?.toString();
      const timestamps = [];
      if (uc.enrolledDate) {
        const t = new Date(uc.enrolledDate).getTime();
        if (Number.isFinite(t)) timestamps.push(t);
      }
      for (const tx of transactions) {
        if (tx.userCardId?.toString() === ucId) {
          const t = tx.date ? new Date(tx.date).getTime() : refDate.getTime();
          if (Number.isFinite(t)) timestamps.push(t);
        }
      }
      for (const claim of claims) {
        if (claim.userCardId?.toString() === ucId && claim.cycleStart) {
          const t = new Date(claim.cycleStart).getTime();
          if (Number.isFinite(t)) timestamps.push(t);
        }
      }
      cardEarliestMap.set(ucId, timestamps.length ? Math.min(...timestamps) : refDate.getTime());
    }

    const refYear = refDate.getUTCFullYear();
    const refMonth = refDate.getUTCMonth();
    const monthlySeries = [];

    for (let offset = monthsCount - 1; offset >= 0; offset -= 1) {
      const bucketDate = new Date(Date.UTC(refYear, refMonth - offset, 1, 0, 0, 0, 0));
      const y = bucketDate.getUTCFullYear();
      const m = bucketDate.getUTCMonth();
      const monthStartMs = Date.UTC(y, m, 1, 0, 0, 0, 0);
      const rawMonthEndMs = Date.UTC(y, m + 1, 1, 0, 0, 0, 0) - 1;
      const effectiveEnd = new Date(Math.min(rawMonthEndMs, refDate.getTime()));
      const effectiveEndMs = effectiveEnd.getTime();

      let monthEntitledUSD = 0;
      let monthClaimedUSD = 0;
      let activeCardsInMonth = 0;

      for (const uc of userCards) {
        const ucId = uc._id?.toString();
        const earliestActivityMs = cardEarliestMap.get(ucId) ?? refDate.getTime();
        if (earliestActivityMs > effectiveEndMs) {
          continue;
        }
        activeCardsInMonth += 1;

        const benefits = uc.cardId?.benefits || [];
        for (const benefit of benefits) {
          const matchingClaim = claims.find((c) => {
            if (c.userCardId?.toString() !== ucId || c.benefitId !== benefit.benefitId) return false;
            const cStart = c.cycleStart ? new Date(c.cycleStart).getTime() : -Infinity;
            const cEnd = c.cycleEnd ? new Date(c.cycleEnd).getTime() : Infinity;
            return cStart <= effectiveEndMs && cEnd >= monthStartMs;
          });

          let entitled = 0;
          let claimed = 0;

          if (benefit.category === 'lounge_visit') {
            const passValue = benefit.unitValueEquivalent || 35;
            const totalPasses = benefit.totalUnits || 4;
            const usedPasses = matchingClaim ? (matchingClaim.claimedUnits || 0) : 0;
            entitled = totalPasses * passValue;
            claimed = Math.min(usedPasses * passValue, entitled);
          } else if (benefit.category === 'protection_coverage') {
            entitled = benefit.dollarValueCap || 1000;
            const windowStartMs = effectiveEndMs - NINETY_DAYS_MS;
            const protectedValue = transactions
              .filter((t) => {
                if (t.userCardId?.toString() !== ucId || !t.isProtectionEligible) return false;
                const txTime = t.date ? new Date(t.date).getTime() : refDate.getTime();
                return Number.isFinite(txTime) && txTime >= windowStartMs && txTime <= effectiveEndMs;
              })
              .reduce((acc, t) => acc + (t.amountUSD || 0), 0);
            claimed = Math.min(protectedValue, entitled);
          } else {
            entitled = benefit.dollarValueCap || 0;
            if (matchingClaim) {
              claimed = Math.min(matchingClaim.claimedValue || 0, entitled);
            } else {
              const cycleStartMs = getCycleStartUTC(benefit.resetPeriod, uc.enrolledDate, y, m, effectiveEnd);
              const txSum = transactions
                .filter((t) => {
                  if (t.userCardId?.toString() !== ucId || t.mappedBenefitId !== benefit.benefitId) return false;
                  const txTime = t.date ? new Date(t.date).getTime() : refDate.getTime();
                  return Number.isFinite(txTime) && txTime >= cycleStartMs && txTime <= effectiveEndMs;
                })
                .reduce((acc, t) => acc + Math.max(0, t.benefitCreditApplied || 0), 0);
              claimed = Math.min(txSum, entitled);
            }
          }

          monthEntitledUSD += entitled;
          monthClaimedUSD += claimed;
        }
      }

      if (activeCardsInMonth === 0) {
        continue;
      }

      const monthName = MONTH_NAMES[m];
      monthlySeries.push({
        monthKey: `${y}-${String(m + 1).padStart(2, '0')}`,
        month: `${monthName} '${String(y).slice(-2)}`,
        label: `${monthName} ${y}`,
        entitled: conv(monthEntitledUSD),
        claimed: conv(monthClaimedUSD),
        rate: monthEntitledUSD > 0 ? Math.round((monthClaimedUSD / monthEntitledUSD) * 100) : 0,
      });
    }

    return monthlySeries;
  }

  /**
   * Calculates comprehensive underutilization analytics for a user's portfolio.
   * @param {Array} userCards - Active user cards with card definitions & benefits
   * @param {Array} transactions - User's transaction history
   * @param {Array} claims - Existing claim tracking records
   * @param {String} targetCurrency - Preferred currency (default 'USD')
   * @param {Number} exchangeRate - Exchange rate from USD to target currency
   * @param {Object} options - Optional { monthsCount, referenceDate }
   */
  calculateUnderutilization(userCards = [], transactions = [], claims = [], targetCurrency = 'USD', exchangeRate = 1.0, options = {}) {
    let totalAnnualFeesUSD = 0;
    let totalEntitledUSD = 0;
    let totalClaimedUSD = 0;
    let totalUnclaimedUSD = 0;

    const categoryBreakdown = {
      dining_credit: { entitled: 0, claimed: 0, unclaimed: 0, count: 0 },
      travel_credit: { entitled: 0, claimed: 0, unclaimed: 0, count: 0 },
      hotel_credit: { entitled: 0, claimed: 0, unclaimed: 0, count: 0 },
      entertainment_credit: { entitled: 0, claimed: 0, unclaimed: 0, count: 0 },
      retail_credit: { entitled: 0, claimed: 0, unclaimed: 0, count: 0 },
      lounge_visit: {
        entitled: 0,
        claimed: 0,
        unclaimed: 0,
        totalPasses: 0,
        usedPasses: 0,
        remainingPasses: 0,
        passValueUSD: 35,
      },
      protection_coverage: {
        entitled: 0,
        claimed: 0,
        unclaimed: 0,
        activeProtectedItemsCount: 0,
        protectedGoodsValueUSD: 0,
      },
    };

    const cardAnalytics = [];
    const allDetailedBenefits = [];

    // 1. Process Active Cards and Benefits
    for (const uc of userCards) {
      const card = uc.cardId || {};
      const cardFee = card.annualFee || 0;
      totalAnnualFeesUSD += cardFee;

      let cardEntitled = 0;
      let cardClaimed = 0;
      let cardUnclaimed = 0;
      const cardBenefitsSummary = [];

      const benefits = card.benefits || [];
      for (const benefit of benefits) {
        // Find existing claim or calculate from transactions
        const existingClaim = claims.find(
          c => c.userCardId?.toString() === uc._id?.toString() && c.benefitId === benefit.benefitId
        );

        let entitled = 0;
        let claimed = 0;
        let unclaimed = 0;

        if (benefit.category === 'lounge_visit') {
          // Lounge Pass calculation: $35 benchmark per visit
          const passValue = benefit.unitValueEquivalent || 35;
          const totalPasses = benefit.totalUnits || 4;
          const usedPasses = existingClaim ? (existingClaim.claimedUnits || 0) : 0;
          const remainingPasses = Math.max(0, totalPasses - usedPasses);

          entitled = totalPasses * passValue;
          claimed = usedPasses * passValue;
          unclaimed = remainingPasses * passValue;

          categoryBreakdown.lounge_visit.totalPasses += totalPasses;
          categoryBreakdown.lounge_visit.usedPasses += usedPasses;
          categoryBreakdown.lounge_visit.remainingPasses += remainingPasses;
          categoryBreakdown.lounge_visit.entitled += entitled;
          categoryBreakdown.lounge_visit.claimed += claimed;
          categoryBreakdown.lounge_visit.unclaimed += unclaimed;
        } else if (benefit.category === 'protection_coverage') {
          // Protection coverage: Eligible recent electronics/goods purchases
          entitled = benefit.dollarValueCap || 1000;
          
          // Find recent protected purchases within 90 days
          const now = options.referenceDate ? new Date(options.referenceDate).getTime() : Date.now();
          const ninetyDaysAgo = now - NINETY_DAYS_MS;
          const eligiblePurchases = transactions.filter(t => {
            if (t.userCardId?.toString() !== uc._id?.toString() || !t.isProtectionEligible) return false;
            const txTime = t.date ? new Date(t.date).getTime() : now;
            return Number.isFinite(txTime) && txTime >= ninetyDaysAgo && txTime <= now;
          });

          const protectedValue = eligiblePurchases.reduce((acc, t) => acc + (t.amountUSD || 0), 0);
          claimed = Math.min(protectedValue, entitled); // Value actively safeguarded
          unclaimed = Math.max(0, entitled - claimed);

          categoryBreakdown.protection_coverage.entitled += entitled;
          categoryBreakdown.protection_coverage.claimed += claimed;
          categoryBreakdown.protection_coverage.unclaimed += unclaimed;
          categoryBreakdown.protection_coverage.activeProtectedItemsCount += eligiblePurchases.length;
          categoryBreakdown.protection_coverage.protectedGoodsValueUSD += protectedValue;
        } else {
          // Standard Statement Credits (dining, travel, hotel, entertainment)
          entitled = benefit.dollarValueCap || 0;
          claimed = existingClaim ? (existingClaim.claimedValue || 0) : 0;

          // If no formal claim record exists, compute from mapped transactions
          if (!existingClaim) {
            const mappedTxs = transactions.filter(t =>
              t.userCardId?.toString() === uc._id?.toString() &&
              t.mappedBenefitId === benefit.benefitId
            );
            claimed = mappedTxs.reduce((acc, t) => acc + (t.benefitCreditApplied || 0), 0);
          }

          claimed = Math.min(claimed, entitled);
          unclaimed = Math.max(0, entitled - claimed);

          const cat = categoryBreakdown[benefit.category] || categoryBreakdown.dining_credit;
          cat.entitled += entitled;
          cat.claimed += claimed;
          cat.unclaimed += unclaimed;
          cat.count += 1;
        }

        cardEntitled += entitled;
        cardClaimed += claimed;
        cardUnclaimed += unclaimed;

        const benefitDetail = {
          benefitId: benefit.benefitId,
          cardName: card.name,
          userCardId: uc._id,
          title: benefit.title,
          category: benefit.category,
          resetPeriod: benefit.resetPeriod,
          entitledUSD: entitled,
          claimedUSD: claimed,
          unclaimedUSD: unclaimed,
          utilizationPercentage: entitled > 0 ? Math.round((claimed / entitled) * 100) : 0,
          description: benefit.description,
          instructions: benefit.instructions,
        };

        cardBenefitsSummary.push(benefitDetail);
        allDetailedBenefits.push(benefitDetail);
      }

      totalEntitledUSD += cardEntitled;
      totalClaimedUSD += cardClaimed;
      totalUnclaimedUSD += cardUnclaimed;

      cardAnalytics.push({
        userCardId: uc._id,
        cardName: card.name,
        issuer: card.issuer,
        lastFour: uc.lastFour,
        annualFeeUSD: cardFee,
        entitledUSD: cardEntitled,
        claimedUSD: cardClaimed,
        unclaimedUSD: cardUnclaimed,
        netValueUSD: cardClaimed - cardFee,
        utilizationPercentage: cardEntitled > 0 ? Math.round((cardClaimed / cardEntitled) * 100) : 0,
        benefits: cardBenefitsSummary,
      });
    }

    // Sort unclaimed benefits descending (highest dollar value left behind)
    const topUnclaimed = [...allDetailedBenefits]
      .filter(b => b.unclaimedUSD > 0)
      .sort((a, b) => b.unclaimedUSD - a.unclaimedUSD)
      .slice(0, 5);

    const overallUtilization = totalEntitledUSD > 0 
      ? Math.round((totalClaimedUSD / totalEntitledUSD) * 100) 
      : 0;

    const netPortfolioValue = totalClaimedUSD - totalAnnualFeesUSD;

    // Apply currency conversion if requested
    const conv = (valUSD) => Math.round(valUSD * exchangeRate * 100) / 100;
    const monthlyUtilization = this.calculateMonthlyUtilization(
      userCards,
      transactions,
      claims,
      exchangeRate,
      options
    );

    return {
      currency: targetCurrency,
      exchangeRate,
      summary: {
        totalAnnualFees: conv(totalAnnualFeesUSD),
        totalEntitledValue: conv(totalEntitledUSD),
        totalClaimedValue: conv(totalClaimedUSD),
        totalUnclaimedValue: conv(totalUnclaimedUSD),
        overallUtilizationPercentage: overallUtilization,
        netPortfolioValue: conv(netPortfolioValue),
        isNetPositiveROI: netPortfolioValue >= 0,
      },
      categoryBreakdown: {
        dining: {
          entitled: conv(categoryBreakdown.dining_credit.entitled),
          claimed: conv(categoryBreakdown.dining_credit.claimed),
          unclaimed: conv(categoryBreakdown.dining_credit.unclaimed),
        },
        travel: {
          entitled: conv(categoryBreakdown.travel_credit.entitled),
          claimed: conv(categoryBreakdown.travel_credit.claimed),
          unclaimed: conv(categoryBreakdown.travel_credit.unclaimed),
        },
        hotels: {
          entitled: conv(categoryBreakdown.hotel_credit.entitled),
          claimed: conv(categoryBreakdown.hotel_credit.claimed),
          unclaimed: conv(categoryBreakdown.hotel_credit.unclaimed),
        },
        entertainment: {
          entitled: conv(categoryBreakdown.entertainment_credit.entitled),
          claimed: conv(categoryBreakdown.entertainment_credit.claimed),
          unclaimed: conv(categoryBreakdown.entertainment_credit.unclaimed),
        },
        retail: {
          entitled: conv(categoryBreakdown.retail_credit.entitled),
          claimed: conv(categoryBreakdown.retail_credit.claimed),
          unclaimed: conv(categoryBreakdown.retail_credit.unclaimed),
        },
        lounges: {
          totalPasses: categoryBreakdown.lounge_visit.totalPasses,
          usedPasses: categoryBreakdown.lounge_visit.usedPasses,
          remainingPasses: categoryBreakdown.lounge_visit.remainingPasses,
          unclaimedValue: conv(categoryBreakdown.lounge_visit.unclaimed),
        },
        purchaseProtection: {
          activeProtectedItemsCount: categoryBreakdown.protection_coverage.activeProtectedItemsCount,
          protectedGoodsValue: conv(categoryBreakdown.protection_coverage.protectedGoodsValueUSD),
          safeguardedCoverageValue: conv(categoryBreakdown.protection_coverage.claimed),
        },
      },
      monthlyUtilization,
      topUnclaimedBenefits: topUnclaimed.map(b => ({
        ...b,
        entitled: conv(b.entitledUSD),
        claimed: conv(b.claimedUSD),
        unclaimed: conv(b.unclaimedUSD),
      })),
      cardAnalytics: cardAnalytics.map(ca => ({
        ...ca,
        annualFee: conv(ca.annualFeeUSD),
        entitled: conv(ca.entitledUSD),
        claimed: conv(ca.claimedUSD),
        unclaimed: conv(ca.unclaimedUSD),
        netValue: conv(ca.netValueUSD),
      })),
      computedAt: new Date(),
    };
  }
}

module.exports = new AnalyticsEngine();

