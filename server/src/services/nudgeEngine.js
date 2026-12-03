/**
 * Behavioral Nudge & Recommendation Engine
 * Detects spending patterns, impending benefit expirations, cross-card optimization gaps,
 * completion milestones, and annual-fee ROI gaps to generate actionable prompts.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

class NudgeEngine {
  /**
   * Generates targeted smart nudges for a cardholder.
   * @param {Array} userCards - Enrolled cards and their benefits
   * @param {Array} transactions - Recent transaction history
   * @param {Object} underutilizationAnalytics - Precomputed analytics summary
   */
  generateNudges(userCards = [], transactions = [], underutilizationAnalytics = null) {
    const nudges = [];
    const now = new Date();
    const nowMs = now.getTime();
    const currentDayOfMonth = now.getUTCDate();
    const daysInCurrentMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
    const daysRemainingInMonth = daysInCurrentMonth - currentDayOfMonth;

    // 1. Monthly & Renewal Expiry Urgency Nudges
    for (const uc of userCards) {
      const card = uc.cardId || {};
      const benefits = card.benefits || [];
      const cardDetail = underutilizationAnalytics?.cardAnalytics?.find(
        ca => String(ca.userCardId) === String(uc._id)
      );

      for (const benefit of benefits) {
        const benefitAnalytics = cardDetail?.benefits?.find(b => b.benefitId === benefit.benefitId);
        const unclaimedVal = benefitAnalytics ? benefitAnalytics.unclaimedUSD : (benefit.dollarValueCap || 15);

        if (benefit.resetPeriod === 'monthly' && unclaimedVal > 5 && daysRemainingInMonth <= 10) {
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

        // Card-anniversary expiration warning within 30 days of renewal
        if (benefit.resetPeriod === 'card_anniversary' && uc.renewalDate && unclaimedVal > 20) {
          const daysToRenewal = Math.ceil((new Date(uc.renewalDate).getTime() - nowMs) / DAY_MS);
          if (daysToRenewal >= 0 && daysToRenewal <= 30) {
            nudges.push({
              benefitId: benefit.benefitId,
              userCardId: uc._id,
              type: 'URGENT_EXPIRY',
              title: `Renewal Alert: $${unclaimedVal} ${benefit.title} Expires in ${daysToRenewal}d`,
              message: `Your ${card.name} renews in ${daysToRenewal} days. Use your remaining $${unclaimedVal} ${benefit.title} before your anniversary reset.`,
              potentialValue: unclaimedVal,
              urgency: daysToRenewal <= 7 ? 'high' : 'medium',
              actionPrompt: 'Claim Before Renewal',
              expiresAt: new Date(uc.renewalDate),
            });
          }
        }

        // 2. Partial Utilization Milestone (50%–95% claimed, encourage finishing the cap)
        if (
          benefitAnalytics &&
          benefit.category !== 'protection_coverage' &&
          benefit.category !== 'lounge_visit' &&
          benefitAnalytics.utilizationPercentage >= 50 &&
          benefitAnalytics.utilizationPercentage < 100 &&
          unclaimedVal >= 10
        ) {
          nudges.push({
            benefitId: benefit.benefitId,
            userCardId: uc._id,
            type: 'UNCLAIMED_MILESTONE',
            title: `Almost Maxed Out: $${unclaimedVal} Left on ${benefit.title}`,
            message: `You've already claimed ${benefitAnalytics.utilizationPercentage}% of your ${benefit.title} on ${card.name}. Claim the remaining $${unclaimedVal} to hit 100%!`,
            potentialValue: unclaimedVal,
            urgency: 'low',
            actionPrompt: 'Complete Benefit Cap',
            expiresAt: new Date(nowMs + 21 * DAY_MS),
          });
        }
      }
    }

    // 3. Cross-Card Spend Optimization Opportunity (CATEGORY_OPPORTUNITY)
    const thirtyDaysAgoMs = nowMs - 30 * DAY_MS;
    const missedByCardBenefit = new Map();
    for (const tx of transactions) {
      const txMs = tx.date ? new Date(tx.date).getTime() : nowMs;
      const rec = tx.missedCardRecommendation;
      if (txMs >= thirtyDaysAgoMs && rec && Number(rec.potentialCreditUSD) >= 5) {
        const key = `${rec.recommendedCardName}:${rec.benefitId}`;
        const existing = missedByCardBenefit.get(key) || { ...rec, totalPotential: 0, sampleMerchant: tx.merchant };
        existing.totalPotential = Math.round((existing.totalPotential + rec.potentialCreditUSD) * 100) / 100;
        missedByCardBenefit.set(key, existing);
      }
    }
    for (const opp of missedByCardBenefit.values()) {
      nudges.push({
        benefitId: opp.benefitId || 'cross_card_optimizer',
        userCardId: opp.recommendedUserCardId || null,
        type: 'CATEGORY_OPPORTUNITY',
        title: `Switch Card to Unlock $${opp.totalPotential}: ${opp.recommendedCardName}`,
        message: `Recent spend like ${opp.sampleMerchant} missed statement credits. Using your ${opp.recommendedCardName} next time unlocks up to $${opp.totalPotential} via ${opp.benefitTitle}.`,
        potentialValue: opp.totalPotential,
        urgency: opp.totalPotential >= 50 ? 'high' : 'medium',
        actionPrompt: 'Optimize Next Purchase',
        expiresAt: new Date(nowMs + 21 * DAY_MS),
      });
    }

    // 4. Spending Pattern Match - Travel detected with unused lounge visits
    const recentTravelTxs = transactions.filter(
      t => t.category === 'travel' && new Date(t.date || nowMs).getTime() >= thirtyDaysAgoMs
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
        expiresAt: new Date(nowMs + 21 * DAY_MS),
      });
    }

    // 5. Purchase Protection Confirmation for recent Electronics (last 14 days)
    const fourteenDaysAgoMs = nowMs - 14 * DAY_MS;
    const recentElectronics = transactions.filter(t =>
      (t.isProtectionEligible || t.category === 'electronics') &&
      new Date(t.date || nowMs).getTime() >= fourteenDaysAgoMs &&
      (t.amountUSD || t.amount || 0) >= 50
    );
    if (recentElectronics.length > 0) {
      const latestItem = recentElectronics[0];
      const itemVal = latestItem.amountUSD || latestItem.amount;
      nudges.push({
        benefitId: 'purchase_protection',
        userCardId: latestItem.userCardId,
        type: 'PROTECTION_ALERT',
        title: `Coverage Activated: ${latestItem.merchant} ($${itemVal})`,
        message: `Your recent purchase of $${itemVal} at ${latestItem.merchant} is protected against accidental damage and theft for 90 days. Keep your receipt handy.`,
        potentialValue: itemVal,
        urgency: 'low',
        actionPrompt: 'View Protection Certificate',
        expiresAt: new Date(nowMs + 90 * DAY_MS),
      });
    }

    // 6. Annual Fee Offset Gap Nudge
    if (underutilizationAnalytics?.summary) {
      const summary = underutilizationAnalytics.summary;
      if (!summary.isNetPositiveROI && summary.totalUnclaimedValue > 50) {
        nudges.push({
          benefitId: 'annual_fee_optimizer',
          userCardId: null,
          type: 'STATEMENT_CREDIT_GAP',
          title: `Offset Your Card Annual Fees ($${summary.totalUnclaimedValue} Left Unclaimed)`,
          message: `You currently have $${summary.totalUnclaimedValue} in unclaimed benefits across your portfolio. Claiming high-value credits will turn your membership net-positive!`,
          potentialValue: summary.totalUnclaimedValue,
          urgency: 'high',
          actionPrompt: 'Optimize Card Value',
          expiresAt: new Date(nowMs + 30 * DAY_MS),
        });
      }
    }

    // Deduplicate by title and sort by urgency then potential dollar value
    const uniqueNudges = [];
    const seenTitles = new Set();
    for (const n of nudges) {
      if (!seenTitles.has(n.title)) {
        seenTitles.add(n.title);
        uniqueNudges.push(n);
      }
    }

    const urgencyWeight = { high: 3, medium: 2, low: 1 };
    return uniqueNudges.sort((a, b) => {
      const weightDiff = (urgencyWeight[b.urgency] || 1) - (urgencyWeight[a.urgency] || 1);
      if (weightDiff !== 0) return weightDiff;
      return (b.potentialValue || 0) - (a.potentialValue || 0);
    });
  }
}

module.exports = new NudgeEngine();
