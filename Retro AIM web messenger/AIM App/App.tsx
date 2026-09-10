import { useEffect, useRef, useState, useCallback } from "react";

const BASE = (window as any).__ROUTE_PATH__?.replace(/\/aim$/, "") ?? "";
const API = `${BASE}/api`;

type Buddy = { screenName: string; online: boolean; away: boolean; awayMessage: string; profile: string; group: string };
type Msg = { id: number; from: string; to: string; body: string; sentAt: number; auto?: boolean };
type ChatWin = { buddy: string; x: number; y: number; minimized: boolean };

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
function player(file: string) {
  return () => {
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

function Titlebar({ title, onClose, onMin, onDrag }: { title: string; onClose?: () => void; onMin?: () => void; onDrag?: (dx: number, dy: number) => void }) {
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
    >
      <div className="flex items-center gap-1.5 pl-1">
        <RunningMan size={14} />
        <span>{title}</span>
      </div>
      <div className="flex gap-0.5">
        {onMin && <button className="titlebtn" onClick={onMin} onMouseDown={(e) => e.stopPropagation()}>_</button>}
        {onClose && <button className="titlebtn close" onClick={onClose} onMouseDown={(e) => e.stopPropagation()}>✕</button>}
      </div>
    </div>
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
  win, me, buddy, msgs, onClose, onMove, onSend, focus,
}: {
  win: ChatWin; me: string; buddy?: Buddy; msgs: Msg[];
  onClose: () => void; onMove: (dx: number, dy: number) => void;
  onSend: (text: string) => void; focus: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    logRef.current?.scrollTo(0, logRef.current.scrollHeight);
  }, [msgs.length]);

  const send = () => {
    let t = draft.trim();
    if (!t) return;
    if (bold) t = `<b>${t}</b>`;
    if (italic) t = `<i>${t}</i>`;
    onSend(t);
    setDraft("");
  };

  return (
    <div className="win w-[420px] absolute flex flex-col" style={{ left: win.x, top: win.y }} onMouseDown={focus}>
      <Titlebar title={`${win.buddy} - Instant Message`} onClose={onClose} onDrag={onMove} />
      <div className="menubar flex border-b border-[#aca899] bg-[#ece9d8]">
        <div>File</div><div>Edit</div><div>Insert</div><div>People</div>
      </div>
      <div ref={logRef} className="bevel-in mx-1.5 mt-1.5 h-[200px] overflow-y-auto p-1.5 msg-body">
        {msgs.map((m) => (
          <div key={`${m.id}-${m.auto ? "a" : ""}`}>
            <span className={m.from === me ? "text-[#d00000] font-bold" : "text-[#0000cc] font-bold"}>
              {m.auto && <span className="italic">Auto response from </span>}
              {m.from} <span className="text-[10px] font-normal text-gray-500">({fmtTime(m.sentAt)})</span>:
            </span>{" "}
            {renderBody(m.body)}
          </div>
        ))}
        {msgs.length === 0 && <div className="text-gray-400 italic text-[12px]">No messages yet. Say hi!</div>}
      </div>
      <div className="mx-1.5 mt-1 flex items-center gap-1 bevel-out bg-[#ece9d8] px-1 py-0.5">
        <button className={`btn95 !px-2 font-bold ${bold ? "!bg-[#c9d6ef]" : ""}`} onClick={() => setBold(!bold)}>B</button>
        <button className={`btn95 !px-2 italic font-serif ${italic ? "!bg-[#c9d6ef]" : ""}`} onClick={() => setItalic(!italic)}>I</button>
        <button className="btn95 !px-2 underline" title="Just for looks, like the real thing sometimes was">U</button>
        <span className="mx-1 text-gray-400">|</span>
        {["🙂", "😉", "😛", "😃", "🙁"].map((e) => (
          <button key={e} className="btn95 !px-1" onClick={() => setDraft(draft + " " + e)}>{e}</button>
        ))}
      </div>
      <textarea
        className="bevel-in mx-1.5 mt-1 h-[70px] resize-none p-1.5 msg-body outline-none"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
        }}
      />
      <div className="flex items-center justify-between px-1.5 py-1.5">
        <div className="flex gap-1">
          <button className="btn95" title="Purely decorative — be nice">Warn</button>
          <button className="btn95" title="Purely decorative">Block</button>
        </div>
        <div className="flex items-center gap-2">
          {buddy && !buddy.online && <span className="text-gray-500 italic">offline — will deliver</span>}
          {buddy?.away && <span className="text-gray-500 italic">away</span>}
          <button className="btn95 font-bold" onClick={send}>Send</button>
        </div>
      </div>
    </div>
  );
}

