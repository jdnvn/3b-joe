export type Section = { seconds: number; title: string };
export type Chunk = { text: string; speaker: string; section: string; seconds: number };

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
};

function decode(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&([a-zA-Z]+);/g, (m, name) => ENTITIES[name] ?? m);
}

function blocks(html: string): string[] {
  const out: string[] = [];
  const re = /<(h[1-6]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    // Some episodes put a whole transcript in one <p>, separated by <br>.
    for (const part of m[2].split(/<br\s*\/?>/i)) {
      const text = decode(part.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
      if (text) out.push(text);
    }
  }
  return out;
}

const HEADING = /^\(?(\d{1,2}):(\d{2}):(\d{2})\)?\s*[–—-]\s*(.+)$/;
const SPEAKER = /^[A-Z][\p{L}.'’-]*(?: [A-Z][\p{L}.'’-]*){0,3}$/u;
// Older episodes label turns as "Dwarkesh Patel 0:02:12" instead of a bare name.
const SPEAKER_AT = /^([A-Z][\p{L}.'’-]*(?: [A-Z][\p{L}.'’-]*){0,3})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/u;

export function youtubeId(html: string): string | null {
  return html.match(/youtu\.be\/([\w-]{6,})/)?.[1] ?? html.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{6,})/)?.[1] ?? null;
}

export function parsePost(html: string, target = 1400): { kind: "transcript" | "essay"; chunks: Chunk[] } {
  const all = blocks(html);

  // Substack posts open with a summary, sponsors, and a parenthesised timestamp
  // index; the transcript proper starts at the first unparenthesised time heading.
  let start = all.findIndex((b) => /^Transcript$/i.test(b));
  if (start >= 0) start += 1;
  else {
    start = all.findIndex((b, i) => {
      const m = b.match(HEADING);
      return !!m && !b.startsWith("(") && all.slice(i).some((c) => c.length > 200);
    });
  }

  const transcript = start >= 0;
  const body = (transcript ? all.slice(start) : dropSponsors(all)).filter((b) => !/^Timestamps$/i.test(b));

  const chunks: Chunk[] = [];
  let section = "";
  let seconds = 0;
  let speaker = "";
  let buffer: string[] = [];
  let bufSpeaker = "";
  let length = 0;

  const flush = () => {
    if (!buffer.length) return;
    chunks.push({ text: buffer.join("\n\n"), speaker: bufSpeaker, section, seconds });
    buffer = [];
    length = 0;
  };

  for (const block of body) {
    const heading = block.match(HEADING);
    if (heading && block.length < 200) {
      flush();
      seconds = Number(heading[1]) * 3600 + Number(heading[2]) * 60 + Number(heading[3]);
      section = heading[4].trim();
      continue;
    }
    const labelled = block.match(SPEAKER_AT);
    if (transcript && labelled) {
      speaker = labelled[1];
      const [, , a, b, c] = labelled;
      const time = c
        ? Number(a) * 3600 + Number(b) * 60 + Number(c)
        : Number(a) * 60 + Number(b);
      if (!buffer.length) seconds = time;
      continue;
    }
    if (transcript && block.length < 40 && SPEAKER.test(block) && !/[.?!,]$/.test(block)) {
      speaker = block;
      continue;
    }
    if (!buffer.length) bufSpeaker = speaker;
    buffer.push(speaker ? `${speaker}: ${block}` : block);
    length += block.length;
    if (length >= target) flush();
  }
  flush();

  return { kind: transcript ? "transcript" : "essay", chunks: chunks.filter((c) => c.text.length > 120) };
}

function dropSponsors(all: string[]): string[] {
  const start = all.findIndex((b) => /^Sponsors?$/i.test(b));
  if (start < 0) return all;
  const rest = all.slice(start + 1);
  const end = rest.findIndex((b) => b.length > 300);
  return [...all.slice(0, start), ...(end < 0 ? [] : rest.slice(end))];
}
