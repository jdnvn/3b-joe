import { Database } from "bun:sqlite";

const DB_PATH = "/storage/edgar/ontology.db";

const raw = await Bun.stdin.text();
const sep = raw.indexOf("\r\n\r\n") >= 0 ? raw.indexOf("\r\n\r\n") + 4 : raw.indexOf("\n\n") + 2;
const head = raw.slice(0, Math.max(sep - 2, 0));
const body = sep > 1 ? raw.slice(sep) : "";
const headers = new Map<string, string>();
for (const line of head.split(/\r?\n/).slice(1)) {
  const i = line.indexOf(":");
  if (i > 0) headers.set(line.slice(0, i).toLowerCase(), line.slice(i + 1).trim());
}
const actor = headers.get("x-3b-authenticated-email") || "anonymous";

function respond(status: string, payload: unknown) {
  const json = JSON.stringify(payload);
  process.stdout.write(
    `HTTP/1.1 ${status}\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`,
  );
}

let payload: Record<string, any>;
try {
  payload = JSON.parse(body || "{}");
} catch {
  respond("400 Bad Request", { error: "body must be JSON" });
  process.exit(0);
}

const action = String(payload.action ?? "");
const objectType = payload.objectType ? String(payload.objectType) : null;
const objectId = payload.objectId ? String(payload.objectId) : null;
const now = new Date().toISOString();
const id = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const db = new Database(DB_PATH, { readwrite: true });
db.exec("PRAGMA busy_timeout = 10000;");

function audit(kind: string, detail: unknown) {
  db.query("INSERT INTO audit (ts, actor, action, object_type, object_id, detail) VALUES (?, ?, ?, ?, ?, ?)").run(
    now,
    actor,
    kind,
    objectType,
    objectId,
    typeof detail === "string" ? detail : JSON.stringify(detail),
  );
}

const requireObject = () => {
  if (!objectType || !objectId) {
    respond("400 Bad Request", { error: "objectType and objectId required" });
    process.exit(0);
  }
  return [objectType, objectId] as const;
};

