import axios from "axios";
import { ShieldAlert, Mail, Phone, LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";

function SuspendedAccountScreen({ suspensionInfo, role = "user" }) {
  const navigate = useNavigate();
  const message =
    suspensionInfo?.message ||
    "Your account has been suspended by an administrator. Please contact support to resolve this issue.";
  const contactEmail = suspensionInfo?.contactEmail || "";
  const contactPhone = suspensionInfo?.contactPhone || "";

  const handleLogout = async () => {
    const token = localStorage.getItem("token");
    const endpoint = role === "captain" ? "/captain/logout" : "/user/logout";
    try {
      await axios.get(`${import.meta.env.VITE_SERVER_URL}${endpoint}`, {
        headers: token ? { token } : undefined,
      });
    } catch {
      // Proceed with local logout even if server call fails
    }
    localStorage.removeItem("token");
    localStorage.removeItem("userData");
    navigate(role === "captain" ? "/captain/login" : "/login");
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-white border border-red-200 rounded-2xl shadow-2xl p-6 text-center">
        <div className="w-14 h-14 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert size={28} />
        </div>

        <h1 className="text-xl font-bold text-zinc-900">Account Suspended</h1>
        <p className="text-xs text-zinc-500 mt-1">
          Your {role === "captain" ? "driver" : "user"} account is currently restricted.
        </p>

        <div className="mt-5 p-4 rounded-xl bg-red-50 border border-red-100 text-left">
          <p className="text-xs font-semibold uppercase tracking-wide text-red-700 mb-1">
            Message from Administrator
          </p>
          <p className="text-sm text-zinc-800 whitespace-pre-wrap leading-relaxed">
            {message}
          </p>
        </div>

        {(contactEmail || contactPhone) && (
          <div className="mt-4 p-4 rounded-xl bg-zinc-50 border border-zinc-200 text-left space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-600">
              Contact Admin / Support
            </p>
            {contactEmail && (
              <div className="flex items-center gap-2 text-sm text-zinc-800">
                <Mail size={15} className="text-zinc-500 shrink-0" />
                <a
                  href={`mailto:${contactEmail}`}
                  className="text-blue-600 hover:underline break-all"
                >
                  {contactEmail}
                </a>
              </div>
            )}
            {contactPhone && (
              <div className="flex items-center gap-2 text-sm text-zinc-800">
                <Phone size={15} className="text-zinc-500 shrink-0" />
                <a href={`tel:${contactPhone}`} className="text-blue-600 hover:underline">
                  {contactPhone}
                </a>
              </div>
            )}
          </div>
        )}

        <button
          onClick={handleLogout}
          className="mt-6 w-full py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut size={16} />
          Logout
        </button>
      </div>
    </div>
  );
}

export default SuspendedAccountScreen;
