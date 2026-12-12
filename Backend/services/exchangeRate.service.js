const axios = require("axios");
const {
  setLiveUsdRates,
  getLiveRatesMetadata,
  getLiveUnitsPerUsd,
  convertCurrency,
} = require("../lib/currency");

const REFRESH_INTERVAL_MS = 15 * 60 * 1000; // Refresh live USD FX rates every 15 minutes
let lastFetchTs = 0;
let inflightPromise = null;

async function fetchFromProviders() {
  // Primary free live provider (USD base, 160+ world currencies, no API key required)
  try {
    const res = await axios.get("https://open.er-api.com/v6/latest/USD", {
      timeout: 8000,
    });
    if (res.data?.result === "success" && res.data?.rates) {
      setLiveUsdRates(res.data.rates, {
        source: "open.er-api.com",
        isLive: true,
        updatedAt: new Date().toISOString(),
        providerUpdatedAt: res.data.time_last_update_utc || null,
      });
      lastFetchTs = Date.now();
      return getLiveRatesMetadata();
    }
  } catch (err) {
    console.warn("Primary FX provider (open.er-api.com) unreachable:", err.message);
  }

  // Secondary free live provider fallback (ECB / Frankfurter)
  try {
    const res = await axios.get("https://api.frankfurter.dev/v1/latest?base=USD", {
      timeout: 8000,
    });
    if (res.data?.rates) {
      setLiveUsdRates(
        { USD: 1, ...res.data.rates },
        {
          source: "api.frankfurter.dev",
          isLive: true,
          updatedAt: new Date().toISOString(),
          providerUpdatedAt: res.data.date || null,
        }
      );
      lastFetchTs = Date.now();
      return getLiveRatesMetadata();
    }
  } catch (err) {
    console.warn("Secondary FX provider (frankfurter) unreachable:", err.message);
  }

  return getLiveRatesMetadata();
}

async function ensureFreshRates(force = false) {
  const now = Date.now();
  if (!force && lastFetchTs > 0 && now - lastFetchTs < REFRESH_INTERVAL_MS) {
    return getLiveRatesMetadata();
  }
  if (!inflightPromise) {
    inflightPromise = fetchFromProviders().finally(() => {
      inflightPromise = null;
    });
  }
  return inflightPromise;
}

function startExchangeRateAutoRefresh() {
  ensureFreshRates(true).catch(() => {});
  const timer = setInterval(() => {
    ensureFreshRates(true).catch(() => {});
  }, REFRESH_INTERVAL_MS);
  if (typeof timer.unref === "function") {
    timer.unref();
  }
}

async function getExchangeRatesSnapshot({ from, to, amount } = {}) {
  const meta = await ensureFreshRates(false);
  const featuredCodes = ["USD", "NGN", "GBP", "EUR", "CAD", "GHS", "KES", "ZAR", "AED", "INR"];
  const featuredRates = {};
  for (const code of featuredCodes) {
    featuredRates[code] = Number(getLiveUnitsPerUsd(code).toFixed(4));
  }

  const response = {
    base: "USD",
    isLive: meta.isLive,
    source: meta.source,
    updatedAt: meta.updatedAt,
    providerUpdatedAt: meta.providerUpdatedAt,
    featuredRates,
    rates: meta.rates,
  };

  if (from && to && amount != null) {
    const numericAmount = Number(amount);
    const converted = convertCurrency(numericAmount, from, to);
    response.conversion = {
      from: String(from).toUpperCase(),
      to: String(to).toUpperCase(),
      amount: numericAmount,
      convertedAmount: Number(converted.toFixed(2)),
      rate: Number(convertCurrency(1, from, to).toFixed(6)),
    };
  }

  return response;
}

module.exports = {
  REFRESH_INTERVAL_MS,
  ensureFreshRates,
  startExchangeRateAutoRefresh,
  getExchangeRatesSnapshot,
};
