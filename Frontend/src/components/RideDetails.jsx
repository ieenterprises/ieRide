import { useEffect, useState } from "react";
import { generateRideCardBlob, openPrintableRidePdf } from "../utils/shareRideCard";
import {
  ArrowLeft,
  Banknote,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Landmark,
  MapPinMinus,
  MapPinPlus,
  PhoneCall,
  SendHorizontal,
  Share2,
} from "lucide-react";

const PaymentIcon = ({ method, size = 18 }) => {
  if (method === "Transfer") return <Landmark size={size} />;
  if (method === "Card") return <CreditCard size={size} />;
  return <Banknote size={size} />;
};
import Button from "./Button";
import { resolveAssetUrl } from "../utils/fileUpload";

function RideDetails({
  pickupLocation,
  destinationLocation,
  selectedVehicle,
  fare,
  showPanel,
  setShowPanel,
  showPreviousPanel,
  createRide,
  cancelRide,
  loading,
  rideCreated,
  rideStarted = false,
  etaToUser = null,
  confirmedRideData,
  currencySymbol = "₦",
  paymentMethod = "Cash",
  bookingFor = "self",
  passengerName = "",
  passengerPhone = "",
  offeredFare,
  setOfferedFare,
  userOfferDelta = 0,
  userOfferExpiresAt = null,
  setDriverBids,
  updateUserBid,
  driverBids = [],
  acceptDriverBid,
  declineDriverBid,
  payRideOnline,
  payingOnline = false,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [now, setNow] = useState(Date.now());
  const effectivePaymentMethod = confirmedRideData?.paymentMethod || paymentMethod;
  const isPaidOnline = confirmedRideData?.paymentStatus === "paid_online";
  const canPayOnline =
    Boolean(confirmedRideData?._id) && effectivePaymentMethod === "Card" && !isPaidOnline && payRideOnline;

  const handleShareDriver = async () => {
    if (!confirmedRideData?._id) return;
    try {
      const blob = await generateRideCardBlob({
        confirmedRideData,
        pickupLocation,
        destinationLocation,
        currencySymbol,
        paymentMethod,
        passengerName,
        passengerPhone,
      });

      if (blob) {
        const file = new File([blob], `ieRide-trip-${confirmedRideData?.otp || "pass"}.png`, {
          type: "image/png",
        });

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: "ieRide Driver & Trip Pass",
            files: [file],
          });
          return;
        }

        // Download image pass if native file share is not supported on this browser
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ieRide-trip-${confirmedRideData?.otp || "pass"}.png`;
        a.click();
        URL.revokeObjectURL(url);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 3000);
      }
    } catch {
      // User cancelled share or fallback
    }
  };

  const handleSavePdf = () => {
    if (!confirmedRideData?._id) return;
    openPrintableRidePdf({
      confirmedRideData,
      pickupLocation,
      destinationLocation,
      currencySymbol,
      paymentMethod,
      passengerName,
      passengerPhone,
    });
  };

  useEffect(() => {
    if (!rideCreated || confirmedRideData) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (setDriverBids) {
        setDriverBids((prev) =>
          prev.filter((b) => !b.expiresAt || b.expiresAt > current)
        );
      }
    }, 250);
    return () => clearInterval(timer);
  }, [rideCreated, confirmedRideData, setDriverBids]);

  const userSecondsLeft = userOfferExpiresAt
    ? Math.max(0, Math.ceil((userOfferExpiresAt - now) / 1000))
    : null;
  const userOfferExpired = Boolean(
    rideCreated && !confirmedRideData && userOfferExpiresAt && userSecondsLeft === 0
  );

  return (
    <>
      <div
        className={`${
          showPanel
            ? collapsed
              ? "bottom-0 translate-y-[calc(100%-44px)]"
              : "bottom-0 translate-y-0"
            : "-bottom-[70%]"
        } transition-all duration-300 absolute bg-white w-full rounded-t-xl p-4 pt-0 shadow-lg z-20`}
      >
        <div
          onClick={() => setCollapsed((prev) => !prev)}
          className="flex justify-center py-2.5 cursor-pointer"
          title={collapsed ? "Expand" : "Minimize"}
        >
          {collapsed ? (
            <ChevronUp strokeWidth={2.5} className="text-zinc-500" />
          ) : (
            <ChevronDown strokeWidth={2.5} className="text-zinc-400" />
          )}
        </div>
        {!rideCreated && !confirmedRideData && (
          <div className="flex items-center gap-2 mb-1">
            <button
              type="button"
              onClick={() => {
                setCollapsed(false);
                setShowPanel(false);
                showPreviousPanel(true);
              }}
              className="p-1.5 rounded-full hover:bg-zinc-100"
              title="Back to payment options"
            >
              <ArrowLeft size={18} />
            </button>
            <h2 className="text-base font-bold">Confirm Ride</h2>
          </div>
        )}
        <div>
          {rideCreated && !confirmedRideData && (
            <>
              <h1 className="text-center">Looking for nearby drivers</h1>
              <div className="overflow-y-hidden py-2 pb-2">
                <div className="h-1 rounded-full bg-blue-500 animate-ping"></div>
              </div>
            </>
          )}
          {confirmedRideData?._id && !rideStarted && etaToUser && (
            <div className="flex justify-end pt-1">
              <span className="inline-block whitespace-nowrap bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                {etaToUser.arrived
                  ? "Driver arrived"
                  : `${etaToUser.minutes} min · ${etaToUser.km} km`}
              </span>
            </div>
          )}
          <div
            className={`flex ${
              confirmedRideData ? " justify-between " : " justify-center "
            } pt-2 pb-4`}
          >
            <div>
              <img
                src={
                  selectedVehicle == "car" || selectedVehicle == "bus"
                    ? `/${selectedVehicle}.png`
                    : `/${selectedVehicle}.webp`
                }
                className={`${confirmedRideData ? " h-20" : " h-12 "}`}
              />
            </div>

            {confirmedRideData?._id && (
              <div className="flex items-center gap-2.5">
                <div className="leading-4 text-right">
                  <h1 className="text-sm font-medium">
                    {confirmedRideData?.captain?.fullname?.firstname}{" "}
                    {confirmedRideData?.captain?.fullname?.lastname}{" "}
                    <span className="text-xs font-semibold text-amber-600">
                      ★ {Number(confirmedRideData?.captain?.ratingAvg || 5).toFixed(1)}
                    </span>
                  </h1>
                  <h1 className="font-semibold">
                    {confirmedRideData?.captain?.vehicle?.number}
                  </h1>
                  <h1 className="capitalize text-xs text-zinc-400">
                    {" "}
                    {confirmedRideData?.captain?.vehicle?.color}{" "}
                    {confirmedRideData?.captain?.vehicle?.type}
                  </h1>
                  <span className="mt-1 inline-block bg-black text-white px-3 py-1 rounded font-semibold">
                    OTP: {confirmedRideData?.otp}
                  </span>
                </div>
                <div className="w-12 h-12 rounded-full bg-blue-500 text-white flex items-center justify-center overflow-hidden shrink-0 font-bold text-sm border-2 border-zinc-100 shadow-sm">
                  {confirmedRideData?.captain?.profileImage ? (
                    <img
                      src={resolveAssetUrl(confirmedRideData.captain.profileImage)}
                      alt={confirmedRideData?.captain?.fullname?.firstname || "Driver"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <>
                      {confirmedRideData?.captain?.fullname?.firstname?.[0]}
                      {confirmedRideData?.captain?.fullname?.lastname?.[0]}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
          {(confirmedRideData?.bookingFor === "other" || bookingFor === "other") && (
            <div className="mb-2 bg-amber-50 border border-amber-200 text-amber-900 text-xs px-3 py-1.5 rounded-lg flex justify-between items-center">
              <span>
                Booking for: <span className="font-semibold">{confirmedRideData?.passengerName || passengerName}</span> (
                {confirmedRideData?.passengerPhone || passengerPhone})
              </span>
            </div>
          )}
          {confirmedRideData?._id && (
            <div className="space-y-2 mb-2">
              <div className="flex gap-2">
                <Button
                  type={"link"}
                  path={`/user/chat/${confirmedRideData?._id}`}
                  title={"Send a message..."}
                  icon={<SendHorizontal strokeWidth={1.5} size={18} />}
                  classes={"bg-zinc-100 font-medium text-sm text-zinc-950"}
                />
                <div className="flex items-center justify-center w-14 rounded-md bg-zinc-100">
                  <a href={"tel:" + confirmedRideData?.captain?.phone}>
                    <PhoneCall size={18} strokeWidth={2} color="black" />
                  </a>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleShareDriver}
                  className="flex-1 flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-semibold text-xs py-2 rounded-lg transition-colors"
                >
                  <Share2 size={15} />
                  {copiedShare ? "Image Saved!" : "Share Image Pass"}
                </button>
                <button
                  type="button"
                  onClick={handleSavePdf}
                  className="px-3 flex items-center justify-center bg-zinc-100 hover:bg-zinc-200 text-zinc-900 border border-zinc-300 font-semibold text-xs py-2 rounded-lg transition-colors"
                >
                  Save PDF
                </button>
              </div>
              {canPayOnline && (
                <button
                  type="button"
                  disabled={payingOnline}
                  onClick={payRideOnline}
                  className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white font-semibold text-sm py-2.5 rounded-lg transition-colors disabled:opacity-60"
                >
                  <CreditCard size={16} />
                  {payingOnline
                    ? "Opening Paystack..."
                    : `Pay Online Now · ${currencySymbol} ${confirmedRideData?.fare ?? ""}`}
                </button>
              )}
              {isPaidOnline && (
                <div className="w-full text-center bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold text-xs py-2 rounded-lg">
                  Paid online via Paystack ✓
                </div>
              )}
            </div>
          )}
          <div className="mb-2">
            {/* Pickup Location */}
            <div className="flex items-center gap-3 border-t-2 py-2 px-2">
              <MapPinMinus size={18} />
              <div>
                <h1 className="text-lg font-semibold leading-5">
                  {pickupLocation.split(", ")[0]}
                </h1>
                <div className="flex">
                  <p className="text-xs text-gray-800 inline">
                    {pickupLocation.split(", ").map((location, index) => {
                      if (index > 0) {
                        return (
                          <span key={index}>
                            {location}
                            {index < pickupLocation.split(", ").length - 1 &&
                              ", "}
                          </span>
                        );
                      }
                      return null;
                    })}
                  </p>
                </div>
              </div>
            </div>

            {/* Destination Location */}
            <div className="flex items-center gap-3 border-t-2 py-2 px-2">
              <MapPinPlus size={18} />
              <div>
                <h1 className="text-lg font-semibold leading-5">
                  {destinationLocation.split(", ")[0]}
                </h1>
                <div className="flex">
                  <p className="text-xs text-gray-800 inline">
                    {destinationLocation.split(", ").map((location, index) => {
                      if (index > 0) {
                        return (
                          <span key={index}>
                            {location}
                            {index <
                              destinationLocation.split(", ").length - 1 &&
                              ", "}
                          </span>
                        );
                      }
                      return null;
                    })}
                  </p>
                </div>
              </div>
            </div>

            {/* Fare / Offer */}
            <div className="flex items-center justify-between gap-3 border-t-2 py-2 px-2">
              <div className="flex items-center gap-3">
                <PaymentIcon method={confirmedRideData?.paymentMethod || paymentMethod} size={18} />
                <div>
                  <h1 className="text-lg font-semibold leading-6">
                    {currencySymbol}{" "}
                    {confirmedRideData?.fare ?? (Number(offeredFare) > 0 ? offeredFare : 0)}
                  </h1>
                  <p className="text-xs text-gray-800 flex items-center gap-1.5 flex-wrap">
                    <span>
                      {!rideCreated && !confirmedRideData
                        ? `${paymentMethod} · Enter your offer`
                        : `${confirmedRideData?.paymentMethod || paymentMethod} · Your Offer`}
                    </span>
                    {rideCreated && !confirmedRideData && userSecondsLeft !== null && (
                      <span
                        className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          userOfferExpired
                            ? "bg-red-100 text-red-700"
                            : "bg-zinc-200 text-zinc-800"
                        }`}
                      >
                        {userOfferExpired ? "Expired — bid again" : `${userSecondsLeft}s`}
                      </span>
                    )}
                    {rideCreated && !confirmedRideData && userOfferDelta !== 0 && (
                      <span
                        className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          userOfferDelta > 0
                            ? "bg-green-100 text-green-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {userOfferDelta > 0
                          ? `↑ +${currencySymbol} ${userOfferDelta}`
                          : `↓ -${currencySymbol} ${Math.abs(userOfferDelta)}`}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {!confirmedRideData && (
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="1"
                    value={offeredFare ?? ""}
                    onChange={(e) => setOfferedFare(e.target.value)}
                    className="w-24 bg-zinc-100 px-2 py-1.5 rounded-lg text-sm font-semibold outline-black text-right"
                    placeholder="0"
                  />
                  {rideCreated && (
                    <button
                      type="button"
                      onClick={() => updateUserBid(offeredFare)}
                      className="bg-black text-white text-xs px-2.5 py-2 rounded-lg font-medium"
                    >
                      Update
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Incoming Driver Counter-Offers (inDrive style) */}
            {rideCreated && !confirmedRideData && driverBids.length > 0 && (
              <div className="border-t-2 py-2 px-1 max-h-40 overflow-y-auto space-y-2">
                <p className="text-xs font-semibold text-zinc-600 uppercase tracking-wide">
                  Driver Offers ({driverBids.length})
                </p>
                {driverBids.map((bid) => (
                  <div
                    key={bid.captainId}
                    className="flex items-center justify-between bg-zinc-50 border rounded-lg p-2 gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-blue-500 text-white flex items-center justify-center overflow-hidden shrink-0 text-xs font-bold">
                        {bid.profileImage ? (
                          <img
                            src={resolveAssetUrl(bid.profileImage)}
                            alt={bid.captainName || "Driver"}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          (bid.captainName || "D")
                            .split(" ")
                            .map((p) => p[0])
                            .join("")
                            .slice(0, 2)
                            .toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">
                          {bid.captainName} · ★ {Number(bid.ratingAvg || 5).toFixed(1)} ({bid.ratingCount || 0})
                        </p>
                        <p className="text-xs text-zinc-500 capitalize truncate">
                          {bid.vehicle?.color} {bid.vehicle?.type} · {bid.vehicle?.number}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="text-right mr-1">
                        <span className="font-bold text-sm block leading-4">
                          {currencySymbol} {bid.fare}
                        </span>
                        <div className="flex items-center justify-end gap-1 mt-0.5">
                          {bid.expiresAt && (
                            <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-zinc-200 text-zinc-800">
                              {Math.max(0, Math.ceil((bid.expiresAt - now) / 1000))}s
                            </span>
                          )}
                          {bid.bidDelta !== 0 && bid.bidDelta != null && (
                            <span
                              className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                                bid.bidDelta > 0
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-green-100 text-green-800"
                              }`}
                            >
                              {bid.bidDelta > 0
                                ? `↑ +${currencySymbol} ${bid.bidDelta}`
                                : `↓ -${currencySymbol} ${Math.abs(bid.bidDelta)}`}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => declineDriverBid(bid.captainId)}
                        className="px-2 py-1 text-xs rounded bg-zinc-200 text-zinc-800"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        onClick={() => acceptDriverBid(bid.captainId)}
                        className="px-2.5 py-1 text-xs rounded bg-green-600 text-white font-semibold"
                      >
                        Accept
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {rideStarted ? (
            <div className="w-full text-center bg-green-50 border border-green-200 text-green-800 font-semibold py-3 rounded-lg text-sm">
              Ride in progress — en route to destination
            </div>
          ) : rideCreated || confirmedRideData ? (
            <Button
              title={"Cancel Ride"}
              loading={loading}
              classes={"bg-red-600 "}
              fun={cancelRide}
            />
          ) : (
            <Button title={"Confirm Ride"} fun={createRide} loading={loading} />
          )}
        </div>
      </div>
    </>
  );
}

export default RideDetails;
