import nodemailer from "nodemailer";

function respond(status: number, body: unknown): never {
  const payload = JSON.stringify(body);
  process.stdout.write(
    [
      `HTTP/1.1 ${status} ${status === 200 ? "OK" : status === 400 ? "Bad Request" : "Bad Gateway"}`,
      "Content-Type: application/json",
      `Content-Length: ${Buffer.byteLength(payload)}`,
      "",
      payload,
    ].join("\r\n"),
  );
  process.exit(0);
}

// Parse the RFC 7230 request: split headers from body on the blank line.
const raw = await Bun.stdin.text();
const sep = raw.indexOf("\r\n\r\n");
const body = sep === -1 ? "" : raw.slice(sep + 4);

let data: any;
try {
  data = JSON.parse(body || "{}");
} catch {
  respond(400, { error: "Request body must be valid JSON" });
}

const { to, subject, text, html, from, cc, bcc, replyTo } = data ?? {};

if (!to || (Array.isArray(to) && to.length === 0)) {
  respond(400, { error: "`to` is required" });
}
if (!subject) {
  respond(400, { error: "`subject` is required" });
}
if (!text && !html) {
  respond(400, { error: "One of `text` or `html` is required" });
}

const sender = from || process.env.SMTP_USERNAME;
if (!sender) {
  respond(400, { error: "`from` is required (no default sender configured)" });
}

const tls = process.env.SMTP_TLS ?? "starttls";
const port = Number(process.env.SMTP_PORT ?? 587);

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port,
  secure: tls === "implicit",
  ignoreTLS: tls === "off",
  requireTLS: tls === "starttls",
  auth: process.env.SMTP_USERNAME
    ? { user: process.env.SMTP_USERNAME, pass: process.env.SMTP_PASSWORD }
    : undefined,
});

try {
  const info = await transporter.sendMail({
    from: sender,
    to,
    cc,
    bcc,
    replyTo,
    subject,
    text,
    html,
  });
  respond(200, { ok: true, messageId: info.messageId, accepted: info.accepted });
} catch (err: any) {
  console.error("SMTP send failed:", err);
  respond(502, { error: err?.message ?? "Failed to send email" });
}