try {
  switch (action) {
    case "watch": {
      const [type, oid] = requireObject();
      db.query("INSERT INTO watchlist (object_type, object_id, author, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING").run(type, oid, actor, now);
      audit("watch", { type, oid });
      respond("200 OK", { ok: true, watching: true });
      break;
    }
    case "unwatch": {
      const [type, oid] = requireObject();
      db.query("DELETE FROM watchlist WHERE object_type = ? AND object_id = ? AND author = ?").run(type, oid, actor);
      audit("unwatch", { type, oid });
      respond("200 OK", { ok: true, watching: false });
      break;
    }
    case "tag": {
      const [type, oid] = requireObject();
      const tag = String(payload.tag ?? "").trim().slice(0, 40);
      if (!tag) {
        respond("400 Bad Request", { error: "tag required" });
        break;
      }
      db.query("INSERT INTO tags (object_type, object_id, tag, author, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING").run(type, oid, tag, actor, now);
      audit("tag", { tag });
      respond("200 OK", { ok: true, tag });
      break;
    }
    case "untag": {
      const [type, oid] = requireObject();
      db.query("DELETE FROM tags WHERE object_type = ? AND object_id = ? AND tag = ?").run(type, oid, String(payload.tag ?? ""));
      audit("untag", { tag: payload.tag });
      respond("200 OK", { ok: true });
      break;
    }
    case "note.add": {
      const [type, oid] = requireObject();
      const text = String(payload.body ?? "").trim();
      if (!text) {
        respond("400 Bad Request", { error: "body required" });
        break;
      }
      const noteId = id();
      db.query("INSERT INTO notes (id, object_type, object_id, body, author, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(noteId, type, oid, text.slice(0, 4000), actor, now);
      audit("note.add", { noteId });
      respond("200 OK", { ok: true, id: noteId });
      break;
    }
    case "note.delete": {
      db.query("DELETE FROM notes WHERE id = ?").run(String(payload.id ?? ""));
      audit("note.delete", { id: payload.id });
      respond("200 OK", { ok: true });
      break;
    }
    case "case.create": {
      const title = String(payload.title ?? "").trim();
      if (!title) {
        respond("400 Bad Request", { error: "title required" });
        break;
      }
      const caseId = id();
      db.query("INSERT INTO cases (id, title, status, priority, summary, author, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
        caseId,
        title.slice(0, 200),
        String(payload.status ?? "open"),
        String(payload.priority ?? "medium"),
        String(payload.summary ?? "").slice(0, 4000),
        actor,
        now,
        now,
      );
      db.query("INSERT INTO audit (ts, actor, action, object_type, object_id, detail) VALUES (?, ?, ?, ?, ?, ?)").run(now, actor, "case.create", "case", caseId, JSON.stringify({ title }));
      respond("200 OK", { ok: true, id: caseId });
      break;
    }
    case "case.update": {
      const caseId = String(payload.id ?? "");
      const existing = db.query("SELECT id FROM cases WHERE id = ?").get(caseId);
      if (!existing) {
        respond("404 Not Found", { error: "case not found" });
        break;
      }
      db.query(
        `UPDATE cases SET title = COALESCE(?, title), status = COALESCE(?, status), priority = COALESCE(?, priority),
         summary = COALESCE(?, summary), updated_at = ? WHERE id = ?`,
      ).run(payload.title ?? null, payload.status ?? null, payload.priority ?? null, payload.summary ?? null, now, caseId);
      db.query("INSERT INTO audit (ts, actor, action, object_type, object_id, detail) VALUES (?, ?, ?, ?, ?, ?)").run(now, actor, "case.update", "case", caseId, JSON.stringify(payload));
      respond("200 OK", { ok: true });
      break;
    }
    case "case.addObject": {
      const caseId = String(payload.caseId ?? "");
      const [type, oid] = requireObject();
      if (!db.query("SELECT id FROM cases WHERE id = ?").get(caseId)) {
        respond("404 Not Found", { error: "case not found" });
        break;
      }
      db.query("INSERT INTO case_objects (case_id, object_type, object_id, role, added_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING").run(
        caseId,
        type,
        oid,
        String(payload.role ?? "subject"),
        now,
      );
      db.query("UPDATE cases SET updated_at = ? WHERE id = ?").run(now, caseId);
      audit("case.addObject", { caseId, type, oid });
      respond("200 OK", { ok: true });
      break;
    }
    case "case.removeObject": {
      const caseId = String(payload.caseId ?? "");
      const [type, oid] = requireObject();
      db.query("DELETE FROM case_objects WHERE case_id = ? AND object_type = ? AND object_id = ?").run(caseId, type, oid);
      db.query("UPDATE cases SET updated_at = ? WHERE id = ?").run(now, caseId);
      audit("case.removeObject", { caseId, type, oid });
      respond("200 OK", { ok: true });
      break;
    }
    case "exploration.save": {
      const name = String(payload.name ?? "").trim();
      if (!name) {
        respond("400 Bad Request", { error: "name required" });
        break;
      }
      const expId = id();
      db.query("INSERT INTO explorations (id, name, query, author, created_at) VALUES (?, ?, ?, ?, ?)").run(expId, name.slice(0, 120), JSON.stringify(payload.query ?? {}), actor, now);
      db.query("INSERT INTO audit (ts, actor, action, object_type, object_id, detail) VALUES (?, ?, ?, ?, ?, ?)").run(now, actor, "exploration.save", "exploration", expId, name);
      respond("200 OK", { ok: true, id: expId });
      break;
    }
    case "exploration.delete": {
      db.query("DELETE FROM explorations WHERE id = ?").run(String(payload.id ?? ""));
      db.query("INSERT INTO audit (ts, actor, action, object_type, object_id, detail) VALUES (?, ?, ?, ?, ?, ?)").run(now, actor, "exploration.delete", "exploration", String(payload.id ?? ""), "");
      respond("200 OK", { ok: true });
      break;
    }
    default:
      respond("400 Bad Request", { error: `unknown action ${action}` });
  }
} catch (err) {
  console.error(err);
  respond("500 Internal Server Error", { error: String(err) });
  db.close();
  process.exit(1);
}
db.close();
