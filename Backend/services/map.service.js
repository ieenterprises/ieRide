const axios = require("axios");
const captainModel = require("../models/captain.model");
const { getDebtStatus } = require("./wallet.service");

function hasGoogleMapsKey() {
  const key = process.env.GOOGLE_MAPS_API;
  return Boolean(key && !key.startsWith("<"));
}

function hasGeoapifyKey() {
  const key = process.env.GEOAPIFY_API_KEY;
  return Boolean(key && !key.startsWith("<"));
}

const OSM_HEADERS = {
  "User-Agent": "ieRide/1.0 (hybrid-ride-booking)",
};

function haversineMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

module.exports.getAddressDetails = async (address, context = {}) => {
  if (!address) {
    throw new Error("Address is required");
  }

  if (hasGoogleMapsKey()) {
    try {
      const apiKey = process.env.GOOGLE_MAPS_API;
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
        address
      )}&key=${apiKey}`;

      const response = await axios.get(url);
      if (response.data.status === "OK") {
        const result = response.data.results[0];
        const countryComp = result.address_components?.find((c) =>
          c.types?.includes("country")
        );
        return {
          ltd: result.geometry.location.lat,
          lng: result.geometry.location.lng,
          countryCode: countryComp?.short_name?.toUpperCase() || "",
        };
      }
    } catch {
      // Fall back to OpenStreetMap Nominatim below
    }
  }

  const countryFilter = context?.countryCode
    ? `&countrycodes=${encodeURIComponent(String(context.countryCode).toLowerCase())}`
    : "";

  const queryNominatim = async (q, useCountry = true) => {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      q
    )}&format=json&addressdetails=1&limit=1${useCountry ? countryFilter : ""}`;
    const response = await axios.get(url, { headers: OSM_HEADERS, timeout: 8000 });
    if (Array.isArray(response.data) && response.data.length > 0) {
      const item = response.data[0];
      return {
        ltd: parseFloat(item.lat),
        lng: parseFloat(item.lon),
        countryCode: (item.address?.country_code || "").toUpperCase(),
      };
    }
    return null;
  };

  const regionSuffix = [context?.city, context?.state].filter(Boolean).join(", ");
  const candidates = [];
  if (regionSuffix) {
    candidates.push(`${address}, ${regionSuffix}`);
  }
  candidates.push(address);
  if (/\s+by\s+/i.test(address)) {
    const parts = address.split(/\s+by\s+/i).map((s) => s.trim()).filter(Boolean);
    for (const p of parts) {
      if (regionSuffix) candidates.push(`${p}, ${regionSuffix}`);
      candidates.push(p);
    }
  }
  const words = address.split(/[\s,]+/).filter((w) => w.length > 2);
  if (words.length > 1) {
    if (regionSuffix) candidates.push(`${words[0]}, ${regionSuffix}`);
    candidates.push(words[0]);
  }

  for (const candidate of candidates) {
    const found = await queryNominatim(candidate, true);
    if (found) return found;
  }
  if (countryFilter) {
    for (const candidate of candidates) {
      const found = await queryNominatim(candidate, false);
      if (found) return found;
    }
  }
  throw new Error("Unable to find location coordinates");
};

module.exports.getAddressCoordinate = async (address) => {
  const details = await module.exports.getAddressDetails(address);
  return { ltd: details.ltd, lng: details.lng, countryCode: details.countryCode };
};

