# AI Photo Generator — Vercel + Google Sign-In + BYOK Gemini

This app is now split into two pieces:

- **`index.html`** — your original app, with Google Sign-In added and the
  direct-to-Gemini calls replaced with calls to your own backend.
- **`api/`** — three tiny Vercel serverless functions that verify the
  signed-in user and proxy their **own** Gemini API key to Google. Your key
  is never used; each user brings and stores their own free key.

Nobody can generate anything until they (1) sign in with Google and (2)
paste their own free Gemini API key once. After that it's remembered for
them.

## 1. Create a Firebase project (for Google Sign-In + storage)

1. Go to https://console.firebase.google.com → **Add project** (free, no
   billing required for what we're using).
2. In the new project, go to **Build → Authentication → Get started →
   Sign-in method → Google → Enable**.
3. Go to **Build → Firestore Database → Create database** (start in
   production mode, pick any region).
4. Go to **Project settings (gear icon) → General → Your apps → Add app →
   Web (`</>`)**. Register it (no need for Firebase Hosting). Copy the
   `firebaseConfig` object it gives you — you'll need it in step 3 below.
5. Still in Project settings, go to the **Service accounts** tab → **Generate
   new private key**. This downloads a JSON file — keep it secret, you'll
   paste its contents into Vercel in step 4.

## 2. Add your Firebase domain to authorized domains

Authentication → Settings → Authorized domains → add your future Vercel
domain once you have it (e.g. `your-app.vercel.app`). `localhost` is already
allowed by default for local testing.

## 3. Fill in your Firebase web config in `index.html`

Open `index.html`, find this block near the top of the `<script
type="module">` section, and replace the placeholders with the values from
step 1.4:

```js
const firebaseConfig = {
    apiKey: "YOUR_FIREBASE_WEB_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT_ID.appspot.com",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID"
};
```

These values are public identifiers (not secrets) — they're meant to ship in
client-side code, same as any Firebase web app.

## 4. Deploy to Vercel

1. Push this folder to a GitHub repo, then **Import Project** in Vercel, or
   run `vercel` from this folder with the Vercel CLI.
2. In Vercel → your project → **Settings → Environment Variables**, add:
   - `FIREBASE_SERVICE_ACCOUNT` — paste the **entire contents** of the JSON
     file you downloaded in step 1.5, as one line (it's just JSON, Vercel
     stores it fine as a single env var value).
3. Deploy (or redeploy after adding the env var).

That's it — no Gemini key of yours goes into Vercel at all.

## 5. Optional: lock down Firestore rules

`firestore.rules` is included and restricts each user's stored key to that
same user if the client ever queried Firestore directly (it currently
doesn't — your serverless functions use the Admin SDK, which bypasses these
rules). Deploy it from the Firebase console (Firestore → Rules tab) or via
the Firebase CLI (`firebase deploy --only firestore:rules`) for
defense-in-depth.

## How it works end to end

1. A visitor opens the app and clicks **Sign in with Google** (Firebase
   Authentication, client-side).
2. If they've never connected a key, a modal asks them to paste one, with a
   link to https://aistudio.google.com/app/apikey (free, no credit card).
3. `POST /api/key` verifies their Firebase login, does a cheap validation
   call to Google, and saves the key in Firestore under `users/{their-uid}`.
4. When they generate an image or copy, the frontend calls
   `POST /api/gemini-proxy` with their Firebase ID token. The function
   verifies the token, looks up **that user's own key** from Firestore, and
   forwards the request to Gemini. The key is never sent to any browser.
5. Every user's usage counts against their own free Gemini quota
   (currently roughly 10 requests/min, 500/day on Flash models — check
   https://aistudio.google.com for current limits). Yours is never touched.

## Notes / things you may want to add later

- **Rate limiting per user** isn't implemented beyond Google's own per-key
  free-tier caps — since each user pays with their own key, this mostly
  protects them from themselves, not you.
- **Key removal**: `DELETE /api/key` is already implemented server-side if
  you want to add a "disconnect my key" button in the UI later.
- If you outgrow the free tier limits, users can add billing to their own
  Google Cloud project from the AI Studio dashboard — nothing on your end
  changes.
