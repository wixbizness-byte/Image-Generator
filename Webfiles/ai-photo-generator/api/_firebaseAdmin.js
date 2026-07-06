// Shared Firebase Admin SDK setup, reused by every serverless function.
// Uses a service account JSON stored in the FIREBASE_SERVICE_ACCOUNT env var
// (never committed to git, set directly in Vercel's dashboard).
const admin = require('firebase-admin');

function getAdminApp() {
  if (admin.apps.length) return admin.app();

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT env var is missing. Set it in Vercel Project Settings > Environment Variables.'
    );
  }

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(raw);
  } catch (err) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT env var is not valid JSON.');
  }

  return admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

// Verifies the Firebase ID token sent by the client in the
// "Authorization: Bearer <token>" header. Throws if missing/invalid.
async function verifyRequest(req) {
  const header = req.headers.authorization || '';
  const idToken = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!idToken) {
    const err = new Error('Missing Authorization bearer token.');
    err.statusCode = 401;
    throw err;
  }

  const app = getAdminApp();
  try {
    const decoded = await admin.auth(app).verifyIdToken(idToken);
    return decoded; // contains decoded.uid, decoded.email, etc.
  } catch (err) {
    const wrapped = new Error('Invalid or expired sign-in token. Please sign in again.');
    wrapped.statusCode = 401;
    throw wrapped;
  }
}

function getFirestore() {
  const app = getAdminApp();
  return admin.firestore(app);
}

module.exports = { getAdminApp, verifyRequest, getFirestore };
