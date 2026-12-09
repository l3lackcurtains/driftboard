# Deploy on Dokploy

1. Create a **Compose** project from this repository, compose file `compose.prod.yaml`.
2. Domains: add your domain for service `web`, container port `8080`, HTTPS on. HTTPS is
   required: the service worker, `crypto.subtle` and the clipboard do not work over plain HTTP.
3. Optional environment: `VITE_RELAY` (build argument) and `DRIFTBOARD_RELAY` (node), both the
   same URL, if you run your own `iroh-relay`. Leave empty to use n0's public relays.
4. Deploy. Open the domain: the app creates a board.
5. Always-on peer: read the `node` logs for `ticket (secret): …`, then open
   `https://your-domain/#<ticket, URL-encoded>`. Treat the ticket like a password; Dokploy logs
   are visible to anyone with project access.

## Images

Pasted images are encrypted in the browser (key derived from the board link) and stored by the
`blossom` service, which `web` exposes at `/blossom`. The server sees only opaque bytes.
`deploy/blossom.yml` configures it; it is untested against real releases, so check its option
names against the server version you deploy. To use other or additional Blossom servers, set the
build argument `VITE_BLOSSOM` to a comma-separated list of URLs (default `/blossom`). Back up the
`blobs` volume.

Back up the `data` volume (board and keys). Updates: redeploy; the service worker refreshes
browsers on the next visit.
