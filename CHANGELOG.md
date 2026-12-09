# Kendra version log

Every release, newest first: the version shown at the bottom of the menu, the day it was published, and what it changed. Settings → Update & recovery shows the same notes for each version.

## 1.0.51 · 2026-12-09

**Presentation templates: arrange built-in ones too; overview letter second, AppSec for AI in the appendix**

- Built-in templates (Kendra standard) get the ◀ ▶ arrows and drag and drop.
  "Save as my copy" keeps the arrangement as the person's own template.
  (Classic keeps its fixed order.)
- The default order: the Executive overview letter is the second slide;
  "AppSec for the Age of AI-Generated Risk" moves to the appendix. Templates
  still holding the old default order (never rearranged) take the new one.
- Previews: the designer says why they cannot be drawn: LibreOffice not in
  the container (installing it on the server itself does not count), or an
  image from before 1.0.90 where it does not start, with what to do.

## 1.0.50 · 2026-11-30

**Success criteria: one per engine, duplicates merged, and why one is not done yet**

- Picking an engine that a business goal already tests (its criterion names the
  engine as capRef) no longer adds it twice, in the wizard (Add, Edit) and on
  the server. A goal's criterion for an engine already picked joins that one,
  bringing the goal's words. The same words twice give one criterion.
  (A goal may still test one engine in two ways: criteria 1.1 and 1.2 stay.)
- Criteria tab: "Merge N duplicates" folds POVs made before into one per
  engine, keeping the one furthest along with the others' goal, test, notes,
  demo and priority.
- The criterion dialog says what Kendra looks for in the tenant to mark it
  done (a scan with the engine, scans from a tool, a feedback app, …), what it
  has seen, and that looking at a screen in Checkmarx One leaves nothing to
  check. Goal criteria now get their "How to show it" too.

## 1.0.49 · 2026-11-28

**QA fixes: the remaining minor and polish items**

- Portfolio column filters match what is shown ("Nov", "Dec 30", "ended"),
  and a number filter that is not one is marked.
- Insights: roll-ups count the same POVs as the headline, so the totals add
  up; "At risk or unlikely" says what the list holds; the SE's region and the
  tenant's region are separate roll-ups; gap rows open onto their POVs; the
  three columns keep their widths when a tab changes; plain zeros.
- Health follows the outlook (unlikely: Needs you; at risk: Watch); before
  the POV it says so, not "On track".
- The criterion just edited keeps the focus after the list redraws.
- Dialogs are announced as modal dialogs named by their heading; table
  columns say how they are sorted; Download .eml is described properly.
- Profile: the Email to Salesforce card stays after changing the look.
- Wizard: the steps on one line and the same height on every step.
- Wording: "tickets in Jira", "<customer>'s goals" everywhere, no test item
  repeating its criterion, one date format (27 Nov 2026).
- Teams from the FTR command center: a failed sync names its cause and the
  address, and shows on People too.

## 1.0.48 · 2026-11-27

**QA fixes: Save button for mail/SSO/sign-in, day counts, gzip, smaller things**

From the live QA review of 1.0.94:
- Email server, own-mailbox sending, Single sign-on and Sign-in settings
  wait for Save: a stray keystroke no longer changes live mail or sign-in.
  (General and Branding still save as you type.)
- Days left, days late, tenant days and close dates count calendar days
  (27 Nov to 18 Dec is 21, whatever the hour), so "within 7 days" is right.
- Static files are compressed and revalidated (ETag): faster pages.
- Downloads say "Preparing the file…" and "Downloaded".
- Portfolio: "x of all shown", with Show everything.
- Pace: no "On pace: on pace" repeat; no frozen "Next read 0:00".
- Results page: held sessions, then "Still planned"; no stray ×.
- #/opp/<id>/results opens the Results tab.
- Get help warns when no address receives the requests.
- Add AM / Add SE lists real people, not admin or .local accounts.
- The edit wizard points to Notes & tasks → Sessions for meetings.

## 1.0.47 · 2026-11-27

**QA fixes: no secrets in drafts, readable toasts, wizard goals, counts and checks, demos, team on results**

From the live QA review of 1.0.94:
- Drafts never keep passwords, API keys, secrets or tokens. Old drafts with
  them, and other people's drafts, are cleared at sign-in; all at sign-out.
  A draft goes the moment its form is sent, so Add or Save never refills it.