module.exports.getReverseCountryCode = async (ltd, lng) => {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${ltd}&lon=${lng}&format=json&addressdetails=1`;
    const response = await axios.get(url, { headers: OSM_HEADERS, timeout: 6000 });
    return (response.data?.address?.country_code || "").toUpperCase();
  } catch {
    return "";
  }
};

module.exports.getReverseGeocode = async (ltd, lng) => {
  if (hasGoogleMapsKey()) {
    const apiKey = process.env.GOOGLE_MAPS_API;
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${ltd},${lng}&key=${apiKey}`;
    const response = await axios.get(url);
    if (response.data.status === "OK" && response.data.results[0]) {
      const results = response.data.results;
      const result =
        results.find((r) => !r.types?.includes("plus_code")) || results[0];
      const countryComp = result.address_components?.find((c) =>
        c.types?.includes("country")
      );
      const cleanAddress = (result.formatted_address || "")
        .replace(/^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,4},?\s*/i, "")
        .trim();
      return {
        address: cleanAddress || result.formatted_address,
        countryCode: countryComp?.short_name?.toUpperCase() || "",
      };
    }
  }

  const url = `https://nominatim.openstreetmap.org/reverse?lat=${ltd}&lon=${lng}&format=json&addressdetails=1`;
  const response = await axios.get(url, { headers: OSM_HEADERS, timeout: 8000 });
  const addr = response.data?.address || {};
  return {
    address: response.data?.display_name || `${ltd}, ${lng}`,
    countryCode: (addr.country_code || "").toUpperCase(),
    state: addr.state || "",
    city: addr.city || addr.town || addr.county || addr.state_district || "",
  };
};

module.exports.getDistanceTime = async (origin, destination) => {
  if (!origin || !destination) {
    throw new Error("Origin and destination are required");
  }

  const [from, to] = await Promise.all([
    module.exports.getAddressDetails(origin),
    module.exports.getAddressDetails(destination),
  ]);

  if (hasGoogleMapsKey()) {
    try {
      const apiKey = process.env.GOOGLE_MAPS_API;
      const r = await axios.post(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
        {
          origin: { location: { latLng: { latitude: from.ltd, longitude: from.lng } } },
          destination: { location: { latLng: { latitude: to.ltd, longitude: to.lng } } },
          travelMode: "DRIVE",
        },
        {
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
          },
          timeout: 8000,
        }
      );
      const route = r.data?.routes?.[0];
      if (route?.distanceMeters != null && route?.duration) {
        const meters = Math.round(Number(route.distanceMeters));
        const seconds = Math.max(60, Math.round(parseFloat(String(route.duration).replace("s", "")) || 60));
        return {
          distance: { text: `${(meters / 1000).toFixed(1)} km`, value: meters },
          duration: { text: `${Math.max(1, Math.round(seconds / 60))} mins`, value: seconds },
          countryCode: from.countryCode,
          from,
          to,
          status: "OK",
        };
      }
    } catch {
      // Fall back to OpenStreetMap + OSRM below
    }
  }

  const routingUrls = [
    `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.ltd};${to.lng},${to.ltd}?overview=false`,
    `https://routing.openstreetmap.de/routed-car/route/v1/driving/${from.lng},${from.ltd};${to.lng},${to.ltd}?overview=false`,
  ];
  for (const osrmUrl of routingUrls) {
    try {
      const routeRes = await axios.get(osrmUrl, { timeout: 8000 });
      const route = routeRes.data?.routes?.[0];
      if (route) {
        const meters = Math.round(route.distance);
        const seconds = Math.round(route.duration);
        return {
          distance: { text: `${(meters / 1000).toFixed(1)} km`, value: meters },
          duration: { text: `${Math.max(1, Math.round(seconds / 60))} mins`, value: seconds },
          countryCode: from.countryCode,
          from,
          to,
          status: "OK",
        };
      }
    } catch (err) {
      console.warn("OSRM distance fallback:", err.message);
    }
  }

  const meters = Math.max(500, Math.round(haversineMeters(from.ltd, from.lng, to.ltd, to.lng)));
  const seconds = Math.max(60, Math.round((meters / 1000 / 30) * 3600));
  return {
    distance: { text: `${(meters / 1000).toFixed(1)} km`, value: meters },
    duration: { text: `${Math.max(1, Math.round(seconds / 60))} mins`, value: seconds },
    countryCode: from.countryCode,
    from,
    to,
    status: "OK",
  };
};

function decodePolyline(encoded) {
  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    points.push([lat / 1e5, lng / 1e5]);
  }
  return points;
}

