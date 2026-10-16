Polling-based WebRTC signaling backend for the [Call](../Call/App.tsx) UI.

There is no WebSocket server on 3B, so peers exchange SDP offers/answers and ICE
candidates over plain HTTP. Browsers long-ish poll this endpoint a few times a
second. State lives in a SQLite DB in the `webrtc` volume.

**Trigger:** HTTP route `POST /webrtc-signal` (space-authenticated).

The request body is JSON `{ action, room, peer, ... }`:

| action  | purpose |
|---------|---------|
| `join`  | register a peer in a room (max 2). Returns role `caller`/`callee` and current peers. |
| `poll`  | fetch messages addressed to this peer since a cursor; refreshes presence. |
| `send`  | enqueue a signaling message (`offer` / `answer` / `ice` / `bye`) for the other peer. |
| `leave` | drop presence and notify the peer. |

Rooms are 1-on-1. A peer is "present" if seen in the last 15s; stale peers are
swept so a refreshed tab can rejoin.
