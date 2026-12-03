/**
 * Entitlement & Transaction Mapping Engine
 * Maps card member transactions to active credit card benefit entitlements.
 * Uses MCC (Merchant Category Code), category ontology, keyword matching,
 * rolling cycle cap enforcement, cross-card optimization, and purchase protection rules.
 */

// Common MCC Code mappings
const MCC_REGISTRY = {
  // Dining & Restaurants
  '5812': { category: 'dining', name: 'Eating Places, Restaurants' },
  '5814': { category: 'dining', name: 'Fast Food Restaurants' },
  '5813': { category: 'dining', name: 'Bars, Cocktail Lounges' },
  '5499': { category: 'dining', name: 'Misc Food Stores, Specialty Markets' },

  // Groceries
  '5411': { category: 'groceries', name: 'Grocery Stores, Supermarkets' },

  // Travel & Airlines & Hotels
  '4511': { category: 'travel', name: 'Airlines, Air Carriers' },
  '3000': { category: 'travel', name: 'Airlines Specific' },
  '4722': { category: 'travel', name: 'Travel Agencies & Tour Operators' },
  '7011': { category: 'travel', name: 'Hotels, Motels, Resorts' },
  '4121': { category: 'travel', name: 'Taxicabs, Rideshares (Uber/Lyft)' },
  '4111': { category: 'travel', name: 'Commuter Transport, Ferries' },
  '4411': { category: 'travel', name: 'Cruise Lines' },
  '7512': { category: 'travel', name: 'Automobile Rental Agency' },

  // Electronics & Retail (Protection Coverage candidates)
  '5732': { category: 'electronics', name: 'Electronics Stores' },
  '5311': { category: 'shopping', name: 'Department Stores' },
  '5651': { category: 'shopping', name: 'Family Clothing Stores' },
  '5944': { category: 'shopping', name: 'Jewelry, Watch, Silverware Stores' },
  '5999': { category: 'shopping', name: 'Miscellaneous Retail' },

  // Entertainment
  '7832': { category: 'entertainment', name: 'Motion Picture Theaters' },
  '7999': { category: 'entertainment', name: 'Recreation Services' },
  '4899': { category: 'entertainment', name: 'Cable, Satellite, Streaming' },
  '5942': { category: 'entertainment', name: 'Book Stores & Digital Media' },
};

const STATEMENT_CREDIT_CATEGORIES = new Set([
  'dining_credit',
  'travel_credit',
  'hotel_credit',
  'entertainment_credit',
  'retail_credit',
]);

