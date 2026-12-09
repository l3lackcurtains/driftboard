# Deploy on Dokploy

1. Create a **Compose** project from this repository, compose file `compose.prod.yaml`.
2. Domains: add your domain for service `web`, container port `8080`, HTTPS on. HTTPS is
   required: the service worker, `crypto.subtle` and the clipboard do not work over plain HTTP.
3. Deploy. Open the domain: the app creates a board.

That's it — by default the stack is just the `web` service. Public iroh relays and public
Blossom servers are built into the app (`apps/web/src/servers.ts`), so there's no env var to set
and nothing else to run or back up.

## Images

Pasted images are encrypted in the browser (key derived from the board link) before upload, so
whichever Blossom server receives them sees only opaque bytes and the sha256 they're addressed
by. The default servers are `https://blossom.primal.net` and `https://cdn.satellite.earth`, listed
in `apps/web/src/servers.ts`. To use different or additional servers, either edit that file, or
set the build argument `VITE_BLOSSOM` (comma-separated URLs) in `compose.prod.yaml`, which
overrides it without a code change. Check any server's upload size and retention limits, since
this app doesn't control them. The first server in the list is used first; the app does not fail
over automatically if the image fails to upload to it, but a user can clear the board's image and
re-paste.

## Always-on peer (optional)

Without `node`, boards only sync between browsers that are open at the same time — one browser
has to "host" (keep its tab open) for others to join later. Add this service to
`compose.prod.yaml` for a peer that stays up and keeps a copy of the board between visits:

```yaml
services:
  node:
    build:
      context: .
      dockerfile: apps/node/Dockerfile
    restart: unless-stopped
    init: true
    stop_signal: SIGINT
    volumes:
      - data:/data
    security_opt: [no-new-privileges:true]

volumes:
  data:
```

After deploying, read its logs for `ticket (secret): …`, then open
`https://your-domain/#<ticket, URL-encoded>`. Treat the ticket like a password; Dokploy logs are
visible to anyone with project access. Back up the `data` volume (board and keys).

## Self-hosting the relay or Blossom (optional)

Both default to public infrastructure; self-host only if you want data to never leave your own
servers, or the public ones are unreliable for you.

- **Relay:** run your own `iroh-relay` and set `VITE_RELAY` (build argument on `web`) and, if you
  run `node`, `DRIFTBOARD_RELAY` to the same URL. Leave both empty to use n0's public relays.
- **Blossom:** add a `blossom` service and point `VITE_BLOSSOM` at it instead of the public
  servers:

  ```yaml
  services:
    blossom:
      image: ghcr.io/hzrd149/blossom-server:master
      restart: unless-stopped
      volumes:
        - ./deploy/blossom.yml:/app/config.yml:ro
        - blobs:/app/data
      security_opt: [no-new-privileges:true]

  volumes:
    blobs:
  ```

  `web`'s nginx config proxies `/blossom` to this service, so set `VITE_BLOSSOM=/blossom`;
  without it, `web` still uses the public servers built into the app. `deploy/blossom.yml`
  configures it; it is untested against real releases, so check its option names against the
  server version you deploy. Back up the `blobs` volume.

## Updates

Redeploy; the service worker refreshes browsers on the next visit.
