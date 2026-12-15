import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { shortestAngleDelta } from "../utils/navigation";

const ENV_GOOGLE_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API;
const hasEnvGoogleKey = Boolean(ENV_GOOGLE_API_KEY && !ENV_GOOGLE_API_KEY.startsWith("<"));

let keyPromise = null;
function resolveGoogleMapsKey() {
  if (hasEnvGoogleKey) return Promise.resolve(ENV_GOOGLE_API_KEY);
  if (keyPromise) return keyPromise;
  const serverBase = import.meta.env.VITE_SERVER_URL || "";
  keyPromise = fetch(`${serverBase}/map/config`)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => (d?.googleMapsApiKey && !d.googleMapsApiKey.startsWith("<") ? d.googleMapsApiKey : ""))
    .catch(() => "");
  return keyPromise;
}

let googleLoaderPromise = null;
function loadGoogleMapsSdk(apiKey) {
  if (!apiKey) return Promise.reject(new Error("Missing Google Maps API key"));
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (googleLoaderPromise) return googleLoaderPromise;

  googleLoaderPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.maps) resolve(window.google.maps);
      else reject(new Error("Google Maps SDK unavailable"));
    };
    script.onerror = () => reject(new Error("Failed to load Google Maps SDK"));
    document.head.appendChild(script);
  });
  return googleLoaderPromise;
}

if (typeof window !== "undefined") {
  resolveGoogleMapsKey()
    .then((key) => (key ? loadGoogleMapsSdk(key) : null))
    .catch(() => {});
}

function createHtmlOverlay(
  maps,
  map,
  position,
  html,
  anchor = { x: 0.5, y: 0.5 },
  onClick = null,
  onDragEnd = null
) {
  class HtmlOverlay extends maps.OverlayView {
    constructor() {
      super();
      this.position = position;
      this.div = null;
      this.cleanupDrag = null;
    }
    onAdd() {
      const div = document.createElement("div");
      div.style.position = "absolute";
      div.style.transform = `translate(${-anchor.x * 100}%, ${-anchor.y * 100}%)`;
      div.innerHTML = html;

      if (onClick || onDragEnd) {
        div.style.cursor = onDragEnd ? "grab" : "pointer";
        div.style.pointerEvents = "auto";
        div.style.touchAction = "none";
      } else {
        div.style.pointerEvents = "none";
      }

      if (onDragEnd) {
        let dragging = false;
        let moved = false;
        let startX = 0;
        let startY = 0;
        let startLeft = 0;
        let startTop = 0;

        const onPointerMove = (ev) => {
          if (!dragging) return;
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
          div.style.left = `${startLeft + dx}px`;
          div.style.top = `${startTop + dy}px`;
        };

        const onPointerUp = (ev) => {
          if (!dragging) return;
          dragging = false;
          div.style.cursor = "grab";
          map.setOptions({ gestureHandling: "greedy" });
          window.removeEventListener("pointermove", onPointerMove);
          window.removeEventListener("pointerup", onPointerUp);
          window.removeEventListener("pointercancel", onPointerUp);

          if (moved) {
            const projection = this.getProjection();
            if (projection) {
              const finalLeft = parseFloat(div.style.left) || startLeft;
              const finalTop = parseFloat(div.style.top) || startTop;
              const latLng = projection.fromDivPixelToLatLng(
                new maps.Point(finalLeft, finalTop)
              );
              if (latLng) {
                this.position = [latLng.lat(), latLng.lng()];
                onDragEnd([latLng.lat(), latLng.lng()]);
              }
            }
          } else if (onClick) {
            onClick();
          }
        };

        const onPointerDown = (ev) => {
          ev.stopPropagation();
          dragging = true;
          moved = false;
          startX = ev.clientX;
          startY = ev.clientY;
          startLeft = parseFloat(div.style.left) || 0;
          startTop = parseFloat(div.style.top) || 0;
          div.style.cursor = "grabbing";
          map.setOptions({ gestureHandling: "none" });
          window.addEventListener("pointermove", onPointerMove);
          window.addEventListener("pointerup", onPointerUp);
          window.addEventListener("pointercancel", onPointerUp);
        };

        div.addEventListener("pointerdown", onPointerDown);
        this.cleanupDrag = () => {
          div.removeEventListener("pointerdown", onPointerDown);
          window.removeEventListener("pointermove", onPointerMove);
          window.removeEventListener("pointerup", onPointerUp);
          window.removeEventListener("pointercancel", onPointerUp);
        };
      } else if (onClick) {
        div.addEventListener("click", (e) => {
          e.stopPropagation();
          onClick();
        });
      }

      this.div = div;
      this.getPanes().overlayMouseTarget.appendChild(div);
    }
    draw() {
      if (!this.div) return;
      const projection = this.getProjection();
      if (!projection) return;
      const point = projection.fromLatLngToDivPixel(
        new maps.LatLng(this.position[0], this.position[1])
      );
      if (point) {
        this.div.style.left = `${point.x}px`;
        this.div.style.top = `${point.y}px`;
      }
    }
    onRemove() {
      if (this.cleanupDrag) this.cleanupDrag();
      if (this.div?.parentNode) {
        this.div.parentNode.removeChild(this.div);
      }
      this.div = null;
    }
    updatePosition(pos) {
      this.position = pos;
      this.draw();
    }
    updateBearing(deg, vType = "car") {
      if (!this.div || !Number.isFinite(deg)) return;
      const target = this.div.querySelector("[data-nav-rotate]");
      if (target) {
        target.style.transform = get3dVehicleTransform(vType, deg);
      }
    }
  }
  const overlay = new HtmlOverlay();
  overlay.setMap(map);
  return overlay;
}

