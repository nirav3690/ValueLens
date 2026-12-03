/**
 * Shared Benefit Reset-Cycle Utilities
 * Single source of truth for UTC cycle boundaries across analytics, mapping, and claims.
 */

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Computes [cycleStart, cycleEnd] Date objects (UTC) for a benefit at a reference date.
 */
function anniversaryDate(year, month, day) {
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(day, lastDay));
}

function getActiveCycleWindow(resetPeriod = 'calendar_year', enrolledDate = null, referenceDate = new Date()) {
  const ref = new Date(referenceDate);
  const year = ref.getUTCFullYear();
  const month = ref.getUTCMonth();

  if (resetPeriod === 'monthly') {
    const start = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0, 0) - 1);
    return { cycleStart: start, cycleEnd: end };
  }

  if (resetPeriod === 'quarterly') {
    const qStartMonth = Math.floor(month / 3) * 3;
    const start = new Date(Date.UTC(year, qStartMonth, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(year, qStartMonth + 3, 1, 0, 0, 0, 0) - 1);
    return { cycleStart: start, cycleEnd: end };
  }

  if (resetPeriod === 'card_anniversary' && enrolledDate) {
    const enrolled = new Date(enrolledDate);
    if (Number.isFinite(enrolled.getTime()) && enrolled.getTime() <= ref.getTime()) {
      const annivMonth = enrolled.getUTCMonth();
      const annivDay = enrolled.getUTCDate();
      let startYear = year;
      let start = new Date(anniversaryDate(startYear, annivMonth, annivDay));
      if (start.getTime() > ref.getTime()) {
        startYear -= 1;
        start = new Date(anniversaryDate(startYear, annivMonth, annivDay));
      }
      const end = new Date(anniversaryDate(startYear + 1, annivMonth, annivDay) - 1);
      return { cycleStart: start, cycleEnd: end };
    }
  }

  return {
    cycleStart: new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0)),
    cycleEnd: new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0, 0) - 1),
  };
}

/**
 * Returns the cycle start timestamp (UTC ms) for historical monthly series evaluation.
 * Monthly benefits accumulate YTD against annualized dollarValueCap to stay consistent with snapshot caps.
 */
function getCumulativeCycleStartMs(resetPeriod, enrolledDate, year, monthIndex, effectiveEnd) {
  if (resetPeriod === 'quarterly') {
    const qStartMonth = Math.floor(monthIndex / 3) * 3;
    return Date.UTC(year, qStartMonth, 1, 0, 0, 0, 0);
  }
  if (resetPeriod === 'card_anniversary' && enrolledDate) {
    const enrolled = new Date(enrolledDate);
    if (Number.isFinite(enrolled.getTime()) && enrolled.getTime() <= effectiveEnd.getTime()) {
      const annivMonth = enrolled.getUTCMonth();
      const annivDay = enrolled.getUTCDate();
      let candidate = anniversaryDate(year, annivMonth, annivDay);
      if (candidate > effectiveEnd.getTime()) {
        candidate = anniversaryDate(year - 1, annivMonth, annivDay);
      }
      return candidate;
    }
  }
  return Date.UTC(year, 0, 1, 0, 0, 0, 0);
}

module.exports = {
  MONTH_NAMES,
  NINETY_DAYS_MS,
  getActiveCycleWindow,
  getCumulativeCycleStartMs,
};
