const path = require("path");

/**
 * Resolves the active backend mode from environment variables.
 * Priority: explicit DATA_BACKEND / DB_TYPE -> DATABASE_URL (postgres) -> FIREBASE_PROJECT_ID (firebase) -> local disk fallback.
 */
function getBackendMode() {
  const explicit = (process.env.DATA_BACKEND || process.env.DB_TYPE || "").trim().toLowerCase();
  if (["firebase", "postgres", "local", "mongodb"].includes(explicit)) {
    return explicit;
  }
  if (process.env.DATABASE_URL) {
    return "postgres";
  }
  if (process.env.FIREBASE_PROJECT_ID || process.env.FIREBASE_SERVICE_ACCOUNT) {
    return "firebase";
  }
  return "local";
}

function getDataDir() {
  return process.env.DATA_DIR || path.join(__dirname, "..", "data");
}

function getUploadDir() {
  return process.env.UPLOAD_DIR || path.join(getDataDir(), "uploads");
}

module.exports = {
  getBackendMode,
  getDataDir,
  getUploadDir,
  isFirebaseMode: () => getBackendMode() === "firebase",
  isPostgresMode: () => getBackendMode() === "postgres",
  isLocalMode: () => getBackendMode() === "local",
  isMongoMode: () => getBackendMode() === "mongodb",
};