class MappingEngine {
  /**
   * Evaluates a single transaction against an array of available card benefits.
   * @param {Object} transaction - Transaction object (amount, merchant, mcc, category, date)
   * @param {Array} availableBenefits - Benefits associated with the card used
   * @param {Object} currentClaimBalances - Map of benefitId -> already claimed dollar value (or units for lounge)
   */
  evaluateTransaction(transaction, availableBenefits = [], currentClaimBalances = {}) {
    const merchantLower = (transaction.merchant || '').toLowerCase();
    const mcc = transaction.mcc || '';
    const inferredCategory = MCC_REGISTRY[mcc] ? MCC_REGISTRY[mcc].category : 'general';
    const txCategory = (!transaction.category || transaction.category === 'general')
      ? inferredCategory
      : transaction.category;
    const rawAmountUSD = transaction.amountUSD ?? transaction.amount ?? 0;
    const amountUSD = Number.isFinite(Number(rawAmountUSD)) ? Number(rawAmountUSD) : 0;

    let bestMatch = null;
    let highestConfidence = 0;
    let creditAmount = 0;
    let isProtection = false;
    let protectionReason = '';

    // Refunds, reversals, and zero-amount authorizations never grant statement credits or protection
    if (amountUSD <= 0) {
      return {
        transactionId: transaction.transactionId || transaction._id,
        merchant: transaction.merchant,
        amountUSD,
        category: txCategory,
        matchedBenefit: null,
        benefitCreditApplied: 0,
        isProtectionEligible: false,
        protectionDetails: null,
        mappedAt: new Date(),
      };
    }

    // 1. Check for Purchase Protection eligibility (electronics/durables >= $50)
    const isHighValueDurable = (
      txCategory === 'electronics' ||
      mcc === '5732' ||
      /apple|best buy|samsung|sony|dell|laptop|camera|bose|gadget|croma|reliance digital/i.test(merchantLower)
    ) && amountUSD >= 50;

    const protectionBenefit = availableBenefits.find(b => b.category === 'protection_coverage');
    if (isHighValueDurable && protectionBenefit) {
      isProtection = true;
      protectionReason = `Eligible for 90-day purchase protection up to $${protectionBenefit.dollarValueCap} against damage/theft.`;
    }

    // 2. Score statement credits and lounge visits
    for (const benefit of availableBenefits) {
      if (benefit.category === 'protection_coverage') {
        continue;
      }

      const criteria = benefit.matchingCriteria || {};
      let matchScore = 0;
      const matchedReason = [];

      // A. MCC Match
      if (criteria.mccCodes && criteria.mccCodes.includes(mcc)) {
        matchScore += 0.50;
        matchedReason.push(`MCC code ${mcc} matched`);
      }

      // B. Keyword Match in Merchant Name
      if (criteria.merchantKeywords && criteria.merchantKeywords.length > 0) {
        const keywordHit = criteria.merchantKeywords.find(kw => merchantLower.includes(kw.toLowerCase()));
        if (keywordHit) {
          matchScore += 0.45;
          matchedReason.push(`Merchant keyword "${keywordHit}" matched`);
        }
      }

      // C. Category Match (only for currency statement credits; lounge visits require keyword match)
      if (
        STATEMENT_CREDIT_CATEGORIES.has(benefit.category) &&
        criteria.eligibleCategories &&
        criteria.eligibleCategories.includes(txCategory)
      ) {
        matchScore += 0.30;
        matchedReason.push(`Category "${txCategory}" matched`);
      }

      // D. Minimum amount check
      if (criteria.minTransactionAmount && amountUSD < criteria.minTransactionAmount) {
        matchScore = 0;
      }

      if (matchScore <= 0.4) {
        continue;
      }

      if (benefit.category === 'lounge_visit') {
        const usedUnits = currentClaimBalances[benefit.benefitId] || 0;
        const totalUnits = benefit.totalUnits || 4;
        if (usedUnits < totalUnits && matchScore > highestConfidence) {
          highestConfidence = Math.min(1.0, matchScore);
          const passValue = benefit.unitValueEquivalent || 35;
          bestMatch = {
            benefitId: benefit.benefitId,
            benefitTitle: benefit.title,
            category: benefit.category,
            unitType: benefit.unitType || 'passes',
            confidenceScore: Math.round(highestConfidence * 100) / 100,
            matchedReasons: matchedReason,
            remainingBeforeTx: totalUnits - usedUnits,
            eligibleCredit: passValue,
            isFullReimbursement: true,
          };
          creditAmount = 0;
        }
        continue;
      }

      if (!STATEMENT_CREDIT_CATEGORIES.has(benefit.category)) {
        continue;
      }

      const alreadyClaimed = currentClaimBalances[benefit.benefitId] || 0;
      const remainingAllowance = Math.max(0, (benefit.dollarValueCap || 0) - alreadyClaimed);
      const eligibleCredit = Math.round(Math.min(amountUSD, remainingAllowance) * 100) / 100;

      // Prefer benefits that still have remaining allowance when confidence ties
      const effectivePriority = eligibleCredit > 0 ? matchScore : matchScore * 0.5;
      const currentPriority = bestMatch && bestMatch.eligibleCredit > 0 ? highestConfidence : highestConfidence * 0.5;

      if (effectivePriority > currentPriority || (effectivePriority === currentPriority && eligibleCredit > creditAmount)) {
        highestConfidence = Math.min(1.0, matchScore);
        bestMatch = {
          benefitId: benefit.benefitId,
          benefitTitle: benefit.title,
          category: benefit.category,
          unitType: benefit.unitType || 'currency',
          confidenceScore: Math.round(highestConfidence * 100) / 100,
          matchedReasons: matchedReason,
          remainingBeforeTx: remainingAllowance,
          eligibleCredit,
          isFullReimbursement: eligibleCredit >= amountUSD,
        };
        creditAmount = eligibleCredit;
      }
    }

    return {
      transactionId: transaction.transactionId || transaction._id,
      merchant: transaction.merchant,
      amountUSD,
      category: txCategory,
      matchedBenefit: bestMatch,
      benefitCreditApplied: creditAmount,
      isProtectionEligible: isProtection,
      protectionDetails: isProtection ? {
        coveredAmount: Math.min(amountUSD, protectionBenefit?.dollarValueCap || 1000),
        coverageDays: 90,
        reason: protectionReason,
      } : null,
      mappedAt: new Date(),
    };
  }

