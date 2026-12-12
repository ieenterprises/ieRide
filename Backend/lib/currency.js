// Comprehensive ISO-3166-1 alpha-2 country -> currency mapping for all countries
// multiplier: fare scaling factor relative to base USD pricing
// unitsPerUsd: approximate units of local currency per 1 USD (used for cross-country overall revenue aggregation)

const RAW_COUNTRIES = [
  ["AF", "Afghanistan", "AFN", "؋", 70, 70],
  ["AL", "Albania", "ALL", "L", 92, 92],
  ["DZ", "Algeria", "DZD", "د.ج", 134, 134],
  ["AD", "Andorra", "EUR", "€", 0.92, 0.92],
  ["AO", "Angola", "AOA", "Kz", 850, 850],
  ["AG", "Antigua and Barbuda", "XCD", "EC$", 2.7, 2.7],
  ["AR", "Argentina", "ARS", "$", 950, 950],
  ["AM", "Armenia", "AMD", "֏", 390, 390],
  ["AU", "Australia", "AUD", "A$", 1.5, 1.5],
  ["AT", "Austria", "EUR", "€", 0.92, 0.92],
  ["AZ", "Azerbaijan", "AZN", "₼", 1.7, 1.7],
  ["BS", "Bahamas", "BSD", "B$", 1.0, 1.0],
  ["BH", "Bahrain", "BHD", ".د.ب", 0.38, 0.38],
  ["BD", "Bangladesh", "BDT", "৳", 118, 118],
  ["BB", "Barbados", "BBD", "Bds$", 2.0, 2.0],
  ["BY", "Belarus", "BYN", "Br", 3.25, 3.25],
  ["BE", "Belgium", "EUR", "€", 0.92, 0.92],
  ["BZ", "Belize", "BZD", "BZ$", 2.0, 2.0],
  ["BJ", "Benin", "XOF", "CFA", 605, 605],
  ["BT", "Bhutan", "BTN", "Nu.", 84, 84],
  ["BO", "Bolivia", "BOB", "Bs.", 6.9, 6.9],
  ["BA", "Bosnia and Herzegovina", "BAM", "KM", 1.8, 1.8],
  ["BW", "Botswana", "BWP", "P", 13.5, 13.5],
  ["BR", "Brazil", "BRL", "R$", 5.5, 5.5],
  ["BN", "Brunei", "BND", "B$", 1.35, 1.35],
  ["BG", "Bulgaria", "BGN", "лв", 1.8, 1.8],
  ["BF", "Burkina Faso", "XOF", "CFA", 605, 605],
  ["BI", "Burundi", "BIF", "FBu", 2880, 2880],
  ["CV", "Cabo Verde", "CVE", "$", 101, 101],
  ["KH", "Cambodia", "KHR", "៛", 4050, 4050],
  ["CM", "Cameroon", "XAF", "FCFA", 605, 605],
  ["CA", "Canada", "CAD", "CA$", 1.35, 1.35],
  ["CF", "Central African Republic", "XAF", "FCFA", 605, 605],
  ["TD", "Chad", "XAF", "FCFA", 605, 605],
  ["CL", "Chile", "CLP", "CLP$", 940, 940],
  ["CN", "China", "CNY", "¥", 7.2, 7.2],
  ["CO", "Colombia", "COP", "COL$", 4100, 4100],
  ["KM", "Comoros", "KMF", "CF", 453, 453],
  ["CG", "Congo", "XAF", "FCFA", 605, 605],
  ["CD", "Congo (DRC)", "CDF", "FC", 2800, 2800],
  ["CR", "Costa Rica", "CRC", "₡", 515, 515],
  ["CI", "Côte d'Ivoire", "XOF", "CFA", 605, 605],
  ["HR", "Croatia", "EUR", "€", 0.92, 0.92],
  ["CU", "Cuba", "CUP", "$", 24, 24],
  ["CY", "Cyprus", "EUR", "€", 0.92, 0.92],
  ["CZ", "Czechia", "CZK", "Kč", 23, 23],
  ["DK", "Denmark", "DKK", "kr", 6.9, 6.9],
  ["DJ", "Djibouti", "DJF", "Fdj", 178, 178],
  ["DM", "Dominica", "XCD", "EC$", 2.7, 2.7],
  ["DO", "Dominican Republic", "DOP", "RD$", 59, 59],
  ["EC", "Ecuador", "USD", "$", 1.0, 1.0],
  ["EG", "Egypt", "EGP", "E£", 48, 48],
  ["SV", "El Salvador", "USD", "$", 1.0, 1.0],
  ["GQ", "Equatorial Guinea", "XAF", "FCFA", 605, 605],
  ["ER", "Eritrea", "ERN", "Nfk", 15, 15],
  ["EE", "Estonia", "EUR", "€", 0.92, 0.92],
  ["SZ", "Eswatini", "SZL", "E", 18, 18],
  ["ET", "Ethiopia", "ETB", "Br", 115, 115],
  ["FJ", "Fiji", "FJD", "FJ$", 2.25, 2.25],
  ["FI", "Finland", "EUR", "€", 0.92, 0.92],
  ["FR", "France", "EUR", "€", 0.92, 0.92],
  ["GA", "Gabon", "XAF", "FCFA", 605, 605],
  ["GM", "Gambia", "GMD", "D", 70, 70],
  ["GE", "Georgia", "GEL", "₾", 2.7, 2.7],
  ["DE", "Germany", "EUR", "€", 0.92, 0.92],
  ["GH", "Ghana", "GHS", "₵", 15, 15],
  ["GR", "Greece", "EUR", "€", 0.92, 0.92],
  ["GD", "Grenada", "XCD", "EC$", 2.7, 2.7],
  ["GT", "Guatemala", "GTQ", "Q", 7.75, 7.75],
  ["GN", "Guinea", "GNF", "FG", 8600, 8600],
  ["GW", "Guinea-Bissau", "XOF", "CFA", 605, 605],
  ["GY", "Guyana", "GYD", "G$", 209, 209],
  ["HT", "Haiti", "HTG", "G", 131, 131],
  ["HN", "Honduras", "HNL", "L", 24.8, 24.8],
  ["HK", "Hong Kong", "HKD", "HK$", 7.8, 7.8],
  ["HU", "Hungary", "HUF", "Ft", 365, 365],
  ["IS", "Iceland", "ISK", "kr", 138, 138],
  ["IN", "India", "INR", "₹", 15, 84],
  ["ID", "Indonesia", "IDR", "Rp", 15500, 15500],
  ["IR", "Iran", "IRR", "﷼", 42000, 42000],
  ["IQ", "Iraq", "IQD", "ع.د", 1310, 1310],
  ["IE", "Ireland", "EUR", "€", 0.92, 0.92],
  ["IL", "Israel", "ILS", "₪", 3.7, 3.7],
  ["IT", "Italy", "EUR", "€", 0.92, 0.92],
  ["JM", "Jamaica", "JMD", "J$", 157, 157],
  ["JP", "Japan", "JPY", "¥", 150, 150],
  ["JO", "Jordan", "JOD", "د.ا", 0.71, 0.71],
  ["KZ", "Kazakhstan", "KZT", "₸", 480, 480],
  ["KE", "Kenya", "KES", "KSh", 130, 130],
  ["KI", "Kiribati", "AUD", "A$", 1.5, 1.5],
  ["KP", "Korea (North)", "KPW", "₩", 900, 900],
  ["KR", "Korea (South)", "KRW", "₩", 1360, 1360],
  ["KW", "Kuwait", "KWD", "د.ك", 0.31, 0.31],
  ["KG", "Kyrgyzstan", "KGS", "с", 86, 86],
  ["LA", "Laos", "LAK", "₭", 22000, 22000],
  ["LV", "Latvia", "EUR", "€", 0.92, 0.92],
  ["LB", "Lebanon", "LBP", "ل.ل", 89500, 89500],
  ["LS", "Lesotho", "LSL", "L", 18, 18],
  ["LR", "Liberia", "LRD", "L$", 194, 194],
  ["LY", "Libya", "LYD", "ل.د", 4.8, 4.8],
  ["LI", "Liechtenstein", "CHF", "CHF", 0.88, 0.88],
  ["LT", "Lithuania", "EUR", "€", 0.92, 0.92],
  ["LU", "Luxembourg", "EUR", "€", 0.92, 0.92],
  ["MG", "Madagascar", "MGA", "Ar", 4550, 4550],
  ["MW", "Malawi", "MWK", "MK", 1730, 1730],
  ["MY", "Malaysia", "MYR", "RM", 4.4, 4.4],
  ["MV", "Maldives", "MVR", "Rf", 15.4, 15.4],
  ["ML", "Mali", "XOF", "CFA", 605, 605],
  ["MT", "Malta", "EUR", "€", 0.92, 0.92],
  ["MH", "Marshall Islands", "USD", "$", 1.0, 1.0],
  ["MR", "Mauritania", "MRU", "UM", 39.5, 39.5],
  ["MU", "Mauritius", "MUR", "₨", 46, 46],
  ["MX", "Mexico", "MXN", "Mex$", 19, 19],
  ["FM", "Micronesia", "USD", "$", 1.0, 1.0],
  ["MD", "Moldova", "MDL", "L", 17.7, 17.7],
  ["MC", "Monaco", "EUR", "€", 0.92, 0.92],
  ["MN", "Mongolia", "MNT", "₮", 3400, 3400],
  ["ME", "Montenegro", "EUR", "€", 0.92, 0.92],
  ["MA", "Morocco", "MAD", "د.م.", 9.8, 9.8],
  ["MZ", "Mozambique", "MZN", "MT", 63.8, 63.8],
  ["MM", "Myanmar", "MMK", "K", 2100, 2100],
  ["NA", "Namibia", "NAD", "N$", 18, 18],
  ["NR", "Nauru", "AUD", "A$", 1.5, 1.5],
  ["NP", "Nepal", "NPR", "₨", 134, 134],
  ["NL", "Netherlands", "EUR", "€", 0.92, 0.92],
  ["NZ", "New Zealand", "NZD", "NZ$", 1.65, 1.65],
  ["NI", "Nicaragua", "NIO", "C$", 36.8, 36.8],
  ["NE", "Niger", "XOF", "CFA", 605, 605],
  ["NG", "Nigeria", "NGN", "₦", 800, 1550],
  ["MK", "North Macedonia", "MKD", "ден", 56.5, 56.5],
  ["NO", "Norway", "NOK", "kr", 10.8, 10.8],
  ["OM", "Oman", "OMR", "ر.ع.", 0.38, 0.38],
  ["PK", "Pakistan", "PKR", "₨", 278, 278],
  ["PW", "Palau", "USD", "$", 1.0, 1.0],
  ["PS", "Palestine", "ILS", "₪", 3.7, 3.7],
  ["PA", "Panama", "PAB", "B/.", 1.0, 1.0],
  ["PG", "Papua New Guinea", "PGK", "K", 3.9, 3.9],
  ["PY", "Paraguay", "PYG", "₲", 7700, 7700],
  ["PE", "Peru", "PEN", "S/", 3.75, 3.75],
  ["PH", "Philippines", "PHP", "₱", 56, 56],
  ["PL", "Poland", "PLN", "zł", 3.95, 3.95],
  ["PT", "Portugal", "EUR", "€", 0.92, 0.92],
  ["QA", "Qatar", "QAR", "ر.ق", 3.64, 3.64],
  ["RO", "Romania", "RON", "lei", 4.6, 4.6],
  ["RU", "Russia", "RUB", "₽", 92, 92],
  ["RW", "Rwanda", "RWF", "FRw", 1340, 1340],
  ["KN", "Saint Kitts and Nevis", "XCD", "EC$", 2.7, 2.7],
  ["LC", "Saint Lucia", "XCD", "EC$", 2.7, 2.7],
  ["VC", "Saint Vincent and the Grenadines", "XCD", "EC$", 2.7, 2.7],
  ["WS", "Samoa", "WST", "T", 2.75, 2.75],
  ["SM", "San Marino", "EUR", "€", 0.92, 0.92],
  ["ST", "São Tomé and Príncipe", "STN", "Db", 22.5, 22.5],
  ["SA", "Saudi Arabia", "SAR", "ر.س", 3.75, 3.75],
  ["SN", "Senegal", "XOF", "CFA", 605, 605],
  ["RS", "Serbia", "RSD", "дин.", 108, 108],
  ["SC", "Seychelles", "SCR", "₨", 13.8, 13.8],
  ["SL", "Sierra Leone", "SLE", "Le", 22.5, 22.5],
  ["SG", "Singapore", "SGD", "S$", 1.35, 1.35],
  ["SK", "Slovakia", "EUR", "€", 0.92, 0.92],
  ["SI", "Slovenia", "EUR", "€", 0.92, 0.92],
  ["SB", "Solomon Islands", "SBD", "SI$", 8.4, 8.4],
  ["SO", "Somalia", "SOS", "Sh", 571, 571],
  ["ZA", "South Africa", "ZAR", "R", 18, 18],
  ["SS", "South Sudan", "SSP", "£", 1300, 1300],
  ["ES", "Spain", "EUR", "€", 0.92, 0.92],
  ["LK", "Sri Lanka", "LKR", "Rs", 300, 300],
  ["SD", "Sudan", "SDG", "ج.س.", 601, 601],
  ["SR", "Suriname", "SRD", "$", 31, 31],
  ["SE", "Sweden", "SEK", "kr", 10.5, 10.5],
  ["CH", "Switzerland", "CHF", "CHF", 0.88, 0.88],
  ["SY", "Syria", "SYP", "£", 13000, 13000],
  ["TW", "Taiwan", "TWD", "NT$", 32, 32],
  ["TJ", "Tajikistan", "TJS", "ЅМ", 10.6, 10.6],
  ["TZ", "Tanzania", "TZS", "TSh", 2700, 2700],
  ["TH", "Thailand", "THB", "฿", 35, 35],
  ["TL", "Timor-Leste", "USD", "$", 1.0, 1.0],
  ["TG", "Togo", "XOF", "CFA", 605, 605],
  ["TO", "Tonga", "TOP", "T$", 2.35, 2.35],
  ["TT", "Trinidad and Tobago", "TTD", "TT$", 6.8, 6.8],
  ["TN", "Tunisia", "TND", "د.ت", 3.1, 3.1],
  ["TR", "Turkey", "TRY", "₺", 34, 34],
  ["TM", "Turkmenistan", "TMT", "m", 3.5, 3.5],
  ["TV", "Tuvalu", "AUD", "A$", 1.5, 1.5],
  ["UG", "Uganda", "UGX", "USh", 3700, 3700],
  ["UA", "Ukraine", "UAH", "₴", 41, 41],
  ["AE", "United Arab Emirates", "AED", "د.إ", 3.67, 3.67],
  ["GB", "United Kingdom", "GBP", "£", 0.8, 0.79],
  ["US", "United States", "USD", "$", 1.0, 1.0],
  ["UY", "Uruguay", "UYU", "$U", 40, 40],
  ["UZ", "Uzbekistan", "UZS", "so'm", 12700, 12700],
  ["VU", "Vanuatu", "VUV", "VT", 119, 119],
  ["VA", "Vatican City", "EUR", "€", 0.92, 0.92],
  ["VE", "Venezuela", "VES", "Bs.", 36.5, 36.5],
  ["VN", "Vietnam", "VND", "₫", 25000, 25000],
  ["YE", "Yemen", "YER", "﷼", 250, 250],
  ["ZM", "Zambia", "ZMW", "ZK", 26, 26],
  ["ZW", "Zimbabwe", "ZWG", "ZiG", 13.8, 13.8],
];

