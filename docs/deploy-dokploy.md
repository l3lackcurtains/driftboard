# Deploy on Dokploy

1. Create a **Compose** project from this repository, compose file `compose.yaml`, service `web`
   (the file also defines `node`, an optional always-on peer — see below; only enable the
   services you want).
2. Domains: add your domain for service `web`, container port `8080`, HTTPS on. HTTPS is
   required: the service worker, `crypto.subtle` and the clipboard do not work over plain HTTP.
3. Deploy. Open the domain: the app creates a board.

That's it — by default `web` alone is enough. Public iroh relays and public Blossom servers are
built into the app (`apps/web/src/servers.ts`), so there's no env var to set and nothing else to
run or back up.

## Images

Pasted images are encrypted in the browser (key derived from the board link) before upload, so
whichever Blossom server receives them sees only opaque bytes and the sha256 they're addressed
by. The default servers are `https://blossom.primal.net` and `https://cdn.satellite.earth`, listed
in `apps/web/src/servers.ts`. To use different or additional servers, either edit that file, or
set the build argument `VITE_BLOSSOM` (comma-separated URLs) in `compose.yaml`, which overrides
it without a code change. Check any server's upload size and retention limits, since
this app doesn't control them. The first server in the list is used first; the app does not fail
over automatically if the image fails to upload to it, but a user can clear the board's image and
re-paste.

## Always-on peer (optional)

Without `node`, boards only sync between browsers that are open at the same time — one browser
has to "host" (keep its tab open) for others to join later. Enable the `node` service already in
`compose.yaml` (in Dokploy, add it as a second service from the same Compose project) for a peer
that stays up and keeps a copy of the board between visits.

After deploying, read its logs for `ticket (secret): …`, then open
`https://your-domain/#<ticket, URL-encoded>`. Treat the ticket like a password; Dokploy logs are
visible to anyone with project access. Back up the `data` volume (board and keys).

## Self-hosting the relay (optional)

By default peers use n0's public relays; self-host only if you want data to never leave your own
servers, or the public ones are unreliable for you. Run your own `iroh-relay` and set
`VITE_RELAY` (build argument on `web`) and, if you run `node`, `DRIFTBOARD_RELAY` to the same
URL. Leave both empty to use n0's public relays.

## Updates

Redeploy; the service worker refreshes browsers on the next visit.
