# Distribution

| Channel | Artifact | Built by | Status |
|---|---|---|---|
| Web | `driftboard-web` image | `release.yml`, tag `v*` | Dockerfile written; see [Dokploy](deploy-dokploy.md) |
| Always-on peer | `driftboard-node` image | `release.yml` | Dockerfile written |
| Windows | NSIS `.exe`, MSI | Tauri (`release.yml`) | NSIS installer built locally; unsigned |
| macOS | `.dmg`, universal | Tauri (`release.yml`) | Not built yet; needs signing to avoid Gatekeeper warnings |
| Linux | `.deb`, `.rpm`, AppImage | Tauri (`release.yml`) | Not built yet |
| Linux (sandboxed) | Flatpak | `flatpak/` | Manifest written, untested |
| Any browser | PWA | the web app | Works offline after first visit |

## Desktop app

`apps/desktop` is a [Tauri 2](https://tauri.app) shell around the web build. It uses the system
webview and runs the same wasm peer as the browser, so it also reaches other peers through a
relay. The shell has no native permissions and no commands.

```sh
pnpm moon run desktop:dev      # window around the dev server
pnpm moon run desktop:build    # installers for this OS (needs the Tauri prerequisites)
```

Desktop pages have no public address, so set these when building (repository variables in CI):

- `VITE_SHARE_URL`: your hosted web address, used by **Share**. Without it, the copied link would
  point at the app's internal address. Recipients without the app open it in a browser; anyone
  can also use **Boards → Paste a board link** inside the app.
- `VITE_BLOSSOM`: only if you want different Blossom servers than the public default built into
  the app (`apps/web/src/servers.ts`); desktop has no server of its own to proxy a relative
  `/blossom` path through, so any override here must be an absolute URL.
- `VITE_RELAY`: only if you self-host the relay.

## Release

1. Update `CHANGELOG.md` and versions (`Cargo.toml`, `apps/desktop/src-tauri/Cargo.toml`,
   `tauri.conf.json`, the metainfo release entry).
2. `git tag v0.1.0 && git push --tags`.
3. `release.yml` pushes the images and creates a **draft** release with the installers. Check them,
   then publish.

### Signing

Unsigned installers work but show warnings.

- **macOS:** Apple Developer account, then set secrets `APPLE_CERTIFICATE`,
  `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`,
  `APPLE_TEAM_ID`.
- **Windows:** a code-signing certificate (or Azure Trusted Signing); configure
  `bundle.windows` in `tauri.conf.json` and add the secrets. Until then SmartScreen warns.
- **Updates:** the Tauri updater needs a signing key and a manifest; not set up yet, so users
  update by installing a new release.

## Flatpak

`flatpak/org.driftboard.Driftboard.yml` repackages the release `.deb`, so it suits a bundle or
your own repository:

1. Put the release `.deb` URL and its `sha256sum` into the manifest.
2. `flatpak-builder --user --install --force-clean build flatpak/org.driftboard.Driftboard.yml`
3. `flatpak run org.driftboard.Driftboard`

This has not been run. Check that the GNOME runtime version in the manifest ships WebKitGTK 4.1.

**Flathub** builds from source with no network access. That means generating offline sources for
cargo (`flatpak-cargo-generator` on both `Cargo.lock` files) and node (`flatpak-node-generator`
on `pnpm-lock.yaml`), building the wasm module in the sandbox (`rust-stable` and `llvm`
extensions, a pinned `wasm-bindgen-cli`), and adding screenshots to the metainfo. Do that when
you are ready to submit; it is a separate manifest.

## Not done

- Native iroh in the desktop app (direct connections without a relay).
- Mobile apps.
- Deep links (`driftboard://`) and "open with" for links.
- In-app updates.
