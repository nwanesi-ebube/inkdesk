# Inkdesk Future Architecture Notes

This document describes what would be required to add live collaboration, link sharing, and live screen sharing in a future server-backed version of Inkdesk. None of these features are active in the current client-only build, which stores all data locally in IndexedDB.

## 1. Live Collaboration
- **Conflict-Free Data Model (CRDT / OT)**: Represent page elements (`strokes`, `shapes`, `text`, `equations`, `tables`) and PDF annotations as operation logs or Yjs/Automerge CRDT maps keyed by element ID and logical timestamps (`Lamport` or `HLC` clocks) so simultaneous pen strokes and text edits merge deterministically across participants.
- **Realtime Transport**: A stateful WebSocket server (or WebRTC data channels with a signaling relay) to broadcast incremental pointer-up element commits, live transient pointer/laser coordinates, and active participant cursors.
- **Snapshot & History Persistence**: Periodic server-side snapshot compaction in durable storage paired with per-user local undo/redo filtering (undoing only the local participant's own commands rather than reverting peers' strokes).

## 2. Link Sharing
- **Cloud Storage & Asset Deduplication**: Upload serialized notebooks, lesson workspaces, and content-addressed media blobs (PDFs, images, audio/video) to object storage with signed download URLs.
- **Access Control & Share Tokens**: Server-issued capability tokens or authenticated ACLs supporting `view-only` vs `edit` permissions, expiration timestamps, and revocation.
- **Read-Only Viewer Route**: A public or token-gated route that hydrates a shared snapshot without exposing local browser IndexedDB data from other notebooks.

## 3. Live Screen Sharing
- **WebRTC Media Relay (SFU)**: A Selective Forwarding Unit (such as LiveKit or mediasoup) with STUN/TURN servers for NAT traversal so a presenter's canvas or `getDisplayMedia` stream scales beyond two peers without overloading presenter upload bandwidth.
- **Signaling & Room Lifecycle**: Authenticated room signaling endpoints for SDP offer/answer exchange, ICE candidate trickling, presenter handoff, and participant audio mute/unmute controls.
- **Bandwidth & Latency Adaptation**: Simulcast or SVC encoding layers so students on slower connections still receive legible handwriting and slides.