  /**
   * Checks whether another enrolled card in the user's wallet would yield a better statement credit.
   */
  findCrossCardOpportunity(transaction, usedUserCardId, allUserCards = [], claimBalancesByCard = new Map(), currentCreditApplied = 0) {
    const rawAmountUSD = transaction.amountUSD ?? transaction.amount ?? 0;
    if (!Number.isFinite(Number(rawAmountUSD)) || Number(rawAmountUSD) <= 0) {
      return null;
    }

    let bestOpportunity = null;
    let highestGain = currentCreditApplied;

    for (const uc of allUserCards) {
      if (String(uc._id) === String(usedUserCardId)) continue;
      const card = uc.cardId;
      if (!card?.benefits) continue;

      const balances = claimBalancesByCard.get(String(uc._id)) || {};
      const evalOther = this.evaluateTransaction(transaction, card.benefits, balances);
      const potentialCredit = evalOther.benefitCreditApplied || 0;

      if (potentialCredit > highestGain && potentialCredit >= 1 && evalOther.matchedBenefit) {
        highestGain = potentialCredit;
        bestOpportunity = {
          recommendedUserCardId: uc._id,
          recommendedCardName: uc.customNickname || card.name,
          benefitId: evalOther.matchedBenefit.benefitId,
          benefitTitle: evalOther.matchedBenefit.benefitTitle,
          potentialCreditUSD: potentialCredit,
          reason: `Using ${uc.customNickname || card.name} could have unlocked $${potentialCredit} via ${evalOther.matchedBenefit.benefitTitle}.`,
        };
      }
    }

    return bestOpportunity;
  }

  /**
   * Batch maps transactions across a user's card portfolio with rolling per-card cap enforcement
   * and cross-card optimization insights.
   */
  mapTransactionBatch(transactions, userCards) {
    const cardMap = new Map();
    const balancesByCard = new Map();

    for (const uc of userCards) {
      const cardObj = uc.cardId && uc.cardId.benefits ? uc.cardId : null;
      if (cardObj) {
        cardMap.set(String(uc._id), cardObj.benefits || []);
        balancesByCard.set(String(uc._id), {});
      }
    }

    let totalCreditsRedeemed = 0;
    const results = [];

    for (const tx of transactions) {
      const cardIdKey = tx.userCardId ? String(tx.userCardId) : null;
      const benefits = cardIdKey ? (cardMap.get(cardIdKey) || []) : [];
      const cardBalances = cardIdKey ? (balancesByCard.get(cardIdKey) || {}) : {};

      const evalResult = this.evaluateTransaction(tx, benefits, cardBalances);
      const missedCardRecommendation = this.findCrossCardOpportunity(
        tx,
        cardIdKey,
        userCards,
        balancesByCard,
        evalResult.benefitCreditApplied
      );

      if (evalResult.matchedBenefit && evalResult.benefitCreditApplied > 0) {
        const bId = evalResult.matchedBenefit.benefitId;
        cardBalances[bId] = (cardBalances[bId] || 0) + evalResult.benefitCreditApplied;
        totalCreditsRedeemed += evalResult.benefitCreditApplied;
      }

      results.push({
        ...evalResult,
        missedCardRecommendation,
      });
    }

    return {
      mappedTransactions: results,
      totalCreditsRedeemed: Math.round(totalCreditsRedeemed * 100) / 100,
    };
  }
}

module.exports = new MappingEngine();
