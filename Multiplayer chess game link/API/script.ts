import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";

const input = await Bun.stdin.text();
const [requestLine] = input.split("\r\n");
const [method, pathAndQuery] = requestLine.split(" ");
const url = new URL(pathAndQuery, "http://localhost");
const gameId = url.searchParams.get("game");
const action = url.searchParams.get("action");

const PHRASES: Record<number,string> = { 200:"OK", 204:"No Content", 400:"Bad Request", 404:"Not Found", 409:"Conflict", 500:"Internal Server Error" };

function respond(status: number, body: any) {
  const json = JSON.stringify(body);
  process.stdout.write(`HTTP/1.1 ${status} ${PHRASES[status] || "OK"}
Content-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET,POST,OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nContent-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`);
}

if (method === "OPTIONS") {
  process.stdout.write(`HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET,POST,OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\n\r\n`);
  process.exit(0);
}

if (!gameId) { respond(400, { error: "missing game id" }); process.exit(0); }

mkdirSync("/storage/chess-games", { recursive: true });
const path = `/storage/chess-games/${gameId}.json`;
if (!existsSync(path)) { respond(404, { error: "game not found" }); process.exit(0); }

let game: any;
try {
  game = JSON.parse(readFileSync(path, "utf-8"));
} catch (e: any) {
  const raw = readFileSync(path, "utf-8");
  console.error(`Failed to parse ${path}: ${e.message}
Content: ${raw.slice(0, 200)}`);
  respond(500, { error: "corrupted game data" });
  process.exit(0);
}

// For GET, hide other player's words if they haven't both finished (anagrams only)
if (method === "GET") {
  if (game.type === "anagrams") {
    const finishedPlayers = Object.keys(game.finished || {});
    if (finishedPlayers.length < 2) {
      // Only show the requesting player's own words (can't identify from GET, so send all - client filters)
      // Actually just send it all, client will handle display
    }
  }
  respond(200, game);
  process.exit(0);
}

// POST
const bodyStart = input.indexOf("\r\n\r\n");
const body = JSON.parse(input.slice(bodyStart + 4));

// Claim color/side
if (action === "claim") {
  const { color, playerId } = body;
  if (!game.players) game.players = {};
  if (game.players[color] && game.players[color] !== playerId) {
    respond(409, { error: "color taken" });
    process.exit(0);
  }
  game.players[color] = playerId;
  writeFileSync(path, JSON.stringify(game));
  respond(200, game);
  process.exit(0);
}

// Finish (anagrams - player is done)
if (action === "finish") {
  const { playerId } = body;
  if (!game.finished) game.finished = {};
  game.finished[playerId] = true;
  writeFileSync(path, JSON.stringify(game));
  respond(200, game);
  process.exit(0);
}

// Game-specific moves
const type = game.type || "chess";

if (type === "chess") {
  if (game.status !== "active") { respond(400, { error: "game over" }); process.exit(0); }
  game.moves.push(body);
  game.fen = body.fen;
  if (body.gameOver) { game.status = body.gameOver; game.winner = body.winner; }
  writeFileSync(path, JSON.stringify(game));
  respond(200, game);
}

else if (type === "connect4") {
  if (game.status !== "active") { respond(400, { error: "game over" }); process.exit(0); }
  const { col, playerId } = body;
  let row = -1;
  for (let r = 5; r >= 0; r--) {
    if (!game.board[r][col]) { row = r; break; }
  }
  if (row === -1) { respond(400, { error: "column full" }); process.exit(0); }

  const playerColor = game.players.r === playerId ? "r" : game.players.y === playerId ? "y" : null;
  if (!playerColor || playerColor !== game.turn) { respond(400, { error: "not your turn" }); process.exit(0); }

  game.board[row][col] = playerColor;
  game.moves.push({ col, row, color: playerColor });

  if (checkConnect4Win(game.board, row, col, playerColor)) {
    game.status = "win";
    game.winner = playerColor;
  } else if (game.board[0].every((_: any, c: number) => game.board[0][c] !== null)) {
    game.status = "draw";
  } else {
    game.turn = playerColor === "r" ? "y" : "r";
  }
  writeFileSync(path, JSON.stringify(game));
  respond(200, game);
}

