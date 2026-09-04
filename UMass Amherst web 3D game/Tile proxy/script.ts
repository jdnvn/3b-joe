// Proxies Google Photorealistic 3D Tiles so the API key never reaches the browser.
// The attached connector injects the key on requests to tile.googleapis.com.

const raw = new Uint8Array(await new Response(Bun.stdin.stream()).arrayBuffer());

function findHeaderEnd(buf: Uint8Array): number {
  for (let i = 0; i + 3 < buf.length; i++) {
    if (buf[i] === 13 && buf[i + 1] === 10 && buf[i + 2] === 13 && buf[i + 3] === 10) return i;
  }
  return buf.length;
}

const head = new TextDecoder().decode(raw.slice(0, findHeaderEnd(raw)));
const requestLine = head.split('\r\n')[0] ?? '';
const target = requestLine.split(' ')[1] ?? '/';

const v1 = target.indexOf('/v1/');
let googlePath = v1 >= 0 ? target.slice(v1) : '/v1/3dtiles/root.json';
// The route runtime drops query strings, so the game encodes them into the
// path as /__q__/<query>/t.<ext> (trailing filename only preserves the
// extension for the client-side parser); reassemble the real query here.
const qMarker = googlePath.indexOf('/__q__/');
if (qMarker !== -1) {
  let encoded = googlePath.slice(qMarker + 7);
  const lastSlash = encoded.lastIndexOf('/');
  if (lastSlash !== -1) encoded = encoded.slice(0, lastSlash);
  googlePath = `${googlePath.slice(0, qMarker)}?${encoded}`;
}
// never forward a client-supplied key; the connector adds the real one
googlePath = googlePath.replace(/([?&])key=[^&]*/g, '$1').replace(/[?&]+$/, '').replace(/\?&/, '?');

const res = await fetch('https://tile.googleapis.com' + googlePath);
const contentType = res.headers.get('content-type') || 'application/octet-stream';
console.error(
  JSON.stringify({ target: target.slice(0, 200), googlePath: googlePath.slice(0, 200), status: res.status }),
);

let body: Uint8Array;
if (contentType.includes('json')) {
  // Normalize URIs to origin-absolute /v1/... paths; the game client remaps
  // them onto this proxy's own base path (branch-prefix aware) via preprocessURL.
  let text = await res.text();
  text = text.replaceAll('https://tile.googleapis.com/v1/', '/v1/');
  body = new TextEncoder().encode(text);
} else {
  body = new Uint8Array(await res.arrayBuffer());
}

const header =
  `HTTP/1.1 ${res.status} ${res.ok ? 'OK' : 'Error'}\r\n` +
  `content-type: ${contentType}\r\n` +
  `content-length: ${body.length}\r\n` +
  `cache-control: public, max-age=86400\r\n` +
  `\r\n`;
process.stdout.write(header);
process.stdout.write(Buffer.from(body));