module.exports.getRouteGeometry = async (origin, destination, options = {}) => {
  const hasOriginCoords =
    options?.pickupLat != null &&
    options?.pickupLng != null &&
    Number.isFinite(Number(options.pickupLat)) &&
    Number.isFinite(Number(options.pickupLng));

  const [from, to] = await Promise.all([
    hasOriginCoords
      ? Promise.resolve({
          ltd: Number(options.pickupLat),
          lng: Number(options.pickupLng),
        })
      : module.exports.getAddressDetails(origin),
    module.exports.getAddressDetails(destination),
  ]);

  if (hasGoogleMapsKey()) {
    try {
      const r = await axios.post(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
        {
          origin: { location: { latLng: { latitude: from.ltd, longitude: from.lng } } },
          destination: { location: { latLng: { latitude: to.ltd, longitude: to.lng } } },
          travelMode: "DRIVE",
        },
        {
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API,
            "X-Goog-FieldMask": "routes.polyline.encodedPolyline",
          },
          timeout: 8000,
        }
      );
      const encoded = r.data?.routes?.[0]?.polyline?.encodedPolyline;
      if (encoded) {
        const coords = decodePolyline(encoded);
        if (coords.length > 1) {
          return {
            pickup: [from.ltd, from.lng],
            destination: [to.ltd, to.lng],
            coordinates: coords,
          };
        }
      }
    } catch {
      // Fall through to OSRM
    }
  }

  const routingUrls = [
    `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.ltd};${to.lng},${to.ltd}?overview=full&geometries=geojson`,
    `https://routing.openstreetmap.de/routed-car/route/v1/driving/${from.lng},${from.ltd};${to.lng},${to.ltd}?overview=full&geometries=geojson`,
  ];
  for (const osrmUrl of routingUrls) {
    try {
      const routeRes = await axios.get(osrmUrl, { timeout: 10000 });
      const coords = routeRes.data?.routes?.[0]?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length > 1) {
        return {
          pickup: [from.ltd, from.lng],
          destination: [to.ltd, to.lng],
          coordinates: coords.map(([lng, ltd]) => [ltd, lng]),
        };
      }
    } catch (err) {
      console.warn("OSRM geometry mirror fallback:", err.message);
    }
  }

  // Straight-line interpolated points fallback
  const steps = 20;
  const coordinates = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    coordinates.push([
      from.ltd + (to.ltd - from.ltd) * t,
      from.lng + (to.lng - from.lng) * t,
    ]);
  }
  return {
    pickup: [from.ltd, from.lng],
    destination: [to.ltd, to.lng],
    coordinates,
  };
};