- Toasts are readable in the default look (light text on the dark pill).
- Open in Outlook stays under Microsoft's address limit (AADSTS90015): a long
  message goes on the clipboard to paste.
- Meeting dates: a changed date moves the later meetings in place, with no
  redraw under the typing (the blur error is gone).
- Business goals: only the goals chosen. A picked engine joins one of them,
  never adds another.
- The wizard's Review counts the criteria the goals bring, and agrees with the
  footer and the POV created.
- The wizard checks at the field: end before start, links that are not links,
  incomplete emails, and at least one business goal.
- A criterion the SE demonstrated says "Demonstrated by the SE", with when,
  where and who, in emails, the success-criteria report and the deck.
- Discovery recap: the call's own date (never a future one), and the tools as
  named in the toolchain. The kick-off matches the check-ins planned, and the
  AM from the wizard is copied on emails.
- Results page and success-criteria report list the POV team (AM, SEs). The
  customer summary leaves out internal tasks and says when it was written.
  No pace projection in the first three days.
- An expired tenant licence on a running POV is red ("expired") and a gap.
- Designer: the template name typed is kept; positions read "Main deck 3 of
  8" / "Appendix 2 of 6", and the arrows at the divider say they cross it.

## 1.0.46 · 2026-11-27

**POV emails from the SE's own address: Open in Outlook, and Send through Microsoft 365**

- Open in Outlook (Customer tab → Write an email): a new message in Outlook on
  the web, from the SE's own mailbox, with To, Cc, subject and body filled in.
  Sign-in is the company's usual one (Okta / Microsoft); nothing to set up.
- Send from my mailbox: with Settings → Email → "From each SE's own mailbox"
  on, Send goes out through Microsoft Graph as the signed-in SE and is kept in
  their Sent Items. It uses the Microsoft app already set up for SharePoint.
  The Microsoft 365 admin grants it Mail.Send (admin consent), ideally limited
  to the SEs' mailboxes with an application access policy. Only addresses of
  the listed domains send this way; anyone else uses the email server. A test
  button sends the Admin a message from their own mailbox.

## 1.0.45 · 2026-11-27

**Customer tab: the POV team in the stakeholder list**

- The opportunity's SE is always listed first, as the POV team's Opportunity SE.
  Change opens the owner choice for those who may reassign.
- Add AM and Add SE: pick someone from Kendra (name and email filled in) or
  type them. They are listed as the POV team and copied on POV emails.
- The deck cover lists the account manager and every SE.

## 1.0.44 · 2026-11-27

**Opportunity wizard: every section any time; meetings from today, twice a week**

- Edit on a POV opens the wizard with everything filled in: the opportunity,
  business goals, toolchain, POV plan & APMA, templates, engines, integrations.
  Any step can be opened from the top, and Save works from any step.
  Criteria already there can change priority or be taken out; Review lists
  what will be removed, with completed ones marked. (Edit details is in •••.)
- New POV meetings start on the start date (today by default) with check-ins
  twice a week until the end date, then the wrap-up. A pre-POV call only when
  it is not in the past.
- Changing a meeting's date moves every meeting after it by the same days.
  Changing the POV dates re-plans meetings not yet edited, and moves edited
  ones with the start.

## 1.0.43 · 2026-11-26

**Presentation templates: Kendra standard and Classic built in; Chakra and Version Kendra go**

They were only other slide orders of a team's own template, which the
designer arranges as wanted. A POV or team that had one set takes the
organisation's default. The built-ins no longer borrow a team's PowerPoint.

## 1.0.42 · 2026-11-26

**Container image: LibreOffice starts (slide previews)**

Alpine's LibreOffice Impress will not start at all without libreoffice-writer:
it aborts with a RuntimeException, so the designer said "Previews need
LibreOffice". The image now installs libreoffice-writer too. The build also
runs soffice and pdftoppm once, so an image whose LibreOffice cannot start is
never published.

## 1.0.41 · 2026-11-26

**Slide previews: LibreOffice is looked for again when the first check fails**

A fresh container's first LibreOffice start can be slow. A failed check is now
retried after two minutes (with a longer wait), instead of being kept until the
next restart.

## 1.0.40 · 2026-11-26

**Presentation designer: arrows under each slide; covers keep the team's artwork**

- Each slide in the designer has a clear ◀ position ▶ bar under its picture.
  The arrows also move a slide between the main deck and the appendix.
