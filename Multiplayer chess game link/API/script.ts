import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";

const input = await Bun.stdin.text();
const [requestLine] = input.split("\r\n");
const [method, pathAndQuery] = requestLine.split(" ");
const url = new URL(pathAndQuery, "http://localhost");
const gameId = url.searchParams.get("game");
const action = url.searchParams.get("action");

function respond(status: number, body: any) {
  const json = JSON.stringify(body);
  process.stdout.write(`HTTP/1.1 ${status} OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET,POST,OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nContent-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`);
}

if (method === "OPTIONS") {
  process.stdout.write(`HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET,POST,OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\n\r\n`);
  process.exit(0);
}

if (!gameId) { respond(400, { error: "missing game id" }); process.exit(0); }

mkdirSync("/storage/chess-games", { recursive: true });
const path = `/storage/chess-games/${gameId}.json`;
if (!existsSync(path)) { respond(404, { error: "game not found" }); process.exit(0); }

const game = JSON.parse(readFileSync(path, "utf-8"));

if (method === "GET") {
  respond(200, game);
} else if (method === "POST") {
  const bodyStart = input.indexOf("\r\n\r\n");
  const body = JSON.parse(input.slice(bodyStart + 4));

  // Action: claim a color
  if (action === "claim") {
    const { color, playerId } = body;
    if (!game.players) game.players = {};
    
    // Check if color is already taken by someone else
    if (game.players[color] && game.players[color] !== playerId) {
      respond(409, { error: "color taken" });
      process.exit(0);
    }
    
    game.players[color] = playerId;
    writeFileSync(path, JSON.stringify(game));
    respond(200, game);
    process.exit(0);
  }

  // Action: make a move
  if (game.status !== "active") { respond(400, { error: "game over" }); process.exit(0); }

  game.moves.push(body);
  game.fen = body.fen;
  if (body.gameOver) {
    game.status = body.gameOver;
    game.winner = body.winner;
  }
  writeFileSync(path, JSON.stringify(game));
  respond(200, game);
}
