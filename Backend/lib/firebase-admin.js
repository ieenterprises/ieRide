let adminInstance = null;

/**
 * Lazily initializes Firebase Admin SDK for Auth, Firestore, and Cloud Storage.
 */
function getFirebaseAdmin() {
  if (adminInstance) return adminInstance;

  const admin = require("firebase-admin");
  if (admin.apps.length === 0) {
    const config = {};

    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
      const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
      config.credential = admin.credential.cert(serviceAccount);
    } else if (process.env.FIREBASE_PROJECT_ID) {
      config.credential = admin.credential.applicationDefault();
      config.projectId = process.env.FIREBASE_PROJECT_ID;
    }

    if (process.env.FIREBASE_STORAGE_BUCKET) {
      config.storageBucket = process.env.FIREBASE_STORAGE_BUCKET;
    }

    admin.initializeApp(config);
  }

  adminInstance = admin;
  return adminInstance;
}

function getFirestore() {
  return getFirebaseAdmin().firestore();
}

module.exports = {
  getFirebaseAdmin,
  getFirestore,
};