module.exports.getAutoCompleteSuggestions = async (input, context = {}) => {
  if (!input) {
    throw new Error("query is required");
  }

  const lat = Number(context?.lat);
  const lng = Number(context?.lng);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
  const expectedCountry = String(context?.countryCode || "").trim().toUpperCase();

  if (hasGoogleMapsKey()) {
    try {
      const body = { input };
      if (expectedCountry) {
        body.includedRegionCodes = [expectedCountry.toLowerCase()];
      }
      if (hasCoords) {
        body.locationBias = {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: 30000,
          },
        };
      }
      const response = await axios.post(
        "https://places.googleapis.com/v1/places:autocomplete",
        body,
        {
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API,
          },
          timeout: 8000,
        }
      );
      const suggestions = (response.data?.suggestions || [])
        .map((s) => s.placePrediction?.text?.text)
        .filter(Boolean);
      if (suggestions.length > 0) {
        return suggestions.slice(0, 5);
      }
    } catch {
      // Fall through to Geoapify / Photon / Nominatim
    }
  }

  const countryParam = context?.countryCode
    ? `&countrycodes=${encodeURIComponent(String(context.countryCode).toLowerCase())}`
    : "";

  const results = [];
  const seen = new Set();
  const addResult = (label) => {
    if (label && !seen.has(label)) {
      seen.add(label);
      results.push(label);
    }
  };

  // 0. Optional Geoapify free tier (3,000 req/day, no card)
  if (hasGeoapifyKey()) {
    try {
      const geoUrl = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(
        input
      )}&limit=5${
        expectedCountry ? `&filter=countrycode:${expectedCountry.toLowerCase()}` : ""
      }${hasCoords ? `&bias=proximity:${lng},${lat}` : ""}&apiKey=${
        process.env.GEOAPIFY_API_KEY
      }`;
      const geoRes = await axios.get(geoUrl, { timeout: 6000 });
      for (const feat of geoRes.data?.features || []) {
        addResult(feat.properties?.formatted);
      }
      if (results.length >= 5) return results.slice(0, 5);
    } catch {
      // Fall through to Photon + Nominatim
    }
  }

  // 1. Photon (free, zero-key, fuzzy typing + OSM POIs biased to user GPS)
  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(input)}&limit=8${
      hasCoords ? `&lat=${lat}&lon=${lng}` : ""
    }`;
    const photonRes = await axios.get(photonUrl, { headers: OSM_HEADERS, timeout: 6000 });
    for (const feat of photonRes.data?.features || []) {
      const p = feat.properties || {};
      const featCountry = String(p.countrycode || "").toUpperCase();
      if (expectedCountry && featCountry && featCountry !== expectedCountry) {
        continue;
      }
      const label = [p.name, p.street, p.district || p.locality, p.city || p.county, p.state, p.country]
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .join(", ");
      addResult(label);
    }
  } catch {
    // Fall through to Nominatim
  }

  // 2. Prioritize user's urban metro / LGA (~50 km viewbox) via Nominatim
  if (results.length < 5 && hasCoords) {
    const delta = 0.45;
    const viewbox = `${lng - delta},${lat + delta},${lng + delta},${lat - delta}`;
    const localUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      input
    )}&format=json&limit=5${countryParam}&viewbox=${viewbox}&bounded=1`;
    try {
      const localRes = await axios.get(localUrl, { headers: OSM_HEADERS, timeout: 8000 });
      if (Array.isArray(localRes.data)) {
        for (const place of localRes.data) {
          addResult(place.display_name);
        }
      }
    } catch {
      // Fall through to country-wide query
    }
  }

  // 3. Fallback within the user's country (never outside user's country when countryCode is known)
  if (results.length < 3) {
    const countryQuery =
      context?.state && !input.toLowerCase().includes(context.state.toLowerCase())
        ? `${input}, ${context.state}`
        : input;
    const countryUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      countryQuery
    )}&format=json&limit=5${countryParam}`;
    const countryRes = await axios.get(countryUrl, { headers: OSM_HEADERS, timeout: 8000 });
    if (Array.isArray(countryRes.data)) {
      for (const place of countryRes.data) {
        addResult(place.display_name);
      }
    }
  }

  return results.slice(0, 5);
};

module.exports.getCaptainsInTheRadius = async (ltd, lng, radius, vehicleType) => {
  try {
    // Enforce strict local radius (max 25 km) so a Captain in one country (e.g. Nigeria)
    // can never be matched to a User in another country (e.g. UK).
    const searchRadiusKm = Math.min(Math.max(Number(radius) || 10, 4), 25);
    const captains = await captainModel.find({
      location: {
        $geoWithin: {
          $centerSphere: [[lng, ltd], searchRadiusKm / 6371],
        },
      },
      "vehicle.type": vehicleType,
    });

    return captains.filter((c) => {
      const coords = c?.location?.coordinates;
      const hasRealCoords =
        Array.isArray(coords) &&
        coords.length === 2 &&
        (coords[0] !== 0 || coords[1] !== 0);
      return hasRealCoords && Boolean(c.socketId) && !c.suspended && !getDebtStatus(c).blocked;
    });
  } catch (error) {
    throw new Error("Error in getting captain in radius: " + error.message);
  }
};
