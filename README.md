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

## How the prototype works

- MediaPipe EfficientDet runs in the browser and keeps camera frames local.
- The first version supports common detector labels such as bottle, laptop, backpack and tennis racket.
- Glasses and a few less common items are shown in the polished demo scene so the pitch remains reliable while the custom detector is being improved.
- The service worker, manifest and icon are included in `public/` for PWA installability.
