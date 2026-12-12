# Findr

Findr makes a physical surrounding searchable. Pick an object, point your camera around, and follow the real-time highlight.

## Run locally

```bash
npm install
npm run dev
```

## Deploy to Vercel

Import this folder as a Vite project. The defaults are already correct:

- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm install`

The live camera requires HTTPS on a phone. Vercel gives the app an HTTPS URL automatically. Add the URL to the phone home screen to install the PWA.

## Optional Gemini vision mode

For arbitrary descriptions such as “purple wrapper” or “my glasses,” add `GEMINI_API_KEY` to the Vercel project’s Environment Variables and redeploy. The browser sends a compressed frame to `/api/locate` about once per second while scanning; the key stays server-side. `GEMINI_MODEL` defaults to `gemini-2.5-flash` and can be changed in Vercel.

## How the prototype works

- MediaPipe EfficientDet runs in the browser and keeps camera frames local.
- The first version supports common detector labels such as bottle, laptop, backpack and tennis racket.
- The local detector is not open-vocabulary. With Gemini configured, the app adds open-vocabulary vision results for arbitrary descriptions and draws them over the live camera.
- The service worker, manifest and icon are included in `public/` for PWA installability.
