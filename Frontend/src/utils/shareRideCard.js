import { COMPANY_LOGO_URL } from "../components/BusinessLogo";

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
  const words = String(text || "").split(/\s+/);
  let line = "";
  let lineCount = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      line = words[i];
      y += lineHeight;
      lineCount += 1;
      if (lineCount >= maxLines - 1) {
        const remaining = [line, ...words.slice(i + 1)].join(" ");
        let trimmed = remaining;
        while (ctx.measureText(`${trimmed}...`).width > maxWidth && trimmed.length > 0) {
          trimmed = trimmed.slice(0, -1);
        }
        ctx.fillText(trimmed.length < remaining.length ? `${trimmed}...` : trimmed, x, y);
        return y + lineHeight;
      }
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
  }
  return y + lineHeight;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function generateRideCardBlob({
  confirmedRideData,
  pickupLocation,
  destinationLocation,
  currencySymbol,
  paymentMethod,
  passengerName,
  passengerPhone,
}) {
  const W = 800;
  const H = 940;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // Card Background
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, W, H);

  // Outer White Card
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, 28, 28, W - 56, H - 56, 28);
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header Pill with Round ieRide Logo
  const logoImg = await loadImage(COMPANY_LOGO_URL);
  ctx.fillStyle = "#111827";
  roundRect(ctx, 28, 28, W - 56, 128, 28);
  ctx.fill();
  ctx.fillRect(28, 110, W - 56, 46);

  // White circle badge behind logo
  ctx.save();
  ctx.beginPath();
  ctx.arc(96, 92, 34, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.clip();
  if (logoImg) {
    ctx.drawImage(logoImg, 64, 60, 64, 64);
  }
  ctx.restore();

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 36px system-ui, -apple-system, sans-serif";
  ctx.fillText("ieRide", 146, 96);
  ctx.fillStyle = "#9ca3af";
  ctx.font = "600 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("VERIFIED DRIVER & TRIP PASS", 146, 122);

  // OTP Badge
  ctx.fillStyle = "#10b981";
  roundRect(ctx, W - 245, 62, 185, 60, 14);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px system-ui, sans-serif";
  ctx.fillText("RIDE OTP", W - 186, 84);
  ctx.font = "bold 26px system-ui, sans-serif";
  ctx.fillText(String(confirmedRideData?.otp || "------"), W - 205, 112);

  let y = 195;

  // Passenger Banner (if booked for someone else)
  const pName = confirmedRideData?.passengerName || passengerName;
  const pPhone = confirmedRideData?.passengerPhone || passengerPhone;
  if ((confirmedRideData?.bookingFor === "other" || pName) && pName) {
    ctx.fillStyle = "#fffbeb";
    roundRect(ctx, 56, y, W - 112, 58, 12);
    ctx.fill();
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#92400e";
    ctx.font = "bold 18px system-ui, sans-serif";
    ctx.fillText(`Passenger: ${pName} (${pPhone || ""})`, 76, y + 36);
    y += 80;
  }

  // Driver & Vehicle Section
  ctx.fillStyle = "#f1f5f9";
  roundRect(ctx, 56, y, W - 112, 165, 18);
  ctx.fill();

  const driverName = `${confirmedRideData?.captain?.fullname?.firstname || ""} ${
    confirmedRideData?.captain?.fullname?.lastname || ""
  }`.trim();
  const vehicle = confirmedRideData?.captain?.vehicle || {};

  ctx.fillStyle = "#64748b";
  ctx.font = "bold 14px system-ui, sans-serif";
  ctx.fillText("DRIVER DETAILS", 80, y + 34);

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 28px system-ui, sans-serif";
  ctx.fillText(driverName || "Assigned Driver", 80, y + 72);

  ctx.fillStyle = "#334155";
  ctx.font = "600 20px system-ui, sans-serif";
  ctx.fillText(`Phone: ${confirmedRideData?.captain?.phone || "N/A"}`, 80, y + 106);
  ctx.fillText(
    `Vehicle: ${vehicle.color || ""} ${(vehicle.type || "").toUpperCase()}  •  Plate: ${
      vehicle.number || "N/A"
    }`,
    80,
    y + 138
  );

  y += 195;

  // Route Section
  ctx.fillStyle = "#64748b";
  ctx.font = "bold 14px system-ui, sans-serif";
  ctx.fillText("TRIP ROUTE", 56, y);
  y += 28;

  // Pickup
  ctx.beginPath();
  ctx.arc(72, y + 10, 9, 0, Math.PI * 2);
  ctx.fillStyle = "#16a34a";
  ctx.fill();
  ctx.fillStyle = "#0f172a";
  ctx.font = "600 20px system-ui, sans-serif";
  y = wrapText(ctx, pickupLocation, 98, y + 16, W - 165, 28, 2);
  y += 18;

  // Destination
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(64, y + 2, 16, 16);
  ctx.fillStyle = "#0f172a";
  ctx.font = "600 20px system-ui, sans-serif";
  y = wrapText(ctx, destinationLocation, 98, y + 16, W - 165, 28, 2);

  // Fare & Payment Footer
  const footerY = H - 155;
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(56, footerY - 20);
  ctx.lineTo(W - 56, footerY - 20);
  ctx.stroke();

  ctx.fillStyle = "#64748b";
  ctx.font = "bold 14px system-ui, sans-serif";
  ctx.fillText("AGREED FARE & PAYMENT", 56, footerY + 12);

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 36px system-ui, sans-serif";
  ctx.fillText(
    `${currencySymbol} ${confirmedRideData?.fare || 0}`,
    56,
    footerY + 56
  );

  ctx.fillStyle = "#334155";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText(
    `Payment: ${confirmedRideData?.paymentMethod || paymentMethod}`,
    W - 260,
    footerY + 52
  );

  ctx.fillStyle = "#94a3b8";
  ctx.font = "500 14px system-ui, sans-serif";
  ctx.fillText(`Generated by ieRide • ${new Date().toLocaleString()}`, 56, H - 52);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

export function openPrintableRidePdf({
  confirmedRideData,
  pickupLocation,
  destinationLocation,
  currencySymbol,
  paymentMethod,
  passengerName,
  passengerPhone,
}) {
  const driverName = `${confirmedRideData?.captain?.fullname?.firstname || ""} ${
    confirmedRideData?.captain?.fullname?.lastname || ""
  }`.trim();
  const vehicle = confirmedRideData?.captain?.vehicle || {};
  const pName = confirmedRideData?.passengerName || passengerName;
  const pPhone = confirmedRideData?.passengerPhone || passengerPhone;

  const win = window.open("", "_blank", "width=720,height=900");
  if (!win) return;

  win.document.write(`<!doctype html>
  <html>
    <head>
      <title>ieRide Trip Details - OTP ${confirmedRideData?.otp || ""}</title>
      <style>
        body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; color: #0f172a; }
        .card { max-width: 600px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 16px; overflow: hidden; }
        .header { background: #111827; color: #fff; padding: 20px 24px; display: flex; align-items: center; justify-content: space-between; }
        .brand { display: flex; align-items: center; gap: 12px; }
        .logo { width: 46px; height: 46px; border-radius: 50%; background: #fff; object-fit: contain; padding: 2px; }
        .otp { background: #10b981; color: #fff; padding: 8px 16px; border-radius: 10px; font-weight: 700; font-size: 18px; }
        .body { padding: 24px; }
        .box { background: #f1f5f9; border-radius: 12px; padding: 16px; margin-bottom: 16px; }
        .label { font-size: 12px; font-weight: 700; color: #64748b; text-transform: uppercase; margin-bottom: 4px; }
        .row { margin-bottom: 10px; font-size: 15px; }
        .footer { border-top: 1px solid #e2e8f0; padding-top: 14px; display: flex; justify-content: space-between; align-items: center; }
        @media print { body { padding: 0; } }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <div class="brand">
            <img class="logo" src="${COMPANY_LOGO_URL}" alt="ieRide" />
            <div>
              <div style="font-size:22px;font-weight:800;">ieRide</div>
              <div style="font-size:12px;color:#9ca3af;">VERIFIED DRIVER & TRIP PASS</div>
            </div>
          </div>
          <div class="otp">OTP: ${confirmedRideData?.otp || "------"}</div>
        </div>
        <div class="body">
          ${
            (confirmedRideData?.bookingFor === "other" || pName) && pName
              ? `<div class="box" style="background:#fffbeb;border:1px solid #fde68a;"><strong>Passenger:</strong> ${pName} (${pPhone || ""})</div>`
              : ""
          }
          <div class="box">
            <div class="label">Driver Details</div>
            <div style="font-size:20px;font-weight:700;margin-bottom:6px;">${driverName || "Assigned Driver"}</div>
            <div class="row"><strong>Phone:</strong> ${confirmedRideData?.captain?.phone || "N/A"}</div>
            <div class="row"><strong>Vehicle:</strong> ${vehicle.color || ""} ${(vehicle.type || "").toUpperCase()} • <strong>Plate:</strong> ${vehicle.number || "N/A"}</div>
          </div>
          <div class="row"><div class="label">Pickup</div>${pickupLocation}</div>
          <div class="row"><div class="label">Destination</div>${destinationLocation}</div>
          <div class="footer">
            <div><div class="label">Agreed Fare</div><strong style="font-size:24px;">${currencySymbol} ${confirmedRideData?.fare || 0}</strong></div>
            <div><div class="label">Payment</div><strong>${confirmedRideData?.paymentMethod || paymentMethod}</strong></div>
          </div>
        </div>
      </div>
      <script>window.onload = () => { window.print(); };</script>
    </body>
  </html>`);
  win.document.close();
}
