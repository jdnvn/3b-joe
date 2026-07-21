// Branded 1200x630 OpenGraph image for the Counsel legal chat app.
// Web-safe fonts only so it rasterizes reliably in social scrapers.

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="glowA" cx="14%" cy="0%" r="55%">
      <stop offset="0%" stop-color="#c9a96a" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#c9a96a" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowB" cx="100%" cy="100%" r="50%">
      <stop offset="0%" stop-color="#7c2d2d" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#7c2d2d" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="1200" height="630" fill="#f3efe6"/>
  <rect width="1200" height="630" fill="url(#glowA)"/>
  <rect width="1200" height="630" fill="url(#glowB)"/>

  <!-- frame -->
  <rect x="40" y="40" width="1120" height="550" fill="none" stroke="#d8cdb5" stroke-width="2"/>
  <rect x="52" y="52" width="1096" height="526" fill="none" stroke="#c9a96a" stroke-width="1" stroke-opacity="0.55"/>

  <!-- eyebrow -->
  <text x="96" y="150" font-family="'Courier New', monospace" font-size="22" letter-spacing="7" fill="#8a7c5f">A I &#160; C O N T R A C T &#160; L I F E C Y C L E</text>

  <!-- wordmark -->
  <text x="92" y="320" font-family="Georgia, 'Times New Roman', serif" font-size="150" font-weight="700" fill="#1c1812">Counsel<tspan fill="#7c2d2d">.</tspan></text>

  <!-- tagline -->
  <text x="96" y="400" font-family="Georgia, 'Times New Roman', serif" font-size="44" font-style="italic" fill="#5d5444">Your legal desk, on call.</text>

  <!-- subline -->
  <text x="96" y="470" font-family="Helvetica, Arial, sans-serif" font-size="26" fill="#6b5d45">Draft, store, read back, and stress-test agreements — instantly.</text>

  <!-- footer rule + chips -->
  <line x1="96" y1="520" x2="1104" y2="520" stroke="#d8cdb5" stroke-width="1"/>
  <text x="96" y="556" font-family="'Courier New', monospace" font-size="20" letter-spacing="2" fill="#7c2d2d">Draft  ·  Review  ·  Read back  ·  Export to Word</text>
</svg>`;

const body = svg;
const headers = [
  "HTTP/1.1 200 OK",
  "Content-Type: image/svg+xml; charset=utf-8",
  `Content-Length: ${Buffer.byteLength(body)}`,
  "Cache-Control: public, max-age=3600",
  "",
  "",
].join("\r\n");

process.stdout.write(headers + body);
