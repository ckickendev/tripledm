// Models are untrusted code. "sandbox" without allow-same-origin gives them no access to our
// cookies or API, even when someone opens the address directly. The rest blocks the network.
// public/_headers holds a copy for the models in this repository. A test compares the two.
export const MODEL_POLICY = [
  "sandbox allow-scripts",
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval' blob:",
  "worker-src blob:",
  "style-src 'unsafe-inline'",
  "font-src data:",
  "img-src data: blob:",
  "media-src data: blob:",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
].join("; ");
