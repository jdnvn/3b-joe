import { useCallback, useEffect, useRef, useState } from "react";

type Message = {
  id: string;
  nickname: string;
  text: string;
  image: string;
  at: string;
};

const PALETTE = ["#000000", "#3b4cca", "#c81e1e", "#1f7a3d"];
const SIZES = [2, 3, 5, 9];
const W = 460;
const H = 120;

function apiUrl() {
  const branch = new URLSearchParams(window.location.search).get("branch");
  return branch ? `/pictochat-messages?branch=${encodeURIComponent(branch)}` : "/pictochat-messages";
}

function NameTab({ name }: { name: string }) {
  return (
    <span className="inline-block border-2 border-black bg-[#8f9bd6] px-1.5 py-[1px] text-[8px] leading-4 text-black">
      {name}
    </span>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);

  const [messages, setMessages] = useState<Message[]>([]);
  const [nickname, setNickname] = useState("");
  const [text, setText] = useState("");
  const [color, setColor] = useState(PALETTE[0]);
  const [size, setSize] = useState(SIZES[1]);
  const [eraser, setEraser] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNickname(localStorage.getItem("pictochat:nickname") ?? "");
  }, []);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
  }, []);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;

    const tick = async () => {
      try {
        const res = await fetch(apiUrl(), { headers: { Accept: "application/json" } });
        if (res.ok) {
          const data = (await res.json()) as { messages: Message[] };
          if (!stopped) setMessages(data.messages ?? []);
        }
      } catch {
        // transient; the next tick retries
      }
      if (!stopped) timer = window.setTimeout(tick, 3000);
    };

    tick();
    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const board = boardRef.current;
    if (board) board.scrollTop = board.scrollHeight;
  }, [messages.length]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = eraser ? "#ffffff" : color;
    ctx.lineWidth = eraser ? Math.max(size * 3, 14) : size;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  };

  const clear = useCallback(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    setDirty(false);
  }, []);

  const send = async () => {
    const canvas = canvasRef.current;
    if (!canvas || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(apiUrl(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: nickname.trim() || "Anon",
          text,
          image: canvas.toDataURL("image/png"),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error ?? `send failed (${res.status})`);
      }
      const data = (await res.json()) as { message: Message };
      setMessages((prev) => [...prev, data.message].slice(-40));
      localStorage.setItem("pictochat:nickname", nickname.trim());
      setText("");
      clear();
    } catch (err) {
      setError(err instanceof Error ? err.message : "send failed");
    } finally {
      setSending(false);
    }
  };

  const me = nickname.trim() || "Anon";

  return (
    <div className="min-h-screen bg-[#4e5865] px-3 py-6 text-black">
      <title>PictoChat</title>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap" />
      <style>{`
        html, body { background: #4e5865; }
        * { font-family: 'Silkscreen', monospace; -webkit-font-smoothing: none; }
        .ds { image-rendering: pixelated; }
        .bevel-out { box-shadow: inset 1px 1px 0 #e6ebf2, inset -1px -1px 0 #5f6b7a; }
        .bevel-in { box-shadow: inset -1px -1px 0 #e6ebf2, inset 1px 1px 0 #5f6b7a; }
        .hinge { background: repeating-linear-gradient(90deg, #7d879a 0 3px, #6a7484 3px 6px); }
      `}</style>

      <div className="mx-auto w-full max-w-[620px] border-2 border-black bg-[#aeb8c6] p-2 shadow-[6px_6px_0_#2b323c]">
        <div className="border-2 border-black bg-[#aeb8c6] p-1">
          <div className="bevel-out mb-1 flex items-center justify-center gap-1 border-2 border-black bg-[#8e99a8] px-2 py-1">
            <span className="text-[11px] tracking-[0.3em] text-[#2b323c]">PICT</span>
            <span className="grid h-3 w-3 place-items-center border border-black bg-white text-[7px] leading-none">
              O
            </span>
            <span className="text-[11px] tracking-[0.3em] text-[#2b323c]">CHAT</span>
          </div>

          <div className="mb-1 border-2 border-black bg-black px-2 py-1">
            <span className="text-[8px] leading-4 text-[#f7d64a]">
              Now entering <span className="text-white">A</span>: {me}
            </span>
          </div>

          <div ref={boardRef} className="h-[300px] overflow-y-auto border-2 border-black bg-white p-1.5">
            {messages.length === 0 ? (
              <p className="mt-28 text-center text-[8px] leading-5 text-[#8c96a6]">
                nothing here yet.
                <br />
                draw a message below.
              </p>
            ) : (
              <ul className="space-y-2">
                {messages.map((m) => (
                  <li key={m.id} className="border-2 border-black bg-white">
                    <div className="flex items-center justify-between border-b-2 border-black px-1 pt-1 pb-0.5">
                      <NameTab name={m.nickname} />
                      <span className="pr-1 text-[7px] text-[#8c96a6]">
                        {new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    {m.text ? <p className="px-2 py-1 text-[8px] leading-4">{m.text}</p> : null}
                    <img src={m.image} alt={`drawing by ${m.nickname}`} className="ds block max-h-40 w-full object-contain" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="hinge my-2 h-2 border-y-2 border-black" />

        <div className="border-2 border-black bg-[#aeb8c6] p-1">
          <div className="flex gap-1">
            <div className="flex w-8 flex-col items-center gap-1 border-2 border-black bg-[#8e99a8] py-1">
              {PALETTE.map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    setColor(c);
                    setEraser(false);
                  }}
                  aria-label={`pen color ${c}`}
                  className={`h-5 w-5 border-2 border-black ${color === c && !eraser ? "bevel-in" : "bevel-out"}`}
                  style={{ background: c }}
                />
              ))}
              <button
                onClick={() => setEraser((v) => !v)}
                aria-label="eraser"
                className={`h-5 w-5 border-2 border-black bg-white text-[7px] leading-none ${
                  eraser ? "bevel-in" : "bevel-out"
                }`}
              >
                E
              </button>
              <button
                onClick={clear}
                aria-label="clear canvas"
                className="bevel-out h-5 w-5 border-2 border-black bg-white text-[7px] leading-none"
              >
                X
              </button>
            </div>

            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center gap-1 border-2 border-black bg-white px-1 py-0.5">
                <NameTab name={me} />
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value.slice(0, 140))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") send();
                  }}
                  placeholder="type here..."
                  className="min-w-0 flex-1 bg-white px-1 text-[8px] outline-none placeholder:text-[#b9c1cc]"
                />
              </div>

              <canvas
                ref={canvasRef}
                width={W}
                height={H}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drawing.current = true;
                  const p = pos(e);
                  last.current = p;
                  stroke(p, { x: p.x + 0.01, y: p.y });
                  setDirty(true);
                }}
                onPointerMove={(e) => {
                  if (!drawing.current || !last.current) return;
                  const p = pos(e);
                  stroke(last.current, p);
                  last.current = p;
                }}
                onPointerUp={() => {
                  drawing.current = false;
                  last.current = null;
                }}
                onPointerLeave={() => {
                  drawing.current = false;
                  last.current = null;
                }}
                className="ds block w-full touch-none border-2 border-black bg-white"
                style={{ aspectRatio: `${W} / ${H}`, cursor: "crosshair" }}
              />
            </div>

            <div className="flex w-14 flex-col gap-1">
              <button
                onClick={send}
                disabled={sending || !dirty}
                className="bevel-out flex-1 border-2 border-black bg-[#8e99a8] text-[8px] text-[#2b323c] disabled:text-[#6f7987]"
              >
                {sending ? "..." : "SEND"}
              </button>
              <div className="flex flex-col gap-0.5 border-2 border-black bg-[#8e99a8] p-1">
                {SIZES.map((s) => (
                  <button
                    key={s}
                    onClick={() => setSize(s)}
                    aria-label={`pen size ${s}`}
                    className={`grid h-4 place-items-center border-2 border-black bg-white ${
                      size === s ? "bevel-in" : "bevel-out"
                    }`}
                  >
                    <span className="block bg-black" style={{ width: s + 1, height: s + 1 }} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-1 flex items-center justify-between gap-2 border-2 border-black bg-[#8e99a8] px-2 py-1">
            <label className="flex items-center gap-1 text-[8px] text-[#2b323c]">
              NAME
              <input
                value={nickname}
                onChange={(e) => setNickname(e.target.value.slice(0, 12))}
                placeholder="you"
                className="bevel-in w-24 border-2 border-black bg-white px-1 text-[8px] outline-none placeholder:text-[#b9c1cc]"
              />
            </label>
            <span className="text-[8px] text-[#2b323c]">{messages.length}/40 notes</span>
          </div>

          {error ? (
            <p className="mt-1 border-2 border-black bg-black px-2 py-1 text-[8px] text-[#ff6b6b]">{error}</p>
          ) : (
            <p className="mt-1 px-1 text-[8px] text-[#4a5460]">
              {dirty ? "Press SEND to post your note." : "Draw on the lower screen, then press SEND."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
