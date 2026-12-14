const EARTH_RADIUS_M = 6371000;
const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

export function distanceMeters(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return Infinity;
  const [lat1, lng1] = a;
  const [lat2, lng2] = b;
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return Infinity;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, s)));
}

export function computeBearingDeg(from, to) {
  if (!Array.isArray(from) || !Array.isArray(to)) return 0;
  const [lat1, lng1] = from;
  const [lat2, lng2] = to;
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return 0;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Projects [lat, lng] onto the closest segment of routeCoords ([[lat, lng], ...]).
 */
export function projectOntoRoute(point, routeCoords = []) {
  if (
    !Array.isArray(point) ||
    point[0] == null ||
    point[1] == null ||
    !Array.isArray(routeCoords) ||
    routeCoords.length < 2
  ) {
    return null;
  }

  const cosLat = Math.cos(toRad(point[0])) || 1;
  let bestDistSq = Infinity;
  let bestSegIdx = 0;
  let bestProj = routeCoords[0];
  let bestT = 0;

  for (let i = 0; i < routeCoords.length - 1; i++) {
    const [aLat, aLng] = routeCoords[i];
    const [bLat, bLng] = routeCoords[i + 1];
    const ax = aLng * cosLat;
    const ay = aLat;
    const bx = bLng * cosLat;
    const by = bLat;
    const px = point[1] * cosLat;
    const py = point[0];

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));

    const qx = ax + t * dx;
    const qy = ay + t * dy;
    const distSq = (px - qx) ** 2 + (py - qy) ** 2;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestSegIdx = i;
      bestT = t;
      bestProj = [qy, qx / cosLat];
    }
  }

  const offRouteMeters = distanceMeters(point, bestProj);
  // Snap onto the road lane when within 65m of the route so the 3D car glides cleanly along the street
  const snappedPoint = offRouteMeters <= 65 ? bestProj : point;
  const remainingCoords = [snappedPoint, ...routeCoords.slice(bestSegIdx + 1)];

  let remainingMeters = 0;
  for (let i = 0; i < remainingCoords.length - 1; i++) {
    remainingMeters += distanceMeters(remainingCoords[i], remainingCoords[i + 1]);
  }

  // Compute road heading toward a lookahead point ~25m ahead on the route
  let lookahead = remainingCoords[remainingCoords.length - 1];
  let acc = 0;
  for (let i = 0; i < remainingCoords.length - 1; i++) {
    const segLen = distanceMeters(remainingCoords[i], remainingCoords[i + 1]);
    acc += segLen;
    if (acc >= 20) {
      lookahead = remainingCoords[i + 1];
      break;
    }
  }
  const bearingDeg = computeBearingDeg(snappedPoint, lookahead);

  return {
    snappedPoint,
    segmentIndex: bestSegIdx,
    segmentProgress: bestT,
    offRouteMeters,
    remainingCoords,
    remainingMeters,
    bearingDeg,
  };
}