const createLeafletPin = (html, size = [32, 32]) =>
  L.divIcon({
    className: "ieride-custom-pin",
    html,
    iconSize: size,
    iconAnchor: [size[0] / 2, size[1] / 2],
  });

const vehicleImage = {
  car: "/car-pin.png",
  bus: "/bus-pin.png",
  auto: "/auto-pin.png",
  bike: "/bike-pin.png",
};

/**
 * Computes a CSS transform for the 3D isometric vehicle PNGs so the front
 * headlights/nose always face along the green route line without flipping upside down.
 * - car-pin.png naturally faces SW (~225 deg)
 * - bike/auto/bus-pin.png naturally face SE (~135 deg)
 */
function get3dVehicleTransform(vehicleType = "car", bearingDeg = null) {
  if (!Number.isFinite(bearingDeg)) return "scaleX(1) rotate(0deg)";
  const b = ((bearingDeg % 360) + 360) % 360;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const isCar = String(vehicleType || "car").toLowerCase() === "car";

  if (isCar) {
    if (b < 180) {
      const tilt = clamp(135 - b, -34, 34);
      return `scaleX(-1) rotate(${tilt.toFixed(1)}deg)`;
    }
    const tilt = clamp(b - 225, -34, 34);
    return `scaleX(1) rotate(${tilt.toFixed(1)}deg)`;
  }

  if (b < 180) {
    const tilt = clamp(b - 135, -34, 34);
    return `scaleX(1) rotate(${tilt.toFixed(1)}deg)`;
  }
  const tilt = clamp(b - 225, -34, 34);
  return `scaleX(-1) rotate(${tilt.toFixed(1)}deg)`;
}

