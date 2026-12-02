/**
 * Entitlement & Transaction Mapping Engine
 * Maps card member transactions to active credit card benefit entitlements.
 * Uses MCC (Merchant Category Code), category ontology, keyword matching,
 * and purchase protection eligibility rules.
 */

// Common MCC Code mappings
const MCC_REGISTRY = {
  // Dining & Restaurants
  '5812': { category: 'dining', name: 'Eating Places, Restaurants' },
  '5814': { category: 'dining', name: 'Fast Food Restaurants' },
  '5813': { category: 'dining', name: 'Bars, Cocktail Lounges' },
  '5499': { category: 'dining', name: 'Misc Food Stores, Specialty Markets' },

  // Travel & Airlines & Hotels
  '4511': { category: 'travel', name: 'Airlines, Air Carriers' },
  '3000': { category: 'travel', name: 'Airlines Specific' },
  '4722': { category: 'travel', name: 'Travel Agencies & Tour Operators' },
  '7011': { category: 'travel', name: 'Hotels, Motels, Resorts' },
  '4121': { category: 'travel', name: 'Taxicabs, Rideshares (Uber/Lyft)' },
  '4111': { category: 'travel', name: 'Commuter Transport, Ferries' },

  // Electronics & Retail (Protection Coverage candidates)
  '5732': { category: 'electronics', name: 'Electronics Stores' },
  '5311': { category: 'shopping', name: 'Department Stores' },
  '5999': { category: 'shopping', name: 'Miscellaneous Retail' },

  // Entertainment
  '7832': { category: 'entertainment', name: 'Motion Picture Theaters' },
  '7999': { category: 'entertainment', name: 'Recreation Services' },
  '4899': { category: 'entertainment', name: 'Cable, Satellite, Streaming' },
};

class MappingEngine {
  /**
   * Evaluates a single transaction against an array of available card benefits.
   * @param {Object} transaction - Transaction object (amount, merchant, mcc, category, date)
   * @param {Array} availableBenefits - Benefits associated with the card used
   * @param {Object} currentClaimBalances - Map of benefitId -> already claimed dollar value in cycle
   */
  evaluateTransaction(transaction, availableBenefits = [], currentClaimBalances = {}) {
    const merchantLower = (transaction.merchant || '').toLowerCase();
    const mcc = transaction.mcc || '';
    const txCategory = transaction.category || (MCC_REGISTRY[mcc] ? MCC_REGISTRY[mcc].category : 'general');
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

    // 1. Check for Purchase Protection eligibility (electronics/appliances >= $50)
    const isHighValueDurable = (txCategory === 'electronics' || mcc === '5732' || 
      /apple|best buy|samsung|sony|dell|laptop|camera|bose|gadget/i.test(merchantLower)) && amountUSD >= 50;
    
    const protectionBenefit = availableBenefits.find(b => b.category === 'protection_coverage');
    if (isHighValueDurable && protectionBenefit) {
      isProtection = true;
      protectionReason = `Eligible for 90-day purchase protection up to $${protectionBenefit.dollarValueCap} against damage/theft.`;
    }

    // 2. Iterate benefits to find highest matching statement credit / entitlement
    for (const benefit of availableBenefits) {
      const criteria = benefit.matchingCriteria || {};
      let matchScore = 0;
      let matchedReason = [];

      // A. MCC Match
      if (criteria.mccCodes && criteria.mccCodes.includes(mcc)) {
        matchScore += 0.50;
        matchedReason.push(`MCC code ${mcc} matched`);
      }

      // B. Keyword Match in Merchant Name
      if (criteria.merchantKeywords && criteria.merchantKeywords.length > 0) {
        const keywordHit = criteria.merchantKeywords.find(kw => merchantLower.includes(kw.toLowerCase()));
        if (keywordHit) {
          matchScore += 0.40;
          matchedReason.push(`Merchant keyword "${keywordHit}" matched`);
        }
      }

      // C. Category Match
      if (criteria.eligibleCategories && criteria.eligibleCategories.includes(txCategory)) {
        matchScore += 0.30;
        matchedReason.push(`Category "${txCategory}" matched`);
      }

      // D. Minimum amount check
      if (criteria.minTransactionAmount && amountUSD < criteria.minTransactionAmount) {
        matchScore = 0; // Disqualified if under minimum amount
      }

      // Check if benefit has remaining budget in current cycle
      const alreadyClaimed = currentClaimBalances[benefit.benefitId] || 0;
      const remainingAllowance = Math.max(0, (benefit.dollarValueCap || 0) - alreadyClaimed);

      if (matchScore > 0.4 && matchScore > highestConfidence) {
        highestConfidence = Math.min(1.0, matchScore);
        
        // Calculate eligible statement credit
        const eligibleCredit = Math.min(amountUSD, remainingAllowance);

        bestMatch = {
          benefitId: benefit.benefitId,
          benefitTitle: benefit.title,
          category: benefit.category,
          unitType: benefit.unitType,
          confidenceScore: Math.round(highestConfidence * 100) / 100,
          matchedReasons: matchedReason,
          remainingBeforeTx: remainingAllowance,
          eligibleCredit: Math.round(eligibleCredit * 100) / 100,
          isFullReimbursement: eligibleCredit >= amountUSD,
        };

        creditAmount = bestMatch.eligibleCredit;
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
   * Batch maps transactions for a user card portfolio
   */
  mapTransactionBatch(transactions, userCards) {
    // Map cardId -> benefits map for fast lookup
    const cardBenefitsMap = {};
    for (const uc of userCards) {
      const cardObj = uc.cardId && uc.cardId.benefits ? uc.cardId : null;
      if (cardObj) {
        cardBenefitsMap[uc._id.toString()] = cardObj.benefits || [];
      }
    }

    const currentBalances = {}; // Track dynamic cycle claim accumulation
    const results = [];

    for (const tx of transactions) {
      const cardIdKey = tx.userCardId ? tx.userCardId.toString() : null;
      const benefits = cardIdKey ? (cardBenefitsMap[cardIdKey] || []) : [];

      const evalResult = this.evaluateTransaction(tx, benefits, currentBalances);
      
      if (evalResult.matchedBenefit && evalResult.benefitCreditApplied > 0) {
        const bId = evalResult.matchedBenefit.benefitId;
        currentBalances[bId] = (currentBalances[bId] || 0) + evalResult.benefitCreditApplied;
      }

      results.push(evalResult);
    }

    return {
      mappedTransactions: results,
      totalCreditsRedeemed: Object.values(currentBalances).reduce((acc, v) => acc + v, 0),
    };
  }
}

module.exports = new MappingEngine();

