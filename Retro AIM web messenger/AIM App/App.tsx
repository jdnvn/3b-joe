import { useEffect, useRef, useState, useCallback } from "react";

const BASE = (window as any).__ROUTE_PATH__?.replace(/\/aim$/, "") ?? "";
const API = `${BASE}/api`;

type Buddy = {
  screenName: string;
  online: boolean;
  away: boolean;
  awayMessage: string;
  profile: string;
  group?: string;
  blocked?: boolean;
  warnLevel?: number;
  idle?: number;
  memberSince?: number;
};
type Msg = { id: number; from: string; to: string; body: string; sentAt: number; auto?: boolean };
type ChatWin = { buddy: string; x: number; y: number; minimized: boolean; maximized?: boolean };

async function api(action: string, payload: Record<string, unknown> = {}) {
  const token = localStorage.getItem("aim_token") || "";
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, token, ...payload }),
  });
  const data = await res.json().catch(() => ({ error: "Network error" }));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

// The genuine AIM client sounds, preserved at archive.org/details/AIMSounds
const SOUND_BASE = "https://archive.org/download/AIMSounds";
const audioCache: Record<string, HTMLAudioElement> = {};
let soundOn = true;
let showStamps = true;
function player(file: string) {
  return () => {
    if (!soundOn) return;
    try {
      const a = (audioCache[file] ||= new Audio(`${SOUND_BASE}/${file}`));
      a.currentTime = 0;
      a.play().catch(() => {});
    } catch {}
  };
}
const sounds = {
  receive: player("imrcv.mp3"),
  send: player("imsend.mp3"),
  doorOpen: player("dooropen.mp3"),
  doorClose: player("doorslam.mp3"),
  welcome: player("dooropen.mp3"),
  goodbye: player("doorslam.mp3"),
};
// Warm the cache so the first sound plays instantly
for (const f of ["imrcv.mp3", "imsend.mp3", "dooropen.mp3", "doorslam.mp3"]) {
  const a = new Audio(`${SOUND_BASE}/${f}`);
  a.preload = "auto";
  audioCache[f] = a;
}

// Official early-2000s AIM logo (public domain, Wikimedia Commons)
import logoSvg from "./logo.svg" with { type: "text" };
const scaledLogo = logoSvg.replace(/width="[^"]*" height="[^"]*"/, 'width="100%" height="100%"');

function RunningMan({ size = 40 }: { size?: number }) {
  return (
    <div
      style={{ width: size * 1.8, height: size, display: "inline-block" }}
      dangerouslySetInnerHTML={{ __html: scaledLogo }}
    />
  );
}

type MenuItem = { label: string; onClick: () => void; disabled?: boolean } | "sep";

