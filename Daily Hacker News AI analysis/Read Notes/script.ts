import { readdirSync, readFileSync, existsSync } from "fs";

const notesDir = "/workflow_storage/notes";

const notes: { filename: string; date: string; content: string }[] = [];

if (existsSync(notesDir)) {
  const files = readdirSync(notesDir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .reverse(); // newest first

  for (const file of files) {
    const content = readFileSync(`${notesDir}/${file}`, "utf-8");
    const date = file.replace(".md", "");
    notes.push({ filename: file, date, content });
  }
}

console.log(JSON.stringify(notes));
