import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  Clock,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  GitMerge,
  Navigation,
  RotateCw,
  Undo2,
  Volume2,
  VolumeX,
} from "lucide-react";

function ManeuverIcon({ maneuver, size = 26 }) {
  switch (maneuver) {
    case "turn-left":
      return <CornerUpLeft size={size} strokeWidth={2.6} />;
    case "turn-right":
      return <CornerUpRight size={size} strokeWidth={2.6} />;
    case "slight-left":
      return <ArrowUpLeft size={size} strokeWidth={2.6} />;
    case "slight-right":
      return <ArrowUpRight size={size} strokeWidth={2.6} />;
    case "roundabout":
      return <RotateCw size={size} strokeWidth={2.5} />;
    case "uturn":
      return <Undo2 size={size} strokeWidth={2.6} />;
    case "merge":
      return <GitMerge size={size} strokeWidth={2.5} />;
    case "arrive":
      return <Flag size={size} strokeWidth={2.5} />;
    default:
      return <ArrowUp size={size} strokeWidth={2.6} />;
  }
}

/**
 * Bolt-style live Turn-by-Turn Street Navigation HUD shown once a ride starts:
 * - Top street maneuver banner ("In 350 m · Turn right onto Woji Rd", "Approaching roundabout...")
 * - Live kilometers & minutes left to destination + ETA
 * - Optional spoken turn guidance toggle
 */
function NavigationHud({ navState }) {
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const lastSpokenKeyRef = useRef("");

  useEffect(() => {
    if (!voiceEnabled || !navState?.speechKey || !navState?.speechText) return;
    if (lastSpokenKeyRef.current === navState.speechKey) return;
    lastSpokenKeyRef.current = navState.speechKey;

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(navState.speechText);
        utter.rate = 1.0;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore speech synthesis errors
      }
    }
  }, [voiceEnabled, navState?.speechKey, navState?.speechText]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  if (!navState) return null;

  return (
    <div className="absolute top-3 left-3 right-14 z-30 pointer-events-none flex flex-col gap-1.5">
      {/* Bolt-style green/dark turn-by-turn street instruction banner */}
      <div className="pointer-events-auto bg-emerald-700 text-white rounded-2xl shadow-xl border border-emerald-500/40 px-3.5 py-2.5 flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-emerald-800/90 flex items-center justify-center shrink-0 shadow-inner">
          <ManeuverIcon maneuver={navState.maneuver} size={24} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="text-base font-extrabold tracking-tight leading-tight">
              {navState.distanceCallout}
            </span>
            <span className="text-[10px] uppercase tracking-wider font-bold bg-emerald-900/70 text-emerald-100 px-2 py-0.5 rounded-full">
              Street Nav
            </span>
          </div>
          <p className="text-xs font-medium text-emerald-50 leading-snug line-clamp-2 mt-0.5">
            {navState.instructionText}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setVoiceEnabled((v) => !v)}
          title={voiceEnabled ? "Mute voice directions" : "Enable voice directions"}
          className="p-2 rounded-xl bg-emerald-800/80 hover:bg-emerald-900 text-white transition-colors shrink-0 cursor-pointer"
        >
          {voiceEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
      </div>

      {/* Live Remaining Kilometers & Minutes Left to Destination */}
      <div className="pointer-events-auto self-start bg-zinc-900/95 backdrop-blur text-white rounded-full shadow-lg px-3.5 py-1.5 flex items-center gap-3 text-xs font-semibold border border-white/10">
        <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
          <Navigation size={12} className="fill-emerald-400" />
          {navState.arrived ? "Arrived" : `${navState.kmDisplay} left`}
        </span>
        <span className="text-zinc-500">•</span>
        <span className="inline-flex items-center gap-1">
          <Clock size={12} className="text-zinc-400" />
          {navState.arrived
            ? "0 min"
            : `${navState.minutesLeft} ${navState.minutesLeft === 1 ? "min" : "mins"} left`}
        </span>
        {!navState.arrived && (
          <>
            <span className="text-zinc-500">•</span>
            <span className="text-zinc-300 text-[11px]">ETA {navState.etaClock}</span>
          </>
        )}
      </div>
    </div>
  );
}

export default NavigationHud;
