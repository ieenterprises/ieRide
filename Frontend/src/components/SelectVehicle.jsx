import { useState } from "react";
import { ArrowLeft, ChevronDown, ChevronUp } from "lucide-react";

const vehicles = [
  {
    id: 1,
    name: "Car",
    description: "Affordable, compact rides",
    type: "car",
    image: "car.png",
    price: 193.8,
  },
  {
    id: 2,
    name: "Bike",
    description: "Affordable, motorcycle rides",
    type: "bike",
    image: "bike.webp",
    price: 254.7,
  },
  {
    id: 3,
    name: "Auto",
    description: "Affordable, auto rides",
    type: "auto",
    image: "auto.webp",
    price: 200.0,
  },
  {
    id: 4,
    name: "Bus",
    description: "Affordable, bus rides",
    type: "bus",
    image: "bus.png",
    price: 450.0,
  },
];

function SelectVehicle({
  selectedVehicle,
  showPanel,
  setShowPanel,
  showPreviousPanel,
  showNextPanel,
  fare,
  currencySymbol = "₦",
}) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <>
      <div
        className={`${
          showPanel
            ? collapsed
              ? "bottom-0 translate-y-[calc(100%-44px)]"
              : "bottom-0 translate-y-0"
            : "-bottom-[65%]"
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
        <div className="flex items-center gap-2 mb-2">
          <button
            type="button"
            onClick={() => {
              setCollapsed(false);
              setShowPanel(false);
              showPreviousPanel(true);
            }}
            className="p-1.5 rounded-full hover:bg-zinc-100"
            title="Change locations"
          >
            <ArrowLeft size={18} />
          </button>
          <h2 className="text-base font-bold">Choose a ride</h2>
        </div>
        {vehicles.map((vehicle, index) => (
          <Vehicle
            key={vehicle.id}
            vehicle={vehicle}
            fare={fare}
            currencySymbol={currencySymbol}
            selectedVehicle={selectedVehicle}
            setShowPanel={setShowPanel}
            showNextPanel={showNextPanel}
          />
        ))}
      </div>
    </>
  );
}

const Vehicle = ({
  vehicle,
  selectedVehicle,
  fare,
  currencySymbol,
  setShowPanel,
  showNextPanel,
}) => {
  return (
    <div
      onClick={() => {
        selectedVehicle(vehicle.type);
        setShowPanel(false);
        showNextPanel(true);
      }}
      className="cursor-pointer my-1 flex items-center w-full  rounded-xl border-[3px] transition-all duration-150 border-zinc-100 bg-zinc-50 hover:border-black overflow-hidden"
    >
      <div className="py-4">
        <img
          src={`/${vehicle.image}`}
          className="w-28 scale-75 mix-blend-multiply"
        />
      </div>
      <div className="h-full w-full ">
        <h1 className="text-lg font-semibold leading-6">{vehicle.name}</h1>
        <p className="text-xs text-gray-800 ">{vehicle.description}</p>
      </div>
    </div>
  );
};
export default SelectVehicle;
