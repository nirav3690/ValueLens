const axios = require('axios');

/**
 * Currency Exchange Rate Service
 * Handles currency normalization to USD and target currencies.
 * Integrates with live exchange rate APIs with offline fallback & caching.
 */

class CurrencyService {
  constructor() {
    this.cache = null;
    this.lastFetched = 0;
    this.cacheTTL = 1000 * 60 * 60; // 1 hour

    // Fallback baseline rates relative to 1 USD
    this.fallbackRates = {
      USD: 1.0,
      INR: 84.50,
      EUR: 0.95,
      GBP: 0.79,
      CAD: 1.40,
      AUD: 1.55,
      SGD: 1.34,
      JPY: 153.20,
    };
  }

  async fetchRates() {
    const now = Date.now();
    if (this.cache && (now - this.lastFetched < this.cacheTTL)) {
      return this.cache;
    }

    try {
      // Primary: open exchange rate public endpoint
      const response = await axios.get('https://open.er-api.com/v6/latest/USD', { timeout: 4000 });
      if (response.data && response.data.rates) {
        this.cache = response.data.rates;
        this.lastFetched = now;
        return this.cache;
      }
    } catch (err) {
      // Fallback silently if offline or blocked
    }

    // Return fallback rates
    this.cache = this.fallbackRates;
    this.lastFetched = now;
    return this.cache;
  }

  async convertToUSD(amount, fromCurrency = 'USD') {
    const upperFrom = (fromCurrency || 'USD').toUpperCase();
    if (upperFrom === 'USD') return Number(amount);

    const rates = await this.fetchRates();
    const rate = rates[upperFrom] || this.fallbackRates[upperFrom] || 1;
    // Rate is units of 'FROM' per 1 USD -> USD = amount / rate
    const inUSD = Number(amount) / rate;
    return Math.round(inUSD * 100) / 100;
  }

  async convertFromUSD(amountUSD, toCurrency = 'USD') {
    const upperTo = (toCurrency || 'USD').toUpperCase();
    if (upperTo === 'USD') return Number(amountUSD);

    const rates = await this.fetchRates();
    const rate = rates[upperTo] || this.fallbackRates[upperTo] || 1;
    const inTarget = Number(amountUSD) * rate;
    return Math.round(inTarget * 100) / 100;
  }

  async getSupportedRates() {
    return await this.fetchRates();
  }
}

module.exports = new CurrencyService();