function GoogleRideMap({
  center,
  routeCoords = [],
  driverLocation = null,
  showDriverPin = false,
  draggableDriverPin = false,
  onDriverLocationDragEnd = null,
  userLocation = null,
  showUserPin = false,
  draggableUserPin = false,
  onUserLocationDragEnd = null,
  userPinLabel = "Rider",
  onUserPinClick = null,
  etaLabel = "",
  vehicleType = "car",
  nearbyDrivers = [],
  navigationMode = false,
  navigationRemainingCoords = null,
  navigationBearingDeg = null,
  draggableRoutePins = false,
  onRoutePickupDragEnd = null,
  onRouteDestinationDragEnd = null,
  onFallback,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const mapsApiRef = useRef(null);
  const routePolylineRef = useRef(null);
  const fadedPolylineRef = useRef(null);
  const pickupOverlayRef = useRef(null);
  const destOverlayRef = useRef(null);
  const carOverlayRef = useRef(null);
  const nearbyDriverOverlaysRef = useRef(new Map());
  const carMetaRef = useRef("");
  const carPosRef = useRef(null);
  const carBearingRef = useRef(0);
  const carAnimRef = useRef(null);
  const userOverlayRef = useRef(null);
  const hasCenteredRef = useRef(false);
  const userPannedIdleRef = useRef(false);
  const lastFittedRouteKeyRef = useRef("");
  const onRoutePickupDragEndRef = useRef(onRoutePickupDragEnd);
  onRoutePickupDragEndRef.current = onRoutePickupDragEnd;
  const onRouteDestinationDragEndRef = useRef(onRouteDestinationDragEnd);
  onRouteDestinationDragEndRef.current = onRouteDestinationDragEnd;
  const navigationModeRef = useRef(navigationMode);
  navigationModeRef.current = navigationMode;
  const [ready, setReady] = useState(false);
  const [userPannedInNav, setUserPannedInNav] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const prevAuthFailure = window.gm_authFailure;
    window.gm_authFailure = () => {
      if (!cancelled && onFallback) onFallback();
      if (typeof prevAuthFailure === "function") prevAuthFailure();
    };

    resolveGoogleMapsKey()
      .then((key) => loadGoogleMapsSdk(key))
      .then((maps) => {
        if (cancelled || !containerRef.current || mapRef.current) return;
        mapsApiRef.current = maps;
        const hasValidCenter =
          Array.isArray(center) && center[0] != null && center[1] != null;
        if (hasValidCenter) {
          hasCenteredRef.current = true;
        }
        const initialCenter = hasValidCenter
          ? { lat: center[0], lng: center[1] }
          : { lat: 4.8067, lng: 7.0378 };

        mapRef.current = new maps.Map(containerRef.current, {
          center: initialCenter,
          zoom: hasValidCenter ? 16 : 15,
          disableDefaultUI: true,
          gestureHandling: "greedy",
          clickableIcons: false,
        });
        mapRef.current.addListener("dragstart", () => {
          if (navigationModeRef.current) {
            setUserPannedInNav(true);
          } else {
            userPannedIdleRef.current = true;
          }
        });
        setReady(true);
      })
      .catch(() => {
        if (!cancelled && onFallback) onFallback();
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || routeCoords.length > 0 || navigationMode) return;
    if (Array.isArray(center) && center[0] != null && center[1] != null) {
      if (!hasCenteredRef.current) {
        hasCenteredRef.current = true;
        map.setCenter({ lat: center[0], lng: center[1] });
        map.setZoom(16);
      } else if (!userPannedIdleRef.current) {
        map.panTo({ lat: center[0], lng: center[1] });
      }
    }
  }, [ready, center, routeCoords.length, navigationMode]);

  // Bolt-style Street Navigation Camera: zoom into street level (zoom 18, tilt 45) once ride starts and follow moving 3D vehicle
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;

    if (!navigationMode) {
      setUserPannedInNav(false);
      if (typeof map.setTilt === "function") {
        map.setTilt(0);
      }
      return;
    }

    setUserPannedInNav(false);
    const focus =
      Array.isArray(driverLocation) && driverLocation[0] != null && driverLocation[1] != null
        ? driverLocation
        : Array.isArray(routeCoords[0])
        ? routeCoords[0]
        : null;

    if (focus) {
      map.setCenter({ lat: focus[0], lng: focus[1] });
      map.setZoom(18);
      if (typeof map.setTilt === "function") {
        map.setTilt(45);
      }
    }
  }, [ready, navigationMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !navigationMode || userPannedInNav) return;
    if (
      Array.isArray(driverLocation) &&
      driverLocation[0] != null &&
      driverLocation[1] != null
    ) {
      map.panTo({ lat: driverLocation[0], lng: driverLocation[1] });
    }
  }, [ready, navigationMode, userPannedInNav, driverLocation]);

  useEffect(() => {
    const map = mapRef.current;
    const maps = mapsApiRef.current;
    if (!ready || !map || !maps) return;

    if (routePolylineRef.current) {
      routePolylineRef.current.setMap(null);
      routePolylineRef.current = null;
    }
    if (fadedPolylineRef.current) {
      fadedPolylineRef.current.setMap(null);
      fadedPolylineRef.current = null;
    }
    if (pickupOverlayRef.current) {
      pickupOverlayRef.current.setMap(null);
      pickupOverlayRef.current = null;
    }
    if (destOverlayRef.current) {
      destOverlayRef.current.setMap(null);
      destOverlayRef.current = null;
    }

    if (!Array.isArray(routeCoords) || routeCoords.length < 2) {
      lastFittedRouteKeyRef.current = "";
      return;
    }

    const fullPath = routeCoords.map(([lat, lng]) => ({ lat, lng }));
    if (navigationMode) {
      const bgPoly = new maps.Polyline({
        path: fullPath,
        geodesic: true,
        strokeColor: "#94a3b8",
        strokeOpacity: 0.4,
        strokeWeight: 5,
      });
      bgPoly.setMap(map);
      fadedPolylineRef.current = bgPoly;
    }

    const activeCoords =
      navigationMode &&
      Array.isArray(navigationRemainingCoords) &&
      navigationRemainingCoords.length >= 2
        ? navigationRemainingCoords
        : routeCoords;
    const activePath = activeCoords.map(([lat, lng]) => ({ lat, lng }));

    const polyline = new maps.Polyline({
      path: activePath,
      geodesic: true,
      strokeColor: navigationMode ? "#059669" : "#111827",
      strokeOpacity: 0.95,
      strokeWeight: navigationMode ? 6 : 5,
    });
    polyline.setMap(map);
    routePolylineRef.current = polyline;

    if (!navigationMode) {
      pickupOverlayRef.current = createHtmlOverlay(
        maps,
        map,
        routeCoords[0],
        `<div title="${draggableRoutePins ? "Drag to adjust pickup" : ""}" style="width:${draggableRoutePins ? 22 : 18}px;height:${draggableRoutePins ? 22 : 18}px;border-radius:50%;background:#16a34a;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.45);${draggableRoutePins ? "cursor:grab;" : ""}"></div>`,
        { x: 0.5, y: 0.5 },
        null,
        draggableRoutePins ? (coords) => onRoutePickupDragEndRef.current?.(coords) : null
      );
    }
    destOverlayRef.current = createHtmlOverlay(
      maps,
      map,
      routeCoords[routeCoords.length - 1],
      `<div title="${draggableRoutePins ? "Drag to adjust drop-off" : ""}" style="width:${draggableRoutePins ? 24 : 20}px;height:${draggableRoutePins ? 24 : 20}px;border-radius:50%;background:#dc2626;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.45);${draggableRoutePins ? "cursor:grab;" : ""}"></div>`,
      { x: 0.5, y: 0.5 },
      null,
      !navigationMode && draggableRoutePins
        ? (coords) => onRouteDestinationDragEndRef.current?.(coords)
        : null
    );

    if (!navigationMode) {
      const startPt = routeCoords[0];
      const endPt = routeCoords[routeCoords.length - 1];
      const routeKey = `${Number(startPt[0]).toFixed(5)},${Number(startPt[1]).toFixed(5)}->${Number(endPt[0]).toFixed(5)},${Number(endPt[1]).toFixed(5)}`;
      if (lastFittedRouteKeyRef.current !== routeKey) {
        lastFittedRouteKeyRef.current = routeKey;
        const bounds = new maps.LatLngBounds();
        fullPath.forEach((pt) => bounds.extend(pt));
        map.fitBounds(bounds, 56);
      }
    }
  }, [ready, routeCoords, navigationMode, draggableRoutePins]);

  // Dynamically trim the active remaining route polyline ahead of the moving 3D vehicle without re-fitting bounds
  useEffect(() => {
    if (!ready || !navigationMode || !routePolylineRef.current) return;
    if (Array.isArray(navigationRemainingCoords) && navigationRemainingCoords.length >= 2) {
      routePolylineRef.current.setPath(
        navigationRemainingCoords.map(([lat, lng]) => ({ lat, lng }))
      );
    }
  }, [ready, navigationMode, navigationRemainingCoords]);

  useEffect(() => {
    const map = mapRef.current;
    const maps = mapsApiRef.current;
    if (!ready || !map || !maps) return;

    if (
      !showDriverPin ||
      !Array.isArray(driverLocation) ||
      driverLocation[0] == null ||
      driverLocation[1] == null
    ) {
      if (carAnimRef.current) {
        cancelAnimationFrame(carAnimRef.current);
        carAnimRef.current = null;
      }
      if (carOverlayRef.current) {
        carOverlayRef.current.setMap(null);
        carOverlayRef.current = null;
      }
      carMetaRef.current = "";
      carPosRef.current = null;
      return;
    }

    const imgSrc = vehicleImage[vehicleType] || "/car-pin.png";
    const metaKey = `${imgSrc}|${etaLabel}|${Boolean(draggableDriverPin)}|${Boolean(navigationMode)}`;
    const hasBearing = navigationMode && Number.isFinite(navigationBearingDeg);
    const targetBearing = hasBearing ? navigationBearingDeg : carBearingRef.current;

    // Smoothly glide & rotate existing 3D vehicle overlay along the route line instead of jumping
    if (carOverlayRef.current && carMetaRef.current === metaKey && !draggableDriverPin) {
      const fromPos = carPosRef.current || driverLocation;
      const toPos = [driverLocation[0], driverLocation[1]];
      const fromBearing = carBearingRef.current || 0;
      const bearingDelta = hasBearing ? shortestAngleDelta(fromBearing, targetBearing) : 0;

      if (carAnimRef.current) {
        cancelAnimationFrame(carAnimRef.current);
        carAnimRef.current = null;
      }
      const distDeg = Math.hypot(toPos[0] - fromPos[0], toPos[1] - fromPos[1]);
      if (distDeg < 0.000005 || distDeg > 0.03) {
        carPosRef.current = toPos;
        carOverlayRef.current.updatePosition(toPos);
        if (hasBearing) {
          carBearingRef.current = targetBearing;
          carOverlayRef.current.updateBearing(targetBearing, vehicleType);
        }
      } else {
        const startTs = performance.now();
        const durationMs = 680;
        const stepAnim = (now) => {
          const t = Math.min(1, (now - startTs) / durationMs);
          const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          const cur = [
            fromPos[0] + (toPos[0] - fromPos[0]) * eased,
            fromPos[1] + (toPos[1] - fromPos[1]) * eased,
          ];
          const curBearing = fromBearing + bearingDelta * eased;
          carPosRef.current = cur;
          carBearingRef.current = curBearing;
          if (carOverlayRef.current) {
            carOverlayRef.current.updatePosition(cur);
            if (hasBearing) {
              carOverlayRef.current.updateBearing(curBearing, vehicleType);
            }
          }
          if (t < 1) {
            carAnimRef.current = requestAnimationFrame(stepAnim);
          } else {
            carAnimRef.current = null;
          }
        };
        carAnimRef.current = requestAnimationFrame(stepAnim);
      }
      return;
    }

    if (carOverlayRef.current) {
      carOverlayRef.current.setMap(null);
      carOverlayRef.current = null;
    }

    const bubbleHtml = etaLabel
      ? `<div style="position:relative;background:#111827;color:#fff;font-size:11px;font-weight:700;padding:3px 8px;border-radius:9999px;white-space:nowrap;box-shadow:0 3px 8px rgba(0,0,0,0.35);margin-bottom:4px;">
          ${etaLabel}
          <div style="position:absolute;left:50%;bottom:-5px;transform:translateX(-50%);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:5px solid #111827;"></div>
        </div>`
      : "";

    const carSize = navigationMode ? 54 : 44;
    const navHalo = navigationMode
      ? `<div style="position:absolute;bottom:2px;width:48px;height:48px;border-radius:50%;background:radial-gradient(circle, rgba(16,185,129,0.35) 0%, rgba(16,185,129,0) 72%);pointer-events:none;"></div>`
      : "";

    const initialTransform = navigationMode
      ? get3dVehicleTransform(vehicleType, hasBearing ? navigationBearingDeg : null)
      : "scaleX(1) rotate(0deg)";
    carBearingRef.current = hasBearing ? navigationBearingDeg : 0;

    carMetaRef.current = metaKey;
    carPosRef.current = [driverLocation[0], driverLocation[1]];
    carOverlayRef.current = createHtmlOverlay(
      maps,
      map,
      driverLocation,
      `<div style="position:relative;display:flex;flex-direction:column;align-items:center;">
        ${bubbleHtml}
        ${navHalo}
        <img data-nav-rotate src="${imgSrc}" style="position:relative;width:${carSize}px;height:${carSize}px;object-fit:contain;transform:${initialTransform};transform-origin:center center;transition:transform 0.25s ease-out;filter:drop-shadow(0 6px 8px rgba(0,0,0,0.5));pointer-events:none;" />
      </div>`,
      { x: 0.5, y: etaLabel ? 0.72 : 0.5 },
      null,
      draggableDriverPin && onDriverLocationDragEnd ? onDriverLocationDragEnd : null
    );
  }, [
    ready,
    driverLocation,
    showDriverPin,
    draggableDriverPin,
    onDriverLocationDragEnd,
    etaLabel,
    vehicleType,
    navigationMode,
    navigationBearingDeg,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    const maps = mapsApiRef.current;
    if (!ready || !map || !maps) return;

    if (userOverlayRef.current) {
      userOverlayRef.current.setMap(null);
      userOverlayRef.current = null;
    }
    if (
      !showUserPin ||
      !Array.isArray(userLocation) ||
      userLocation[0] == null ||
      userLocation[1] == null
    ) {
      return;
    }

    userOverlayRef.current = createHtmlOverlay(
      maps,
      map,
      userLocation,
      `<div style="display:flex;flex-direction:column;align-items:center;">
        <div style="background:#2563eb;color:#fff;font-size:10px;font-weight:700;padding:2px 6px;border-radius:9999px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.3);margin-bottom:3px;">${userPinLabel}</div>
        <div style="width:14px;height:14px;border-radius:50%;background:#2563eb;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>
      </div>`,
      { x: 0.5, y: 0.82 },
      onUserPinClick ? () => onUserPinClick(userLocation) : null,
      draggableUserPin && onUserLocationDragEnd ? onUserLocationDragEnd : null
    );
  }, [ready, userLocation, showUserPin, draggableUserPin, onUserLocationDragEnd, userPinLabel, onUserPinClick]);

  // Render nearby online Drivers' 3D vehicles on the User's map before a specific driver confirms the ride
  useEffect(() => {
    const map = mapRef.current;
    const maps = mapsApiRef.current;
    if (!ready || !map || !maps) return;

    const overlayMap = nearbyDriverOverlaysRef.current;
    if (showDriverPin || !Array.isArray(nearbyDrivers) || nearbyDrivers.length === 0) {
      overlayMap.forEach((entry) => entry.overlay.setMap(null));
      overlayMap.clear();
      return;
    }

    const activeIds = new Set();
    for (const d of nearbyDrivers) {
      if (!d?._id || d.ltd == null || d.lng == null) continue;
      const id = String(d._id);
      activeIds.add(id);
      const pos = [Number(d.ltd), Number(d.lng)];
      const vType = String(d.vehicleType || "car").toLowerCase();
      const imgSrc = vehicleImage[vType] || "/car-pin.png";

      const existing = overlayMap.get(id);
      if (existing && existing.vType === vType) {
        existing.overlay.updatePosition(pos);
      } else {
        if (existing) existing.overlay.setMap(null);
        const overlay = createHtmlOverlay(
          maps,
          map,
          pos,
          `<div style="display:flex;flex-direction:column;align-items:center;pointer-events:none;">
            <img src="${imgSrc}" style="width:38px;height:38px;object-fit:contain;filter:drop-shadow(0 4px 5px rgba(0,0,0,0.4));" />
          </div>`,
          { x: 0.5, y: 0.5 }
        );
        overlayMap.set(id, { overlay, vType });
      }
    }

    for (const [id, entry] of overlayMap.entries()) {
      if (!activeIds.has(id)) {
        entry.overlay.setMap(null);
        overlayMap.delete(id);
      }
    }
  }, [ready, nearbyDrivers, showDriverPin]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full z-0" />
      {navigationMode && userPannedInNav && (
        <button
          type="button"
          onClick={() => {
            setUserPannedInNav(false);
            if (
              mapRef.current &&
              Array.isArray(driverLocation) &&
              driverLocation[0] != null &&
              driverLocation[1] != null
            ) {
              mapRef.current.panTo({ lat: driverLocation[0], lng: driverLocation[1] });
              mapRef.current.setZoom(18);
              if (typeof mapRef.current.setTilt === "function") {
                mapRef.current.setTilt(45);
              }
            }
          }}
          className="absolute bottom-44 right-3 z-20 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-3.5 py-2 rounded-full shadow-lg cursor-pointer"
        >
          Re-center Street View
        </button>
      )}
    </div>
  );
}