const CURRENCY_BY_COUNTRY = {};
const CURRENCY_BY_CODE = {};

let liveRatesPerUsd = { USD: 1 };
let liveRatesMeta = {
  source: "fallback-table",
  isLive: false,
  updatedAt: null,
  providerUpdatedAt: null,
};

for (const [countryCode, countryName, code, symbol, multiplier, unitsPerUsd] of RAW_COUNTRIES) {
  const entry = {
    countryCode,
    countryName,
    code,
    symbol,
    baseMultiplier: multiplier,
    baseUnitsPerUsd: unitsPerUsd,
    multiplier,
    unitsPerUsd,
  };
  CURRENCY_BY_COUNTRY[countryCode] = entry;
  if (!CURRENCY_BY_CODE[code]) {
    CURRENCY_BY_CODE[code] = entry;
  }
}

function setLiveUsdRates(ratesMap = {}, meta = {}) {
  if (!ratesMap || typeof ratesMap !== "object") return;
  const cleaned = { USD: 1 };
  for (const [k, v] of Object.entries(ratesMap)) {
    const num = Number(v);
    if (k && Number.isFinite(num) && num > 0) {
      cleaned[String(k).trim().toUpperCase()] = num;
    }
  }
  liveRatesPerUsd = cleaned;
  liveRatesMeta = {
    source: meta.source || "open.er-api.com",
    isLive: Boolean(meta.isLive ?? Object.keys(cleaned).length > 1),
    updatedAt: meta.updatedAt || new Date().toISOString(),
    providerUpdatedAt: meta.providerUpdatedAt || null,
  };
}

