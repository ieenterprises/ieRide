import { useState, useEffect } from "react";
import {
  Banknote,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Landmark,
  MapPinMinus,
  MapPinPlus,
  PhoneCall,
  SendHorizontal,
} from "lucide-react";

const PaymentIcon = ({ method, size = 18 }) => {
  if (method === "Transfer") return <Landmark size={size} />;
  if (method === "Card") return <CreditCard size={size} />;
  return <Banknote size={size} />;
};
import Button from "./Button";
import { resolveAssetUrl } from "../utils/fileUpload";

function PendingRideCard({
  ride,
  now,
  loading,
  onAccept,
  onCounter,
  onIgnore,
}) {
  const [counterFare, setCounterFare] = useState(ride?.fare || "");
  const symbol = ride?.currency?.symbol || "₦";

  useEffect(() => {
    if (ride?.fare) setCounterFare(ride.fare);
  }, [ride?.fare]);

  const riderSecondsLeft = ride?.offerExpiresAt
    ? Math.max(0, Math.ceil((ride.offerExpiresAt - now) / 1000))
    : null;
  const counterSecondsLeft =
    ride?.myCounterFare && ride?.myCounterExpiresAt && ride.myCounterExpiresAt > now
      ? Math.max(0, Math.ceil((ride.myCounterExpiresAt - now) / 1000))
      : null;

  return (
    <div className="border rounded-xl p-3 bg-zinc-50 space-y-2">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2.5">
          <div className="select-none rounded-full w-10 h-10 bg-green-500 flex items-center justify-center text-white text-sm font-semibold overflow-hidden shrink-0">
            {ride?.user?.profileImage ? (
              <img
                src={resolveAssetUrl(ride.user.profileImage)}
                alt={ride?.user?.fullname?.firstname || "Rider"}
                className="w-full h-full object-cover"
              />
            ) : (
              <>
                {ride?.user?.fullname?.firstname?.[0]}
                {ride?.user?.fullname?.lastname?.[0]}
              </>
            )}
          </div>
          <div>
            <h2 className="text-sm font-semibold leading-5">
              {ride?.user?.fullname?.firstname} {ride?.user?.fullname?.lastname}
            </h2>
            <p className="text-xs text-gray-500 flex items-center gap-1.5 flex-wrap">
              <span>{(Number(ride?.distance?.toFixed?.(2) || ride?.distance || 0) / 1000).toFixed(1)} Km</span>
              {counterSecondsLeft !== null && (
                <span className="inline-block bg-blue-100 text-blue-800 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                  Sent: {symbol} {ride.myCounterFare} ({counterSecondsLeft}s)
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="text-right">
          <div className="flex items-center justify-end gap-1">
            {riderSecondsLeft !== null && (
              <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-zinc-200 text-zinc-800">
                {riderSecondsLeft}s
              </span>
            )}
            <p className="font-bold text-base">
              {symbol} {ride?.fare}
            </p>
          </div>
          {ride?.offerDelta ? (
            <span
              className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                ride.offerDelta > 0
                  ? "bg-green-100 text-green-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {ride.offerDelta > 0
                ? `↑ +${symbol} ${ride.offerDelta}`
                : `↓ -${symbol} ${Math.abs(ride.offerDelta)}`}
            </span>
          ) : (
            <p className="text-[11px] text-gray-500">
              {ride?.paymentMethod || "Cash"} · Rider Offer
            </p>
          )}
        </div>
      </div>

      <div className="text-xs space-y-1 border-t pt-2">
        {ride?.bookingFor === "other" && ride?.passengerName && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 px-2 py-1 rounded text-[11px] font-medium mb-1">
            Passenger: {ride.passengerName} ({ride.passengerPhone})
          </div>
        )}
        <div className="flex items-center gap-2">
          <MapPinMinus size={14} className="shrink-0 text-green-600" />
          <span className="truncate font-medium">{ride?.pickup}</span>
        </div>
        <div className="flex items-center gap-2">
          <MapPinPlus size={14} className="shrink-0 text-red-600" />
          <span className="truncate font-medium">{ride?.destination}</span>
        </div>
      </div>

      <div className="flex items-center gap-2 pt-1">
        <input
          type="number"
          min="1"
          value={counterFare}
          onChange={(e) => setCounterFare(e.target.value)}
          placeholder="Your offer"
          className="w-28 bg-white border px-2.5 py-2 rounded-lg outline-none text-sm font-semibold"
        />
        <Button
          title={`Counter (${symbol} ${counterFare || 0})`}
          loading={loading}
          fun={() => onCounter(ride._id, counterFare)}
          classes={"bg-blue-600 text-white text-xs py-2"}
        />
      </div>

      <div className="flex gap-2">
        <Button
          title={"Ignore"}
          loading={loading}
          fun={() => onIgnore(ride._id)}
          classes={"bg-white text-zinc-900 border border-zinc-300 text-xs py-2"}
        />
        <Button
          title={`Accept ${symbol} ${ride?.fare || 0}`}
          fun={() => onAccept(ride)}
          loading={loading}
          classes={"bg-green-600 text-white text-xs py-2"}
        />
      </div>
    </div>
  );
}

