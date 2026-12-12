import axios from "axios";

const PAYSTACK_INLINE_SRC = "https://js.paystack.co/v2/inline.js";
let scriptPromise = null;

function loadPaystackInline() {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (window.PaystackPop) return Promise.resolve(window.PaystackPop);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = PAYSTACK_INLINE_SRC;
      script.async = true;
      script.onload = () =>
        window.PaystackPop ? resolve(window.PaystackPop) : reject(new Error("Paystack failed to load"));
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error("Could not load Paystack checkout"));
      };
      document.body.appendChild(script);
    });
  }
  return scriptPromise;
}

/**
 * Builds a callback URL pointing back to the current page so redirect-based checkouts
 * (e.g. inside the Android/Desktop apps) return here and get verified automatically.
 */
export function buildPaystackCallbackUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("reference");
  url.searchParams.delete("trxref");
  return url.toString();
}

/**
 * Opens a Paystack checkout using an access code from the backend.
 * Resolves with { reference } on success, rejects with { cancelled: true } if closed.
 * Falls back to full-page redirect to authorizationUrl if the inline popup cannot load.
 */
export async function openPaystackCheckout({ accessCode, authorizationUrl, reference }) {
  try {
    const PaystackPop = await loadPaystackInline();
    return await new Promise((resolve, reject) => {
      const popup = new PaystackPop();
      popup.resumeTransaction(accessCode, {
        onSuccess: (tx) => resolve({ reference: tx?.reference || reference }),
        onCancel: () => reject({ cancelled: true }),
        onError: (err) => reject(new Error(err?.message || "Paystack checkout error")),
      });
    });
  } catch (err) {
    if (err?.cancelled) throw err;
    if (authorizationUrl) {
      window.location.href = authorizationUrl;
      return new Promise(() => {}); // Page navigates away
    }
    throw err;
  }
}

export async function verifyPaystackReference(reference) {
  const res = await axios.post(`${import.meta.env.VITE_SERVER_URL}/payment/verify`, { reference });
  return res.data;
}

/**
 * Reads a Paystack redirect reference (?reference= / ?trxref=) from the URL, removes it, and returns it.
 */
export function consumePaystackRedirectReference() {
  const url = new URL(window.location.href);
  const ref = url.searchParams.get("reference") || url.searchParams.get("trxref");
  if (!ref) return null;
  url.searchParams.delete("reference");
  url.searchParams.delete("trxref");
  window.history.replaceState({}, "", url.toString());
  return ref;
}