function getLiveUnitsPerUsd(currencyCode) {
  const code = String(currencyCode || "USD").trim().toUpperCase();
  if (code === "USD") return 1.0;
  const live = liveRatesPerUsd[code];
  if (Number.isFinite(live) && live > 0) return live;
  const fallback = CURRENCY_BY_CODE[code]?.baseUnitsPerUsd;
  return Number.isFinite(fallback) && fallback > 0 ? fallback : 1.0;
}

function enrichEntryWithLiveRate(entry) {
  const liveRate = getLiveUnitsPerUsd(entry.code);
  // Keep existing local fare pricing multiplier unchanged; live rate is used for conversions, Paystack charges & USD revenue aggregation
  return {
    ...entry,
    multiplier: Number(entry.baseMultiplier || 1) || 1,
    unitsPerUsd: liveRate,
    isLiveRate: liveRatesMeta.isLive,
  };
}

function getCurrencyForCountry(countryCode) {
  const code = String(countryCode || "").trim().toUpperCase();
  if (CURRENCY_BY_COUNTRY[code]) {
    return enrichEntryWithLiveRate(CURRENCY_BY_COUNTRY[code]);
  }
  return {
    countryCode: code || "US",
    countryName: code || "United States",
    code: "USD",
    symbol: "$",
    multiplier: 1.0,
    unitsPerUsd: 1.0,
    isLiveRate: liveRatesMeta.isLive,
  };
}

