import { useState } from "react";
import { Star } from "lucide-react";
import Button from "./Button";

const RATING_LABELS = {
  1: "1 ★ Poor (Negative)",
  2: "2 ★ Fair (Negative)",
  3: "3 ★ Average",
  4: "4 ★ Good (Positive)",
  5: "5 ★ Excellent (Positive)",
};

function RateDriverModal({ isOpen, captainName, onSubmit, onSkip, loading }) {
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState("");

  if (!isOpen) return null;

  return (
    <div className="absolute inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-xl">
        <h2 className="text-xl font-bold text-center mb-1">Ride Completed!</h2>
        <p className="text-sm text-gray-600 text-center mb-4">
          How was your ride with <span className="font-semibold">{captainName || "your driver"}</span>?
        </p>

        <div className="flex justify-center gap-2 mb-2">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              className="p-1 transition-transform hover:scale-110"
            >
              <Star
                size={32}
                className={
                  star <= rating
                    ? "fill-yellow-400 text-yellow-400"
                    : "text-gray-300"
                }
              />
            </button>
          ))}
        </div>
        <p
          className={`text-xs font-semibold text-center mb-3 ${
            rating <= 2 ? "text-red-600" : rating === 3 ? "text-amber-600" : "text-green-600"
          }`}
        >
          {RATING_LABELS[rating]}
        </p>

        <textarea
          rows={3}
          value={review}
          onChange={(e) => setReview(e.target.value)}
          placeholder="Share positive or negative feedback about your driver..."
          className="w-full bg-zinc-100 rounded-lg p-3 text-sm outline-none mb-4 resize-none"
        />

        <div className="flex gap-2">
          <Button
            title="Skip"
            fun={onSkip}
            classes="bg-zinc-200 text-zinc-900"
          />
          <Button
            title="Submit Rating"
            loading={loading}
            fun={() => onSubmit(rating, review)}
          />
        </div>
      </div>
    </div>
  );
}

export default RateDriverModal;
