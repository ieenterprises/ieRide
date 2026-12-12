import { useEffect, useState } from "react";
import axios from "axios";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CreditCard,
  Landmark,
  Plus,
  Wallet,
  X,
} from "lucide-react";

const TX_STATUS_STYLES = {
  pending: "bg-amber-100 text-amber-800",
  processing: "bg-blue-100 text-blue-800",
  completed: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-700",
  failed: "bg-red-100 text-red-700",
};

function DriverWalletModal({
  open,
  onClose,
  wallet,
  currencySymbol = "₦",
  onTopUp,
  loading = false,
  token,
  onWalletUpdated,
}) {
  const [customAmount, setCustomAmount] = useState("");
  const [tab, setTab] = useState("topup");
  const [banks, setBanks] = useState([]);
  const [bankForm, setBankForm] = useState({
    bankName: "",
    bankCode: "",
    accountNumber: "",
    accountName: "",
    swiftCode: "",
  });
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [payoutMsg, setPayoutMsg] = useState({ type: "", text: "" });

  const walletCurrency = wallet?.walletCurrency || "NGN";
  const isNigeria = walletCurrency === "NGN";

  useEffect(() => {
    if (!open) return;
    const saved = wallet?.bankDetails;
    if (saved) {
      setBankForm({
        bankName: saved.bankName || "",
        bankCode: saved.bankCode || "",
        accountNumber: saved.accountNumber || "",
        accountName: saved.accountName || "",
        swiftCode: saved.swiftCode || "",
      });
    }
  }, [open, wallet?.bankDetails]);

  useEffect(() => {
    if (!open || tab !== "payout" || !isNigeria || banks.length > 0 || !token) return;
    axios
      .get(`${import.meta.env.VITE_SERVER_URL}/payment/banks`, { headers: { token } })
      .then((res) => setBanks(Array.isArray(res.data?.banks) ? res.data.banks : []))
      .catch(() => {});
  }, [open, tab, isNigeria, banks.length, token]);

  // Auto-resolve Nigerian account holder name via Paystack once 10 digits + bank are entered
  useEffect(() => {
    if (!isNigeria || !token || !bankForm.bankCode || bankForm.accountNumber.length !== 10) return;
    let cancelled = false;
    setResolving(true);
    axios
      .get(
        `${import.meta.env.VITE_SERVER_URL}/payment/resolve-account?accountNumber=${bankForm.accountNumber}&bankCode=${bankForm.bankCode}`,
        { headers: { token } }
      )
      .then((res) => {
        if (!cancelled && res.data?.accountName) {
          setBankForm((prev) => ({ ...prev, accountName: res.data.accountName }));
        }
      })
      .catch(() => {})
      .finally(() => !cancelled && setResolving(false));
    return () => {
      cancelled = true;
    };
  }, [isNigeria, token, bankForm.bankCode, bankForm.accountNumber]);

  if (!open) return null;

  const balance = Number(wallet?.walletBalance ?? 0);
  const debtLimit = Number(wallet?.debtLimit ?? -5000);
  const isBlocked = Boolean(wallet?.isBlocked);
  const presets = isNigeria ? [1000, 2500, 5000] : [10, 25, 50];
  const transactions = Array.isArray(wallet?.transactions) ? wallet.transactions : [];
  const payoutRequests = Array.isArray(wallet?.payoutRequests) ? wallet.payoutRequests : [];

  const handleCustomTopUp = (e) => {
    e.preventDefault();
    const num = Number(customAmount);
    if (!Number.isFinite(num) || num <= 0) return;
    onTopUp(num, () => setCustomAmount(""));
  };

  const submitPayout = async (e) => {
    e.preventDefault();
    setPayoutMsg({ type: "", text: "" });
    const amt = Number(payoutAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPayoutMsg({ type: "error", text: "Enter a valid withdrawal amount." });
      return;
    }
    if (amt > balance) {
      setPayoutMsg({ type: "error", text: "Amount is more than your available balance." });
      return;
    }
    try {
      setPayoutBusy(true);
      const res = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/payment/payout/request`,
        { amount: amt, bankDetails: { ...bankForm, country: wallet?.country || "" } },
        { headers: { token } }
      );
      setPayoutAmount("");
      setPayoutMsg({ type: "success", text: "Payout request submitted. Admin will process it shortly." });
      if (onWalletUpdated) onWalletUpdated(res.data);
    } catch (err) {
      setPayoutMsg({
        type: "error",
        text: err.response?.data?.message || "Could not submit payout request.",
      });
    } finally {
      setPayoutBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <div className="flex items-center gap-2">
            <Wallet size={20} className="text-zinc-900" />
            <h2 className="text-lg font-bold">Driver Wallet</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-zinc-100">
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div
            className={`rounded-xl p-4 border ${
              isBlocked
                ? "bg-red-50 border-red-200"
                : balance < 0
                ? "bg-amber-50 border-amber-200"
                : "bg-emerald-50 border-emerald-200"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-600">
                Current Balance ({walletCurrency})
              </span>
              <span className="text-xs font-semibold text-zinc-600">
                Commission: {Math.round(Number(wallet?.commissionRate ?? 0.2) * 100)}%
              </span>
            </div>
            <div className={`text-2xl font-bold mt-1 ${balance < 0 ? "text-red-700" : "text-emerald-800"}`}>
              {balance < 0 ? "-" : ""}
              {currencySymbol} {Math.abs(balance).toLocaleString()}
            </div>
            <div className="text-xs text-zinc-600 mt-1">
              Debt blocking limit: -{currencySymbol} {Math.abs(debtLimit).toLocaleString()}
            </div>
            {!isNigeria && wallet?.liveUnitsPerUsd ? (
              <div className="text-[11px] text-zinc-500 mt-1">
                Live rate: 1 USD = {Number(wallet.liveUnitsPerUsd).toLocaleString()} {walletCurrency}
              </div>
            ) : null}
            {isBlocked && (
              <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-red-700">
                <AlertTriangle size={14} />
                Debt limit reached. Top up your wallet to receive new ride requests.
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTab("topup")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold ${
                tab === "topup" ? "bg-black text-white" : "bg-zinc-100 text-zinc-700"
              }`}
            >
              <CreditCard size={14} /> Top Up
            </button>
            <button
              type="button"
              onClick={() => setTab("payout")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold ${
                tab === "payout" ? "bg-black text-white" : "bg-zinc-100 text-zinc-700"
              }`}
            >
              <Landmark size={14} /> Withdraw
            </button>
          </div>

          {tab === "topup" ? (
            <div>
              <p className="text-xs font-semibold text-zinc-600 uppercase tracking-wide mb-1">
                Top Up via Paystack
              </p>
              <p className="text-[11px] text-zinc-500 mb-2">
                Pay securely with card, bank transfer, USSD or Apple Pay. International cards are supported.
              </p>
              <div className="grid grid-cols-3 gap-2 mb-2">
                {presets.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={loading}
                    onClick={() => onTopUp(amt)}
                    className="flex items-center justify-center gap-1 py-2 rounded-lg border border-zinc-300 hover:bg-zinc-100 text-xs font-semibold disabled:opacity-50"
                  >
                    <Plus size={13} />
                    {currencySymbol} {amt.toLocaleString()}
                  </button>
                ))}
              </div>
              <form onSubmit={handleCustomTopUp} className="flex gap-2">
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  placeholder={`Custom amount (${walletCurrency})`}
                  className="flex-1 bg-zinc-100 px-3 py-2 rounded-lg text-sm outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || !customAmount}
                  className="bg-black text-white px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50"
                >
                  {loading ? "..." : "Pay"}
                </button>
              </form>
            </div>
          ) : (
            <form onSubmit={submitPayout} className="space-y-2">
              <p className="text-xs font-semibold text-zinc-600 uppercase tracking-wide">
                Withdraw to Bank Account
              </p>
              {isNigeria && banks.length > 0 ? (
                <select
                  value={bankForm.bankCode}
                  onChange={(e) => {
                    const b = banks.find((x) => x.code === e.target.value);
                    setBankForm((prev) => ({
                      ...prev,
                      bankCode: e.target.value,
                      bankName: b?.name || "",
                      accountName: "",
                    }));
                  }}
                  className="w-full bg-zinc-100 px-3 py-2 rounded-lg text-sm outline-none"
                >
                  <option value="">Select your bank</option>
                  {banks.map((b) => (
                    <option key={`${b.code}-${b.name}`} value={b.code}>
                      {b.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={bankForm.bankName}
                  onChange={(e) => setBankForm((prev) => ({ ...prev, bankName: e.target.value }))}
                  placeholder="Bank name"
                  className="w-full bg-zinc-100 px-3 py-2 rounded-lg text-sm outline-none"
                />
              )}
              <input
                value={bankForm.accountNumber}
                onChange={(e) =>
                  setBankForm((prev) => ({
                    ...prev,
                    accountNumber: e.target.value.replace(/\s/g, ""),
                    ...(isNigeria ? { accountName: "" } : {}),
                  }))
                }
                placeholder={isNigeria ? "10-digit account number" : "Account number / IBAN"}
                className="w-full bg-zinc-100 px-3 py-2 rounded-lg text-sm outline-none"
              />
              <input
                value={bankForm.accountName}
                onChange={(e) => setBankForm((prev) => ({ ...prev, accountName: e.target.value }))}
                placeholder={resolving ? "Verifying account name..." : "Account holder name"}
                readOnly={isNigeria && resolving}
                className="w-full bg-zinc-100 px-3 py-2 rounded-lg text-sm outline-none"
              />
              {!isNigeria && (
                <input
                  value={bankForm.swiftCode}
                  onChange={(e) => setBankForm((prev) => ({ ...prev, swiftCode: e.target.value }))}
                  placeholder="SWIFT / BIC / Sort code (optional)"
                  className="w-full bg-zinc-100 px-3 py-2 rounded-lg text-sm outline-none"
                />
              )}
              <div className="flex gap-2">
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder={`Amount (max ${currencySymbol} ${Math.max(0, balance).toLocaleString()})`}
                  className="flex-1 bg-zinc-100 px-3 py-2 rounded-lg text-sm outline-none"
                />
                <button
                  type="submit"
                  disabled={payoutBusy || balance <= 0}
                  className="bg-black text-white px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50"
                >
                  {payoutBusy ? "..." : "Request"}
                </button>
              </div>
              {payoutMsg.text && (
                <p
                  className={`text-xs font-medium ${
                    payoutMsg.type === "success" ? "text-emerald-700" : "text-red-600"
                  }`}
                >
                  {payoutMsg.text}
                </p>
              )}
              {payoutRequests.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] font-semibold text-zinc-500 uppercase">Payout Requests</p>
                  {payoutRequests.map((p) => (
                    <div
                      key={p._id}
                      className="flex items-center justify-between text-xs bg-zinc-50 border rounded-lg px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Banknote size={14} className="text-zinc-600 shrink-0" />
                        <span className="truncate">
                          {p.bankDetails?.bankName} · {p.bankDetails?.accountNumber}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        <span className="font-bold">
                          {currencySymbol} {Number(p.amount || 0).toLocaleString()}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                            TX_STATUS_STYLES[p.status] || "bg-zinc-100 text-zinc-700"
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </form>
          )}

          <div>
            <p className="text-xs font-semibold text-zinc-600 uppercase tracking-wide mb-2">
              Recent Ledger Transactions
            </p>
            {transactions.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-4 bg-zinc-50 rounded-lg">
                No wallet transactions yet. Completed rides and top-ups appear here.
              </p>
            ) : (
              <div className="space-y-2">
                {transactions.map((tx) => {
                  const amt = Number(tx.amount || 0);
                  const isCredit = amt >= 0;
                  return (
                    <div
                      key={tx._id}
                      className="flex items-center justify-between bg-zinc-50 border rounded-lg px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`p-1.5 rounded-full ${
                            isCredit ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                          }`}
                        >
                          {isCredit ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-800 truncate">
                            {tx.description || tx.type}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            Bal: {Number(tx.balanceAfter) < 0 ? "-" : ""}
                            {currencySymbol} {Math.abs(Number(tx.balanceAfter || 0)).toLocaleString()}
                            {tx.status && tx.status !== "completed" ? ` · ${tx.status}` : ""}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-bold whitespace-nowrap ml-2 ${
                          isCredit ? "text-emerald-700" : "text-red-700"
                        }`}
                      >
                        {isCredit ? "+" : "-"}
                        {currencySymbol} {Math.abs(amt).toLocaleString()}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default DriverWalletModal;