export function formatShortDistance(meters) {
  if (!Number.isFinite(meters) || meters < 0) return "";
  if (meters < 1000) {
    const rounded = meters < 100 ? Math.max(10, Math.round(meters / 10) * 10) : Math.round(meters / 25) * 25;
    return `${rounded} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Computes Bolt-style live street navigation telemetry:
 * - Next turn / roundabout distance ("In 0.4 km", "In 180 m") and instruction
 * - Remaining kilometers & minutes left to destination + ETA clock
 * - Road-snapped 3D vehicle position, heading, and remaining route polyline
 */
export function computeLiveNavigationState({
  driverLocation,
  routeCoords = [],
  routeSteps = [],
  totalDurationSeconds = 0,
  totalDistanceMeters = 0,
}) {
  const effectiveDriver =
    Array.isArray(driverLocation) && driverLocation[0] != null && driverLocation[1] != null
      ? driverLocation
      : Array.isArray(routeCoords[0])
      ? routeCoords[0]
      : null;

  if (!effectiveDriver || !Array.isArray(routeCoords) || routeCoords.length < 2) {
    return null;
  }

  const proj = projectOntoRoute(effectiveDriver, routeCoords);
  if (!proj) return null;

  const remMeters = proj.remainingMeters;
  const kmLeft = remMeters >= 1000 ? (remMeters / 1000).toFixed(1) : (remMeters / 1000).toFixed(2);
  const kmDisplay = remMeters >= 1000 ? `${(remMeters / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(remMeters))} m`;

  // Estimate remaining minutes proportionally from route duration (fallback ~32 km/h urban speed)
  let remSeconds = 0;
  if (totalDistanceMeters > 0 && totalDurationSeconds > 0) {
    remSeconds = Math.round((remMeters / totalDistanceMeters) * totalDurationSeconds);
  } else {
    remSeconds = Math.round((remMeters / 1000 / 32) * 3600);
  }
  const minutesLeft = remMeters < 45 ? 0 : Math.max(1, Math.round(remSeconds / 60));
  const etaDate = new Date(Date.now() + remSeconds * 1000);
  const etaClock = etaDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  if (remMeters <= 45) {
    return {
      ...proj,
      kmLeft,
      kmDisplay,
      minutesLeft: 0,
      etaClock,
      arrived: true,
      maneuver: "arrive",
      distanceToTurnMeters: 0,
      distanceCallout: "Now",
      instructionText: "You have arrived at your destination",
      speechKey: "arrived",
      speechText: "You have arrived at your destination.",
    };
  }

  // Locate the upcoming maneuver step ahead of the vehicle on the route
  let chosenStep = null;
  let metersToStep = remMeters;

  if (Array.isArray(routeSteps) && routeSteps.length > 0) {
    let bestCandidate = null;
    for (let idx = 0; idx < routeSteps.length; idx++) {
      const step = routeSteps[idx];
      if (!Array.isArray(step?.location)) continue;
      // Project step start location onto routeCoords to know whether it lies ahead of current segmentIndex
      const stepProj = projectOntoRoute(step.location, routeCoords);
      if (!stepProj) continue;
      const stepPosScore = stepProj.segmentIndex + stepProj.segmentProgress;
      const driverPosScore = proj.segmentIndex + proj.segmentProgress;

      // Skip initial "depart" step once moving, and pick the first maneuver ahead of the car
      if (stepPosScore >= driverPosScore - 0.05) {
        const dist = Math.max(0, proj.remainingMeters - stepProj.remainingMeters);
        // If we are essentially past a 0m depart instruction and there is a turn right ahead, look to the next turn
        if (idx === 0 && dist < 25 && routeSteps.length > 1 && step.maneuver === "straight") {
          continue;
        }
        bestCandidate = { step, dist, idx };
        break;
      }
    }

    if (bestCandidate) {
      chosenStep = bestCandidate.step;
      metersToStep = bestCandidate.dist;
    } else {
      chosenStep = routeSteps[routeSteps.length - 1];
      metersToStep = remMeters;
    }
  }

  const maneuver = chosenStep?.maneuver || "straight";
  const rawInstruction = chosenStep?.instruction || "Continue along the route toward destination";
  const shortDist = formatShortDistance(metersToStep);
  const distanceCallout = metersToStep <= 30 ? "Now" : `In ${shortDist}`;

  let instructionText = rawInstruction;
  if (maneuver === "roundabout" && metersToStep > 60 && metersToStep <= 450) {
    instructionText = `Approaching roundabout · ${rawInstruction}`;
  }

  // Bucket speech key so voice prompts only fire at meaningful milestones (e.g. 500m and 100m)
  const bucket = metersToStep <= 80 ? "now" : metersToStep <= 350 ? "soon" : "far";
  const speechKey = `${rawInstruction}-${bucket}`;
  const speechText =
    metersToStep <= 45
      ? rawInstruction
      : maneuver === "roundabout" && metersToStep <= 450
      ? `In ${shortDist}, you are approaching a roundabout. ${rawInstruction}`
      : `In ${shortDist}, ${rawInstruction}`;

  return {
    ...proj,
    kmLeft,
    kmDisplay,
    minutesLeft,
    etaClock,
    arrived: false,
    maneuver,
    distanceToTurnMeters: metersToStep,
    distanceCallout,
    instructionText,
    speechKey,
    speechText,
  };
}

/**
 * Resolves concurrent co-primary GPS fixes (Driver + Rider inside the same vehicle)
 * with 0s delay when one drops, while preventing backward jitter when both report together.
 */
export function shouldAcceptCoPrimaryFix({
  currentPos,
  incomingPos,
  lastUpdateTs = 0,
  lastAccuracy = Infinity,
  incomingAccuracy = 9999,
  routeCoords = [],
}) {
  if (!Array.isArray(incomingPos) || incomingPos[0] == null || incomingPos[1] == null) {
    return false;
  }
  if (!Array.isArray(currentPos) || currentPos[0] == null || currentPos[1] == null) {
    return true;
  }

  const now = Date.now();
  const elapsed = now - (lastUpdateTs || 0);
  if (elapsed >= 2500) {
    return true;
  }

  if (Array.isArray(routeCoords) && routeCoords.length >= 2) {
    const currProj = projectOntoRoute(currentPos, routeCoords);
    const nextProj = projectOntoRoute(incomingPos, routeCoords);
    if (currProj && nextProj) {
      const backwardMeters = nextProj.remainingMeters - currProj.remainingMeters;
      if (backwardMeters > 5 && backwardMeters <= 40 && incomingAccuracy > lastAccuracy * 0.65) {
        return false;
      }
      return true;
    }
  }

  const movedMeters = distanceMeters(currentPos, incomingPos);
  if (movedMeters < 3 && incomingAccuracy >= lastAccuracy) {
    return false;
  }
  return incomingAccuracy <= lastAccuracy * 1.35 || elapsed >= 1200;
}

/**
 * Shortest signed angular difference (-180..180) from currentDeg to targetDeg.
 */
export function shortestAngleDelta(currentDeg, targetDeg) {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

/**
 * Detects whether a route payload is the backend's straight-line fallback
 * (e.g. when OSRM/Routes timed out) so the browser can upgrade it via Google DirectionsService.
 */
export function isStraightLineFallbackRoute(routeData) {
  if (!routeData) return false;
  if (routeData.isFallback) return true;
  const steps = Array.isArray(routeData.steps) ? routeData.steps : [];
  if (
    steps.length <= 2 &&
    steps[0]?.instruction === "Proceed along the route toward your destination"
  ) {
    return true;
  }
  return false;
}

/**
 * Uses the already-loaded Google Maps JS SDK DirectionsService in the browser
 * to compute a real road-following driving route (bridges, turns, streets).
 */
export async function refineRouteWithGoogleDirections({ origin, destination }) {
  if (!origin || !destination) return null;

  const originParam = Array.isArray(origin)
    ? { lat: Number(origin[0]), lng: Number(origin[1]) }
    : origin;
  const destParam = Array.isArray(destination)
    ? { lat: Number(destination[0]), lng: Number(destination[1]) }
    : destination;

  const gmaps = typeof window !== "undefined" ? window.google?.maps : null;
  if (gmaps?.DirectionsService) {
    try {
      const service = new gmaps.DirectionsService();
      const result = await service.route({
        origin: originParam,
        destination: destParam,
        travelMode: gmaps.TravelMode?.DRIVING || "DRIVING",
      });
      const leg0 = result?.routes?.[0]?.legs?.[0];
      if (leg0) {
        const coordinates = [];
        const steps = [];
        for (const s of leg0.steps || []) {
          const pathPts = Array.isArray(s.path) ? s.path : [];
          for (const pt of pathPts) {
            const lat = typeof pt.lat === "function" ? pt.lat() : pt.lat;
            const lng = typeof pt.lng === "function" ? pt.lng() : pt.lng;
            if (lat == null || lng == null) continue;
            const prev = coordinates[coordinates.length - 1];
            if (!prev || prev[0] !== lat || prev[1] !== lng) {
              coordinates.push([lat, lng]);
            }
          }
          const sLat = typeof s.start_location?.lat === "function" ? s.start_location.lat() : s.start_location?.lat;
          const sLng = typeof s.start_location?.lng === "function" ? s.start_location.lng() : s.start_location?.lng;
          const eLat = typeof s.end_location?.lat === "function" ? s.end_location.lat() : s.end_location?.lat;
          const eLng = typeof s.end_location?.lng === "function" ? s.end_location.lng() : s.end_location?.lng;
          const instruction = String(s.instructions || "")
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          if (sLat != null && sLng != null) {
            steps.push({
              instruction: instruction || "Continue along route",
              maneuver: String(s.maneuver || "straight").toLowerCase(),
              location: [Number(sLat), Number(sLng)],
              endLocation: eLat != null && eLng != null ? [Number(eLat), Number(eLng)] : null,
              distanceMeters: Number(s.distance?.value || 0),
              durationSeconds: Number(s.duration?.value || 0),
            });
          }
        }
        if (coordinates.length >= 2) {
          return {
            coordinates,
            steps,
            distanceMeters: Number(leg0.distance?.value || 0),
            durationSeconds: Number(leg0.duration?.value || 0),
          };
        }
      }
    } catch {
      // Fall through to OSRM browser fallback
    }
  }

  // Direct OSRM street routing fallback when Google DirectionsService is unavailable or denied
  if (
    typeof originParam?.lat === "number" &&
    typeof originParam?.lng === "number" &&
    typeof destParam?.lat === "number" &&
    typeof destParam?.lng === "number"
  ) {
    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${originParam.lng},${originParam.lat};${destParam.lng},${destParam.lat}?overview=full&geometries=geojson&steps=true`;
      const res = await fetch(osrmUrl);
      if (res.ok) {
        const data = await res.json();
        const route0 = data?.routes?.[0];
        const coords = route0?.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length >= 2) {
          const steps = (route0?.legs?.[0]?.steps || [])
            .map((s) => {
              const loc = s?.maneuver?.location;
              if (!Array.isArray(loc) || loc.length < 2) return null;
              const road = s?.name ? ` onto ${s.name}` : "";
              const mod = s?.maneuver?.modifier ? `${s.maneuver.modifier} ` : "";
              const type = s?.maneuver?.type || "continue";
              const instruction =
                type === "arrive"
                  ? "Arrive at your destination"
                  : type === "depart"
                  ? `Head ${mod}${road ? `on ${s.name}` : ""}`.trim()
                  : `Turn ${mod}${road}`.trim();
              return {
                instruction: instruction || "Continue along route",
                maneuver: `${type} ${s?.maneuver?.modifier || ""}`.trim().toLowerCase(),
                location: [Number(loc[1]), Number(loc[0])],
                endLocation: null,
                distanceMeters: Number(s?.distance || 0),
                durationSeconds: Number(s?.duration || 0),
              };
            })
            .filter(Boolean);
          return {
            coordinates: coords.map(([lng, lat]) => [lat, lng]),
            steps,
            distanceMeters: Number(route0?.distance || 0),
            durationSeconds: Number(route0?.duration || 0),
          };
        }
      }
    } catch {
      // Ignore network errors
    }
  }
  return null;
}

