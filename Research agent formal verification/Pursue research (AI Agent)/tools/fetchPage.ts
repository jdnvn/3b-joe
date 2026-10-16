import { tool } from "ai";
import { z } from "zod";

const MAX_CHARS = 40_000;

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export default tool({
  description:
    "Fetch a URL and return its readable text content (HTML stripped to plain text, truncated to 40k chars). Use for reading papers, blog posts, and docs found via searchWeb.",
  inputSchema: z.object({ url: z.string().url() }),
  execute: async ({ url }) => {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "user-agent": "3b-research-agent/1.0", accept: "text/html,application/xhtml+xml,text/plain,*/*" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return { error: `HTTP ${res.status} ${res.statusText}` };
    const type = res.headers.get("content-type") ?? "";
    const body = await res.text();
    const text = type.includes("html") ? htmlToText(body) : body;
    return {
      url: res.url,
      contentType: type,
      truncated: text.length > MAX_CHARS,
      text: text.slice(0, MAX_CHARS),
    };
  },
});
