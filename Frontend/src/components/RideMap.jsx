import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const BUILD_GOOGLE_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API;
const hasBuildGoogleKey = Boolean(BUILD_GOOGLE_API_KEY && !BUILD_GOOGLE_API_KEY.startsWith("<"));
const MAP_PROVIDER = String(import.meta.env.VITE_MAP_PROVIDER || "").trim().toLowerCase();
const VECTOR_MAP_STYLE = "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";

let googleLoaderPromise = null;
function loadGoogleMapsSdk(apiKey) {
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

function createHtmlOverlay(maps, map, position, html, anchor = { x: 0.5, y: 0.5 }, onClick = null) {
  class HtmlOverlay extends maps.OverlayView {
    constructor() {
      super();
      this.position = position;
      this.div = null;
    }
    onAdd() {
      const div = document.createElement("div");
      div.style.position = "absolute";
      div.style.transform = `translate(${-anchor.x * 100}%, ${-anchor.y * 100}%)`;
      div.innerHTML = html;
      if (onClick) {
        div.style.cursor = "pointer";
        div.addEventListener("click", (e) => {
          e.stopPropagation();
          onClick();
        });
      } else {
        div.style.pointerEvents = "none";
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
      if (this.div?.parentNode) {
        this.div.parentNode.removeChild(this.div);
      }
      this.div = null;
    }
    updatePosition(pos) {
      this.position = pos;
      this.draw();
    }
  }
  const overlay = new HtmlOverlay();
  overlay.setMap(map);
  return overlay;
}

const vehicleImage = {
  car: "/car.png",
  bus: "/bus.png",
  auto: "/auto.webp",
  bike: "/bike.webp",
};

function buildBubbleHtml(etaLabel) {
  return etaLabel
    ? `<div style="position:relative;background:#111827;color:#fff;font-size:11px;font-weight:700;padding:3px 8px;border-radius:9999px;white-space:nowrap;box-shadow:0 3px 8px rgba(0,0,0,0.35);margin-bottom:4px;">
        ${etaLabel}
        <div style="position:absolute;left:50%;bottom:-5px;transform:translateX(-50%);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:5px solid #111827;"></div>
      </div>`
    : "";
}

function GoogleRideMap({
  apiKey,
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
  onFallback,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const mapsApiRef = useRef(null);
  const routePolylineRef = useRef(null);
  const pickupOverlayRef = useRef(null);
  const destOverlayRef = useRef(null);
  const carOverlayRef = useRef(null);
  const userOverlayRef = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const prevAuthFailure = window.gm_authFailure;
    window.gm_authFailure = () => {
      if (!cancelled && onFallback) onFallback();
      if (typeof prevAuthFailure === "function") prevAuthFailure();
    };

    loadGoogleMapsSdk(apiKey)
      .then((maps) => {
        if (cancelled || !containerRef.current || mapRef.current) return;
        mapsApiRef.current = maps;
        const initialCenter =
          Array.isArray(center) && center[0] != null && center[1] != null
            ? { lat: center[0], lng: center[1] }
            : { lat: 4.8067, lng: 7.0378 };

        mapRef.current = new maps.Map(containerRef.current, {
          center: initialCenter,
          zoom: 15,
          disableDefaultUI: true,
          gestureHandling: "greedy",
          clickableIcons: false,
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
    if (!ready || !map || routeCoords.length > 0) return;
    if (Array.isArray(center) && center[0] != null && center[1] != null) {
      map.panTo({ lat: center[0], lng: center[1] });
    }
  }, [ready, center, routeCoords.length]);

  useEffect(() => {
    const map = mapRef.current;
    const maps = mapsApiRef.current;
    if (!ready || !map || !maps) return;

    if (routePolylineRef.current) {
      routePolylineRef.current.setMap(null);
      routePolylineRef.current = null;
    }
    if (pickupOverlayRef.current) {
      pickupOverlayRef.current.setMap(null);
      pickupOverlayRef.current = null;
    }
    if (destOverlayRef.current) {
      destOverlayRef.current.setMap(null);
      destOverlayRef.current = null;
    }

    if (!Array.isArray(routeCoords) || routeCoords.length < 2) return;

    const path = routeCoords.map(([lat, lng]) => ({ lat, lng }));
    const polyline = new maps.Polyline({
      path,
      geodesic: true,
      strokeColor: "#111827",
      strokeOpacity: 0.9,
      strokeWeight: 5,
    });
    polyline.setMap(map);
    routePolylineRef.current = polyline;

    pickupOverlayRef.current = createHtmlOverlay(
      maps,
      map,
      routeCoords[0],
      `<div style="width:18px;height:18px;border-radius:50%;background:#16a34a;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4)"></div>`
    );
    destOverlayRef.current = createHtmlOverlay(
      maps,
      map,
      routeCoords[routeCoords.length - 1],
      `<div style="width:18px;height:18px;border-radius:50%;background:#dc2626;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4)"></div>`
    );

    const bounds = new maps.LatLngBounds();
    path.forEach((pt) => bounds.extend(pt));
    map.fitBounds(bounds, 56);
  }, [ready, routeCoords]);

  useEffect(() => {
    const map = mapRef.current;
    const maps = mapsApiRef.current;
    if (!ready || !map || !maps) return;

    if (carOverlayRef.current) {
      carOverlayRef.current.setMap(null);
      carOverlayRef.current = null;
    }
    if (
      !showDriverPin ||
      !Array.isArray(driverLocation) ||
      driverLocation[0] == null ||
      driverLocation[1] == null
    ) {
      return;
    }

    const imgSrc = vehicleImage[vehicleType] || "/car.png";
    carOverlayRef.current = createHtmlOverlay(
      maps,
      map,
      driverLocation,
      `<div style="display:flex;flex-direction:column;align-items:center;">
        ${buildBubbleHtml(etaLabel)}
        <img src="${imgSrc}" style="width:44px;height:44px;object-fit:contain;filter:drop-shadow(0 5px 6px rgba(0,0,0,0.45));" />
      </div>`,
      { x: 0.5, y: etaLabel ? 0.72 : 0.5 }
    );
  }, [ready, driverLocation, showDriverPin, etaLabel, vehicleType]);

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
      onUserPinClick ? () => onUserPinClick(userLocation) : null
    );
  }, [ready, userLocation, showUserPin, userPinLabel, onUserPinClick]);

  return <div ref={containerRef} className="w-full h-full z-0" />;
}

function MapLibreRideMap({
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
  const pickupMarkerRef = useRef(null);
  const destMarkerRef = useRef(null);
  const carMarkerRef = useRef(null);
  const userMarkerRef = useRef(null);
  const [styleReady, setStyleReady] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter =
      Array.isArray(center) && center[0] != null && center[1] != null
        ? [center[1], center[0]]
        : [7.0378, 4.8067];

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: VECTOR_MAP_STYLE,
      center: initialCenter,
      zoom: 15,
      attributionControl: false,
    });

    let styleLoaded = false;
    let switchedToOsm = false;
    const switchToOsmRaster = () => {
      if (switchedToOsm || !mapRef.current) return;
      switchedToOsm = true;
      map.setStyle({
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
          },
        },
        layers: [{ id: "osm", type: "raster", source: "osm" }],
      });
    };

    const fallbackTimer = setTimeout(() => {
      if (!styleLoaded) switchToOsmRaster();
    }, 6000);

    map.on("error", (e) => {
      if (e?.sourceId && e.sourceId !== "ieride-route") {
        switchToOsmRaster();
      }
    });

    map.on("load", () => {
      styleLoaded = true;
      clearTimeout(fallbackTimer);
      map.resize();
      setStyleReady(true);
    });

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(containerRef.current);

    mapRef.current = map;
    return () => {
      clearTimeout(fallbackTimer);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      setStyleReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || routeCoords.length > 0) return;
    if (Array.isArray(center) && center[0] != null && center[1] != null) {
      map.easeTo({
        center: [center[1], center[0]],
        zoom: Math.max(map.getZoom(), 15),
        duration: 400,
      });
    }
  }, [center, routeCoords.length]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;

    if (map.getLayer("ieride-route-line")) map.removeLayer("ieride-route-line");
    if (map.getSource("ieride-route")) map.removeSource("ieride-route");
    if (pickupMarkerRef.current) {
      pickupMarkerRef.current.remove();
      pickupMarkerRef.current = null;
    }
    if (destMarkerRef.current) {
      destMarkerRef.current.remove();
      destMarkerRef.current = null;
    }

    if (!Array.isArray(routeCoords) || routeCoords.length < 2) return;

    const geojsonCoords = routeCoords.map(([lat, lng]) => [lng, lat]);
    map.addSource("ieride-route", {
      type: "geojson",
      data: {
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: geojsonCoords,
        },
      },
    });
    map.addLayer({
      id: "ieride-route-line",
      type: "line",
      source: "ieride-route",
      layout: {
        "line-join": "round",
        "line-cap": "round",
      },
      paint: {
        "line-color": "#111827",
        "line-width": 5,
        "line-opacity": 0.9,
      },
    });

    const pickupEl = document.createElement("div");
    pickupEl.innerHTML = `<div style="width:18px;height:18px;border-radius:50%;background:#16a34a;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4)"></div>`;
    pickupMarkerRef.current = new maplibregl.Marker({ element: pickupEl, anchor: "center" })
      .setLngLat(geojsonCoords[0])
      .addTo(map);

    const destEl = document.createElement("div");
    destEl.innerHTML = `<div style="width:18px;height:18px;border-radius:50%;background:#dc2626;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4)"></div>`;
    destMarkerRef.current = new maplibregl.Marker({ element: destEl, anchor: "center" })
      .setLngLat(geojsonCoords[geojsonCoords.length - 1])
      .addTo(map);

    const bounds = geojsonCoords.reduce(
      (b, coord) => b.extend(coord),
      new maplibregl.LngLatBounds(geojsonCoords[0], geojsonCoords[0])
    );
    map.fitBounds(bounds, { padding: 56, duration: 500 });
  }, [styleReady, routeCoords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (carMarkerRef.current) {
      carMarkerRef.current.remove();
      carMarkerRef.current = null;
    }

    if (
      !showDriverPin ||
      !Array.isArray(driverLocation) ||
      driverLocation[0] == null ||
      driverLocation[1] == null
    ) {
      return;
    }

    const imgSrc = vehicleImage[vehicleType] || "/car.png";
    const el = document.createElement("div");
    el.style.pointerEvents = "none";
    el.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;">
      ${buildBubbleHtml(etaLabel)}
      <img src="${imgSrc}" style="width:44px;height:44px;object-fit:contain;filter:drop-shadow(0 5px 6px rgba(0,0,0,0.45));" />
    </div>`;

    carMarkerRef.current = new maplibregl.Marker({
      element: el,
      anchor: etaLabel ? "bottom" : "center",
    })
      .setLngLat([driverLocation[1], driverLocation[0]])
      .addTo(map);
  }, [driverLocation, showDriverPin, etaLabel, vehicleType]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (
      !showUserPin ||
      !Array.isArray(userLocation) ||
      userLocation[0] == null ||
      userLocation[1] == null
    ) {
      return;
    }

    const el = document.createElement("div");
    el.style.cursor = onUserPinClick ? "pointer" : "default";
    el.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;">
      <div style="background:#2563eb;color:#fff;font-size:10px;font-weight:700;padding:2px 6px;border-radius:9999px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.3);margin-bottom:3px;">${userPinLabel}</div>
      <div style="width:14px;height:14px;border-radius:50%;background:#2563eb;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>
    </div>`;

    if (onUserPinClick) {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onUserPinClick(userLocation);
      });
    }

    userMarkerRef.current = new maplibregl.Marker({ element: el, anchor: "bottom" })
      .setLngLat([userLocation[1], userLocation[0]])
      .addTo(map);
  }, [userLocation, showUserPin, userPinLabel, onUserPinClick]);

  return <div ref={containerRef} className="w-full h-full z-0" />;
}

function RideMap(props) {
  const forceMapLibre = MAP_PROVIDER === "maplibre";
  const [apiKey, setApiKey] = useState(hasBuildGoogleKey ? BUILD_GOOGLE_API_KEY : "");
  const [checkedRuntime, setCheckedRuntime] = useState(hasBuildGoogleKey || forceMapLibre);
  const [useMapLibre, setUseMapLibre] = useState(forceMapLibre);

  useEffect(() => {
    if (forceMapLibre || hasBuildGoogleKey) return;
    let cancelled = false;
    fetch(`${import.meta.env.VITE_SERVER_URL || ""}/map/config`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.googleMapsApiKey) {
          setApiKey(data.googleMapsApiKey);
        } else {
          setUseMapLibre(true);
        }
        setCheckedRuntime(true);
      })
      .catch(() => {
        if (!cancelled) {
          setUseMapLibre(true);
          setCheckedRuntime(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [forceMapLibre]);

  if (useMapLibre || !checkedRuntime || !apiKey) {
    return <MapLibreRideMap {...props} />;
  }
  return <GoogleRideMap {...props} apiKey={apiKey} onFallback={() => setUseMapLibre(true)} />;
}

export default RideMap;
