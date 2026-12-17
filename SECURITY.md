# Security policy

## Reporting a vulnerability

Please do not open a public issue for a security problem. Report it privately:
https://github.com/cxsmtp/CommandCenter/security/advisories/new
(GitHub's **Security → Report a vulnerability** on this repository). You will get an answer within five working days.

## Supported versions

Only the latest release is supported: every installation updates itself to it within 15 minutes.

Each release bundle carries signed build provenance: check one with
`gh attestation verify meridian-<version>.tar.gz --repo cxsmtp/CommandCenter`.

## How the code is checked

Every push is scanned with Checkmarx One (SAST, SCA, KICS, containers and the supply chain). Findings are fixed in the
code, or triaged with the reason they cannot be exploited.
