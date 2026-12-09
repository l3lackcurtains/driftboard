# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com), versions follow
[SemVer](https://semver.org). Below 1.0, minor versions may break compatibility.

## [Unreleased]

### Added
- "Fork this board…" in the Network panel: starts a new board with a fresh link, seeded with
  the current content, for sharing with only who you choose. The old link keeps working for
  anyone who already has it — there is still no way to revoke a link itself.
- The Network panel is now open by default instead of behind a click.
- Desktop app (Tauri) for Windows, macOS and Linux; Flatpak manifest.
- Join a board by pasting its link (Boards dialog).
- Images: pasted or inserted pictures sync. Bytes are encrypted in the browser and stored on
  Blossom servers; the document holds only a record. Public servers and relays are built into
  the app (`apps/web/src/servers.ts`), no env vars needed; `VITE_BLOSSOM`/`VITE_RELAY` still
  override them for self-hosting.
- Self-hosted relay option (`--relay`, `DRIFTBOARD_RELAY`, `VITE_RELAY`).
- Continuous integration.

### Security
- Per-session rate limit on incoming sync data; presence flood protection in the browser.
- Property tests for frame, ticket, document and sync-message parsing; a fuzz test for remote
  elements. A non-object entry in a document no longer crashes the editor bridge.

### Fixed
- A shared element missing editor fields no longer crashes the app.
- Edits made just before closing a tab are saved.
- Sync messages up to 64 MiB are accepted (was 8 MiB).
