// POST /api/gemini-proxy
// Body: { model: "gemini-3.1-flash-image-preview", payload: { ...Gemini generateContent body... } }
//
// Verifies the caller's Firebase login, looks up THEIR OWN saved Gemini API key
// (never yours), and forwards the request to Google. The key never reaches the
// browser at any point.
const { verifyRequest, getFirestore } = require('./_firebaseAdmin');

// Allow-list of models this app is allowed to call, so a signed-in user can't
// repurpose your proxy to hit arbitrary Gemini endpoints with their own key.
const ALLOWED_MODELS = new Set([
  'gemini-3.1-flash-image-preview',
  'gemini-3-flash-preview',
]);

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: { message: 'Method not allowed.' } });
  }

  let decoded;
  try {
    decoded = await verifyRequest(req);
  } catch (err) {
    return res.status(err.statusCode || 401).json({ error: { message: err.message } });
  }

  const { model, payload } = req.body || {};
  if (!model || !ALLOWED_MODELS.has(model)) {
    return res.status(400).json({ error: { message: 'Unknown or unsupported model requested.' } });
  }
  if (!payload || typeof payload !== 'object') {
    return res.status(400).json({ error: { message: 'Missing request payload.' } });
  }

  const db = getFirestore();
  const snap = await db.collection('users').doc(decoded.uid).get();
  const apiKey = snap.exists ? snap.data().geminiApiKey : null;

  if (!apiKey) {
    return res.status(400).json({
      error: {
        message: 'No Gemini API key connected to your account yet. Add one from your free Google AI Studio account to start generating.',
        code: 'NO_API_KEY',
      },
    });
  }

  try {
    const googleRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );

    const data = await googleRes.json().catch(() => ({}));

    if (!googleRes.ok) {
      // Surface Google's own error message (e.g. invalid key, quota exceeded)
      // so the frontend can show something useful, without leaking the key.
      const message = data?.error?.message || `Gemini API error (status ${googleRes.status}).`;
      return res.status(googleRes.status).json({ error: { message } });
    }

    return res.status(200).json(data);
  } catch (err) {
    return res.status(502).json({ error: { message: 'Could not reach the Gemini API. Please try again.' } });
  }
};
