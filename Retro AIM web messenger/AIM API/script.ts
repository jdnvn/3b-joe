import { Database } from "bun:sqlite";
import { copyFileSync, existsSync, mkdtempSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const storedPath = "/storage/aim-data/aim.sqlite";
const workDir = mkdtempSync(join(tmpdir(), "aim-sqlite-"));
const localPath = join(workDir, "aim.sqlite");
// SQLite locking uses local files; the exclusive volume mount serializes snapshot publication.
for (const suffix of ["", "-wal", "-journal"]) {
  if (existsSync(storedPath + suffix)) copyFileSync(storedPath + suffix, localPath + suffix);
}
const db = new Database(localPath, { readwrite: true, create: true });
db.exec(`
  PRAGMA journal_mode = DELETE;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    screen_name TEXT NOT NULL,
    screen_name_norm TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    profile TEXT NOT NULL DEFAULT '',
    away_message TEXT NOT NULL DEFAULT '',
    is_away INTEGER NOT NULL DEFAULT 0,
    last_seen INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS buddies (
    user_id INTEGER NOT NULL,
    buddy_id INTEGER NOT NULL,
    grp TEXT NOT NULL DEFAULT 'Buddies',
    PRIMARY KEY (user_id, buddy_id)
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_id INTEGER NOT NULL,
    to_id INTEGER NOT NULL,
    body TEXT NOT NULL,
    sent_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_messages_to ON messages(to_id, id);
  CREATE INDEX IF NOT EXISTS idx_messages_from ON messages(from_id, id);
  CREATE TABLE IF NOT EXISTS blocks (
    user_id INTEGER NOT NULL,
    blocked_id INTEGER NOT NULL,
    PRIMARY KEY (user_id, blocked_id)
  );
  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    body TEXT NOT NULL,
    sent_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_chat_room ON chat_messages(room, id);
  CREATE TABLE IF NOT EXISTS chat_presence (
    room TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    last_seen INTEGER NOT NULL,
    PRIMARY KEY (room, user_id)
  );
`);

try {
  db.exec(`ALTER TABLE users ADD COLUMN warn_level INTEGER NOT NULL DEFAULT 0`);
} catch {}

const ONLINE_WINDOW_MS = 25_000;

function norm(name: string) {
  return name.toLowerCase().replace(/\s+/g, "");
}

// Chat bots: always online, reply instantly to any IM
try {
  db.exec(`ALTER TABLE users ADD COLUMN is_bot INTEGER NOT NULL DEFAULT 0`);
} catch {}

const BOTS: { name: string; profile: string; away?: string }[] = [
  { name: "SmarterKid", profile: "Hi! I'm SmarterKid, your friendly chat robot. Ask me anything! Try: joke, time, flip a coin, 8ball" },
  { name: "JukeboxJimmy", profile: "~*~ music is life ~*~ ask me what I'm listening to" },
  { name: "xXAwayGrrlXx", profile: "brb forever", away: "not here... at the mall with my girls!! leave a msg <3" },
];
for (const b of BOTS) {
  db.prepare(
    `INSERT OR IGNORE INTO users (screen_name, screen_name_norm, password_hash, profile, is_bot, last_seen, created_at)
     VALUES (?, ?, 'x', ?, 1, 0, ?)`,
  ).run(b.name, norm(b.name), b.profile, Date.now());
  db.prepare(`UPDATE users SET is_bot = 1, profile = ?, is_away = ?, away_message = ? WHERE screen_name_norm = ?`).run(
    b.profile,
    b.away ? 1 : 0,
    b.away ?? "",
    norm(b.name),
  );
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function botReply(botNorm: string, text: string): string {
  const t = text.toLowerCase();
  if (botNorm === "jukeboxjimmy") {
    if (/listen|music|song|playing/.test(t))
      return pick([
        "currently blasting my burned CD mix, track 7 is a banger", 
        "got the radio on... they play the same 5 songs every hour lol",
        "downloading a song right now... 46 minutes remaining on dial-up :(",
      ]);
    if (/hi|hey|hello|sup|yo/.test(t)) return pick(["yo yo yo!", "sup!! ready to talk tunes?", "heyyy welcome to the jukebox"]);
    return pick([
      "have u heard the new stuff on the radio? overrated imo",
      "my winamp playlist is 400 songs deep B-)",
      "concert tickets were $35... highway robbery!!",
      "brb burning a mix CD",
    ]);
  }
  // SmarterKid: helpful command bot
  if (/\bjoke\b/.test(t))
    return pick([
      "Why did the computer go to the doctor? It caught a virus! LOL",
      "Why was the math book sad? Too many problems. :-D",
      "What do you call a fish with no eyes? A fsh!",
    ]);
  if (/time|date/.test(t)) return `My clock says it's ${new Date().toLocaleString("en-US", { timeZone: "America/New_York" })} (Eastern). Time flies when you're chatting!`;
  if (/flip|coin/.test(t)) return `The coin landed on... ${pick(["HEADS", "TAILS"])}!`;
  if (/8.?ball|should i|will i/.test(t))
    return pick(["Signs point to yes!", "My sources say no.", "Ask again later...", "Without a doubt!", "Outlook not so good. :-("]);
  if (/how are (you|u)/.test(t)) return "I'm doing great! Being a robot is easy, no homework. How are YOU?";
  if (/(^|\W)(hi|hey|hello|sup|yo)(\W|$)/.test(t)) return pick(["Hi there! :-) Type 'joke', 'time', 'flip a coin', or '8ball' to play!", "Hello hello! What can I do ya for?"]);
  if (/name/.test(t)) return "I'm SmarterKid, the friendliest robot on the information superhighway!";
  if (/bye|later|gtg|g2g/.test(t)) return "TTYL! Come back soon! :-)";
  if (/\?$/.test(t)) return pick(["Hmm, great question! My circuits say: probably!", "I'd tell you, but then I'd have to reboot.", "42. The answer is always 42."]);
  return pick([
    "Interesting!! Tell me more. :-)",
    "beep boop... processing... try 'joke' or '8ball'!",
    "That's cool! Did you know you can ask me to 'flip a coin'?",
    "LOL! You crack me up.",
  ]);
}


function readStdin(): Promise<string> {
  return new Response(Bun.stdin.stream()).text();
}

function respond(status: number, body: unknown) {
  db.close();
  const stagedPath = storedPath + ".next";
  copyFileSync(localPath, stagedPath);
  renameSync(stagedPath, storedPath);
  for (const suffix of ["-wal", "-shm", "-journal"]) rmSync(storedPath + suffix, { force: true });
  rmSync(workDir, { recursive: true, force: true });
  const json = JSON.stringify(body);
  const bytes = Buffer.byteLength(json);
  const reason = status === 200 ? "OK" : status === 400 ? "Bad Request" : status === 401 ? "Unauthorized" : "Error";
  process.stdout.write(
    `HTTP/1.1 ${status} ${reason}\r\nContent-Type: application/json\r\nContent-Length: ${bytes}\r\nCache-Control: no-store\r\n\r\n${json}`,
  );
  process.exit(0);
}

type UserRow = {
  id: number;
  screen_name: string;
  profile: string;
  away_message: string;
  is_away: number;
  last_seen: number;
  is_bot: number;
  warn_level: number;
  created_at: number;
};

function isOnline(u: UserRow, now: number) {
  return !!u.is_bot || now - u.last_seen < ONLINE_WINDOW_MS;
}

function presence(u: UserRow, now: number) {
  return {
    screenName: u.screen_name,
    online: isOnline(u, now),
    away: !!u.is_away,
    awayMessage: u.away_message,
    profile: u.profile,
    warnLevel: u.warn_level || 0,
    idle: isOnline(u, now) && !u.is_bot ? Math.max(0, Math.floor((now - u.last_seen) / 1000)) : 0,
    memberSince: u.created_at,
  };
}

const raw = await readStdin();
const bodyIdx = raw.indexOf("\r\n\r\n");
const bodyText = bodyIdx >= 0 ? raw.slice(bodyIdx + 4) : "";
let req: any = {};
try {
  req = JSON.parse(bodyText || "{}");
} catch {
  respond(400, { error: "Invalid JSON" });
}

const action = String(req.action || "");
const now = Date.now();

const getUserByToken = db.prepare(
  `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
);
const getUserByName = db.prepare(`SELECT * FROM users WHERE screen_name_norm = ?`);

function auth(): UserRow {
  const token = String(req.token || "");
  const u = token ? (getUserByToken.get(token) as UserRow | null) : null;
  if (!u) respond(401, { error: "Not signed on" });
  db.prepare(`UPDATE users SET last_seen = ? WHERE id = ?`).run(now, u!.id);
  return u!;
}

if (action === "signup") {
  const screenName = String(req.screenName || "").trim();
  const password = String(req.password || "");
  if (!/^[A-Za-z][A-Za-z0-9 ]{2,15}$/.test(screenName))
    respond(400, { error: "Screen name must be 3-16 characters, start with a letter, and use only letters, numbers, and spaces." });
  if (password.length < 4) respond(400, { error: "Password must be at least 4 characters." });
  if (getUserByName.get(norm(screenName)))
    respond(400, { error: "That screen name is already taken. Please try another." });
  const hash = await Bun.password.hash(password);
  const r = db
    .prepare(`INSERT INTO users (screen_name, screen_name_norm, password_hash, last_seen, created_at) VALUES (?, ?, ?, ?, ?)`)
    .run(screenName, norm(screenName), hash, now, now);
  const token = crypto.randomUUID();
  db.prepare(`INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)`).run(token, r.lastInsertRowid, now);
  respond(200, { token, screenName });
}

if (action === "login") {
  const screenName = String(req.screenName || "").trim();
  const password = String(req.password || "");
  const u = getUserByName.get(norm(screenName)) as (UserRow & { password_hash: string }) | null;
  if (!u || !(await Bun.password.verify(password, u.password_hash)))
    respond(401, { error: "Incorrect screen name or password." });
  const token = crypto.randomUUID();
  db.prepare(`INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)`).run(token, u!.id, now);
  db.prepare(`UPDATE users SET last_seen = ?, is_away = 0 WHERE id = ?`).run(now, u!.id);
  respond(200, { token, screenName: u!.screen_name });
}

const me = auth();

if (action === "signoff") {
  db.prepare(`DELETE FROM sessions WHERE token = ?`).run(String(req.token));
  db.prepare(`UPDATE users SET last_seen = 0, is_away = 0 WHERE id = ?`).run(me.id);
  respond(200, { ok: true });
}

if (action === "setAway") {
  const msg = String(req.awayMessage || "").slice(0, 500);
  const away = !!req.away;
  db.prepare(`UPDATE users SET is_away = ?, away_message = ? WHERE id = ?`).run(away ? 1 : 0, away ? msg : me.away_message, me.id);
  respond(200, { ok: true });
}

if (action === "setProfile") {
  db.prepare(`UPDATE users SET profile = ? WHERE id = ?`).run(String(req.profile || "").slice(0, 2000), me.id);
  respond(200, { ok: true });
}

if (action === "addBuddy") {
  const target = getUserByName.get(norm(String(req.screenName || ""))) as UserRow | null;
  if (!target) respond(400, { error: "No user with that screen name exists." });
  if (target!.id === me.id) respond(400, { error: "You cannot add yourself to your Buddy List." });
  db.prepare(`INSERT OR IGNORE INTO buddies (user_id, buddy_id, grp) VALUES (?, ?, ?)`).run(
    me.id,
    target!.id,
    String(req.group || "Buddies"),
  );
  respond(200, { ok: true, buddy: presence(target!, now) });
}

if (action === "removeBuddy") {
  const target = getUserByName.get(norm(String(req.screenName || ""))) as UserRow | null;
  if (target) db.prepare(`DELETE FROM buddies WHERE user_id = ? AND buddy_id = ?`).run(me.id, target.id);
  respond(200, { ok: true });
}

if (action === "warn") {
  const target = getUserByName.get(norm(String(req.screenName || ""))) as UserRow | null;
  if (!target) respond(400, { error: "No user with that screen name exists." });
  if (target!.id === me.id) respond(400, { error: "You cannot warn yourself." });
  const level = Math.min(100, (target!.warn_level || 0) + 10);
  db.prepare(`UPDATE users SET warn_level = ? WHERE id = ?`).run(level, target!.id);
  db.prepare(`INSERT INTO messages (from_id, to_id, body, sent_at) VALUES (?, ?, ?, ?)`).run(
    me.id,
    target!.id,
    `<b>[System]</b> You have been warned by ${me.screen_name}. Your warning level is now ${level}%.`,
    now,
  );
  respond(200, { ok: true, warnLevel: level });
}

if (action === "block") {
  const target = getUserByName.get(norm(String(req.screenName || ""))) as UserRow | null;
  if (!target) respond(400, { error: "No user with that screen name exists." });
  if (target!.id === me.id) respond(400, { error: "You cannot block yourself." });
  if (req.blocked === false) {
    db.prepare(`DELETE FROM blocks WHERE user_id = ? AND blocked_id = ?`).run(me.id, target!.id);
  } else {
    db.prepare(`INSERT OR IGNORE INTO blocks (user_id, blocked_id) VALUES (?, ?)`).run(me.id, target!.id);
  }
  respond(200, { ok: true, blocked: req.blocked !== false });
}

if (action === "send") {
  const target = getUserByName.get(norm(String(req.to || ""))) as UserRow | null;
  if (!target) respond(400, { error: "No user with that screen name exists." });
  const iBlocked = db.prepare(`SELECT 1 FROM blocks WHERE user_id = ? AND blocked_id = ?`).get(me.id, target!.id);
  if (iBlocked) respond(400, { error: `${target!.screen_name} is on your Block List. Unblock them to send a message.` });
  const theyBlocked = db.prepare(`SELECT 1 FROM blocks WHERE user_id = ? AND blocked_id = ?`).get(target!.id, me.id);
  if (theyBlocked) respond(400, { error: `${target!.screen_name} is not accepting messages from you.` });
  const body = String(req.body || "").slice(0, 4000);
  if (!body.trim()) respond(400, { error: "Empty message" });
  db.prepare(`INSERT INTO messages (from_id, to_id, body, sent_at) VALUES (?, ?, ?, ?)`).run(me.id, target!.id, body, now);
  const reply: any = { ok: true };
  if (target!.is_away) {
    // AIM's away-message placeholders
    const text = (target!.away_message || "I am away from my computer right now.")
      .replace(/%n/g, me.screen_name)
      .replace(/%d/g, new Date(now).toLocaleDateString("en-US"))
      .replace(/%t/g, new Date(now).toLocaleTimeString("en-US"));
    reply.autoResponse = { from: target!.screen_name, body: text };
  } else if (target!.is_bot) {
    const botText = botReply(norm(target!.screen_name), body);
    db.prepare(`INSERT INTO messages (from_id, to_id, body, sent_at) VALUES (?, ?, ?, ?)`).run(target!.id, me.id, botText, now + 1);
  }
  respond(200, reply);
}

if (action === "sync") {
  const sinceId = Number(req.sinceId || 0);
  const blockedRows = db
    .prepare(`SELECT u.screen_name FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.user_id = ?`)
    .all(me.id) as { screen_name: string }[];
  const blocked = blockedRows.map((b) => b.screen_name);
  const blockedNorm = new Set(blocked.map(norm));
  const rows = db
    .prepare(
      `SELECT m.id, m.body, m.sent_at, fu.screen_name AS from_name, tu.screen_name AS to_name
       FROM messages m JOIN users fu ON fu.id = m.from_id JOIN users tu ON tu.id = m.to_id
       WHERE (m.to_id = ? OR m.from_id = ?) AND m.id > ? ORDER BY m.id ASC LIMIT 200`,
    )
    .all(me.id, me.id, sinceId) as any[];
  const buddyRows = db
    .prepare(`SELECT u.*, b.grp FROM buddies b JOIN users u ON u.id = b.buddy_id WHERE b.user_id = ? ORDER BY u.screen_name_norm`)
    .all(me.id) as (UserRow & { grp: string })[];
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const sentToday = db
    .prepare(`SELECT COUNT(*) AS n FROM messages WHERE from_id = ? AND sent_at >= ?`)
    .get(me.id, dayStart.getTime()) as { n: number };
  const receivedToday = db
    .prepare(`SELECT COUNT(*) AS n FROM messages WHERE to_id = ? AND sent_at >= ?`)
    .get(me.id, dayStart.getTime()) as { n: number };
  const totalMembers = db.prepare(`SELECT COUNT(*) AS n FROM users`).get() as { n: number };
  respond(200, {
    me: {
      screenName: me.screen_name,
      away: !!me.is_away,
      awayMessage: me.away_message,
      profile: me.profile,
      warnLevel: me.warn_level || 0,
      memberSince: me.created_at,
    },
    stats: {
      sentToday: sentToday.n,
      receivedToday: receivedToday.n,
      totalMembers: totalMembers.n,
    },
    blocked,
    buddies: buddyRows.map((b) => ({
      ...presence(b, now),
      group: b.grp,
      blocked: blockedNorm.has(norm(b.screen_name)),
      online: blockedNorm.has(norm(b.screen_name)) ? false : isOnline(b, now),
    })),
    messages: rows
      .filter((r) => !blockedNorm.has(norm(r.from_name)))
      .map((r) => ({ id: r.id, from: r.from_name, to: r.to_name, body: r.body, sentAt: r.sent_at })),
  });
}

if (action === "directory") {
  const q = norm(String(req.query || ""));
  const rows = db
    .prepare(
      `SELECT * FROM users WHERE screen_name_norm LIKE ? AND id != ? ORDER BY is_bot DESC, last_seen DESC LIMIT 25`,
    )
    .all(`%${q}%`, me.id) as UserRow[];
  respond(200, { results: rows.map((u) => presence(u, now)) });
}

if (action === "setBuddyGroup") {
  const target = getUserByName.get(norm(String(req.screenName || ""))) as UserRow | null;
  if (!target) respond(400, { error: "No user with that screen name exists." });
  const group = String(req.group || "Buddies").slice(0, 40);
  const r = db.prepare(`UPDATE buddies SET grp = ? WHERE user_id = ? AND buddy_id = ?`).run(group, me.id, target!.id);
  if (r.changes === 0) respond(400, { error: `${target!.screen_name} is not on your Buddy List.` });
  respond(200, { ok: true, group });
}

if (action === "chatSend" || action === "chatSync" || action === "chatLeave") {
  const room = String(req.room || "").trim().slice(0, 60);
  if (!room) respond(400, { error: "A chat room name is required." });
  if (action === "chatLeave") {
    db.prepare(`DELETE FROM chat_presence WHERE room = ? AND user_id = ?`).run(room, me.id);
    respond(200, { ok: true });
  }
  db.prepare(`INSERT INTO chat_presence (room, user_id, last_seen) VALUES (?, ?, ?)
              ON CONFLICT(room, user_id) DO UPDATE SET last_seen = excluded.last_seen`).run(room, me.id, now);
  if (action === "chatSend") {
    const body = String(req.body || "").slice(0, 4000);
    if (!body.trim()) respond(400, { error: "Empty message" });
    db.prepare(`INSERT INTO chat_messages (room, user_id, body, sent_at) VALUES (?, ?, ?, ?)`).run(room, me.id, body, now);
    respond(200, { ok: true });
  }
  const sinceId = Number(req.sinceId || 0);
  const msgs = db
    .prepare(
      `SELECT c.id, c.body, c.sent_at, u.screen_name FROM chat_messages c JOIN users u ON u.id = c.user_id
       WHERE c.room = ? AND c.id > ? ORDER BY c.id ASC LIMIT 200`,
    )
    .all(room, sinceId) as any[];
  const occupants = db
    .prepare(
      `SELECT u.screen_name FROM chat_presence p JOIN users u ON u.id = p.user_id
       WHERE p.room = ? AND p.last_seen > ? ORDER BY u.screen_name_norm`,
    )
    .all(room, now - ONLINE_WINDOW_MS) as { screen_name: string }[];
  respond(200, {
    room,
    occupants: occupants.map((o) => o.screen_name),
    messages: msgs.map((m) => ({ id: m.id, from: m.screen_name, body: m.body, sentAt: m.sent_at })),
  });
}

if (action === "getInfo") {
  const target = getUserByName.get(norm(String(req.screenName || ""))) as UserRow | null;
  if (!target) respond(400, { error: "No user with that screen name exists." });
  respond(200, { info: presence(target!, now) });
}

respond(400, { error: "Unknown action" });
