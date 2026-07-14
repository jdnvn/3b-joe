import { mkdirSync, writeFileSync, readFileSync, existsSync } from "fs";

const today = (await Bun.stdin.text()).trim();
console.error(`Analyzing HN screenshot for date: ${today}`);

const screenshotPath = `/storage/workflow-storage/screenshots/${today}.png`;
if (!existsSync(screenshotPath)) {
  console.error(`Screenshot not found at ${screenshotPath}`);
  process.exit(1);
}

const imageBytes = readFileSync(screenshotPath);
const base64Image = Buffer.from(imageBytes).toString("base64");
console.error(`Loaded screenshot: ${base64Image.length} chars of base64`);

const notesDir = "/storage/workflow-storage/notes";
mkdirSync(notesDir, { recursive: true });

// Call Anthropic Claude with vision to analyze the screenshot
const response = await fetch("https://api.anthropic.com/v1/messages", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "anthropic-version": "2023-06-01",
  },
  body: JSON.stringify({
    model: "claude-sonnet-4-20250514",
    max_tokens: 2000,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: base64Image,
            },
          },
          {
            type: "text",
            text: `You are a sharp technology analyst. This is a screenshot of the Hacker News homepage from ${today}. Analyze the visible stories and discussions to identify the most important and relevant trends of the day for a working technologist.

Write your analysis as a concise markdown document with:
- A brief summary of the overall mood/themes on HN today
- 3-5 key trends or stories worth paying attention to, each with a short explanation of why it matters
- A "Things to watch" section with emerging topics that could become significant

Be opinionated and insightful. Skip trivial items. Focus on what matters for someone building technology.

Output ONLY the markdown content, no code fences.`,
          },
        ],
      },
    ],
  }),
});

if (!response.ok) {
  const err = await response.text();
  console.error(`Anthropic API error: ${response.status} ${err}`);
  process.exit(1);
}

const data = await response.json();
const analysis = data.content[0].text;

// Write markdown file with date-based filename
const filename = `${notesDir}/${today}.md`;
const markdown = `---
date: ${today}
---

# HN Trends — ${today}

${analysis}
`;

writeFileSync(filename, markdown);
console.error(`Wrote analysis to ${filename}`);

// Output confirmation so downstream knows we succeeded
console.log("ok");
