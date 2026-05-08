import { randomUUID } from "crypto";
import { mkdirSync, writeFileSync } from "fs";

const input = await Bun.stdin.text();
const [requestLine] = input.split("\r\n");
const [, pathAndQuery] = requestLine.split(" ");
const url = new URL(pathAndQuery, "http://localhost");
const branch = url.searchParams.get("branch") || "";

const id = randomUUID().slice(0, 8);
const game = {
  id,
  fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  moves: [],
  status: "active",
  createdAt: Date.now(),
};

mkdirSync("/storage/chess-games", { recursive: true });
writeFileSync(`/storage/chess-games/${id}.json`, JSON.stringify(game));

const gameUrl = `/chess/play?game=${id}${branch ? "&branch=" + branch : ""}`;
const body = JSON.stringify({ url: gameUrl, id });
process.stdout.write(`HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