function LeafletRideMap({
  center,
  routeCoords = [],
  driverLocation = null,
  showDriverPin = false,
  userLocation = null,
  showUserPin = false,
  userPinLabel = "Rider",
  onUserPinClick = null,
  etaLabel = "",
  vehicleType = "car",
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const routeLayerRef = useRef(null);
  const carMarkerRef = useRef(null);
  const userMarkerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter =
      Array.isArray(center) && center[0] != null && center[1] != null
        ? center
        : [6.5244, 3.3792];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 15,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || routeCoords.length > 0) return;
    if (Array.isArray(center) && center[0] != null && center[1] != null) {
      map.setView(center, 15, { animate: true });
    }
  }, [center, routeCoords.length]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (routeLayerRef.current) {
      routeLayerRef.current.remove();
      routeLayerRef.current = null;
    }

    if (!Array.isArray(routeCoords) || routeCoords.length < 2) {
      lastFittedRouteKeyRef.current = "";
      return;
    }

    const pickupIcon = createLeafletPin(
      `<div style="width:18px;height:18px;border-radius:50%;background:#16a34a;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4)"></div>`,
      [18, 18]
    );
    const destinationIcon = createLeafletPin(
      `<div style="width:18px;height:18px;border-radius:50%;background:#dc2626;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4)"></div>`,
      [18, 18]
    );

    const group = L.layerGroup().addTo(map);
    const polyline = L.polyline(routeCoords, {
      color: "#111827",
      weight: 5,
      opacity: 0.85,
    }).addTo(group);

    L.marker(routeCoords[0], { icon: pickupIcon }).addTo(group);
    L.marker(routeCoords[routeCoords.length - 1], { icon: destinationIcon }).addTo(group);

    routeLayerRef.current = group;
    map.fitBounds(polyline.getBounds(), { padding: [48, 48] });
  }, [routeCoords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (
      !showDriverPin ||
      !Array.isArray(driverLocation) ||
      driverLocation[0] == null ||
      driverLocation[1] == null
    ) {
      if (carMarkerRef.current) {
        carMarkerRef.current.remove();
        carMarkerRef.current = null;
      }
      return;
    }

    const imgSrc = vehicleImage[vehicleType] || "/car-pin.png";
    const bubbleHtml = etaLabel
      ? `<div style="position:relative;background:#111827;color:#fff;font-size:11px;font-weight:700;padding:3px 8px;border-radius:9999px;white-space:nowrap;box-shadow:0 3px 8px rgba(0,0,0,0.35);margin-bottom:4px;">
          ${etaLabel}
          <div style="position:absolute;left:50%;bottom:-5px;transform:translateX(-50%);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:5px solid #111827;"></div>
        </div>`
      : "";

    const carIcon = L.divIcon({
      className: "ieride-custom-pin",
      html: `<div style="display:flex;flex-direction:column;align-items:center;pointer-events:none;">
        ${bubbleHtml}
        <img src="${imgSrc}" style="width:44px;height:44px;object-fit:contain;filter:drop-shadow(0 5px 6px rgba(0,0,0,0.45));" />
      </div>`,
      iconSize: [70, etaLabel ? 72 : 44],
      iconAnchor: [35, etaLabel ? 52 : 22],
    });

    if (!carMarkerRef.current) {
      carMarkerRef.current = L.marker(driverLocation, { icon: carIcon }).addTo(map);
    } else {
      carMarkerRef.current.setIcon(carIcon);
      carMarkerRef.current.setLatLng(driverLocation);
    }
  }, [driverLocation, showDriverPin, etaLabel, vehicleType]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (
      !showUserPin ||
      !Array.isArray(userLocation) ||
      userLocation[0] == null ||
      userLocation[1] == null
    ) {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      return;
    }

    const userIcon = L.divIcon({
      className: "ieride-custom-pin",
      html: `<div style="display:flex;flex-direction:column;align-items:center;${onUserPinClick ? "cursor:pointer;" : "pointer-events:none;"}">
        <div style="background:#2563eb;color:#fff;font-size:10px;font-weight:700;padding:2px 6px;border-radius:9999px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.3);margin-bottom:3px;">${userPinLabel}</div>
        <div style="width:14px;height:14px;border-radius:50%;background:#2563eb;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>
      </div>`,
      iconSize: [52, 38],
      iconAnchor: [26, 31],
    });

    if (!userMarkerRef.current) {
      userMarkerRef.current = L.marker(userLocation, { icon: userIcon }).addTo(map);
    } else {
      userMarkerRef.current.setIcon(userIcon);
      userMarkerRef.current.setLatLng(userLocation);
    }

    userMarkerRef.current.off("click");
    if (onUserPinClick) {
      userMarkerRef.current.on("click", () => onUserPinClick(userLocation));
    }
  }, [userLocation, showUserPin, userPinLabel, onUserPinClick]);

  return <div ref={containerRef} className="w-full h-full z-0" />;
}

