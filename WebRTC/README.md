A 1-on-1 WebRTC video calling site. Two people open the same room and get a
direct, peer-to-peer audio/video connection in the browser — no app, no account.

**How it works.** The actual media is peer-to-peer WebRTC between the two
browsers (encrypted by default, using Google's public STUN servers for NAT
traversal). 3B has no WebSocket server, so the *signaling* — exchanging SDP
offers/answers and ICE candidates — runs over short-interval HTTP polling
against a small SQLite-backed endpoint.

**Steps**
- [Call](<Call/App.tsx>) — the web UI, served at `GET /webrtc-call`
  (`route_type = webpage`). Lobby to create/join a room, then a Google
  Meet–style waiting room (live camera preview, mic/cam toggles, and a
  presence indicator showing whether anyone is already on the call), then the
  live call screen with mute, camera toggle, picture-in-picture self view, and
  a shareable invite link (`#room=<name>`). Opening a shared link drops you
  straight into the waiting room. Uses the standard *perfect negotiation*
  pattern (caller = impolite, callee = polite) to avoid glare.
- [Signal](<Signal/script.ts>) — the signaling backend at `POST /webrtc-signal`.
  Handles `peek` / `join` / `poll` / `send` / `leave` actions (`peek` is a
  read-only presence check used by the waiting room), keeping room presence and
  a short-lived message queue in the `webrtc` volume.

**Access.** Both routes are space-authenticated. The browser carries the
session cookie automatically when the page polls the signaling route.

**Limits.** Two participants per room. Strict/symmetric NATs may fail without a
TURN relay (STUN-only here) — add TURN credentials to `ICE_SERVERS` in
[Call/App.tsx](<Call/App.tsx>) if you hit connection failures.

**Common changes**
- Group calls: the signaling bus already supports multiple senders; raise the
  presence cap in [Signal/script.ts](<Signal/script.ts>) and switch the UI to a
  mesh of peer connections.
- TURN: edit `ICE_SERVERS` in [Call/App.tsx](<Call/App.tsx>).
