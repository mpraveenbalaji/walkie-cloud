// Configure the WebSocket signaling server URL for split deployments (e.g. Vercel frontend + Render backend).
// Leave empty ('') when running locally or on a single server (defaults to the current origin).
// Example: signalingUrl: 'https://walkie-cloud-signaling.onrender.com'
window.WALKIE_CONFIG = {
  signalingUrl: 'https://walkie-cloud-signaling.onrender.com',
};