function RideMap(props) {
  const [mapError, setMapError] = useState(false);
  if (mapError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-100 text-zinc-600 p-6 text-center">
        <p className="text-sm font-semibold text-zinc-800">Google Maps could not load</p>
        <p className="text-xs text-zinc-500 mt-1">
          Verify GOOGLE_MAPS_API and Maps JavaScript API billing in Google Cloud Console.
        </p>
      </div>
    );
  }

  const hasValidCenter =
    Array.isArray(props.center) && props.center[0] != null && props.center[1] != null;
  const hasRoute = Array.isArray(props.routeCoords) && props.routeCoords.length > 0;
  const hasDriver =
    Array.isArray(props.driverLocation) &&
    props.driverLocation[0] != null &&
    props.driverLocation[1] != null;

  if (!hasValidCenter && !hasRoute && !hasDriver) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-50 text-zinc-700 p-6 text-center">
        <div className="w-8 h-8 rounded-full border-3 border-zinc-300 border-t-blue-600 animate-spin mb-3" />
        <p className="text-sm font-semibold text-zinc-800">Pinpointing your GPS location...</p>
        <p className="text-xs text-zinc-500 mt-1">Locking onto your exact position</p>
      </div>
    );
  }

  return <GoogleRideMap {...props} onFallback={() => setMapError(true)} />;
}

export default RideMap;
