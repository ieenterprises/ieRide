const fs = require("fs");
const path = require("path");
const { getBackendMode, getUploadDir } = require("./backend-config");

/**
 * Ensures the local persistent upload directory exists.
 */
function ensureUploadDir() {
  const dir = getUploadDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

/**
 * Saves a file to Firebase Cloud Storage (when DATA_BACKEND=firebase)
 * or to the persistent disk directory (when DATA_BACKEND=postgres or local).
 */
async function saveFile(filename, buffer, contentType = "application/octet-stream") {
  const safeName = `${Date.now()}-${path.basename(filename)}`;
  const mode = getBackendMode();

  if (mode === "firebase") {
    const { getFirebaseAdmin } = require("./firebase-admin");
    const admin = getFirebaseAdmin();
    const bucket = admin.storage().bucket();
    const file = bucket.file(`uploads/${safeName}`);
    await file.save(buffer, { contentType });
    return { provider: "firebase", path: `uploads/${safeName}`, filename: safeName };
  }

  const dir = ensureUploadDir();
  const targetPath = path.join(dir, safeName);
  await fs.promises.writeFile(targetPath, buffer);
  return { provider: "disk", path: targetPath, filename: safeName };
}

async function readFile(filePath) {
  const mode = getBackendMode();
  if (mode === "firebase") {
    const { getFirebaseAdmin } = require("./firebase-admin");
    const admin = getFirebaseAdmin();
    const [contents] = await admin.storage().bucket().file(filePath).download();
    return contents;
  }
  return fs.promises.readFile(filePath);
}

async function deleteFile(filePath) {
  const mode = getBackendMode();
  if (mode === "firebase") {
    const { getFirebaseAdmin } = require("./firebase-admin");
    const admin = getFirebaseAdmin();
    await admin.storage().bucket().file(filePath).delete({ ignoreNotFound: true });
    return;
  }
  if (fs.existsSync(filePath)) {
    await fs.promises.unlink(filePath);
  }
}

module.exports = {
  ensureUploadDir,
  saveFile,
  readFile,
  deleteFile,
};
