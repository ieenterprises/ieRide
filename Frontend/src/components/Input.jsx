import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

function Input({ label, type, name, placeholder, defaultValue, register, error, options, disabled }) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";
  const resolvedType = isPassword ? (showPassword ? "text" : "password") : type || "text";

  return (
    <div className="my-2">
      <h1 className="font-semibold ">{label}</h1>
      {type == "select" ? (
        <select
          {...register(name)}
          defaultValue={defaultValue}
          className="w-full inline-block bg-zinc-100 px-4 py-3 rounded-lg outline-none text-sm my-1"
        >
          {options.map((option) => {
            return (
              <option key={option} value={option.toLowerCase()} className="w-full">
                {option}
              </option>
            );
          })}
        </select>
      ) : (
        <div className="relative my-1">
          <input
            {...register(name)}
            type={resolvedType}
            placeholder={placeholder || label}
            className={`w-full bg-zinc-100 px-4 py-3 rounded-lg outline-none text-sm ${
              isPassword ? "pr-11" : ""
            } ${disabled ? "cursor-not-allowed select-none text-zinc-400" : ""}`}
            disabled={disabled}
            defaultValue={defaultValue}
          />
          {isPassword && !disabled && (
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-800 p-1"
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          )}
        </div>
      )}
      {error && <p className="text-xs text-red-500">{error.message}</p>}
    </div>
  );
}

export default Input;