function getCurrencyInfoByCode(currencyCode) {
  const code = String(currencyCode || "").trim().toUpperCase();
  if (CURRENCY_BY_CODE[code]) {
    return enrichEntryWithLiveRate(CURRENCY_BY_CODE[code]);
  }
  const liveRate = getLiveUnitsPerUsd(code);
  return {
    code: code || "USD",
    symbol: "$",
    multiplier: liveRate,
    unitsPerUsd: liveRate,
    isLiveRate: liveRatesMeta.isLive,
  };
}

function toUsd(amount, currencyCode) {
  const rate = getLiveUnitsPerUsd(currencyCode);
  return Number(amount || 0) / (rate > 0 ? rate : 1);
}

function convertCurrency(amount, fromCurrencyCode, toCurrencyCode) {
  const numericAmount = Number(amount || 0);
  const from = String(fromCurrencyCode || "USD").trim().toUpperCase();
  const to = String(toCurrencyCode || "USD").trim().toUpperCase();
  if (!Number.isFinite(numericAmount)) return 0;
  if (from === to) return numericAmount;
  const usdValue = toUsd(numericAmount, from);
  const targetRate = getLiveUnitsPerUsd(to);
  return usdValue * targetRate;
}

function getLiveRatesMetadata() {
  return {
    ...liveRatesMeta,
    rates: { ...liveRatesPerUsd },
  };
}

module.exports = {
  RAW_COUNTRIES,
  CURRENCY_BY_COUNTRY,
  setLiveUsdRates,
  getLiveUnitsPerUsd,
  getLiveRatesMetadata,
  getCurrencyForCountry,
  getCurrencyInfoByCode,
  toUsd,
  convertCurrency,
};
