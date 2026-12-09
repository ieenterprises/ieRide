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
