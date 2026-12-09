import { useState } from "react";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Plus, Wallet, X } from "lucide-react";

function DriverWalletModal({
  open,
  onClose,
  wallet,
  currencySymbol = "₦",
  onTopUp,
  loading = false,
}) {
  const [customAmount, setCustomAmount] = useState("");
  if (!open) return null;

  const balance = Number(wallet?.walletBalance ?? 0);
  const debtLimit = Number(wallet?.debtLimit ?? -5000);
  const isBlocked = Boolean(wallet?.isBlocked);
  const walletCurrency = wallet?.walletCurrency || "NGN";
  const presets = walletCurrency === "NGN" ? [1000, 2500, 5000] : [10, 25, 50];
  const transactions = Array.isArray(wallet?.transactions) ? wallet.transactions : [];

  const handleCustomTopUp = (e) => {
    e.preventDefault();
    const num = Number(customAmount);
    if (!Number.isFinite(num) || num <= 0) return;
    onTopUp(num, () => setCustomAmount(""));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <div className="flex items-center gap-2">
            <Wallet size={20} className="text-zinc-900" />
            <h2 className="text-lg font-bold">Driver Wallet</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-zinc-100"
          >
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
            <div
              className={`text-2xl font-bold mt-1 ${
                balance < 0 ? "text-red-700" : "text-emerald-800"
              }`}
            >
              {balance < 0 ? "-" : ""}
              {currencySymbol} {Math.abs(balance).toLocaleString()}
            </div>
            <div className="text-xs text-zinc-600 mt-1">
              Debt blocking limit: -{currencySymbol} {Math.abs(debtLimit).toLocaleString()}
            </div>
            {isBlocked && (
              <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-red-700">
                <AlertTriangle size={14} />
                Debt limit reached. Top up your wallet to receive new ride requests.
              </div>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold text-zinc-600 uppercase tracking-wide mb-2">
              Top Up Wallet (Phase 1 Instant Credit)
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
                {loading ? "..." : "Top Up"}
              </button>
            </form>
          </div>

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
                            isCredit
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-red-100 text-red-700"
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
