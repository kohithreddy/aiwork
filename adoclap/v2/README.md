# ADO Voice Copilot — Cinematic v2

An isolated visual prototype for the voice-first onboarding flow.

## Flow

1. Say **“Hey ADO”** using Chrome/Edge speech recognition, or choose the no-microphone preview.
2. Watch the six real application agents initialize.
3. Say or type **“log analysis”**.
4. Select a local folder using the File System Access API or directory-input fallback.
5. Preview deployment and continue to the existing command center.

## Development

The source is `v2/src/app.ts`; generated JavaScript is emitted to `v2/static/app.js`.
Use the root scripts `npm run check` and `npm run build`. FastAPI serves the preview at `/v2`.

The experience has no runtime dependencies. It uses Canvas 2D, native dialog, browser speech recognition, and native folder APIs with reduced-motion and keyboard fallbacks.

The ADO center mark and service icons are official Microsoft/Azure DevOps SVG assets sourced from the URLs used by Azure DevOps and Microsoft Learn, then served locally under `v2/static/assets` for reliable same-origin rendering.
