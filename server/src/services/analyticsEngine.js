/**
 * Benefit-Underutilization Analytics Engine
 * Calculates the exact dollar value of claimed and unclaimed benefits across
 * statement credits, lounge visits, and active protection coverages.
 * Computes ROI vs. annual fees and identifies the top value left on the table.
 */

class AnalyticsEngine {
  /**
   * Calculates comprehensive underutilization analytics for a user's portfolio.
   * @param {Array} userCards - Active user cards with card definitions & benefits
   * @param {Array} transactions - User's transaction history
   * @param {Array} claims - Existing claim tracking records
   * @param {String} targetCurrency - Preferred currency (default 'USD')
   * @param {Number} exchangeRate - Exchange rate from USD to target currency
   */
  calculateUnderutilization(userCards = [], transactions = [], claims = [], targetCurrency = 'USD', exchangeRate = 1.0) {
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
          const now = Date.now();
          const ninetyDaysAgo = now - (90 * 24 * 60 * 60 * 1000);
          const eligiblePurchases = transactions.filter(t => 
            t.userCardId?.toString() === uc._id?.toString() &&
            t.isProtectionEligible &&
            new Date(t.date).getTime() >= ninetyDaysAgo
          );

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