function MenuBar({ menus }: { menus: { label: string; items: MenuItem[] }[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(null);
    };
    window.addEventListener("mousedown", outside);
    return () => window.removeEventListener("mousedown", outside);
  }, [open]);
  return (
    <div ref={ref} className="menubar relative flex border-b border-[#aca899] bg-[#ece9d8]">
      {menus.map((m) => (
        <div key={m.label} className="relative">
          <div
            className={`menutitle cursor-pointer px-1 ${open === m.label ? "bg-[#316ac5] text-white" : ""}`}
            onClick={() => setOpen(open === m.label ? null : m.label)}
            onMouseEnter={() => open && setOpen(m.label)}
          >
            {m.label}
          </div>
          {open === m.label && (
            <div className="absolute left-0 top-full z-[200] min-w-[180px] border border-[#aca899] bg-[#ece9d8] py-0.5 text-black shadow-[2px_2px_5px_rgba(0,0,0,0.35)]">
              {m.items.map((it, i) =>
                it === "sep" ? (
                  <div key={i} className="my-0.5 border-t border-[#aca899]" />
                ) : (
                  <div
                    key={i}
                    className={`whitespace-nowrap px-3 py-0.5 ${
                      it.disabled ? "text-gray-400" : "cursor-pointer hover:bg-[#316ac5] hover:text-white"
                    }`}
                    onClick={() => {
                      if (it.disabled) return;
                      setOpen(null);
                      it.onClick();
                    }}
                  >
                    {it.label}
                  </div>
                ),
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function Titlebar({ title, onClose, onMin, onMax, maximized, onDrag }: { title: string; onClose?: () => void; onMin?: () => void; onMax?: () => void; maximized?: boolean; onDrag?: (dx: number, dy: number) => void }) {
  const drag = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      className="titlebar flex items-center justify-between px-1.5 py-1"
      onMouseDown={(e) => {
        if (!onDrag) return;
        drag.current = { x: e.clientX, y: e.clientY };
        const move = (ev: MouseEvent) => {
          if (!drag.current) return;
          onDrag(ev.clientX - drag.current.x, ev.clientY - drag.current.y);
          drag.current = { x: ev.clientX, y: ev.clientY };
        };
        const up = () => {
          drag.current = null;
          window.removeEventListener("mousemove", move);
          window.removeEventListener("mouseup", up);
        };
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
      }}
      onDoubleClick={() => onMax?.()}
    >
      <div className="flex min-w-0 items-center gap-1.5 pl-1">
        <RunningMan size={14} />
        <span className="truncate">{title}</span>
      </div>
      <div className="flex gap-0.5 pl-2">
        {onMin && (
          <button className="titlebtn" title="Minimize" onClick={onMin} onMouseDown={(e) => e.stopPropagation()}>
            <span className="relative -top-[3px]">_</span>
          </button>
        )}
        {onMax && (
          <button className="titlebtn" title={maximized ? "Restore" : "Maximize"} onClick={onMax} onMouseDown={(e) => e.stopPropagation()}>
            {maximized ? "❐" : "❒"}
          </button>
        )}
        {onClose && (
          <button className="titlebtn close" title="Close" onClick={onClose} onMouseDown={(e) => e.stopPropagation()}>✕</button>
        )}
      </div>
    </div>
  );
}

// Screenshot of the real AIM client, used as an icon sprite sheet
import spriteUri from "./aim-client.png" with { type: "text" };
const SPRITE_W = 726;
const SPRITE_H = 1172;
const ICONS: Record<string, [number, number, number, number]> = {
  wordmark: [224, 113, 278, 34],
  logoBox: [250, 154, 226, 113],
  globes: [629, 270, 66, 32],
  im: [230, 927, 48, 56],
  chat: [278, 927, 54, 56],
  write: [335, 927, 46, 56],
  info: [383, 927, 53, 56],
  setup: [439, 927, 58, 56],
  read: [232, 1016, 55, 54],
  today: [304, 1016, 55, 54],
  away: [382, 1016, 50, 54],
  prefs: [446, 1016, 44, 54],
};

function Sprite({ icon, height, title }: { icon: keyof typeof ICONS; height: number; title?: string }) {
  const [x, y, w, h] = ICONS[icon];
  const s = height / h;
  return (
    <span
      title={title}
      style={{
        display: "inline-block",
        width: Math.round(w * s),
        height: Math.round(h * s),
        backgroundImage: `url(${spriteUri})`,
        backgroundSize: `${SPRITE_W * s}px ${SPRITE_H * s}px`,
        backgroundPosition: `-${Math.round(x * s)}px -${Math.round(y * s)}px`,
        backgroundRepeat: "no-repeat",
        flex: "none",
      }}
    />
  );
}

function ToolButton({ icon, label, accel, onClick, title }: { icon: keyof typeof ICONS; label: string; accel?: string; onClick: () => void; title?: string }) {
  const i = accel ? label.toLowerCase().indexOf(accel.toLowerCase()) : -1;
  return (
    <button className="bl-toolbtn" onClick={onClick} title={title || label}>
      <Sprite icon={icon} height={30} />
      <span>
        {i >= 0 ? (
          <>
            {label.slice(0, i)}
            <span className="underline">{label[i]}</span>
            {label.slice(i + 1)}
          </>
        ) : (
          label
        )}
      </span>
    </button>
  );
}

function fmtTime(ts: number) {
  const d = new Date(ts);
  let h = d.getHours();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")} ${ampm}`;
}

function renderBody(body: string) {
  const safe = body
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/&lt;(\/?)(b|i|u)&gt;/g, "<$1$2>")
    .replace(/:-?\)/g, "🙂").replace(/:-?\(/g, "🙁").replace(/:-?D/g, "😃")
    .replace(/;-?\)/g, "😉").replace(/:-?P/gi, "😛");
  return <span dangerouslySetInnerHTML={{ __html: safe }} />;
}

function useIsMobile() {
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 640px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const fn = () => setMobile(mq.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  return mobile;
}

function SignOn({ onSignedOn }: { onSignedOn: (sn: string) => void }) {
  const [mode, setMode] = useState<"signon" | "signup">("signon");
  const [sn, setSn] = useState(localStorage.getItem("aim_last_sn") || "");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const go = async () => {
    setErr("");
    if (mode === "signup" && pw !== pw2) return setErr("Passwords do not match.");
    setBusy(true);
    try {
      const r = await api(mode === "signon" ? "login" : "signup", { screenName: sn, password: pw });
      localStorage.setItem("aim_token", r.token);
      localStorage.setItem("aim_last_sn", r.screenName);
      sounds.welcome();
      onSignedOn(r.screenName);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="win w-[min(300px,92vw)]" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)" }}>
      <Titlebar title="Sign On" />
      <div className="p-3 flex flex-col items-center gap-2">
        <div className="flex flex-col items-center py-2">
          <RunningMan size={100} />
        </div>
        <form
          className="w-full flex flex-col gap-1.5"
          onSubmit={(e) => { e.preventDefault(); if (!busy) go(); }}
        >
          <label className="text-[#02339c] font-bold">Screen Name</label>
          <input className="aim-input w-full" value={sn} onChange={(e) => setSn(e.target.value)} autoFocus />
          <label className="text-[#02339c] font-bold">Password</label>
          <input className="aim-input w-full" type="password" value={pw} onChange={(e) => setPw(e.target.value)} />
          {mode === "signup" && (
            <>
              <label className="text-[#02339c] font-bold">Confirm Password</label>
              <input className="aim-input w-full" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </>
          )}
          {mode === "signon" ? (
            <button type="button" className="text-left text-[#02339c] underline" onClick={() => { setMode("signup"); setErr(""); }}>
              Get a Screen Name
            </button>
          ) : (
            <button type="button" className="text-left text-[#02339c] underline" onClick={() => { setMode("signon"); setErr(""); }}>
              Already have a Screen Name? Sign On
            </button>
          )}
          {err && <div className="text-red-700 font-bold">{err}</div>}
          <div className="flex justify-center gap-2 pt-2 pb-1">
            <button className="btn95 font-bold" type="submit" disabled={busy || !sn || !pw}>
              {busy ? "Connecting..." : mode === "signon" ? "Sign On" : "Sign Up"}
            </button>
          </div>
          <div className="text-center text-[10px] text-gray-600">Version 5.2 · Web Edition</div>
        </form>
      </div>
    </div>
  );
}

function ChatWindow({
  win, me, buddy, msgs, onClose, onMin, onMax, onMove, onSend, focus, onWarn, onBlock, onInfo, onAddBuddy, onClear, onProfile,
}: {
  win: ChatWin; me: string; buddy?: Buddy; msgs: Msg[];
  onClose: () => void; onMin: () => void; onMax: () => void; onMove: (dx: number, dy: number) => void;
  onSend: (text: string) => void; focus: () => void;
  onWarn: () => void; onBlock: () => void; onInfo: () => void; onAddBuddy: () => void; onClear: () => void; onProfile: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  const [underline, setUnderline] = useState(false);
  const [big, setBig] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    logRef.current?.scrollTo(0, logRef.current.scrollHeight);
  }, [msgs.length]);

  const insert = (text: string) => {
    const el = inputRef.current;
    if (!el) return setDraft(draft + text);
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    setDraft(draft.slice(0, start) + text + draft.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + text.length;
    });
  };

  const plain = () => msgs.map((m) => `${m.from} (${fmtTime(m.sentAt)}): ${m.body.replace(/<\/?[biu]>/g, "")}`).join("\n");

  const send = () => {
    let t = draft.trim();
    if (!t) return;
    if (bold) t = `<b>${t}</b>`;
    if (italic) t = `<i>${t}</i>`;
    if (underline) t = `<u>${t}</u>`;
    onSend(t);
    setDraft("");
  };

  return (
    <div
      className="win absolute flex flex-col"
      style={win.maximized ? { left: 4, top: 4, width: "calc(100vw - 12px)" } : { left: win.x, top: win.y, width: 420 }}
      onMouseDown={focus}
    >
      <Titlebar
        title={`${win.buddy} - Instant Message`}
        onClose={onClose}
        onMin={onMin}
        onMax={onMax}
        maximized={win.maximized}
        onDrag={win.maximized ? undefined : onMove}
      />
      <MenuBar
        menus={[
          {
            label: "File",
            items: [
              {
                label: "Save Conversation...",
                onClick: () => {
                  const url = URL.createObjectURL(new Blob([plain() || "(no messages)"], { type: "text/plain" }));
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `IM with ${win.buddy}.txt`;
                  a.click();
                  URL.revokeObjectURL(url);
                },
              },
              { label: "Print Conversation", onClick: () => window.print() },
              "sep",
              { label: "Close Window", onClick: onClose },
            ],
          },
          {
            label: "Edit",
            items: [
              { label: "Copy Conversation", onClick: () => { navigator.clipboard?.writeText(plain()).catch(() => {}); } },
              { label: "Clear Window", onClick: onClear },
              "sep",
              { label: "Clear Message Box", onClick: () => setDraft(""), disabled: !draft },
            ],
          },
          {
            label: "Insert",
            items: [
              { label: "Smiley   :-)", onClick: () => insert(" :-) ") },
              { label: "Wink   ;-)", onClick: () => insert(" ;-) ") },
              { label: "Frown   :-(", onClick: () => insert(" :-( ") },
              "sep",
              { label: "Time Stamp", onClick: () => insert(` [${fmtTime(Date.now())}] `) },
              { label: "My Screen Name", onClick: () => insert(me) },
            ],
          },
          {
            label: "People",
            items: [
              { label: "Get Buddy Info", onClick: onInfo },
              { label: "Add to Buddy List", onClick: onAddBuddy },
              { label: "Edit My Profile", onClick: onProfile },
              "sep",
              { label: "Warn", onClick: onWarn },
              { label: buddy?.blocked ? "Unblock" : "Block", onClick: onBlock },
            ],
          },
        ]}
      />
      <div ref={logRef} className="bevel-in mx-1.5 mt-1.5 h-[200px] overflow-y-auto p-1.5 msg-body">
        {buddy?.away && buddy.awayMessage && (
          <div className="mb-1 border border-[#e0c869] bg-[#fff6d8] p-1 text-[11px] italic text-[#a06000]">
            Away message: {buddy.awayMessage}
          </div>
        )}
        {msgs.map((m) => (
          <div key={`${m.id}-${m.auto ? "a" : ""}`}>
            <span className={m.from === me ? "text-[#d00000] font-bold" : "text-[#0000cc] font-bold"}>
              {m.auto && <span className="italic">Auto response from </span>}
              {m.from} {showStamps && <span className="text-[10px] font-normal text-gray-500">({fmtTime(m.sentAt)})</span>}:
            </span>{" "}
            {renderBody(m.body)}
          </div>
        ))}
        {msgs.length === 0 && <div className="text-gray-400 italic text-[12px]">No messages yet. Say hi!</div>}
      </div>
      <div className="mx-1.5 mt-1 flex items-center gap-1 bevel-out bg-[#ece9d8] px-1 py-0.5">
        <button className={`btn95 !px-2 font-bold ${bold ? "!bg-[#c9d6ef]" : ""}`} title="Bold" onClick={() => setBold(!bold)}>B</button>
        <button className={`btn95 !px-2 italic font-serif ${italic ? "!bg-[#c9d6ef]" : ""}`} title="Italic" onClick={() => setItalic(!italic)}>I</button>
        <button className={`btn95 !px-2 underline ${underline ? "!bg-[#c9d6ef]" : ""}`} title="Underline" onClick={() => setUnderline(!underline)}>U</button>
        <button className={`btn95 !px-2 ${big ? "!bg-[#c9d6ef]" : ""}`} title="Bigger text" onClick={() => setBig(!big)}>A</button>
        <span className="mx-1 text-gray-400">|</span>
        {["🙂", "😉", "😛", "😃", "🙁"].map((e) => (
          <button key={e} className="btn95 !px-1" onClick={() => insert(` ${e} `)}>{e}</button>
        ))}
      </div>
      <textarea
        ref={inputRef}
        className={`bevel-in mx-1.5 mt-1 h-[70px] resize-none p-1.5 msg-body outline-none ${bold ? "font-bold" : ""} ${italic ? "italic" : ""} ${underline ? "underline" : ""}`}
        style={big ? { fontSize: 16 } : undefined}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
        }}
      />
      <div className="flex items-center justify-between px-1.5 py-1.5">
        <div className="flex gap-1">
          <button className="btn95" title={`Raise ${win.buddy}'s warning level`} onClick={onWarn}>Warn</button>
          <button className="btn95" title={buddy?.blocked ? `Unblock ${win.buddy}` : `Block ${win.buddy}`} onClick={onBlock}>
            {buddy?.blocked ? "Unblock" : "Block"}
          </button>
          <button className="btn95" title={`Get info on ${win.buddy}`} onClick={onInfo}>Info</button>
        </div>
        <div className="flex items-center gap-2">
          {buddy?.blocked && <span className="text-[#d00000] italic">blocked</span>}
          {buddy && !buddy.online && !buddy.blocked && <span className="text-gray-500 italic">offline — will deliver</span>}
          {buddy?.away && <span className="text-gray-500 italic">away</span>}
          <button className="btn95 font-bold" onClick={send} disabled={!draft.trim()}>Send</button>
        </div>
      </div>
    </div>
  );
}

function MobileChat({
  me, name, buddy, msgs, onBack, onSend, onInfo, onWarn, onBlock, blocked,
}: {
  me: string; name: string; buddy?: Buddy; msgs: Msg[];
  onBack: () => void; onSend: (text: string) => void;
  onInfo: () => void; onWarn: () => void; onBlock: () => void; blocked: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [menu, setMenu] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    logRef.current?.scrollTo(0, logRef.current.scrollHeight);
  }, [msgs.length]);

  const send = () => {
    const t = draft.trim();
    if (!t) return;
    onSend(t);
    setDraft("");
  };

  return (
    <div className="fixed inset-0 flex flex-col bg-[#ece9d8]" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="titlebar !rounded-none flex items-center gap-2 px-2 py-2.5" style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}>
        <button className="text-white text-[22px] leading-none px-2 -ml-1" onClick={onBack}>‹</button>
        <RunningMan size={18} />
        <div className="flex-1 min-w-0">
          <div className="truncate text-[15px]">{name}</div>
          <div className="text-[10px] font-normal opacity-80">
            {blocked ? "Blocked" : buddy?.away ? "Away" : buddy?.online ? "Online" : "Offline — messages will deliver"}
          </div>
        </div>
        <button className="titlebtn !w-auto !h-auto !px-2 !py-1 text-[13px]" onClick={() => setMenu(!menu)}>⋯</button>
      </div>
      {menu && (
        <div className="flex gap-1.5 border-b border-[#aca899] bg-[#ece9d8] p-2">
          <button className="btn95 !px-3 !py-1.5" onClick={() => { setMenu(false); onInfo(); }}>Info</button>
          <button className="btn95 !px-3 !py-1.5" onClick={() => { setMenu(false); onWarn(); }}>Warn</button>
          <button className="btn95 !px-3 !py-1.5" onClick={() => { setMenu(false); onBlock(); }}>{blocked ? "Unblock" : "Block"}</button>
        </div>
      )}
      <div ref={logRef} className="flex-1 overflow-y-auto bg-white p-2.5 msg-body text-[16px] leading-snug">
        {buddy?.away && buddy.awayMessage && (
          <div className="mb-2 border border-[#e0c869] bg-[#fff6d8] p-1.5 text-[13px] italic text-[#a06000]">
            Away message: {buddy.awayMessage}
          </div>
        )}
        {msgs.map((m) => (
          <div key={`${m.id}-${m.auto ? "a" : ""}`} className="mb-0.5">
            <span className={m.from === me ? "text-[#d00000] font-bold" : "text-[#0000cc] font-bold"}>
              {m.auto && <span className="italic">Auto response from </span>}
              {m.from} {showStamps && <span className="text-[11px] font-normal text-gray-500">({fmtTime(m.sentAt)})</span>}:
            </span>{" "}
            {renderBody(m.body)}
          </div>
        ))}
        {msgs.length === 0 && <div className="text-gray-400 italic">No messages yet. Say hi!</div>}
      </div>
      <div className="flex items-end gap-1.5 border-t border-[#aca899] bg-[#ece9d8] p-2">
        <textarea
          rows={1}
          className="aim-input flex-1 !text-[16px] resize-none max-h-[90px] py-2"
          placeholder="Type a message"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
          }}
        />
        <button className="btn95 font-bold !px-4 !py-2 !text-[14px]" onClick={send} disabled={!draft.trim()}>
          Send
        </button>
      </div>
    </div>
  );
}

