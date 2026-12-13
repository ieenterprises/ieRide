const appSettingModel = require("../models/app-setting.model");

const PAYSTACK_SETTING_KEY = "paystack";
let cachedPaystack = {
  secretKey: "",
  publicKey: "",
  updatedAt: null,
};

function maskSecret(secret) {
  const s = String(secret || "").trim();
  if (!s) return "";
  if (s.length <= 12) return "••••••••";
  return `${s.slice(0, 8)}••••••••${s.slice(-4)}`;
}

async function loadSettingsFromDb() {
  try {
    const doc = await appSettingModel.findOne({ key: PAYSTACK_SETTING_KEY });
    if (doc) {
      cachedPaystack = {
        secretKey: String(doc.paystackSecretKey || "").trim(),
        publicKey: String(doc.paystackPublicKey || "").trim(),
        updatedAt: doc.updatedAt || null,
      };
      if (cachedPaystack.secretKey) {
        process.env.PAYSTACK_SECRET_KEY = cachedPaystack.secretKey;
      }
      if (cachedPaystack.publicKey) {
        process.env.PAYSTACK_PUBLIC_KEY = cachedPaystack.publicKey;
      }
    }
  } catch (err) {
    console.warn("Could not load persisted Paystack settings:", err.message);
  }
}

function getEffectivePaystackKeys() {
  const envSecret = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
  const envPublic = String(process.env.PAYSTACK_PUBLIC_KEY || "").trim();

  const secretKey =
    cachedPaystack.secretKey || (envSecret && !envSecret.startsWith("<") ? envSecret : "");
  const publicKey =
    cachedPaystack.publicKey || (envPublic && !envPublic.startsWith("<") ? envPublic : "");

  return {
    secretKey,
    publicKey,
    configured: Boolean(secretKey && !secretKey.startsWith("<")),
    mode: secretKey.startsWith("sk_live_")
      ? "live"
      : secretKey.startsWith("sk_test_")
      ? "test"
      : secretKey
      ? "custom"
      : "unconfigured",
    maskedSecretKey: maskSecret(secretKey),
    updatedAt: cachedPaystack.updatedAt,
  };
}

async function savePaystackKeys({ secretKey, publicKey }) {
  const current = getEffectivePaystackKeys();
  const nextSecret =
    secretKey !== undefined && String(secretKey).trim() !== ""
      ? String(secretKey).trim()
      : current.secretKey;
  const nextPublic =
    publicKey !== undefined && String(publicKey).trim() !== ""
      ? String(publicKey).trim()
      : current.publicKey;

  if (!nextSecret || !nextPublic) {
    throw new Error("Both Paystack Secret Key and Public Key are required");
  }
  if (!/^sk_(live|test)_/i.test(nextSecret)) {
    throw new Error("Paystack Secret Key must start with sk_live_ or sk_test_");
  }
  if (!/^pk_(live|test)_/i.test(nextPublic)) {
    throw new Error("Paystack Public Key must start with pk_live_ or pk_test_");
  }

  const now = new Date().toISOString();
  const existing = await appSettingModel.findOne({ key: PAYSTACK_SETTING_KEY });
  if (existing) {
    await appSettingModel.findOneAndUpdate(
      { _id: existing._id },
      {
        key: PAYSTACK_SETTING_KEY,
        paystackSecretKey: nextSecret,
        paystackPublicKey: nextPublic,
        updatedAt: now,
      }
    );
  } else {
    await appSettingModel.create({
      key: PAYSTACK_SETTING_KEY,
      paystackSecretKey: nextSecret,
      paystackPublicKey: nextPublic,
      updatedAt: now,
    });
  }

  cachedPaystack = {
    secretKey: nextSecret,
    publicKey: nextPublic,
    updatedAt: now,
  };
  process.env.PAYSTACK_SECRET_KEY = nextSecret;
  process.env.PAYSTACK_PUBLIC_KEY = nextPublic;

  return getEffectivePaystackKeys();
}

module.exports = {
  loadSettingsFromDb,
  getEffectivePaystackKeys,
  savePaystackKeys,
};
