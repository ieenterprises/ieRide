const { getBackendMode } = require("../lib/backend-config");
const { ensureUploadDir } = require("../lib/storage");

const mode = getBackendMode();
console.log(`ieRide DATA_BACKEND mode: ${mode}`);

if (mode === "postgres") {
  const { ensurePgSchema } = require("../lib/db-adapter");
  ensureUploadDir();
  ensurePgSchema()
    .then(() => console.log("Connected to PostgreSQL & verified schema"))
    .catch((err) => console.error("Failed to connect to PostgreSQL:", err.message));
  module.exports = { mode };
} else if (mode === "firebase") {
  const { getFirebaseAdmin } = require("../lib/firebase-admin");
  try {
    getFirebaseAdmin();
    console.log("Connected to Firebase (Auth / Firestore / Storage)");
  } catch (err) {
    console.error("Failed to initialize Firebase:", err.message);
  }
  module.exports = { mode };
} else if (mode === "local") {
  ensureUploadDir();
  console.log("Using local disk persistence (DATA_BACKEND=local)");
  module.exports = { mode };
} else {
  const mongoose = require("mongoose");
  const MONGO_DB = {
    production: { url: process.env.MONGODB_PROD_URL, type: "Atlas" },
    development: { url: process.env.MONGODB_DEV_URL, type: "Compass" },
  };
  const environment = process.env.ENVIRONMENT || "development";
  mongoose
    .connect(MONGO_DB[environment].url)
    .then(() => console.log("Connected to Mongo DB", MONGO_DB[environment].type))
    .catch(() => console.log("Failed to connect to MongoDB"));
  module.exports = mongoose.connection;
}