function NewRide({
  rideData,
  pendingRides = [],
  setPendingRides,
  otp,
  setOtp,
  showBtn,
  showPanel,
  setShowPanel,
  showPreviousPanel,
  loading,
  acceptRide,
  sendCounterBid,
  ignorePendingRide,
  endRide,
  cancelRide,
  verifyOTP,
  etaToPickup = null,
  error,
}) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (showBtn !== "accept" || pendingRides.length === 0) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (setPendingRides) {
        setPendingRides((prev) => {
          const active = prev.filter((r) => !r.offerExpiresAt || r.offerExpiresAt > current);
          if (active.length === 0 && prev.length > 0) {
            setShowPanel(false);
            showPreviousPanel(true);
          }
          return active;
        });
      }
    }, 250);
    return () => clearInterval(timer);
  }, [showBtn, pendingRides.length, setPendingRides, setShowPanel, showPreviousPanel]);

  const currencySymbol = rideData?.currency?.symbol || "₦";
  const ridesToDisplay = pendingRides;
  const hasActiveTrip = showBtn === "otp" || showBtn === "end-ride";

  if (!showPanel) {
    return (
      <button
        type="button"
        onClick={() => {
          if (showPreviousPanel) showPreviousPanel(false);
          setShowPanel(true);
        }}
        title="Expand ride requests / trip panel"
        aria-label="Expand ride requests / trip panel"
        className="absolute bottom-2 right-4 z-30 flex items-center gap-1.5 bg-white hover:bg-zinc-50 text-zinc-700 px-3.5 py-2 rounded-full shadow-md border border-zinc-200 cursor-pointer"
      >
        {showBtn === "accept" && ridesToDisplay.length > 0 && (
          <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-green-600 text-white text-[11px] font-bold">
            {ridesToDisplay.length}
          </span>
        )}
        {hasActiveTrip && (
          <span className="w-2.5 h-2.5 rounded-full bg-green-600 animate-pulse" />
        )}
        <ChevronUp size={20} strokeWidth={2.5} />
      </button>
    );
  }

  return (
    <div className="bottom-0 translate-y-0 transition-all duration-300 absolute bg-white w-full rounded-t-xl p-4 pt-2 pb-14 max-h-[75vh] overflow-y-auto shadow-lg z-20">
      {/* Right collapse arrow for Ride Requests / Active Trip modal */}
      <div className="flex justify-end sticky top-0 bg-white z-10 pb-1">
        <button
          type="button"
          onClick={() => setShowPanel(false)}
          title="Collapse ride panel"
          aria-label="Collapse ride panel"
          className="p-1.5 -mr-1 rounded-full hover:bg-zinc-100 text-zinc-500 cursor-pointer"
        >
          <ChevronDown size={22} strokeWidth={2.5} />
        </button>
      </div>
      {showBtn === "accept" ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-base font-bold">
              Nearby Ride Requests ({ridesToDisplay.length})
            </h1>
          </div>

          {ridesToDisplay.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4 text-center bg-zinc-50 rounded-xl border border-zinc-200">
              No nearby ride requests right now. Stay online to receive new requests.
            </p>
          ) : (
            ridesToDisplay.map((ride) => (
              <PendingRideCard
                key={ride._id}
                ride={ride}
                now={now}
                loading={loading}
                onAccept={acceptRide}
                onCounter={sendCounterBid}
                onIgnore={ignorePendingRide}
              />
            ))
          )}
        </div>
      ) : (
        <div>
          <div className="flex justify-between items-center pb-4 pt-2">
            <div className="flex items-center gap-3">
              <div className="my-2 select-none rounded-full w-11 h-11 bg-green-500 mx-auto flex items-center justify-center overflow-hidden shrink-0">
                {rideData?.user?.profileImage ? (
                  <img
                    src={resolveAssetUrl(rideData.user.profileImage)}
                    alt={rideData?.user?.fullname?.firstname || "Rider"}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <h1 className="text-lg text-white">
                    {rideData?.user?.fullname?.firstname?.[0]}
                    {rideData?.user?.fullname?.lastname?.[0]}
                  </h1>
                )}
              </div>

              <div>
                <h1 className="text-lg font-semibold leading-6">
                  {rideData?.user?.fullname?.firstname}{" "}
                  {rideData?.user?.fullname?.lastname}
                </h1>
                <p className="text-xs text-gray-500 ">
                  {rideData?.user?.phone || rideData?.user?.email}
                </p>
              </div>
            </div>

            <div className="text-right">
              <h1 className="font-semibold text-lg">
                {currencySymbol} {rideData?.fare}
              </h1>
              <p className="text-xs text-gray-500 ">
                {(Number(rideData?.distance?.toFixed?.(2) || rideData?.distance || 0) / 1000).toFixed(1)} Km
              </p>
            </div>
          </div>

          <div className="flex gap-2 mb-2">
            <Button
              type={"link"}
              path={`/captain/chat/${rideData?._id}`}
              title={"Send a message..."}
              icon={<SendHorizontal strokeWidth={1.5} size={18} />}
              classes={"bg-zinc-100 font-medium text-sm text-zinc-950"}
            />
            <div className="flex items-center justify-center w-14 rounded-md bg-zinc-100">
              <a
                href={
                  "tel:" +
                  (rideData?.bookingFor === "other" && rideData?.passengerPhone
                    ? rideData.passengerPhone
                    : rideData?.user?.phone)
                }
              >
                <PhoneCall size={18} strokeWidth={2} color="black" />
              </a>
            </div>
          </div>
          {rideData?.bookingFor === "other" && rideData?.passengerName && (
            <div className="mb-2 bg-amber-50 border border-amber-200 text-amber-900 text-xs px-3 py-1.5 rounded-lg font-medium">
              Booked for: {rideData.passengerName} ({rideData.passengerPhone})
            </div>
          )}

          <div>
            <div className="flex items-center gap-3 border-t-2 py-2 px-2">
              <MapPinMinus size={18} />
              <div>
                <h1 className="text-lg font-semibold leading-5">
                  {rideData?.pickup?.split(", ")[0]}
                </h1>
                <p className="text-xs text-gray-800">{rideData?.pickup}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 border-t-2 py-2 px-2">
              <MapPinPlus size={18} />
              <div>
                <h1 className="text-lg font-semibold leading-5">
                  {rideData?.destination?.split(", ")[0]}
                </h1>
                <p className="text-xs text-gray-800">{rideData?.destination}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 border-t-2 py-2 px-2">
              <PaymentIcon method={rideData?.paymentMethod} size={18} />
              <div>
                <h1 className="text-lg font-semibold leading-6">
                  {currencySymbol} {rideData?.fare}
                </h1>
                <p className="text-xs text-gray-800 ">
                  {rideData?.paymentMethod || "Cash"}
                  {rideData?.paymentMethod === "Card" &&
                    (rideData?.paymentStatus === "paid_online" ? (
                      <span className="ml-1.5 inline-block bg-emerald-100 text-emerald-800 text-[10px] font-semibold px-1.5 py-0.5 rounded-full">
                        Paid online ✓
                      </span>
                    ) : (
                      <span className="ml-1.5 inline-block bg-amber-100 text-amber-800 text-[10px] font-semibold px-1.5 py-0.5 rounded-full">
                        Awaiting online payment
                      </span>
                    ))}
                </p>
              </div>
            </div>
          </div>

          {showBtn == "otp" ? (
            <>
              {etaToPickup && (
                <div className="mb-2 text-center bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold py-2 rounded-lg">
                  {etaToPickup.arrived
                    ? "You have arrived at pickup — enter rider OTP"
                    : `${etaToPickup.minutes} min away from rider pickup (${etaToPickup.km} km)`}
                </div>
              )}
              <input
                type="number"
                minLength={6}
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder={"Enter 6-digit OTP"}
                className="w-full bg-zinc-100 px-4 py-3 rounded-lg outline-none text-sm mb-2"
              />
              {error && (
                <p className="text-red-500 text-xs mb-2 text-center">{error}</p>
              )}
              {String(otp).trim().length === 6 ? (
                <Button title={"Start Ride"} loading={loading} fun={verifyOTP} classes={"bg-green-600"} />
              ) : (
                <p className="text-xs text-zinc-500 text-center py-2">
                  Enter the 6-digit OTP from the rider to show the Start Ride button
                </p>
              )}
              {cancelRide && (
                <Button
                  title={"Cancel Ride"}
                  fun={cancelRide}
                  loading={loading}
                  classes={"bg-red-600 mt-2"}
                />
              )}
            </>
          ) : (
            <Button
              title={"End Ride"}
              fun={endRide}
              loading={loading}
              classes={"bg-green-600 "}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default NewRide;