/**
 * Fetches a fresh road route from a live off-route position to the destination.
 */
export async function fetchUpdatedRoute({ origin, destination, serverUrl }) {
  if (
    !Array.isArray(origin) ||
    origin[0] == null ||
    origin[1] == null ||
    !destination ||
    !serverUrl
  ) {
    return null;
  }
  const lat = Number(origin[0]);
  const lng = Number(origin[1]);
  const url = `${serverUrl}/map/get-route?pickup=${encodeURIComponent(
    `${lat},${lng}`
  )}&destination=${encodeURIComponent(destination)}&pickupLat=${lat}&pickupLng=${lng}`;
  const res = await fetch(url);
  if (!res.ok) return refineRouteWithGoogleDirections({ origin: [lat, lng], destination });
  const data = await res.json();
  if (isStraightLineFallbackRoute(data)) {
    const refined = await refineRouteWithGoogleDirections({ origin: [lat, lng], destination });
    if (refined) return refined;
  }
  if (!Array.isArray(data?.coordinates) || data.coordinates.length < 2) {
    return refineRouteWithGoogleDirections({ origin: [lat, lng], destination });
  }
  return {
    coordinates: data.coordinates,
    steps: Array.isArray(data.steps) ? data.steps : [],
    distanceMeters: Number(data.distanceMeters || 0),
    durationSeconds: Number(data.durationSeconds || 0),
  };
}
