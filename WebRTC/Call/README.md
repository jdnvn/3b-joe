The web UI for the WebRTC video caller, served at `GET /webrtc-call` (the
workflow's `route_type = webpage` entry point). Tenant-authenticated.

Built with React + Tailwind in [App.tsx](App.tsx). Three phases:

1. **Lobby** — name a room (or spin up a random one) to enter the waiting room.
2. **Waiting room** (Google Meet style) — requests camera/mic and shows a live
   self-preview with mute and camera toggles, plus a presence indicator
   ("No one else is here yet" / "1 person is in the call") driven by polling the
   signaling `peek` action every 2s. Opening a shared `#room=<name>` link lands
   here directly. The chosen mic/cam state and the already-acquired media stream
   carry straight into the call when you hit **Join now**.
3. **In call** — full-screen remote video, PiP self view, mute / camera / leave
   controls, and a copyable invite link.

Signaling (SDP + ICE) runs over HTTP polling against
[the Signal step](<../Signal/script.ts>) at `/webrtc-signal`. Media is direct
peer-to-peer WebRTC using Google's public STUN servers (`ICE_SERVERS`). Uses
deterministic caller/callee roles to avoid SDP glare. Two people per room.