- Drag and drop works: the picture is the handle, with move effects set.
- The built-in Chakra and Version Kendra templates are drawn in the team's
  PowerPoint (the organisation's template, else the latest uploaded).
  Their cover keeps its artwork instead of Kendra's plain dark design.
- A template cover with no example logo still names the customer.

## 1.0.39 · 2026-11-26

**Presentation designer: each template's slides as previews, their order, design and words**

- Settings > Presentation templates: every template with its slides drawn from a made-up POV
  (Northwind Media, built as a real POV is and never kept), in the main deck, the appendix
  or not used; drag them into order, or move them with the buttons; rename the template,
  describe it, choose who it is for, copy it, remove it, use it for a team or everyone,
  download its demo deck.
- Each slide that exists two ways shows both designs side by side (the team template's own
  slide filled with the POV, or Kendra's on the template's background) to choose from; a
  Kendra-drawn slide can take a title of its own; the template's words (support, success,
  closing line).
- A PowerPoint uploaded is read by itself: what Kendra found in it (cover, overview,
  components, toolchain, APMA, plan, environment, test plan, notes, screenshots, appendix
  divider, closing slide) is shown, and each found slide can be used. Upload a PowerPoint
  from the list to start a new template from it.
- Previews are drawn on the server with LibreOffice and pdftoppm (now in the container image;
  PREVIEWS=0 leaves them out), kept by a fingerprint of what made them, one deck at a time.

## 1.0.38 · 2026-11-26

**Aptos in every presentation and report**

Kendra's own deck designs (Kendra standard, Classic, Version Kendra, Chakra) and the results
page and success-criteria report use Aptos (Aptos Display for headings), the font of the
team's template and of current Microsoft 365, instead of Arial. Decks in the team's template
keep the template's own theme fonts.

## 1.0.37 · 2026-11-26

**Team template: its design, Kendra's content**

The template gives the design: its masters and layouts, its cover (filled with the POV's
customer, people and date), its dividers (Appendix, Screenshots), its toolchain and
environment slides, its screenshot and closing slides, its logo and branding. The content
slides and their order are Kendra's own again (AppSec for the Age of AI, CheckmarxOne with
every current component, the plan with every meeting, the test plan per goal, the overview
with its at-a-glance panel, the APMA chart, the full toolchain and environment, the meeting
notes), drawn on the template's layouts in its fonts. A team design given the template's
own order since 1.0.83 goes back to Kendra's; an order someone chose stays.

## 1.0.36 · 2026-11-25

**The team template's deck in fewer slides**

- Test plan: up to six criteria on the template's own goal slide, shared evenly between
  pages (never a last page of one); the table keeps the template's height, its rows shorter
  and their text a little smaller when there are more than in the example.
- Meeting notes: short meetings share the template's notes slide (about 16 lines a slide),
  each under its date and name; a meeting alone keeps the template's three headings.
- The cover, the dividers, the closing slides, the logo and branding stay the template's
  own, untouched.

## 1.0.35 · 2026-11-25

**The team template's deck as the template is: its order, its slides, its graphics and fonts**

- The WIP and results decks in the team's template follow the template's own order (cover,
  executive overview, Checkmarx One, DevSecOps, APMA, plan, environment, a test plan per
  goal, closing; then the appendix with the meeting notes and the screenshots, and the
  closing again). A team design still on Kendra's default order takes it; a chosen order
  stays.