type RoomMsg = { id: number; from: string; body: string; sentAt: number };
type RoomWin = { room: string; x: number; y: number; minimized: boolean; maximized?: boolean };

type Prefs = { sound: boolean; showOffline: boolean; enterSends: boolean; showTimestamps: boolean };
const DEFAULT_PREFS: Prefs = { sound: true, showOffline: true, enterSends: true, showTimestamps: true };
function loadPrefs(): Prefs {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem("aim_prefs") || "{}") };
  } catch {
    return DEFAULT_PREFS;
  }
}

function ChatRoomWindow({
  win, me, msgs, occupants, onSend, onClose, onMin, onMax, onMove, focus, onInvite, onInfo,
}: {
  win: RoomWin; me: string; msgs: RoomMsg[]; occupants: string[];
  onSend: (text: string) => void; onClose: () => void; onMin: () => void; onMax: () => void;
  onMove: (dx: number, dy: number) => void; focus: () => void;
  onInvite: () => void; onInfo: (name: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    logRef.current?.scrollTo(0, logRef.current.scrollHeight);
  }, [msgs.length]);

  const send = () => {
    const t = draft.trim();
    if (!t) return;
    onSend(t);
    setDraft("");
  };

  return (
    <div
      className="win absolute flex flex-col"
      style={win.maximized ? { left: 4, top: 4, width: "calc(100vw - 12px)" } : { left: win.x, top: win.y, width: 460 }}
      onMouseDown={focus}
    >
      <Titlebar
        title={`${win.room} - Chat Room`}
        onClose={onClose}
        onMin={onMin}
        onMax={onMax}
        maximized={win.maximized}
        onDrag={win.maximized ? undefined : onMove}
      />
      <MenuBar
        menus={[
          { label: "File", items: [{ label: "Close Chat Room", onClick: onClose }] },
          { label: "People", items: [{ label: "Invite a Buddy...", onClick: onInvite }] },
        ]}
      />
      <div className="flex gap-1.5 p-1.5">
        <div className="flex flex-1 flex-col">
          <div ref={logRef} className="bevel-in h-[200px] overflow-y-auto p-1.5 msg-body">
            {msgs.map((m) => (
              <div key={m.id}>
                <span className={m.from === me ? "text-[#d00000] font-bold" : "text-[#0000cc] font-bold"}>
                  {m.from} {showStamps && <span className="text-[10px] font-normal text-gray-500">({fmtTime(m.sentAt)})</span>}:
                </span>{" "}
                {renderBody(m.body)}
              </div>
            ))}
            {msgs.length === 0 && <div className="text-gray-400 italic text-[12px]">Nobody has said anything yet.</div>}
          </div>
        </div>
        <div className="w-[110px] flex flex-col">
          <div className="font-bold text-[#02339c] pb-0.5">In this room</div>
          <div className="bevel-in flex-1 overflow-y-auto p-1">
            {occupants.map((o) => (
              <div key={o} className="cursor-pointer truncate hover:bg-[#316ac5] hover:text-white" onDoubleClick={() => onInfo(o)} title="Double-click for info">
                {o === me ? <b>{o}</b> : o}
              </div>
            ))}
          </div>
        </div>
      </div>
      <textarea
        className="bevel-in mx-1.5 h-[60px] resize-none p-1.5 msg-body outline-none"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
        }}
      />
      <div className="flex items-center justify-between px-1.5 py-1.5">
        <span className="text-gray-600">{occupants.length} in room</span>
        <button className="btn95 font-bold" onClick={send} disabled={!draft.trim()}>Send</button>
      </div>
    </div>
  );
}

