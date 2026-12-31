# Performance at the target scale

Target: 40 SEs running 200–300 POVs, so 200–300 Checkmarx One tenants connected at once, read every 10 minutes, with
managers and VPs watching the portfolio live.

`node scripts/loadtest.mjs 300 40 10` builds that: 300 tenants on the mock Checkmarx One (5–30 projects and 10–70
scans each), a VP, 4 leaders, 8 team leads and 40 SEs, every tenant read once, then 40 people loading the command
center at the same time, 10 rounds (400 requests).

| | Result |
| --- | --- |
| All 300 tenants read (mock, 10 at a time) | 2.6 s |
| Server memory with 300 tenants’ snapshots | 350–600 MB; it also holds with the heap limited to 500 MB |
| Command center, 40 people at once | p50 **45 ms**, p95 407 ms (the first round, every scope new), 0 errors |
| What a VP sees | all 300 POVs, 1.1 MB of JSON, sent compressed (about a tenth) |

Against real tenants a read takes seconds, not milliseconds. Tenants are read in short bursts, 5 at a time
(`CC_READ_CONCURRENCY`), so no read ever weighs on the server or the pages: at about 7 s a read, about 600 tenants
are read in a 15-minute interval. Quiet tenants are read three
times less often, and the slow parts (credits, IAM people, AI settings) once an hour, so a real cycle is lighter.
Raise `CC_READ_CONCURRENCY` for more tenants, or the interval.

What makes it hold:
- **Reading:** a queue with a fixed number of tenants read at once; a person's "Refresh now" goes first; first reads
  spread over the interval; each tenant's sign-in token reused; slow parts hourly; quiet tenants less often; failing
  tenants back off (up to an hour), a refused key waits until it is replaced.
- **Serving:** each POV's row worked out once per change; the portfolio's answer worked out once per scope and
  filter and kept 3 seconds, compressed once; responses over 8 KB gzipped.
- **Page files:** asked for under `/a/<version>/`, where the version is worked out from the files, so a browser keeps
  them for good and asks again only after an update (`src/static-files.js`). The page names one stylesheet and every
  module it needs, so they load side by side. At 80 ms from the server, opening Kendra again went from 1.4 s and 56
  requests to 0.3 s.
- **Browsers:** a tenant read tells the open pages; the Portfolio fetches its list and draws again only when
  something it shows changed (most reads change nothing on screen), at most every 30 seconds, only while it is on
  screen, and never under someone's typing, an open dialog, or a mouse that is moving. A new version never reloads a
  page in use: it waits until the tab is out of sight. No blur or glass effects on panels (they cost the browser a
  repaint of everything under them at each scroll).
- **Health:** `/healthz` reports the reading (tenants, reading now, queued, failing, last read time) and memory.
