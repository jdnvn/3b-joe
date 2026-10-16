import { useCallback, useEffect, useRef, useState } from "react";

// ---- signaling transport ---------------------------------------------------
const branch = new URLSearchParams(location.search).get("branch");
const SIGNAL_URL = "/webrtc-signal" + (branch ? `?branch=${encodeURIComponent(branch)}` : "");

async function rpc(payload: Record<string, unknown>) {
  const res = await fetch(SIGNAL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`signal ${res.status}`);
  return res.json();
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

const randomId = () => Math.random().toString(36).slice(2, 10);
const randomRoom = () =>
  Math.random().toString(36).slice(2, 6) + "-" + Math.random().toString(36).slice(2, 6);

const cleanRoom = (s: string) => s.replace(/[^a-zA-Z0-9-]/g, "").toLowerCase();

// A shared invite carries the room as a ?room= query param, which survives the
// auth redirect a recipient passes through.
const roomFromUrl = () => cleanRoom(new URLSearchParams(location.search).get("room") || "");

// Reflect the current room in the address bar as a query param (no hash), so
// the URL stays copy-pasteable and matches the invite link.
const setRoomInUrl = (roomId: string) => {
  const params = new URLSearchParams(location.search);
  if (roomId) params.set("room", roomId);
  else params.delete("room");
  const qs = params.toString();
  history.replaceState(null, "", location.pathname + (qs ? `?${qs}` : ""));
};

type Phase = "lobby" | "preview" | "incall";
type Conn = "new" | "connecting" | "connected" | "disconnected" | "failed" | "closed";

export default function App() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [roomInput, setRoomInput] = useState(() => roomFromUrl());
  const [name, setName] = useState(
    () => (typeof localStorage !== "undefined" && localStorage.getItem("webrtc-name")) || "",
  );
  const nameRef = useRef(name);
  useEffect(() => {
    nameRef.current = name;
    try {
      localStorage.setItem("webrtc-name", name);
    } catch {}
  }, [name]);
  const [room, setRoom] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [conn, setConn] = useState<Conn>("new");
  const [remotePresent, setRemotePresent] = useState(false);
  const [remoteName, setRemoteName] = useState("");
  const [role, setRole] = useState<"caller" | "callee">("caller");
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);

  // waiting-room presence: names of the people already in the call (excl. you)
  const [presentCount, setPresentCount] = useState<number | null>(null);
  const [presentNames, setPresentNames] = useState<string[]>([]);

  const localVideo = useRef<HTMLVideoElement>(null);
  const previewVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStream = useRef<MediaStream | null>(null);
  const peerId = useRef<string>(randomId());
  const since = useRef(0);
  const polite = useRef(false);
  const makingOffer = useRef(false);
  const ignoreOffer = useRef(false);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const peekTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopped = useRef(false);
  const hadPeer = useRef(false);
  const roomRef = useRef("");

  const send = useCallback(
    (kind: string, payload: unknown) =>
      rpc({ action: "send", room: roomRef.current, peer: peerId.current, kind, payload }).catch(
        () => {},
      ),
    [],
  );

  // ---- teardown ------------------------------------------------------------
  const teardown = useCallback((roomId: string) => {
    stopped.current = true;
    if (pollTimer.current) clearTimeout(pollTimer.current);
    pollTimer.current = null;
    if (peekTimer.current) clearInterval(peekTimer.current);
    peekTimer.current = null;
    if (roomId) rpc({ action: "leave", room: roomId, peer: peerId.current }).catch(() => {});
    pcRef.current?.getSenders().forEach((s) => s.track?.stop());
    pcRef.current?.close();
    pcRef.current = null;
    localStream.current?.getTracks().forEach((t) => t.stop());
    localStream.current = null;
  }, []);

  useEffect(() => {
    const onUnload = () => {
      if (roomRef.current && phase === "incall")
        navigator.sendBeacon?.(
          SIGNAL_URL,
          JSON.stringify({ action: "leave", room: roomRef.current, peer: peerId.current }),
        );
    };
    window.addEventListener("pagehide", onUnload);
    return () => window.removeEventListener("pagehide", onUnload);
  }, [phase]);

  // ---- camera acquisition (shared by waiting room + the live call) ---------
  const ensureStream = useCallback(async () => {
    if (localStream.current) return localStream.current;
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    stream.getAudioTracks().forEach((t) => (t.enabled = micOn));
    stream.getVideoTracks().forEach((t) => (t.enabled = camOn));
    localStream.current = stream;
    return stream;
  }, [micOn, camOn]);

  // ---- waiting room (Google Meet style pre-join) ---------------------------
  const enterPreview = useCallback(
    async (roomId: string) => {
      setError("");
      setBusy(true);
      try {
        const stream = await ensureStream();
        if (previewVideo.current) previewVideo.current.srcObject = stream;
        roomRef.current = roomId;
        setRoom(roomId);
        setRoomInUrl(roomId);
        setPhase("preview");
        setBusy(false);

        // read-only presence poll so we can show who's already in the call
        const peek = async () => {
          try {
            const res = await rpc({ action: "peek", room: roomId, peer: peerId.current });
            const others = (res.peers || []).filter((p: any) => p.peer !== peerId.current);
            setPresentCount(others.length);
            setPresentNames(others.map((p: any) => String(p.name || "").trim()).filter(Boolean));
          } catch {
            /* ignore transient peek errors */
          }
        };
        peek();
        if (peekTimer.current) clearInterval(peekTimer.current);
        peekTimer.current = setInterval(peek, 2000);
      } catch (err: any) {
        console.error(err);
        setError(
          err?.name === "NotAllowedError"
            ? "Camera and microphone access was denied."
            : "Could not access your camera: " + (err?.message || err),
        );
        setBusy(false);
      }
    },
    [ensureStream],
  );

  const leavePreview = useCallback(() => {
    if (peekTimer.current) clearInterval(peekTimer.current);
    peekTimer.current = null;
    localStream.current?.getTracks().forEach((t) => t.stop());
    localStream.current = null;
    if (previewVideo.current) previewVideo.current.srcObject = null;
    setPresentCount(null);
    setPresentNames([]);
    setRoom("");
    roomRef.current = "";
    setRoomInUrl("");
    setPhase("lobby");
  }, []);

  // attach the preview stream once the preview <video> mounts
  useEffect(() => {
    if (phase === "preview" && previewVideo.current && localStream.current) {
      previewVideo.current.srcObject = localStream.current;
    }
  }, [phase]);

  // arriving via a shared invite (?room= or #room=) drops you straight into
  // the waiting room
  useEffect(() => {
    const r = roomFromUrl();
    if (r) enterPreview(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- message handling ----------------------------------------------------
  // Deterministic roles: the caller is the sole offerer, the callee only
  // answers. This avoids SDP glare (and the "m-lines order" error) entirely.
  const handleMessage = useCallback(async (m: any) => {
    const pc = pcRef.current;
    if (!pc) return;
    try {
      if (m.kind === "desc") {
        const desc = m.payload as RTCSessionDescriptionInit;
        if (desc.type === "offer") {
          // Only the callee should ever receive/act on an offer.
          if (!polite.current) return;
          // Ignore a duplicate offer we've already applied.
          if (pc.signalingState !== "stable" && pc.signalingState !== "have-remote-offer") return;
          await pc.setRemoteDescription(desc);
          await pc.setLocalDescription();
          send("desc", pc.localDescription);
        } else if (desc.type === "answer") {
          // Only the caller acts on an answer, and only when expecting one.
          if (polite.current || pc.signalingState !== "have-local-offer") return;
          await pc.setRemoteDescription(desc);
        }
      } else if (m.kind === "ice") {
        try {
          await pc.addIceCandidate(m.payload);
        } catch (err) {
          if (pc.remoteDescription) console.error("addIceCandidate", err);
        }
      } else if (m.kind === "bye") {
        setRemotePresent(false);
        setRemoteName("");
        if (remoteVideo.current) remoteVideo.current.srcObject = null;
      }
    } catch (err) {
      console.error("handleMessage", err);
    }
  }, [send]);

  // ---- start a call --------------------------------------------------------
  const start = useCallback(
    async (roomId: string) => {
      setError("");
      setBusy(true);
      roomRef.current = roomId;
      // hand presence tracking over from the waiting room to the call's poll
      if (peekTimer.current) clearInterval(peekTimer.current);
      peekTimer.current = null;
      try {
        const stream = await ensureStream();

        const join = await rpc({ action: "join", room: roomId, peer: peerId.current, name: nameRef.current });
        if (!join.ok && join.full) {
          setError("This room already has two people in it.");
          setBusy(false);
          return;
        }
        polite.current = join.role === "callee";
        setRole(join.role);

        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS, iceCandidatePoolSize: 4 });
        pcRef.current = pc;
        stopped.current = false;
        since.current = 0;
        hadPeer.current = false;

        stream.getTracks().forEach((t) => pc.addTrack(t, stream));

        pc.onnegotiationneeded = async () => {
          // Callee never initiates an offer (polite.current === true).
          if (polite.current) return;
          try {
            await pc.setLocalDescription();
            send("desc", pc.localDescription);
          } catch (err) {
            console.error("negotiation", err);
          }
        };
        pc.onicecandidate = ({ candidate }) => {
          if (candidate) send("ice", candidate.toJSON());
        };
        pc.ontrack = ({ streams }) => {
          if (remoteVideo.current && streams[0]) {
            remoteVideo.current.srcObject = streams[0];
            setRemotePresent(true);
          }
        };
        pc.onconnectionstatechange = () => {
          setConn(pc.connectionState as Conn);
          if (pc.connectionState === "failed") pc.restartIce();
        };

        setRoom(roomId);
        setRoomInUrl(roomId);
        setPhase("incall");
        setBusy(false);

        // polling loop
        const poll = async () => {
          if (stopped.current) return;
          try {
            const res = await rpc({
              action: "poll",
              room: roomId,
              peer: peerId.current,
              name: nameRef.current,
              since: since.current,
            });
            const others = (res.peers || []).filter((p: any) => p.peer !== peerId.current);
            if (others.length === 0) {
              setRemotePresent(false);
              setRemoteName("");
              hadPeer.current = false;
            } else {
              setRemoteName(String(others[0].name || "").trim());
              if (!hadPeer.current) {
                // A peer just appeared. The caller (re)sends an offer so late
                // joiners and reconnects always get fresh SDP.
                hadPeer.current = true;
                const pc = pcRef.current;
                if (pc && !polite.current && pc.signalingState === "stable") {
                  try {
                    await pc.setLocalDescription();
                    send("desc", pc.localDescription);
                  } catch (err) {
                    console.error("re-offer", err);
                  }
                }
              }
            }
            for (const msg of res.messages || []) {
              since.current = Math.max(since.current, msg.id);
              await handleMessage(msg);
            }
          } catch (err) {
            console.error("poll", err);
          }
        };
        // Poll fast while the handshake is in flight — each offer/answer/ICE
        // message otherwise waits a full poll cycle before the other side sees
        // it — then back off once the peer connection is live.
        const schedule = () => {
          if (stopped.current) return;
          const connected = pcRef.current?.connectionState === "connected";
          pollTimer.current = setTimeout(async () => {
            await poll();
            schedule();
          }, connected ? 1500 : 110);
        };
        poll();
        schedule();
      } catch (err: any) {
        console.error(err);
        setError(
          err?.name === "NotAllowedError"
            ? "Camera and microphone access was denied."
            : "Could not start the call: " + (err?.message || err),
        );
        setBusy(false);
      }
    },
    [ensureStream, handleMessage, send],
  );

  const hangUp = useCallback(() => {
    teardown(room);
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    if (localVideo.current) localVideo.current.srcObject = null;
    setRemotePresent(false);
    setRemoteName("");
    setConn("closed");
    setPresentCount(null);
    setPresentNames([]);
    setRoomInUrl("");
    setRoom("");
    roomRef.current = "";
    setPhase("lobby");
  }, [room, teardown]);

  // Tear down only when the component actually unmounts — NOT on every room
  // change (that previously closed the connection right after joining).
  useEffect(() => () => teardown(roomRef.current), [teardown]);

  // The in-call <video> only mounts once phase === "incall", so attach the
  // local stream here rather than inside start() (where the ref is still null).
  useEffect(() => {
    if (phase === "incall" && localVideo.current && localStream.current) {
      localVideo.current.srcObject = localStream.current;
    }
  }, [phase]);

  const toggleMic = () => {
    const t = localStream.current?.getAudioTracks()[0];
    if (t) { t.enabled = !t.enabled; setMicOn(t.enabled); }
    else setMicOn((v) => !v);
  };
  const toggleCam = () => {
    const t = localStream.current?.getVideoTracks()[0];
    if (t) { t.enabled = !t.enabled; setCamOn(t.enabled); }
    else setCamOn((v) => !v);
  };

  const link = (() => {
    if (!room) return "";
    const params = new URLSearchParams();
    if (branch) params.set("branch", branch);
    params.set("room", room);
    return `${location.origin}${location.pathname}?${params.toString()}`;
  })();
  const [copied, setCopied] = useState(false);
  const copyLink = () => {
    navigator.clipboard?.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  // ==========================================================================
  if (phase === "lobby") {
    return (
      <div className="min-h-full bg-ink text-white font-display flex flex-col">
        <Grain />
        <header className="px-6 sm:px-12 pt-8 flex items-center justify-between relative z-10">
          <div className="font-mono text-xs tracking-[0.3em] text-haze uppercase">3B / webrtc</div>
          <div className="font-mono text-xs text-haze">peer-to-peer · stun</div>
        </header>

        <main className="flex-1 flex items-center px-6 sm:px-12 relative z-10">
          <div className="w-full max-w-5xl mx-auto grid lg:grid-cols-[1.3fr_1fr] gap-12 items-center">
            <div>
              <h1 className="font-display font-extrabold leading-[0.92] tracking-tight text-6xl sm:text-7xl lg:text-8xl">
                Talk,
                <br />
                <span className="text-acid">face to</span>
                <br />
                face.
              </h1>
              <p className="mt-6 text-haze text-lg max-w-md leading-relaxed">
                A direct, encrypted video line between two browsers. No app, no account —
                just a room name and a link to share.
              </p>
            </div>

            <div className="bg-panel border border-line rounded-2xl p-7 shadow-2xl">
              <label className="font-mono text-[11px] tracking-[0.25em] text-haze uppercase">
                Your name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 40))}
                placeholder="e.g. Joe"
                className="mt-3 w-full bg-ink border border-line rounded-lg px-4 py-3 font-mono text-white
                           placeholder:text-haze/50 focus:outline-none focus:border-acid transition-colors"
              />

              <label className="mt-5 block font-mono text-[11px] tracking-[0.25em] text-haze uppercase">
                Room name
              </label>
              <input
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.replace(/[^a-zA-Z0-9-]/g, "").toLowerCase())}
                onKeyDown={(e) => e.key === "Enter" && roomInput && name.trim() && enterPreview(roomInput)}
                placeholder="e.g. team-standup"
                className="mt-3 w-full bg-ink border border-line rounded-lg px-4 py-3 font-mono text-white
                           placeholder:text-haze/50 focus:outline-none focus:border-acid transition-colors"
              />

              <button
                disabled={!roomInput || !name.trim() || busy}
                onClick={() => enterPreview(roomInput)}
                className="mt-4 w-full bg-acid text-ink font-bold py-3.5 rounded-lg tracking-tight text-lg
                           hover:brightness-95 active:scale-[0.99] transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {busy ? "Opening…" : "Join room"}
              </button>

              <button
                disabled={!name.trim() || busy}
                onClick={() => { const r = randomRoom(); setRoomInput(r); enterPreview(r); }}
                className="mt-3 w-full border border-line text-white font-medium py-3 rounded-lg
                           hover:border-acid hover:text-acid transition disabled:opacity-40"
              >
                Start a new room
              </button>

              {error && (
                <p className="mt-4 font-mono text-xs text-red-400 border border-red-500/30 bg-red-500/5 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}
              <p className="mt-4 font-mono text-[11px] text-haze leading-relaxed">
                Two people max. Share the room link and you'll connect automatically.
              </p>
            </div>
          </div>
        </main>
        <footer className="px-6 sm:px-12 pb-6 font-mono text-[11px] text-haze relative z-10">
          your camera + mic stream directly to the other person
        </footer>
      </div>
    );
  }

  // ---- waiting room (pre-join) --------------------------------------------
  if (phase === "preview") {
    const names = presentNames.filter(Boolean);
    const nameList =
      names.length === 1
        ? names[0]
        : names.length === 2
        ? `${names[0]} & ${names[1]}`
        : names.slice(0, -1).join(", ") + " & " + names[names.length - 1];
    const presence =
      presentCount === null
        ? "Checking who's here…"
        : presentCount === 0
        ? "No one else is here yet"
        : names.length > 0
        ? `${nameList} ${names.length === 1 ? "is" : "are"} in the call`
        : presentCount === 1
        ? "1 person is in the call"
        : `${presentCount} people are in the call`;
    const roomFull = (presentCount ?? 0) >= 2;

    return (
      <div className="min-h-full bg-ink text-white font-display flex flex-col">
        <Grain />
        <header className="px-6 sm:px-12 pt-8 flex items-center justify-between relative z-10">
          <div className="font-mono text-xs tracking-[0.3em] text-haze uppercase">3B / webrtc</div>
          <button
            onClick={leavePreview}
            className="font-mono text-xs text-haze hover:text-acid transition"
          >
            ← back
          </button>
        </header>

        <main className="flex-1 flex items-center px-6 sm:px-12 py-8 relative z-10">
          <div className="w-full max-w-5xl mx-auto grid lg:grid-cols-[1.5fr_1fr] gap-10 items-center">
            {/* camera preview */}
            <div className="relative aspect-video rounded-2xl overflow-hidden border border-line bg-black shadow-2xl">
              <video
                ref={previewVideo}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover transition-opacity ${camOn ? "opacity-100" : "opacity-0"}`}
              />
              {!camOn && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-haze">
                  <span className="opacity-60 scale-[2.2]"><CamOffIcon /></span>
                  <span className="font-mono text-xs mt-3">camera is off</span>
                </div>
              )}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3">
                <CtrlButton active={micOn} onClick={toggleMic} label={micOn ? "mute" : "unmute"}>
                  {micOn ? <MicIcon /> : <MicOffIcon />}
                </CtrlButton>
                <CtrlButton active={camOn} onClick={toggleCam} label={camOn ? "camera" : "cam off"}>
                  {camOn ? <CamIcon /> : <CamOffIcon />}
                </CtrlButton>
              </div>
              <span className="absolute top-3 left-4 font-mono text-[10px] text-white/70">preview · you</span>
            </div>

            {/* join panel */}
            <div className="bg-panel border border-line rounded-2xl p-7 shadow-2xl">
              <div className="font-mono text-[11px] tracking-[0.25em] text-haze uppercase">Ready to join</div>
              <h2 className="mt-2 font-display font-extrabold text-3xl tracking-tight break-words">{room}</h2>

              <label className="mt-5 block font-mono text-[11px] tracking-[0.25em] text-haze uppercase">
                Your name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 40))}
                placeholder="e.g. Joe"
                className="mt-2 w-full bg-ink border border-line rounded-lg px-4 py-3 font-mono text-white
                           placeholder:text-haze/50 focus:outline-none focus:border-acid transition-colors"
              />

              <div className="mt-4 flex items-center gap-3 rounded-lg border border-line bg-ink px-4 py-3">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    presentCount && presentCount > 0 ? "bg-acid live-dot" : "bg-haze"
                  }`}
                />
                <span className="font-mono text-sm">{presence}</span>
              </div>

              <button
                disabled={busy || roomFull || !name.trim()}
                onClick={() => start(room)}
                className="mt-5 w-full bg-acid text-ink font-bold py-3.5 rounded-lg tracking-tight text-lg
                           hover:brightness-95 active:scale-[0.99] transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {busy ? "Joining…" : roomFull ? "Room is full" : !name.trim() ? "Enter your name" : "Join now"}
              </button>

              <button
                onClick={copyLink}
                className="mt-3 w-full border border-line text-white font-medium py-3 rounded-lg
                           hover:border-acid hover:text-acid transition"
              >
                {copied ? "copied ✓" : "copy invite link"}
              </button>

              {error && (
                <p className="mt-4 font-mono text-xs text-red-400 border border-red-500/30 bg-red-500/5 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}
              <p className="mt-4 font-mono text-[11px] text-haze leading-relaxed">
                Check your camera and mic, then join. Two people max per room.
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ---- in call -------------------------------------------------------------
  const statusLabel =
    conn === "connected" ? "live" :
    conn === "connecting" || conn === "new" ? "connecting" :
    conn === "failed" ? "reconnecting" : conn;

  return (
    <div className="min-h-full bg-ink text-white font-display flex flex-col">
      <header className="px-4 sm:px-8 py-4 flex items-center justify-between border-b border-line">
        <div className="flex items-center gap-3">
          <span className={`w-2.5 h-2.5 rounded-full ${conn === "connected" ? "bg-acid live-dot" : "bg-haze"}`} />
          <span className="font-mono text-xs tracking-[0.2em] uppercase text-haze">{statusLabel}</span>
          <span className="font-mono text-xs text-white/70">· room {room}</span>
          <span className="hidden sm:inline font-mono text-[10px] text-haze">({role})</span>
        </div>
        <button
          onClick={copyLink}
          className="font-mono text-xs px-3 py-1.5 border border-line rounded-md hover:border-acid hover:text-acid transition"
        >
          {copied ? "copied ✓" : "copy invite link"}
        </button>
      </header>

      <main className="flex-1 relative bg-black overflow-hidden">
        {/* remote */}
        <video
          ref={remoteVideo}
          autoPlay
          playsInline
          className={`absolute inset-0 w-full h-full object-cover ${remotePresent ? "opacity-100" : "opacity-0"}`}
        />
        {remotePresent && remoteName && (
          <span className="absolute top-4 left-4 font-mono text-xs px-3 py-1.5 rounded-full bg-black/50 backdrop-blur text-white border border-white/10">
            {remoteName}
          </span>
        )}
        {!remotePresent && (
          remoteName ? (
            <ConnectingViz name={remoteName} />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-center px-6">
              <div className="w-16 h-16 rounded-full border-2 border-acid/40 border-t-acid animate-spin" />
              <p className="font-display text-2xl font-semibold">Waiting for someone to join…</p>
              <p className="font-mono text-xs text-haze max-w-sm">
                Send the invite link. As soon as they open it, the call connects.
              </p>
              <button
                onClick={copyLink}
                className="mt-2 font-mono text-xs px-4 py-2 bg-acid text-ink font-bold rounded-md"
              >
                {copied ? "copied ✓" : "copy invite link"}
              </button>
            </div>
          )
        )}

        {/* local PiP */}
        <div className="absolute bottom-24 right-4 sm:right-6 w-32 sm:w-48 aspect-[3/4] sm:aspect-video rounded-xl overflow-hidden border border-line shadow-2xl bg-panel">
          <video ref={localVideo} autoPlay playsInline muted className="w-full h-full object-cover" />
          {!camOn && (
            <div className="absolute inset-0 flex items-center justify-center bg-panel font-mono text-[10px] text-haze">
              camera off
            </div>
          )}
          <span className="absolute bottom-1 left-2 font-mono text-[10px] text-white/80">{name.trim() || "you"}</span>
        </div>
      </main>

      <footer className="px-4 py-5 flex items-center justify-center gap-3 sm:gap-4 border-t border-line bg-panel">
        <CtrlButton active={micOn} onClick={toggleMic} label={micOn ? "mute" : "unmute"}>
          {micOn ? <MicIcon /> : <MicOffIcon />}
        </CtrlButton>
        <CtrlButton active={camOn} onClick={toggleCam} label={camOn ? "camera" : "cam off"}>
          {camOn ? <CamIcon /> : <CamOffIcon />}
        </CtrlButton>
        <button
          onClick={hangUp}
          className="px-7 py-3 bg-red-500 hover:bg-red-600 text-white font-bold rounded-full tracking-tight transition active:scale-95"
        >
          Leave
        </button>
      </footer>
    </div>
  );
}

function CtrlButton({
  active, onClick, label, children,
}: { active: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center gap-1 px-4 py-2 rounded-xl border transition active:scale-95 ${
        active ? "border-line bg-ink hover:border-acid" : "border-red-500/40 bg-red-500/10"
      }`}
    >
      <span className="leading-none">{children}</span>
      <span className="font-mono text-[10px] text-haze">{label}</span>
    </button>
  );
}

function ConnectingViz({ name }: { name: string }) {
  const initial = (name.trim()[0] || "?").toUpperCase();
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-7 text-center px-6">
      <div className="relative w-40 h-40 flex items-center justify-center">
        <span className="absolute inset-0 rounded-full border border-acid/60 connect-ring" />
        <span className="absolute inset-0 rounded-full border border-acid/60 connect-ring" style={{ animationDelay: "0.6s" }} />
        <span className="absolute inset-0 rounded-full border border-acid/60 connect-ring" style={{ animationDelay: "1.2s" }} />
        <div className="connect-bob w-24 h-24 rounded-full bg-acid text-ink flex items-center justify-center font-display font-extrabold text-4xl shadow-[0_0_40px_rgba(214,255,63,0.35)]">
          {initial}
        </div>
      </div>
      <div>
        <p className="font-display text-2xl font-semibold">
          Connecting to {name}
          <span className="dot1">.</span>
          <span className="dot2">.</span>
          <span className="dot3">.</span>
        </p>
        <p className="mt-2 font-mono text-xs text-haze">linking up your video — one sec</p>
      </div>
    </div>
  );
}

function Grain() {
  return (
    <div
      className="pointer-events-none fixed inset-0 opacity-[0.04] z-0"
      style={{
        backgroundImage:
          "radial-gradient(var(--color-acid) 0.5px, transparent 0.5px)",
        backgroundSize: "22px 22px",
      }}
    />
  );
}

// ---- icons -----------------------------------------------------------------
const iconProps = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function MicIcon() {
  return (
    <svg {...iconProps}>
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

function MicOffIcon() {
  return (
    <svg {...iconProps}>
      <line x1="3" y1="3" x2="21" y2="21" />
      <path d="M9 5a3 3 0 0 1 6 0v5" />
      <path d="M15 13.5A3 3 0 0 1 9 12v-1" />
      <path d="M5 10a7 7 0 0 0 10.5 6.06M19 10a7 7 0 0 1-.4 2.3" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

function CamIcon() {
  return (
    <svg {...iconProps}>
      <path d="M16 8.5 22 5v14l-6-3.5" />
      <rect x="2" y="6" width="14" height="12" rx="2" />
    </svg>
  );
}

function CamOffIcon() {
  return (
    <svg {...iconProps}>
      <line x1="3" y1="3" x2="21" y2="21" />
      <path d="M16 8.5 22 5v14l-6-3.5V8.5Z" />
      <path d="M14 6H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10" />
    </svg>
  );
}
