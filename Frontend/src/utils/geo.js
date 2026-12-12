/**
 * Computes straight-line distance (km) and estimated driving time (minutes)
 * between two [lat, lng] points.
 */
export function getEtaInfo(from, to) {
  if (
    !Array.isArray(from) ||
    !Array.isArray(to) ||
    from[0] == null ||
    from[1] == null ||
    to[0] == null ||
    to[1] == null
  ) {
    return null;
  }

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(to[0] - from[0]);
  const dLon = toRad(to[1] - from[1]);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from[0])) * Math.cos(toRad(to[0])) * Math.sin(dLon / 2) ** 2;
  const km = 2 * R * Math.asin(Math.sqrt(a));
  const minutes = Math.max(1, Math.round((km / 30) * 60));

  return {
    km: km.toFixed(1),
    minutes,
    arrived: km < 0.1,
  };
}

const LAST_ACCURATE_GPS_KEY = "ieride_last_accurate_gps";
const MAX_CACHE_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Detects coarse ISP GeoIP city centroids (such as 4-decimal rounded GeoIP coordinates
 * like 4.7731, 7.0085 or fixes with accuracy > 3000m) while accepting real 5+ decimal
 * Wi-Fi BSSID trilateration (e.g. 4.829992, 7.050132) and hardware GPS fixes.
 */
export function isCoarseIpFix(lat, lng, accuracy) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return true;
  const acc = Number.isFinite(accuracy) && accuracy > 0 ? accuracy : 9999;
  if (acc > 3000) return true;

  const latDecimals = (String(lat).split(".")[1] || "").length;
  const lngDecimals = (String(lng).split(".")[1] || "").length;
  if (latDecimals <= 4 && lngDecimals <= 4) return true;

  return false;
}

export function saveAccurateGps(lat, lng, accuracy, address = "") {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
  if (isCoarseIpFix(lat, lng, accuracy)) return;
  try {
    const prev = getLastAccurateGps();
    localStorage.setItem(
      LAST_ACCURATE_GPS_KEY,
      JSON.stringify({
        lat,
        lng,
        accuracy: Number.isFinite(accuracy) ? accuracy : null,
        address:
          address ||
          (prev && Math.abs(prev.lat - lat) < 0.0005 && Math.abs(prev.lng - lng) < 0.0005
            ? prev.address
            : ""),
        ts: Date.now(),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function getLastAccurateGps() {
  try {
    const raw = localStorage.getItem(LAST_ACCURATE_GPS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !Number.isFinite(parsed.lat) ||
      !Number.isFinite(parsed.lng) ||
      Date.now() - Number(parsed.ts || 0) > MAX_CACHE_AGE_MS
    ) {
      return null;
    }
    if (isCoarseIpFix(parsed.lat, parsed.lng, parsed.accuracy ?? 100)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
