import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Landmark,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Users,
  Car,
  X,
  XCircle,
} from "lucide-react";
import { resolveAssetUrl } from "../utils/fileUpload";
import { COUNTRIES, getCountryByCode, getCurrencySymbol } from "../utils/countries";

function AdminDashboard() {
  const navigate = useNavigate();
  const token = localStorage.getItem("token") || localStorage.getItem("captain_token");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("overview");
  const [search, setSearch] = useState("");
  const [countryFilter, setCountryFilter] = useState("ALL");
  const [expandedId, setExpandedId] = useState(null);
  const [suspendTarget, setSuspendTarget] = useState(null);
  const [suspendMessage, setSuspendMessage] = useState("");
  const [suspendEmail, setSuspendEmail] = useState("");
  const [suspendPhone, setSuspendPhone] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [payouts, setPayouts] = useState([]);
  const [payoutBusyId, setPayoutBusyId] = useState(null);
  const [paymentSettings, setPaymentSettings] = useState(null);
  const [secretKeyInput, setSecretKeyInput] = useState("");
  const [publicKeyInput, setPublicKeyInput] = useState("");
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [savingKeys, setSavingKeys] = useState(false);
  const [keysFeedback, setKeysFeedback] = useState({ type: "", text: "" });
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const fetchPaymentSettings = async () => {
    try {
      const res = await axios.get(`${import.meta.env.VITE_SERVER_URL}/admin/payment-settings`, {
        headers: { token },
      });
      setPaymentSettings(res.data);
      if (res.data?.publicKey) {
        setPublicKeyInput(res.data.publicKey);
      }
    } catch {
      // Non-fatal
    }
  };

  const handleSavePaymentSettings = async (e) => {
    e.preventDefault();
    setKeysFeedback({ type: "", text: "" });
    try {
      setSavingKeys(true);
      const res = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/admin/payment-settings`,
        {
          secretKey: secretKeyInput.trim() || undefined,
          publicKey: publicKeyInput.trim() || undefined,
        },
        { headers: { token } }
      );
      setPaymentSettings(res.data);
      setSecretKeyInput("");
      setKeysFeedback({
        type: "success",
        text: res.data?.message || "Paystack API keys saved successfully.",
      });
    } catch (err) {
      setKeysFeedback({
        type: "error",
        text: err.response?.data?.message || "Could not save Paystack keys.",
      });
    } finally {
      setSavingKeys(false);
    }
  };

  const fetchPayouts = async () => {
    try {
      const res = await axios.get(`${import.meta.env.VITE_SERVER_URL}/admin/payouts`, {
        headers: { token },
      });
      setPayouts(Array.isArray(res.data?.payouts) ? res.data.payouts : []);
    } catch {
      // Non-fatal
    }
  };

  const handlePayoutAction = async (payoutId, action) => {
    let note = "";
    if (action === "reject") {
      note = window.prompt("Reason for rejecting this payout (amount will be refunded to the driver's wallet):", "") || "";
    }
    if (action === "complete" && !window.confirm("Confirm you have already sent this money to the driver's bank account?")) {
      return;
    }
    if (action === "transfer" && !window.confirm("Send this payout now from your Paystack balance?")) {
      return;
    }
    try {
      setPayoutBusyId(payoutId);
      await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/admin/payouts/resolve`,
        { payoutId, action, note },
        { headers: { token } }
      );
      fetchPayouts();
      fetchOverview();
    } catch (err) {
      alert(err.response?.data?.message || "Could not update payout");
    } finally {
      setPayoutBusyId(null);
    }
  };

  const fetchOverview = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await axios.get(`${import.meta.env.VITE_SERVER_URL}/admin/overview`, {
        headers: { token },
      });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load Admin Dashboard");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
    fetchPayouts();
    fetchPaymentSettings();
  }, []);

  const handleKycDecision = async (accountType, accountId, status) => {
    try {
      await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/admin/verify-kyc`,
        { accountType, accountId, status },
        { headers: { token } }
      );
      fetchOverview();
    } catch (err) {
      alert(err.response?.data?.message || "Could not update KYC status");
    }
  };

  const openSuspendModal = (accountType, id, name) => {
    setSuspendTarget({ accountType, id, name });
    setSuspendMessage("");
    setSuspendEmail("");
    setSuspendPhone("");
  };

  const handleSuspendSubmit = async (e) => {
    e.preventDefault();
    if (!suspendTarget) return;
    if (!suspendMessage.trim() || !suspendEmail.trim() || !suspendPhone.trim()) {
      alert("Please provide a suspension message, contact email, and contact phone number.");
      return;
    }
    try {
      setActionLoading(true);
      await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/admin/suspend-account`,
        {
          accountType: suspendTarget.accountType,
          accountId: suspendTarget.id,
          suspended: true,
          message: suspendMessage.trim(),
          contactEmail: suspendEmail.trim(),
          contactPhone: suspendPhone.trim(),
        },
        { headers: { token } }
      );
      setSuspendTarget(null);
      fetchOverview();
    } catch (err) {
      alert(err.response?.data?.message || "Could not suspend account");
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnsuspend = async (accountType, accountId) => {
    try {
      setActionLoading(true);
      await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/admin/suspend-account`,
        { accountType, accountId, suspended: false },
        { headers: { token } }
      );
      fetchOverview();
    } catch (err) {
      alert(err.response?.data?.message || "Could not unsuspend account");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      setActionLoading(true);
      await axios.delete(`${import.meta.env.VITE_SERVER_URL}/admin/delete-account`, {
        data: { accountType: deleteTarget.accountType, accountId: deleteTarget.id },
        headers: { token },
      });
      setDeleteTarget(null);
      fetchOverview();
    } catch (err) {
      alert(err.response?.data?.message || "Could not delete account");
    } finally {
      setActionLoading(false);
    }
  };

  const q = search.trim().toLowerCase();
  const matchesCountry = (itemCountry) =>
    countryFilter === "ALL" ||
    String(itemCountry || "").trim().toUpperCase() === countryFilter;

  const filteredUsers = (data?.users || []).filter((u) => {
    if (!matchesCountry(u.country)) return false;
    if (!q) return true;
    return (
      `${u.fullname?.firstname || ""} ${u.fullname?.lastname || ""}`.toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      (u.phone || "").toLowerCase().includes(q) ||
      (u.idNumber || "").toLowerCase().includes(q)
    );
  });
  const filteredDrivers = (data?.drivers || []).filter((d) => {
    if (!matchesCountry(d.country)) return false;
    if (!q) return true;
    return (
      `${d.fullname?.firstname || ""} ${d.fullname?.lastname || ""}`.toLowerCase().includes(q) ||
      (d.email || "").toLowerCase().includes(q) ||
      (d.phone || "").toLowerCase().includes(q) ||
      (d.vehicle?.number || "").toLowerCase().includes(q) ||
      (d.idNumber || "").toLowerCase().includes(q)
    );
  });
  const filteredCountryRevenue = (data?.revenueByCountry || []).filter((r) =>
    countryFilter === "ALL" ? true : r.countryCode === countryFilter
  );

  return (
    <div className="w-full h-dvh flex flex-col bg-zinc-50 overflow-hidden">
      <div className="bg-white border-b px-4 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="p-1.5 rounded-full hover:bg-zinc-100"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-base font-bold text-zinc-900">ieRide Admin Dashboard</h1>
            <p className="text-[11px] text-zinc-500">
              Revenue flow, KYC documents & trip records
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            fetchOverview();
            fetchPayouts();
            fetchPaymentSettings();
          }}
          className="p-2 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800"
          title="Refresh"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {/* Tabs */}
      <div className="bg-white border-b px-4 py-2 flex gap-2 shrink-0">
        {[
          { id: "overview", label: "Revenue", icon: TrendingUp },
          { id: "users", label: `Users (${data?.users?.length || 0})`, icon: Users },
          { id: "drivers", label: `Drivers (${data?.drivers?.length || 0})`, icon: Car },
          {
            id: "payouts",
            label: `Payouts (${payouts.filter((p) => p.status === "pending" || p.status === "processing").length})`,
            icon: Landmark,
          },
          { id: "settings", label: "Keys", icon: KeyRound },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                active ? "bg-black text-white" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              <Icon size={14} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Country Filter & Search */}
      {tab !== "settings" && (
        <div className="px-4 pt-3 flex flex-wrap gap-2 shrink-0">
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="bg-white border border-zinc-200 px-3 py-2 rounded-lg text-xs font-medium outline-none focus:border-black"
          >
            <option value="ALL">All Countries (Global)</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.currencyCode})
              </option>
            ))}
          </select>
          {tab !== "overview" && tab !== "payouts" && (
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${tab} by name, email, phone, or ID...`}
              className="flex-1 min-w-[180px] bg-white border border-zinc-200 px-3 py-2 rounded-lg text-xs outline-none focus:border-black"
            />
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading && !data ? (
          <p className="text-center text-sm text-zinc-500 py-10">Loading dashboard...</p>
        ) : error ? (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-sm flex items-center gap-2">
            <ShieldAlert size={18} />
            <span>{error}</span>
          </div>
        ) : tab === "overview" ? (
          <>
            <div className="bg-zinc-900 text-white p-4 rounded-xl space-y-2">
              <p className="text-[11px] uppercase tracking-wide text-zinc-400 font-semibold">
                Overall Global Revenue (All Countries Combined · USD Equivalent)
              </p>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <p className="text-[10px] text-zinc-400">Gross Volume</p>
                  <p className="text-base font-bold">
                    $ {Number(data.revenue.totalGrossUsd || 0).toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-emerald-300">Platform Fee</p>
                  <p className="text-base font-bold text-emerald-400">
                    $ {Number(data.revenue.totalPlatformUsd || 0).toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-400">Driver Net</p>
                  <p className="text-base font-bold">
                    $ {Number(data.revenue.totalDriverNetUsd || 0).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            {data.liveRates?.featuredRates && (
              <div className="bg-white p-4 rounded-xl border border-zinc-200 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-500">
                    Live Exchange Rates (1 USD)
                  </h3>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      data.liveRates.isLive ? "bg-emerald-100 text-emerald-800" : "bg-zinc-100 text-zinc-600"
                    }`}
                  >
                    {data.liveRates.isLive ? "● Live" : "Offline fallback"}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-xs">
                  {Object.entries(data.liveRates.featuredRates)
                    .filter(([code]) => code !== "USD")
                    .map(([code, rate]) => (
                      <div key={code} className="bg-zinc-50 border border-zinc-200 rounded-lg p-2 text-center">
                        <p className="text-[10px] text-zinc-500 font-semibold">{code}</p>
                        <p className="font-bold text-zinc-900">{Number(rate).toLocaleString()}</p>
                      </div>
                    ))}
                </div>
                <p className="text-[10px] text-zinc-400">
                  Source: {data.liveRates.source} · Updated{" "}
                  {data.liveRates.updatedAt ? new Date(data.liveRates.updatedAt).toLocaleString() : "—"} · auto-refreshes every 15 min
                </p>
              </div>
            )}

            {filteredCountryRevenue.length > 0 && (
              <div className="bg-white p-4 rounded-xl border border-zinc-200 space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-500">
                  Revenue by Country
                </h3>
                <div className="space-y-2">
                  {filteredCountryRevenue.map((cr) => (
                    <div
                      key={cr.countryCode}
                      className="p-3 rounded-lg bg-zinc-50 border border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-zinc-900">
                          {cr.countryName} ({cr.countryCode}) · {cr.currencyCode}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {cr.completedRides} completed trip(s)
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-zinc-900">
                          Gross: {cr.currencySymbol} {Number(cr.grossRevenue || 0).toLocaleString()}
                        </p>
                        <p className="text-[11px] text-emerald-700 font-semibold">
                          Platform: {cr.currencySymbol} {Number(cr.platformRevenue || 0).toLocaleString()} ($ {Number(cr.platformRevenueUsd || 0).toFixed(2)})
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white p-3.5 rounded-xl border border-zinc-200">
                <p className="text-[11px] text-zinc-500 font-medium">Gross Ride Volume</p>
                <p className="text-lg font-bold text-zinc-900 mt-0.5">
                  ₦ {Number(data.revenue.totalGrossRevenue || 0).toLocaleString()}
                </p>
              </div>
              <div className="bg-emerald-50 p-3.5 rounded-xl border border-emerald-200">
                <p className="text-[11px] text-emerald-700 font-medium">
                  Platform Revenue ({Math.round((data.revenue.commissionRate || 0.2) * 100)}%+Fee)
                </p>
                <p className="text-lg font-bold text-emerald-800 mt-0.5">
                  ₦ {Number(data.revenue.totalPlatformRevenue || 0).toLocaleString()}
                </p>
              </div>
              <div className="bg-white p-3.5 rounded-xl border border-zinc-200">
                <p className="text-[11px] text-zinc-500 font-medium">Driver Net Earnings</p>
                <p className="text-lg font-bold text-zinc-900 mt-0.5">
                  ₦ {Number(data.revenue.totalDriverNet || 0).toLocaleString()}
                </p>
              </div>
              <div className="bg-white p-3.5 rounded-xl border border-zinc-200">
                <p className="text-[11px] text-zinc-500 font-medium">Driver Wallet Top-Ups</p>
                <p className="text-lg font-bold text-zinc-900 mt-0.5">
                  ₦ {Number(data.revenue.totalTopUps || 0).toLocaleString()}
                </p>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-zinc-200 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-500">
                Trip Breakdown ({data.rideCounts.total} total)
              </h3>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="bg-emerald-50 rounded-lg p-2">
                  <p className="text-sm font-bold text-emerald-700">{data.rideCounts.completed}</p>
                  <p className="text-[10px] text-emerald-800">Completed</p>
                </div>
                <div className="bg-blue-50 rounded-lg p-2">
                  <p className="text-sm font-bold text-blue-700">{data.rideCounts.ongoing}</p>
                  <p className="text-[10px] text-blue-800">Ongoing</p>
                </div>
                <div className="bg-amber-50 rounded-lg p-2">
                  <p className="text-sm font-bold text-amber-700">{data.rideCounts.pending}</p>
                  <p className="text-[10px] text-amber-800">Pending</p>
                </div>
                <div className="bg-red-50 rounded-lg p-2">
                  <p className="text-sm font-bold text-red-700">{data.rideCounts.cancelled}</p>
                  <p className="text-[10px] text-red-800">Cancelled</p>
                </div>
              </div>
            </div>
          </>
        ) : tab === "payouts" ? (
          payouts.length === 0 ? (
            <p className="text-center text-sm text-zinc-500 py-10">No driver payout requests yet.</p>
          ) : (
            payouts
              .filter((p) => matchesCountry(p.driverCountry))
              .map((p) => {
                const isOpen = p.status === "pending" || p.status === "processing";
                const sym = getCurrencySymbol ? getCurrencySymbol(p.currency) : "";
                return (
                  <div key={p._id} className="bg-white p-3.5 rounded-xl border border-zinc-200 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-zinc-900 truncate">{p.driverName}</p>
                        <p className="text-[11px] text-zinc-500 truncate">
                          {p.driverEmail} · {p.driverPhone || "No phone"}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-base font-bold text-zinc-900">
                          {sym || p.currency} {Number(p.amount || 0).toLocaleString()}
                        </p>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            p.status === "completed"
                              ? "bg-emerald-100 text-emerald-800"
                              : p.status === "rejected"
                              ? "bg-red-100 text-red-700"
                              : p.status === "processing"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                    </div>
                    <div className="text-xs bg-zinc-50 p-2 rounded-lg grid grid-cols-2 gap-1">
                      <div><span className="text-zinc-500">Bank:</span> <strong>{p.bankDetails?.bankName}</strong></div>
                      <div><span className="text-zinc-500">Account:</span> <strong>{p.bankDetails?.accountNumber}</strong></div>
                      <div className="col-span-2"><span className="text-zinc-500">Name:</span> <strong>{p.bankDetails?.accountName}</strong></div>
                      {p.bankDetails?.swiftCode && (
                        <div className="col-span-2"><span className="text-zinc-500">SWIFT/BIC:</span> <strong>{p.bankDetails.swiftCode}</strong></div>
                      )}
                      <div className="col-span-2 text-[11px] text-zinc-500">
                        Requested {p.createdAt ? new Date(p.createdAt).toLocaleString() : ""}
                        {p.gatewayRef ? ` · Ref: ${p.gatewayRef}` : ""}
                        {p.note ? ` · ${p.note}` : ""}
                      </div>
                    </div>
                    {isOpen && (
                      <div className="flex flex-wrap gap-2">
                        {p.currency === "NGN" && p.bankDetails?.bankCode && p.status === "pending" && (
                          <button
                            type="button"
                            disabled={payoutBusyId === p._id}
                            onClick={() => handlePayoutAction(p._id, "transfer")}
                            className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-semibold disabled:opacity-60"
                          >
                            Pay via Paystack
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={payoutBusyId === p._id}
                          onClick={() => handlePayoutAction(p._id, "complete")}
                          className="px-3 py-1.5 rounded-lg bg-black hover:bg-zinc-800 text-white text-xs font-semibold disabled:opacity-60"
                        >
                          Mark Paid
                        </button>
                        <button
                          type="button"
                          disabled={payoutBusyId === p._id}
                          onClick={() => handlePayoutAction(p._id, "reject")}
                          className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold disabled:opacity-60"
                        >
                          Reject & Refund
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
          )
        ) : tab === "settings" ? (
          <div className="bg-white p-4 rounded-xl border border-zinc-200 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-zinc-900">Paystack API Keys</h2>
                <p className="text-[11px] text-zinc-500">
                  Manage your Paystack Secret Key & Public Key directly from the Admin Dashboard.
                </p>
              </div>
              <span
                className={`text-[10px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                  paymentSettings?.mode === "live"
                    ? "bg-emerald-100 text-emerald-800"
                    : paymentSettings?.mode === "test"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-zinc-100 text-zinc-600"
                }`}
              >
                {paymentSettings?.mode === "live"
                  ? "Live Mode"
                  : paymentSettings?.mode === "test"
                  ? "Test Mode"
                  : "Not Configured"}
              </span>
            </div>

            {paymentSettings?.maskedSecretKey && (
              <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-3 text-xs space-y-1">
                <p className="text-zinc-500">
                  Current Secret Key:{" "}
                  <strong className="font-mono text-zinc-900">{paymentSettings.maskedSecretKey}</strong>
                </p>
                {paymentSettings.updatedAt && (
                  <p className="text-[10px] text-zinc-400">
                    Last saved: {new Date(paymentSettings.updatedAt).toLocaleString()}
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleSavePaymentSettings} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Paystack Secret Key
                </label>
                <div className="relative">
                  <input
                    type={showSecretKey ? "text" : "password"}
                    value={secretKeyInput}
                    onChange={(e) => setSecretKeyInput(e.target.value)}
                    placeholder={
                      paymentSettings?.maskedSecretKey
                        ? "Enter new sk_live_... or sk_test_... to replace"
                        : "sk_live_... or sk_test_..."
                    }
                    className="w-full bg-zinc-100 px-3 py-2.5 pr-10 rounded-lg text-xs font-mono outline-none focus:ring-2 focus:ring-black"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecretKey((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-900"
                    aria-label={showSecretKey ? "Hide secret key" : "Show secret key"}
                  >
                    {showSecretKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Paystack Public Key
                </label>
                <input
                  type="text"
                  value={publicKeyInput}
                  onChange={(e) => setPublicKeyInput(e.target.value)}
                  placeholder="pk_live_... or pk_test_..."
                  className="w-full bg-zinc-100 px-3 py-2.5 rounded-lg text-xs font-mono outline-none focus:ring-2 focus:ring-black"
                />
              </div>

              {keysFeedback.text && (
                <p
                  className={`text-xs font-semibold ${
                    keysFeedback.type === "success" ? "text-emerald-700" : "text-red-600"
                  }`}
                >
                  {keysFeedback.text}
                </p>
              )}

              <button
                type="submit"
                disabled={savingKeys}
                className="w-full py-2.5 rounded-lg bg-black hover:bg-zinc-800 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {savingKeys ? "Saving Keys..." : "Save Paystack Keys"}
              </button>
            </form>

            <div className="pt-2 border-t space-y-1.5">
              <p className="text-xs font-semibold text-zinc-700">Paystack Webhook URL</p>
              <div className="flex items-center gap-2 bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2">
                <code className="text-[11px] text-zinc-800 truncate flex-1">
                  {`${import.meta.env.VITE_SERVER_URL}/payment/webhook`}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `${import.meta.env.VITE_SERVER_URL}/payment/webhook`
                    );
                    setCopiedWebhook(true);
                    setTimeout(() => setCopiedWebhook(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-700 hover:text-black shrink-0"
                >
                  <Copy size={13} />
                  {copiedWebhook ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="text-[10px] text-zinc-400">
                Paste your deployed server&apos;s webhook URL into Paystack Dashboard → Settings → API Keys &amp; Webhooks.
              </p>
            </div>
          </div>
        ) : tab === "users" ? (
          filteredUsers.map((u) => (
            <div key={u._id} className="bg-white p-3.5 rounded-xl border border-zinc-200 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-blue-500 text-white flex items-center justify-center overflow-hidden shrink-0 font-bold text-sm">
                    {u.profileImage ? (
                      <img src={resolveAssetUrl(u.profileImage)} alt="" className="w-full h-full object-cover" />
                    ) : (
                      `${u.fullname?.firstname?.[0] || ""}${u.fullname?.lastname?.[0] || ""}`
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-900 truncate">
                      {u.fullname?.firstname} {u.fullname?.lastname}
                    </p>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {u.email} · {u.phone || "No phone"} · {getCountryByCode(u.country)?.name || u.country || "No country"} ({u.currency || "USD"})
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {u.suspended && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      suspended
                    </span>
                  )}
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      u.kycStatus === "verified"
                        ? "bg-emerald-100 text-emerald-800"
                        : u.kycStatus === "pending"
                        ? "bg-amber-100 text-amber-800"
                        : u.kycStatus === "rejected"
                        ? "bg-red-100 text-red-700"
                        : "bg-zinc-100 text-zinc-600"
                    }`}
                  >
                    {u.kycStatus}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-zinc-50 p-2 rounded-lg">
                <div>
                  <span className="text-zinc-500">Trips:</span>{" "}
                  <strong>{u.completedTrips}/{u.tripsCount}</strong>
                </div>
                <div>
                  <span className="text-zinc-500">Total Spent:</span>{" "}
                  <strong>₦ {Number(u.totalSpent || 0).toLocaleString()}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-zinc-500">ID:</span>{" "}
                  <strong>{u.idType || "N/A"}</strong> — {u.idNumber || "Not provided"}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {u.idDocument?.url ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewDoc({
                        url: resolveAssetUrl(u.idDocument.url),
                        name: u.idDocument.name || "ID Document",
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs text-blue-600 underline cursor-pointer"
                  >
                    <FileText size={13} />
                    {u.idDocument.name || "Preview ID Document"}
                    <ExternalLink size={11} />
                  </button>
                ) : (
                  <span className="text-[11px] text-zinc-400">No ID document uploaded</span>
                )}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleKycDecision("user", u._id, "verified")}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                  >
                    <CheckCircle2 size={12} /> Verify
                  </button>
                  <button
                    type="button"
                    onClick={() => handleKycDecision("user", u._id, "rejected")}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-600 text-white text-[11px] font-semibold"
                  >
                    <XCircle size={12} /> Reject
                  </button>
                  {u.suspended ? (
                    <button
                      type="button"
                      onClick={() => handleUnsuspend("user", u._id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-600 text-white text-[11px] font-semibold"
                    >
                      <ShieldCheck size={12} /> Unsuspend
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        openSuspendModal(
                          "user",
                          u._id,
                          `${u.fullname?.firstname || ""} ${u.fullname?.lastname || ""}`.trim() || u.email
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-600 text-white text-[11px] font-semibold"
                    >
                      <Ban size={12} /> Suspend
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({
                        accountType: "user",
                        id: u._id,
                        name: `${u.fullname?.firstname || ""} ${u.fullname?.lastname || ""}`.trim() || u.email,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-zinc-900 text-white text-[11px] font-semibold"
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </div>

              {u.recentTrips?.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setExpandedId(expandedId === u._id ? null : u._id)}
                    className="text-[11px] font-semibold text-zinc-700 underline"
                  >
                    {expandedId === u._id ? "Hide Trips" : `View Recent Trips (${u.recentTrips.length})`}
                  </button>
                  {expandedId === u._id && (
                    <div className="mt-2 space-y-1.5">
                      {u.recentTrips.map((r) => (
                        <div key={r._id} className="text-[11px] bg-zinc-50 border rounded p-2">
                          <div className="flex justify-between font-semibold">
                            <span>{r.status.toUpperCase()} · {r.paymentMethod || "Cash"}</span>
                            <span>₦ {Number(r.fare || 0).toLocaleString()}</span>
                          </div>
                          <p className="text-zinc-600 truncate">From: {r.pickup}</p>
                          <p className="text-zinc-600 truncate">To: {r.destination}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        ) : (
          filteredDrivers.map((d) => (
            <div key={d._id} className="bg-white p-3.5 rounded-xl border border-zinc-200 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-blue-500 text-white flex items-center justify-center overflow-hidden shrink-0 font-bold text-sm">
                    {d.profileImage ? (
                      <img src={resolveAssetUrl(d.profileImage)} alt="" className="w-full h-full object-cover" />
                    ) : (
                      `${d.fullname?.firstname?.[0] || ""}${d.fullname?.lastname?.[0] || ""}`
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-900 truncate">
                      {d.fullname?.firstname} {d.fullname?.lastname} · ★ {d.ratingAvg.toFixed(1)}
                    </p>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {d.email} · {d.phone || "No phone"} · {getCountryByCode(d.country)?.name || d.country || "No country"} ({d.currency || "USD"}) · {d.vehicle?.color} {d.vehicle?.type} ({d.vehicle?.number})
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {d.suspended && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      suspended
                    </span>
                  )}
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      d.kycStatus === "verified"
                        ? "bg-emerald-100 text-emerald-800"
                        : d.kycStatus === "pending"
                        ? "bg-amber-100 text-amber-800"
                        : d.kycStatus === "rejected"
                        ? "bg-red-100 text-red-700"
                        : "bg-zinc-100 text-zinc-600"
                    }`}
                  >
                    {d.kycStatus}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-zinc-50 p-2 rounded-lg">
                <div>
                  <span className="text-zinc-500">Trips:</span>{" "}
                  <strong>{d.completedTrips}/{d.tripsCount}</strong>
                </div>
                <div>
                  <span className="text-zinc-500">Wallet:</span>{" "}
                  <strong className={d.walletBalance < 0 ? "text-red-700" : "text-emerald-700"}>
                    ₦ {Number(d.walletBalance || 0).toLocaleString()}
                  </strong>
                </div>
                <div>
                  <span className="text-zinc-500">Earned:</span>{" "}
                  <strong>₦ {Number(d.totalEarned || 0).toLocaleString()}</strong>
                </div>
                <div>
                  <span className="text-zinc-500">Platform Fee:</span>{" "}
                  <strong>₦ {Number(d.commissionPaid || 0).toLocaleString()}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-zinc-500">ID:</span>{" "}
                  <strong>{d.idType || "N/A"}</strong> — {d.idNumber || "Not provided"}
                </div>
              </div>

              <div className="space-y-1">
                {d.idDocument?.url ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewDoc({
                        url: resolveAssetUrl(d.idDocument.url),
                        name: d.idDocument.name || "Driver ID Document",
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs text-blue-600 underline cursor-pointer"
                  >
                    <FileText size={13} /> ID: {d.idDocument.name || "Preview ID"}
                    <ExternalLink size={11} />
                  </button>
                ) : (
                  <p className="text-[11px] text-zinc-400">No ID document uploaded</p>
                )}

                {d.vehicleDocuments?.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {d.vehicleDocuments.map((doc, idx) => (
                      <button
                        type="button"
                        key={idx}
                        onClick={() =>
                          setPreviewDoc({
                            url: resolveAssetUrl(doc.url),
                            name: doc.name || `Vehicle Doc ${idx + 1}`,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] bg-blue-50 text-blue-700 px-2 py-1 rounded border border-blue-200 underline cursor-pointer"
                      >
                        <FileText size={12} /> {doc.name || `Vehicle Doc ${idx + 1}`}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-400">No vehicle documents uploaded</p>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                {d.recentTrips?.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setExpandedId(expandedId === d._id ? null : d._id)}
                    className="text-[11px] font-semibold text-zinc-700 underline"
                  >
                    {expandedId === d._id ? "Hide Trips" : `View Recent Trips (${d.recentTrips.length})`}
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleKycDecision("captain", d._id, "verified")}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                  >
                    <CheckCircle2 size={12} /> Verify
                  </button>
                  <button
                    type="button"
                    onClick={() => handleKycDecision("captain", d._id, "rejected")}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-600 text-white text-[11px] font-semibold"
                  >
                    <XCircle size={12} /> Reject
                  </button>
                  {d.suspended ? (
                    <button
                      type="button"
                      onClick={() => handleUnsuspend("captain", d._id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-600 text-white text-[11px] font-semibold"
                    >
                      <ShieldCheck size={12} /> Unsuspend
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        openSuspendModal(
                          "captain",
                          d._id,
                          `${d.fullname?.firstname || ""} ${d.fullname?.lastname || ""}`.trim() || d.email
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-600 text-white text-[11px] font-semibold"
                    >
                      <Ban size={12} /> Suspend
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({
                        accountType: "captain",
                        id: d._id,
                        name: `${d.fullname?.firstname || ""} ${d.fullname?.lastname || ""}`.trim() || d.email,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-zinc-900 text-white text-[11px] font-semibold"
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </div>

              {expandedId === d._id && d.recentTrips?.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {d.recentTrips.map((r) => (
                    <div key={r._id} className="text-[11px] bg-zinc-50 border rounded p-2">
                      <div className="flex justify-between font-semibold">
                        <span>{r.status.toUpperCase()} · {r.paymentMethod || "Cash"}</span>
                        <span>₦ {Number(r.fare || 0).toLocaleString()}</span>
                      </div>
                      <p className="text-zinc-600 truncate">From: {r.pickup}</p>
                      <p className="text-zinc-600 truncate">To: {r.destination}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {suspendTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-zinc-900">
                Suspend {suspendTarget.accountType === "captain" ? "Driver" : "User"} Account
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Account: <strong>{suspendTarget.name}</strong>
              </p>
            </div>
            <form onSubmit={handleSuspendSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Suspension Message
                </label>
                <textarea
                  rows={3}
                  required
                  value={suspendMessage}
                  onChange={(e) => setSuspendMessage(e.target.value)}
                  placeholder="Explain why this account is suspended and what they need to do..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Contact Email
                </label>
                <input
                  type="email"
                  required
                  value={suspendEmail}
                  onChange={(e) => setSuspendEmail(e.target.value)}
                  placeholder="e.g. support@ieride.com"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Contact Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={suspendPhone}
                  onChange={(e) => setSuspendPhone(e.target.value)}
                  placeholder="e.g. +234 800 000 0000"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 outline-none focus:border-zinc-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => setSuspendTarget(null)}
                  className="px-3 py-1.5 rounded-lg border text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-60"
                >
                  {actionLoading ? "Suspending..." : "Confirm Suspend"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-red-700">
                Permanently Delete {deleteTarget.accountType === "captain" ? "Driver" : "User"}?
              </h2>
              <p className="text-xs text-zinc-600 mt-1">
                This will completely erase <strong>{deleteTarget.name}</strong> and all their database records (rides and wallet transactions). They will need to sign up again.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setDeleteTarget(null)}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleDeleteConfirm}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {actionLoading ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-4 py-3 border-b flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-zinc-900 truncate">
                {previewDoc.name || "Document Preview"}
              </h3>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                >
                  Open <ExternalLink size={12} />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1 rounded-full hover:bg-zinc-100 text-zinc-700 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="p-4 bg-zinc-100 flex-1 overflow-auto flex items-center justify-center">
              {previewDoc.url?.toLowerCase().includes(".pdf") ||
              previewDoc.url?.startsWith("data:application/pdf") ||
              previewDoc.name?.toLowerCase().endsWith(".pdf") ? (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.name || "PDF Preview"}
                  className="w-full h-[70vh] rounded-lg border bg-white"
                />
              ) : (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.name || "Document Preview"}
                  className="max-w-full max-h-[70vh] rounded-lg object-contain bg-white shadow"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboard;
