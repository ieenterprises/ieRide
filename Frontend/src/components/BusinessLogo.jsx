export const COMPANY_LOGO_URL =
  "https://raw.githubusercontent.com/ieenterprises/logo/main/Company%20Logo%203.png";

export function BusinessLogo({ size = 36, className = "" }) {
  return (
    <div
      className={className}
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        overflow: "hidden",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <img
        src={COMPANY_LOGO_URL}
        alt="ieRide Logo"
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
        }}
      />
    </div>
  );
}

export default BusinessLogo;