export default function App() {
  const [me, setMe] = useState<string | null>(null);
  // Suppress the sign-on window while an existing session is being restored
  const [restoring, setRestoring] = useState(() => !!localStorage.getItem("aim_token"));
  const [buddies, setBuddies] = useState<Buddy[]>([]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [wins, setWins] = useState<ChatWin[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [away, setAway] = useState(false);
  const [awayMsg, setAwayMsg] = useState("I am away from my computer right now.");
  const [showAwayDlg, setShowAwayDlg] = useState(false);
  const [addName, setAddName] = useState("");
  const [addErr, setAddErr] = useState("");
  const [tab, setTab] = useState<"online" | "setup">("online");
  const [notice, setNotice] = useState<{ title: string; text: string } | null>(null);
  const [infoTarget, setInfoTarget] = useState<Buddy | null>(null);
  const [showProfileDlg, setShowProfileDlg] = useState(false);
  const [profileText, setProfileText] = useState("");
  const [showNewIM, setShowNewIM] = useState(false);
  const [newImName, setNewImName] = useState("");
  const [showBlockDlg, setShowBlockDlg] = useState(false);
  const [warnLevel, setWarnLevel] = useState(0);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [dirQuery, setDirQuery] = useState("");
  const [dirResults, setDirResults] = useState<Buddy[] | null>(null);
  const [clearedAt, setClearedAt] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [showFindDlg, setShowFindDlg] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({ Offline: true });
  const [addGroup, setAddGroup] = useState("Buddies");
  const [stats, setStats] = useState<{ sentToday: number; receivedToday: number; totalMembers: number } | null>(null);
  const [memberSince, setMemberSince] = useState<number | null>(null);
  const [roomWins, setRoomWins] = useState<RoomWin[]>([]);
  const [roomData, setRoomData] = useState<Record<string, { msgs: RoomMsg[]; occupants: string[]; sinceId: number }>>({});
  const [showChatDlg, setShowChatDlg] = useState(false);
  const [chatRoomName, setChatRoomName] = useState("Town Square");
  const [showWrite, setShowWrite] = useState(false);
  const [writeTo, setWriteTo] = useState("");
  const [writeSubject, setWriteSubject] = useState("");
  const [writeBody, setWriteBody] = useState("");
  const [showRead, setShowRead] = useState(false);
  const [showToday, setShowToday] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [blMin, setBlMin] = useState(false);
  const [showStart, setShowStart] = useState(false);
  const [clock, setClock] = useState(() => Date.now());
  const [awayLabel, setAwayLabel] = useState("Default Away Message");
  const [awaySave, setAwaySave] = useState(false);
  const [savedAways, setSavedAways] = useState<{ label: string; text: string }[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("aim_away_msgs") || "[]");
    } catch {
      return [];
    }
  });
  const isMobile = useIsMobile();
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const activeChatRef = useRef(activeChat);
  activeChatRef.current = activeChat;
  const sinceId = useRef(0);
  const winsRef = useRef(wins);
  winsRef.current = wins;
  const buddiesRef = useRef(buddies);
  buddiesRef.current = buddies;
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selected && !selected.startsWith("group:") ? selected : null;

  const openChat = useCallback((name: string, toFront = true) => {
    setWins((w) => {
      if (w.some((x) => x.buddy === name)) return w;
      return [...w, { buddy: name, x: 120 + w.length * 30, y: 60 + w.length * 30, minimized: false }];
    });
    if (toFront) {
      setOrder((o) => [...o.filter((n) => n !== name), name]);
      setActiveChat(name);
      setUnread((u) => ({ ...u, [name]: 0 }));
    }
  }, []);

  const sync = useCallback(async () => {
    try {
      const r = await api("sync", { sinceId: sinceId.current });
      const prevOnline = new Set(buddiesRef.current.filter((b) => b.online).map((b) => b.screenName));
      if (buddiesRef.current.length) {
        for (const b of r.buddies as Buddy[]) {
          if (b.online && !prevOnline.has(b.screenName)) sounds.doorOpen();
          if (!b.online && prevOnline.has(b.screenName)) sounds.doorClose();
        }
      }
      setBuddies(r.buddies);
      const incoming: Msg[] = r.messages;
      if (incoming.length) {
        sinceId.current = incoming[incoming.length - 1].id;
        // Drop optimistic local echoes once the server copy of the same message arrives
        setMsgs((m) => [
          ...m.filter((x) => !(x.id < 0 && !x.auto && incoming.some((i) => i.from === x.from && i.to === x.to && i.body === x.body))),
          ...incoming.filter((i) => !m.some((x) => x.id === i.id)),
        ]);
        for (const m of incoming) {
          if (m.from !== r.me.screenName) {
            sounds.receive();
            openChat(m.from, false);
            const visible = winsRef.current.some((w) => w.buddy === m.from) || activeChatRef.current === m.from;
            if (!visible) setUnread((u) => ({ ...u, [m.from]: (u[m.from] || 0) + 1 }));
          }
        }
      }
      setAway(r.me.away);
      setWarnLevel(r.me.warnLevel || 0);
      setBlocked(r.blocked || []);
      setStats(r.stats || null);
      setMemberSince(r.me.memberSince ?? null);
      if (r.me.awayMessage) setAwayMsg(r.me.awayMessage);
      setProfileText((p) => (p ? p : r.me.profile || ""));
    } catch (e: any) {
      if (String(e.message).includes("Not signed on")) {
        localStorage.removeItem("aim_token");
        setMe(null);
      }
    }
  }, [openChat]);

  useEffect(() => {
    if (!me) return;
    sinceId.current = 0;
    setMsgs([]);
    sync();
    const iv = setInterval(sync, 4000);
    return () => clearInterval(iv);
  }, [me, sync]);

  useEffect(() => {
    if (!localStorage.getItem("aim_token")) return;
    api("sync", { sinceId: 0 })
      .then((r) => { setMe(r.me.screenName); })
      .catch(() => localStorage.removeItem("aim_token"))
      .finally(() => setRestoring(false));
  }, []);

  useEffect(() => {
    soundOn = prefs.sound;
    showStamps = prefs.showTimestamps;
    localStorage.setItem("aim_prefs", JSON.stringify(prefs));
  }, [prefs]);

  useEffect(() => {
    if (!me || isMobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const map: Record<string, () => void> = {
        i: () => setShowNewIM(true),
        c: () => setShowChatDlg(true),
        w: () => setShowWrite(true),
        f: () => (selectedRef.current ? getInfo(selectedRef.current) : setNotice({ title: "Get Buddy Info", text: "Select a buddy in your list first." })),
        s: () => setTab((t) => (t === "setup" ? "online" : "setup")),
        r: () => setShowRead(true),
        t: () => setShowToday(true),
        a: () => setShowAwayDlg(true),
        p: () => setShowPrefs(true),
      };
      const fn = map[e.key.toLowerCase()];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [me, isMobile]);

  const roomNames = roomWins.map((r) => r.room).join("\u0000");
  useEffect(() => {
    if (!me || !roomNames) return;
    const rooms = roomNames.split("\u0000");
    let stopped = false;
    const poll = async () => {
      for (const room of rooms) {
        try {
          const since = roomData[room]?.sinceId || 0;
          const r = await api("chatSync", { room, sinceId: since });
          if (stopped) return;
          setRoomData((d) => {
            const prev = d[room] || { msgs: [], occupants: [], sinceId: 0 };
            const fresh = (r.messages as RoomMsg[]).filter((m) => !prev.msgs.some((x) => x.id === m.id));
            if (fresh.some((m) => m.from !== me)) sounds.receive();
            return {
              ...d,
              [room]: {
                msgs: [...prev.msgs, ...fresh],
                occupants: r.occupants,
                sinceId: fresh.length ? fresh[fresh.length - 1].id : prev.sinceId,
              },
            };
          });
        } catch {}
      }
    };
    poll();
    const iv = setInterval(poll, 4000);
    return () => { stopped = true; clearInterval(iv); };
  }, [me, roomNames]);

  useEffect(() => {
    const iv = setInterval(() => setClock(Date.now()), 15_000);
    return () => clearInterval(iv);
  }, []);

  const goAway = async () => {
    if (awaySave) {
      const next = [...savedAways.filter((a) => a.label !== awayLabel), { label: awayLabel, text: awayMsg }];
      setSavedAways(next);
      localStorage.setItem("aim_away_msgs", JSON.stringify(next));
    }
    try {
      await api("setAway", { away: true, awayMessage: awayMsg });
      setAway(true);
      setShowAwayDlg(false);
    } catch (e: any) {
      setNotice({ title: "Away Message", text: e.message });
    }
  };

  const comeBack = async () => {
    try {
      await api("setAway", { away: false });
      setAway(false);
      setShowAwayDlg(false);
    } catch (e: any) {
      setNotice({ title: "Away Message", text: e.message });
    }
  };

  const openRoom = (room: string) => {
    const name = room.trim();
    if (!name) return;
    setRoomWins((ws) => (ws.some((w) => w.room === name) ? ws.map((w) => (w.room === name ? { ...w, minimized: false } : w)) : [...ws, { room: name, x: 180 + ws.length * 24, y: 90 + ws.length * 24, minimized: false }]));
    sounds.doorOpen();
  };

  const leaveRoom = async (room: string) => {
    setRoomWins((ws) => ws.filter((w) => w.room !== room));
    setRoomData((d) => {
      const { [room]: _gone, ...rest } = d;
      return rest;
    });
    try { await api("chatLeave", { room }); } catch {}
    sounds.doorClose();
  };

  const sendRoom = async (room: string, body: string) => {
    sounds.send();
    try {
      await api("chatSend", { room, body });
      const r = await api("chatSync", { room, sinceId: roomData[room]?.sinceId || 0 });
      setRoomData((d) => {
        const prev = d[room] || { msgs: [], occupants: [], sinceId: 0 };
        const fresh = (r.messages as RoomMsg[]).filter((m) => !prev.msgs.some((x) => x.id === m.id));
        return {
          ...d,
          [room]: {
            msgs: [...prev.msgs, ...fresh],
            occupants: r.occupants,
            sinceId: fresh.length ? fresh[fresh.length - 1].id : prev.sinceId,
          },
        };
      });
    } catch (e: any) {
      setNotice({ title: "Chat", text: e.message });
    }
  };

  const sendWrite = async () => {
    const to = writeTo.trim();
    if (!to || !writeBody.trim()) return;
    const body = writeSubject.trim() ? `<b>${writeSubject.trim()}</b> — ${writeBody.trim()}` : writeBody.trim();
    openChat(to);
    await send(to, body);
    setShowWrite(false);
    setWriteSubject("");
    setWriteBody("");
  };

  const send = async (to: string, body: string) => {
    const optimistic: Msg = { id: -Date.now(), from: me!, to, body, sentAt: Date.now() };
    setMsgs((m) => [...m, optimistic]);
    sounds.send();
    try {
      const r = await api("send", { to, body });
      if (r.autoResponse) {
        setMsgs((m) => [...m, { id: -Date.now() - 1, from: r.autoResponse.from, to: me!, body: r.autoResponse.body, sentAt: Date.now(), auto: true }]);
      }
    } catch (e: any) {
      setMsgs((m) => m.filter((x) => x !== optimistic));
      setNotice({ title: "Message Not Sent", text: e.message });
    }
  };

  const getInfo = async (screenName: string) => {
    try {
      const r = await api("getInfo", { screenName });
      setInfoTarget(r.info);
    } catch (e: any) {
      setNotice({ title: "Get Info", text: e.message });
    }
  };

  const warn = async (screenName: string) => {
    try {
      const r = await api("warn", { screenName });
      setNotice({ title: "Warning Sent", text: `${screenName}'s warning level is now ${r.warnLevel}%.` });
    } catch (e: any) {
      setNotice({ title: "Warn", text: e.message });
    }
  };

  const setBlock = async (screenName: string, on: boolean) => {
    try {
      await api("block", { screenName, blocked: on });
      setBlocked((b) => (on ? [...b.filter((n) => n !== screenName), screenName] : b.filter((n) => n !== screenName)));
      sync();
    } catch (e: any) {
      setNotice({ title: "Block", text: e.message });
    }
  };

  const saveProfile = async () => {
    try {
      await api("setProfile", { profile: profileText });
      setShowProfileDlg(false);
      setNotice({ title: "Profile", text: "Your profile has been saved." });
    } catch (e: any) {
      setNotice({ title: "Profile", text: e.message });
    }
  };

  const searchDirectory = async () => {
    try {
      const r = await api("directory", { query: dirQuery });
      setDirResults(r.results);
    } catch (e: any) {
      setNotice({ title: "Find a Buddy", text: e.message });
    }
  };

  const isBlocked = (name: string) => blocked.some((n) => n.toLowerCase() === name.toLowerCase());

  const signOff = async () => {
    try { await api("signoff"); } catch {}
    localStorage.removeItem("aim_token");
    sounds.goodbye();
    setMe(null); setWins([]); setBuddies([]); setMsgs([]);
  };

  const addBuddy = async (name?: string) => {
    const target = (name ?? addName).trim();
    if (!target) return;
    setAddErr("");
    try {
      await api("addBuddy", { screenName: target, group: addGroup });
      if (!name) setAddName("");
      sync();
      if (name) setNotice({ title: "Buddy List", text: `${target} has been added to your Buddy List.` });
    } catch (e: any) {
      if (name) setNotice({ title: "Add Buddy", text: e.message });
      else setAddErr(e.message);
    }
  };

  if (!me) return (
    <div className="w-screen h-screen relative">
      <title>{restoring ? "Signing On - Instant Messenger" : "Sign On - Instant Messenger"}</title>
      <div className="xp-desktop" />
      {restoring ? (
        <div className="win w-[240px]" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)" }}>
          <Titlebar title="Signing On" />
          <div className="flex flex-col items-center gap-2 p-4">
            <RunningMan size={40} />
            <div>Signing on...</div>
          </div>
        </div>
      ) : (
        <SignOn onSignedOn={setMe} />
      )}
    </div>
  );

  const online = buddies.filter((b) => b.online);
  const offline = buddies.filter((b) => !b.online);
  const GROUP_ORDER = ["Buddies", "Family", "Co-Workers"];
  const groupNames = [
    ...GROUP_ORDER,
    ...Array.from(new Set(buddies.map((b) => b.group || "Buddies"))).filter((g) => !GROUP_ORDER.includes(g)),
  ];
  const inGroup = (g: string) => buddies.filter((b) => (b.group || "Buddies") === g);
  const selBuddy = selected && !selected.startsWith("group:") ? selected : null;

  const BuddyRow = ({ b }: { b: Buddy }) => (
    <div
      className={`bl-buddy ${selected === b.screenName ? "sel" : ""} ${b.online ? "" : "off"}`}
      onClick={() => setSelected(b.screenName)}
      onDoubleClick={() => openChat(b.screenName)}
      title={b.away ? `Away: ${b.awayMessage}` : b.profile || undefined}
    >
      <span className="name">
        {b.screenName}
        {b.away && <span className="text-[#a06000]"> (Away)</span>}
        {b.blocked && <span className="text-[#808080]"> (Blocked)</span>}
        {b.idle && b.idle > 600 ? <span className="text-[#808080]"> ({Math.floor(b.idle / 60)}m idle)</span> : null}
        {(unread[b.screenName] || 0) > 0 && <span className="font-bold text-[#d00000]"> ({unread[b.screenName]})</span>}
      </span>
    </div>
  );

  const GroupBar = ({ name, count, total, offlineStyle }: { name: string; count: number; total: number; offlineStyle?: boolean }) => (
    <div
      className={`bl-groupbar ${selected === `group:${name}` ? "sel" : ""} ${offlineStyle ? "offline" : ""}`}
      onClick={() => setSelected(`group:${name}`)}
      onDoubleClick={() => setCollapsed((c) => ({ ...c, [name]: !c[name] }))}
    >
      <span className="bl-arrow" onClick={(e) => { e.stopPropagation(); setCollapsed((c) => ({ ...c, [name]: !c[name] })); }}>
        {collapsed[name] ? "▶" : "▼"}
      </span>
      <span className="label">
        {name} ({count}/{total})
      </span>
    </div>
  );

  if (isMobile) {
    const activeBuddy = activeChat ? buddies.find((b) => b.screenName === activeChat) : undefined;
    const groups: [string, Buddy[]][] = [
      [`Buddies (${online.length}/${buddies.length})`, online],
      [`Offline (${offline.length}/${buddies.length})`, offline],
    ];
    return (
      <div className="fixed inset-0 flex flex-col bg-[#ece9d8]">
        <title>{activeChat ? `${activeChat} - Instant Message` : `${me} - Buddy List`}</title>
        <div className="titlebar !rounded-none flex items-center gap-2 px-3 py-2.5" style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}>
          <RunningMan size={20} />
          <span className="flex-1 text-[15px] truncate">{me}'s Buddy List</span>
          <button className="titlebtn !w-auto !h-auto !px-2 !py-1 text-[11px]" onClick={() => setShowProfileDlg(true)}>Profile</button>
          <button className="titlebtn !w-auto !h-auto !px-2 !py-1 text-[11px]" onClick={() => setShowAwayDlg(true)}>
            {away ? "Away" : "🌙 Away"}
          </button>
          <button className="titlebtn close !w-auto !h-auto !px-2 !py-1 text-[11px]" onClick={signOff}>Sign Off</button>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 bg-gradient-to-b from-[#fff6d8] to-[#ffe9a8] border-b border-[#e0c869]">
          <div>
            <div className="font-bold text-[#02339c] text-[14px]">{me}</div>
            {away ? <div className="italic text-[#a06000] text-[12px]">Away</div> : <div className="text-[#207020] text-[12px]">Online</div>}
          </div>
        </div>
        <div className="flex text-center border-b border-[#aca899] text-[13px]">
          <div className={`flex-1 py-2 ${tab === "online" ? "bg-white font-bold" : "bg-[#d8d4c4]"}`} onClick={() => setTab("online")}>Online</div>
          <div className={`flex-1 py-2 ${tab === "setup" ? "bg-white font-bold" : "bg-[#d8d4c4]"}`} onClick={() => setTab("setup")}>List Setup</div>
        </div>
        <div className="flex-1 overflow-y-auto bg-white" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          {tab === "online" ? (
            <>
              {groups.map(([label, list]) => (
                <div key={label}>
                  <div className="px-3 py-1.5 font-bold text-[#02339c] text-[13px] bg-[#f0eee4] border-b border-[#e0ddd0]">▾ {label}</div>
                  {list.map((b) => (
                    <div
                      key={b.screenName}
                      className="flex items-center gap-2 px-3 py-3 border-b border-[#f0eee4] active:bg-[#316ac5] active:text-white"
                      onClick={() => openChat(b.screenName)}
                    >
                      <span className="text-[16px] w-5 text-center">{b.away ? "🌙" : b.online ? "🟡" : "⚪"}</span>
                      <div className="flex-1 min-w-0">
                        <div className={`text-[15px] truncate ${b.online ? "" : "text-gray-400 italic"} ${b.away ? "italic" : ""}`}>{b.screenName}</div>
                        {b.away && b.awayMessage && <div className="text-[11px] text-gray-500 italic truncate">{b.awayMessage}</div>}
                      </div>
                      {(unread[b.screenName] || 0) > 0 && (
                        <span className="rounded-full bg-[#d00000] text-white text-[11px] font-bold px-2 py-0.5">{unread[b.screenName]}</span>
                      )}
                      <span className="text-gray-400 text-[18px]">›</span>
                    </div>
                  ))}
                </div>
              ))}
              {buddies.length === 0 && (
                <div className="px-4 py-6 text-gray-500 italic text-[13px]">Your Buddy List is empty. Tap List Setup to add buddies by screen name.</div>
              )}
            </>
          ) : (
            <div className="p-3 flex flex-col gap-2">
              <div className="font-bold text-[#02339c] text-[14px]">Add a Buddy</div>
              <div className="flex gap-1.5">
                <input
                  className="aim-input flex-1 !text-[16px] py-2"
                  placeholder="Screen name"
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addBuddy()}
                />
                <button className="btn95 !px-3 !py-2 !text-[14px]" onClick={() => addBuddy()} disabled={!addName.trim()}>Add</button>
              </div>
              {addErr && <div className="text-red-700 text-[13px]">{addErr}</div>}
              <div className="font-bold text-[#02339c] text-[14px] mt-3">Your buddies</div>
              {buddies.map((b) => (
                <div key={b.screenName} className="flex justify-between items-center gap-1 py-1.5 border-b border-[#f0eee4]">
                  <span className="text-[15px] flex-1 truncate">{b.screenName}</span>
                  <button className="btn95 !px-2 !py-1.5" onClick={() => getInfo(b.screenName)}>Info</button>
                  <button className="btn95 !px-2 !py-1.5" onClick={() => setBlock(b.screenName, !isBlocked(b.screenName))}>
                    {isBlocked(b.screenName) ? "Unblock" : "Block"}
                  </button>
                  <button className="btn95 !px-3 !py-1.5" onClick={async () => { await api("removeBuddy", { screenName: b.screenName }); sync(); }}>✕</button>
                </div>
              ))}
            </div>
          )}
        </div>
        {activeChat && (
          <MobileChat
            me={me}
            name={activeChat}
            buddy={activeBuddy}
            msgs={msgs.filter((m) => (m.from === activeChat || m.to === activeChat) && m.sentAt >= (clearedAt[activeChat] || 0))}
            onBack={() => setActiveChat(null)}
            onSend={(t) => send(activeChat, t)}
            onInfo={() => getInfo(activeChat)}
            onWarn={() => warn(activeChat)}
            onBlock={() => setBlock(activeChat, !isBlocked(activeChat))}
            blocked={isBlocked(activeChat)}
          />
        )}
        {notice && (
          <div className="fixed inset-0 z-[70] bg-black/40 flex items-center justify-center p-4" onClick={() => setNotice(null)}>
            <div className="win w-full max-w-[320px]" onClick={(e) => e.stopPropagation()}>
              <Titlebar title={notice.title} onClose={() => setNotice(null)} />
              <div className="p-3 flex flex-col gap-3 text-[14px]">
                <div>{notice.text}</div>
                <button className="btn95 font-bold !py-2 !text-[14px]" onClick={() => setNotice(null)}>OK</button>
              </div>
            </div>
          </div>
        )}
        {infoTarget && (
          <div className="fixed inset-0 z-[65] bg-black/40 flex items-center justify-center p-4" onClick={() => setInfoTarget(null)}>
            <div className="win w-full max-w-[340px]" onClick={(e) => e.stopPropagation()}>
              <Titlebar title={`${infoTarget.screenName} - Info`} onClose={() => setInfoTarget(null)} />
              <div className="p-3 flex flex-col gap-2 text-[14px]">
                <div className="font-bold text-[#02339c]">{infoTarget.screenName}</div>
                <div>
                  Status:{" "}
                  {isBlocked(infoTarget.screenName) ? "Blocked" : infoTarget.away ? "Away" : infoTarget.online ? "Online" : "Offline"}
                </div>
                <div>Warning level: {infoTarget.warnLevel || 0}%</div>
                {infoTarget.memberSince ? <div>Member since: {new Date(infoTarget.memberSince).toLocaleDateString()}</div> : null}
                <div className="font-bold text-[#02339c]">Profile</div>
                <div className="bevel-in min-h-[60px] p-2 whitespace-pre-wrap">
                  {infoTarget.profile || <span className="text-gray-400 italic">No profile.</span>}
                </div>
                <button className="btn95 font-bold !py-2 !text-[14px]" onClick={() => setInfoTarget(null)}>Close</button>
              </div>
            </div>
          </div>
        )}
        {showProfileDlg && (
          <div className="fixed inset-0 z-[65] bg-black/40 flex items-center justify-center p-4" onClick={() => setShowProfileDlg(false)}>
            <div className="win w-full max-w-[340px]" onClick={(e) => e.stopPropagation()}>
              <Titlebar title="Edit My Profile" onClose={() => setShowProfileDlg(false)} />
              <div className="p-3 flex flex-col gap-2">
                <textarea
                  className="bevel-in h-[110px] p-2 resize-none outline-none !text-[16px]"
                  value={profileText}
                  onChange={(e) => setProfileText(e.target.value)}
                />
                <div className="flex justify-end gap-2">
                  <button className="btn95 !py-2 !px-4" onClick={() => setShowProfileDlg(false)}>Cancel</button>
                  <button className="btn95 font-bold !py-2 !px-4" onClick={saveProfile}>Save</button>
                </div>
              </div>
            </div>
          </div>
        )}
        {showAwayDlg && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setShowAwayDlg(false)}>
            <div className="win w-full max-w-[340px]" onClick={(e) => e.stopPropagation()}>
              <Titlebar title="Away Message" onClose={() => setShowAwayDlg(false)} />
              <div className="p-3 flex flex-col gap-2">
                {away ? (
                  <>
                    <div className="text-[14px]">You are currently away.</div>
                    <button className="btn95 font-bold !py-2 !text-[14px]" onClick={async () => { await api("setAway", { away: false }); setAway(false); setShowAwayDlg(false); }}>
                      I'm Back
                    </button>
                  </>
                ) : (
                  <>
                    <div className="font-bold text-[#02339c] text-[14px]">Enter a new Away Message:</div>
                    <textarea className="bevel-in h-[80px] p-2 resize-none outline-none !text-[16px]" value={awayMsg} onChange={(e) => setAwayMsg(e.target.value)} />
                    <div className="flex justify-end gap-2">
                      <button className="btn95 !py-2 !px-4" onClick={() => setShowAwayDlg(false)}>Cancel</button>
                      <button className="btn95 font-bold !py-2 !px-4" onClick={async () => { await api("setAway", { away: true, awayMessage: awayMsg }); setAway(true); setShowAwayDlg(false); }}>
                        OK
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-screen h-screen relative overflow-hidden">
      <title>{`${me} - Buddy List`}</title>
      <div className="xp-desktop" />

      {/* Buddy List */}
      <div
        className="win w-[250px] absolute left-6 top-6 flex flex-col"
        style={{ height: "min(620px, calc(100vh - 90px))", display: blMin ? "none" : undefined }}
      >
        <Titlebar title={`${me}'s Buddy List Window`} onMin={() => setBlMin(true)} />
        <MenuBar
          menus={[
            {
              label: "My AIM",
              items: [
                { label: away ? "I'm Back" : "Set Away Message...", onClick: () => setShowAwayDlg(true) },
                { label: "Edit My Profile...", onClick: () => setShowProfileDlg(true) },
                { label: "My Info...", onClick: () => getInfo(me) },
                {
                  label: `My Warning Level: ${warnLevel}%`,
                  onClick: () => setNotice({ title: "Warning Level", text: `Your warning level is ${warnLevel}%.` }),
                },
                "sep",
                { label: "Edit Block List...", onClick: () => setShowBlockDlg(true) },
                { label: "Preferences...", onClick: () => setShowPrefs(true) },
                "sep",
                { label: "Sign Off", onClick: signOff },
              ],
            },
            {
              label: "People",
              items: [
                { label: "Send Instant Message...", onClick: () => { setNewImName(selBuddy || ""); setShowNewIM(true); } },
                { label: "Enter a Chat Room...", onClick: () => setShowChatDlg(true) },
                {
                  label: "Get Buddy Info...",
                  onClick: () => (selBuddy ? getInfo(selBuddy) : setNotice({ title: "Get Buddy Info", text: "Select a buddy in your list first." })),
                },
                "sep",
                { label: "Add Buddy...", onClick: () => setTab("setup") },
                { label: "Find a Buddy...", onClick: () => { setDirResults(null); setDirQuery(""); setShowFindDlg(true); } },
                {
                  label: selBuddy ? `Remove ${selBuddy}` : "Remove Buddy...",
                  onClick: async () => {
                    if (!selBuddy) return setTab("setup");
                    await api("removeBuddy", { screenName: selBuddy });
                    setSelected(null);
                    sync();
                  },
                },
                "sep",
                {
                  label: selBuddy ? (isBlocked(selBuddy) ? `Unblock ${selBuddy}` : `Block ${selBuddy}`) : "Block List...",
                  onClick: () => (selBuddy ? setBlock(selBuddy, !isBlocked(selBuddy)) : setShowBlockDlg(true)),
                },
                {
                  label: selBuddy ? `Warn ${selBuddy}` : "Warn...",
                  onClick: () => (selBuddy ? warn(selBuddy) : setNotice({ title: "Warn", text: "Select a buddy in your list first." })),
                },
              ],
            },
            {
              label: "Help",
              items: [
                {
                  label: "Keyboard Shortcuts",
                  onClick: () =>
                    setNotice({
                      title: "Keyboard Shortcuts",
                      text: "Alt+I new IM · Alt+C chat room · Alt+W write · Alt+F buddy info · Alt+S setup · Alt+R read · Alt+T today · Alt+A away · Alt+P prefs. Double-click a buddy to IM, double-click a group to collapse it.",
                    }),
                },
                { label: "AIM Today", onClick: () => setShowToday(true) },
                "sep",
                {
                  label: "About AIM Web Edition",
                  onClick: () =>
                    setNotice({
                      title: "About",
                      text: "A faithful web recreation of AOL Instant Messenger 5.x. Icons and sounds come from the original client; everything else runs on this workflow.",
                    }),
                },
                { label: "Sign Off", onClick: signOff },
              ],
            },
          ]}
        />
        <div className="bg-[#fffef5] border-b border-[#aca899] flex flex-col items-center py-1">
          <Sprite icon="wordmark" height={15} />
          <div className="mt-1">
            <Sprite icon="logoBox" height={70} />
          </div>
        </div>
        <div className="bl-titlebar">
          <span className="flex-1 truncate">{me}'s Buddy List:</span>
          <Sprite icon="globes" height={17} />
        </div>
        <div className="flex-1 overflow-y-auto bg-white py-0.5">
          {tab === "online" ? (
            <>
              {groupNames.map((g) => {
                const members = inGroup(g);
                const on = members.filter((b) => b.online);
                return (
                  <div key={g}>
                    <GroupBar name={g} count={on.length} total={members.length} />
                    {!collapsed[g] && on.map((b) => <BuddyRow key={b.screenName} b={b} />)}
                  </div>
                );
              })}
              {prefs.showOffline && (
                <>
                  <GroupBar name="Offline" count={offline.length} total={buddies.length} offlineStyle />
                  {!collapsed.Offline && offline.map((b) => <BuddyRow key={b.screenName} b={b} />)}
                </>
              )}
              {buddies.length === 0 && (
                <div className="px-2 py-3 text-gray-500 italic">Your Buddy List is empty. Use Setup to add buddies by screen name.</div>
              )}
            </>
          ) : (
            <div className="p-1.5 flex flex-col gap-1.5">
              <div className="font-bold text-[#02339c]">Add a Buddy</div>
              <input
                className="aim-input"
                placeholder="Screen name"
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addBuddy()}
              />
              <select className="aim-input" value={addGroup} onChange={(e) => setAddGroup(e.target.value)}>
                {GROUP_ORDER.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <button className="btn95" onClick={() => addBuddy()} disabled={!addName.trim()}>Add Buddy</button>
              {addErr && <div className="text-red-700">{addErr}</div>}
              <div className="font-bold text-[#02339c] mt-2">Your buddies</div>
              {buddies.map((b) => (
                <div key={b.screenName} className="flex items-center justify-between gap-1">
                  <span className="flex-1 truncate">{b.screenName}</span>
                  <select
                    className="aim-input !px-0"
                    value={b.group || "Buddies"}
                    onChange={async (e) => { await api("setBuddyGroup", { screenName: b.screenName, group: e.target.value }); sync(); }}
                  >
                    {GROUP_ORDER.concat(groupNames.filter((g) => !GROUP_ORDER.includes(g))).map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                  <button className="btn95 !px-2" title="Remove" onClick={async () => { await api("removeBuddy", { screenName: b.screenName }); sync(); }}>✕</button>
                </div>
              ))}
              <button className="btn95 mt-1" onClick={() => setTab("online")}>Done</button>
            </div>
          )}
        </div>
        <div className="flex justify-center gap-0.5 border-t border-[#aca899] bg-[#ece9d8] pt-1">
          <ToolButton icon="im" label="IM" accel="I" title="Send an Instant Message" onClick={() => { setNewImName(selected && !selected.startsWith("group:") ? selected : ""); setShowNewIM(true); }} />
          <ToolButton icon="chat" label="Chat" accel="C" title="Enter a chat room" onClick={() => setShowChatDlg(true)} />
          <ToolButton icon="write" label="Write" accel="W" title="Write a message with a subject" onClick={() => { setWriteTo(selected && !selected.startsWith("group:") ? selected : ""); setShowWrite(true); }} />
          <ToolButton icon="info" label="Info" accel="f" title="Get info on the selected buddy" onClick={() => (selected && !selected.startsWith("group:") ? getInfo(selected) : setNotice({ title: "Get Buddy Info", text: "Select a buddy in your list first." }))} />
          <ToolButton icon="setup" label="Setup" accel="S" title="Add, group, or remove buddies" onClick={() => setTab(tab === "setup" ? "online" : "setup")} />
        </div>
        <div className="flex justify-center gap-1 bg-[#ece9d8] pb-1">
          <ToolButton icon="read" label="Read" accel="R" title="Read your messages" onClick={() => setShowRead(true)} />
          <ToolButton icon="today" label="Today" accel="T" title="What's happening on your account today" onClick={() => setShowToday(true)} />
          <ToolButton icon="away" label="Away" accel="A" title="Set your away message" onClick={() => setShowAwayDlg(true)} />
          <ToolButton icon="prefs" label="Prefs" accel="P" title="Preferences" onClick={() => setShowPrefs(true)} />
        </div>
        <div className="bl-ticker">
          {away ? "Away — auto-responding to messages." : `Signed on as ${me}. ${online.length} of ${buddies.length} buddies online.`}
        </div>
      </div>

      {/* Chat windows */}
      {wins
        .slice()
        .filter((w) => !w.minimized)
        .sort((a, b) => order.indexOf(a.buddy) - order.indexOf(b.buddy))
        .map((w) => (
          <ChatWindow
            key={w.buddy}
            win={w}
            me={me}
            buddy={buddies.find((b) => b.screenName === w.buddy) || { screenName: w.buddy, online: false, away: false, awayMessage: "", profile: "", blocked: isBlocked(w.buddy) }}
            msgs={msgs.filter((m) => (m.from === w.buddy || m.to === w.buddy) && m.sentAt >= (clearedAt[w.buddy] || 0))}
            onClose={() => setWins((ws) => ws.filter((x) => x.buddy !== w.buddy))}
            onMin={() => setWins((ws) => ws.map((x) => (x.buddy === w.buddy ? { ...x, minimized: true } : x)))}
            onMax={() => setWins((ws) => ws.map((x) => (x.buddy === w.buddy ? { ...x, maximized: !x.maximized } : x)))}
            onMove={(dx, dy) => setWins((ws) => ws.map((x) => (x.buddy === w.buddy ? { ...x, x: x.x + dx, y: x.y + dy } : x)))}
            onSend={(t) => send(w.buddy, t)}
            focus={() => { setOrder((o) => [...o.filter((n) => n !== w.buddy), w.buddy]); setUnread((u) => ({ ...u, [w.buddy]: 0 })); }}
            onWarn={() => warn(w.buddy)}
            onBlock={() => setBlock(w.buddy, !isBlocked(w.buddy))}
            onInfo={() => getInfo(w.buddy)}
            onAddBuddy={() => addBuddy(w.buddy)}
            onClear={() => setClearedAt((c) => ({ ...c, [w.buddy]: Date.now() }))}
            onProfile={() => setShowProfileDlg(true)}
          />
        ))}

      {/* New IM dialog */}
      {showNewIM && (
        <div className="win w-[300px] absolute left-1/2 top-1/4 -translate-x-1/2 z-[160]">
          <Titlebar title="Send Instant Message" onClose={() => setShowNewIM(false)} />
          <form
            className="p-3 flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const name = newImName.trim();
              if (!name) return;
              openChat(name);
              setShowNewIM(false);
            }}
          >
            <label className="font-bold text-[#02339c]">Enter the screen name to message:</label>
            <input className="aim-input" value={newImName} onChange={(e) => setNewImName(e.target.value)} autoFocus list="buddy-names" />
            <datalist id="buddy-names">
              {buddies.map((b) => <option key={b.screenName} value={b.screenName} />)}
            </datalist>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn95" onClick={() => setShowNewIM(false)}>Cancel</button>
              <button type="submit" className="btn95 font-bold" disabled={!newImName.trim()}>Send IM</button>
            </div>
          </form>
        </div>
      )}

      {/* Buddy info */}
      {infoTarget && (
        <div className="win w-[340px] absolute left-1/2 top-[20%] -translate-x-1/2 z-[160]">
          <Titlebar title={`${infoTarget.screenName} - Info`} onClose={() => setInfoTarget(null)} />
          <div className="p-3 flex flex-col gap-2">
            <div className="font-bold text-[#02339c] text-[13px]">{infoTarget.screenName}</div>
            <div>
              Status:{" "}
              {infoTarget.blocked || isBlocked(infoTarget.screenName)
                ? "Blocked"
                : infoTarget.away
                  ? "Away"
                  : infoTarget.online
                    ? "Online"
                    : "Offline"}
            </div>
            <div>Warning level: {infoTarget.warnLevel || 0}%</div>
            {infoTarget.memberSince ? <div>Member since: {new Date(infoTarget.memberSince).toLocaleDateString()}</div> : null}
            {infoTarget.away && infoTarget.awayMessage && (
              <div className="border border-[#e0c869] bg-[#fff6d8] p-1.5 italic text-[#a06000]">{infoTarget.awayMessage}</div>
            )}
            <div className="font-bold text-[#02339c] mt-1">Profile</div>
            <div className="bevel-in min-h-[70px] p-1.5 msg-body whitespace-pre-wrap">
              {infoTarget.profile || <span className="text-gray-400 italic">This member has not filled out a profile.</span>}
            </div>
            <div className="flex justify-between gap-2 pt-1">
              <div className="flex gap-1">
                {infoTarget.screenName !== me && (
                  <>
                    <button className="btn95" onClick={() => { openChat(infoTarget.screenName); setInfoTarget(null); }}>IM</button>
                    <button className="btn95" onClick={() => addBuddy(infoTarget.screenName)}>Add Buddy</button>
                  </>
                )}
              </div>
              <button className="btn95 font-bold" onClick={() => setInfoTarget(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Profile editor */}
      {showProfileDlg && (
        <div className="win w-[340px] absolute left-1/2 top-1/4 -translate-x-1/2 z-[160]">
          <Titlebar title="Edit My Profile" onClose={() => setShowProfileDlg(false)} />
          <div className="p-3 flex flex-col gap-2">
            <div className="font-bold text-[#02339c]">Tell everyone about yourself:</div>
            <textarea
              className="bevel-in h-[110px] p-1.5 resize-none outline-none msg-body"
              value={profileText}
              onChange={(e) => setProfileText(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <button className="btn95" onClick={() => setShowProfileDlg(false)}>Cancel</button>
              <button className="btn95 font-bold" onClick={saveProfile}>Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Block list */}
      {showBlockDlg && (
        <div className="win w-[300px] absolute left-1/2 top-1/4 -translate-x-1/2 z-[160]">
          <Titlebar title="Block List" onClose={() => setShowBlockDlg(false)} />
          <div className="p-3 flex flex-col gap-2">
            <div className="font-bold text-[#02339c]">Blocked members</div>
            <div className="bevel-in min-h-[80px] max-h-[160px] overflow-y-auto p-1">
              {blocked.length === 0 && <div className="text-gray-400 italic px-1">You are not blocking anyone.</div>}
              {blocked.map((n) => (
                <div key={n} className="flex items-center justify-between px-1 py-0.5">
                  <span>{n}</span>
                  <button className="btn95 !px-2" onClick={() => setBlock(n, false)}>Unblock</button>
                </div>
              ))}
            </div>
            <div className="font-bold text-[#02339c]">Block a member</div>
            <div className="flex gap-1">
              <input className="aim-input flex-1" placeholder="Screen name" value={newImName} onChange={(e) => setNewImName(e.target.value)} />
              <button className="btn95" disabled={!newImName.trim()} onClick={() => { setBlock(newImName.trim(), true); setNewImName(""); }}>Block</button>
            </div>
            <div className="flex justify-end">
              <button className="btn95 font-bold" onClick={() => setShowBlockDlg(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Find a buddy */}
      {showFindDlg && (
        <div className="win w-[320px] absolute left-1/2 top-1/4 -translate-x-1/2 z-[160]">
          <Titlebar title="Find a Buddy" onClose={() => setShowFindDlg(false)} />
          <form className="p-3 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); searchDirectory(); }}>
            <div className="font-bold text-[#02339c]">Search the member directory:</div>
            <div className="flex gap-1">
              <input className="aim-input flex-1" placeholder="Screen name contains" value={dirQuery} onChange={(e) => setDirQuery(e.target.value)} autoFocus />
              <button className="btn95" type="submit">Search</button>
            </div>
            <div className="bevel-in min-h-[100px] max-h-[180px] overflow-y-auto p-1">
              {dirResults === null && <div className="text-gray-400 italic px-1">Enter a search and press Search.</div>}
              {dirResults?.length === 0 && <div className="text-gray-400 italic px-1">No members found.</div>}
              {dirResults?.map((u) => (
                <div key={u.screenName} className="flex items-center justify-between px-1 py-0.5">
                  <span className={u.online ? "" : "text-gray-400 italic"}>
                    {u.away ? "🌙 " : ""}{u.screenName}
                  </span>
                  <span className="flex gap-1">
                    <button type="button" className="btn95 !px-2" onClick={() => { openChat(u.screenName); setShowFindDlg(false); }}>IM</button>
                    <button type="button" className="btn95 !px-2" onClick={() => addBuddy(u.screenName)}>Add</button>
                  </span>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <button type="button" className="btn95 font-bold" onClick={() => setShowFindDlg(false)}>Close</button>
            </div>
          </form>
        </div>
      )}

      {/* Chat rooms */}
      {roomWins.filter((w) => !w.minimized).map((w) => (
        <ChatRoomWindow
          key={w.room}
          win={w}
          me={me}
          msgs={roomData[w.room]?.msgs || []}
          occupants={roomData[w.room]?.occupants || []}
          onSend={(t) => sendRoom(w.room, t)}
          onClose={() => leaveRoom(w.room)}
          onMin={() => setRoomWins((ws) => ws.map((x) => (x.room === w.room ? { ...x, minimized: true } : x)))}
          onMax={() => setRoomWins((ws) => ws.map((x) => (x.room === w.room ? { ...x, maximized: !x.maximized } : x)))}
          onMove={(dx, dy) => setRoomWins((ws) => ws.map((x) => (x.room === w.room ? { ...x, x: x.x + dx, y: x.y + dy } : x)))}
          focus={() => setRoomWins((ws) => [...ws.filter((x) => x.room !== w.room), ws.find((x) => x.room === w.room)!])}
          onInvite={() => {
            setWriteTo("");
            setNewImName("");
            setNotice({
              title: `Invite to ${w.room}`,
              text: `Tell a buddy to open Chat and enter the room name "${w.room}" — anyone using that name lands in the same room.`,
            });
          }}
          onInfo={(name) => getInfo(name)}
        />
      ))}

      {/* Chat room picker */}
      {showChatDlg && (
        <div className="win w-[300px] absolute left-1/2 top-1/4 -translate-x-1/2 z-[160]">
          <Titlebar title="Enter a Chat Room" onClose={() => setShowChatDlg(false)} />
          <form
            className="p-3 flex flex-col gap-2"
            onSubmit={(e) => { e.preventDefault(); openRoom(chatRoomName); setShowChatDlg(false); }}
          >
            <label className="font-bold text-[#02339c]">Room name:</label>
            <input className="aim-input" value={chatRoomName} onChange={(e) => setChatRoomName(e.target.value)} autoFocus />
            <div className="flex flex-wrap gap-1">
              {["Town Square", "Teen Chat", "Computers", "Music"].map((r) => (
                <button type="button" key={r} className="btn95 !px-2" onClick={() => setChatRoomName(r)}>{r}</button>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn95" onClick={() => setShowChatDlg(false)}>Cancel</button>
              <button type="submit" className="btn95 font-bold" disabled={!chatRoomName.trim()}>Go Chat</button>
            </div>
          </form>
        </div>
      )}

      {/* Write */}
      {showWrite && (
        <div className="win w-[340px] absolute left-1/2 top-1/5 -translate-x-1/2 z-[160]">
          <Titlebar title="Write Message" onClose={() => setShowWrite(false)} />
          <div className="p-3 flex flex-col gap-2">
            <label className="font-bold text-[#02339c]">To:</label>
            <input className="aim-input" value={writeTo} onChange={(e) => setWriteTo(e.target.value)} list="buddy-names" autoFocus />
            <label className="font-bold text-[#02339c]">Subject:</label>
            <input className="aim-input" value={writeSubject} onChange={(e) => setWriteSubject(e.target.value)} />
            <label className="font-bold text-[#02339c]">Message:</label>
            <textarea className="bevel-in h-[90px] p-1.5 resize-none outline-none msg-body" value={writeBody} onChange={(e) => setWriteBody(e.target.value)} />
            <div className="flex justify-end gap-2">
              <button className="btn95" onClick={() => setShowWrite(false)}>Cancel</button>
              <button className="btn95 font-bold" onClick={sendWrite} disabled={!writeTo.trim() || !writeBody.trim()}>Send</button>
            </div>
          </div>
        </div>
      )}

      {/* Read */}
      {showRead && (
        <div className="win w-[320px] absolute left-1/2 top-1/5 -translate-x-1/2 z-[160]">
          <Titlebar title="Read Messages" onClose={() => setShowRead(false)} />
          <div className="p-3 flex flex-col gap-2">
            <div className="font-bold text-[#02339c]">Conversations</div>
            <div className="bevel-in min-h-[120px] max-h-[220px] overflow-y-auto p-1">
              {(() => {
                const partners = Array.from(new Set(msgs.map((m) => (m.from === me ? m.to : m.from))));
                if (partners.length === 0) return <div className="text-gray-400 italic px-1">No messages yet.</div>;
                return partners.map((p) => {
                  const last = [...msgs].reverse().find((m) => m.from === p || m.to === p)!;
                  return (
                    <div key={p} className="flex items-center justify-between gap-1 px-1 py-0.5">
                      <span className="min-w-0 flex-1 truncate">
                        <b>{p}</b>{" "}
                        <span className="text-gray-500">{last.body.replace(/<\/?[biu]>/g, "").slice(0, 32)}</span>
                        {(unread[p] || 0) > 0 && <span className="font-bold text-[#d00000]"> ({unread[p]})</span>}
                      </span>
                      <button className="btn95 !px-2" onClick={() => { openChat(p); setShowRead(false); }}>Open</button>
                    </div>
                  );
                });
              })()}
            </div>
            <div className="flex justify-end">
              <button className="btn95 font-bold" onClick={() => setShowRead(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Today */}
      {showToday && (
        <div className="win w-[320px] absolute left-1/2 top-1/5 -translate-x-1/2 z-[160]">
          <Titlebar title="AIM Today" onClose={() => setShowToday(false)} />
          <div className="p-3 flex flex-col gap-2">
            <div className="bg-[#fffef5] border border-[#aca899] flex flex-col items-center py-2">
              <Sprite icon="wordmark" height={15} />
            </div>
            <div>Signed on as <b>{me}</b></div>
            <div>Buddies online: {online.length} of {buddies.length}</div>
            <div>Messages sent today: {stats?.sentToday ?? 0}</div>
            <div>Messages received today: {stats?.receivedToday ?? 0}</div>
            <div>Members on this server: {stats?.totalMembers ?? 0}</div>
            <div>Your warning level: {warnLevel}%</div>
            {memberSince && <div>Member since: {new Date(memberSince).toLocaleDateString()}</div>}
            <div className="flex justify-end">
              <button className="btn95 font-bold" onClick={() => setShowToday(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Preferences */}
      {showPrefs && (
        <div className="win w-[300px] absolute left-1/2 top-1/4 -translate-x-1/2 z-[160]">
          <Titlebar title="Preferences" onClose={() => setShowPrefs(false)} />
          <div className="p-3 flex flex-col gap-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={prefs.sound} onChange={(e) => setPrefs({ ...prefs, sound: e.target.checked })} />
              Play AIM sounds
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={prefs.showOffline} onChange={(e) => setPrefs({ ...prefs, showOffline: e.target.checked })} />
              Show the Offline group
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={prefs.showTimestamps} onChange={(e) => setPrefs({ ...prefs, showTimestamps: e.target.checked })} />
              Show timestamps in conversations
            </label>
            <div className="flex justify-end">
              <button className="btn95 font-bold" onClick={() => setShowPrefs(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Notice */}
      {notice && (
        <div className="win w-[300px] absolute left-1/2 top-[30%] -translate-x-1/2 z-[170]">
          <Titlebar title={notice.title} onClose={() => setNotice(null)} />
          <div className="p-3 flex flex-col gap-3">
            <div>{notice.text}</div>
            <div className="flex justify-end">
              <button className="btn95 font-bold" onClick={() => setNotice(null)} autoFocus>OK</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Away Message */}
      {showAwayDlg && (
        <div className="win w-[360px] absolute left-1/2 top-1/4 -translate-x-1/2 z-[180]">
          <Titlebar title="Edit Away Message" onClose={() => setShowAwayDlg(false)} />
          <div className="p-3 flex flex-col gap-2">
            {away ? (
              <>
                <div>You are currently away. Your buddies get this auto response:</div>
                <div className="bevel-in p-2 msg-body">{awayMsg}</div>
                <div className="flex justify-end gap-2 pt-1">
                  <button className="btn95" onClick={() => setShowAwayDlg(false)}>Cancel</button>
                  <button className="btn95 font-bold" onClick={comeBack}>I'm Back</button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <label className="w-[68px]">Enter label:</label>
                  <select
                    className="aim-input flex-1"
                    value={awayLabel}
                    onChange={(e) => {
                      setAwayLabel(e.target.value);
                      const saved = savedAways.find((a) => a.label === e.target.value);
                      if (saved) setAwayMsg(saved.text);
                      else if (e.target.value === "Default Away Message") setAwayMsg("I am away from my computer right now.");
                    }}
                  >
                    <option>Default Away Message</option>
                    {savedAways.filter((a) => a.label !== "Default Away Message").map((a) => (
                      <option key={a.label} value={a.label}>{a.label}</option>
                    ))}
                  </select>
                </div>
                <div>Enter new Away message:</div>
                <div className="flex items-center gap-1 bevel-out bg-[#ece9d8] px-1 py-0.5">
                  <button className="btn95 !px-2 font-bold" title="Bold" onClick={() => setAwayMsg(`<b>${awayMsg}</b>`)}>B</button>
                  <button className="btn95 !px-2 font-serif italic" title="Italic" onClick={() => setAwayMsg(`<i>${awayMsg}</i>`)}>I</button>
                  <button className="btn95 !px-2 underline" title="Underline" onClick={() => setAwayMsg(`<u>${awayMsg}</u>`)}>U</button>
                  <span className="mx-1 text-gray-400">|</span>
                  {["🙂", "😉", "🙁"].map((e) => (
                    <button key={e} className="btn95 !px-1" onClick={() => setAwayMsg(`${awayMsg} ${e}`)}>{e}</button>
                  ))}
                </div>
                <textarea
                  className="bevel-in h-[70px] p-1.5 resize-none outline-none msg-body"
                  value={awayMsg}
                  onChange={(e) => setAwayMsg(e.target.value)}
                />
                <div className="text-[11px] leading-4">
                  <div className="font-bold">Special Characters:</div>
                  <div>%n = Screen name of buddy</div>
                  <div>%d = Current date</div>
                  <div>%t = Current time</div>
                </div>
                <label className="flex items-center justify-end gap-1.5">
                  Save for later use
                  <input type="checkbox" checked={awaySave} onChange={(e) => setAwaySave(e.target.checked)} />
                </label>
                <div className="flex justify-center gap-3 pt-1">
                  <button className="btn95 !px-6 font-bold" onClick={goAway} disabled={!awayMsg.trim()}>I'm Away</button>
                  <button className="btn95 !px-6" onClick={() => setShowAwayDlg(false)}>Cancel</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Taskbar */}
      <div className="xp-taskbar">
        <button className="xp-start" onClick={() => setShowStart(!showStart)}>
          <RunningMan size={16} />
          start
        </button>
        <div className="flex min-w-0 flex-1 items-stretch overflow-hidden">
          <button
            className={`xp-taskbtn ${!blMin ? "active" : ""}`}
            onClick={() => setBlMin(blMin ? false : true)}
            title={`${me}'s Buddy List Window`}
          >
            <RunningMan size={12} />
            <span className="truncate">{me}'s Buddy List</span>
          </button>
          {wins.map((w) => (
            <button
              key={w.buddy}
              className={`xp-taskbtn ${!w.minimized && order[order.length - 1] === w.buddy ? "active" : ""}`}
              onClick={() => {
                setWins((ws) => ws.map((x) => (x.buddy === w.buddy ? { ...x, minimized: !x.minimized ? true : false } : x)));
                setOrder((o) => [...o.filter((n) => n !== w.buddy), w.buddy]);
                setUnread((u) => ({ ...u, [w.buddy]: 0 }));
              }}
              title={`${w.buddy} - Instant Message`}
            >
              <Sprite icon="im" height={14} />
              <span className="truncate">{w.buddy}</span>
              {(unread[w.buddy] || 0) > 0 && <span className="font-bold text-[#ffe66b]">({unread[w.buddy]})</span>}
            </button>
          ))}
          {roomWins.map((w) => (
            <button
              key={w.room}
              className={`xp-taskbtn ${!w.minimized ? "active" : ""}`}
              onClick={() => setRoomWins((ws) => ws.map((x) => (x.room === w.room ? { ...x, minimized: !x.minimized } : x)))}
              title={`${w.room} - Chat Room`}
            >
              <Sprite icon="chat" height={14} />
              <span className="truncate">{w.room}</span>
            </button>
          ))}
        </div>
        <div className="xp-tray">
          {away && <Sprite icon="away" height={16} title="Away" />}
          <span>
            {new Date(clock).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          </span>
        </div>
      </div>

      {/* Start menu */}
      {showStart && (
        <div
          className="absolute bottom-[30px] left-0 z-[310] w-[220px] border border-[#0f3fa8] bg-[#ece9d8] shadow-[3px_-3px_10px_rgba(0,0,0,0.4)]"
          onMouseLeave={() => setShowStart(false)}
        >
          <div className="titlebar !rounded-none flex items-center gap-2 px-2 py-2">
            <RunningMan size={18} />
            <span>{me}</span>
          </div>
          {[
            { label: "Send Instant Message", run: () => setShowNewIM(true) },
            { label: "Enter a Chat Room", run: () => setShowChatDlg(true) },
            { label: "Write Message", run: () => setShowWrite(true) },
            { label: "Read Messages", run: () => setShowRead(true) },
            { label: "AIM Today", run: () => setShowToday(true) },
            { label: away ? "I'm Back" : "Set Away Message", run: () => setShowAwayDlg(true) },
            { label: "Edit My Profile", run: () => setShowProfileDlg(true) },
            { label: "Preferences", run: () => setShowPrefs(true) },
          ].map((it) => (
            <div
              key={it.label}
              className="cursor-pointer px-3 py-1.5 hover:bg-[#316ac5] hover:text-white"
              onClick={() => { setShowStart(false); it.run(); }}
            >
              {it.label}
            </div>
          ))}
          <div className="mt-1 border-t border-[#aca899] bg-[#dfdbcd] px-3 py-2">
            <button
              className="btn95 w-full font-bold"
              onClick={() => { setShowStart(false); signOff(); }}
            >
              Sign Off
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
