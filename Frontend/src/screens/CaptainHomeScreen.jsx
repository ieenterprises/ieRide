import { useContext, useEffect, useRef, useState } from "react";
import map from "/map.png";
import axios from "axios";
import { useCaptain } from "../contexts/CaptainContext";
import { ChevronDown, ChevronUp, LocateFixed, MapPin, Phone, User, Wallet } from "lucide-react";
import { SocketDataContext } from "../contexts/SocketContext";
import { NewRide, RideMap, Sidebar } from "../components";
import DriverWalletModal from "../components/DriverWalletModal";
import Console from "../utils/console";
import { useAlert } from "../hooks/useAlert";
import { Alert } from "../components";
import { resolveAssetUrl } from "../utils/fileUpload";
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

const defaultRideData = {
  user: {
    fullname: {
      firstname: "No",
      lastname: "User",
    },
    _id: "",
    email: "example@gmail.com",
    rides: [],
  },
  pickup: "Place, City, State, Country",
  destination: "Place, City, State, Country",
  fare: 0,
  vehicle: "car",
  status: "pending",
  duration: 0,
  distance: 0,
  _id: "123456789012345678901234",
};

function CaptainHomeScreen() {
  const token = localStorage.getItem("captain_token");

  const { captain, setCaptain } = useCaptain();
  const { socket } = useContext(SocketDataContext);
  const [loading, setLoading] = useState(false);
  const { alert, showAlert, hideAlert } = useAlert();

  const cachedDriverGps = getLastAccurateGps();
  const [riderLocation, setRiderLocation] = useState({
    ltd: cachedDriverGps?.lat ?? null,
    lng: cachedDriverGps?.lng ?? null,
  });
  const [manualDriverLocation, setManualDriverLocation] = useState(null);
  const manualDriverLocationRef = useRef(null);
  const driverWatchRef = useRef(null);
  const driverCoarseTimerRef = useRef(null);
  const driverBestAccRef = useRef(Infinity);
  const vehicleFixMetaRef = useRef({ ts: 0, accuracy: Infinity });
  const routeCoordsRef = useRef([]);
  const riderLocationRef = useRef(null);
  const showBtnRef = useRef("accept");
  const newRideRef = useRef(null);
  const [pendingSaveLocation, setPendingSaveLocation] = useState(null);
  const [userLiveLocation, setUserLiveLocation] = useState(null);
  const [routeCoords, setRouteCoords] = useState([]);
  routeCoordsRef.current = routeCoords;
  const [routeMeta, setRouteMeta] = useState({
    steps: [],
    distanceMeters: 0,
    durationSeconds: 0,
  });
  const [rideStarted, setRideStarted] = useState(false);
  const [currency, setCurrency] = useState({ code: "NGN", symbol: "₦" });
  const [earnings, setEarnings] = useState({
    total: 0,
    today: 0,
  });

  const [rides, setRides] = useState({
    accepted: 0,
    cancelled: 0,
    distanceTravelled: 0,
  });
  const [newRide, setNewRide] = useState(
    JSON.parse(localStorage.getItem("captain_rideDetails")) || defaultRideData
  );
  newRideRef.current = newRide;
  riderLocationRef.current =
    riderLocation.ltd != null && riderLocation.lng != null
      ? [riderLocation.ltd, riderLocation.lng]
      : null;
  const [pendingRides, setPendingRides] = useState([]);

  const [otp, setOtp] = useState("");
  const [messages, setMessages] = useState(
    JSON.parse(localStorage.getItem("captain_messages")) || []
  );
  const [error, setError] = useState("");
  const [wallet, setWallet] = useState({
    walletBalance: 0,
    walletCurrency: "NGN",
    debtLimit: -5000,
    isBlocked: false,
    commissionRate: 0.2,
    transactions: [],
  });
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletLoading, setWalletLoading] = useState(false);
  const [onlinePaymentPrompt, setOnlinePaymentPrompt] = useState("");

  const fetchWallet = async () => {
    if (!token) return;
    try {
      const res = await axios.get(`${import.meta.env.VITE_SERVER_URL}/captain/wallet`, {
        headers: { token },
      });
      if (res.data) setWallet(res.data);
    } catch {
      // Non-fatal
    }
  };

  const handleWalletTopUp = async (amount, onSuccess) => {
    try {
      setWalletLoading(true);
      const initRes = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/payment/wallet/initialize`,
        { amount, callbackUrl: buildPaystackCallbackUrl() },
        { headers: { token } }
      );
      const checkout = initRes.data || {};
      const { reference } = await openPaystackCheckout({
        accessCode: checkout.accessCode,
        authorizationUrl: checkout.authorizationUrl,
        reference: checkout.reference,
      });
      const verified = await verifyPaystackReference(reference);
      if (verified?.wallet) setWallet(verified.wallet);
      else fetchWallet();
      if (onSuccess) onSuccess();
      const fxNote =
        checkout.chargedCurrency && checkout.chargedCurrency !== checkout.originalCurrency
          ? ` (charged ${checkout.chargedCurrency} ${Number(checkout.chargedAmount).toLocaleString()} at live rate)`
          : "";
      showAlert(
        "Wallet Credited",
        `Added ${currency.symbol} ${Number(amount).toLocaleString()} to your Driver Wallet via Paystack${fxNote}.`,
        "success"
      );
    } catch (err) {
      if (err?.cancelled) {
        showAlert("Payment Cancelled", "Paystack checkout was closed before payment.", "info");
      } else {
        showAlert("Top Up Failed", err.response?.data?.message || err.message || "Could not top up wallet.", "failure");
      }
    } finally {
      setWalletLoading(false);
    }
  };

  // Verify Paystack redirect returns (used when inline popup is unavailable, e.g. inside the mobile/desktop apps)
  useEffect(() => {
    const ref = consumePaystackRedirectReference();
    if (!ref || !token) return;
    verifyPaystackReference(ref)
      .then((res) => {
        if (res?.wallet) setWallet(res.wallet);
        else fetchWallet();
        showAlert("Payment Confirmed", "Your Paystack payment was verified successfully.", "success");
      })
      .catch((err) =>
        showAlert("Verification Failed", err.response?.data?.message || "Could not verify payment.", "failure")
      );
  }, []);

  // Panels: Driver Details (left arrow, expanded by default) & Ride Requests/Trip (right arrow)
  const initialShowBtn = JSON.parse(localStorage.getItem("captain_showBtn")) || "accept";
  const hasActiveTripOnLoad = initialShowBtn === "otp" || initialShowBtn === "end-ride";
  const [showBtn, setShowBtn] = useState(initialShowBtn);
  showBtnRef.current = showBtn;
  const [showCaptainDetailsPanel, setShowCaptainDetailsPanel] = useState(!hasActiveTripOnLoad);
  const [showNewRidePanel, setShowNewRidePanel] = useState(hasActiveTripOnLoad);

  const acceptRide = async (targetRide) => {
    const rideToAccept = targetRide || newRide;
    try {
      if (rideToAccept?._id && rideToAccept._id !== "123456789012345678901234") {
        setLoading(true);
        const response = await axios.post(
          `${import.meta.env.VITE_SERVER_URL}/ride/confirm`,
          { rideId: rideToAccept._id },
          {
            headers: {
              token: token,
            },
          }
        );
        setLoading(false);
        setNewRide(response.data || rideToAccept);
        setPendingRides((prev) => prev.filter((r) => r._id !== rideToAccept._id));
        setShowBtn("otp");
        setShowCaptainDetailsPanel(false);
        setShowNewRidePanel(true);
        try {
          const coordsParams =
            rideToAccept.pickupLat != null && rideToAccept.pickupLng != null
              ? `&pickupLat=${rideToAccept.pickupLat}&pickupLng=${rideToAccept.pickupLng}`
              : "";
          const routeRes = await axios.get(
            `${import.meta.env.VITE_SERVER_URL}/map/get-route?pickup=${encodeURIComponent(
              rideToAccept.pickup
            )}&destination=${encodeURIComponent(rideToAccept.destination)}${coordsParams}`
          );
          if (routeRes.data?.coordinates) {
            setRouteCoords(routeRes.data.coordinates);
            setRouteMeta({
              steps: Array.isArray(routeRes.data.steps) ? routeRes.data.steps : [],
              distanceMeters: Number(routeRes.data.distanceMeters || 0),
              durationSeconds: Number(routeRes.data.durationSeconds || 0),
            });
          }
        } catch {
          // Route optional
        }
        Console.log(response);
      }
    } catch (error) {
      setLoading(false);
      showAlert('Some error occured', error.response?.data?.message || 'Could not accept ride', 'failure');
      Console.log(error.response);
      setPendingRides((prev) => prev.filter((r) => r._id !== rideToAccept._id));
    }
  };

  const verifyOTP = async () => {
    try {
      if (newRide._id != "" && otp.length == 6) {
        setLoading(true);
        const response = await axios.get(
          `${import.meta.env.VITE_SERVER_URL}/ride/start-ride?rideId=${newRide._id}&otp=${otp}`,
          {
            headers: {
              token: token,
            },
          }
        );
        setRideStarted(true);
        setShowBtn("end-ride");
        if (routeCoords.length > 0) {
          const [pLat, pLng] = routeCoords[0];
          setManualDriverLocation(null);
          manualDriverLocationRef.current = null;
          setRiderLocation({ ltd: pLat, lng: pLng });
          if (captain?._id) {
            socket.emit("update-location-captain", {
              userId: captain._id,
              rideId: newRide._id,
              location: { ltd: pLat, lng: pLng },
            });
          }
        }
        setLoading(false);
        Console.log(response);
      }
    } catch (err) {
      setLoading(false);
      setError("Invalid OTP");
      Console.log(err);
    }
  };

  const endRide = async (collectedCashInstead = false) => {
    try {
      if (newRide._id != "") {
        setLoading(true);
        await axios.post(
          `${import.meta.env.VITE_SERVER_URL}/ride/end-ride`,
          {
            rideId: newRide._id,
            collectedCashInstead: collectedCashInstead === true,
          },
          {
            headers: {
              token: token,
            },
          }
        );
        setOnlinePaymentPrompt("");
        setRideStarted(false);
        setUserLiveLocation(null);
        setRouteCoords([]);
        setRouteMeta({ steps: [], distanceMeters: 0, durationSeconds: 0 });
        setOtp("");
        setShowBtn("accept");
        setLoading(false);
        setShowCaptainDetailsPanel(true);
        setShowNewRidePanel(false);
        setNewRide(defaultRideData);
        localStorage.removeItem("captain_rideDetails");
        localStorage.removeItem("captain_showPanel");
        localStorage.removeItem("captain_showBtn");
        try {
          const profileRes = await axios.get(
            `${import.meta.env.VITE_SERVER_URL}/captain/profile`,
            { headers: { token } }
          );
          if (profileRes.data?.captain) {
            setCaptain(profileRes.data.captain);
          }
          fetchWallet();
        } catch {
          // Non-fatal
        }
      }
    } catch (err) {
      setLoading(false);
      if (err.response?.data?.code === "ONLINE_PAYMENT_REQUIRED") {
        setOnlinePaymentPrompt(err.response.data.message);
      } else {
        showAlert("Could Not End Ride", err.response?.data?.message || "Please try again.", "failure");
      }
      Console.log(err);
    }
  };

  const clearDriverInitialGpsWatch = () => {
    if (driverWatchRef.current != null && navigator.geolocation) {
      navigator.geolocation.clearWatch(driverWatchRef.current);
      driverWatchRef.current = null;
    }
    if (driverCoarseTimerRef.current != null) {
      clearTimeout(driverCoarseTimerRef.current);
      driverCoarseTimerRef.current = null;
    }
  };

  const acquireDriverExactGps = ({ notifySuccess = false, showErrors = false } = {}) => {
    if (!navigator.geolocation) {
      if (showErrors) {
        showAlert("Location Unavailable", "Geolocation is not supported by your browser.", "failure");
      }
      return;
    }
    clearDriverInitialGpsWatch();
    driverBestAccRef.current = Infinity;
    manualDriverLocationRef.current = null;
    setManualDriverLocation(null);

    const cachedAccurate = getLastAccurateGps();
    const hasExistingAccuratePin = Boolean(
      cachedAccurate ||
        (riderLocation.ltd != null &&
          riderLocation.lng != null &&
          !isCoarseIpFix(riderLocation.ltd, riderLocation.lng, 25))
    );
    let appliedAccurateInRun = false;
    let notified = false;
    let coarseCandidate = null;

    if (notifySuccess && cachedAccurate) {
      setRiderLocation({ ltd: cachedAccurate.lat, lng: cachedAccurate.lng });
      if (captain?._id) {
        socket.emit("update-location-captain", {
          userId: captain._id,
          location: { ltd: cachedAccurate.lat, lng: cachedAccurate.lng },
        });
      }
      notified = true;
      showAlert("GPS Updated", "Pin moved to your exact GPS location.", "success");
    }

    const commitFix = async (position, isVerifiedAccurate = true) => {
      if (manualDriverLocationRef.current) {
        clearDriverInitialGpsWatch();
        return;
      }
      const { latitude, longitude, accuracy } = position.coords;
      const acc = Number.isFinite(accuracy) && accuracy > 0 ? accuracy : 9999;

      if (appliedAccurateInRun && acc >= driverBestAccRef.current * 0.9 && acc > 30) {
        return;
      }
      if (isVerifiedAccurate) {
        driverBestAccRef.current = Math.min(driverBestAccRef.current, acc);
        appliedAccurateInRun = true;
        saveAccurateGps(latitude, longitude, acc);
      }

      setRiderLocation({ ltd: latitude, lng: longitude });
      if (captain?._id) {
        socket.emit("update-location-captain", {
          userId: captain._id,
          location: { ltd: latitude, lng: longitude },
        });
      }
      if (notifySuccess && !notified) {
        notified = true;
        showAlert("GPS Updated", "Pin moved to your exact GPS location.", "success");
      }
      try {
        const res = await axios.get(
          `${import.meta.env.VITE_SERVER_URL}/map/get-currency?lat=${latitude}&lng=${longitude}`
        );
        if (res.data?.currency) {
          setCurrency(res.data.currency);
        }
      } catch {
        // Keep default currency
      }
      if (isVerifiedAccurate && acc <= 35) {
        clearDriverInitialGpsWatch();
      }
    };

    const handleFix = (position) => {
      if (manualDriverLocationRef.current) {
        clearDriverInitialGpsWatch();
        return;
      }
      const { latitude, longitude, accuracy } = position.coords;
      const coarse = isCoarseIpFix(latitude, longitude, accuracy);

      if (coarse) {
        if (appliedAccurateInRun || hasExistingAccuratePin) {
          return;
        }
        if (!coarseCandidate || (accuracy || 99999) < (coarseCandidate.coords.accuracy || 99999)) {
          coarseCandidate = position;
        }
        if (driverCoarseTimerRef.current == null) {
          driverCoarseTimerRef.current = setTimeout(() => {
            driverCoarseTimerRef.current = null;
            if (!appliedAccurateInRun && coarseCandidate && !manualDriverLocationRef.current) {
              commitFix(coarseCandidate, false);
            }
          }, 20000);
        }
        return;
      }
      if (driverCoarseTimerRef.current != null) {
        clearTimeout(driverCoarseTimerRef.current);
        driverCoarseTimerRef.current = null;
      }
      commitFix(position, true);
    };

    const handleError = (err) => {
      if (!showErrors) return;
      if (err?.code === 1) {
        showAlert("Location Denied", "Please allow location access to snap to your GPS position.", "failure");
      } else {
        showAlert(
          "Location Unavailable",
          "Could not get a GPS fix right now. You can drag your vehicle pin on the map instead.",
          "failure"
        );
      }
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!isCoarseIpFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy)) {
          handleFix(pos);
        }
      },
      () => {},
      { enableHighAccuracy: false, maximumAge: showErrors ? 5000 : 30000, timeout: 20000 }
    );

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!isCoarseIpFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy)) {
          handleFix(pos);
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: showErrors ? 5000 : 30000, timeout: 20000 }
    );

    driverWatchRef.current = navigator.geolocation.watchPosition(
      handleFix,
      (err) => {
        if (err?.code === 1) {
          clearDriverInitialGpsWatch();
          handleError(err);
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
                commitFix(pos, accurate);
              }
            },
            hasExistingAccuratePin ? () => {} : handleError,
            { enableHighAccuracy: false, maximumAge: 0, timeout: 15000 }
          );
        }
      },
      { enableHighAccuracy: true, maximumAge: showErrors ? 5000 : 15000, timeout: 20000 }
    );
  };

  const updateLocation = () => {
    acquireDriverExactGps({ notifySuccess: false, showErrors: false });
  };

  useEffect(() => {
    return () => clearDriverInitialGpsWatch();
  }, []);

  const cancelRide = async () => {
    if (rideStarted || showBtn === "end-ride") {
      showAlert(
        "Cannot Cancel Ride",
        "You cannot cancel after the ride has started. Please end the ride at drop-off.",
        "failure"
      );
      return;
    }
    if (!newRide?._id) {
      clearRideData();
      return;
    }
    try {
      setLoading(true);
      await axios.get(
        `${import.meta.env.VITE_SERVER_URL}/ride/cancel?rideId=${newRide._id}`
      );
      updateLocation();
      clearRideData();
      showAlert("Ride Cancelled", "You cancelled this ride.", "info");
    } catch (err) {
      setLoading(false);
      showAlert(
        "Cannot Cancel Ride",
        err.response?.data?.message || "Failed to cancel ride.",
        "failure"
      );
    }
  };

  const clearRideData = () => {
    setShowBtn("accept");
    setLoading(false);
    setOtp("");
    setRideStarted(false);
    setUserLiveLocation(null);
    setRouteCoords([]);
    setShowCaptainDetailsPanel(true);
    setShowNewRidePanel(false);
    setNewRide(defaultRideData);
    localStorage.removeItem("captain_rideDetails");
    localStorage.removeItem("captain_showPanel");
    localStorage.removeItem("captain_showBtn");
  }

  useEffect(() => {
    fetchWallet();
    const joinCaptain = () => {
      if (captain._id) {
        socket.emit("join", {
          userId: captain._id,
          userType: "captain",
        });
        updateLocation();
      }
    };

    joinCaptain();
    socket.on("connect", joinCaptain);

    const onNewRide = (data) => {
      Console.log("New Ride available:", data);
      const rideWithExpiry = { ...data, offerExpiresAt: Date.now() + 40000 };
      setPendingRides((prev) => {
        const exists = prev.some((r) => r._id === data._id);
        return exists
          ? prev.map((r) => (r._id === data._id ? rideWithExpiry : r))
          : [rideWithExpiry, ...prev];
      });
      if (showBtn === "accept") {
        setNewRide(rideWithExpiry);
        setShowCaptainDetailsPanel(false);
        setShowNewRidePanel(true);
      }
    };

    const onRideCancelled = (data) => {
      Console.log("Ride cancelled", data);
      setPendingRides((prev) => prev.filter((r) => r._id !== data?._id));
      if (newRide?._id === data?._id) {
        updateLocation();
        clearRideData();
        showAlert("Ride Cancelled", "The rider cancelled this ride.", "info");
      }
    };

    const onRideClosed = ({ rideId }) => {
      setPendingRides((prev) => prev.filter((r) => r._id !== rideId));
    };

    const onRideBidUpdated = ({ rideId, fare, ride }) => {
      const expiresAt = Date.now() + 40000;
      setPendingRides((prev) => {
        const exists = prev.some((r) => r._id === rideId);
        if (!exists && ride) {
          return [{ ...ride, fare, offerDelta: 0, offerExpiresAt: expiresAt }, ...prev];
        }
        return prev.map((r) => {
          if (r._id !== rideId) return r;
          const prevFare = Number(r.fare || 0);
          const nextFare = Number(fare);
          return {
            ...r,
            fare: nextFare,
            offerDelta: nextFare - prevFare,
            offerExpiresAt: expiresAt,
          };
        });
      });
      if (showBtn === "accept") {
        setShowCaptainDetailsPanel(false);
        setShowNewRidePanel(true);
      }
      setNewRide((prev) => {
        if (prev?._id !== rideId) return prev;
        const prevFare = Number(prev.fare || 0);
        const nextFare = Number(fare);
        return {
          ...prev,
          fare: nextFare,
          offerDelta: nextFare - prevFare,
          offerExpiresAt: expiresAt,
        };
      });
    };

    const onBidAccepted = async (acceptedRide) => {
      setNewRide(acceptedRide);
      setPendingRides((prev) => prev.filter((r) => r._id !== acceptedRide._id));
      setShowBtn("otp");
      setShowCaptainDetailsPanel(false);
      setShowNewRidePanel(true);
      try {
        const coordsParams =
          acceptedRide.pickupLat != null && acceptedRide.pickupLng != null
            ? `&pickupLat=${acceptedRide.pickupLat}&pickupLng=${acceptedRide.pickupLng}`
            : "";
        const routeRes = await axios.get(
          `${import.meta.env.VITE_SERVER_URL}/map/get-route?pickup=${encodeURIComponent(
            acceptedRide.pickup
          )}&destination=${encodeURIComponent(acceptedRide.destination)}${coordsParams}`
        );
        if (routeRes.data?.coordinates) {
          setRouteCoords(routeRes.data.coordinates);
          setRouteMeta({
            steps: Array.isArray(routeRes.data.steps) ? routeRes.data.steps : [],
            distanceMeters: Number(routeRes.data.distanceMeters || 0),
            durationSeconds: Number(routeRes.data.durationSeconds || 0),
          });
        }
      } catch {
        // Route optional
      }
      showAlert("Offer Accepted!", "Enter the rider's OTP to start the ride.", "success");
    };

    const onUserLocationUpdated = ({ ltd, lng, accuracy }) => {
      if (ltd == null || lng == null) return;
      const incoming = [Number(ltd), Number(lng)];
      setUserLiveLocation(incoming);

      // In ongoing "self" rides, Driver & Rider are in the same vehicle so Rider GPS is co-primary (0s delay)
      if (showBtnRef.current === "end-ride" && newRideRef.current?.bookingFor !== "other") {
        const ok = shouldAcceptCoPrimaryFix({
          currentPos: riderLocationRef.current,
          incomingPos: incoming,
          lastUpdateTs: vehicleFixMetaRef.current.ts,
          lastAccuracy: vehicleFixMetaRef.current.accuracy,
          incomingAccuracy: Number(accuracy || 25),
          routeCoords: routeCoordsRef.current,
        });
        if (ok) {
          vehicleFixMetaRef.current = { ts: Date.now(), accuracy: Number(accuracy || 25) };
          setManualDriverLocation(null);
          manualDriverLocationRef.current = null;
          setRiderLocation({ ltd: incoming[0], lng: incoming[1] });
        }
      }
    };

    const onRidePaymentUpdated = ({ rideId, paymentStatus }) => {
      if (rideId && rideId === newRide?._id && paymentStatus === "paid_online") {
        setNewRide((prev) => (prev?._id === rideId ? { ...prev, paymentStatus, paymentMethod: "Card" } : prev));
        setOnlinePaymentPrompt("");
        showAlert("Rider Paid Online", "The rider's Paystack payment was confirmed. You can end the ride.", "success");
      }
    };

    socket.on("new-ride", onNewRide);
    socket.on("ride-cancelled", onRideCancelled);
    socket.on("ride-closed", onRideClosed);
    socket.on("ride-bid-updated", onRideBidUpdated);
    socket.on("bid-accepted", onBidAccepted);
    socket.on("user-location-updated", onUserLocationUpdated);
    socket.on("ride-payment-updated", onRidePaymentUpdated);

    return () => {
      socket.off("connect", joinCaptain);
      socket.off("new-ride", onNewRide);
      socket.off("ride-cancelled", onRideCancelled);
      socket.off("ride-closed", onRideClosed);
      socket.off("ride-bid-updated", onRideBidUpdated);
      socket.off("bid-accepted", onBidAccepted);
      socket.off("user-location-updated", onUserLocationUpdated);
      socket.off("ride-payment-updated", onRidePaymentUpdated);
    };
  }, [captain, showBtn, newRide?._id]);

  const sendCounterBid = async (rideId, fareAmount) => {
    const targetId = rideId || newRide?._id;
    if (!targetId || !Number(fareAmount)) return;
    try {
      setLoading(true);
      await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/ride/driver-bid`,
        { rideId: targetId, fare: Number(fareAmount) },
        { headers: { token } }
      );
      setPendingRides((prev) =>
        prev.map((r) =>
          r._id === targetId
            ? {
                ...r,
                myCounterFare: Number(fareAmount),
                myCounterExpiresAt: Date.now() + 40000,
              }
            : r
        )
      );
    } catch (err) {
      showAlert("Error", err.response?.data?.message || "Could not send offer", "failure");
    } finally {
      setLoading(false);
    }
  };

  const ignorePendingRide = (rideId) => {
    setPendingRides((prev) => {
      const next = prev.filter((r) => r._id !== rideId);
      if (next.length === 0) {
        setShowNewRidePanel(false);
        setShowCaptainDetailsPanel(true);
      }
      return next;
    });
  };

  useEffect(() => {
    localStorage.setItem("captain_messages", JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    socket.emit("join-room", newRide._id);

    socket.on("receiveMessage", async (msg) => {
      // Console.log("Received message: ", msg);
      setMessages((prev) => [...prev, { msg, by: "other" }]);
    });

    return () => {
      socket.off("receiveMessage");
    };
  }, [newRide]);

  useEffect(() => {
    localStorage.setItem("captain_rideDetails", JSON.stringify(newRide));
  }, [newRide]);

  useEffect(() => {
    localStorage.setItem("captain_showPanel", JSON.stringify(showNewRidePanel));
    localStorage.setItem("captain_showBtn", JSON.stringify(showBtn));
  }, [showNewRidePanel, showBtn]);

  const calculateEarnings = () => {
    let Totalearnings = 0;
    let Todaysearning = 0;

    let acceptedRides = 0;
    let cancelledRides = 0;

    let distanceTravelled = 0;

    const today = new Date();
    const todayWithoutTime = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate()
    );

    captain.rides.forEach((ride) => {
      if (ride.status == "completed") {
        acceptedRides++;
        distanceTravelled += ride.distance;
        Totalearnings += Number(ride.fare || 0);
      }
      if (ride.status == "cancelled") cancelledRides++;

      const rideDate = new Date(ride.updatedAt);

      const rideDateWithoutTime = new Date(
        rideDate.getFullYear(),
        rideDate.getMonth(),
        rideDate.getDate()
      );

      if (
        rideDateWithoutTime.getTime() === todayWithoutTime.getTime() &&
        ride.status === "completed"
      ) {
        Todaysearning += Number(ride.fare || 0);
      }
    });

    setEarnings({ total: Totalearnings, today: Todaysearning });
    setRides({
      accepted: acceptedRides,
      cancelled: cancelledRides,
      distanceTravelled: Math.round(distanceTravelled / 1000),
    });
  };

  useEffect(() => {
    calculateEarnings();
  }, [captain]);

  useEffect(() => {
    if (!navigator.geolocation || !captain?._id) return;
    const isActiveRide = showBtn === "otp" || showBtn === "end-ride";
    if (!isActiveRide) return;

    let lastFixTs = 0;

    const applyActiveFix = (position) => {
      const { latitude, longitude, accuracy } = position.coords;
      if (isCoarseIpFix(latitude, longitude, accuracy)) return;
      const incoming = [latitude, longitude];
      if (showBtnRef.current === "end-ride" && newRideRef.current?.bookingFor !== "other") {
        const ok = shouldAcceptCoPrimaryFix({
          currentPos: riderLocationRef.current,
          incomingPos: incoming,
          lastUpdateTs: vehicleFixMetaRef.current.ts,
          lastAccuracy: vehicleFixMetaRef.current.accuracy,
          incomingAccuracy: accuracy,
          routeCoords: routeCoordsRef.current,
        });
        if (!ok) return;
      }
      lastFixTs = Date.now();
      vehicleFixMetaRef.current = { ts: lastFixTs, accuracy };
      saveAccurateGps(latitude, longitude, accuracy);
      setManualDriverLocation(null);
      manualDriverLocationRef.current = null;
      setRiderLocation({ ltd: latitude, lng: longitude });
      socket.emit("update-location-captain", {
        userId: captain._id,
        rideId: newRide?._id,
        location: { ltd: latitude, lng: longitude },
        accuracy,
      });
    };

    const requestNetworkFallback = () => {
      navigator.geolocation.getCurrentPosition(
        applyActiveFix,
        () => {},
        { enableHighAccuracy: false, maximumAge: 5000, timeout: 10000 }
      );
    };

    // Immediately grab an accurate fix (both hardware GPS and Wi-Fi/network) when ride becomes active
    navigator.geolocation.getCurrentPosition(applyActiveFix, requestNetworkFallback, {
      enableHighAccuracy: true,
      maximumAge: 2000,
      timeout: 12000,
    });

    const watchId = navigator.geolocation.watchPosition(
      applyActiveFix,
      () => {
        requestNetworkFallback();
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
    );

    // Backup poll every 4s in case watchPosition stalls indoors or on a laptop/tablet
    const pollTimer = setInterval(() => {
      if (Date.now() - lastFixTs >= 4000) {
        requestNetworkFallback();
      }
    }, 4000);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      clearInterval(pollTimer);
    };
  }, [captain?._id, showBtn, newRide?._id]);

  useEffect(() => {
    if (socket.id) Console.log("socket id:", socket.id);
  }, [socket.id]);

  useEffect(() => {
    if (
      (showBtn === "otp" || showBtn === "end-ride") &&
      newRide?.pickup &&
      newRide?.destination &&
      (routeCoords.length === 0 || routeMeta.steps.length === 0)
    ) {
      const coordsParams =
        newRide.pickupLat != null && newRide.pickupLng != null
          ? `&pickupLat=${newRide.pickupLat}&pickupLng=${newRide.pickupLng}`
          : "";
      axios
        .get(
          `${import.meta.env.VITE_SERVER_URL}/map/get-route?pickup=${encodeURIComponent(
            newRide.pickup
          )}&destination=${encodeURIComponent(newRide.destination)}${coordsParams}`
        )
        .then((res) => {
          if (res.data?.coordinates) {
            setRouteCoords(res.data.coordinates);
            setRouteMeta({
              steps: Array.isArray(res.data.steps) ? res.data.steps : [],
              distanceMeters: Number(res.data.distanceMeters || 0),
              durationSeconds: Number(res.data.durationSeconds || 0),
            });
          }
        })
        .catch(() => {});
    }
  }, [showBtn, newRide?.pickup, newRide?.destination, routeCoords.length, routeMeta.steps.length]);

  const handleDriverPinDragEnd = async (coords) => {
    if (!Array.isArray(coords) || coords.length < 2) return;
    const [lat, lng] = coords;
    setPendingSaveLocation({ coords: [lat, lng], address: "Resolving address..." });
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_SERVER_URL}/map/reverse-geocode?lat=${lat}&lng=${lng}`
      );
      setPendingSaveLocation({
        coords: [lat, lng],
        address: res.data?.address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      });
    } catch {
      setPendingSaveLocation({
        coords: [lat, lng],
        address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      });
    }
  };

  const confirmSaveDriverLocation = () => {
    if (!pendingSaveLocation?.coords) return;
    const [lat, lng] = pendingSaveLocation.coords;
    setManualDriverLocation([lat, lng]);
    manualDriverLocationRef.current = [lat, lng];
    clearDriverInitialGpsWatch();
    setRiderLocation({ ltd: lat, lng });
    if (captain?._id) {
      socket.emit("update-location-captain", {
        userId: captain._id,
        location: { ltd: lat, lng },
      });
    }
    setPendingSaveLocation(null);
    showAlert("Location Saved", "Your driver pin has been saved at this location.", "success");
  };

  const snapDriverToGps = () => {
    acquireDriverExactGps({ notifySuccess: true, showErrors: true });
  };

  const driverPoint =
    manualDriverLocation ||
    (riderLocation.ltd != null && riderLocation.lng != null
      ? [riderLocation.ltd, riderLocation.lng]
      : null);
  const pickupTarget = userLiveLocation || (routeCoords.length > 0 ? routeCoords[0] : null);
  const etaToPickup =
    showBtn === "otp" && driverPoint && pickupTarget
      ? getEtaInfo(driverPoint, pickupTarget)
      : null;

  const isNavActive = showBtn === "end-ride";

  // Keep Driver's online presence & coordinates synced with the server so Users see the Driver on the map and ride requests always reach the Driver
  useEffect(() => {
    if (!captain?._id || !Array.isArray(driverPoint) || driverPoint[0] == null || driverPoint[1] == null) {
      return;
    }
    const pushPresence = () => {
      socket.emit("update-location-captain", {
        userId: captain._id,
        ...(isNavActive || showBtn === "otp" ? { rideId: newRide?._id } : {}),
        location: { ltd: driverPoint[0], lng: driverPoint[1] },
      });
    };
    pushPresence();
    const intervalMs = isNavActive || showBtn === "otp" ? 4000 : 12000;
    const timer = setInterval(pushPresence, intervalMs);
    return () => clearInterval(timer);
  }, [captain?._id, driverPoint?.[0], driverPoint?.[1], isNavActive, showBtn, newRide?._id]);

  const navState = isNavActive
    ? computeLiveNavigationState({
        driverLocation: driverPoint,
        routeCoords,
        routeSteps: routeMeta.steps,
        totalDurationSeconds: routeMeta.durationSeconds,
        totalDistanceMeters: routeMeta.distanceMeters,
      })
    : null;
  const activeDriverPin =
    isNavActive && navState?.snappedPoint ? navState.snappedPoint : driverPoint;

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
      !isNavActive ||
      !navState ||
      navState.offRouteMeters <= 75 ||
      !newRide?.destination ||
      !Array.isArray(driverPoint) ||
      reroutingRef.current
    ) {
      return;
    }
    const now = Date.now();
    if (now - lastRerouteAtRef.current < 10000) return;
    reroutingRef.current = true;
    lastRerouteAtRef.current = now;
    fetchUpdatedRoute({
      origin: driverPoint,
      destination: newRide.destination,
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
  }, [isNavActive, navState?.offRouteMeters, driverPoint?.[0], driverPoint?.[1], newRide?.destination]);

  return (
    <div className="relative w-full h-dvh overflow-hidden">
      <Alert
        heading={alert.heading}
        text={alert.text}
        isVisible={alert.isVisible}
        onClose={hideAlert}
        type={alert.type}
      />
      <Sidebar />
      {isNavActive && navState && <NavigationHud navState={navState} />}
      <div className="absolute inset-0 w-full h-full">
        <RideMap
          center={activeDriverPin}
          routeCoords={routeCoords}
          driverLocation={activeDriverPin}
          showDriverPin={Boolean(activeDriverPin)}
          draggableDriverPin={showBtn === "accept"}
          onDriverLocationDragEnd={handleDriverPinDragEnd}
          userLocation={userLiveLocation || (routeCoords.length > 0 ? routeCoords[0] : null)}
          showUserPin={showBtn === "otp"}
          userPinLabel="Rider"
          navigationMode={isNavActive}
          navigationRemainingCoords={navState?.remainingCoords || null}
          navigationBearingDeg={navState?.bearingDeg ?? null}
          etaLabel={
            etaToPickup
              ? etaToPickup.arrived
                ? "Arrived"
                : `${etaToPickup.minutes} min`
              : ""
          }
          vehicleType={captain?.vehicle?.type || "car"}
        />
        {showBtn === "accept" && (
          <button
            type="button"
            onClick={snapDriverToGps}
            title="Move pin to my exact GPS location"
            className="absolute top-3 left-3 z-20 bg-white hover:bg-zinc-100 text-zinc-800 p-2.5 rounded-full shadow-md border border-zinc-200 cursor-pointer"
          >
            <LocateFixed size={20} />
          </button>
        )}
    </div>

      {pendingSaveLocation && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <MapPin size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Save Driver Location?</h3>
                <p className="text-xs text-zinc-500">
                  Set this spot as your active pickup availability area.
                </p>
              </div>
            </div>
            <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-3 text-xs text-zinc-700">
              {pendingSaveLocation.address}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingSaveLocation(null)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmSaveDriverLocation}
                className="flex-1 py-2.5 rounded-xl bg-black hover:bg-zinc-800 text-white text-sm font-semibold"
              >
                Save Location
              </button>
            </div>
          </div>
        </div>
      )}

      {showCaptainDetailsPanel ? (
        <div className="absolute bottom-0 flex flex-col justify-start p-4 pt-2 pb-14 gap-2 rounded-t-xl bg-white h-fit w-full shadow-lg z-20 transition-all duration-300">
          {/* Left collapse arrow for Driver Details modal */}
          <div className="flex justify-start">
            <button
              type="button"
              onClick={() => setShowCaptainDetailsPanel(false)}
              title="Collapse driver panel"
              aria-label="Collapse driver panel"
              className="p-1.5 -ml-1 rounded-full hover:bg-zinc-100 text-zinc-500 cursor-pointer"
            >
              <ChevronDown size={22} strokeWidth={2.5} />
            </button>
          </div>
          {/* Driver details */}
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <div className="my-2 select-none rounded-full w-11 h-11 bg-blue-400 mx-auto flex items-center justify-center overflow-hidden shrink-0">
                {captain?.profileImage ? (
                  <img
                    src={resolveAssetUrl(captain.profileImage)}
                    alt={`${captain?.fullname?.firstname || "Driver"}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <h1 className="text-lg text-white">
                    {captain?.fullname?.firstname?.[0]}
                    {captain?.fullname?.lastname?.[0]}
                  </h1>
                )}
              </div>

              <div>
                <h1 className="text-lg font-semibold leading-6">
                  {captain?.fullname?.firstname} {captain?.fullname?.lastname}{" "}
                  <span className="text-xs font-semibold text-amber-600">
                    ★ {Number(captain?.ratingAvg || 5).toFixed(1)}
                  </span>
                </h1>
                <p className="text-xs flex items-center gap-1 text-gray-500 ">
                  <Phone size={12} />
                  {captain?.phone}
                </p>
    </div>
    </div>

            <div className="text-right">
              <p className="text-xs text-gray-500 ">Earnings</p>
              <h1 className="font-semibold">{currency.symbol} {earnings.total}</h1>
              <p className="text-[11px] text-gray-400">Today: {currency.symbol} {earnings.today}</p>
    </div>
    </div>

          {/* Ride details */}
          <div className="flex justify-around items-center mt-2 py-4 rounded-lg bg-zinc-800">
            <div className="flex flex-col items-center text-white">
              <h1 className="mb-1 text-xl">{rides?.accepted}</h1>
              <p className="text-xs text-gray-400 text-center leading-3">
                Rides
                <br />
                Accepted
              </p>
    </div>
            <div className="flex flex-col items-center text-white">
              <h1 className="mb-1 text-xl">{rides?.distanceTravelled}</h1>
              <p className="text-xs text-gray-400 text-center leading-3">
                Km
                <br />
                Travelled
              </p>
    </div>
            <div className="flex flex-col items-center text-white">
              <h1 className="mb-1 text-xl">{rides?.cancelled}</h1>
              <p className="text-xs text-gray-400 text-center leading-3">
                Rides
                <br />
                Cancelled
              </p>
    </div>
    </div>

          {/* Driver Wallet Summary */}
          <button
            type="button"
            onClick={() => {
              fetchWallet();
              setWalletModalOpen(true);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-left transition-colors ${
              wallet.isBlocked
                ? "bg-red-50 border-red-200 hover:bg-red-100"
                : Number(wallet.walletBalance) < 0
                ? "bg-amber-50 border-amber-200 hover:bg-amber-100"
                : "bg-zinc-50 border-zinc-200 hover:bg-zinc-100"
            }`}
          >
            <div className="flex items-center gap-2">
              <Wallet
                size={16}
                className={
                  wallet.isBlocked || Number(wallet.walletBalance) < 0
                    ? "text-red-600"
                    : "text-emerald-700"
                }
              />
              <div>
                <p className="text-xs font-semibold text-zinc-800">
                  Driver Wallet{" "}
                  {wallet.isBlocked && (
                    <span className="ml-1 bg-red-600 text-white text-[10px] px-1.5 py-0.5 rounded-full">
                      Blocked
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-zinc-500">
                  {wallet.isBlocked
                    ? "Debt limit reached — tap to top up"
                    : "Tap for ledger & top-up"}
                </p>
    </div>
    </div>
            <span
              className={`text-sm font-bold ${
                Number(wallet.walletBalance) < 0 ? "text-red-700" : "text-emerald-700"
              }`}
            >
              {Number(wallet.walletBalance) < 0 ? "-" : ""}
              {currency.symbol} {Math.abs(Number(wallet.walletBalance || 0)).toLocaleString()}
            </span>
          </button>

          {/* Car details */}
          <div className="flex justify-between border-2 items-center pl-3 py-2 rounded-lg">
            <div>
              <h1 className="text-lg font-semibold leading-6 tracking-tighter ">
                {captain?.vehicle?.number}
              </h1>
              <p className="text-xs text-gray-500 flex items-center">
                {captain?.vehicle?.color} |
                <User size={12} strokeWidth={2.5} /> {captain?.vehicle?.capacity}
              </p>
    </div>

            <img
              className="rounded-full h-16 scale-x-[-1]"
              src={
                captain?.vehicle?.type == "car" || captain?.vehicle?.type == "bus"
                  ? `/${captain.vehicle.type}.png`
                  : `/${captain.vehicle.type}.webp`
              }
              alt="Driver picture"
            />
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setShowNewRidePanel(false);
            setShowCaptainDetailsPanel(true);
          }}
          title="Expand driver panel"
          aria-label="Expand driver panel"
          className="absolute bottom-2 left-4 z-30 flex items-center justify-center bg-white hover:bg-zinc-50 text-zinc-700 px-3.5 py-2 rounded-full shadow-md border border-zinc-200 cursor-pointer"
        >
          <ChevronUp size={20} strokeWidth={2.5} />
        </button>
      )}

      <NewRide
        rideData={newRide}
        pendingRides={pendingRides}
        setPendingRides={setPendingRides}
        otp={otp}
        setOtp={setOtp}
        showBtn={showBtn}
        showPanel={showNewRidePanel}
        setShowPanel={setShowNewRidePanel}
        showPreviousPanel={setShowCaptainDetailsPanel}
        loading={loading}
        acceptRide={acceptRide}
        sendCounterBid={sendCounterBid}
        ignorePendingRide={ignorePendingRide}
        verifyOTP={verifyOTP}
        endRide={endRide}
        cancelRide={cancelRide}
        etaToPickup={etaToPickup}
        error={error}
      />

      <DriverWalletModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        wallet={wallet}
        currencySymbol={currency.symbol}
        onTopUp={handleWalletTopUp}
        loading={walletLoading}
        token={token}
        onWalletUpdated={(data) => {
          if (data) setWallet((prev) => ({ ...prev, ...data }));
        }}
      />

      {onlinePaymentPrompt && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-zinc-900">Awaiting Online Payment</h3>
            <p className="text-xs text-zinc-600 leading-relaxed">{onlinePaymentPrompt}</p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => endRide(false)}
                className="w-full py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                Check Again (Rider Paid)
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => endRide(true)}
                className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold disabled:opacity-60"
              >
                Collected Cash Instead
              </button>
              <button
                type="button"
                onClick={() => setOnlinePaymentPrompt("")}
                className="w-full py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-sm font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CaptainHomeScreen;