function MobileChat({
  me, name, buddy, msgs, onBack, onSend,
}: {
  me: string; name: string; buddy?: Buddy; msgs: Msg[];
  onBack: () => void; onSend: (text: string) => void;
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
    <div className="fixed inset-0 flex flex-col bg-[#ece9d8]" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="titlebar !rounded-none flex items-center gap-2 px-2 py-2.5" style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}>
        <button className="text-white text-[22px] leading-none px-2 -ml-1" onClick={onBack}>‹</button>
        <RunningMan size={18} />
        <div className="flex-1 min-w-0">
          <div className="truncate text-[15px]">{name}</div>
          <div className="text-[10px] font-normal opacity-80">
            {buddy?.away ? "Away" : buddy?.online ? "Online" : "Offline — messages will deliver"}
          </div>
        </div>
      </div>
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
              {m.from} <span className="text-[11px] font-normal text-gray-500">({fmtTime(m.sentAt)})</span>:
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

export default function App() {
  const [me, setMe] = useState<string | null>(null);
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
  const isMobile = useIsMobile();
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const activeChatRef = useRef(activeChat);
  activeChatRef.current = activeChat;
  const sinceId = useRef(0);
  const winsRef = useRef(wins);
  winsRef.current = wins;
  const buddiesRef = useRef(buddies);
  buddiesRef.current = buddies;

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
    if (localStorage.getItem("aim_token")) {
      api("sync", { sinceId: 0 })
        .then((r) => { setMe(r.me.screenName); })
        .catch(() => localStorage.removeItem("aim_token"));
    }
  }, []);

  const send = async (to: string, body: string) => {
    const optimistic: Msg = { id: -Date.now(), from: me!, to, body, sentAt: Date.now() };
    setMsgs((m) => [...m, optimistic]);
    sounds.send();
    try {
      const r = await api("send", { to, body });
      if (r.autoResponse) {
        setMsgs((m) => [...m, { id: -Date.now() - 1, from: r.autoResponse.from, to: me!, body: r.autoResponse.body, sentAt: Date.now(), auto: true }]);
      }
    } catch {}
  };

  const signOff = async () => {
    try { await api("signoff"); } catch {}
    localStorage.removeItem("aim_token");
    sounds.goodbye();
    setMe(null); setWins([]); setBuddies([]); setMsgs([]);
  };

  const addBuddy = async () => {
    setAddErr("");
    try {
      await api("addBuddy", { screenName: addName });
      setAddName("");
      sync();
    } catch (e: any) { setAddErr(e.message); }
  };

  if (!me) return (
    <div className="w-screen h-screen relative">
      <title>Sign On - Instant Messenger</title>
      <SignOn onSignedOn={setMe} />
    </div>
  );

  const online = buddies.filter((b) => b.online);
  const offline = buddies.filter((b) => !b.online);

  const BuddyRow = ({ b }: { b: Buddy }) => (
    <div
      className="pl-5 py-px cursor-pointer hover:bg-[#316ac5] hover:text-white flex items-center gap-1"
      onDoubleClick={() => openChat(b.screenName)}
      title={b.away ? `Away: ${b.awayMessage}` : b.profile || undefined}
    >
      <span className={b.online ? (b.away ? "text-yellow-600" : "") : "text-gray-400"}>
        {b.away ? "🌙" : b.online ? "" : ""}
      </span>
      <span className={`${b.online ? "text-black" : "text-gray-400 italic"} ${b.away ? "italic" : ""}`}>
        {b.screenName}
        {(unread[b.screenName] || 0) > 0 && <span className="ml-1 font-bold text-[#d00000]">({unread[b.screenName]})</span>}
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
                <button className="btn95 !px-3 !py-2 !text-[14px]" onClick={addBuddy} disabled={!addName.trim()}>Add</button>
              </div>
              {addErr && <div className="text-red-700 text-[13px]">{addErr}</div>}
              <div className="font-bold text-[#02339c] text-[14px] mt-3">Remove</div>
              {buddies.map((b) => (
                <div key={b.screenName} className="flex justify-between items-center py-1.5 border-b border-[#f0eee4]">
                  <span className="text-[15px]">{b.screenName}</span>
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
            msgs={msgs.filter((m) => m.from === activeChat || m.to === activeChat)}
            onBack={() => setActiveChat(null)}
            onSend={(t) => send(activeChat, t)}
          />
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

      {/* Buddy List */}
      <div className="win w-[210px] absolute left-6 top-6 flex flex-col" style={{ height: "min(560px, calc(100vh - 48px))" }}>
        <Titlebar title={`${me}'s Buddy List`} />
        <div className="menubar flex border-b border-[#aca899] bg-[#ece9d8]">
          <div onClick={() => setShowAwayDlg(true)}>My AIM</div>
          <div>People</div>
          <div onClick={signOff}>Sign Off</div>
        </div>
        <div className="flex items-center gap-2 px-2 py-1.5 bg-gradient-to-b from-[#fff6d8] to-[#ffe9a8] border-b border-[#e0c869]">
          <RunningMan size={28} />
          <div>
            <div className="font-bold text-[#02339c]">{me}</div>
            {away ? <div className="italic text-[#a06000]">Away</div> : <div className="text-[#207020]">Online</div>}
          </div>
        </div>
        <div className="flex text-center border-b border-[#aca899]">
          <div className={`flex-1 py-1 cursor-pointer ${tab === "online" ? "bg-white font-bold" : "bg-[#d8d4c4]"}`} onClick={() => setTab("online")}>Online</div>
          <div className={`flex-1 py-1 cursor-pointer ${tab === "setup" ? "bg-white font-bold" : "bg-[#d8d4c4]"}`} onClick={() => setTab("setup")}>List Setup</div>
        </div>
        <div className="bevel-in m-1.5 flex-1 overflow-y-auto py-1">
          {tab === "online" ? (
            <>
              <div className="px-1 font-bold text-[#02339c]">▾ Buddies ({online.length}/{buddies.length})</div>
              {online.map((b) => <BuddyRow key={b.screenName} b={b} />)}
              <div className="px-1 font-bold text-[#02339c] mt-2">▾ Offline ({offline.length}/{buddies.length})</div>
              {offline.map((b) => <BuddyRow key={b.screenName} b={b} />)}
              {buddies.length === 0 && (
                <div className="px-2 py-3 text-gray-500 italic">Your Buddy List is empty. Use List Setup to add buddies by screen name.</div>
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
              <button className="btn95" onClick={addBuddy} disabled={!addName.trim()}>Add Buddy</button>
              {addErr && <div className="text-red-700">{addErr}</div>}
              <div className="font-bold text-[#02339c] mt-2">Remove</div>
              {buddies.map((b) => (
                <div key={b.screenName} className="flex justify-between items-center">
                  <span>{b.screenName}</span>
                  <button className="btn95 !px-2" onClick={async () => { await api("removeBuddy", { screenName: b.screenName }); sync(); }}>✕</button>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="flex justify-around px-1 pb-1.5 pt-0.5">
          <button
            className="btn95 flex flex-col items-center !px-3"
            onClick={() => { const sel = online[0] || buddies[0]; if (sel) openChat(sel.screenName); }}
          >
            <span className="text-[14px]">💬</span>IM
          </button>
          <button className="btn95 flex flex-col items-center !px-3" onClick={() => setShowAwayDlg(true)}>
            <span className="text-[14px]">🌙</span>Away
          </button>
          <button className="btn95 flex flex-col items-center !px-3" onClick={() => setTab("setup")}>
            <span className="text-[14px]">🛠️</span>Setup
          </button>
        </div>
      </div>

      {/* Chat windows */}
      {wins
        .slice()
        .sort((a, b) => order.indexOf(a.buddy) - order.indexOf(b.buddy))
        .map((w) => (
          <ChatWindow
            key={w.buddy}
            win={w}
            me={me}
            buddy={buddies.find((b) => b.screenName === w.buddy)}
            msgs={msgs.filter((m) => m.from === w.buddy || m.to === w.buddy)}
            onClose={() => setWins((ws) => ws.filter((x) => x.buddy !== w.buddy))}
            onMove={(dx, dy) => setWins((ws) => ws.map((x) => (x.buddy === w.buddy ? { ...x, x: x.x + dx, y: x.y + dy } : x)))}
            onSend={(t) => send(w.buddy, t)}
            focus={() => { setOrder((o) => [...o.filter((n) => n !== w.buddy), w.buddy]); setUnread((u) => ({ ...u, [w.buddy]: 0 })); }}
          />
        ))}

      {/* Away dialog */}
      {showAwayDlg && (
        <div className="win w-[300px] absolute left-1/2 top-1/3 -translate-x-1/2 z-50">
          <Titlebar title="Away Message" onClose={() => setShowAwayDlg(false)} />
          <div className="p-3 flex flex-col gap-2">
            {away ? (
              <>
                <div>You are currently away.</div>
                <button className="btn95 font-bold" onClick={async () => { await api("setAway", { away: false }); setAway(false); setShowAwayDlg(false); }}>
                  I'm Back
                </button>
              </>
            ) : (
              <>
                <div className="font-bold text-[#02339c]">Enter a new Away Message:</div>
                <textarea className="bevel-in h-[70px] p-1.5 resize-none outline-none msg-body" value={awayMsg} onChange={(e) => setAwayMsg(e.target.value)} />
                <div className="flex justify-end gap-2">
                  <button className="btn95" onClick={() => setShowAwayDlg(false)}>Cancel</button>
                  <button className="btn95 font-bold" onClick={async () => { await api("setAway", { away: true, awayMessage: awayMsg }); setAway(true); setShowAwayDlg(false); }}>
                    OK
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
