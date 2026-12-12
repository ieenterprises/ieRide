import { useState } from "react";
import {
  ArrowLeft,
  Banknote,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Landmark,
} from "lucide-react";

const PAYMENT_OPTIONS = [
  {
    id: "Cash",
    title: "Cash",
    description: "Pay the driver directly in cash",
    icon: Banknote,
  },
  {
    id: "Transfer",
    title: "Bank Transfer",
    description: "Pay via instant bank transfer",
    icon: Landmark,
  },
  {
    id: "Card",
    title: "Card / Pay Online",
    description: "Pay securely in-app with Paystack (local & international cards)",
    icon: CreditCard,
  },
];

function SelectPayment({
  showPanel,
  setShowPanel,
  showPreviousPanel,
  showNextPanel,
  selectedPayment,
  setSelectedPayment,
}) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div
      className={`${
        showPanel ? (collapsed ? "bottom-0 translate-y-[calc(100%-44px)]" : "bottom-0 translate-y-0") : "-bottom-[70%]"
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
            setShowPanel(false);
            showPreviousPanel(true);
          }}
          className="p-1.5 rounded-full hover:bg-zinc-100"
          title="Back to vehicles"
        >
          <ArrowLeft size={18} />
        </button>
        <h2 className="text-lg font-bold">Select Payment Type</h2>
      </div>

      <div className="space-y-2 pb-2">
        {PAYMENT_OPTIONS.map((option) => {
          const Icon = option.icon;
          const isSelected = selectedPayment === option.id;
          return (
            <div
              key={option.id}
              onClick={() => {
                setSelectedPayment(option.id);
                setCollapsed(false);
                setShowPanel(false);
                showNextPanel(true);
              }}
              className={`cursor-pointer flex items-center gap-3 p-3.5 rounded-xl border-2 transition-all ${
                isSelected
                  ? "border-black bg-zinc-50"
                  : "border-zinc-100 bg-zinc-50 hover:border-black"
              }`}
            >
              <div className="w-10 h-10 rounded-full bg-white border flex items-center justify-center shrink-0">
                <Icon size={20} />
              </div>
              <div>
                <h3 className="font-semibold text-sm">{option.title}</h3>
                <p className="text-xs text-gray-600">{option.description}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default SelectPayment;
