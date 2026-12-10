import { Download, Laptop, Monitor, Smartphone, X } from "lucide-react";

const RELEASES_BASE =
  import.meta.env.VITE_RELEASES_URL ||
  "https://github.com/ieenterprises/ieRide/releases/latest";

const PLATFORMS = [
  {
    id: "windows",
    group: "Desktop",
    name: "Windows",
    subtitle: "Windows 10 / 11 (.exe installer)",
    href: `${RELEASES_BASE}`,
    icon: Monitor,
  },
  {
    id: "macos",
    group: "Desktop",
    name: "macOS",
    subtitle: "Apple Silicon & Intel (.dmg)",
    href: `${RELEASES_BASE}`,
    icon: Laptop,
  },
  {
    id: "linux",
    group: "Desktop",
    name: "Linux",
    subtitle: "AppImage / .deb package",
    href: `${RELEASES_BASE}`,
    icon: Monitor,
  },
  {
    id: "android",
    group: "Mobile",
    name: "Android",
    subtitle: "Android APK package (.apk)",
    href: `${RELEASES_BASE}`,
    icon: Smartphone,
  },
  {
    id: "ios",
    group: "Mobile",
    name: "iOS (iPhone & iPad)",
    subtitle: "iOS IPA / Safari Add to Home Screen",
    href: `${RELEASES_BASE}`,
    icon: Smartphone,
  },
];

function DownloadAppModal({ open, onClose }) {
  if (!open) return null;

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
                Choose your Desktop or Mobile platform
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
          {["Desktop", "Mobile"].map((group) => (
            <div key={group}>
              <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-2">
                {group} Applications
              </p>
              <div className="space-y-2">
                {PLATFORMS.filter((p) => p.group === group).map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.id}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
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
                        Get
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
