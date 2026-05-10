import { randomUUID } from "crypto";
import { mkdirSync, writeFileSync } from "fs";

const input = await Bun.stdin.text();
const [requestLine] = input.split("\r\n");
const [, pathAndQuery] = requestLine.split(" ");
const url = new URL(pathAndQuery, "http://localhost");
const branch = url.searchParams.get("branch") || "";
const type = url.searchParams.get("type") || "chess";

const id = randomUUID().slice(0, 8);

function initGame(type: string) {
  const base = { id, type, status: "active", createdAt: Date.now(), players: {} };
  switch (type) {
    case "chess":
      return { ...base, fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", moves: [] };
    case "connect4":
      // 6 rows x 7 cols, empty board, player 1 goes first
      return { ...base, board: Array(6).fill(null).map(() => Array(7).fill(null)), turn: "r", moves: [] };
    case "anagrams":
      // Generate 16 random letters (4x4 grid), weighted toward common letters
      const weighted = "EEEEEEEEEEEETTTTTTTTTAAAAAAAAOOOOOOOOIIIIIIIIINNNNNNNNSSSSSSSSRRRRRRRRHHHHHHHDDDDDLLLLLUUUUCCCCMMMMFFYYGGWWBBPPVVKJXQZ";
      const letters: string[] = [];
      for (let i = 0; i < 16; i++) letters.push(weighted[Math.floor(Math.random() * weighted.length)]);
      return { ...base, letters, scores: {}, words: {}, finished: {} }; // 80 seconds
    case "battleship":
      return { ...base, phase: "setup", boards: {}, shots: {}, ships: {} };
    default:
      return base;
  }
}

const game = initGame(type);
mkdirSync("/storage/chess-games", { recursive: true });
writeFileSync(`/storage/chess-games/${id}.json`, JSON.stringify(game));

const gameUrl = `/games/play?game=${id}${branch ? "&branch=" + branch : ""}`;
const body = JSON.stringify({ url: gameUrl, id });
process.stdout.write(`HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