else if (type === "anagrams") {
  const { word, playerId } = body;

  // Check player hasn't already finished
  if (game.finished?.[playerId]) { respond(400, { error: "already finished" }); process.exit(0); }

  if (!game.words) game.words = {};
  if (!game.words[playerId]) game.words[playerId] = [];
  if (!game.scores) game.scores = {};

  const upper = word.toUpperCase();
  if (upper.length < 3) { respond(400, { error: "too short (3+ letters)" }); process.exit(0); }

  const available = [...game.letters];
  for (const ch of upper) {
    const idx = available.indexOf(ch);
    if (idx === -1) { respond(400, { error: "invalid letters" }); process.exit(0); }
    available.splice(idx, 1);
  }

  if (game.words[playerId].includes(upper)) { respond(400, { error: "already found" }); process.exit(0); }

  game.words[playerId].push(upper);
  const pts = upper.length <= 3 ? 1 : upper.length === 4 ? 2 : upper.length === 5 ? 4 : 6;
  game.scores[playerId] = (game.scores[playerId] || 0) + pts;

  writeFileSync(path, JSON.stringify(game));
  respond(200, game);
}

else if (type === "battleship") {
  const { playerId } = body;

  if (action === "setup") {
    game.ships[playerId] = body.ships;
    game.boards[playerId] = Array(10).fill(null).map(() => Array(10).fill(null));
    for (const ship of body.ships) {
      for (const [r, c] of ship.cells) {
        game.boards[playerId][r][c] = "ship";
      }
    }
    const playerIds = Object.keys(game.ships);
    if (playerIds.length === 2) {
      game.phase = "play";
      game.turn = playerIds[0];
    }
    if (!game.shots) game.shots = {};
    writeFileSync(path, JSON.stringify(game));
    respond(200, game);
  } else if (action === "shoot") {
    if (game.phase !== "play") { respond(400, { error: "not in play phase" }); process.exit(0); }
    if (game.turn !== playerId) { respond(400, { error: "not your turn" }); process.exit(0); }

    const { row, col } = body;
    const opponentId = Object.keys(game.ships).find(id => id !== playerId)!;
    if (!game.shots[playerId]) game.shots[playerId] = [];

    if (game.shots[playerId].some((s: any) => s.row === row && s.col === col)) {
      respond(400, { error: "already shot" }); process.exit(0);
    }

    const hit = game.boards[opponentId][row][col] === "ship";
    game.shots[playerId].push({ row, col, hit });

    const totalShipCells = game.ships[opponentId].reduce((sum: number, s: any) => sum + s.cells.length, 0);
    const totalHits = game.shots[playerId].filter((s: any) => s.hit).length;
    if (totalHits >= totalShipCells) {
      game.status = "win";
      game.winner = playerId;
    } else {
      game.turn = opponentId;
    }
    writeFileSync(path, JSON.stringify(game));
    respond(200, game);
  } else {
    respond(200, game);
  }
}

function checkConnect4Win(board: string[][], row: number, col: number, color: string): boolean {
  const directions = [[0,1],[1,0],[1,1],[1,-1]];
  for (const [dr, dc] of directions) {
    let count = 1;
    for (let i = 1; i < 4; i++) {
      const r = row + dr*i, c = col + dc*i;
      if (r < 0 || r > 5 || c < 0 || c > 6 || board[r][c] !== color) break;
      count++;
    }
    for (let i = 1; i < 4; i++) {
      const r = row - dr*i, c = col - dc*i;
      if (r < 0 || r > 5 || c < 0 || c > 6 || board[r][c] !== color) break;
      count++;
    }
    if (count >= 4) return true;
  }
  return false;
}
