// Node 25+ compatibility guard for jsonwebtoken/buffer-equal-constant-time
const buffer = require("buffer");
if (!buffer.SlowBuffer) {
  buffer.SlowBuffer = buffer.Buffer;
}

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const socket = require("./socket");
const express = require("express");
const { createServer } = require("http");
const app = express();
const server = createServer(app);

socket.initializeSocket(server);

const cors = require("cors");
const cookieParser = require("cookie-parser");
const morgan = require("morgan");

const userRoutes = require("./routes/user.routes");
const captainRoutes = require("./routes/captain.routes");
const mapsRoutes = require("./routes/maps.routes");
const rideRoutes = require("./routes/ride.routes");
const mailRoutes = require("./routes/mail.routes");
const adminRoutes = require("./routes/admin.routes");
const paymentRoutes = require("./routes/payment.routes");
const { startExchangeRateAutoRefresh } = require("./services/exchangeRate.service");
const { loadSettingsFromDb } = require("./services/settings.service");
const keepServerRunning = require("./services/active.service");
const dbStream = require("./services/logging.service");
const { getBackendMode, getUploadDir } = require("./lib/backend-config");
const { ensureUploadDir } = require("./lib/storage");
const { ensureAdminAccount } = require("./lib/admin");
require("./config/db");
const PORT = process.env.PORT || 3000;

if (process.env.ENVIRONMENT == "production") {
  app.use(
    morgan(":method :url :status :response-time ms - :res[content-length]", {
      stream: dbStream,
    })
  );
} else {
  app.use(morgan("dev"));
}
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(
  express.json({
    limit: "25mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: "25mb" }));

ensureUploadDir();
app.use("/uploads", express.static(getUploadDir()));
app.get("/uploads/:filename", async (req, res, next) => {
  try {
    if (getBackendMode() !== "firebase") return next();
    const { readFile } = require("./lib/storage");
    const rawName = decodeURIComponent(req.params.filename || "");
    const buf = await readFile(`uploads/${rawName}`);
    const ext = path.extname(rawName).toLowerCase();
    const mimeMap = {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
      ".gif": "image/gif",
      ".pdf": "application/pdf",
    };
    if (mimeMap[ext]) res.setHeader("Content-Type", mimeMap[ext]);
    return res.send(buf);
  } catch {
    return next();
  }
});

if (process.env.ENVIRONMENT == "production" && process.env.SERVER_URL) {
  keepServerRunning();
}

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    app: "ieRide",
    backend: getBackendMode(),
  });
});

app.get("/reload", (req, res) => {
  res.json("Server Reloaded");
});

app.get("/.well-known/assetlinks.json", (req, res) => {
  const fingerprint = process.env.ANDROID_SHA256_FINGERPRINT || "";
  const fingerprints = fingerprint
    ? fingerprint.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  res.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "com.ieenterprises.ieride",
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ]);
});

app.use("/user", userRoutes);
app.use("/captain", captainRoutes);
app.use("/map", mapsRoutes);
app.use("/ride", rideRoutes);
app.use("/mail", mailRoutes);
app.use("/admin", adminRoutes);
app.use("/payment", paymentRoutes);

// Serve built React frontend when running inside the unified Docker/Render container
const frontendDistPath = path.join(__dirname, "..", "Frontend", "dist");
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
  app.get("*", (req, res) => {
    res.sendFile(path.join(frontendDistPath, "index.html"));
  });
} else {
  app.get("/", (req, res) => {
    res.json({ app: "ieRide", status: "running", backend: getBackendMode() });
  });
}

app.use((err, req, res, _next) => {
  console.error("Unhandled server error:", err);
  res.status(err.status || 500).json({
    message: err.message || "Internal Server Error",
  });
});

server.listen(PORT, () => {
  console.log(`ieRide server listening on port ${PORT} (backend: ${getBackendMode()})`);
  loadSettingsFromDb();
  ensureAdminAccount();
  startExchangeRateAutoRefresh();
});
