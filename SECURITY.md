# Security policy

driftboard has **not been audited**. Read [docs/security.md](docs/security.md) for the threat
model and known limits before relying on it for sensitive work.

## Reporting a vulnerability

Do not open a public issue. Use GitHub's
[private vulnerability reporting](https://github.com/l3lackcurtains/driftboard/security/advisories/new)
on this repository. Include what you found, how to reproduce it, and the affected version.

You can expect an acknowledgement within a week. Fixes ship in a patch release and the advisory
credits you unless you prefer otherwise.

## Supported versions

Only the latest release receives security fixes while the project is below 1.0.

## Scope

In scope: the sync protocol, ticket and key handling, presence encryption, the node, the browser
app, and the container images. Out of scope: anyone who holds a board link can edit that board
(that is the design), and relays seeing peer addresses and traffic volume.
