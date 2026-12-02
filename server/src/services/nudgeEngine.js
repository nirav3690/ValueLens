/**
 * Behavioral Nudge & Recommendation Engine
 * Detects spending patterns, impending benefit expirations,
 * and high-impact utilization gaps to generate actionable engagement prompts.
 */

class NudgeEngine {
  /**
   * Generates a list of targeted smart nudges for a cardholder.
   * @param {Array} userCards - Enrolled cards and their benefits
   * @param {Array} transactions - Recent transaction history
   * @param {Array} underutilizationAnalytics - Precomputed analytics summary
   */
  generateNudges(userCards = [], transactions = [], underutilizationAnalytics = null) {
    const nudges = [];
    const now = new Date();
    const currentDayOfMonth = now.getUTCDate();
    const daysInCurrentMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
    const daysRemainingInMonth = daysInCurrentMonth - currentDayOfMonth;

    // 1. Monthly Reset Urgency Nudges (e.g. Uber/Dining credits expiring end of month)
    for (const uc of userCards) {
      const card = uc.cardId || {};
      const benefits = card.benefits || [];

      for (const benefit of benefits) {
        if (benefit.resetPeriod === 'monthly') {
          // Check top unclaimed analytics for this benefit
          const topUnclaimed = underutilizationAnalytics?.topUnclaimedBenefits?.find(
            b => b.benefitId === benefit.benefitId
          );
          const unclaimedVal = topUnclaimed ? topUnclaimed.unclaimed : (benefit.dollarValueCap || 15);

          if (unclaimedVal > 5 && daysRemainingInMonth <= 10) {
            nudges.push({
              benefitId: benefit.benefitId,
              userCardId: uc._id,
              type: 'URGENT_EXPIRY',
              title: `Expiring Soon: $${unclaimedVal} ${benefit.title}`,
              message: `You have $${unclaimedVal} in ${benefit.title} on your ${card.name} expiring in ${daysRemainingInMonth} days. Don't leave free money on the table!`,
              potentialValue: unclaimedVal,
              urgency: daysRemainingInMonth <= 3 ? 'high' : 'medium',
              actionPrompt: 'Use Credit Now',
              expiresAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59)),
            });
          }
        }
      }
    }

    // 2. Spending Pattern Match - Travel detected with unused travel/lounge credits
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const recentTravelTxs = transactions.filter(t => 
      t.category === 'travel' && new Date(t.date) >= thirtyDaysAgo
    );

    const loungeData = underutilizationAnalytics?.categoryBreakdown?.lounges;
    if (recentTravelTxs.length > 0 && loungeData && loungeData.remainingPasses > 0) {
      nudges.push({
        benefitId: 'lounge_priority_pass',
        userCardId: null,
        type: 'LOUNGE_REMINDER',
        title: `${loungeData.remainingPasses} Airport Lounge Passes Ready for Your Trip`,
        message: `We noticed recent travel activity. You have ${loungeData.remainingPasses} complimentary airport lounge visits (worth $${loungeData.unclaimedValue}) ready to use on your next flight!`,
        potentialValue: loungeData.unclaimedValue,
        urgency: 'medium',
        actionPrompt: 'Find Participating Lounges',
        expiresAt: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
      });
    }

    // 3. Purchase Protection Confirmation for recent Electronics
    const recentElectronics = transactions.filter(t =>
      t.category === 'electronics' && 
      new Date(t.date) >= new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    );

    if (recentElectronics.length > 0) {
      const latestItem = recentElectronics[0];
      nudges.push({
        benefitId: 'purchase_protection',
        userCardId: latestItem.userCardId,
        type: 'PROTECTION_ALERT',
        title: `Coverage Activated: ${latestItem.merchant} ($${latestItem.amountUSD || latestItem.amount})`,
        message: `Your recent purchase of $${latestItem.amountUSD || latestItem.amount} at ${latestItem.merchant} is protected against accidental damage and theft for 90 days. Keep your receipt handy.`,
        potentialValue: latestItem.amountUSD || latestItem.amount,
        urgency: 'low',
        actionPrompt: 'View Protection Certificate',
        expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      });
    }

    // 4. Annual Fee Offset Gap Nudge
    if (underutilizationAnalytics?.summary) {
      const summary = underutilizationAnalytics.summary;
      if (!summary.isNetPositiveROI && summary.totalUnclaimedValue > 50) {
        nudges.push({
          benefitId: 'annual_fee_optimizer',
          userCardId: null,
          type: 'STATEMENT_CREDIT_GAP',
          title: `Offset Your Card Annual Fees ($${summary.totalUnclaimedValue} Left Unclaimed)`,
          message: `You currently have $${summary.totalUnclaimedValue} in unclaimed benefits across your portfolio. Claiming just 2 benefits will turn your card membership net-positive!`,
          potentialValue: summary.totalUnclaimedValue,
          urgency: 'high',
          actionPrompt: 'Optimize Card Value',
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        });
      }
    }

    // Deduplicate by title to ensure clean presentation
    const uniqueNudges = [];
    const seenTitles = new Set();
    for (const n of nudges) {
      if (!seenTitles.has(n.title)) {
        seenTitles.add(n.title);
        uniqueNudges.push(n);
      }
    }

    // Sort by urgency: high -> medium -> low, then by potential value descending
    const urgencyWeight = { high: 3, medium: 2, low: 1 };
    return uniqueNudges.sort((a, b) => {
      const weightDiff = (urgencyWeight[b.urgency] || 1) - (urgencyWeight[a.urgency] || 1);
      if (weightDiff !== 0) return weightDiff;
      return (b.potentialValue || 0) - (a.potentialValue || 0);
    });
  }
}

module.exports = new NudgeEngine();

