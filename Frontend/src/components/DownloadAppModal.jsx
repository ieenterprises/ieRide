import { Download, Laptop, Monitor, Smartphone, X } from "lucide-react";

const DOWNLOAD_BASE =
  import.meta.env.VITE_RELEASES_DOWNLOAD_URL ||
  "https://github.com/ieenterprises/ieRide/releases/latest/download";

const DOWNLOAD_PLATFORMS = [
  {
    id: "windows",
    group: "Desktop",
    name: "Windows",
    subtitle: "Windows 10 / 11 Installer (.exe)",
    filename: "ieRide-Windows.exe",
    href: `${DOWNLOAD_BASE}/ieRide-Windows.exe`,
    icon: Monitor,
  },
  {
    id: "macos",
    group: "Desktop",
    name: "macOS",
    subtitle: "Apple Silicon & Intel (.dmg)",
    filename: "ieRide-macOS.dmg",
    href: `${DOWNLOAD_BASE}/ieRide-macOS.dmg`,
    icon: Laptop,
  },
  {
    id: "linux",
    group: "Desktop",
    name: "Linux",
    subtitle: "Portable AppImage (.AppImage)",
    filename: "ieRide-Linux.AppImage",
    href: `${DOWNLOAD_BASE}/ieRide-Linux.AppImage`,
    icon: Monitor,
  },
  {
    id: "android",
    group: "Mobile",
    name: "Android",
    subtitle: "Android App Package (.apk)",
    filename: "ieRide-Android.apk",
    href: `${DOWNLOAD_BASE}/ieRide-Android.apk`,
    icon: Smartphone,
  },
  {
    id: "ios",
    group: "Mobile",
    name: "iOS (iPhone & iPad)",
    subtitle: "Apple iOS Package (.ipa)",
    filename: "ieRide-iOS.ipa",
    href: `${DOWNLOAD_BASE}/ieRide-iOS.ipa`,
    icon: Smartphone,
  },
];

function DownloadAppModal({ open, onClose, mobileOnly = false }) {
  if (!open) return null;

  const groups = mobileOnly ? ["Mobile"] : ["Desktop", "Mobile"];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <div className="flex items-center gap-2">
            <Download size={20} className="text-zinc-900" />
            <div>
              <h2 className="text-lg font-bold leading-tight">Download ieRide</h2>
              <p className="text-xs text-zinc-500">
                {mobileOnly
                  ? "Download ieRide for Android (.apk) & iOS (.ipa)"
                  : "Direct installer downloads for Desktop & Mobile"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-zinc-100"
            aria-label="Close download modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {groups.map((group) => (
            <div key={group}>
              <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-2">
                {group} Applications
              </p>
              <div className="space-y-2">
                {DOWNLOAD_PLATFORMS.filter((p) => p.group === group).map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.id}
                      href={item.href}
                      download={item.filename}
                      className="flex items-center justify-between p-3 rounded-xl border border-zinc-200 hover:border-black hover:bg-zinc-50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-zinc-100 flex items-center justify-center text-zinc-900">
                          <Icon size={18} />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-zinc-900">
                            {item.name}
                          </p>
                          <p className="text-xs text-zinc-500">{item.subtitle}</p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 bg-black text-white text-xs font-semibold px-3 py-1.5 rounded-lg">
                        <Download size={13} />
                        Download
                      </span>
                    </a>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default DownloadAppModal;
