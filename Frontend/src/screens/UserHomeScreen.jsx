import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { LocateFixed, Search } from "lucide-react";
import { useUser } from "../contexts/UserContext";
import map from "/map.png";
import {
  Alert,
  Button,
  LocationSuggestions,
  RateDriverModal,
  SelectPayment,
  SelectRider,
  SelectVehicle,
  RideDetails,
  RideMap,
  Sidebar,
} from "../components";
import { useAlert } from "../hooks/useAlert";
import axios from "axios";
import debounce from "lodash.debounce";
import { SocketDataContext } from "../contexts/SocketContext";
import Console from "../utils/console";
import {
  getEtaInfo,
  getLastAccurateGps,
  isCoarseIpFix,
  saveAccurateGps,
} from "../utils/geo";
import NavigationHud from "../components/NavigationHud";
import {
  computeLiveNavigationState,
  fetchUpdatedRoute,
  refineRouteWithGoogleDirections,
  shouldAcceptCoPrimaryFix,
} from "../utils/navigation";
import {
  buildPaystackCallbackUrl,
  consumePaystackRedirectReference,
  openPaystackCheckout,
  verifyPaystackReference,
} from "../utils/paystack";

function UserHomeScreen() {
  const token = localStorage.getItem("token"); // this token is in use
  const { socket } = useContext(SocketDataContext);
  const { user } = useUser();
  const [messages, setMessages] = useState(
    JSON.parse(localStorage.getItem("messages")) || []
  );
  const [loading, setLoading] = useState(false);
  const [locatingPickup, setLocatingPickup] = useState(false);
  const [selectedInput, setSelectedInput] = useState("pickup");
  const [locationSuggestion, setLocationSuggestion] = useState([]);
  const cachedInitialGps = getLastAccurateGps();
  const [mapCenter, setMapCenter] = useState(() =>
    cachedInitialGps ? [cachedInitialGps.lat, cachedInitialGps.lng] : null
  );
  const [geoContext, setGeoContext] = useState({
    lat: cachedInitialGps?.lat ?? null,
    lng: cachedInitialGps?.lng ?? null,
    countryCode: "",
    state: "",
    city: "",
  });
  const [routeCoords, setRouteCoords] = useState([]);
  const [destCoords, setDestCoords] = useState(null);
  const routeCoordsRef = useRef([]);
  routeCoordsRef.current = routeCoords;
  const [routeMeta, setRouteMeta] = useState({
    steps: [],
    distanceMeters: 0,
    durationSeconds: 0,
  });
  const [driverLocation, setDriverLocation] = useState(null);
  const driverLocationRef = useRef(null);
  driverLocationRef.current = driverLocation;
  const vehicleFixMetaRef = useRef({ ts: 0, accuracy: Infinity });
  const confirmedRideRef = useRef(null);
  const pickupCoordsRef = useRef(null);
  const [nearbyDrivers, setNearbyDrivers] = useState([]);
  const [rideStarted, setRideStarted] = useState(false);
  const rideStartedRef = useRef(false);
  rideStartedRef.current = rideStarted;
  const [currency, setCurrency] = useState({ code: "NGN", symbol: "₦" });
  const [ratingModal, setRatingModal] = useState({ open: false, rideId: null, captainName: "" });
  const [ratingLoading, setRatingLoading] = useState(false);
  const { alert, showAlert, hideAlert } = useAlert();
  const [rideCreated, setRideCreated] = useState(false);

  // Ride details
  const [pickupLocation, setPickupLocation] = useState(() => cachedInitialGps?.address || "");
  const [pickupCoords, setPickupCoords] = useState(() =>
    cachedInitialGps ? [cachedInitialGps.lat, cachedInitialGps.lng] : null
  );
  pickupCoordsRef.current = pickupCoords;
  const [manualPickupPin, setManualPickupPin] = useState(false);
  const manualPickupPinRef = useRef(false);
  const bestAccuracyRef = useRef(Infinity);
  const initialWatchRef = useRef(null);
  const coarseTimerRef = useRef(null);
  const locationReqIdRef = useRef(0);
  const [destinationLocation, setDestinationLocation] = useState("");
  const [selectedVehicle, setSelectedVehicle] = useState("car");
  const [bookingFor, setBookingFor] = useState("self");
  const bookingForRef = useRef("self");
  bookingForRef.current = bookingFor;
  const [passengerName, setPassengerName] = useState("");
  const [passengerPhone, setPassengerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [fare, setFare] = useState({
    auto: 0,
    car: 0,
    bike: 0,
    bus: 0,
  });
  const [offeredFare, setOfferedFare] = useState("");
  const [userOfferDelta, setUserOfferDelta] = useState(0);
  const [userOfferExpiresAt, setUserOfferExpiresAt] = useState(null);
  const [activeRideId, setActiveRideId] = useState(null);
  const [driverBids, setDriverBids] = useState([]);
  const [confirmedRideData, setConfirmedRideData] = useState(null);
  confirmedRideRef.current = confirmedRideData;
  const rideTimeout = useRef(null);

  // Panels
  const [showFindTripPanel, setShowFindTripPanel] = useState(true);
  const [findTripCollapsed, setFindTripCollapsed] = useState(true);
  const [showSelectVehiclePanel, setShowSelectVehiclePanel] = useState(false);
  const [showSelectRiderPanel, setShowSelectRiderPanel] = useState(false);
  const [showSelectPaymentPanel, setShowSelectPaymentPanel] = useState(false);
  const [showRideDetailsPanel, setShowRideDetailsPanel] = useState(false);

  const handleLocationChange = useCallback(
    debounce(async (inputValue, token, ctx) => {
      if (inputValue.length >= 3) {
        try {
          const params = new URLSearchParams({ input: inputValue });
          if (ctx?.lat != null && ctx?.lng != null) {
            params.set("lat", String(ctx.lat));
            params.set("lng", String(ctx.lng));
          }
          if (ctx?.countryCode) params.set("countryCode", ctx.countryCode);
          if (ctx?.state) params.set("state", ctx.state);
          if (ctx?.city) params.set("city", ctx.city);

          const response = await axios.get(
            `${import.meta.env.VITE_SERVER_URL}/map/get-suggestions?${params.toString()}`,
            {
              headers: {
                token: token,
              },
            }
          );
          Console.log(response.data);
          setLocationSuggestion(response.data);
        } catch (error) {
          Console.error(error);
        }
      }
    }, 700),
    []
  );

  const onChangeHandler = (e) => {
    setSelectedInput(e.target.id);
    const value = e.target.value;
    if (e.target.id == "pickup") {
      setPickupLocation(value);
      setPickupCoords(null);
    } else if (e.target.id == "destination") {
      setDestinationLocation(value);
    }

    if (routeCoords.length > 0) {
      setRouteCoords([]);
    }

    handleLocationChange(value, token, geoContext);

    if (e.target.value.length < 3) {
      setLocationSuggestion([]);
    }
  };

  const getDistanceAndFare = async (pickupLocation, destinationLocation) => {
    Console.log(pickupLocation, destinationLocation);
    try {
      setLoading(true);
      const [fareRes, routeRes] = await Promise.all([
        axios.get(
          `${import.meta.env.VITE_SERVER_URL}/ride/get-fare?pickup=${encodeURIComponent(
            pickupLocation
          )}&destination=${encodeURIComponent(destinationLocation)}`,
          {
            headers: {
              token: token,
            },
          }
        ),
        axios
          .get(
            `${import.meta.env.VITE_SERVER_URL}/map/get-route?pickup=${encodeURIComponent(
              pickupLocation
            )}&destination=${encodeURIComponent(destinationLocation)}${
              pickupCoords ? `&pickupLat=${pickupCoords[0]}&pickupLng=${pickupCoords[1]}` : ""
            }`
          )
          .catch(() => null),
      ]);
      Console.log(fareRes);
      setFare(fareRes.data.fare);
      setOfferedFare("");
      if (fareRes.data.currency) {
        setCurrency(fareRes.data.currency);
      }
      if (routeRes?.data?.coordinates) {
        setRouteCoords(routeRes.data.coordinates);
        setRouteMeta({
          steps: Array.isArray(routeRes.data.steps) ? routeRes.data.steps : [],
          distanceMeters: Number(routeRes.data.distanceMeters || 0),
          durationSeconds: Number(routeRes.data.durationSeconds || 0),
        });
      }

      setShowFindTripPanel(false);
      setShowSelectVehiclePanel(true);
      setLocationSuggestion([]);
      setLoading(false);
    } catch (error) {
      Console.log(error);
      setLoading(false);
      showAlert(
        "Location Not Found",
        error.response?.data?.message || "Could not find that address. Try selecting a suggestion or adding your city.",
        "failure"
      );
    }
  };

  const createRide = async () => {
    const bidAmount = Number(offeredFare);
    if (!bidAmount || bidAmount <= 0) {
      showAlert("Enter Your Offer", "Please enter the amount you wish to pay for this ride.", "failure");
      return;
    }
    try {
      setLoading(true);
      const response = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/ride/create`,
        {
          pickup: pickupLocation,
          destination: destinationLocation,
          vehicleType: selectedVehicle,
          offeredFare: bidAmount,
          paymentMethod,
          pickupLat: pickupCoords?.[0] ?? null,
          pickupLng: pickupCoords?.[1] ?? null,
          bookingFor,
          passengerName: bookingFor === "other" ? passengerName : "",
          passengerPhone: bookingFor === "other" ? passengerPhone : "",
        },
        {
          headers: {
            token: token,
          },
        }
      );
      Console.log(response);
      setActiveRideId(response.data._id);
      setDriverBids([]);
      setOfferedFare(response.data.fare || bidAmount);
      setUserOfferExpiresAt(Date.now() + 40000);
      const rideData = {
        pickup: pickupLocation,
        destination: destinationLocation,
        vehicleType: selectedVehicle,
        fare: fare,
        confirmedRideData: confirmedRideData,
        _id: response.data._id,
      };
      localStorage.setItem("rideDetails", JSON.stringify(rideData));
      setLoading(false);
      setRideCreated(true);
    } catch (error) {
      Console.log(error);
      setLoading(false);
      showAlert(
        "Location Not Found",
        error.response?.data?.message || "Could not find that address. Try selecting a suggestion or adding your city.",
        "failure"
      );
    }
  };

  const updateUserBid = async (newFare) => {
    if (!activeRideId || !Number(newFare)) return;
    try {
      const prevFare = Number(offeredFare || 0);
      const res = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/ride/update-bid`,
        { rideId: activeRideId, fare: Number(newFare) },
        { headers: { token } }
      );
      const nextFare = Number(res.data.fare);
      setOfferedFare(nextFare);
      setUserOfferDelta(nextFare - prevFare);
      setUserOfferExpiresAt(Date.now() + 40000);
    } catch (err) {
      showAlert("Error", err.response?.data?.message || "Could not update offer", "failure");
    }
  };

  const acceptDriverBid = async (captainId) => {
    if (!activeRideId) return;
    try {
      setLoading(true);
      const res = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/ride/accept-bid`,
        { rideId: activeRideId, captainId },
        { headers: { token } }
      );
      clearTimeout(rideTimeout.current);
      setConfirmedRideData(res.data);
      const coords = res.data?.captain?.location?.coordinates;
      if (Array.isArray(coords) && coords.length === 2 && (coords[0] !== 0 || coords[1] !== 0)) {
        setDriverLocation([coords[1], coords[0]]);
      }
      setDriverBids([]);
    } catch (err) {
      showAlert("Error", err.response?.data?.message || "Could not accept offer", "failure");
    } finally {
      setLoading(false);
    }
  };

  const declineDriverBid = (captainId) => {
    setDriverBids((prev) => prev.filter((b) => b.captainId !== captainId));
  };

  const [payingOnline, setPayingOnline] = useState(false);

  const markRidePaidOnline = (rideId, reference) => {
    setConfirmedRideData((prev) =>
      prev && String(prev._id) === String(rideId)
        ? { ...prev, paymentStatus: "paid_online", paymentMethod: "Card", paymentID: reference || prev.paymentID }
        : prev
    );
  };

  const payRideOnline = async () => {
    const rideId = confirmedRideData?._id;
    if (!rideId) return;
    try {
      setPayingOnline(true);
      const initRes = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/payment/ride/initialize`,
        { rideId, callbackUrl: buildPaystackCallbackUrl() },
        { headers: { token } }
      );
      if (initRes.data?.alreadyPaid) {
        markRidePaidOnline(rideId, initRes.data.reference);
        showAlert("Already Paid", "This ride has already been paid online.", "success");
        return;
      }
      const checkout = initRes.data || {};
      const { reference } = await openPaystackCheckout({
        accessCode: checkout.accessCode,
        authorizationUrl: checkout.authorizationUrl,
        reference: checkout.reference,
      });
      await verifyPaystackReference(reference);
      markRidePaidOnline(rideId, reference);
      const fxNote =
        checkout.chargedCurrency && checkout.chargedCurrency !== checkout.originalCurrency
          ? ` Charged ${checkout.chargedCurrency} ${Number(checkout.chargedAmount).toLocaleString()} at the live exchange rate.`
          : "";
      showAlert("Payment Successful", `Your ride has been paid online via Paystack.${fxNote}`, "success");
    } catch (err) {
      if (err?.cancelled) {
        showAlert("Payment Cancelled", "Paystack checkout was closed before payment.", "info");
      } else {
        showAlert("Payment Failed", err.response?.data?.message || err.message || "Could not complete payment.", "failure");
      }
    } finally {
      setPayingOnline(false);
    }
  };

  // Verify Paystack redirect returns (used when inline popup is unavailable, e.g. inside the mobile/desktop apps)
  useEffect(() => {
    const ref = consumePaystackRedirectReference();
    if (!ref) return;
    verifyPaystackReference(ref)
      .then((res) => {
        const rideId = res?.ride?._id;
        if (rideId) markRidePaidOnline(rideId, ref);
        showAlert("Payment Confirmed", "Your Paystack payment was verified successfully.", "success");
      })
      .catch((err) =>
        showAlert("Verification Failed", err.response?.data?.message || "Could not verify payment.", "failure")
      );
  }, []);

  // Live payment confirmation (e.g. from Paystack webhook) for the active ride
  useEffect(() => {
    const onPaymentUpdated = ({ rideId, paymentStatus, paymentID }) => {
      if (paymentStatus === "paid_online") markRidePaidOnline(rideId, paymentID);
    };
    socket.on("ride-payment-updated", onPaymentUpdated);
    return () => socket.off("ride-payment-updated", onPaymentUpdated);
  }, []);

  const cancelRide = async () => {
    const rideDetails = JSON.parse(localStorage.getItem("rideDetails"));
    const rideId =
      activeRideId ||
      confirmedRideData?._id ||
      rideDetails?._id ||
      rideDetails?.confirmedRideData?._id;
    if (!rideId) {
      setShowRideDetailsPanel(false);
      setShowSelectVehiclePanel(false);
      setShowFindTripPanel(true);
      setDefaults();
      return;
    }
    try {
      setLoading(true);
      await axios.get(
        `${import.meta.env.VITE_SERVER_URL}/ride/cancel?rideId=${rideId}`,
        {
          headers: {
            token: token,
          },
        }
      );
      setLoading(false);
      updateLocation();
      setShowRideDetailsPanel(false);
      setShowSelectVehiclePanel(false);
      setShowFindTripPanel(true);
      setDefaults();
      localStorage.removeItem("rideDetails");
      localStorage.removeItem("panelDetails");
      localStorage.removeItem("messages");
      localStorage.removeItem("showPanel");
      localStorage.removeItem("showBtn");
    } catch (error) {
      Console.log(error);
      setLoading(false);
      showAlert(
        "Location Not Found",
        error.response?.data?.message || "Could not find that address. Try selecting a suggestion or adding your city.",
        "failure"
      );
    }
  };
  // Set ride details to default values
  const setDefaults = () => {
    setPickupLocation("");
    setPickupCoords(null);
    setManualPickupPin(false);
    manualPickupPinRef.current = false;
    setDestinationLocation("");
    setSelectedVehicle("car");
    setFare({
      auto: 0,
      car: 0,
      bike: 0,
      bus: 0,
    });
    setOfferedFare("");
    setUserOfferDelta(0);
    setUserOfferExpiresAt(null);
    setActiveRideId(null);
    setDriverBids([]);
    setConfirmedRideData(null);
    setRideCreated(false);
    setRideStarted(false);
    setDriverLocation(null);
    setRouteCoords([]);
    setRouteMeta({ steps: [], distanceMeters: 0, durationSeconds: 0 });
  };

  const clearInitialGpsWatch = () => {
    if (initialWatchRef.current != null && navigator.geolocation) {
      navigator.geolocation.clearWatch(initialWatchRef.current);
      initialWatchRef.current = null;
    }
    if (coarseTimerRef.current != null) {
      clearTimeout(coarseTimerRef.current);
      coarseTimerRef.current = null;
    }
  };

  // Pinpoint Rider GPS on sign-in/load/refresh & GPS snap: discards coarse IP centroids (e.g. 4.7731, 7.0085) so the pin NEVER visits a wrong location first
  const acquireExactGpsLocation = ({ showErrors = false } = {}) => {
    if (!navigator.geolocation) {
      if (showErrors) {
        showAlert("Location Unavailable", "Geolocation is not supported by your browser.", "failure");
      }
      return;
    }

    clearInitialGpsWatch();
    const reqId = ++locationReqIdRef.current;
    bestAccuracyRef.current = Infinity;
    manualPickupPinRef.current = false;
    setManualPickupPin(false);
    if (!confirmedRideData?._id && routeCoords.length > 0) {
      setRouteCoords([]);
    }
    if (showErrors) setLocatingPickup(true);

    const cachedAccurate = getLastAccurateGps();
    const hasExistingAccuratePin = Boolean(
      cachedAccurate ||
        (Array.isArray(mapCenter) && !isCoarseIpFix(mapCenter[0], mapCenter[1], 25))
    );
    let appliedAccurateInRun = false;
    let coarseCandidate = null;

    // When user clicks the GPS button after moving/dragging the pin, snap back immediately to their verified GPS pinpoint while refreshing live coordinates
    if (showErrors && cachedAccurate) {
      setMapCenter([cachedAccurate.lat, cachedAccurate.lng]);
      setPickupCoords([cachedAccurate.lat, cachedAccurate.lng]);
      if (cachedAccurate.address) {
        setPickupLocation(cachedAccurate.address);
        setLocationSuggestion([]);
      } else {
        axios
          .get(
            `${import.meta.env.VITE_SERVER_URL}/map/reverse-geocode?lat=${cachedAccurate.lat}&lng=${cachedAccurate.lng}`
          )
          .then((res) => {
            if (!manualPickupPinRef.current && res.data?.address) {
              setPickupLocation(res.data.address);
              saveAccurateGps(
                cachedAccurate.lat,
                cachedAccurate.lng,
                cachedAccurate.accuracy ?? 50,
                res.data.address
              );
            }
          })
          .catch(() => {});
      }
    }

    const commitPosition = async (position, isVerifiedAccurate = true) => {
      if (manualPickupPinRef.current) {
        clearInitialGpsWatch();
        setLocatingPickup(false);
        return;
      }
      const { latitude, longitude, accuracy } = position.coords;
      const acc = Number.isFinite(accuracy) && accuracy > 0 ? accuracy : 9999;

      if (appliedAccurateInRun && acc >= bestAccuracyRef.current * 0.9 && acc > 30) {
        setLocatingPickup(false);
        return;
      }
      if (isVerifiedAccurate) {
        bestAccuracyRef.current = Math.min(bestAccuracyRef.current, acc);
        appliedAccurateInRun = true;
        saveAccurateGps(latitude, longitude, acc);
      }

      setMapCenter([latitude, longitude]);
      setPickupCoords([latitude, longitude]);

      try {
        const res = await axios.get(
          `${import.meta.env.VITE_SERVER_URL}/map/reverse-geocode?lat=${latitude}&lng=${longitude}`
        );
        if (!manualPickupPinRef.current && reqId === locationReqIdRef.current) {
          const resolvedAddr =
            res.data?.address || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
          setPickupLocation(resolvedAddr);
          if (isVerifiedAccurate) {
            saveAccurateGps(latitude, longitude, acc, resolvedAddr);
          }
          if (res.data?.currency) {
            setCurrency(res.data.currency);
          }
          setGeoContext({
            lat: latitude,
            lng: longitude,
            countryCode: res.data?.countryCode || "",
            state: res.data?.state || "",
            city: res.data?.city || "",
          });
          if (showErrors) setLocationSuggestion([]);
        }
      } catch {
        if (!manualPickupPinRef.current) {
          setPickupLocation(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
          setGeoContext((prev) => ({ ...prev, lat: latitude, lng: longitude }));
        }
      } finally {
        setLocatingPickup(false);
      }

      if (isVerifiedAccurate && acc <= 35) {
        clearInitialGpsWatch();
      }
    };

    const handleIncomingFix = (position) => {
      if (manualPickupPinRef.current) {
        clearInitialGpsWatch();
        return;
      }
      const { latitude, longitude, accuracy } = position.coords;
      const coarse = isCoarseIpFix(latitude, longitude, accuracy);

      if (coarse) {
        // Never move an already-accurate pin to a coarse GeoIP centroid!
        if (appliedAccurateInRun || hasExistingAccuratePin) {
          return;
        }
        // First-ever visit with no cached GPS: hold off coarse IP centroid for 20s while cold Wi-Fi/GPS scan (~13-15s on Windows) finishes
        if (!coarseCandidate || (accuracy || 99999) < (coarseCandidate.coords.accuracy || 99999)) {
          coarseCandidate = position;
        }
        if (coarseTimerRef.current == null) {
          coarseTimerRef.current = setTimeout(() => {
            coarseTimerRef.current = null;
            if (!appliedAccurateInRun && coarseCandidate && !manualPickupPinRef.current) {
              commitPosition(coarseCandidate, false);
            }
          }, 20000);
        }
        return;
      }

      if (coarseTimerRef.current != null) {
        clearTimeout(coarseTimerRef.current);
        coarseTimerRef.current = null;
      }
      commitPosition(position, true);
    };

    const handleFinalError = (err) => {
      setLocatingPickup(false);
      if (!showErrors) return;
      if (err?.code === 1) {
        showAlert("Location Denied", "Please allow location access in your browser to use GPS.", "failure");
      } else {
        showAlert(
          "Location Unavailable",
          "Could not get a GPS fix right now. You can drag the pin on the map or type your pick-up address.",
          "failure"
        );
      }
    };

    // Parallel Query 1: Network/Wi-Fi BSSID positioning (full 20s timeout so cold Windows Wi-Fi scans never time out silently)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!isCoarseIpFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy)) {
          handleIncomingFix(pos);
        }
      },
      () => {},
      { enableHighAccuracy: false, maximumAge: showErrors ? 5000 : 30000, timeout: 20000 }
    );

    // Parallel Query 2: Hardware GPS / high-accuracy positioning (resolves to <25m on phones or upgrades Wi-Fi fix)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!isCoarseIpFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy)) {
          handleIncomingFix(pos);
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: showErrors ? 5000 : 30000, timeout: 20000 }
    );

    if (showErrors && hasExistingAccuratePin) {
      setTimeout(() => {
        setLocatingPickup(false);
      }, cachedAccurate ? 1200 : 8000);
    }

    initialWatchRef.current = navigator.geolocation.watchPosition(
      handleIncomingFix,
      (err) => {
        if (err?.code === 1) {
          clearInitialGpsWatch();
          handleFinalError(err);
          return;
        }
        if (!appliedAccurateInRun) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              const accurate = !isCoarseIpFix(
                pos.coords.latitude,
                pos.coords.longitude,
                pos.coords.accuracy
              );
              if (accurate || !hasExistingAccuratePin) {
                commitPosition(pos, accurate);
              } else {
                setLocatingPickup(false);
              }
            },
            hasExistingAccuratePin ? () => setLocatingPickup(false) : handleFinalError,
            { enableHighAccuracy: false, maximumAge: 0, timeout: 15000 }
          );
        } else {
          setLocatingPickup(false);
        }
      },
      { enableHighAccuracy: true, maximumAge: showErrors ? 5000 : 15000, timeout: 20000 }
    );
  };

  const updateLocation = () => {
    acquireExactGpsLocation({ showErrors: false });
  };

  const useCurrentLocationAsPickup = () => {
    acquireExactGpsLocation({ showErrors: true });
  };

  // Update Location on mount and clean up watch on unmount
  useEffect(() => {
    updateLocation();
    return () => clearInitialGpsWatch();
  }, []);

  // Socket Events
  useEffect(() => {
    const joinUser = () => {
      if (user._id) {
        socket.emit("join", {
          userId: user._id,
          userType: "user",
        });
      }
    };

    joinUser();
    socket.on("connect", joinUser);

    socket.on("ride-confirmed", (data) => {
      Console.log("Clearing Timeout", rideTimeout);
      clearTimeout(rideTimeout.current);
      setConfirmedRideData(data);
      const coords = data?.captain?.location?.coordinates;
      if (Array.isArray(coords) && coords.length === 2 && (coords[0] !== 0 || coords[1] !== 0)) {
        setDriverLocation([coords[1], coords[0]]);
      }
    });

    const applyCoPrimaryVehicleFix = (pos, accuracy = 9999) => {
      const isCoPrimary =
        rideStartedRef.current &&
        confirmedRideRef.current?.bookingFor !== "other" &&
        bookingForRef.current !== "other";

      if (isCoPrimary) {
        const ok = shouldAcceptCoPrimaryFix({
          currentPos: driverLocationRef.current,
          incomingPos: pos,
          lastUpdateTs: vehicleFixMetaRef.current.ts,
          lastAccuracy: vehicleFixMetaRef.current.accuracy,
          incomingAccuracy: accuracy,
          routeCoords: routeCoordsRef.current,
        });
        if (!ok) return;
      }

      vehicleFixMetaRef.current = { ts: Date.now(), accuracy };
      setDriverLocation(pos);
    };

    socket.on("captain-location-updated", ({ ltd, lng, accuracy }) => {
      if (ltd != null && lng != null) {
        applyCoPrimaryVehicleFix([Number(ltd), Number(lng)], Number(accuracy || 25));
      }
    });

    socket.on("new-driver-bid", ({ rideId, bid }) => {
      if (!bid) return;
      setDriverBids((prev) => {
        const idx = prev.findIndex((b) => b.captainId === bid.captainId);
        const baseFare = idx >= 0 ? Number(prev[idx].fare) : Number(offeredFare || 0);
        const delta = Number(bid.fare) - baseFare;
        const enrichedBid = { ...bid, bidDelta: delta, expiresAt: Date.now() + 40000 };
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = enrichedBid;
          return next;
        }
        return [enrichedBid, ...prev];
      });
    });

    socket.on("no-drivers-nearby", (data) => {
      showAlert(
        "No Drivers Nearby",
        data?.message || "No nearby drivers available in your area right now.",
        "failure"
      );
    });

    socket.on("ride-started", async (data) => {
      Console.log("Ride started");
      setRideStarted(true);
      setConfirmedRideData((prev) => (prev ? { ...prev, status: "ongoing" } : data));
      const coords = data?.captain?.location?.coordinates;
      if (
        !driverLocationRef.current &&
        Array.isArray(coords) &&
        coords.length === 2 &&
        (coords[0] !== 0 || coords[1] !== 0)
      ) {
        setDriverLocation([Number(coords[1]), Number(coords[0])]);
      }
      try {
        const pLat = data?.pickupLat ?? confirmedRideRef.current?.pickupLat ?? pickupCoordsRef.current?.[0];
        const pLng = data?.pickupLng ?? confirmedRideRef.current?.pickupLng ?? pickupCoordsRef.current?.[1];
        const coordsParams =
          pLat != null && pLng != null ? `&pickupLat=${pLat}&pickupLng=${pLng}` : "";
        const res = await axios.get(
          `${import.meta.env.VITE_SERVER_URL}/map/get-route?pickup=${encodeURIComponent(
            data.pickup
          )}&destination=${encodeURIComponent(data.destination)}${coordsParams}`
        );
        if (res.data?.coordinates) {
          setRouteCoords(res.data.coordinates);
          setRouteMeta({
            steps: Array.isArray(res.data.steps) ? res.data.steps : [],
            distanceMeters: Number(res.data.distanceMeters || 0),
            durationSeconds: Number(res.data.durationSeconds || 0),
          });
          if (!driverLocationRef.current && res.data.coordinates.length > 0) {
            setDriverLocation(res.data.coordinates[0]);
          }
        }
      } catch {
        // Keep existing routeCoords
      }
    });

    socket.on("ride-cancelled", (data) => {
      const currentId = activeRideId || confirmedRideData?._id;
      if (!data?._id || !currentId || data._id === currentId) {
        setRideStarted(false);
        setDriverLocation(null);
        setRouteCoords([]);
        setShowRideDetailsPanel(false);
        setShowSelectVehiclePanel(false);
        setShowFindTripPanel(true);
        setDefaults();
        localStorage.removeItem("rideDetails");
        localStorage.removeItem("panelDetails");
        localStorage.removeItem("messages");
        showAlert(
          "Ride Cancelled",
          "Your driver cancelled this ride. You can request another ride.",
          "info"
        );
      }
    });

    socket.on("ride-ended", (data) => {
      Console.log("Ride Ended");
      setRideStarted(false);
      setDriverLocation(null);
      setRouteCoords([]);
      setShowRideDetailsPanel(false);
      setShowSelectVehiclePanel(false);
      setShowFindTripPanel(true);
      setDefaults();
      localStorage.removeItem("rideDetails");
      localStorage.removeItem("panelDetails");

      const captainName = `${data?.captain?.fullname?.firstname || ""} ${
        data?.captain?.fullname?.lastname || ""
      }`.trim();
      setRatingModal({
        open: true,
        rideId: data?._id,
        captainName: captainName || "your driver",
      });
      updateLocation();
    });

    return () => {
      socket.off("connect", joinUser);
      socket.off("ride-confirmed");
      socket.off("captain-location-updated");
      socket.off("new-driver-bid");
      socket.off("no-drivers-nearby");
      socket.off("ride-started");
      socket.off("ride-ended");
    };
  }, [user]);

  const submitRating = async (rating, review) => {
    try {
      setRatingLoading(true);
      await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/ride/rate`,
        {
          rideId: ratingModal.rideId,
          rating,
          review,
        },
        {
          headers: {
            token: token,
          },
        }
      );
      setRatingModal({ open: false, rideId: null, captainName: "" });
      showAlert("Rating Submitted", "Thank you for rating your driver!", "success");
    } catch {
      setRatingModal({ open: false, rideId: null, captainName: "" });
    } finally {
      setRatingLoading(false);
    }
  };

  // Get ride details (only restore if an active/confirmed ride is actually in progress)
  useEffect(() => {
    const storedRideDetails = localStorage.getItem("rideDetails");
    const storedPanelDetails = localStorage.getItem("panelDetails");

    if (storedRideDetails) {
      try {
        const ride = JSON.parse(storedRideDetails);
        const hasActiveRide = Boolean(ride?.confirmedRideData?._id || ride?._id);
        if (hasActiveRide) {
          setPickupLocation(ride.pickup || "");
          setDestinationLocation(ride.destination || "");
          setSelectedVehicle(ride.vehicleType || "car");
          if (ride.fare) setFare(ride.fare);
          setConfirmedRideData(ride.confirmedRideData || null);
          if (ride.rideStarted || ride.confirmedRideData?.status === "ongoing") {
            setRideStarted(true);
          }
          if (Array.isArray(ride.pickupCoords) && ride.pickupCoords.length === 2) {
            setPickupCoords(ride.pickupCoords);
          }
          if (Array.isArray(ride.routeCoords) && ride.routeCoords.length > 0) {
            setRouteCoords(ride.routeCoords);
          }
          if (storedPanelDetails) {
            const panels = JSON.parse(storedPanelDetails);
            setShowFindTripPanel(panels.showFindTripPanel);
            setShowSelectVehiclePanel(panels.showSelectVehiclePanel);
            setShowRideDetailsPanel(panels.showRideDetailsPanel);
          }
        } else {
          localStorage.removeItem("rideDetails");
          localStorage.removeItem("panelDetails");
        }
      } catch {
        localStorage.removeItem("rideDetails");
        localStorage.removeItem("panelDetails");
      }
    }
  }, []);

  // Store Ride Details only when a ride is active
  useEffect(() => {
    if (!activeRideId && !confirmedRideData?._id) return;
    const rideData = {
      _id: activeRideId || confirmedRideData?._id || null,
      pickup: pickupLocation,
      destination: destinationLocation,
      vehicleType: selectedVehicle,
      fare: fare,
      confirmedRideData: confirmedRideData,
      rideStarted: rideStarted,
      pickupCoords: pickupCoords,
      routeCoords: routeCoords,
    };
    localStorage.setItem("rideDetails", JSON.stringify(rideData));
  }, [
    activeRideId,
    pickupLocation,
    destinationLocation,
    selectedVehicle,
    fare,
    confirmedRideData,
    rideStarted,
    pickupCoords,
    routeCoords,
  ]);

  // Restore / sync route polyline using exact pickupLat/pickupLng so Rider & Driver routes tally
  useEffect(() => {
    if (
      !pickupLocation ||
      !destinationLocation ||
      (showFindTripPanel && !confirmedRideData?._id)
    ) {
      return;
    }
    const pLat = confirmedRideData?.pickupLat ?? pickupCoords?.[0];
    const pLng = confirmedRideData?.pickupLng ?? pickupCoords?.[1];
    const routeMismatch =
      routeCoords.length > 0 &&
      pLat != null &&
      pLng != null &&
      Math.abs(routeCoords[0][0] - Number(pLat)) + Math.abs(routeCoords[0][1] - Number(pLng)) > 0.002;

    if (routeCoords.length > 0 && !routeMismatch) {
      return;
    }

    const coordsParams =
      pLat != null && pLng != null ? `&pickupLat=${pLat}&pickupLng=${pLng}` : "";
    let cancelled = false;
    axios
      .get(
        `${import.meta.env.VITE_SERVER_URL}/map/get-route?pickup=${encodeURIComponent(
          pickupLocation
        )}&destination=${encodeURIComponent(destinationLocation)}${coordsParams}`
      )
      .then((res) => {
        if (!cancelled && Array.isArray(res.data?.coordinates) && res.data.coordinates.length > 0) {
          setRouteCoords(res.data.coordinates);
          setRouteMeta({
            steps: Array.isArray(res.data.steps) ? res.data.steps : [],
            distanceMeters: Number(res.data.distanceMeters || 0),
            durationSeconds: Number(res.data.durationSeconds || 0),
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    pickupLocation,
    destinationLocation,
    showFindTripPanel,
    confirmedRideData?._id,
    confirmedRideData?.pickupLat,
    confirmedRideData?.pickupLng,
    pickupCoords,
    routeCoords,
  ]);

  // Store panel information
  useEffect(() => {
    const panelDetails = {
      showFindTripPanel,
      showSelectVehiclePanel,
      showRideDetailsPanel,
    };
    localStorage.setItem("panelDetails", JSON.stringify(panelDetails));
  }, [showFindTripPanel, showSelectVehiclePanel, showRideDetailsPanel]);

  useEffect(() => {
    localStorage.setItem("messages", JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    socket.emit("join-room", confirmedRideData?._id);

    socket.on("receiveMessage", (msg) => {
      setMessages((prev) => [...prev, { msg, by: "other" }]);
    });

    return () => {
      socket.off("receiveMessage");
    };
  }, [confirmedRideData]);

  // Stream live Rider GPS while a ride is active (when riding for self); in ongoing self rides, co-primary with Driver GPS (0s delay)
  useEffect(() => {
    if (!navigator.geolocation) return;
    if (
      !confirmedRideData?._id ||
      confirmedRideData?.bookingFor === "other" ||
      bookingFor === "other"
    ) {
      return;
    }

    let lastRiderFixTs = 0;

    const applyRiderFix = (position) => {
      const { latitude, longitude, accuracy } = position.coords;
      if (isCoarseIpFix(latitude, longitude, accuracy)) return;
      lastRiderFixTs = Date.now();
      saveAccurateGps(latitude, longitude, accuracy);
      if (!manualPickupPin) {
        setMapCenter([latitude, longitude]);
      }
      setPickupCoords([latitude, longitude]);

      // When the ride has started (self), Rider & Driver are in the same vehicle so Rider GPS is co-primary with Driver GPS
      if (rideStartedRef.current) {
        const incoming = [latitude, longitude];
        const ok = shouldAcceptCoPrimaryFix({
          currentPos: driverLocationRef.current,
          incomingPos: incoming,
          lastUpdateTs: vehicleFixMetaRef.current.ts,
          lastAccuracy: vehicleFixMetaRef.current.accuracy,
          incomingAccuracy: accuracy,
          routeCoords: routeCoordsRef.current,
        });
        if (ok) {
          vehicleFixMetaRef.current = { ts: Date.now(), accuracy };
          setDriverLocation(incoming);
        }
      }

      socket.emit("update-location-user", {
        rideId: confirmedRideData._id,
        location: { ltd: latitude, lng: longitude },
        accuracy,
      });
    };

    const requestNetworkFallback = () => {
      navigator.geolocation.getCurrentPosition(applyRiderFix, () => {}, {
        enableHighAccuracy: false,
        maximumAge: 5000,
        timeout: 10000,
      });
    };

    navigator.geolocation.getCurrentPosition(applyRiderFix, requestNetworkFallback, {
      enableHighAccuracy: true,
      maximumAge: 2000,
      timeout: 12000,
    });

    const watchId = navigator.geolocation.watchPosition(
      applyRiderFix,
      () => requestNetworkFallback(),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
    );

    const pollTimer = setInterval(() => {
      if (Date.now() - lastRiderFixTs >= 4000) {
        requestNetworkFallback();
      }
    }, 4000);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      clearInterval(pollTimer);
    };
  }, [confirmedRideData?._id, confirmedRideData?.bookingFor, bookingFor, manualPickupPin]);

  const adjustRouteEndpoint = async (type, coords) => {
    if (!Array.isArray(coords) || coords.length < 2) return;
    const [lat, lng] = coords;
    let resolvedAddress = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    try {
      const geoRes = await axios.get(
        `${import.meta.env.VITE_SERVER_URL}/map/reverse-geocode?lat=${lat}&lng=${lng}`
      );
      if (geoRes.data?.address) resolvedAddress = geoRes.data.address;
      if (type === "pickup" && geoRes.data?.currency) setCurrency(geoRes.data.currency);
    } catch {
      // Keep coordinate string fallback
    }

    const nextPickup = type === "pickup" ? resolvedAddress : pickupLocation;
    const nextDest = type === "destination" ? resolvedAddress : destinationLocation;
    const nextPickupCoords = type === "pickup" ? [lat, lng] : pickupCoords;
    const nextDestCoords = type === "destination" ? [lat, lng] : destCoords;

    if (type === "pickup") {
      manualPickupPinRef.current = true;
      clearInitialGpsWatch();
      setManualPickupPin(true);
      setPickupCoords([lat, lng]);
      setMapCenter([lat, lng]);
      setPickupLocation(resolvedAddress);
    } else {
      setDestCoords([lat, lng]);
      setDestinationLocation(resolvedAddress);
    }

    try {
      setLoading(true);
      const pickupQuery = nextPickupCoords
        ? `&pickupLat=${nextPickupCoords[0]}&pickupLng=${nextPickupCoords[1]}`
        : "";
      const destQuery = nextDestCoords
        ? `&destLat=${nextDestCoords[0]}&destLng=${nextDestCoords[1]}`
        : "";
      const [fareRes, routeRes] = await Promise.all([
        axios.get(
          `${import.meta.env.VITE_SERVER_URL}/ride/get-fare?pickup=${encodeURIComponent(
            nextPickup
          )}&destination=${encodeURIComponent(nextDest)}`,
          { headers: { token } }
        ),
        axios
          .get(
            `${import.meta.env.VITE_SERVER_URL}/map/get-route?pickup=${encodeURIComponent(
              nextPickup
            )}&destination=${encodeURIComponent(nextDest)}${pickupQuery}${destQuery}`
          )
          .catch(() => null),
      ]);
      if (fareRes?.data?.fare) setFare(fareRes.data.fare);
      if (fareRes?.data?.currency) setCurrency(fareRes.data.currency);
      if (routeRes?.data?.coordinates) {
        setRouteCoords(routeRes.data.coordinates);
        setRouteMeta({
          steps: Array.isArray(routeRes.data.steps) ? routeRes.data.steps : [],
          distanceMeters: Number(routeRes.data.distanceMeters || 0),
          durationSeconds: Number(routeRes.data.durationSeconds || 0),
        });
      }
    } catch {
      showAlert("Route Update Failed", "Could not recalculate route for that spot. Try another point on a road.", "failure");
    } finally {
      setLoading(false);
    }
  };

  const applyPinToPickup = async (coords) => {
    if (!Array.isArray(coords) || coords.length < 2) return;
    const [lat, lng] = coords;
    const reqId = ++locationReqIdRef.current;
    manualPickupPinRef.current = true;
    clearInitialGpsWatch();
    setManualPickupPin(true);
    setMapCenter([lat, lng]);
    setPickupCoords([lat, lng]);
    setLocatingPickup(true);
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_SERVER_URL}/map/reverse-geocode?lat=${lat}&lng=${lng}`
      );
      if (reqId !== locationReqIdRef.current) return;
      setPickupLocation(res.data?.address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      if (res.data?.currency) setCurrency(res.data.currency);
      setGeoContext({
        lat,
        lng,
        countryCode: res.data?.countryCode || "",
        state: res.data?.state || "",
        city: res.data?.city || "",
      });
      setLocationSuggestion([]);
    } catch {
      setPickupLocation(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    } finally {
      setLocatingPickup(false);
    }
  };

  const handleSelectSearchedPickup = async (address) => {
    setPickupLocation(address);
    manualPickupPinRef.current = true;
    clearInitialGpsWatch();
    setManualPickupPin(true);
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_SERVER_URL}/map/get-coordinates?address=${encodeURIComponent(address)}`
      );
      if (res.data?.ltd != null && res.data?.lng != null) {
        setMapCenter([res.data.ltd, res.data.lng]);
        setPickupCoords([res.data.ltd, res.data.lng]);
      }
    } catch {
      // Coordinates resolved on Find Trip if geocoding fails
    }
  };

  // Poll nearby active online Drivers around the User's location so Users see available 3D vehicles on the map
  useEffect(() => {
    if (
      confirmedRideData?._id ||
      !Array.isArray(mapCenter) ||
      mapCenter[0] == null ||
      mapCenter[1] == null
    ) {
      setNearbyDrivers([]);
      return;
    }

    let cancelled = false;
    const fetchNearby = () => {
      axios
        .get(
          `${import.meta.env.VITE_SERVER_URL}/map/nearby-drivers?lat=${mapCenter[0]}&lng=${mapCenter[1]}`
        )
        .then((res) => {
          if (!cancelled && Array.isArray(res.data?.drivers)) {
            setNearbyDrivers(res.data.drivers);
          }
        })
        .catch(() => {});
    };

    fetchNearby();
    const timer = setInterval(fetchNearby, 8000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [confirmedRideData?._id, mapCenter?.[0], mapCenter?.[1]]);

  const etaToUser =
    confirmedRideData && !rideStarted && driverLocation && routeCoords.length > 0
      ? getEtaInfo(driverLocation, routeCoords[0])
      : null;

  const navState = rideStarted
    ? computeLiveNavigationState({
        driverLocation,
        routeCoords,
        routeSteps: routeMeta.steps,
        totalDurationSeconds: routeMeta.durationSeconds,
        totalDistanceMeters: routeMeta.distanceMeters,
      })
    : null;

  const activeDriverPinPos =
    rideStarted && navState?.snappedPoint ? navState.snappedPoint : driverLocation;

  const lastRerouteAtRef = useRef(0);
  const reroutingRef = useRef(false);
  const lastRefinedKeyRef = useRef("");
  useEffect(() => {
    if (routeCoords.length < 2) return;
    const firstInst = routeMeta.steps?.[0]?.instruction || "";
    const looksLikeFallback =
      routeMeta.steps.length === 0 ||
      (routeMeta.steps.length <= 2 &&
        firstInst === "Proceed along the route toward your destination");
    if (!looksLikeFallback) return;
    const key = `${routeCoords[0]?.[0]},${routeCoords[0]?.[1]}->${routeCoords[routeCoords.length - 1]?.[0]},${routeCoords[routeCoords.length - 1]?.[1]}`;
    if (lastRefinedKeyRef.current === key) return;
    let cancelled = false;
    refineRouteWithGoogleDirections({
      origin: routeCoords[0],
      destination: routeCoords[routeCoords.length - 1],
    }).then((refined) => {
      if (cancelled || !refined) return;
      lastRefinedKeyRef.current = key;
      setRouteCoords(refined.coordinates);
      setRouteMeta({
        steps: refined.steps,
        distanceMeters: refined.distanceMeters,
        durationSeconds: refined.durationSeconds,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [routeCoords, routeMeta.steps]);

  useEffect(() => {
    if (
      !rideStarted ||
      !navState ||
      navState.offRouteMeters <= 75 ||
      !confirmedRideData?.destination ||
      !Array.isArray(driverLocation) ||
      reroutingRef.current
    ) {
      return;
    }
    const now = Date.now();
    if (now - lastRerouteAtRef.current < 10000) return;
    reroutingRef.current = true;
    lastRerouteAtRef.current = now;
    fetchUpdatedRoute({
      origin: driverLocation,
      destination: confirmedRideData.destination,
      serverUrl: import.meta.env.VITE_SERVER_URL,
    })
      .then((updated) => {
        if (!updated) return;
        setRouteCoords(updated.coordinates);
        setRouteMeta({
          steps: updated.steps,
          distanceMeters: updated.distanceMeters,
          durationSeconds: updated.durationSeconds,
        });
      })
      .catch(() => {})
      .finally(() => {
        reroutingRef.current = false;
      });
  }, [rideStarted, navState?.offRouteMeters, driverLocation?.[0], driverLocation?.[1], confirmedRideData?.destination]);

  return (
    <div
      className="relative w-full h-dvh bg-contain overflow-hidden"
      style={{ backgroundImage: `url(${map})` }}
    >
      <Alert
        heading={alert.heading}
        text={alert.text}
        isVisible={alert.isVisible}
        onClose={hideAlert}
        type={alert.type}
      />
      <RateDriverModal
        isOpen={ratingModal.open}
        captainName={ratingModal.captainName}
        loading={ratingLoading}
        onSubmit={submitRating}
        onSkip={() => setRatingModal({ open: false, rideId: null, captainName: "" })}
      />
      <Sidebar />
      {rideStarted && navState && <NavigationHud navState={navState} />}
      <div className="absolute inset-0 w-full h-full">
        <RideMap
          center={mapCenter}
          routeCoords={routeCoords}
          driverLocation={activeDriverPinPos}
          showDriverPin={Boolean(confirmedRideData)}
          nearbyDrivers={nearbyDrivers}
          userLocation={mapCenter}
          showUserPin={!rideStarted && !(showSelectVehiclePanel && routeCoords.length >= 2) && Boolean(mapCenter)}
          draggableUserPin={showFindTripPanel && !confirmedRideData?._id}
          onUserLocationDragEnd={applyPinToPickup}
          userPinLabel="You"
          onUserPinClick={applyPinToPickup}
          draggableRoutePins={showSelectVehiclePanel && !confirmedRideData?._id}
          onRoutePickupDragEnd={(coords) => adjustRouteEndpoint("pickup", coords)}
          onRouteDestinationDragEnd={(coords) => adjustRouteEndpoint("destination", coords)}
          navigationMode={rideStarted}
          navigationRemainingCoords={navState?.remainingCoords || null}
          navigationBearingDeg={navState?.bearingDeg ?? null}
          etaLabel={
            etaToUser
              ? etaToUser.arrived
                ? "Arrived"
                : `${etaToUser.minutes} min`
              : ""
          }
          vehicleType={confirmedRideData?.captain?.vehicle?.type || selectedVehicle}
        />
      </div>
      {/* Find a trip component */}
      {showFindTripPanel && findTripCollapsed && (
        <button
          type="button"
          onClick={() => setFindTripCollapsed(false)}
          title="Search trip"
          className="absolute top-3 left-3 z-20 p-3 rounded-full bg-white shadow-md hover:bg-zinc-100 text-zinc-900 border border-zinc-200 transition-colors cursor-pointer"
        >
          <Search size={20} />
        </button>
      )}
      {showFindTripPanel && !findTripCollapsed && (
        <div className="absolute b-0 flex flex-col justify-start p-4 pb-2 gap-4 rounded-b-lg bg-white h-fit w-full">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setFindTripCollapsed(true)}
              title="Minimize Find a trip"
              className="p-2 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-900 transition-colors cursor-pointer"
            >
              <Search size={18} />
            </button>
            <h1 className="text-2xl font-semibold">Find a trip</h1>
          </div>
          <div className="flex items-center relative w-full h-fit">
            <div className="h-3/5 w-[3px] flex flex-col items-center justify-between bg-black rounded-full absolute mx-5 z-10 pointer-events-none">
              <div className="w-2 h-2 rounded-full border-[3px]  bg-white border-black"></div>
              <div className="w-2 h-2 rounded-sm border-[3px]  bg-white border-black"></div>
            </div>
            <div className="w-full">
              <div className="relative mb-2">
                <input
                  id="pickup"
                  placeholder="Add a pick-up location"
                  className="w-full bg-zinc-100 pl-10 pr-10 py-3 rounded-lg outline-black text-sm truncate"
                  value={pickupLocation}
                  onChange={onChangeHandler}
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={useCurrentLocationAsPickup}
                  disabled={locatingPickup}
                  title="Use my current GPS location"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-black p-1 rounded-full hover:bg-zinc-200 transition-colors"
                >
                  <LocateFixed
                    size={18}
                    className={locatingPickup ? "animate-spin text-blue-600" : ""}
                  />
                </button>
              </div>
              <input
                id="destination"
                placeholder="Add a drop-off location"
                className="w-full bg-zinc-100 pl-10 pr-4 py-3 rounded-lg outline-black text-sm truncate"
                value={destinationLocation}
                onChange={onChangeHandler}
                autoComplete="off"
              />
            </div>
          </div>
          {pickupLocation.length > 2 && destinationLocation.length > 2 && (
            <Button
              title={"Search"}
              loading={loading}
              fun={() => {
                getDistanceAndFare(pickupLocation, destinationLocation);
              }}
            />
          )}

          <div className="w-full h-full overflow-y-scroll ">
            {locationSuggestion.length > 0 && (
              <LocationSuggestions
                suggestions={locationSuggestion}
                setSuggestions={setLocationSuggestion}
                setPickupLocation={handleSelectSearchedPickup}
                setDestinationLocation={setDestinationLocation}
                input={selectedInput}
              />
            )}
          </div>
        </div>
      )}

      {/* Select Vehicle Panel */}
      <SelectVehicle
        selectedVehicle={(type) => {
          setSelectedVehicle(type);
        }}
        showPanel={showSelectVehiclePanel}
        setShowPanel={setShowSelectVehiclePanel}
        showPreviousPanel={setShowFindTripPanel}
        showNextPanel={setShowSelectRiderPanel}
        fare={fare}
        currencySymbol={currency.symbol}
      />

      {/* Select Rider (Self or Someone Else) Panel */}
      <SelectRider
        showPanel={showSelectRiderPanel}
        setShowPanel={setShowSelectRiderPanel}
        showPreviousPanel={setShowSelectVehiclePanel}
        showNextPanel={setShowSelectPaymentPanel}
        bookingFor={bookingFor}
        setBookingFor={setBookingFor}
        passengerName={passengerName}
        setPassengerName={setPassengerName}
        passengerPhone={passengerPhone}
        setPassengerPhone={setPassengerPhone}
      />

      {/* Select Payment Panel */}
      <SelectPayment
        showPanel={showSelectPaymentPanel}
        setShowPanel={setShowSelectPaymentPanel}
        showPreviousPanel={setShowSelectRiderPanel}
        showNextPanel={setShowRideDetailsPanel}
        selectedPayment={paymentMethod}
        setSelectedPayment={setPaymentMethod}
      />

      {/* Ride Details Panel */}
      <RideDetails
        pickupLocation={pickupLocation}
        destinationLocation={destinationLocation}
        selectedVehicle={selectedVehicle}
        fare={fare}
        currencySymbol={currency.symbol}
        paymentMethod={paymentMethod}
        bookingFor={bookingFor}
        passengerName={passengerName}
        passengerPhone={passengerPhone}
        offeredFare={offeredFare}
        setOfferedFare={setOfferedFare}
        userOfferDelta={userOfferDelta}
        userOfferExpiresAt={userOfferExpiresAt}
        setDriverBids={setDriverBids}
        updateUserBid={updateUserBid}
        driverBids={driverBids}
        acceptDriverBid={acceptDriverBid}
        declineDriverBid={declineDriverBid}
        payRideOnline={payRideOnline}
        payingOnline={payingOnline}
        showPanel={showRideDetailsPanel}
        setShowPanel={setShowRideDetailsPanel}
        showPreviousPanel={setShowSelectPaymentPanel}
        createRide={createRide}
        cancelRide={cancelRide}
        loading={loading}
        rideCreated={rideCreated}
        rideStarted={rideStarted}
        etaToUser={etaToUser}
        confirmedRideData={confirmedRideData}
      />
    </div>
  );
}

export default UserHomeScreen;
