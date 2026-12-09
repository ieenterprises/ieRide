import { useState } from "react";
import { ArrowLeft, ChevronDown, ChevronUp, User, Users } from "lucide-react";
import Button from "./Button";

function SelectRider({
  showPanel,
  setShowPanel,
  showPreviousPanel,
  showNextPanel,
  bookingFor,
  setBookingFor,
  passengerName,
  setPassengerName,
  passengerPhone,
  setPassengerPhone,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [error, setError] = useState("");

  const handleContinueOther = () => {
    if (!passengerName.trim() || !passengerPhone.trim()) {
      setError("Please enter the passenger's name and phone number.");
      return;
    }
    setError("");
    setBookingFor("other");
    setCollapsed(false);
    setShowPanel(false);
    showNextPanel(true);
  };

  return (
    <div
      className={`${
        showPanel
          ? collapsed
            ? "bottom-0 translate-y-[calc(100%-44px)]"
            : "bottom-0 translate-y-0"
          : "-bottom-[75%]"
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

      <div className="flex items-center gap-2 mb-3">
        <button
          type="button"
          onClick={() => {
            setCollapsed(false);
            setShowPanel(false);
            showPreviousPanel(true);
          }}
          className="p-1.5 rounded-full hover:bg-zinc-100"
          title="Back to vehicles"
        >
          <ArrowLeft size={18} />
        </button>
        <h2 className="text-lg font-bold">Who is riding?</h2>
      </div>

      <div className="space-y-2 pb-2">
        <div
          onClick={() => {
            setError("");
            setBookingFor("self");
            setCollapsed(false);
            setShowPanel(false);
            showNextPanel(true);
          }}
          className={`cursor-pointer flex items-center gap-3 p-3.5 rounded-xl border-2 transition-all ${
            bookingFor === "self"
              ? "border-black bg-zinc-50"
              : "border-zinc-100 bg-zinc-50 hover:border-black"
          }`}
        >
          <div className="w-10 h-10 rounded-full bg-white border flex items-center justify-center shrink-0">
            <User size={20} />
          </div>
          <div>
            <h3 className="font-semibold text-sm">For Me (Self)</h3>
            <p className="text-xs text-gray-600">I am taking this ride myself</p>
          </div>
        </div>

        <div
          onClick={() => setBookingFor("other")}
          className={`cursor-pointer p-3.5 rounded-xl border-2 transition-all ${
            bookingFor === "other"
              ? "border-black bg-zinc-50"
              : "border-zinc-100 bg-zinc-50 hover:border-black"
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white border flex items-center justify-center shrink-0">
              <Users size={20} />
            </div>
            <div>
              <h3 className="font-semibold text-sm">For Someone Else</h3>
              <p className="text-xs text-gray-600">
                Book for another person and share driver details
              </p>
            </div>
          </div>

          {bookingFor === "other" && (
            <div className="mt-3 space-y-2" onClick={(e) => e.stopPropagation()}>
              <input
                type="text"
                value={passengerName}
                onChange={(e) => setPassengerName(e.target.value)}
                placeholder="Passenger full name"
                className="w-full bg-white border px-3 py-2 rounded-lg text-sm outline-black"
              />
              <input
                type="tel"
                value={passengerPhone}
                onChange={(e) => setPassengerPhone(e.target.value)}
                placeholder="Passenger phone number"
                className="w-full bg-white border px-3 py-2 rounded-lg text-sm outline-black"
              />
              {error && <p className="text-xs text-red-600">{error}</p>}
              <Button title="Continue to Payment" fun={handleContinueOther} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SelectRider;