- The template's own slides are filled with the POV's words and nothing else changes: every
  picture, icon, shape, colour and font stays (src/template-slides.js reads each slide's
  text boxes by what they say and where they sit):
  cover (people, date, Guide or Results, the customer's name in place of the example's logo),
  executive overview letter, Checkmarx One with this POV's components boxed, the plan and its
  timeline (one milestone per meeting; planned in yellow, done in green), the test plan per
  goal (BG badge, goal, one row per criterion, three a page), meeting notes, the screenshots
  divider and screenshot slides (each screenshot fitted to the template's picture).
- APMA: Kendra's chart and first steps on the template's APMA slide.
- Everything Kendra writes in a templated deck takes the template's own theme font.

## 1.0.34 · 2026-11-25

**Settings like the FTR command center: Single sign-on (SAML 2.0)**

- Settings > Single sign-on: the company identity provider (Entra ID, Okta, Ping, ADFS) signs
  people in, as in the FTR command center (src/sso.js, @node-saml/node-saml): its SSO URL,
  signing certificate (two for a rollover), issuer and attributes; this service's Entity ID,
  Reply URL and metadata to give it; saved as you type.
- Every assertion must be signed by that certificate, for this service, recent, and an answer
  to a sign-in Kendra started, used once. Someone new is refused unless "Add people on their
  first sign-in" is on (then an Associate under the chosen leader); passwords can be kept
  for Admins only.
- The sign-in page shows the button; /saml/login, /saml/acs and /saml/metadata.

## 1.0.33 · 2026-11-25

**Settings like the FTR command center: Updates and HTTPS**

- Updates: Update & recovery as three cards (running, latest published, auto-update), the
  installation marked Not marked / Staging / Production with a switch, software integrity,
  then the actions; saved as you change them.
- HTTPS & network: how the server is reached and the certificate it presents (whom for,
  issuer, valid until, names); an Admin uploads a certificate and its key (PEM, checked that
  they belong together and are in date), used at once without a restart, or goes back to the
  self-signed one.
- Tables and older panels in Settings take the same headings.

## 1.0.32 · 2026-11-25

**Settings like the FTR command center: General, Branding, Email, Sign-in, Get help**

- General: how Kendra works for everyone, saved as you change it.
- Branding (new): the app name, the line under it, the logo and the browser icon (PNG, JPEG,
  SVG or WebP up to 200 KB, no script), the look and mode, and whether people may choose
  their own; shown on the sign-in page too.
- Email (SMTP): saved as you type and tested with the mail server at once.
- Sign-in (new): Forgot your password? (a one-time emailed link, 30 minutes, kept only as a
  hash; who may use it) and joining by themselves with a work address of chosen domains (an
  Associate under the leader they pick, listed on People with Approve); sessions.
- Get help (new): everyone raises a support case or an enhancement request; kept, and
  emailed to the address the Admin sets, replying to the person who asked.
- Older panels in Settings take the same headings; Get help in the menu.

## 1.0.31 · 2026-11-25

**Settings like the FTR command center: one menu, People, Teams, Roles, Audit log**

- The main menu is Portfolio, Insights and Settings (as the FTR command center's); People,
  Teams, Capabilities and the Audit log moved into Settings, grouped You / People / POVs /
  Records / System. Old addresses (#/team, #/catalog, #/audit) still lead there.
- Each Settings page has its title and what it is for; panels with a heading and a note.
- People: a table to sort and filter (search, role, region, reports to, status): role,
  manager, region, POVs, status, last sign-in, Portfolio and Manage. Sign-ins are recorded.
- Teams: each leader's team as a tree, with people, POVs and what needs attention.
- Roles & permissions: people per role, find a permission, show only the differences,
  Save role changes and Discard.
- Audit log: the chain check and export on top; filters inline (who, from, to, outcome).

## 1.0.30 · 2026-11-25

**Portfolio, sleek: quiet rows under column heads, one colour for what needs attention**

- The list has column heads (customer, stage, criteria, dates, what is going on, outlook);
  rows are shorter, so a dozen POVs fit on one screen.
- Colour only where it matters: a small dot and red text for what needs you; warnings in
  plain text; criteria as a thin progress bar; the outlook score as a soft pill.
- The three counts at the top are compact pills; nothing runs past the window's width.

## 1.0.29 · 2026-11-25

**Staging and production, as in the FTR command center**

- Settings > Update & recovery: mark the installation Staging (takes candidate releases too,
  to try them first) or Production (only promoted releases); unmarked behaves as before. A
  Staging installation shows it in the menu.
- release.yml: with "releaseChannel": "candidate" in package.json a push to main publishes
  a pre-release (no image latest); Run workflow with promote: <tag> makes it the full release
  and the image's latest.

## 1.0.28 · 2026-11-25

**Teams from the FTR command center, Checkmarx people signed in on arrival, open tabs follow updates**

- Every hour (and Sync now in Settings > Linked apps) Kendra reads the FTR command center's
  teams, leaders and people with a pass made for that alone, and builds the reporting tree:
  executives and the top team's leaders VPs, region leaders Leaders, leaders below Team
  leads, Sales Engineers and Customer Success Associates; manager from the team above;
  region from the team. Admins stay Admins; people added this way who leave are turned off.
- Anyone with an email of the allowed domains (checkmarx.com by default) arriving from the
  FTR command center is added and signed in.
- The page between the apps is a small card with a spinner, light or dark as the device.
- An open tab reloads into a new version by itself (or offers Reload while something is
  being typed), so nobody keeps running an old page after an update.
- Portfolio list: the tenant's licence end and the Salesforce close date under each POV.
- Update & recovery: the notice of a version that did not start goes once a newer one runs,
  and can be dismissed.

## 1.0.27 · 2026-11-25

**Close dates, light by default, and a cleaner Results tab**

- Salesforce close date: from the latest Salesforce report, else typed on the POV (Edit
  details). A Close date column on the Portfolio (days to go; amber when the POV ends after it
  or it has passed); Insights lists the deals closing in 30 days beside the POVs ending; the
  gap checks use it whichever way it came.
- Light is the default look (an organisation on the old dark default moves once); Admins can
  use one look and mode for everyone (Settings > Organisation).
- Results: the four documents one line each (when, what, actions), the design picker once,
  and what goes into the decks (plan, APMA, screenshots) beside them.

## 1.0.26 · 2026-11-25

**Portfolio: the tenant's licence start and end dates**

Read from the access token's ast-license claim (activation and expiration dates) with every
tenant read. Two new Portfolio columns, Tenant start and Tenant end, with the days left; amber
within 14 days or when the licence ends before the POV does. The POV's own dates are now
POV start and POV end. New default columns also appear for people who chose their columns.

## 1.0.25 · 2026-11-25

**Linked sign-in: no temporary-password prompt for someone the FTR command center vouched for**

As with single sign-on, a person signed in through the linked app is not asked to replace
a temporary password they may not know.

## 1.0.24 · 2026-11-25

**Linked apps: one sign-in for Kendra and the FTR Credits Command Center**

The menu has an FTR command center item that opens it already signed in, and the
sign-in screen first asks the FTR command center (once) so someone signed in there
arrives signed in here. Each hop carries a pass signed with a shared key (HMAC-SHA256),
for one app, good for a minute and used once; nobody is created by it. Admins set the
address and the key (sealed, shown once) in Settings > Linked apps.

## 1.0.23 · 2026-11-25

**Insights says what it is: Kendra's score of each POV's chance of success, not a sales forecast**

- "Commit / Best case / Pipeline" (sales-forecast words, misleading here) are now "Likely to succeed / At risk /
  Unlikely", "Expected wins" is "Expected successes", and the panel is "Where the POVs are heading".
- The page says how the score is made and that it is not a sales forecast.
- Amounts appear only when a Salesforce report has been imported by hand, and every one says so: "Amount at stake,
  from the report imported <date>"; "Amount (report)" in the roll-up. Kendra does not read Salesforce; with no report
  imported, no amount is shown anywhere.

## 1.0.22 · 2026-11-24

**Insights rebuilt for leaders; leaders land on Insights, SEs on the Portfolio; pages fit the window**

- Insights, one screen, after Clari, Gong, Salesforce and Vivun: six figures with their change since last week
  and a 30-day line (commit, best case, expected wins, weighted pipeline, technical win rate, critical gaps); then
  Needs attention (at risk, the week's movers with why, common gaps), Forecast (commit / best case / pipeline with
  amounts, and what ends in 30 days), and Team (SE workload: running, ending, open must-haves, average score,
  stretched / busy / has room; the roll-up by region, team, SE or tenant region; and which capabilities are
  proven where tested, the lowest first). Lists scroll inside their panel. A reading of every POV is kept each
  day (120 days) for the week's change and the movers.
- Where Kendra opens: Insights for Admins, VPs, leaders and team leads; the Portfolio for SEs; anyone can choose
  in Settings -> Profile ("Kendra opens on").
- Less scrolling on a desktop: Capabilities in four tabs; Audit, Portfolio list and capabilities scroll inside
  their panels with headings in view; Settings in two columns (health problems first, healthy checks one line
  each); the POV page's criteria in two columns, results side by side, AI runs side by side; closed folds take no
  room (they were counted in the page's height).

## 1.0.21 · 2026-11-24

**The Kendra logo: menu, sign-in, About, and the browser tab icon, with what the name means**

The round lion mark, cropped to its circle, replaces the old mark in the menu and on the sign-in screen, and is the
browser tab icon (favicon.ico, 32 and 64 px, 192 px, and the phone home-screen icon). Hovering the mark says what
the name means: Kendra (केन्द्र, Sanskrit for "centre"): the centre for the best solution engineers to manage the
growth. About shows it too.

## 1.0.20 · 2026-11-24

**Settings like CxMissionZero: grouped menu, Security, Network & certificates, Update & recovery, About**

- Settings is a side menu grouped by subject (You, Organisation, Connections, Server, About), each page titled.
- Security & sign-in: how long a sign-in lasts and the attempts before a pause, and how sign-in is protected.
- Network & certificates: the company proxy (user, password, NO_PROXY; save and restart), the sheet of what the
  network must allow (copy or download), trusted certificates (add a PEM, see who added it, remove), and a
  "restart to apply" notice.
- Update & recovery: running version and Check now; keep up to date; every release with its notes, installed or
  switched to in one click; recent events (installs, rollbacks, crashes, integrity); restart the server; the
  troubleshooting report; and Software integrity: "Genuine" when every running file matches what was installed,
  checked at start, every 6 hours and on demand, a health check that emails the Admins when files change.
- Health & backups: a "Run a restore drill" button.
- About (everyone): version, organisation, running since, where releases come from, and how the data stays yours.
- The version shows at the bottom of the menu on every screen, opening Update & recovery (About for others).
- Releases carry their commit message as notes; CHANGELOG.md lists every release (scripts/changelog.mjs).

## 1.0.19 · 2026-11-24

**Portfolio table view for admins; points of contact picked from the tenant's people**

- Portfolio: a Table view next to the List (the default for everyone but associates, or as set in Settings ->
  Profile): a heading on every column, sorted by a click, a filter under each heading (a choice, text, or a
  number like >5, <10, =0), columns to show or hide (SE, manager, region, stage, dates, days left, criteria,
  must-haves, tenant, scans, findings, users, credits, AI time saved, outlook, health, what is going on, next task,
  Salesforce stage and amount, last note), and Export CSV of exactly what is shown. Rows open the POV.
- POV -> Customer -> Stakeholders: "Add from Checkmarx One" lists the people the tenant knows (its IAM and who
  scanned), most recently active first, to tick with their POV role and side (internal when they share the SE's
  email domain); those already on the POV are shown and kept.

## 1.0.18 · 2026-11-24

**Renamed Kendra**

Everything people see says Kendra: the app, its pages and emails, the decks and reports, the docs. The default
presentation template is "Kendra standard" (next to "Version Kendra"). An organisation name saved as the old product
name reads as Kendra. Kept on purpose so running servers carry on: the release file the updater fetches, the
installed-files manifest, the data folder, cookies, and the old request header (still accepted next to the new one);
the first Admin's sign-in stays admin@meridian.local.

## 1.0.17 · 2026-11-24

**Evidence from Checkmarx One in the appendix; repositories and DAST/API targets in the plan**

- "Evidence from Checkmarx One" (appendix, its own divider): what the portal's pages show, drawn from the tenant's
  numbers instead of photographed: integrations in use (where scans came from, developers by tool, repositories by
  host, feedback apps), triage (findings by state, share triaged, AI actions, custom states), supply chain and
  governance (open findings by severity, malicious packages, policies and violations, SSO, groups, applications),
  and scan activity (completed scans per day by engine). Each slide only when there is something to show, each
  stamped with when Checkmarx One said it. In the results appendix of every built-in template, and Chakra's WIP.
- Plan dialog, Environment: repositories in scope, and DAST and API targets (shown by the RW report).

## 1.0.16 · 2026-11-24

**Chakra presentation template, POV screenshots, and the RW report on the WIP panel**

- Chakra (built in, under Customer presentations): the team's POV WIP order. Cover, DevSecOps, components, APMA,
  plan, environment, the test plan per business goal, the POV screenshots; then the appendix with the meeting
  notes, and the closing slide last. The results deck adds "What the POV changed" and the evidence.
- POV screenshots (WIP panel): PNG or JPEG pictures from the tenant, several at once, named "Checkmarx ONE –
  caption", renamed, moved up or down, removed; kept encrypted. A "POV screenshots" slide key (a divider, then
  each picture fitted under its title, never stretched) any template can place.
- The closing slide can be placed anywhere, the last slide of the appendix included.
- The RW report: Open and Download on the WIP panel too; it uses the POV's own Scope, Support and Success lines.
- The sample script adds two made-up screenshots and writes the Chakra decks.

## 1.0.15 · 2026-11-24

**Status centred in its cell, across and down, with its column header**

In every criteria table: the Meridian, Version Kendra and Classic decks, the results page and the success-criteria
report. Classic's criteria table now uses the same colours (planned yellow, in progress amber).

## 1.0.14 · 2026-11-24

**What the POV changed, from the Analytics dashboard; status colours without dots or reds**

- The hourly read asks the Analytics dashboard what the portal asks (mean time to resolve by severity, findings by
  age, by state, scans, projects, lines of code) for the POV's projects (muted ones left out), over 30 days or 90
  for a longer POV. Its first answer is kept as the POV's start.
- "What the POV changed": six tiles (scans, projects, lines of code, critical fix time, share triaged, findings
  fixed), with the start where it moved, in the results page, the Meridian and Version Kendra decks (main deck) and
  Classic; "Fix time and ageing" charts in the appendix. Both are slides any template can place.
- The Analytics & Reporting criterion shows the dashboard's numbers as its evidence.
- Status colours everywhere: no dot before the label; completed green, in progress amber, planned yellow, not met
  grey; no reds (the APMA "today" line and the critical ageing bar are violet).

## 1.0.13 · 2026-11-24

**The RW report (the POV guide as one page) and the Version Kendra presentation template**

- RW report (Report tab: Open / Download HTML; also publishable to SharePoint): the POV guide's layout, filled from
  the POV: cover with dates, duration and status; the goals strip; the toolchain with the SDLC phases it covers;
  the platform components with the criteria that test them (select one to filter the test plan); scope, support,
  success and the timeline, approval gates lettered; the team by side with POV roles; environment and integrations;
  and the test plan: each business goal (with value driver and measures from SEAL) and its criteria numbered 1.1,
  1.2…, with test item, benefit, milestone, the customer's tracker references and status. Unknown values show as
  "To confirm". Served with a script nonce; light and dark themes.
- Version Kendra (built in, under Customer presentations): Meridian's slides with every engine and touch point,
  plus two new slides any template can use: Business goals at a glance, and each goal with its numbered success
  criteria, milestones and tracker references.
- The sample decks script also writes the Version Kendra decks and the RW report.

## 1.0.12 · 2026-11-24

**Admins edit the business goals and success criteria in Meridian; criteria carry milestone and tracker references**

- Settings -> Capabilities: "Edit the business goals and success criteria" (Admins only): every goal (title,
  statement, value driver, success measures) and its criteria (criterion, test item, benefit, the capability that
  proves it), added, changed or removed. The bank in force (SEAL library, import or built-in) is copied once, then
  edited; whichever is newer wins, so importing the SEAL files again replaces the edits. Every change is audited.
- A POV's criterion form now has Test item, Benefit, Milestone and the customer's tracker references.
- A new meeting type: Approval gate.

## 1.0.11 · 2026-11-24

**LLM Scanner recognised as the aisc engine; MCP and Skills Scanners marked as not released yet**

- The LLM Scanner runs inside AI Supply Chain: a scan that ran aisc proves it.
- Saved catalogues now take engine names added to built-in rules since they were saved.
- MCP Scanner and Skills Scanner: their rules stay, with a note that they are not released yet.

## 1.0.10 · 2026-11-24

**SBOM evidence made from the tenant; AI Inventory read from it**

- POV page, Tenant: "Download an SBOM" (CycloneDX or SPDX) makes one from the newest completed SCA scan the way the
  SCA results page exports it (POST /api/sca/export/requests, wait, download). The file is the SBOM criterion's
  evidence; the export is written to the audit trail.
- AI Inventory: AI assets listed in GET /api/ai-sc/global-inventory/results prove the criterion; "aisc" is confirmed
  as the engine's name.

## 1.0.9 · 2026-11-24

**Developers by tool, Checkmarx MCP, scheduled scans read from the tenant**

- GET /api/contributors/insights: developers counted per tool they use Checkmarx from (VS Code, JetBrains, Cursor,
  Claude, Copilot, Kiro, CLI…) now prove the IDE, coding-agent and CLI criteria ("19 developers use Checkmarx from
  Cursor"). Versions folded; an exact name wins over a partial one.
- Checkmarx MCP: risks found through it (origin "security-mcp" in GET /api/risks) count, not only scans.
- Scheduled scans: a new criterion, from active schedules in GET /api/projects/schedules.

## 1.0.8 · 2026-11-24

**Malicious Packages read from the tenant: supply chain risks on each project's latest SCA scan**

As the SCA results page asks for them (POST /api/sca/graphql/graphql, supplyChainRisksByScanId), for up to 20 of the
latest scans, hourly. The criterion says how many projects were checked and how many malicious or suspicious
packages were found. Counts only.

## 1.0.7 · 2026-11-24

**Manual triage proven from the tenant: findings moved to Confirmed, Urgent or Not exploitable**

The state counters of every project's latest scan (GET /api/scan-summary), already read, now prove the triage
criterion: findings a person moved to Confirmed, Urgent or Not exploitable. AI triage's proposals do not count.

## 1.0.6 · 2026-11-24

**SSO, LDAP, groups, custom triage states and presets read from the tenant**

From browser recordings of the Identity & Access pages: identity providers and LDAP directories through the IAM's
Keycloak admin API (where the key may read it), groups from GET /api/access-management/groups, the customer's own
triage states (GET /api/custom-states) and SAST presets (GET /api/queries/presets, built-in ones have small ids).
Kinds and counts only.

## 1.0.5 · 2026-11-24

**Feedback apps read from the tenant: Jira, Azure Boards, ServiceNow, email, Slack, Teams**

From a browser recording of the Feedback Apps pages: GET /api/feedback-app/v2/apps (the apps and their kind) and
/v3/profiles (appsIds to projectsIds), so a criterion says "A Jira feedback app is set up, used by 3 projects".
Counts only, no app or profile names. The kind is read from whichever type field the release uses, as the recording
kept no response bodies to confirm it. Saved catalogues pick up the new explanations.

## 1.0.4 · 2026-11-24

**Policy Management read from the tenant: policies applied to projects, break build, violations**

From a browser recording of the Policy Management pages: GET /api/policy_management_service_uri/policies/v3 (the
policies made, not the default one) and .../incidents/total (violations). Counts only. The list is read whatever its
wrapper, as the recording kept no response bodies to confirm it.

## 1.0.3 · 2026-11-24

**Product icons on the toolchain slide; ASPM, Cloud Insights and DAST read from the tenant for success criteria**

- Tailored to Your DevSecOps: every tool with its logo (Simple Icons, CC0) or a lettered tile, white on the orange
  pill when in use; long names sized to one line. scripts/build-tool-icons.mjs rebuilds src/tool-icons.js.
- Template pour: the media folder entry of a pptxgenjs file no longer takes every picture with it.
- The hourly read now asks what the portal's ASPM pages ask (from browser recordings): applications, Application
  Risk Management scores, Risk Orchestration risks, Cloud Insights accounts, DAST environments. Counts and dates
  only: no names, and DAST login settings are never kept. Each part is optional.
- New criteria: Application Risk Management, Cloud Insights; Risk Orchestration and DAST are now detected.
  Saved catalogues pick up the new rules.
- Updater: a dropped connection is tried once more (also cures a flaky test).

## 1.0.2 · 2026-11-24

**Housekeeping like MZ: verified installs, a rotating server log, a weekly restore drill, clock and session-expiry warnings**

- An installed version keeps a SHA-256 manifest of its files; the launcher checks it before starting and falls back to
  the image's own version when anything changed (recorded as an 'integrity' event).
- Errors (500s, watchdog corrections, crashes) go to data/logs/server.log, rotated at 10 MB, three kept; the
  troubleshooting report carries its last lines.
- Every week the newest backup is restored into a scratch folder and read back (POST /system/drill runs it now);
  Settings -> System shows when it last passed.
- The server's clock is compared with GitHub's; more than five minutes off is a warning.
- The browser peeks at the session without renewing it and shows "Stay signed in" five minutes before it ends.

## 1.0.1 · 2026-11-24

**Presentation templates: managers compose the decks slide by slide and choose what customers see**

- A presentation template holds a design (the team's PowerPoint, or Meridian's), the slides of the WIP deck and of
  the final report (main deck or appendix, in order) and its own words (Support and Success lines, the closing line)
- Every slide can be placed, including Meridian's own versions next to the template's: the toolchain with every
  touch point, the plan with every meeting, the environment in full, the test plan with rows sized to their text
  (in the appendix by default)
- Managers make and edit them on the Capabilities page, for their team or (VPs, leaders, Admins) for everyone, and
  set the one their team's decks are shared with customers in; Admins set the organisation's
- A POV uses its own choice (Results tab), else its SE's nearest manager's, else the organisation's; the template
  uploaded before becomes the first one, the organisation's default
