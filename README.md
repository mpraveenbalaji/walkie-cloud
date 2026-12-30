# Walkie Cloud (Clean-Room Clone)

A free, browser-based peer-to-peer walkie-talkie web app inspired by [walkie.cloud](https://walkie.cloud/), built with **Node.js**, **Express 5**, **WebSockets (`ws`)**, **WebRTC**, and the **Web Audio API**.

## Features

- **Channel-based P2P voice** — Enter any custom channel name and click **Join** to connect with others via WebRTC mesh audio.
- **Push-to-Talk (PTT) & Talk Lock** — Hold the big circular PTT button (or configurable keyboard hotkey, default `Space`), or toggle **Talk Lock** for hands-free broadcasting.
- **Live Text Chat & Event Console** — Monospace readout console showing join/leave events, soundboard plays, and chat messages (up to 500 chars).
- **Unlocked Soundboard** — Built-in Web Audio synthesized sound effects (Roger, Chirp, Alert, Chime, Static, Horn, Over, Radar) broadcast to everyone in the channel.
- **Favorite Channels** — Star channels to save them for quick-join on the home screen and menu drawer.
- **Shareable Channel Links** — Click to copy `/?channel=<name>` (also supports `/c/<name>`).
- **Radio Audio Settings** — Toggle Roger beep, PTT click/squelch, output volume slider, and microphone selector.
- **Profile & Light/Dark Mode** — Set your callsign, badge color, and toggle dark mode (`.adlDark`).
- **Responsive Layout** — Adapts smoothly across mobile, desktop, and compact landscape viewports.

## Run Locally

```bash
cd walkie-cloud
npm install
npm start
```

Open `http://localhost:3000` in two browser tabs (or two devices on the same network) and join the same channel name.

## Deploy to Vercel + Render

Vercel serverless functions do not support persistent WebSocket servers, so the app is configured for a clean split deploy:

1. **Deploy the signaling backend on Render (free tier):**
   - Push `walkie-cloud/` to a GitHub repository.
   - On [Render](https://render.com), click **New → Blueprint** and select the repo (it reads `render.yaml` automatically).
   - Copy your deployed service URL (e.g. `https://walkie-cloud-signaling.onrender.com`).

2. **Point the frontend to your backend:**
   - Open `public/config.js` and set:
     ```js
     window.WALKIE_CONFIG = {
       signalingUrl: 'https://walkie-cloud-signaling.onrender.com',
     };
     ```
   - Commit and push the change.

3. **Deploy the frontend on Vercel:**
   - On [Vercel](https://vercel.com), click **Add New → Project** and import the same repository.
   - Leave framework preset as **Other** — `vercel.json` automatically serves `public/` and rewrites `/c/:name` links.
   - Click **Deploy**.

> **Tip:** You can also test any backend URL on the fly without editing `config.js` by opening `https://your-app.vercel.app/?server=wss://your-backend.onrender.com`.

## API Endpoints

- `GET /api/health` — Server status, active channel count, and peer count.
- `GET /api/channel/:name` — Check if a channel is active and how many peers are in it.
