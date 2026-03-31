const admin = require('firebase-admin');

let firestoreDb = null;
let realtimeDb = null;

function initFirebase() {
  const serviceAccount = {
    project_id: process.env.FIREBASE_PROJECT_ID,
    private_key: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    client_email: process.env.FIREBASE_CLIENT_EMAIL,
  };

  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      databaseURL: process.env.FIREBASE_DATABASE_URL,
      // ✅ BUG FIX: storageBucket is required for Firebase Storage uploads
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
    });
  }

  firestoreDb = admin.firestore();
  realtimeDb = admin.database();

  console.log("✅ Firebase initialized");
  console.log(`📦 Storage bucket: ${process.env.FIREBASE_STORAGE_BUCKET || '⚠️  NOT SET — uploads will fail!'}`);
}

function getFirestore() {
  return firestoreDb;
}

function getRealtimeDb() {
  return realtimeDb;
}

module.exports = { initFirebase, getFirestore, getRealtimeDb };