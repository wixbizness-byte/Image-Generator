// GET    /api/key -> { hasKey: boolean }
// POST   /api/key -> { apiKey: string } saves/validates the user's own Gemini key
// DELETE /api/key -> removes the saved key
const { verifyRequest, getFirestore } = require('./_firebaseAdmin');

async function keyLooksValid(apiKey) {
  // Cheap sanity check against Google's own API before we save anything.
  // Uses the free "list models" endpoint, which costs no generation quota.
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    return res.ok;
  } catch (err) {
    return false;
  }
}

module.exports = async function handler(req, res) {
  let decoded;
  try {
    decoded = await verifyRequest(req);
  } catch (err) {
    return res.status(err.statusCode || 401).json({ error: err.message });
  }

  const db = getFirestore();
  const docRef = db.collection('users').doc(decoded.uid);

  if (req.method === 'GET') {
    const snap = await docRef.get();
    const hasKey = !!(snap.exists && snap.data().geminiApiKey);
    return res.status(200).json({ hasKey });
  }

  if (req.method === 'POST') {
    const { apiKey } = req.body || {};
    if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length < 10) {
      return res.status(400).json({ error: 'That doesn\u2019t look like a valid Gemini API key.' });
    }
    const trimmed = apiKey.trim();

    const valid = await keyLooksValid(trimmed);
    if (!valid) {
      return res.status(400).json({
        error: 'Google rejected that key. Double-check you copied it correctly from Google AI Studio.',
      });
    }

    await docRef.set(
      {
        geminiApiKey: trimmed,
        email: decoded.email || null,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return res.status(200).json({ hasKey: true });
  }

  if (req.method === 'DELETE') {
    await docRef.set({ geminiApiKey: null }, { merge: true });
    return res.status(200).json({ hasKey: false });
  }

  res.setHeader('Allow', 'GET, POST, DELETE');
  return res.status(405).json({ error: 'Method not allowed.' });
};
