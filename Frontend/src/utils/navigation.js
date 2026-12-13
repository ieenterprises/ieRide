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
