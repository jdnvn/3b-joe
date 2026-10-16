import { Resvg } from "@resvg/resvg-js";

const logo = await Bun.file("./logo.svg").text();
const logoData = `data:image/svg+xml;base64,${Buffer.from(logo).toString("base64")}`;
const F = "Liberation Sans";

function shadowText(
  x: number,
  y: number,
  text: string,
  size: number,
  fill: string,
  weight = "bold",
  spacing = 0,
) {
  const attrs = `font-family="${F}" font-size="${size}" font-weight="${weight}" letter-spacing="${spacing}"`;
  return `<text x="${x + 3}" y="${y + 3}" ${attrs} fill="#001b3d" fill-opacity="0.55">${text}</text>
    <text x="${x}" y="${y}" ${attrs} fill="${fill}">${text}</text>`;
}

function buddy(x: number, y: number, name: string, dim: boolean) {
  return `<circle cx="${x + 5}" cy="${y - 4}" r="4.5" fill="${dim ? "#b9b4a4" : "#3ac13a"}"/>
    <text x="${x + 18}" y="${y}" font-family="${F}" font-size="17" fill="${dim ? "#8d897c" : "#1b1b1b"}">${name}</text>`;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="#0a3573"/>
      <stop offset="0.55" stop-color="#1d5da3"/>
      <stop offset="1" stop-color="#3a86c8"/>
    </linearGradient>
    <linearGradient id="tb" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0058e6"/>
      <stop offset="0.08" stop-color="#3a93ff"/>
      <stop offset="0.4" stop-color="#288eff"/>
      <stop offset="0.88" stop-color="#127dff"/>
      <stop offset="1" stop-color="#0262ee"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.2" cy="0.15" r="0.8">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.28"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <g opacity="0.12"><image x="640" y="330" width="620" height="344" href="${logoData}"/></g>

  <image x="72" y="66" width="196" height="109" href="${logoData}"/>
  ${shadowText(72, 300, "Retro AIM", 104, "#ffffff", "bold", -2)}
  ${shadowText(72, 356, "web messenger", 44, "#ffd873", "bold", 1)}
  <text x="74" y="412" font-family="${F}" font-size="27" fill="#d6e8ff">Instant messaging like it&#39;s 2001 &#8212; buddy lists,</text>
  <text x="74" y="448" font-family="${F}" font-size="27" fill="#d6e8ff">away messages, door slams and all.</text>

  <rect x="74" y="492" width="330" height="46" rx="23" fill="#001c3f" fill-opacity="0.45" stroke="#8dc3ff" stroke-opacity="0.6"/>
  <text x="100" y="522" font-family="${F}" font-size="22" font-weight="bold" fill="#e9f4ff" letter-spacing="1">joe.original.3b.run/aim</text>

  <g transform="translate(700 120)">
    <rect x="6" y="10" width="420" height="392" rx="9" fill="#001227" fill-opacity="0.45"/>
    <rect width="420" height="392" rx="9" fill="#ece9d8" stroke="#0831d9"/>
    <path d="M0 9a9 9 0 0 1 9-9h402a9 9 0 0 1 9 9v22H0Z" fill="url(#tb)"/>
    <text x="14" y="23" font-family="${F}" font-size="15" font-weight="bold" fill="#ffffff">Buddy List &#8212; SkaterBoi2001</text>
    <rect x="380" y="6" width="19" height="19" rx="3" fill="#c13a1b" stroke="#ffffff" stroke-opacity="0.6"/>
    <text x="386" y="21" font-family="${F}" font-size="14" font-weight="bold" fill="#ffffff">x</text>

    <rect x="8" y="39" width="404" height="26" fill="#ece9d8"/>
    <text x="14" y="57" font-family="${F}" font-size="14" fill="#1b1b1b">My AIM   People   Help</text>

    <rect x="8" y="70" width="404" height="238" fill="#ffffff" stroke="#808080"/>
    <text x="20" y="94" font-family="${F}" font-size="17" font-weight="bold" fill="#1b1b1b">Buddies (3/5)</text>
    ${buddy(34, 122, "xXcyberpunkXx", false)}
    ${buddy(34, 150, "dialup_dave", false)}
    ${buddy(34, 178, "sk8rgrl_99", false)}
    <text x="20" y="212" font-family="${F}" font-size="17" font-weight="bold" fill="#1b1b1b">Offline (2)</text>
    ${buddy(34, 240, "ICQfan1998", true)}
    ${buddy(34, 268, "netscape_navi", true)}
    <text x="20" y="298" font-family="${F}" font-size="15" font-style="italic" fill="#5a5a5a">Away: brb, mom needs the phone</text>

    <rect x="8" y="318" width="404" height="62" fill="#ece9d8"/>
    <rect x="18" y="330" width="120" height="34" rx="4" fill="#f6f3e6" stroke="#003c74"/>
    <text x="46" y="352" font-family="${F}" font-size="16" fill="#1b1b1b">Send IM</text>
    <rect x="150" y="330" width="120" height="34" rx="4" fill="#f6f3e6" stroke="#003c74"/>
    <text x="176" y="352" font-family="${F}" font-size="16" fill="#1b1b1b">Get Info</text>
  </g>
</svg>`;

const png = new Resvg(svg, {
  font: { fontDirs: ["/usr/share/fonts"], loadSystemFonts: true, defaultFontFamily: F },
}).render().asPng();

const head = [
  "HTTP/1.1 200 OK",
  "Content-Type: image/png",
  `Content-Length: ${png.length}`,
  "Cache-Control: public, max-age=3600",
  "",
  "",
].join("\r\n");
process.stdout.write(head);
process.stdout.write(png);
