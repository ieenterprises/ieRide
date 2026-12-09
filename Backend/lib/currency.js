const EURO_COUNTRIES = new Set([
  "AT", "BE", "CY", "EE", "FI", "FR", "DE", "GR", "HR", "IE",
  "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES",
]);

const CURRENCY_BY_COUNTRY = {
  NG: { code: "NGN", symbol: "₦", multiplier: 800 },
  GB: { code: "GBP", symbol: "£", multiplier: 0.8 },
  US: { code: "USD", symbol: "$", multiplier: 1.0 },
  CA: { code: "CAD", symbol: "CA$", multiplier: 1.35 },
  AU: { code: "AUD", symbol: "A$", multiplier: 1.5 },
  IN: { code: "INR", symbol: "₹", multiplier: 15 },
  GH: { code: "GHS", symbol: "₵", multiplier: 15 },
  KE: { code: "KES", symbol: "KSh", multiplier: 130 },
  ZA: { code: "ZAR", symbol: "R", multiplier: 18 },
};

function getCurrencyForCountry(countryCode) {
  const code = String(countryCode || "").trim().toUpperCase();
  if (CURRENCY_BY_COUNTRY[code]) {
    return CURRENCY_BY_COUNTRY[code];
  }
  if (EURO_COUNTRIES.has(code)) {
    return { code: "EUR", symbol: "€", multiplier: 0.92 };
  }
  return { code: "USD", symbol: "$", multiplier: 1.0 };
}

module.exports = {
  getCurrencyForCountry,
};
