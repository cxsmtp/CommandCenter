# Kendra version log

Every release, newest first: the version shown at the bottom of the menu, the day it was published, and what it changed. Settings → Update & recovery shows the same notes for each version.

## 1.0.278 · 2027-01-01

- **Know when an SE falls behind.** When something urgent on an SE's list has waited 5 working days, their manager is told under the bell, with the customer and what is waiting. They hear again after a week only if it is still there. A long list that keeps moving does not count.
- **Team to do** marks those SEs with "waiting 5+ days". Each manager can turn the alert off under Settings → Daily emails.

## 1.0.277 · 2027-01-01

- **Won without a POV is flagged.** A deal won in the last 180 days with its POV task cancelled, or with no POV task in Salesforce, now shows in red on the SE's To do, Team to do and the Portfolio. The SE says in a sentence how it was won, and their manager is told. If the POV task turns up in Salesforce, the flag goes at the next read.
- **POC and Demo tasks count after the deal closes too.** A won or completed POV used to stop taking Salesforce changes. Kendra now keeps reading it for 90 days, or for up to a year while its POC or Demo task is missing. What is asked changes as soon as a read brings the task. Dates, quarter and other details set in Kendra are not touched.
- **Everything you add to the reports comes through whole.** Full Comments and any new column are kept at full length (they were cut at 4,000 and 2,000 characters), and updated at every read, on closed POVs too.
- **Outlook or Gmail.** Choose where your emails open in Your profile & look; an Admin sets it for everyone under General. Gmail opens with the email filled in. Long or formatted messages are copied for you to paste, and files are saved for you to attach.
- **Support case on a POV added late** stays optional and is folded away. Team to do has a folded list, Trials to stop, showing the trials still running and which have a case. An Admin can turn both off under General.

## 1.0.276 · 2026-12-30

- **Opens about five times faster.** Your browser keeps Kendra's files until an update changes them. Opening it again over a normal connection takes about 0.3 seconds instead of 1.4.
- **A calmer look on every page.** One typeface, no capital-letter headings, glow or gradients, softer colours in light and dark, and the same space around everything. The look and mode people chose stay as they are.
- **Text you can read in every look.** Small and coloured text was too faint in most looks, light and dark. All of it now meets the usual reading standard, and a test keeps it so.
- **Portfolio:** Status and Needs come right after the name, so they no longer slide out of view. Columns with nothing in them (NA, No) step aside.
- **POV page:** a shorter top, without the name repeated; links and Opportunity ID on one line.
- **Insights:** the team table has the full width, and the note on sales regions folds away.
- **The menu shows where you are again**; the highlight had gone missing.
- **Settings:** the buttons on People are no longer cut off, long hints wrap inside their panel, and pages with a Save button no longer say they save as you type.
- **Long forms** keep Cancel and Save in view.
- **On a phone:** Insights, Results, the customer page and the edit form fit the screen.

## 1.0.275 · 2026-12-30

- **A warmer Portfolio.** It opens with a hello by name and the quarter in a sentence: what was won and by whom, what can still close, how many days are left.
- **People, not initials.** Everyone has their own colour and first name. Managers see their team's faces at the top: pick one to see only their POVs.
- **A calmer table.** The opportunity's name has more room with the customer under it, one typeface, and one line saying what comes from Salesforce instead of an "SF" mark on every value. What is missing steps back.
- **Needs** shows more of its text (all of it on hover), and a finished POV no longer says "Watch".
- **Need you** counts every POV the table marks "Needs you", blocked ones and failed must-haves included.

## 1.0.274 · 2026-12-30

**Weekly email to the account manager**
- MEDDIC asks them to describe each field based on their understanding. Where the SE noted something, it is shown as "inputs from SE on the details", without blanks to fill or what Salesforce already says; otherwise the question to answer is shown.
- A softer ending that is still clear: the POV cannot continue without the MEDDIC details.

## 1.0.273 · 2026-12-30

**Weekly emails, in plain words**
- No tables, boxes or icons: a short numbered list, one entry per POV.
- Under each POV, the POC task, the opportunity and the success criteria each have their own direct link, with their fields under it.
- Each line says the field and what to put in it: the exact value ("Success Criteria Met: set it to Yes"), the text to enter, or the fields of a task to create. What is there now is under it.
- Technical status and next steps: the very line to add, dated and with the SE's initials; only the [brackets] are left to complete.
- Every success criterion without a result is named, not only the first six.
- A ❌ on CONF counts as explained when a note speaks of the confirmation.

## 1.0.272 · 2026-12-30

- The hourly read of Salesforce by itself is for Admins only. A manager's Kendra reads only when they press Read everything from Salesforce.

## 1.0.271 · 2026-12-30

**Salesforce data arrives sooner**
- Each file is brought into Kendra as soon as it is there, while the next ones are still on their way (any helper).
- Helper 1.11.0 (optional; older ones keep working) fetches the first file alone, then up to four side by side. It never opens more than one Salesforce tab at a time, and never causes more than two verification codes in one read.
- With helper 1.11.0, Kendra also reads by itself about once an hour while an Admin or a manager has it open. It never opens a sign-in or asks for a code: it stops, and Get Salesforce data says to press Read once.
- After a read, Kendra says how many POVs changed, or that nothing changed because it already had the same.

**Technical status: the whole field is read**
- The reason for a ❌ now counts in any note under the status line, by its code or its name (DA or Developer Assist), or right beside the flag: "DA❌ (not in scope)". Before, only the first note was looked at.
- When a reason is still missing, the message names only the flags without one, and shows what to write.
- A completed POV is no longer asked for empty toolchain fields on its SFDC data tab, as already on the to-do list.
- An amount whose currency is in a column of its own is kept only when that is USD.

## 1.0.270 · 2026-12-30

- 🆕 **New fields in your Salesforce reports are picked up by themselves.** Add a column to a report and the next read keeps it: it shows on the POV's SFDC tab, its changes are in the history, and whoever brought the report in is told once.
- A column that was renamed or turned round (“Bug Tracking (Other)”, “Repository Source”) is read as the field Kendra already knows. Record IDs and amounts not in US dollars stay out.
- **Weekly emails → New from your reports**: one tap says whether the SE or the account manager is asked for a new field when it is empty. Nobody is asked until you say so.
- Add “Opportunity Owner: Email” to a report and the account managers' addresses fill in by themselves.
- 📧 The weekly emails now end with: once completed, reply to confirm, and give the reason for anything that cannot be completed.
- The account manager's email says that MEDDIC is incomplete or inconclusive for the POV to proceed, and marks each field as one or the other.

## 1.0.269 · 2026-12-30

- 📧 **Weekly emails** (Team to do → 📧 Weekly emails): an urgent email drafted for every SE and every account manager, with each field to complete on their running, planned and completed POVs: what is there now, what to put, and links to the opportunity and the POC task.
- **SEs** are asked for the Salesforce tasks and details, clearly defined success criteria, and the manager's notes not answered yet. **Account managers** are asked for MEDDIC and the opportunity's own details, with the SE in copy.
- Download one email or all of them, send from Outlook, and press “✅ I sent it”. The next email is a **reminder** with only what is still open, how often it was asked, and a thank you for what is done. Kendra never sends these itself.
- Set the due date and add your own words on top. An account manager's email address is typed once and remembered.
- Whoever uses these emails is told on Monday morning that the week's are ready, and when a date passed with something still open.

## 1.0.268 · 2026-12-30

- **"N/A" in a toolchain field** (the main one or its "Other …" field) means the customer did not share it during
  discovery or the POV, or uses none: the SFDC data tab says so, it is never reported as empty and never taken as a tool.

## 1.0.267 · 2026-12-30

- **The "Other …" toolchain fields are read** (Other Source Repository, Other IDE, Other Build management, Other
  Development Languages, Other Bug tracking), from the POV or the MEDDIC report. When the main field is empty, the other
  one stands in for it: on the SFDC data tab, in the POV's toolchain where it has nothing yet, and in the checks, so a
  field answered there is no longer reported as empty. "N/A" counts as answered; "-" is empty.

## 1.0.266 · 2026-12-30

- **Trials not in Kendra can be excluded too, with a reason** (🚫 in Trials not in Kendra, and on Team to do when the SE
  was asked to have the tenant disabled). It leaves the list and the SE's to-dos until a manager puts it back, also after
  the next Salesforce read. What was "Set aside" before is listed under Excluded.
- **Troubleshoot this POV's data** says plainly when the Demo task is in Salesforce but was not in the last read, no
  longer counts a field one report leaves empty and the other fills (Type) as a difference, and the POV's log notes the
  Demo task each read found.

## 1.0.264 · 2026-12-30

- **A manager can exclude a to-do, with a reason** (🚫 on Team to do and in a POV's To do). It leaves the SE's list, the
  counts, the emails and the figures until the manager puts it back. The SE is told why; what was excluded, by whom and
  the reason stay on the POV, in its history and in the audit log. An SE cannot exclude their own.

## 1.0.263 · 2026-12-30

- **Tap instead of type.** Under the boxes on a POV there are now ready words to tap, then change or send as they are.
  They come from the POV itself: its tenant, criteria, sessions, Salesforce and the criteria bank. They are there for
  updates, a manager's questions and the SE's answers, sessions, how a criterion was shown or why not, demos,
  discovery, the first call, and why a POV ended. Nothing is filled in or sent without a tap.
- **The test is suggested.** Writing your own success criterion, the test and the customer's benefit are offered from
  the criteria bank as the title is typed. A session's next step offers the test of the next open criterion.
- **An update in one tap**: 🟢 On track, 🟡 Slipping or 🔴 Stuck. Stuck asks who it waits on and marks the POV Blocked, so
  an SE no longer has a separate "waiting on" box.
- **Fewer words, more pictures**: icons on tabs, titles, to-dos and session types; long explanations cut or put behind
  the "?"; a session and a success criterion ask for the few things that matter, the rest folded under ⚙️.
- "No scans" is no longer listed twice in a POV's To do.

## 1.0.262 · 2026-12-30

- **Updates: one place to write about a POV.** On a POV's Overview, an SE writes what is new in a line or two and their
  manager gets it on My to do, in the menu's count, in the bell and as a count in the team email. The manager presses
  **Got it** (the SE sees who read it) or **Reply**; what a manager writes is on the SE's to-do until they press Done,
  and what came of it goes back to the manager to read. Notes and manager's notes written before are all in it; nothing
  written before this version is asked to be read.
- **Fewer places to fill in.** Gone from a POV: Next tasks, Summary for the customer, the note box and the task list of
  Notes & tasks (the tab is now **Sessions**), and "→ Salesforce" on the Salesforce card. A session asks for three
  things: what you did, what is next for the customer, what is next for us. The other boxes show only where they were
  filled in. What was written stays in Kendra's data; decks, reports and emails take the next steps from the latest
  session, and no longer use tasks or the summary. Overdue tasks no longer count against anyone.
- **A "?" beside every section**, and at the end of a POV's tabs: what it is and what to do with it, in plain words.
- The same thing is no longer listed twice in a POV's To do (no success criteria, end date passed).

## 1.0.261 · 2026-12-30

- **Tenants are read about twice as fast.** On a real tenant (615 scans, 29 projects) a first read went from 12.8 to
  7.2 seconds, and the reads after it from 6.2 to 3.5. What Checkmarx One says about a finished scan is asked once and
  kept (a day for its risks), the severity counts are asked in smaller pieces side by side, and projects, scans and
  findings go ahead of the extras. Never more than 8 requests at the same time to a tenant, as before.
- Five tenants are read at the same time instead of three. Pressing Refresh on a POV that waits for its turn puts it first.

## 1.0.260 · 2026-12-30

- Buttons on a POV say what they do: "Add session", "Add stakeholder" and "Add other person" (were "Session", "Stakeholder" and "Other person").

## 1.0.259 · 2026-12-30

- **GitLab Runners, GitLab CI/CD and GitLab Pipelines are one tool.** Kendra no longer asks to add one to Salesforce when another is there, and reads any of them from Build management as GitLab CI/CD. When none is there, it asks for "GitLab Runners", the name Salesforce uses.

## 1.0.258 · 2026-12-30

- **Each person picks the days their Kendra emails come**, on Your profile & look (or Daily emails): every working day, every other day, or any days that suit them. A supervisor sets the fewest a week for the team, and for one person when it should differ (Settings → Daily emails → How often); nobody can go below it. Until a supervisor lowers it, everyone keeps getting them every working day, as before.
- The daily check, the streaks and the badges still count every working day; a badge earned on a day without an email is in the next one. A supervisor's weekly summary always comes on its day.

## 1.0.257 · 2026-12-29

- **Troubleshoot one POV's Salesforce data.** On a POV's SFDC data tab, "Troubleshoot this POV's data" reads the POV and MEDDIC reports for that opportunity in one go, says what is missing and why (no row, no POC task, no task ID, an old read, a POV that is over), and downloads it all as one file: a summary with each field in Salesforce and in Kendra, what is on the screen, what Kendra holds, Kendra's log for the POV, and both reports as they came. Nothing on the POV is changed.
- **Each POV has its own Salesforce log**: every read says whether the POV's row was found, its POC task, what changed, or that no row came back.

## 1.0.256 · 2026-12-29

- **POV task not brought in for some POVs, fixed.** POVs that came from the trials report hold their opportunity's 15-character ID, while the POV report's Opp ID column is filtered by the 18-character one, so Salesforce returned nothing for them: no task link, dates or details, and sometimes a false "no POC task". Kendra now always asks with the 18-character ID. The next Get Salesforce data brings them in.
- POVs added late: with no comments on the POV task, the SE's explanation is filled from the notes in Technical status and next steps, and the result from Success Criteria Met.
- An .xls Salesforce export dropped on Kendra keeps the status marks (🕓) in Technical status.

## 1.0.255 · 2026-12-29

- **Portfolio: a tab for cancelled POVs.** Cancelled POVs have their own tab, each with the reason it was cancelled; Completed keeps the completed, won and lost ones.
- The status at the end of each Portfolio row no longer spills out of its badge.

## 1.0.254 · 2026-12-29

- **POVs added to Kendra late.** A POV added 14 days or more after its POV task started (or after the task ended), with no tenant, notes or meetings in Kendra, is no longer asked for its meetings, tenant, criteria and missing details. The SE gives the reason, says what happened and whether it was successful, and marks it as done: the POV is completed and nothing more is asked of it. If it is still running, one button follows it as any other POV.
- **Comments on the POV task are read from Salesforce** when the POV report has a Full Comments (or Comments) column. Kendra says what they speak of, picks out the reason, says what is missing, and fills the SE's explanation with them, also for a cancelled POV task. They are shown on the SFDC data tab.
- These late POVs do not count in an SE's figures for meetings, notes, schedule and closing on time.

## 1.0.253 · 2026-12-29

- **POV task cancelled in Salesforce.** Kendra checks whether a trial was created and asks the SE, at the top of the POV's Overview and on My to do, to give the timeline and say what happened. A trial that did not simply expire also needs the Salesforce link of the support case raised to stop the tenant.
- **Trial still running:** every user outside Checkmarx is disabled in the tenant, whether the MEDDIC gate is on or not, and stays disabled after the POV is closed. Checkmarx people, service accounts and the API key's own user are left alone. The users are enabled again when the task is taken up again or the POV is revived; only a manager or an Admin can keep the tenant open.
- **Trial expired:** logged on the POV by itself, and no support case is asked for.
- **Closing it:** once explained, Kendra cancels the POV when the opportunity is closed or omitted in Salesforce. Otherwise it stays open until a manager or an Admin has read the explanation and cancels it, or sends it back with a question.
- With several POC tasks on one opportunity, a cancelled one no longer speaks for the POV while another is not cancelled.

## 1.0.252 · 2026-12-29

- **Who is the main technical contact: the SE, or a partner?** Each POV can now say so, on its SFDC data tab, in the wizard and in Edit details. When it is a partner, the to-dos, planned meetings and drafted emails (recap, kick-off, weekly status, results, meeting notes) are worded for and addressed to the partner's contact, with the customer's people left out for the SE to add. Not said is the same as before: directly with the customer. It can be changed at any time, and each answer is in the POV's history and the audit log.
- **Kendra asks when somebody in the tenant does not look like the customer's.** The email addresses of the people with access to the tenant are compared with the customer's name, loosely: a word of it, its initials or a short form is enough. Any other domain, or a personal address, is shown on the SFDC data tab for the SE to say whether it is the customer, a partner or someone else. A partner's name in the opportunity's name or the POC task is pointed out too. A partner having access changes nothing by itself.
- **It is a question, not a task.** It shows on My to do until the main technical contact is said, and is not counted, not in the daily email, and does not break a streak.
- **People on a POV can be on the partner's side**, next to the customer's and Checkmarx's, and the Portfolio shows "Via" with the partner's name.

## 1.0.251 · 2026-12-29

- **Tenants are read much faster.** The pages of a long list (scans, projects, people, credits, DAST environments) are asked for side by side, and each part starts as soon as what it needs is there. On a test tenant with 12,000 scans and 400 projects, a first read went from 24 to 6 seconds and the next ones from 6 to 2.5. No more requests at the same time than before (8 per tenant).
- **A tenant read holds nobody up.** A long scan history is added to the proof record in small steps, and the tenant's data is written to disk in the background.
- **The proof record counts each scan once.** After a tenant's first read, the scans of the last day could be counted twice.
- **Team to do and My to do start closed.** Each SE and each opportunity shows as one line with how many things are urgent and how many there are in all. What you open or close stays that way when you come back or reload, in that browser.

## 1.0.250 · 2026-12-29

- **The server no longer stops while it checks the audit log.** Every 5 minutes, and each time the Audit log, Health or About page was opened, every record ever kept was checked again while everyone waited, for longer as the log grew. The check now runs in a thread of its own: soon after the start, then every hour, and again when one of those pages is opened and the last check is over 10 minutes old. It still checks every record. The pages show the last result and when it was checked.
- **Searching a long period in the Audit log** lets other people's pages through while it searches.
- **Slow spots name the cause.** When one piece of work held the server, only that one is named, not what happened to run at the same time.
- **Insights and Team to do** open faster after a change: the tenant colours are worked out once, not once per row.

## 1.0.249 · 2026-12-29

- **Tenants are read every 8 hours, as the owner asked.** Once, an instance still on the old 30-minute interval moves to 480 minutes. An instance that chose another interval keeps it. The change is in the audit log, and Settings → General can change it again at any time.
- **Slow spots are easier to find.** The Settings page "Backups & health" is now "Health, slow spots & backups", and the emails and notes that pointed to "Settings → System" name it.

## 1.0.248 · 2026-12-29

- **Refresh on a POV reads only that POV's tenant.** The top bar's Refresh, on a POV's page or with one open in the drawer, reads just that tenant (and says so if the POV has no tenant). Elsewhere it still reads every tenant. The Tenant tab's own Refresh now is unchanged.
- **Tenants read every 8 hours by default.** New instances get 480 minutes. An instance with its own interval keeps it: set 480 in Settings to read every 8 hours. The bar shows the interval in hours ("Tenants read every 8 h", "Next read in 6 h 40 min").

## 1.0.247 · 2026-12-29

- **A task link that comes from Salesforce says so.** When the POV report has the opportunity's POC task, the SFDC task link follows Salesforce at every read, so it cannot be changed in Kendra. It now looks read-only (muted, dashed border). A note under it says where it comes from, and that a wrong task is put right in Salesforce (one task with the Subject POC on the opportunity), followed by Get Salesforce data. This applies in the POV editor, Edit details, and when a cancelled POV runs again. The account manager's name from Salesforce looks read-only too.
- **The POV editor's Save shows "Saving…".** If the server refuses a change, the message is brought into view instead of being missed.

## 1.0.246 · 2026-12-29

- **A Follow-up email opens its draft.** On the Meetings tab, each Follow-up email has **Write the follow-up email**. It opens the Customer tab with the weekly status email already drafted (customer, contacts, the week's progress). After sending it, log it with Edit as usual.
- **Edit on a POV never looks dead.** The editor reads the catalog, templates and libraries before it opens, which takes a while on a busy server. The button now reads "Opening…" at once. If something goes wrong it says what, instead of doing nothing. A page opened before an update asks to be reloaded. The same applies to adding success criteria.

## 1.0.245 · 2026-12-29

- **POVs planned before can switch to a follow-up meeting and a follow-up email each week.** On the Meetings tab, "Make N check-ins follow-up emails" shows only when there is something to convert, and asks first. In each week the first check-in stays a meeting (named Follow-up meeting) and the next becomes a Follow-up email.
- **Only empty check-ins change.** Past check-ins are never touched, and neither is any check-in with details: notes, what was done, next steps, follow-ups, attendees, its own title, or notes already sent. Weeks that already have a follow-up email are left alone too. Each conversion is recorded in the POV's history and in the audit log.

## 1.0.244 · 2026-12-29

- **Each week of a POV plan has a follow-up meeting and a follow-up email.** These replace the two check-in calls. The SE logs whichever way they followed up, with what was done and what is next. A follow-up email is logged like a meeting and is asked for when it has no notes. It never gets a calendar invite, an "Email the notes" reminder, a place on the deck's or plan slide's sessions, or a count as a meeting held.
- **"Check-in call" is now shown as "Follow-up meeting".** POVs already planned keep their meetings and titles as they are.

## 1.0.243 · 2026-12-29

- **Slow spots can be copied from Kendra.** Settings → System has a Slow spots panel: the last 24 hours, with what most likely caused each stall and the measurements. Its **Copy** button copies the same text as the daily email, technical lines included.
- **The Technical status suggestion says why, from the facts.** The Why column names each tag that changes, from what to what, and the fact behind it, for example "Demo 🕓 → ❌: the POV report has Demo tasks, but none on this opportunity". Other examples: "a Demo task is in Salesforce (“Demo”, Completed)", "2 of 2 FTR criteria met in Kendra", "the POV is not finished (it ends 2027-01-14)", and for a tag missing from the line, "added as not started yet". It no longer just repeats the line.

## 1.0.242 · 2026-12-29

- **Each slow spot says what most likely caused it.** A stall now records the CPU time Kendra actually got during it, any memory clean-up (garbage collection) that ran and how long it took, memory in use against its limit, and the machine's load and free memory. From these it gives one plain verdict:
  - memory clean-up (with whether memory was nearly full);
  - a machine that gave Kendra no CPU (overloaded, swapping, or the host pausing the container);
  - or the named work to make faster.
- **The Slow spots email has a "Most likely" line and the measurements under each of the longest stalls**, plus a block of technical lines to copy as it is. The Settings → System note carries the same.
- **Timer jobs are labelled now:** the MEDDIC gate, the Salesforce API and mailbox checks, the alert, health and integrity checks, daily emails, team and projection syncs, audit log upkeep and the hourly jobs. Before, these showed as "nothing Kendra labels".
- **A tenant read names its step:** adding N scans to its proof record, or encrypting and writing N MB of its data. A big tenant shows up as one.

## 1.0.241 · 2026-12-28

- **Kendra does far less work for each page.** Team to do, My to do, the side menu's counts and the daily emails share one list per SE. It is worked out again only when something is saved, a tenant is read, or a minute passes. Before, every open page worked out the whole team again after each change. Repeat requests are about 6 times faster in tests, and the side menu's counts about 40 times.
- **Tenants are summarised once per read, not on every request.** The licence dates (for to-dos and the read schedule) come straight from the tenant read, not from a full summary of every user and scan.
- **Trials and shared Salesforce IDs are looked up directly.** Before, every POV checked every row of the trials report.
- **Save shows that it is saving.** The button reads "Saving…" and cannot be pressed twice. If the server is slow, the dialog says the save is on its way, so it no longer looks stuck.
- **Azure DevOps (on-prem) counts for every Azure DevOps tool.** Salesforce's picklists have this one Azure option, so Azure Pipelines, Repos, Boards or Artifacts are no longer asked to be added next to it.

## 1.0.240 · 2026-12-28

- **The menu answers at once, even while a page is still loading.** Kendra drew pages one after another, so a click on the menu waited for the page being loaded. A manager's Team to do, with hundreds of items across a team, could take long enough that clicking Get Salesforce data seemed to do nothing and Kendra looked frozen. Going to another page now never waits. The page left behind is not drawn over it when its data arrives: Team to do, My to do, the Portfolio, Insights, Audit and Settings all check it. Get Salesforce data is drawn again after a read only if it is still open.
- **Dashboard is optional.** On SFDC data, an empty Dashboard shows as "Optional: not filled in Salesforce", no longer as something to fix. It never raised a to-do.

## 1.0.239 · 2026-12-28

- **Salesforce values no longer flip on every read.** When two reports carry the same field and one sends it empty, the empty cell no longer wipes out what the other report brought in. For example, the POV report's Opportunity Type (empty) no longer clears the MEDDIC report's Type (New Business). Before, every Read everything turned Type to empty and back, and listed "Type: New Business → —" for every POV. Kendra now also records which kind of report gave each field. The first read after this update settles each such field; the reads after it list no change.

## 1.0.238 · 2026-12-28

- **A stall says what was running.** Kendra labels its work while it runs (each request, with the file name and size for an upload; each backup; each tenant read). When the server stops answering for more than a second, it records what ran during that time. Settings → System shows it: "The server was blocked for 2.2 s while: backup (auto)".
- **No more "Fixed by itself" emails for stalls.** A stall was never fixed, only recorded. The Admins now get at most one **Slow spots** email a day, and only when it matters: 3 or more stalls over 2 s in a day, or one of 5 s or more. It lists what was running each time (most frequent first), the longest stalls with their time, and what to do. Real self-fixes (the tenant reader or the server restarted) are still mailed as before.

## 1.0.237 · 2026-12-28

- **Demo follows the Demo task.** Both tasks are followed: the POC task (the POV) and the Demo task.
  - Demo turns ✅ as soon as a Demo task the SE created is seen in Salesforce, whatever its status.
  - Demo is ❌ while the POV report holds no Demo task for the opportunity, with "Demo: no Demo task in Salesforce" as the reason in the drafted one-line update.
  - Solution Demos in the MEDDIC report plays no part.
- **A POV report without Demo task rows says nothing about demos.** When a read has no Demo task row at all, the report is most likely filtered to POC tasks. Kendra then leaves Demo as the SE set it, raises no "no Demo task" item, and the read log warns: add Demo to the report's Subject filter (Subject contains POC, Demo) so Kendra follows both tasks.
- Each POV report read logs how many opportunities have a POC task and a Demo task.

## 1.0.236 · 2026-12-28

- **Product/s Interested In and Presales Stage are no longer used.** Kendra does not read, check or show them: no "Empty in the Salesforce POV report" item, no to-do and no row on SFDC data for either. Values read before stay stored as they were, unused.
- **Demo is done only by a Demo task.** Kendra marks Demo ✅ only when the Demo task the SE created is completed in Salesforce. A ticked Solution Demos in the MEDDIC report no longer turns Demo ✅, and no longer raises "Solution Demos is ticked but Demo is not ✅". When the Demo task is completed and the status line still says otherwise, Kendra says so and drafts the line with Demo ✅.

## 1.0.235 · 2026-12-28

- **"Empty in the Salesforce POV report" names where it was read.** The item now says which file and which read the empty column came from, for example: Presales Stage, Product/s Interested In (column empty in “POV report 2.csv”, read 2026-12-28 06:44 UTC). Kendra keeps, for each Salesforce field of a POV, the file and the time of the read that last brought it in. The source shows from the next read.

## 1.0.234 · 2026-12-28

- **SFDC data groups what to put right by Salesforce record.** Instead of one "Needs attention" list and one "Update in Salesforce" table, the tab shows:
  - **Update on the opportunity**, with a link to the opportunity: Technical status and next steps (its status line and dated note), Closed Quarter, Presales Stage, Product/s Interested In, the Demo task, Opportunity Type and MEDDIC.
  - **Update on the POV task**, with a link to the task: dates, Status, Primary and Secondary Solution, the toolchain and Success Criteria Met.
  - **Also needs attention**: what is for the manager or Kendra.
  Each group holds what is missing and the values Kendra has ready to copy.
- The to-do "Empty in the Salesforce POV report" is split the same way: one item for the opportunity's fields, one for the POV task's.

## 1.0.233 · 2026-12-28

- **INF is retired from the technical status line.** A status line that still has INF is no longer flagged as an unknown code to "agree with your manager". It now says INF is retired and asks to take it off the status line. The status line Kendra drafts (SFDC data → Update in Salesforce) leaves INF out.

## 1.0.232 · 2026-12-25

- **A POV added from the trials backlog can go back to it.** Admins and managers find **Move back to Trials not in Kendra** in the POV's Edit details. Before it moves, Kendra says what the SE wrote on it (notes, meetings, criteria, tasks, manager notes, discovery answers) and whether the POV is already done. All of it is kept, not deleted. The POV leaves the Portfolio, its to-dos and reminders. Its SE is told, with the reason if one is given, and the move is in the audit log.
- In Trials not in Kendra, such a row says **Was in Kendra: … kept**, and **Bring back to Kendra** brings the same POV back exactly as it was: same SE, stage, notes and result.
- Only an opportunity in the last trials report can be moved back. A POV whose customer users the MEDDIC gate has disabled is enabled again first.
- A manager with no POV in Kendra still sees the Portfolio tabs, so the trials backlog stays within reach.

## 1.0.231 · 2026-12-25

- **The SFDC data tab always shows the toolchain.** Source repository, IDE, Bug tracking, Dashboard, Build management and Development languages used to be left out when they had no value. Each now shows, and when it has no value it says why: empty on the POV task in Salesforce, not a column of the POV report, or not read because the POV report has had no row for this opportunity.

## 1.0.230 · 2026-12-25

- **Get Salesforce data keeps the last read's results on screen.** What each file brought in, and the POVs the POV report did not return, used to go away when the page redrew a moment later. They now stay, with the time of the read, until the next read, even if you leave the page or reload it.

## 1.0.229 · 2026-12-25

- **Trials not in Kendra no longer shows a warning left by a MEDDIC file.** Before 1.0.228 a MEDDIC report could be taken for the trials report, and its "rows without an Opportunity ID column" warning stayed on the tab. That warning, and its "Open what Salesforce sent" link, are no longer shown. The trials list itself was always kept.

## 1.0.228 · 2026-12-25

- **Fixed: MEDDIC reports were read as the trials report.** A MEDDIC report that has a Trial Status column was taken for the trials report, so its MEDDIC data never reached the POVs ("0 rows, 0 matched"). Before 1.0.224 it also emptied Trials not in Kendra after every read. Kendra now tells the reports apart by name (the helper names them) or, for a dropped file, by its columns. The next Salesforce read brings MEDDIC in again.
- **Trials not in Kendra has its own find, group by and filters.** Find a customer, opportunity, SE or account manager. Group by SE, account manager, stage, closing, trial, POC task or type, with a count and ACV per group. Filter each of those with a multi-select. Headers still sort. The Portfolio's bar, which works on POVs, is no longer shown on this tab.
- **The MEDDIC gate shows the opportunity-stage rule,** with an Admin switch "Also hold a POV whose opportunity is before Technical Validation". It is on, as since 1.0.226.
- **A clearer read log.** Each file says what it was read as (POV, MEDDIC or trials report), how many rows matched a POV and how (by ID or opportunity name), how many changed, and for MEDDIC on how many it is acceptable. Trials not in Kendra that the POV report is asked about for their POC task are counted as such, not as "not matched". Rows that are really not matched name their account.

## 1.0.227 · 2026-12-25

- **A running POV whose opportunity is Closed Won or Closed Lost gets one task to close it, not two.** Closed Won and Closed Lost come from the won/lost check ("Won in Salesforce, but the POV is still running"). Cancelled and Stage zero Disqualified come from the stage check.

## 1.0.226 · 2026-12-25

- **A running POV follows the opportunity's stage in Salesforce.** The order is Qualification → Requirements Definition → Technical Validation, and a POV runs in Technical Validation.
  - **Before Technical Validation** (Stage zero, Qualification, Requirements Definition): non-compliant. The SE gets a critical to-do: speak with the account manager (named from Salesforce) and get the opportunity to Technical Validation ASAP. Where the MEDDIC gate is on, the customer's users in the POV tenant are disabled within minutes, and enabled again once a Salesforce read shows Technical Validation. A read older than 24 hours disables nobody new.
  - **Past Technical Validation** (Business Validation, Negotiation): fine. The Portfolio flags the opportunity as advancing, with no to-do.
  - **Closed Lost, Closed Lost Request, Cancelled or Stage zero Disqualified:** the SE gets a to-do to close the POV (complete or cancel it with the reason) and have the tenant disabled.

## 1.0.225 · 2026-12-25

- **Trials not in Kendra keeps your place.** Add to Kendra, Set aside and Put back no longer send the page back to the top: the list stays drawn while it refreshes.

## 1.0.224 · 2026-12-25

- **Technical status follows the team's process (SFDC Technical Status Update).**
  - **Codes:** the status line uses `Demo POV APMA CONF FTR AI DA`, plus `RFP` where the opportunity has one. FTR (Fusion, Triage & Remediation) replaces the separate T&R and Fusion tags; lines written with the old tags are read as FTR, and RFP/RFI as RFP.
  - **Symbols:** ✅ done, 🕓 scheduled or in progress, 🔶 a concern for the manager, ❌ tried and not successful.
  - **One-line update:** under the status line, the update reads `25 Dec 26 – AB …`.
  - **What Kendra sets:** POV ✅ once over (❌ when not successful), Demo and RFP from their Salesforce tasks, APMA ✅ once Kendra has it. FTR, AI and DA turn ✅ once proven in the POV: every success criterion of Fusion / Triage / Remediation Assist; AI Inventory / LLM / MCP / Skills Scanner; Developer Assist / Checkmarx MCP. When the POV ends with one of them not met, Kendra writes ❌ with the reason.
  - **What Kendra keeps:** an SE's 🔶 and ❌ are kept as they are. A tag change with no new meeting still gets a dated one-line update saying what changed.
  - **Checks:** the line must be first, carry all minimum codes and use only the process's codes, and every ❌ needs its reason in the one-line update. POV 🕓 on a planned POV is now correct: 🕓 also means scheduled.
  - **🔶 goes to managers:** a 🔶 shows on the Portfolio's "Hygiene & 🔶 concerns" tab, not on the SE's own to-do.
- **MEDDIC: what to write instead of word counts.** A field that does not count gets a draft built from what is already there, the discovery notes, the toolchain, the success criteria, the customer contacts and the dates, with a Copy button. It also gets talking points to ask the customer when Kendra knows too little. Placeholders such as "n/a" are left out of drafts. The verdict now says "Needs more detail" instead of a word count.
- **Trials not in Kendra.**
  - **Empty reads:** when Salesforce sends the columns but no rows, the tab says so and why (most likely the report's owner scope or folder sharing). An Admin can open the file Salesforce sent, and an empty read no longer wipes the last good list. Dropping the exported report under Get Salesforce data works the same way.
  - **Won or lost deals:** they offer **Ask the SE to disable the tenant** in place of Add to Kendra. The SE gets it on their to-do list (opening the opportunity in Salesforce) and a notification, until the trial stops.
- **Admins arrange the POV page's tabs** for everyone (⇄ at the end of the tabs): up and down, Save for everyone, or back to the default order.

## 1.0.223 · 2026-12-25

- **A licence ending during the POV is fine.** The tenant may stop before the POV task ends, because the closure call can be held after the tenant is disabled. The warnings "the tenant stops during the POV", "the licence ends before the POV does" and "the licence ended and the POV is still running" are gone.
- **After the POV closes, the tenant does not go on.** A completed, won, lost or cancelled POV whose tenant still works is on its SE's to-do list straight away, not only near the licence end: raise a support case to disable it. The only reason the SE can give to keep it is **Keep for production** (the tenant becomes the customer's production tenant), asked with the app's own dialog and recorded on the POV and in the audit log.
- **My to do is easier to clear.**
  - **How to clear this list** at the top: start with the red ones. Each step has a chip with its count and how its items are done; a chip shows only that step's items.
  - **Keep Salesforce up to date** is now its own step instead of "Anything else".
  - **Done in Salesforce** on every item that is fixed in Salesforce: the item goes at once and the next Salesforce read checks it. If Salesforce still says so, it comes back saying it was marked done.
  - **Support case raised** on a closed POV's tenant: gone for a week while support disables it.
  - **Done** on what a manager asked, right on the list; the manager is told.
  - Every mark is recorded in the POV history and the audit log. Buttons no longer squeeze the text.

## 1.0.222 · 2026-12-25

- **The opportunity's name is the title everywhere.** The Portfolio, the POV page, Insights, the to-do lists, the report card and search now show the Salesforce opportunity name, with the customer under it when the name doesn't already say it. Until Salesforce is read, it is the name typed in New POV, else the customer. Before this, the Salesforce name was stored but the Portfolio showed only the customer.
- **Closed POVs get their Salesforce name too.** A completed, won, lost or cancelled POV that is no longer read is asked once more, for its name and owner only; everything else on it stays as it is.
- **Trials not in Kendra says why it is empty.** It shows the last time the trials report was asked for and what came back. When every trial is in Kendra, it says how many trials the report had. The trials report can also be exported from Salesforce and dropped under Get Salesforce data.

## 1.0.221 · 2026-12-25

The rest of the data review, every item.

- **Money: one rule, one look.**
  - **Same total everywhere.** Every ACV total uses one rule, "ACV open": the Portfolio's group totals, Insights (regions, teams, SEs, quarters, primary solutions) and the report card. It is the ACV converted in US dollars of the POVs not won, lost or cancelled, nor closed in Salesforce, nor left out of Insights.
  - **Counted once.** Each opportunity's ACV counts once, however many POVs share it.
  - **One format.** Money is written one way everywhere ($940, $102.2K, $1.2M).
  - **USD only.** A figure marked in another currency is never taken as an ACV. A cell with a "(USD …)" figure gives that figure.
  - **Number formats.** Decimal commas, thousands points and scientific notation are read right.
  - **History.** The POV history no longer shows Salesforce's Amount, and shows ACV changes in dollars.
  - **Value rates.** New value rates are in US dollars only; rates saved earlier keep their currency.
  - **Wording.** The import help, the ACV tooltips and the Salesforce API text say where the ACV comes from: the ACV (converted) columns.
- **Renewal trials.** In Trials not in Kendra, a renewal's ACV is marked as renewal money (it does not become the POV's ACV). The table also shows the owner's role, the opportunity type, when it was created and its lead source.
- **Dates.** Day first or month first is decided per column (05/03/2026 is read like the 25/03/2026 under it); Salesforce's US format stays month first.
- **Emptied in Salesforce, emptied in Kendra.** Start date, end date and closing quarter are emptied when Salesforce empties them and the value Kendra had came from Salesforce (a typed value stays).
- **The close date** is Salesforce's once it has one, locked like the other fields. When it falls in another quarter than the closing quarter, the POV says so.
- **Won or lost, flagged once.** A won or lost deal with the POV still open gets one item: the hygiene one. A completed POV whose deal is won is asked to be marked won. A completed POV is no longer asked for MEDDIC or the POV task's toolchain.
- **Two POVs on one Salesforce opportunity** (a POV and its second phase) both get the report's data.
- **Account manager in decks and mails.** Decks, the success report and the evidence pack name the same account manager as the Portfolio, including one named only in the FTR command center.
- **Account name.** When Salesforce's account is not the customer Kendra names, the POV says so.
- **Report columns.** The most exact column name wins whatever the column order ("Opportunity ID" before a bare "ID"). "Last Modified Date" is no longer read as last activity.
- **Clean-up.** Fields and code that were never shown are removed. The Insights ACV column shows by the same rule as the quarter table.

## 1.0.220 · 2026-12-25

- **Each activity task in the POV report is read for what it is** (by its Subject).
  - **POC / POV:** gives the POV task and the POV dates, as before.
  - **Demo:** Demo turns ✅ in the suggested Technical status once the Demo task is completed, 🕓 while it is open. When Technical status says Demo ✅ but the opportunity has no Demo task, the SE is asked to create it in Salesforce.
  - **RFP / RFI:** adds an RFP/RFI tag, ✅ once its task is completed, 🕓 while it is open.
  - **A Demo is never taken for the POV.** An opportunity with only a Demo task used to take the Demo's dates as the POV dates; it now has no POV task.
  - The SFDC data tab shows the Demo and RFP / RFI tasks.
- **A tag line that lost its emoji** (Salesforce's .xls export writes ✅ as "?") is neither checked nor rewritten. Kendra's own reads take the UTF-8 CSV, which keeps them.

## 1.0.219 · 2026-12-25

- **T&R and Fusion tags complete themselves when proven in the POV.** In the suggested "Technical status and next steps":
  - T&R turns ✅ once Triage Assist and Remediation Assist are proven (every success criterion for them on the POV met);
  - Fusion turns ✅ once Fusion SAST is.

  Until then the tag stays as the SE set it.

## 1.0.218 · 2026-12-25

- **Smoother pages, no freezes.**
  - **Redraws:** a tenant read no longer redraws the Portfolio unless something on it changed (most reads change nothing on screen). A redraw never happens while the mouse is moving, and a new version never reloads a page in use (it waits until the tab is out of sight).
  - **Blur:** no blur or glass effects behind panels and the top bar (the browser repainted everything under them at each scroll).
  - **Dates:** dates are formatted once per page, not again for every row.
- **Tenants read in short bursts:** 3 at a time instead of 10, still spread over the interval, so no read weighs on the server. The load test now covers 100 people loading the Portfolio, their to-dos and Insights at the same moment: 0 errors, half the answers within 0.1 s, nearly all within 0.5 s.
- **Technical status tags.** Every suggested "Technical status and next steps" starts with the team's tag line: Demo🕓 POV🕓 APMA🕓 CONF✅ T&R🕓 AI🕓 DA🕓 Fusion🕓.
  - Tags the SE set by hand are kept.
  - POV turns ✅ once the POV is completed, won or lost; Demo once Solution Demos is ticked in Salesforce; APMA once Kendra has the APMA.
  - The same tags written with other spacing ask for nothing.
- **Trials not in Kendra** never shows a 0 that only means "not read". It says "not set" or "not read yet". When the report comes back empty, it says so and what to check. A column labelled with its object in front ("Trial: Trial Status") is now recognised.
- **Data fixes from a full review:**
  - **ACV:** only from the "(converted)" US-dollar columns, never one in the deal's own currency. It follows Salesforce down to 0 when that is where it came from.
  - **Completed POVs:** still read until Salesforce closes the deal, so a later Closed Won or Lost is seen and flagged. Won, lost and cancelled POVs are still left alone after their one read.
  - **Closed deals:** a deal closed won or lost in Salesforce no longer asks for technical status, MEDDIC or other updates, only to be closed in Kendra. It no longer counts as open pipeline in Insights.
  - **Checkmarx sponsor:** no longer renamed to the opportunity owner. Only the account manager comes from Salesforce.

## 1.0.217 · 2026-12-25

- **Every amount is in US dollars, as Salesforce converts it (ACV converted).** Salesforce's Amount is in each deal's own currency, and Insights showed it as dollars (₹28,992,464 read as $29.0M). It is no longer shown anywhere.
  - Insights' pipeline, the deals closing in the next 30 days, the by-quarter table and the leaders' table all use the ACV in US dollars, the same figure as the Portfolio's ACV column.
  - The POV page's Salesforce box and the SFDC data tab show the ACV (USD). The Portfolio's Amount column and the typed "Value" field in Edit details are gone.
  - Nothing already stored is changed.

## 1.0.216 · 2026-12-25

- **The opportunity name and the account manager come from Salesforce everywhere.** The account manager is the opportunity's owner in Salesforce, wherever Kendra shows it: Portfolio, POV page, search, wizard. Until Salesforce is read, the POV team or the FTR command center still gives it.
  - Once Salesforce gives it, it can't be renamed, removed or doubled in Kendra (change the owner in Salesforce). Its email and title can still be added.
  - The opportunity name was already taken from Salesforce and locked.
- **Won or lost, yet still open: flagged for managers.** When an opportunity is won or lost (in Salesforce or in Kendra), Kendra flags its POV if:
  - the POV is still open in Kendra, or
  - its tenant is still active.

  Each case shows a red line on the POV, counts under "need you", has its own Portfolio tab (**Won/lost, still open**) and is on the to-do list of the SE and their manager, until it is put right.
- **Trials not in Kendra is a Portfolio tab** for Admins and managers, with its count, and red when a trial has no POC task. Before the trials report is set or read, it says what to do.

## 1.0.215 · 2026-12-25

- **The Salesforce helper from the Chrome Web Store updates itself (helper 1.10.0).** An Admin publishes it once, unlisted. The steps are under Get Salesforce data → The helper in the Chrome Web Store: the package built for this Kendra's address (icons included), the listing texts ready to copy, and a field for the store link.
  - Once the link is saved, everyone is offered "Add it from the Chrome Web Store" instead of the zip.
  - Chrome takes each new version in the background, with no browser restart. The helper also asks for one at each read, switches to it as soon as no read is running, and puts itself back into the Kendra tabs already open, so nobody reloads anything.
  - A helper from the store and one from a zip can be installed together during the switch: only the store one answers, so Salesforce is asked once.
- The zip helper keeps working as before and is never asked to update.

## 1.0.213 · 2026-12-25

- **A working Salesforce helper is never stopped or asked to update.** Reads run with helper 1.8.0 as before. A read stops only for a helper too old to read Salesforce safely (older than 1.8.0). A newer helper is no longer asked for after every release. Helper 1.9.0 stays available under Get Salesforce data → Other ways, for whoever wants Kendra's rules.

## 1.0.212 · 2026-12-25

- **The Salesforce helper takes its rules from Kendra (helper 1.9.0).** Kendra sends the rules with every read: how each Salesforce page is recognised (verification code, sign-in, Salesforce's code limit, no access), how many codes a read may ask for, and how long the helper waits. A fix to any of these now reaches every installed helper without downloading it again. Helper 1.9.0 is needed once, and Get Salesforce data offers the download.
  - What the helper may fetch is not a rule and stays fixed in it: report exports on Salesforce hosts only.
  - If Kendra sends nothing, a broken pattern or a number out of bounds, the helper uses its own built-in copy.
  - The Salesforce log shows which rules each read used.

## 1.0.211 · 2026-12-25

- **POVs that are over are left as they are.** A completed, won, lost or cancelled POV takes one Salesforce read after it closed. After that, reads no longer ask Salesforce about it or change it: its name, dates, closing quarter, ACV, people and criteria stay as they were. When someone moves it back to an active stage in Kendra, it is read like any other POV again. Reads are smaller too.

## 1.0.210 · 2026-12-25

- **Trials not in Kendra.** A third Salesforce report, the trials report, lists the opportunities with a trial (Opportunity ID, Sales Engineer, Trial Status…). An Admin sets its link under Get Salesforce data → The Salesforce reports.
  - Every read now brings it in first, then asks the POV report about those opportunities too, so Kendra knows whether each one has its POC task.
  - Trials that no POV in Kendra holds are listed on the Portfolio of Admins and managers, under **Trials not in Kendra**: customer, opportunity, SE, account manager, stage, closing quarter, ACV, trial status and POC task.
  - **Add to Kendra** makes the POV for its SE (or for one you choose when the SE's name is not in Kendra). It fills in at once what Salesforce has: customer, opportunity name, account manager, closing quarter, ACV, and the POC task with its dates when there is one. The next read brings the rest.
  - **Set aside**, with a reason, is for trials that are not POVs (an NFR licence, a duplicate). **Put back** undoes it. Each action is in the audit log.
- **A running trial with no POC task is urgent.** It shows red on the backlog. Once the POV is in Kendra, it is an urgent to-do for its SE, and the SE is asked to create the POC task as soon as they sign in.
- Saving one Salesforce report link no longer clears the others.

## 1.0.209 · 2026-12-25

- **New POV needs only the opportunity's Salesforce link.** The customer, the opportunity name and the POC task link are optional. The next Salesforce read fills them: the customer from the opportunity's account, the name, and the task link from the Classic URL. Until then the POV shows "Opportunity 006…". SEs are no longer asked for the task link when the opportunity link is there.
- **Success criteria from Salesforce.** At a read, Kendra adds criteria from the POV task's technical details. The Primary Solution's engines are must have (Cx1-SAST → SAST). The Secondary Solution's are nice to have. Each tool in the toolchain gets its integration as nice to have (GitHub, Jira, Jenkins, VS Code…). Each is added once: one the SE removes is not added back. Criteria already there are kept, and the change is written to the history.
- **Technical status and next steps is checked.** While a POV runs, it is expected to be updated every 2 weeks, by its newest dated note. Where the team writes the flag line ("Demo✅ APMA✅ … POV🕓"), Kendra checks:
  - the APMA flag and the POV flag are there;
  - the POV flag matches the POV: 🕓 while it runs, not 🕓 once it is completed or before it starts;
  - APMA ✅ matches an APMA in Kendra.
- **The POV report your manager reads must be complete.** Each field left empty for a POV becomes a to-do for its SE, with what to put right in Salesforce: Start Date, End Date, Closed Quarter, Presales Stage, Products, Status, and Success Criteria Met once the POV is completed. The same goes for Technical status, its flags, task and tenant dates, the toolchain and MEDDIC. Empty dates and an empty Closed Quarter in the report are now kept as empty, so they can be flagged.

## 1.0.208 · 2026-12-25

**The POC task's link from the report's Classic URL**

- The POV report's Classic URL column (the POC task's address, plain or as a link) gives the task: Kendra builds its
  Lightning link, shows "Open the POV task in Salesforce" on the SFDC data tab, and puts it in the POV's SFDC task link,
  in place of one typed when they differ (in the POV's history). Then the task link is locked like the other
  Salesforce fields

## 1.0.207 · 2026-12-25

**New POV without reading Salesforce; Salesforce brought in by Admins and managers only**

- New POV is one short form: the opportunity's Salesforce link (checked: an opportunity link, and not the link of
  another POV), the customer, the opportunity name and the POC task link. Nothing is read from Salesforce there
- The batch read (Get Salesforce data) brings in the rest, and Salesforce's opportunity name replaces the one typed
  (then it is locked like the other Salesforce fields; the change is in the POV's history)
- Managers read Salesforce for their team's POVs (Read everything from Salesforce, the Salesforce log, the helper), and
  see Get Salesforce data in the left menu; an Admin for every POV
- Only Admins and managers bring Salesforce data in (a dropped report too), so what comes from Salesforce, the MEDDIC
  gate's included, can be trusted

## 1.0.206 · 2026-12-25

**Next works again in the wizard; helper 1.8.0 sees "no access"**

- Fixed: after New POV, the wizard's Next button (and other dialogs' main buttons) did nothing until the page was
  reloaded: the New POV dialog left its click handler on the shared dialog
- Helper 1.8.0: when Salesforce shows "Insufficient Privileges" (the person's Salesforce user cannot open the report),
  the read stops at once and says to share the report's folder, instead of waiting 10 minutes for a sign-in

## 1.0.205 · 2026-12-25

**A new POV from its Salesforce link**

- New starts with one field: the opportunity's Salesforce link. Kendra checks it (an opportunity link, and not the
  link of another POV), reads that opportunity's POV (POC task) and MEDDIC reports through the Kendra Salesforce
  helper with your own Salesforce sign-in, and shows what Salesforce says: customer, opportunity, account manager,
  SE, POC task (partner or not, and its link), dates, the stage it starts in, closing quarter, ACV, solutions,
  toolchain and MEDDIC. Create the POV, or create it and go on to goals and criteria; the full wizard is still there
- Without the helper, or with no POC task in Salesforce yet: give the customer and create; the next read fills the rest
- Everyone who creates POVs can download the helper (reading Salesforce for every POV stays an Admin's)
- A read with the Activity ID column fills a POV's empty SFDC task link

## 1.0.204 · 2026-12-25

**Helper 1.7.0: carries on after the code by itself; the POC task link; partner POVs**

- After the verification code, Salesforce downloads the report in its tab and the tab stays on the verification
  page: the helper now sees the sign-in is done (it asks for the file quietly every 10 seconds, without following a
  redirect, so no code is sent) and carries on, with no refresh and no second Read. The file that tab downloads is
  cancelled and taken off the downloads list, so no copy of the report is left in Downloads (one more permission)
- Less work while waiting: the Salesforce tab's page is read once per page it loads (it was every 2 seconds), and
  the open Salesforce log is refreshed every 3 seconds
- The POC task (the POV, in Salesforce): with an Activity ID column in the POV report, the SFDC data tab links to the
  task in Salesforce
- A POC task whose subject says "partner" is a partner POV: marked Partner on the Portfolio and on the SFDC data tab

## 1.0.203 · 2026-12-24

**Helper 1.6.0: reads what the Salesforce tab shows**

- The helper reads the page in the Salesforce tab (without loading anything) and Kendra says what it shows: the
  verification code sent, a sign-in, or Salesforce's limit ("We can't send you a verification code right now")
- At Salesforce's limit the read stops at once and Kendra holds reads for an hour, so no more codes are used up
  (Try anyway lifts it)
- If Salesforce asks for a code again on a later file (it usually trusts the session for some minutes after one),
  the tab opens again for that file and the read carries on: at most 2 codes per read
- The helper asks Chrome for one more permission, to read the Salesforce tab's page

## 1.0.202 · 2026-12-24

**Helper 1.5.0: one SMS code for the whole read**

- The helper never loads Salesforce's sign-in or verification page itself (loading it is what sends the code): it
  asks for each file without following redirects, and a redirect means a sign-in or a code is needed. Only the
  Salesforce tab it opens loads that page, so Salesforce sends one code; the helper watches the tab and asks
  Salesforce nothing until the tab has left the verification page. If a later file wants a code again, the read stops
- The Salesforce log shows where the Salesforce tab is while it waits
- The Salesforce line on a POV shows when it was read, date and time

## 1.0.201 · 2026-12-24

**Helper 1.4.0: one verification code for the whole read**

- Only the first file may wait for a sign-in or Salesforce's verification code; the other files are fetched after it,
  with the same session. If Salesforce asks again on a later file, the read stops there (no more codes sent), and the
  Salesforce log says on which file. No sign-in or code within 10 minutes stops the read too

## 1.0.200 · 2026-12-24

**Helper 1.3.0: no new verification codes while you enter one**

- While Salesforce waits for its verification code, the helper no longer asks again every 5 seconds (which could
  make Salesforce send more codes and then make you wait): it tries again when the Salesforce tab moves on (the code
  accepted) or closes, and otherwise once a minute, for 10 minutes. Each wait is in the Salesforce log

## 1.0.199 · 2026-12-24

**The Salesforce log as the read goes**

- The Salesforce log is written while a read runs (each second), not only at its end: a read waiting for Salesforce
  shows what it asked, what came back and what it waits for
- The helper's version shows beside Read everything from Salesforce; an older helper stops the read with how to
  update it (the warning was hidden before)

## 1.0.198 · 2026-12-24

**The SE from Salesforce; the verification code fixed; the Salesforce log**

- The POV's **SE** comes from Salesforce: the POV task's Assigned To, when exactly one active person in Kendra has
  that name (the POV is handed over, in its history). It is not reassigned in Kendra. A name nobody in Kendra has is
  flagged on the SFDC data tab, and the POV stays with its SE
- **Verification code**: Salesforce asks for it when a report is exported, so the helper now opens the export itself
  in the Salesforce tab (before, it opened the report without its filter: "No Results" and no code asked). Helper
  1.2.0; Kendra says when yours is older
- **Salesforce log** (Get Salesforce data, Admins): each read line by line, with what was asked of Salesforce, what it
  answered for each file (status, type, size, time, redirects, a page's title), what the helper ran into, what the
  server imported and the POVs not found. Copy it or download it as text to share

## 1.0.197 · 2026-12-24

**The account manager always comes from Salesforce**

- The POV's account manager is the opportunity owner in Salesforce, at every read: a different owner replaces the
  one on the POV team (with the change in the POV's history). It is not renamed or removed in Kendra; its email can
  still be added

## 1.0.196 · 2026-12-24

**What comes from Salesforce stays as Salesforce has it; the verification code**

- The POV dates, closing quarter and ACV that Salesforce gives a POV are **not changed in Kendra**: on the Portfolio
  an "SF" mark stands in place of the pencil, the POV's form shows them greyed, and Kendra refuses a change from
  anywhere with where to change it in Salesforce. The SE's to-dos about them say to put them right in Salesforce
- Toolchain fields empty on the POV task in Salesforce are flagged on the SFDC data tab
- **Salesforce's verification code**: when Salesforce asks for it (after a few minutes without a read), the helper
  opens the report in a Salesforce tab, where you enter it; Kendra carries on by itself as soon as Salesforce lets
  you in (it waits up to 10 minutes). The code is typed into Salesforce only, never into Kendra. Helper 1.1.0: Kendra
  says when yours is older

## 1.0.195 · 2026-12-24

**Get Salesforce data, in the menu**

- Settings → Salesforce & MEDDIC is now **Get Salesforce data**, and Admins have it in the main menu on the left
- A POV with no Salesforce figures says where they come from, and why the last read may not have found it

## 1.0.194 · 2026-12-24

**Salesforce: every POV read, and what was not found**

- Read everything from Salesforce asks for **every** POV with an opportunity link, won, lost and cancelled ones too
  (only the open ones were asked before): Insights' POV focus needs them
- After a read, Kendra lists the POVs **not in the POV report** (asked for, but Salesforce had no row: usually the
  report's own filters, or a link to another opportunity) and those **not asked** (no valid opportunity link), each
  with its SE and Opportunity ID

## 1.0.193 · 2026-12-24

**The MEDDIC gate's POVs on the Portfolio**

- Once an Admin or a manager turns the MEDDIC gate on, the Portfolio gets a **MEDDIC gate** tab: the POVs it holds
  (MEDDIC not acceptable), each saying how many customer users are disabled, or until when the SE keeps the tenant
  open. Such a POV also counts as needing you. Settings → Salesforce & MEDDIC links to it instead of listing POVs

## 1.0.192 · 2026-12-24

**Insights: POV focus; the MEDDIC gate's POVs on their own tab**

- **POV focus** in Insights (Team → POV focus): the POVs by the Primary Solution on their POV task in Salesforce,
  with how many, how many proven of those finished, won of won + lost and their ACV; open a solution for its running
  POVs, the ACV won, what it is most paired with (the Secondary Solution) and each POV
- Settings → Salesforce & MEDDIC no longer lists every POV. Once the MEDDIC gate is on (an Admin for all, or a manager
  for their team), a **Gated POVs** tab lists only the POVs whose MEDDIC is not acceptable: their customers' users in
  the Checkmarx One tenant are disabled, or kept open for a few days by the SE

## 1.0.191 · 2026-12-24

**Kendra and Salesforce kept in step: what to update in Salesforce**

- The POV's **account manager** comes from the opportunity owner in Salesforce, when the POV has none
- **Update in Salesforce** on the SFDC data tab, with a Copy button for each value, where Kendra knows more:
  - the toolchain fields (Source Repository, IDE, Bug tracking, Build management, Development languages), where the
    POV's toolchain has tools Salesforce does not name
  - **Success Criteria Met**: Yes once every must-have criterion is met; No when the POV is over with one not met
  - **Technical status and next steps**, drafted from the latest meeting's notes, its next step and the open tasks,
    in the team's own form ("15Dec26JM: …"), when Salesforce's latest note is older; the earlier notes are kept below
- The SE gets a to-do (and a line in the daily email) while something is to be updated in Salesforce

## 1.0.190 · 2026-12-24

**Salesforce leads: the POV task and the tenant checked against each other**

- The POV dates (from the POV task), the closing quarter and the ACV (new business + upsell, from the opportunity)
  come from Salesforce on every read; the edit form says so, as a change typed in Kendra comes back to Salesforce’s
  value at the next read
- A POV task **In Progress** in Salesforce moves a planned or on-hold POV to POV, in its history
- Urgent for the SE (to-do list, daily email, SFDC data tab):
  - the POV task **starts before the tenant’s licence** starts
  - the tenant’s licence **ends before the POV task** ends: the tenant would stop during the POV
  - the tenant is **enabled while the POV task is Not Started**

## 1.0.189 · 2026-12-24

**The Salesforce opportunity link: always there, valid and one per POV**

- A POV with no Salesforce opportunity link, a link with no valid opportunity ID in it, or the same opportunity as
  another POV (left from before each had to be unique) gives its SE an **urgent** to-do, in the list and the daily
  email: without it Kendra cannot read the POV from Salesforce and the MEDDIC gate keeps its tenant closed. A new or
  changed link is still checked as in the FTR command center, and one another POV has is refused
- Reading Salesforce for all POVs (Read everything from Salesforce, the helper) is for Admins; a POV without a link is
  skipped and its SE told. Managers keep the MEDDIC gate for their team and can still bring in an exported report

## 1.0.188 · 2026-12-24

**Salesforce: one button, nothing to drop**

- **Read everything from Salesforce** (Settings → Salesforce & MEDDIC) reads the POV and the MEDDIC report for every
  POV straight from Salesforce and brings them in: no download, no file to drop. It uses your own Salesforce sign-in
  through the **Kendra Salesforce helper**, a small Chrome / Edge extension added once from the same page. If you are
  not signed in, a Salesforce tab opens; sign in (Okta) and Kendra carries on by itself
- The helper is built for your Kendra's address, runs on that page only, and fetches nothing but Salesforce report
  exports. Salesforce's session never reaches the Kendra server
- Downloading the files and dropping them stays under "Other ways", for a browser without the helper

## 1.0.187 · 2026-12-24

**Salesforce: download all reports in one click**

- **Download all from Salesforce** (Settings → Salesforce & MEDDIC) fetches the POV and the MEDDIC report for every
  POV as CSV files straight away, with no Export step, using the Salesforce session already open in your browser.
  Drop the downloaded files on the page together
- Salesforce's footer under an export (report name, copyright, "Generated By") is no longer read as opportunities

## 1.0.186 · 2026-12-24

**Salesforce: all POVs in one report link**

- Settings → Salesforce & MEDDIC opens each report **once for all POVs**: their Opportunity IDs go together in the
  report's filter (Salesforce takes them comma-separated), split into a few links only when there are many (13 POVs a
  link by default; an Admin can raise the limit if Salesforce takes longer filter values). Export each tab and drop
  all the files together
- POVs without a Salesforce link are named, since they cannot be in the reports

## 1.0.185 · 2026-12-24

**Salesforce reports, the SFDC data tab and the MEDDIC gate; tenants read where it matters**

- **SFDC data**, a new tab on every POV: what Salesforce says about it, from two reports an Admin (or a manager)
  brings in under Settings → **Salesforce & MEDDIC**. Kendra builds each POV's report links from its Opportunity ID;
  open them signed in to Salesforce, export, and drop the files (.xlsx, .xls or .csv, several at once)
  - the **POV report**: the POV task (when an opportunity has two, the latest started), account manager, SE, closed
    quarter, POV dates, presales stage, technical status and next steps, opportunity type, products, ACV new business
    / upsell / renewal, toolchain, **primary and secondary solution**
  - the **MEDDIC report**: the 10 MEDDIC fields, matched by the opportunity name
  - Salesforce fills the POV's dates, closing quarter and ACV (new business + upsell), and the toolchain while the
    POV has none; each change is in the POV's history
  - needs attention: an empty primary or secondary solution, a renewal with no new money, a type that does not match
    the ACV, technical status not updated for 7 days, a different SE, a POV task completed in Salesforce
- **MEDDIC judged on what it says**: a placeholder ("TBD", "n/a"), one word where detail is needed, a role instead of
  a person ("the CISO"), a copy of another field, a compelling event without a when, or an unticked solution demo
  does not count
- **The MEDDIC gate** (off until an Admin turns it on for every POV, or a manager for their team): while MEDDIC is
  not acceptable, the customer's users in the POV tenant are disabled with the POV's API key, from the start.
  Checkmarx people (@checkmarx.com), service accounts and the API key's own user are never disabled. The SE can keep
  the tenant open for up to 3 days with a reason; after that day the users are disabled again. Checked every 5
  minutes and after each import; a MEDDIC read older than 24 hours disables nobody new; exactly the users Kendra
  disabled are enabled again. Everything is in the audit log
- **Tenant reads**: POVs in flight and planned ones every 30 minutes (the new default; a setting an Admin changed
  stays as it is), or when someone presses Refresh. On hold and cancelled: every 3 days, and no more once the tenant
  is disabled. Completed, won and lost: not read until 3 days before the tenant's licence ends; if it still works
  then, the SE gets a to-do to raise a support case to disable it
- Light Mission Zero and Light Credit Guard are now **MZ** and **CG**
- Tabs look like tabs and wrap to a second row rather than scroll; the POV drawer takes 65% of the screen

## 1.0.184 · 2026-12-24

**The email reader uses the fixed HTML parser; nothing changes in how Kendra works**

- mailparser turns HTML emails into text with htmlparser2 and domutils 3.2.2, open to six denial-of-service CVEs
  (CVE-2026-145158, -145164 to -145168; Checkmarx One: 2 High, 4 Medium) that a crafted email could reach; it now
  uses htmlparser2 12 with domutils 4.1.2, where they are fixed. The text read from an email is the same

## 1.0.183 · 2026-12-24

**Light Mission Zero and Light Credit Guard never slow the server down**

- They work only while someone has their tab open: nothing of theirs runs on a schedule
- One load, AI run or restriction at a time per POV: a second click is told one is under way, not run twice
- A load holds at most 20,000 findings (and says so when there were more: choose fewer projects or a shorter
  window); big reads give way to other requests as they go, so Kendra keeps answering everyone while one runs
- Reads of the customer's Checkmarx One stay at 4 at a time

## 1.0.182 · 2026-12-23

**Light Mission Zero, Light Credit Guard and the customer view**

- A POV has a **Light Mission Zero** tab after Tenant: the workbench of Mission Zero, light. Choose projects and their
  branches (the primary branch unless you pick another), load the findings first detected in the last 7, 10 or 30
  days (never more) from every engine, then **AI Triage all** or **AI Remediate all confirmed** in one click. Each run
  is planned first and costs what it says; the POV's credit pool and the tenant's credits are checked, and a finding
  is never sent twice. The verdicts, fixes and pull requests are followed as they come (every 20 seconds while AI
  works), with the credits used and the hours saved. **Download the report** gives the customer one page
- A **Light Credit Guard** tab: where the tenant's credits went in the last 7, 10 or 30 days (by action, user,
  project and application) and budgets on them, for a user, a group, a project, an application or the whole tenant,
  on all credits, AI Triage & Remediation, or Fusion. A budget used up can be restricted (the users' AI roles removed,
  or Fusion and Auto Triage turned off on the projects) and lifted, which gives back exactly what was changed; a
  budget can restrict by itself. Watched only by default. A light version to show during the POV, not a production
  control
- **Open for the customer** opens the POV on its own page to share on screen: no menu, no search, no notifications,
  nothing about any other customer; just Light Mission Zero, Light Credit Guard and the success criteria. Close the
  tab when the meeting ends
- The **Salesforce opportunity ID** shows under the Salesforce link, with Copy. It is the POV's key: a new POV, or a
  link changed to one, may not take an ID another POV has (POVs that already share one stay as they are)
- Every load, run, budget, restriction, lift and report is in the audit log

## 1.0.181 · 2026-12-22

**The email reader uses the fixed nodemailer too; nothing changes in how Kendra works**

- mailparser (which reads incoming emails) brought its own nodemailer 10.6.0, open to CVE-2026-156110 (Checkmarx One:
  High); it now shares Kendra's nodemailer 10.6.9, where that is fixed
## 1.0.180 · 2026-12-22

**My to do and Team to do**

- The menu has My to do for everyone: what is left on your own POVs, with its own count
- Managers (anyone with people under them) also have Team to do: its own page, a bucket per SE under them, with the
  team's count on its badge. The two counts are no longer added together
- My to do links to Team to do in one line at the bottom for a manager

## 1.0.179 · 2026-12-22

**Portfolio: the sales region on every POV**

- Each POV shows the sales region its SE's team counts in, the same as Insights: next to the SE in the list, and as
  the Sales region column in the table (shown by default; it can be hidden under Columns)
- The Portfolio's filter and grouping are by Sales region too

## 1.0.178 · 2026-12-22

**Insights: by sales region, the one each team counts in**

- The Insights filter is Every sales region, and Roll-up groups by Sales region, Team (who people report to) or SE
- A person counts in the sales region of their FTR command center team (as matched, or as an Admin gave it in
  Settings → Linked apps → Teams and their sales regions), so Insights and the teams agree. The note on POVs in no
  sales region says where to give their team one. Nobody's data changes

## 1.0.177 · 2026-12-22

**The To do badge counts a manager's team too**

- For a team lead, leader, VP or Admin, the number on To do in the menu is what is left on their own POVs plus what
  everyone under them has to put right (the Your team buckets on the To do page). Hovering it says how many are whose.
  An SE's badge counts only their own, as before

## 1.0.176 · 2026-12-22

**Each team from the FTR command center counted in a sales region you pick**

- Settings → Linked apps → Teams and their sales regions: every team read from the FTR command center, with its
  leaders and people, the region it has there, and the sales region it counts in here (AMA, AMS, Europe…)
- Pick a sales region for a team: its people and every team below it count in it in Insights (Team), People and
  the daily emails, at once and at every hourly read; changes save as you pick them and are recorded in the audit log
- Teams left "as set there" work as before; nothing changes until an Admin picks one, and the FTR command center
  itself is not changed
- Insights' note on POVs in no sales region points to this table

## 1.0.175 · 2026-12-22

**To do: a manager sees their team's to-dos, a bucket per SE**

- Under your own list, Your team: one bucket for every SE under you (the whole tree for leaders, VPs and Admins), with
  how many things each has to put right and how many are urgent; SEs with urgent ones first and open
- Inside, each SE's POVs with the same items as on their own To do page, each with Open to the place it is done.
  Sending meeting notes stays with the SE

## 1.0.174 · 2026-12-22

**Managers start on All; Insights says Team, as the FTR command center does**

- Portfolio: team leads, leaders, VPs and Admins open on the All tab until they pick a tab (SEs still open on In
  progress). A tab someone already picked stays theirs
- Insights: the team each person has in the FTR command center (kept as their region) is called Team: the filter is
  Every team, and Roll-up groups by Team, Team lead (who they report to) or SE. Nothing in people's data changes

## 1.0.173 · 2026-12-22

**Portfolio: an All tab**

- A fourth tab, All, after Completed & cancelled: every opportunity you can see at your level (your own as an SE,
  your team's as a manager, everyone's as a leader or Admin), whatever its stage, with the same search, filters,
  grouping and columns as the other tabs. The tab you last used is kept

## 1.0.172 · 2026-12-21

**The customer's success criteria, imported, each with its business goal; Kendra offers to track them**

- Criteria → Import…: a sheet (CSV or Excel, with a Criterion or Requirement column and, if they have them, Business
  goal, Priority and Details) or the list pasted from the customer's email, one per line. Must or nice to have is read
  from their words ("Nice:", "(must)", High, Optional…)
- Before anything is added, each one is linked to a business goal: one the POV has, one from the bank (matched from the
  customer's own goal words), or a new business goal in their words. Criteria already on the POV are left unticked
- Kendra reads each criterion's words for the Checkmarx One capability that would prove it ("static analysis" → SAST,
  "open source libraries" → SCA, "Jira tickets" → Jira). On the criteria page the SE decides: Track automatically (the
  tenant proves it, as for any criterion picked from the catalogue) or Keep manual (marked completed by hand once shown).
  "Track all automatically" accepts every offer at once, and the choice can be changed in the criterion's sheet
- Each choice is in the criterion's timeline and the audit log; nothing already on a POV changes
- Security: nodemailer 10.6.9 (CVE-2026-156110)

## 1.0.171 · 2026-12-20

**Portfolio: every detail can be added back as a column, and short values are never cut off**

- A column picked under Columns is always shown, even when it is empty in every row (only the default columns are
  left out when empty)
- Two more columns to pick: Account manager from (POV team, FTR command center or Salesforce) and SFDC task link
- The Columns dialog says it adds details, each sorted and filtered like the rest
- The account manager, ACV, closing quarter and dates are no longer squeezed into "…"; the table scrolls inside its
  panel instead. Nobody's chosen columns change

## 1.0.170 · 2026-12-17

**The FTR command center's trusted certificate is checked before anything is sent to it**

- With a trusted (pinned) certificate under Linked apps, Kendra now checks the certificate the moment the connection
  is made, before the request and its one-time link pass are sent; a server presenting any other certificate gets
  nothing. Before, the check came only when the answer arrived. Nothing changes for a correctly linked FTR

## 1.0.169 · 2026-12-17

**Two more Checkmarx One findings put right; nothing changes in how Kendra works**

- A value on the AI tab is escaped like the others around it
- Cached answers and file versions are keyed with SHA-256 instead of SHA-1 (browsers fetch each file once again)

## 1.0.167 · 2026-12-17

**Customer emails are downloaded, never sent by Kendra; LLM risk read from the tenant**

- Kendra sends an email itself only when every recipient is in the team (an email domain of Kendra's own people).
  Anything for a customer, or anyone else, is a draft to download (.eml) and send from the person's own mail — never
  from the email address set up in Kendra. The POV's Email tab leads with Download .eml; the meeting-notes email has no
  Send at all; the server refuses to send outside the team
- To do: unsent meeting notes have Download the email (.eml) — drafted, the notes PDF attached — and Already sent,
  right on the list
- LLM risk: the LLM Scanner's risk evaluation of each AI model is now read from the tenant. A model it evaluated
  proves the criterion, with the risks found by severity. Hosted models (OpenAI, Anthropic, Google…) cannot be
  evaluated by Checkmarx One: the criterion now says so, and what would prove it
- Each release bundle carries signed build provenance; SECURITY.md links where to report a vulnerability

## 1.0.166 · 2026-12-17

**Security: findings from the Checkmarx One scan fixed**

- The container image is built on Alpine 3.25.1 (pinned by its digest): fixed OpenSSL, zlib and BusyBox, and Node.js
  26. Installations keep running as they are; this applies when the image is next built
- image-size (pulled in by the presentation library, which never loads it) is held at a fixed version
- compose.yaml has a health check, and says which host addresses it listens on (all, as before)
- The release and test workflows run with the least permissions they need, their actions pinned to exact commits;
  Dependabot proposes updates weekly; SECURITY.md says how to report a vulnerability
- Two values read from the browser's storage and the page address are checked more strictly before use

## 1.0.165 · 2026-12-17

**A POV is measured against what was agreed when it started**

- Must-haves are locked when the POV starts. Making one nice to have, or removing it, then needs the reason (the
  customer agreed, it cannot be tested…), kept on the POV, in its history and shown with its status. POVs already
  running take the must-haves they have now as their baseline
- The end date as agreed at the start is kept, and each move of it is counted (with its reason when given). Closed on
  time (report card) and Closed by the end date (SE effectiveness) are measured against the agreed end date and show
  how often it moved. A POV already running takes the date it had when first moved
- On a running POV's Overview, the SE records what it is waiting on and on whom — the customer or Checkmarx. The POV
  shows as Blocked with it; one waiting on the customer is left out of the SE's On schedule. "It is unblocked" clears
  it, kept in the history

## 1.0.164 · 2026-12-17

**To do: where an SE lands when they sign in**

- A new page, To do, opens first for SEs: every POV of theirs with something to put right, the most urgent first (red),
  each with one button that opens the very place it is done — the details form opens by itself for a missing SFDC task
  link, closing quarter or end date; the notes email opens drafted for unsent meeting notes
- What is done leaves the list as soon as it is saved; when nothing is left it says so. The same checks as the daily email
- The side menu has one item for it, To do, with the count. The user guide is its own page (Settings → User guide, and
  from To do): how Kendra works and a POV step by step. Get help stays separate
- Anyone can choose where Kendra opens (Your profile & look): By role, To do, Insights or Portfolio
- The pencil on the Portfolio is drawn upright

## 1.0.163 · 2026-12-17

**Salesforce read through its API, ready for an Admin to switch on**

- Settings → Salesforce → Salesforce API (Admins only): a Salesforce connected app's consumer key and secret (client
  credentials flow) and your Salesforce address; off until set up, with the steps for the Salesforce admin on the page
- Once on, every POV's Salesforce opportunity (from its opportunity link) is read every hour, or on Read Salesforce now:
  stage, amount, close date, probability, forecast, next step and owner, as the report brings them in. Read only
- A new sign-in is tried as it is saved; one that does not work puts the last working one back. The secret is sealed
  and never shown; every change and read is in the audit log
- The report upload and the report mailbox keep working as they do
- The version log numbers each release as the app does (merges counted)

## 1.0.162 · 2026-12-17

**The version log names each release by the number it shipped as**

- 1.0.157 (tenants read on a schedule), 1.0.159 (the cleaner Portfolio, with account managers offered everywhere),
  1.0.160 (meeting notes) and 1.0.161 (the quick guide) were listed one number too low

## 1.0.161 · 2026-12-17

**A quick guide for SEs in the side menu, counting what is left on their own POVs**

- Quick guide under the menu: set up each POV, after each meeting, what your manager asked, keep the dates true, your
  tasks, at the end; each with how to do it in Kendra and a tick or how many of your POVs need it, opening the POV
  where it is done
- Built from the same checks as the daily email, so it changes as soon as the POVs do; a check added later shows under
  "Anything else" until it has a step. Ctrl K and the full user guide from there too
- The side menu scrolls on short screens

## 1.0.160 · 2026-12-17

**Meeting notes go to the customer as a PDF, with the email drafted; reminded until they are sent**

- Each meeting with notes has Notes PDF and Email the notes: the email is drafted to the customer's attendees (the
  Checkmarx ones copied), with what was done and the next steps, and the notes PDF attached
- Send it from Kendra when an email server is set up, or open it as a draft (.eml) in Outlook with the PDF attached;
  "Already sent" when it went another way
- A meeting held with notes not yet sent is on the daily email and at the top of the Notes tab; its link opens the
  drafted email. Meetings from today on are reminded of; older ones are not raised again
- Ticking a task on the Notes tab no longer tries to open it as a link

## 1.0.159 · 2026-12-17

**A cleaner Portfolio that fits any screen, changed in place; one search for everything (Ctrl K)**

- No sideways page scroll at any width (phones, small laptops, Safari); the table scrolls in its panel with the POV
  column kept in view; shorter headings; people shown by initials with the full name on hover
- Less repetition: one-line dates, must-haves only when they differ, no per-row "from Salesforce" or "No SFDC task
  link", no summary line repeating the tab counts, compact report card
- Pencils on the Portfolio change the name, dates, ACV, closing quarter, account manager and task link in place, for
  those who may change the POV (GET /overview/editable)
- Ctrl K / Search: opportunities, people and pages from the second letter; account managers come up as you type on the
  Portfolio, the new opportunity form and Add the account manager
- The Portfolio paints from what it showed last while new figures load; view changes no longer reload it
- New opportunity: the account manager is asked on the first step, right after the ACV, picked from the account
  managers already on any opportunity (or picked in the FTR command center), or typed
- Add the account manager: those account managers are offered too, beside Kendra's people

## 1.0.157 · 2026-12-16

**Tenants read on a schedule: running POVs every interval, finished or failing ones once a day; Admin-only Refresh all; Insights names POVs in no sales region; Linked apps lists people not in the FTR command center**

- Running POVs' tenants are read every interval (Settings → General, 15 minutes by default); a tenant whose key was
  refused, that is disabled or gone, whose licence ended, or whose POV is completed, won, lost or cancelled is read
  once a day; the tenant tab says which and why
- Refresh on an opportunity reads only its tenant; Refresh all tenants is for Admins
- Insights: open POVs whose SE is in no sales region are named, with how to put them in one; an SE's region such as
  "AMA - India" counts as AMA
- Settings → Linked apps lists people with open POVs whose email is not in the FTR command center's teams

## 1.0.155 · 2026-12-16

**Account manager from the FTR command center on the Portfolio**

- The Account manager column also takes the one picked in the FTR command center (from its Sales people), sent with
  the credit projection: after the POV team's own, before the Salesforce report's opportunity owner

## 1.0.154 · 2026-12-16

**Daily emails at each person's own time, the morning by default; account manager on the Portfolio**

- Each person has a time zone, a location and, if they want, their own hour: asked at their next sign-in, kept in
  Settings → Daily emails, and set by their supervisor for their team
- The SE's email and the supervisor's summary go out at that hour where they are; the wording follows the morning
  or the evening; the Admin's hour (8:00 unless already chosen) and time zone are the default
- Nobody gets a second email on the day of the update
- Portfolio: an Account manager column, from the POV team, else the Salesforce report's opportunity owner

## 1.0.153 · 2026-12-15

**Report card: achievements only until a target is set**

## 1.0.152 · 2026-12-15

**A cleaner side menu, as in the FTR command center; no Show everything button**

- Four places (Portfolio, Insights, Audit, Settings), then the FTR command center, Get help, the version, About and the licence
- The person and Sign out move to a menu at the top right; New opportunity stays the Portfolio's main action
- The Portfolio's count line no longer offers Show everything: each filter has its own cross

## 1.0.151 · 2026-12-15

**Insights from facts, seamless refresh, trusted FTR certificate, backups copied to an Ubuntu server**

- Each POV has a status from its records (criteria, planned dates, end date, tenant, result) in place of the 0-100 score; Insights, the Portfolio and the emails count statuses and ratios with their n
- Live updates are drawn at most every 30 s, only once the page is left alone, with folds and scroll put back before the paint; the countdown no longer ticks every second
- An Admin trusts the FTR command center's self-signed certificate by its fingerprint, so teams and credit projections sync without a restart
- Another machine takes the newest checked backup with its own key; Settings gives the Ubuntu script and cron line
- Portfolio: Tenant dates, end dates in red when the POV is in trouble

## 1.0.150 · 2026-12-15

**Admins view Kendra as someone else, read-only**

- People: an Admin's "View as" on a person shows Kendra exactly as they see it
  (their Portfolio, POVs, Insights, settings), with a banner and "Back to my
  own view"
- Read-only: nothing can be changed while viewing as someone, so no change is
  ever made in another person's name; their first-sign-in password step is
  never shown
- Starting and stopping are recorded in the audit log, and every request while
  viewing records the Admin and whom they viewed as
- Kept with the sign-in session, so an update does not end it

## 1.0.149 · 2026-12-15

**Portfolio report card with targets; sales regions in Insights; the audit in plain words**

- Portfolio: the vague summary line (and the AI-savings figure) is replaced by
  the quarter's report card, counted only from the records: POVs won and their
  ACV against the target (with today's pace), what closes this quarter and how
  much of the gap it covers, win rate over 12 months (n shown), POVs closed by
  their end date, open POVs up to date today, customer meetings held. Each
  figure opens the POVs it is counted from and how it is counted. An SE sees
  their own; a supervisor their team, with a line per SE
- Settings → Targets: an Admin sets the quarter's target for every SE, an Admin
  or a supervisor each person's own; recorded in the audit log
- Insights: the region picker lists the sales regions (AMA, AMS and Europe by
  default; Settings → General), never the tenants' regions; the people forms
  offer the same regions
- Audit: one entry per action, with its fields before → after in words (dates,
  stages, people by name, ACV in dollars); Kendra's own bookkeeping
  (update times, the POV's history copy) and API routes are no longer shown;
  "Every request" is marked technical

## 1.0.148 · 2026-12-15

**Portfolio: the opportunity's name opens it in Salesforce**

- When the POV has its Salesforce opportunity link, its name on the Portfolio
  (table and cards) is a link (↗) that opens the opportunity in a new tab; the
  rest of the row still opens the POV

## 1.0.147 · 2026-12-15

**Tenant licence and POV dates with their total days; Admin orders the Portfolio's columns**

- Portfolio: the tenant licence's start and end, its total days below, and the
  days left (amber when it ends before the POV or within 14 days, red when it
  expired while the POV runs)
- Portfolio: the POV's start and end with its total days below them; the Days
  column says what is left
- An Admin drags a column's heading to move it; the order is everyone's (each
  person still picks the columns they see), recorded in the audit log, and can
  go back to the default order from Columns
- The mock tenant can carry licence dates, as Checkmarx One does

## 1.0.146 · 2026-12-15

**ACV on every opportunity, in US dollars shown in K**

- ACV is typed on the POV (Edit details, and the new-POV wizard) as 120K,
  $1.2M or 120,000, and kept in dollars
- Portfolio: an ACV column ($120K, $1,250K) that sorts and filters, and each
  group's total ACV in its heading
- The POV's header shows its ACV
- Insights, by closing quarter: the ACV of each quarter and the same weighted
  by each POV's chance of success

## 1.0.145 · 2026-12-15

**Manager's notes on a POV: an action for the SE**

- The SE's manager (or anyone above them, or an Admin) writes a note on the
  POV for the SE to act on, with an optional date
- The SE sees it first on the Overview (and as their main action), marks it
  done with a reply; the manager is told on the bell, and can reopen or remove it
- Open notes are in the SE's end-of-day email, with the link, and count in
  their records-up-to-date score; overdue ones show as late
- The Portfolio shows how many are open under the SE's name
- Every note, reply and change is in the POV's history and the audit log

## 1.0.144 · 2026-12-15

**Insights you can open, SE effectiveness, end-of-day emails with streaks and badges**

- Each POV's score opens line by line: from 50, each thing that moved it, to
  the score; with what to update today and what stands in its way
- "How the score works": every rule, the effectiveness parts and the badges
- SE effectiveness (0-100) from POV progress, meetings, notes, time to closure
  and records up to date; each part explained POV by POV; kept every day
- By closing quarter: POVs, running, expected successes, likely, late
- End-of-day email to each SE: what to update with a direct link and the
  action, or a thank-you with their streak; badges at 2 and 4 weeks, a quarter,
  6 and 9 months and a year. Sent in the supervisor's name, replies to them
- The supervisor gets a daily summary of their SEs, and a weekly one
- Supervisors turn their team's emails on or off; Admins set the time, the
  time zone, the weekly day and anyone else who gets the summaries
- Portfolio: POV start and end on two short lines, and the days left of the
  POV's length in their own column

## 1.0.143 · 2026-12-15

**Audit tab, Portfolio tabs and grouping, closing quarter, kept views**

- Audit in the left menu (audit.view, any role can be given it): every saved
  change field by field, before and after, who made it and through what;
  secrets never shown
- Portfolio: In progress / Planned & on hold / Completed & cancelled tabs;
  a POV past its end date shows red; group by any of stage, closing quarter,
  SE, team, region, health, outlook, end month, APMA, task link; sort by any column
- Closing quarter on every opportunity (this and the next five quarters, as in
  Salesforce), shown on the Portfolio, sortable and groupable
- How a person leaves the Portfolio is kept with them across sign-outs

## 1.0.142 · 2026-12-15

**Portfolio: the SFDC task link under the SE's name**

## 1.0.141 · 2026-12-15

**Cancel POV in the header, revive on new dates, SFDC task link, APMA on the Portfolio, stable redraws**

- A 'Cancel POV' button beside Edit on a running POV (and in the stage list); a cancelled POV offers 'Revive the POV' with new start and end dates, its cancellation kept in its record
- SFDC task link on every POV: asked in the wizard, the details and the revive dialog; required of everyone but an Admin, checked as a Salesforce link, and not cleared but by an Admin; POVs without one show 'Add the SFDC task link'
- Portfolio: an APMA column (Yes / No, filterable)
- Redraws keep every panel that scrolls on its own where it was, so the Portfolio no longer jumps to the top

## 1.0.140 · 2026-12-15

**Developer Assist on the Portfolio; cancel a POV and reopen it**

- Portfolio: a Dev Assist column (developers in 30 days of the seats, fixes in 30 days); seats from the licence
- A POV can be cancelled from its menu or the Tenant menu, with a reason, optionally disconnecting the tenant; it moves to the new stage POV cancelled, counts as closed, and can be reopened

## 1.0.139 · 2026-12-15

**Credits as the tenant shows them, AI Triage results, Developer Assist; POV pages no longer redraw under the reader**

- Credits panel: available of the total, total actions, burn rate and when credits run out; usage by action as the tenant names it (each Fusion model on its own) with counts and shares; top consumers by user
- AI Triage results (confirmed / proposed not exploitable) for the tenant and per project; AI Remediation outcomes
- Developer Assist panel on the Tenant tab: developers of the seats, fixes and real-time detections by scanner
- A POV page is redrawn by a new read only after 15 minutes or on 'New data read · show it'; redraws keep open sections open and the scroll position
- Portfolio Credits cell: available / total, and what 30 days used

## 1.0.138 · 2026-12-15

**Credits: used of the total is the balance; the last 30 days split into Fusion, AI Triage and AI Remediation, for the tenant and each project**

Used of the total is total less available, as the tenant shows it; the 30 days' use by project is shown on its
own, with a note when it is more than the balance shows (credits added or reset). Each project's credits are split
as Checkmarx One charges them: AI Triage 1 a finding, AI Remediation 3 a fix, the rest its Fusion scans'.

## 1.0.137 · 2026-12-15

**Sign-in: the password link on its own line and the join button's words inside it**

## 1.0.136 · 2026-12-14

**Credits used: from what is gone from the total and the projects' use, when the tenant answers "used" as 0**

## 1.0.135 · 2026-12-14

**Decks: the small Checkmarx logo on the DevSecOps slide too, and 30% smaller**

The DevSecOps slide asked for the template's own slide even when there is none, so it carried neither the logo nor
the template's; it now gets the logo like every other slide.

## 1.0.134 · 2026-12-14

**Decks: Checkmarx logo top left of the cover and small at the bottom left of every slide; dark customer logos on a white plate**

The small logo takes the place of the "Checkmarx" name (also the template's own, in its masters and layouts) once a
Checkmarx logo is set in Settings → Branding. A customer logo that is dark, or a picture with its own background,
sits on a white plate so it shows on the dark cover.

## 1.0.133 · 2026-12-14

**Logos may be SVG (made a transparent PNG for the slides); shorter Portfolio column names**

## 1.0.132 · 2026-12-14

**Tenant tab: 30 days by default, 60, 90 or from the beginning; credit projection from the FTR command center in its own column**

The tenant tab reads the scans of the chosen range from the tenant (kept 5 minutes), and its count, sources, engines,
activity, scans, people and projects' last scan follow it. The Portfolio splits POV credits (used / given on the
tenant) from the credit projection read from the FTR command center, which is read again every 2 minutes and when an
opportunity link changes, so a new report there shows on the next load.

## 1.0.131 · 2026-12-14

**Completing a POV: every open criterion gets its evidence or says why it was not completed; the final presentation shows what was achieved (the SE's screenshots, else drawn from the tenant) and what was not**

## 1.0.130 · 2026-12-14

**Portfolio: FTR status and FTR credit projections; the Salesforce opportunity link checked as the FTR command center checks it**

## 1.0.129 · 2026-12-14

**Presentations: the Checkmarx logo (Settings → Branding) and the customer's logo (Customer tab) on every cover, team templates included**

## 1.0.128 · 2026-12-14

**Calendar invites: the POV's meetings as one series invite (accept once, every meeting) or one file per meeting**

## 1.0.127 · 2026-12-14

**Customer tab: people on invites and notes only; deck people customers first; meeting attendees picked**

## 1.0.126 · 2026-12-12

**Portfolio: POVs with evidence waiting for the SE to check and confirm say so**

## 1.0.125 · 2026-12-11

**Success criteria: evidence that is not enough on its own waits for the SE; how each was decided**

- A criterion with a condition (a number, a share, a time, "every", "under", "at least")
  is no longer marked done by the tenant alone: Checkmarx One shows the capability was used,
  not that the condition holds. The evidence is shown, the owner is told once, and Check &
  confirm marks it done with what was checked and what the tenant showed.
- A tenant that also holds work from outside the POV (an earlier opportunity on it, or
  projects made before the POV's setup began) with no repositories in scope: nothing is
  marked done by itself until the plan names the repositories in scope, or the SE confirms.
- Every criterion says how it was decided: by the tenant, SE confirmed (with or without the
  tenant's evidence), SE demo, waiting for you, the API cannot see it, not seen yet.
- Criteria already completed stay as they are.

## 1.0.124 · 2026-12-11

**The website keeps its own look: the Checkmarx design is the deck cover's only**

Undoes the website side of 1.0.122 and 1.0.123: Orbit is the default look again, the sign-in
page is as it was, and the Checkmarx look is no longer offered in Settings. A look saved as
Checkmarx in the meantime reads as the default; nothing saved is changed. The cover slide
keeps the Checkmarx logo, and slides keep the added text.

## 1.0.123 · 2026-12-11

**Cover: the Checkmarx logo as given; text added to any slide from the designer**

- The cover slide (and the sign-in page) carry the Checkmarx X logo exactly as supplied:
  transparent, the slide's own 16:9 shape, laid across the cover under the text.
- Settings → Presentations: "+ Add text" under every slide. The text goes in a box nothing
  else uses (the cover: under the subtitle, 300 characters on 4 lines; other slides: the band
  along the bottom, 240 on 2 lines) at a size that always fits. Slides that come from the
  team's PowerPoint get it written into their own XML. Saved with the template, shown in
  the previews.

## 1.0.122 · 2026-12-11

**The Checkmarx look, from the POV deck's front page**

Sign-in page and the app drawn as the deck's cover: deep aubergine, bold white headings,
orange for the line under a title, section bars and the main action, violet for links
and chips, Aptos, the Checkmarx wordmark at the bottom left. Content and placement are
unchanged. It is the built-in default look (where no default was chosen) and can be picked
in Settings; anyone's own look stays as they chose it.

## 1.0.121 · 2026-12-11

**Slide previews: how to turn them on, on the page**

When previews cannot be drawn, the presentation designer says why and how: LibreOffice
inside the container (not on the server), a container made again from the current image,
the data volume kept, and the check that it works.

## 1.0.120 · 2026-12-11

**Criteria matched to their evidence**

Criteria -> Match to evidence: each criterion tied to a capability gets its 'what is
tested' line ending in what Checkmarx One will show to prove it (or that the SE
confirms it, where the API cannot show it), keeping its own words. Shown side by side;
only the ticked ones change, each recorded in its timeline, the POV history and the
audit log.

## 1.0.119 · 2026-12-11

**Notifications: the bell, and email for those who want it**

The SE of a POV is told when a criterion is proven in the tenant, the POV has had
no scans for three days, its end date is a week or a day away or has passed, or its
API key is about to expire. Each is said once per moment, never for a muted POV.
A bell at the top counts them live and lists them (each opens its POV); Settings ->
Profile adds email (off unless chosen).

## 1.0.118 · 2026-12-11

**The customer evidence pack**

One page for the customer (Results tab): each criterion, how it was proven (read from
Checkmarx One with the scans behind it, a scan from the build, demonstrated, or
confirmed by the SE, each said as what it is), who it was shown to, and its timeline;
the POV's screenshots at the end. No email address appears in it. Downloads are stamped
and recorded in the audit log.

## 1.0.117 · 2026-12-11

**Each criterion keeps its timeline**

When a criterion was planned, started, proven in the tenant, linked to a scan,
demonstrated, confirmed by hand and shown to whom, and by whom: a Timeline in the
criterion. Criteria from before read theirs from the POV history; nothing stored changes.

## 1.0.116 · 2026-12-11

**Completed by hand: say who it was shown to**

When a criterion is confirmed by hand, the dialog asks how it was shown and to whom.
Shown to picks names from the POV's stakeholders and team and the people the
customer's Checkmarx One knows, narrowing as you type; a new name is added as typed.
The names show in the criterion's evidence panel, the POV history, the results page,
the success criteria report and the decks.

## 1.0.115 · 2026-12-11

**Every POV download named with the date and time it was made**

The results deck, the results page, the RW report, the success criteria
report, the evidence check and the results zip now carry the date and time
they were made, as the WIP deck does, in the downloader's own time zone
("Acme - POV results 2026-12-11 16-41-52.pptx"), and are never served from a
cache. The kept final copy is named with the time it was kept, since it is
not made again. The browser sends its time zone with every download.

## 1.0.114 · 2026-12-11

**WIP deck: made new on every download, named with its date and time**

The WIP deck was already built afresh on each click; now nothing can serve an
older copy (no-store on the answer and on the download), and its name says
when it was made, in the downloader's own time zone:
"Acme - POV WIP 2026-12-11 16-41-52.pptx" (UTC when the browser names none).

## 1.0.113 · 2026-12-11

**Bamboo, Travis, CodeBuild, Windsurf, ServiceNow and SSO can be proven**

What could only be "not recorded" before now has a record Kendra reads, and
says how to make it:
- Pipelines that run the CLI (Bamboo, Travis CI, AWS CodeBuild, CircleCI…):
  a scan tag naming the tool (--tags bamboo) proves it, as --agent "Bamboo"
  does through the scan's origin. Each criterion says which to add.
- Link a scan: from the criterion, paste the scan ID from the build (and the
  build link). Kendra reads it from the tenant and checks it finished during
  the POV and came from the CLI, the API or that tool, not another one; the
  criterion is then completed with that scan as its proof.
- Integration accounts: an IAM client or service account named after a tool,
  with when it last connected, and audit events naming it (a key made for it).
- ServiceNow: its Vulnerability Response integration reads Checkmarx One with
  its own OAuth client; that client connecting during the POV proves it.
- Windsurf: listed as a Developer Assist client (also as Codeium).
- Single sign-on: sign-ins through the identity provider (the IAM's login
  events) prove it is used, not only set up.

Each tenant is read again from its whole history once, for the scan tags.

## 1.0.112 · 2026-12-11

**Evidence checked against a live tenant; engines in a goal can be left out**

Read against a large internal tenant, four checks were wrong:
- DAST: an environment counted as finished only with a field the list does
  not have (hasResults; it says hasReport), so no DAST scan ever proved the
  criterion. Finished now means the scan's own status (Finished, Partial).
  Every environment is read, not the first 100, and one never scanned (dated
  1970) no longer counts as scanned.
- DAST for AI: environments of type MCP that finished a scan prove it; it said
  "no record" before.
- Risk Orchestration: GET /api/risks answers per project only (and at most 100
  rows), so the read always failed. It is now read per project for the
  projects scanned last (risks by engine): proven when one project's risks
  come from two engines or more, with the project and the engines named.
- CLI: scans from the Jenkins, Azure DevOps, TeamCity and VS Code plugins,
  which run the CLI underneath, no longer count as CLI scans. CLI variants
  (cli-containers, command line) and CxOneFlow (as a webhook) are recognised.

Wizard, Engines & agents: an engine marked "in a goal" is a button now. A
click leaves it out, with its goal criteria; "None" leaves those out too.

## 1.0.111 · 2026-12-11

**Evidence holds on large tenants; download the evidence check**

On a busy tenant (thousands of scans, hundreds of tool versions) the proof
record filled up before it reached the tools used less often, so Jenkins,
GitHub Actions, the CLI or an IDE could show as not seen although they ran:
- Scan origins are kept per tool, not per version ("Jenkins-Plugin/2.0.13"
  and "python-requests/2.31.0" are "jenkins-plugin" and "python-requests"),
  with room for a thousand tools.
- Every project is kept (up to 5,000, compactly), not the first 400.
- A POV with muted projects is judged on every other project the tenant ever
  scanned, not only the first 500 projects listed; the plan's Repositories in
  scope are matched against every project too.
- Each tenant is read again from its whole history once after the update, so
  criteria already shown as not seen pick up what they missed.

Evidence check: Tenant tab, ••• , "Download the evidence check": what Kendra
read (record, projects, tools with counts and dates, what could not be read),
the scope used and how each criterion was judged. No keys, findings or people.

## 1.0.110 · 2026-12-10

**Portfolio table made readable; POVs can be left out of Insights**

Table view:
- Six columns that fit the screen, each answering one question: the POV (with
  its SE and tenant), when it ends (and the days left or over), its criteria
  (a bar, met / total, must-haves), its tenant (licence end, expired, or a
  connection that fails, by cause), its outlook, and what it needs (health
  with the reason). The single-value columns stay under Columns; a column
  empty in every row is left out.
- Rows grouped by stage (POV running, before the POV, completed or on hold,
  won or lost), each group with its count and how many need you, and folding
  away; within a group the most urgent first, then the soonest to end.
- No filter box under every column: "Filter by column" shows them when
  wanted. No sideways scrolling on a laptop screen. Everyone starts on the new
  layout once; columns chosen after that are kept.

Leave out of Insights (••• on a POV): a test, internal or demo POV stays on
the Portfolio, marked, and counts in no Insights number, roll-up or daily
reading until it is counted again.

## 1.0.109 · 2026-12-10

**Tenants: read continuously, a refused connection named, Refresh with progress**

- Every POV with a tenant is read, not only running ones: running POVs at the
  usual pace, others every 6 hours, so a tenant's connection and licence stay
  known. A failing connection is tried again for as long as it takes: every
  hour for a refused key or a disabled tenant, every 15 minutes when Checkmarx
  One cannot be reached.
- A refused connection says which, from Checkmarx One's own answer: the tenant
  disabled ("Realm not enabled": the key may be fine), the tenant gone, the
  API key refused (revoked, expired, another tenant), or unreachable; since
  when; and the fix, in the POV's to-do (one line, not two) and its health.
- "Read every POV tenant now" reads every tenant you see whatever the stage
  (Refresh skipped completed POVs before), shows its progress, and ends with
  what it found: how many read, criteria newly proven, and each POV with a
  problem, its cause and a link.

## 1.0.108 · 2026-12-10

**Criterion dialog: the evidence in full**

The dialog's evidence is one panel instead of a line: how it stands (proven in
the tenant, demonstrated, confirmed by the SE, partly shown, not recorded),
what was seen, first and latest seen, the scans behind it (the latest and the
first, each with its project, date, origin and a link to it in Checkmarx One),
what is still missing, the API call it was read from, and where to see it in
Checkmarx One. A criterion completed before proofs were kept shows the line it
was completed on, and its proof once today's checks find it.

## 1.0.107 · 2026-12-10

**Success criteria: the POV's own projects, "Confirm it was shown", all 64 checked**

- Only the POV's projects count: those named in its plan's "Repositories in
  scope" (when they exist in the tenant), the muted ones (demos, tests) left
  out. Scans elsewhere in a shared tenant do not prove its criteria. The proof
  record keeps what each project proved for this.
- The proof record is version 2: each tenant's next read takes its whole scan
  history again, once, so every POV is judged on the new checks. Criteria the
  tenant completed before get their proof attached at the next read that
  finds it; no status is changed backwards.
- "Confirm it was shown…" on a criterion the tenant cannot prove (or not yet):
  the SE says how (a Jira ticket created, an SSO sign-in); it is completed as
  confirmed by the SE, with that note in the report, the results page and the
  deck, never as tenant proof. The Criteria tab says how many were proven in
  the tenant, demonstrated, and confirmed by the SE.
- Tests: all 64 capabilities on a tenant shaped like the mapped one, each
  judged as the map judges it (the deliberate differences written down).

## 1.0.106 · 2026-12-10

**Checkmarx people get access by themselves, as in the FTR command center**

Joining with a checkmarx.com address is on unless an Admin turned it off (a
choice already saved is kept). The sign-in page offers it as a button: "New
here? Get access with your @checkmarx.com email". The email link proves the
address; they choose their name, manager and password, and are in as an
Associate, listed on People for review. Arriving from the FTR command center
signs them in with no link.

## 1.0.105 · 2026-12-10

**Opportunity wizard: see, take out and add success criteria at any step**

- A "Success criteria (N)" panel on every step after the first: each criterion
  the POV will get, from its business goals, the engines and integrations
  picked, and the team's own words.
- Any one can be taken out there: a business goal's criterion on its own (the
  goal stays; "Add back" returns it), a pick, or one in their own words; and
  one in the customer's words can be added from any step.
- The server leaves out the goal criteria taken out (new, add and edit), and
  an engine freed that way can be picked on its own.
- Once the customer is named, any step can be opened from the top.

## 1.0.104 · 2026-12-10

**Success criteria: how each was proven, in the POV and in what the customer sees**

- Criteria tab: each row says how it stands with its priority: Proven in the
  tenant, Demonstrated by the SE, Confirmed by the SE; or for one still open,
  seen in the tenant, partly shown, or not recorded by Checkmarx One.
- Results page (each criterion's record), success-criteria report and the
  results deck: "How it was proven" from the proof kept when it completed
  (what, when, where to see it, the API call, the scan), so it stays after the
  tenant ends; one confirmed by a person says so, never as tenant proof.

## 1.0.103 · 2026-12-10

**Success criteria: the missing flows from the second capability map**

- AI coding agents and IDEs: developers using Developer Assist from each
  client (GET /api/contributors/insights_details): Claude Code, Kiro, Cursor,
  VS Code, Visual Studio are proven by it; a client listed with nobody
  counted (Copilot, Eclipse) is partial. Windsurf stays unseen.
- Risk Orchestration: also proven by DAST correlation runs, from paid AI
  actions by kind (GET /api/credits/consumption/by-action, 90 days), which
  also backs Triage and Remediation Assist.
- LLM Scanner: AI models found in the code are partial, with their risk
  review confirmed by the SE.
- Skills Scanner: proven by skills found, saying Checkmarx One does not
  risk-score them yet.
- SBOM: says plainly that an SBOM exported from a scan leaves no trace, so it
  is confirmed by hand; SBOMs generated as reports are proven.

## 1.0.102 · 2026-12-10

**Success criteria proven from what Checkmarx One records (first part of the capability map)**

From the live tenant map (64 capabilities: 38 provable, 16 partly, 10 not):
- Each scan keeps which engines finished (and their times), whether SAST was
  incremental, and Fusion vs LLM-based SAST from its own settings
  (fusionEnabled / pansophiaEnabled).
- New reads, hourly: the audit log (reports and SBOMs generated, API keys,
  roles, triage changes, the MCP's actions), Developer Assist and AI Triage /
  Remediation analytics, the AI inventory by type, Secret Detection and
  Repository Health findings, code-host organizations, presets in use, DAST
  environments by kind, policies' last violation.
- A check per capability (src/evidence.js): proven, partial (set up only, or
  used more than a month before the POV), none (what is missing), or unseen
  (the API cannot show it: the SE confirms it).
- A criterion the tenant completes keeps its proof: when, the line for the
  customer, the scan behind it, the API call, where to see it.
- The criterion dialog shows it, and for one still open what is missing.

## 1.0.101 · 2026-12-10

**POV panel over the page, not beside it**

Opening a POV from the Portfolio or Insights slides its panel over the page,
which keeps its full size and columns, behind a dimmed backdrop. Clicking the
backdrop, Close or Esc closes it.

## 1.0.100 · 2026-12-09

**Version log: every release back, with the right numbers**

The last version log was written from a partial copy of the history, so it
numbered 1.0.99 as 1.0.51 and left out older releases. It is written again
from the whole history.

## 1.0.99 · 2026-12-09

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

## 1.0.98 · 2026-11-30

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

## 1.0.97 · 2026-11-28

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

## 1.0.96 · 2026-11-27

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

## 1.0.95 · 2026-11-27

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

## 1.0.94 · 2026-11-27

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

## 1.0.93 · 2026-11-27

**Customer tab: the POV team in the stakeholder list**

- The opportunity's SE is always listed first, as the POV team's Opportunity SE.
  Change opens the owner choice for those who may reassign.
- Add AM and Add SE: pick someone from Kendra (name and email filled in) or
  type them. They are listed as the POV team and copied on POV emails.
- The deck cover lists the account manager and every SE.

## 1.0.92 · 2026-11-27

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

## 1.0.91 · 2026-11-26

**Presentation templates: Kendra standard and Classic built in; Chakra and Version Kendra go**

They were only other slide orders of a team's own template, which the
designer arranges as wanted. A POV or team that had one set takes the
organisation's default. The built-ins no longer borrow a team's PowerPoint.

## 1.0.90 · 2026-11-26

**Container image: LibreOffice starts (slide previews)**

Alpine's LibreOffice Impress will not start at all without libreoffice-writer:
it aborts with a RuntimeException, so the designer said "Previews need
LibreOffice". The image now installs libreoffice-writer too. The build also
runs soffice and pdftoppm once, so an image whose LibreOffice cannot start is
never published.

## 1.0.89 · 2026-11-26

**Slide previews: LibreOffice is looked for again when the first check fails**

A fresh container's first LibreOffice start can be slow. A failed check is now
retried after two minutes (with a longer wait), instead of being kept until the
next restart.

## 1.0.88 · 2026-11-26

**Presentation designer: arrows under each slide; covers keep the team's artwork**

- Each slide in the designer has a clear ◀ position ▶ bar under its picture.
  The arrows also move a slide between the main deck and the appendix.
- Drag and drop works: the picture is the handle, with move effects set.
- The built-in Chakra and Version Kendra templates are drawn in the team's
  PowerPoint (the organisation's template, else the latest uploaded).
  Their cover keeps its artwork instead of Kendra's plain dark design.
- A template cover with no example logo still names the customer.

## 1.0.87 · 2026-11-26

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

## 1.0.86 · 2026-11-26

**Aptos in every presentation and report**

Kendra's own deck designs (Kendra standard, Classic, Version Kendra, Chakra) and the results
page and success-criteria report use Aptos (Aptos Display for headings), the font of the
team's template and of current Microsoft 365, instead of Arial. Decks in the team's template
keep the template's own theme fonts.

## 1.0.85 · 2026-11-26

**Team template: its design, Kendra's content**

The template gives the design: its masters and layouts, its cover (filled with the POV's
customer, people and date), its dividers (Appendix, Screenshots), its toolchain and
environment slides, its screenshot and closing slides, its logo and branding. The content
slides and their order are Kendra's own again (AppSec for the Age of AI, CheckmarxOne with
every current component, the plan with every meeting, the test plan per goal, the overview
with its at-a-glance panel, the APMA chart, the full toolchain and environment, the meeting
notes), drawn on the template's layouts in its fonts. A team design given the template's
own order since 1.0.83 goes back to Kendra's; an order someone chose stays.

## 1.0.84 · 2026-11-25

**The team template's deck in fewer slides**

- Test plan: up to six criteria on the template's own goal slide, shared evenly between
  pages (never a last page of one); the table keeps the template's height, its rows shorter
  and their text a little smaller when there are more than in the example.
- Meeting notes: short meetings share the template's notes slide (about 16 lines a slide),
  each under its date and name; a meeting alone keeps the template's three headings.
- The cover, the dividers, the closing slides, the logo and branding stay the template's
  own, untouched.

## 1.0.83 · 2026-11-25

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

## 1.0.82 · 2026-11-25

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

## 1.0.81 · 2026-11-25

**Settings like the FTR command center: Updates and HTTPS**

- Updates: Update & recovery as three cards (running, latest published, auto-update), the
  installation marked Not marked / Staging / Production with a switch, software integrity,
  then the actions; saved as you change them.
- HTTPS & network: how the server is reached and the certificate it presents (whom for,
  issuer, valid until, names); an Admin uploads a certificate and its key (PEM, checked that
  they belong together and are in date), used at once without a restart, or goes back to the
  self-signed one.
- Tables and older panels in Settings take the same headings.

## 1.0.80 · 2026-11-25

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

## 1.0.79 · 2026-11-25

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

## 1.0.78 · 2026-11-25

**Portfolio, sleek: quiet rows under column heads, one colour for what needs attention**

- The list has column heads (customer, stage, criteria, dates, what is going on, outlook);
  rows are shorter, so a dozen POVs fit on one screen.
- Colour only where it matters: a small dot and red text for what needs you; warnings in
  plain text; criteria as a thin progress bar; the outlook score as a soft pill.
- The three counts at the top are compact pills; nothing runs past the window's width.

## 1.0.77 · 2026-11-25

**Staging and production, as in the FTR command center**

- Settings > Update & recovery: mark the installation Staging (takes candidate releases too,
  to try them first) or Production (only promoted releases); unmarked behaves as before. A
  Staging installation shows it in the menu.
- release.yml: with "releaseChannel": "candidate" in package.json a push to main publishes
  a pre-release (no image latest); Run workflow with promote: <tag> makes it the full release
  and the image's latest.

## 1.0.76 · 2026-11-25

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

## 1.0.75 · 2026-11-25

**Close dates, light by default, and a cleaner Results tab**

- Salesforce close date: from the latest Salesforce report, else typed on the POV (Edit
  details). A Close date column on the Portfolio (days to go; amber when the POV ends after it
  or it has passed); Insights lists the deals closing in 30 days beside the POVs ending; the
  gap checks use it whichever way it came.
- Light is the default look (an organisation on the old dark default moves once); Admins can
  use one look and mode for everyone (Settings > Organisation).
- Results: the four documents one line each (when, what, actions), the design picker once,
  and what goes into the decks (plan, APMA, screenshots) beside them.

## 1.0.74 · 2026-11-25

**Portfolio: the tenant's licence start and end dates**

Read from the access token's ast-license claim (activation and expiration dates) with every
tenant read. Two new Portfolio columns, Tenant start and Tenant end, with the days left; amber
within 14 days or when the licence ends before the POV does. The POV's own dates are now
POV start and POV end. New default columns also appear for people who chose their columns.

## 1.0.73 · 2026-11-25

**Linked sign-in: no temporary-password prompt for someone the FTR command center vouched for**

As with single sign-on, a person signed in through the linked app is not asked to replace
a temporary password they may not know.

## 1.0.72 · 2026-11-25

**Linked apps: one sign-in for Kendra and the FTR Credits Command Center**

The menu has an FTR command center item that opens it already signed in, and the
sign-in screen first asks the FTR command center (once) so someone signed in there
arrives signed in here. Each hop carries a pass signed with a shared key (HMAC-SHA256),
for one app, good for a minute and used once; nobody is created by it. Admins set the
address and the key (sealed, shown once) in Settings > Linked apps.

## 1.0.71 · 2026-11-25

**Insights says what it is: Kendra's score of each POV's chance of success, not a sales forecast**

- "Commit / Best case / Pipeline" (sales-forecast words, misleading here) are now "Likely to succeed / At risk /
  Unlikely", "Expected wins" is "Expected successes", and the panel is "Where the POVs are heading".
- The page says how the score is made and that it is not a sales forecast.
- Amounts appear only when a Salesforce report has been imported by hand, and every one says so: "Amount at stake,
  from the report imported <date>"; "Amount (report)" in the roll-up. Kendra does not read Salesforce; with no report
  imported, no amount is shown anywhere.

## 1.0.70 · 2026-11-24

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

## 1.0.69 · 2026-11-24

**The Kendra logo: menu, sign-in, About, and the browser tab icon, with what the name means**

The round lion mark, cropped to its circle, replaces the old mark in the menu and on the sign-in screen, and is the
browser tab icon (favicon.ico, 32 and 64 px, 192 px, and the phone home-screen icon). Hovering the mark says what
the name means: Kendra (केन्द्र, Sanskrit for "centre"): the centre for the best solution engineers to manage the
growth. About shows it too.

## 1.0.68 · 2026-11-24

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

## 1.0.67 · 2026-11-24

**Portfolio table view for admins; points of contact picked from the tenant's people**

- Portfolio: a Table view next to the List (the default for everyone but associates, or as set in Settings ->
  Profile): a heading on every column, sorted by a click, a filter under each heading (a choice, text, or a
  number like >5, <10, =0), columns to show or hide (SE, manager, region, stage, dates, days left, criteria,
  must-haves, tenant, scans, findings, users, credits, AI time saved, outlook, health, what is going on, next task,
  Salesforce stage and amount, last note), and Export CSV of exactly what is shown. Rows open the POV.
- POV -> Customer -> Stakeholders: "Add from Checkmarx One" lists the people the tenant knows (its IAM and who
  scanned), most recently active first, to tick with their POV role and side (internal when they share the SE's
  email domain); those already on the POV are shown and kept.

## 1.0.66 · 2026-11-24

**Renamed Kendra**

Everything people see says Kendra: the app, its pages and emails, the decks and reports, the docs. The default
presentation template is "Kendra standard" (next to "Version Kendra"). An organisation name saved as the old product
name reads as Kendra. Kept on purpose so running servers carry on: the release file the updater fetches, the
installed-files manifest, the data folder, cookies, and the old request header (still accepted next to the new one);
the first Admin's sign-in stays admin@meridian.local.

## 1.0.65 · 2026-11-24

**Evidence from Checkmarx One in the appendix; repositories and DAST/API targets in the plan**

- "Evidence from Checkmarx One" (appendix, its own divider): what the portal's pages show, drawn from the tenant's
  numbers instead of photographed: integrations in use (where scans came from, developers by tool, repositories by
  host, feedback apps), triage (findings by state, share triaged, AI actions, custom states), supply chain and
  governance (open findings by severity, malicious packages, policies and violations, SSO, groups, applications),
  and scan activity (completed scans per day by engine). Each slide only when there is something to show, each
  stamped with when Checkmarx One said it. In the results appendix of every built-in template, and Chakra's WIP.
- Plan dialog, Environment: repositories in scope, and DAST and API targets (shown by the RW report).

## 1.0.64 · 2026-11-24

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

## 1.0.63 · 2026-11-24

**Status centred in its cell, across and down, with its column header**

In every criteria table: the Meridian, Version Kendra and Classic decks, the results page and the success-criteria
report. Classic's criteria table now uses the same colours (planned yellow, in progress amber).

## 1.0.62 · 2026-11-24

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

## 1.0.61 · 2026-11-24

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

## 1.0.60 · 2026-11-24

**Admins edit the business goals and success criteria in Meridian; criteria carry milestone and tracker references**

- Settings -> Capabilities: "Edit the business goals and success criteria" (Admins only): every goal (title,
  statement, value driver, success measures) and its criteria (criterion, test item, benefit, the capability that
  proves it), added, changed or removed. The bank in force (SEAL library, import or built-in) is copied once, then
  edited; whichever is newer wins, so importing the SEAL files again replaces the edits. Every change is audited.
- A POV's criterion form now has Test item, Benefit, Milestone and the customer's tracker references.
- A new meeting type: Approval gate.

## 1.0.59 · 2026-11-24

**LLM Scanner recognised as the aisc engine; MCP and Skills Scanners marked as not released yet**

- The LLM Scanner runs inside AI Supply Chain: a scan that ran aisc proves it.
- Saved catalogues now take engine names added to built-in rules since they were saved.
- MCP Scanner and Skills Scanner: their rules stay, with a note that they are not released yet.

## 1.0.58 · 2026-11-24

**SBOM evidence made from the tenant; AI Inventory read from it**

- POV page, Tenant: "Download an SBOM" (CycloneDX or SPDX) makes one from the newest completed SCA scan the way the
  SCA results page exports it (POST /api/sca/export/requests, wait, download). The file is the SBOM criterion's
  evidence; the export is written to the audit trail.
- AI Inventory: AI assets listed in GET /api/ai-sc/global-inventory/results prove the criterion; "aisc" is confirmed
  as the engine's name.

## 1.0.57 · 2026-11-24

**Developers by tool, Checkmarx MCP, scheduled scans read from the tenant**

- GET /api/contributors/insights: developers counted per tool they use Checkmarx from (VS Code, JetBrains, Cursor,
  Claude, Copilot, Kiro, CLI…) now prove the IDE, coding-agent and CLI criteria ("19 developers use Checkmarx from
  Cursor"). Versions folded; an exact name wins over a partial one.
- Checkmarx MCP: risks found through it (origin "security-mcp" in GET /api/risks) count, not only scans.
- Scheduled scans: a new criterion, from active schedules in GET /api/projects/schedules.

## 1.0.56 · 2026-11-24

**Malicious Packages read from the tenant: supply chain risks on each project's latest SCA scan**

As the SCA results page asks for them (POST /api/sca/graphql/graphql, supplyChainRisksByScanId), for up to 20 of the
latest scans, hourly. The criterion says how many projects were checked and how many malicious or suspicious
packages were found. Counts only.

## 1.0.55 · 2026-11-24

**Manual triage proven from the tenant: findings moved to Confirmed, Urgent or Not exploitable**

The state counters of every project's latest scan (GET /api/scan-summary), already read, now prove the triage
criterion: findings a person moved to Confirmed, Urgent or Not exploitable. AI triage's proposals do not count.

## 1.0.54 · 2026-11-24

**SSO, LDAP, groups, custom triage states and presets read from the tenant**

From browser recordings of the Identity & Access pages: identity providers and LDAP directories through the IAM's
Keycloak admin API (where the key may read it), groups from GET /api/access-management/groups, the customer's own
triage states (GET /api/custom-states) and SAST presets (GET /api/queries/presets, built-in ones have small ids).
Kinds and counts only.

## 1.0.53 · 2026-11-24

**Feedback apps read from the tenant: Jira, Azure Boards, ServiceNow, email, Slack, Teams**

From a browser recording of the Feedback Apps pages: GET /api/feedback-app/v2/apps (the apps and their kind) and
/v3/profiles (appsIds to projectsIds), so a criterion says "A Jira feedback app is set up, used by 3 projects".
Counts only, no app or profile names. The kind is read from whichever type field the release uses, as the recording
kept no response bodies to confirm it. Saved catalogues pick up the new explanations.

## 1.0.52 · 2026-11-24

**Policy Management read from the tenant: policies applied to projects, break build, violations**

From a browser recording of the Policy Management pages: GET /api/policy_management_service_uri/policies/v3 (the
policies made, not the default one) and .../incidents/total (violations). Counts only. The list is read whatever its
wrapper, as the recording kept no response bodies to confirm it.

## 1.0.51 · 2026-11-24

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

## 1.0.50 · 2026-11-24

**Housekeeping like MZ: verified installs, a rotating server log, a weekly restore drill, clock and session-expiry warnings**

- An installed version keeps a SHA-256 manifest of its files; the launcher checks it before starting and falls back to
  the image's own version when anything changed (recorded as an 'integrity' event).
- Errors (500s, watchdog corrections, crashes) go to data/logs/server.log, rotated at 10 MB, three kept; the
  troubleshooting report carries its last lines.
- Every week the newest backup is restored into a scratch folder and read back (POST /system/drill runs it now);
  Settings -> System shows when it last passed.
- The server's clock is compared with GitHub's; more than five minutes off is a warning.
- The browser peeks at the session without renewing it and shows "Stay signed in" five minutes before it ends.

## 1.0.49 · 2026-11-24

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

## 1.0.48 · 2026-11-24

**Team decks: the Classic platform slide after the cover; every product on the components slide**

- The Classic deck's first slide (AppSec for the Age of AI-Generated Risk) now opens the team decks too
- CheckmarxOne components is drawn in the template's language with every product of the catalogue in its section
  (Fusion SAST, LAST, SBOM, the AI supply chain scanners, DAST for AI, Checkmarx MCP and policy management
  included): each a chip of known size, so the highlight always fits; activated in orange, met with a tick
- The plan slide's customer and champion take the template's orange

## 1.0.47 · 2026-11-24

**Final report on the team template's own slides**

The main deck is the template, slide for slide, filled with the POV: the cover (the customer's name sized to one
line, who prepared it, when), the toolchain and platform slides with this POV's items boxed (each box measured from
the item's own icon and the width of its words), plan and timeline (the goals, the real launch, check-in and wrap-up
dates, the champion), the environment details (people and POV roles, dates, duration, solutions, tenant, the
integrations), and the test plan per business goal (the goal's number and statement; criteria with the result
under each, test item, benefit; six rows a page, cloned from the template's own row). Filled cells take the
template's style and run left to right. Everything Meridian adds goes to the appendix.

## 1.0.46 · 2026-11-24

**Final report in the team template: crisp story, evidence in the appendix, the template's own slides**

- Business-goal tables use the template's columns everywhere: Criteria, Test item, Benefit, Result
- The results deck tells a short story: your challenges answered (their words against what was proven, and the
  value), results at a glance, the platform, one slide per business goal, proof to rollout, next steps; the detail
  goes to the appendix: toolchain, APMA, how we got here, the tenant, environment, evidence for every criterion
  (what proved it, the proving scans, when confirmed) and the meeting notes
- When the template has its own toolchain or platform-components slide, that slide is used as designed and this
  POV's tools and engines are boxed in orange (found through the layout's groups; the template's example boxes go)
- Ordinary slides take the template's cleanest layout, never one that draws a diagram, table labels or dividers

## 1.0.45 · 2026-11-24

**Platform slide: auto-aligned, no gaps, one straight header line**

In the deck and the results page alike: every column's items stack from the top with one spacing for all three
columns, so rows line up across the slide and an engine not in the POV leaves no hole; the three headers and their
rules sit on one line; sparkles and status marks run inline with their titles instead of being placed at a guessed
text width (PowerPoint measures text differently); a title without a line under it is centred on its icon.

## 1.0.44 · 2026-11-24

**Decks as PowerPoint draws them**

Checked slide by slide in PowerPoint: the platform slide no longer brings its own footer band and page number into
the team decks (the template's footer shows), the Classic deck's small headings are spaced as intended (PowerPoint
draws letter spacing far wider than LibreOffice), and its success-criteria pages hold 10 rows so the last never
touches the footer.

## 1.0.43 · 2026-11-24

**scripts/sample-decks.mjs: the three decks for a made-up POV, to check in PowerPoint**

## 1.0.42 · 2026-11-24

**A script to see decks exactly as PowerPoint draws them**

## 1.0.41 · 2026-11-24

**Troubleshooting report, crash history, a cap on live-update streams**

Settings → System downloads one report with the health checks, the version history (launcher crashes included),
corrections, repairs, recent server errors, memory, disk and sign-ins, never a secret. A person's live-update
streams are capped, so a browser stuck reconnecting cannot use up the server.

## 1.0.40 · 2026-11-24

**Backups: link what never changes, back up on every stop, restore at the next start**

Sealed audit days, demo videos and final results are linked into each backup with their checksum carried over,
so videos are not copied or read again every 6 hours. A backup is taken on every update, restart and watchdog
restart. A restore is staged and put in place at the next start, before any record is read, instead of under a
running server.

## 1.0.39 · 2026-11-24

**Hands-off running, after CxMissionZero**

- One server per data folder: a second copy on the same data refuses to start (a dead one's lock is taken over)
- Start-up checks: half-saved files from a crash are cleared, low disk space is said loudly
- /healthz reads and writes the data, and says 'restarting' while draining
- The Admins are emailed when a health check is bad twice in a row, when it works again, and when the server fixed
  something by itself (at most every 6 hours)
- The HTTPS certificate's expiry is checked (warn at 30 days, bad at 7)
- A release that needs a newer Node.js is not installed, and says to update the image
- A new version is on trial for 2 minutes after it first answers: a crash in that time rolls it back; the
  'crashing on every start' rollback only applies to versions installed in the last day
- Email settings that do not work never replace ones that did: the last working ones are put back, and said so

## 1.0.38 · 2026-11-24

**A changed encryption key never wipes the data**

The key's fingerprint is kept with the data; a start with another key (CC_SECRET missing or changed, a lost
secret.key) stops with exit 78 and says how to fix it, instead of starting empty with a new Admin. Accounts, POVs
and settings that cannot be read or repaired stop the start the same way, never becoming empty lists. The launcher
waits and retries on exit 78 and never rolls back for it.

## 1.0.37 · 2026-11-24

**No more silent sign-outs**

- Sign-ins are kept (encrypted) and survive restarts, updates and crashes; idle expiry slides with use, with a
  30-day cap; sign-out, removal and a password change still end sessions (a password change keeps the current one)
- The cookie lasts as long as the sign-in can; the server decides when it ends
- Restarts drain: new requests get 'restarting, retry in 3 s', requests under way finish, sign-ins and the audit
  queue are saved first (updates, restores, the watchdog, Restart server, stop and crash)
- The browser waits out a restart (up to 45 s, with a notice) instead of failing
- A session that ends opens a sign-in box over the page: nothing on screen is lost and the request goes on
- Typed values in forms are kept as drafts until saved and put back after a reload

## 1.0.36 · 2026-11-24

**Publish to SharePoint; Mindtickle design**

An Admin connects the Microsoft app registration (Graph, client credentials, secret sealed) and tests it with a site
link; SEs publish the WIP deck, the results presentation and the results page into the POV's SharePoint site in
one click, dated, recorded in the POV's history and the audit trail. docs/integrations.md has the set-up and the
proposed Mindtickle flows.

## 1.0.35 · 2026-11-24

**AI & value tab on each POV**

What the AI actions saved (hours and their worth, triaged and fixed), the tenant's credits and the POV's pool, the
backlog AI could clear and whether the credits cover it, a run planned with its cost before it is confirmed, the
runs from Meridian, and the value rates per POV. The portfolio line shows the hours AI saved across running POVs;
the team-style results deck shows them on its answer slide.

## 1.0.34 · 2026-11-24

**Results presentation: Classic, or the team template**

The current results deck is Classic. The new Team template tells the results in the WIP deck's design, poured into
the uploaded template: the answer first, the platform, the toolchain, the APMA plan, how we got here, results by
business goal, what the tenant showed, from proof to rollout, next steps. Chosen per POV on the Results tab, with
an organisation default in Settings.

## 1.0.33 · 2026-11-24

**Success criteria count everything the tenant ever proved, not only the last 7 days**

Each POV keeps a proof record: every engine, scan type and scan origin seen in a completed scan, with when it was
first and last seen and the scans that show it. The first read of a tenant takes its whole scan history, later reads
only what is new since the last (a day of overlap), so the record stays complete even after downtime. Criteria,
their evidence ("since 4 Nov"), the proving scans in the results and the integration flow use it; the dashboards'
7-day figures are unchanged. A POV moved to another tenant starts a new record.

## 1.0.32 · 2026-11-24

**Fix: the server could not start the day after audit records were written**

The audit trail read its own state before setting it while carrying the chain on from an earlier day, so every
start failed. The launcher now also rolls a version back by itself when it dies within a minute of starting three
times in a row, so a version that cannot start never keeps the server down.

## 1.0.31 · 2026-11-24

**WIP deck: polished slides**

- Executive overview: the letter beside an at-a-glance card (goals, platform, dates, contact)
- DevSecOps: the lifecycle as a pipeline, tools in use as filled pills first
- APMA: dark radar chart, today vs desired bars, numbered first steps
- Plan: meetings spread along the timeline, planned ones dashed, status pills
- Environment and test plan: readable type, zebra rows, rows sized to their text
- Meeting notes: what we did beside the next steps, inside the template's panel

## 1.0.30 · 2026-11-24

**WIP deck: names come from the account only**

- Names in an APMA report (the company, the person interviewed) are never kept or shown; a report that looks like another company's is flagged on upload
- Decks made in the team's template carry none of its revision history, authors or document properties

## 1.0.29 · 2026-11-24

**POV WIP deck in the team's template, the APMA report read from its PDF, toolchain and POV plan in the wizard**

- WIP deck: cover, executive overview letter, platform, DevSecOps toolchain, APMA radar and first steps, plan and timeline (meetings completed or planned), environment and people, test plan per business goal, meeting notes
- An Admin uploads the team's WIP template (.pptx): its masters, layouts and closing slide are kept, kept encrypted
- APMA report (optional): scores, interviewee and recommendations read from the PDF with Node alone; the PDF is kept encrypted
- Wizard: Toolchain step (IDE, SCM, AI, feedback, CI/CD, registry, with access needed) and POV plan step (meetings, objectives, out of scope, account manager, APMA)
- POV page: WIP deck panel, plan and toolchain editor, meeting notes and status on sessions, POV role on stakeholders
- New opportunities open on their POV page after the wizard closes

## 1.0.28 · 2026-11-24

**First call and business goals in the wizard, goal and expansion slides, SEAL library import**

- Wizard: a First call step (date, attendees with their role, concerns, toolchain chips, languages, size, timeline, next step) and a Business goals step with the talk track for each goal
- Report and deck: business goals overview, a slide per goal (criterion, test, benefit, status, measures), expansion (proven work, scale, next on the platform)
- Capabilities page: import the SEAL Markdown references and a criteria bank; the library is stored encrypted and never in the repository
- Customer tab: What to say, from the value messages behind the POV's goals

## 1.0.27 · 2026-11-24

**A complete audit trail, and an Audit page for Admins, VPs and leaders**

Every change, in words (settings, people, roles, templates, every change to
an opportunity, criteria completed by themselves, Salesforce, emails,
updates), and every API request, reads included (who, when, address,
device, what, which POV, status and time). Sign-ins and failed ones are
recorded with the address tried, never the password.

- Two streams under <data>/audit: changes (kept for good) and access (kept
  CC_ACCESS_DAYS, 730 by default). Each record carries the SHA-256 of the
  one before, so a removed, changed or reordered record breaks the chain;
  records are encrypted with the data key. A finished day is sealed into
  one compressed encrypted file that backups hard-link, not copy. The
  chain carries on after a restart and after the console password reset.
- The old audit.json (which kept only the last 10,000 entries) is brought
  into the trail once, in order.
- Audit page (permission audit.view: Admins, VPs, leaders by default):
  changes or every request, search, filters (who, dates, changes only,
  refused or failed only), paging back, each record in full with its
  fingerprints, the chain's integrity, and CSV export (itself recorded).
  Each person sees what they and the people below them did, and what
  happened on POVs they can see; Admins see everything.
- A failed write to the trail is reported, never fatal.

Editing after creation:
- Edit sits beside the customer's name (it was only in the ••• menu), and
  the deal size can be changed with the rest of the details.
- People can set their own sales region in their profile.
- A sheet opened right after another closed (••• → Edit details) can no
  longer be closed by the first one's Back step, which Safari could
  deliver late.

## 1.0.26 · 2026-11-18

**Reset a password from the server console**

node src/reset-password.js <email> (podman exec -it meridian …) gives a
one-time password the person replaces at their next sign-in, switches the
account back on, and records it in the audit log. With no address it lists
the people. A restart afterwards makes the server take it and signs the
person out everywhere. For when nobody, the Admin included, can sign in.

## 1.0.25 · 2026-11-17

**A usable interface: phones, Safari, fewer numbers and forms, the next step for you**

Foundation (meridian.css, loaded after every look):
- Safari: -webkit-backdrop-filter everywhere (panels were see-through), dvh
  instead of vh, a custom select arrow, search fields, no iOS zoom (16 px
  inputs on phones), viewport-fit=cover with safe areas.
- Phones: a bottom tab bar (Portfolio, Insights, New, Teams, More) instead
  of the hamburger; forms are full-height sheets, questions rise from the
  bottom; 44 px targets; one column; any table becomes cards.
- Orbit keeps its look with solid panels and hairlines, no glow; nothing
  animates under reduced motion.
- No browser pop-ups: the app's own ask() dialog, red with focus on Cancel
  for destructive steps. The phone's Back button closes the open sheet;
  focus returns to what opened it.

Portfolio: one line of status, three numbers that filter (need you, end
within 7 days, likely to win), a search plus one Filters sheet, and one
list where each row says in a sentence what is going on; won and lost
fold away; the activity feed and fifteen figures are gone.

POV page:
- A header with one next-step button (add criteria, connect the tenant,
  complete the POV, record the result, share), the stage as one selector,
  and six tabs instead of nine.
- The overview is a To do list from the gaps, each with the button that
  fixes it. The customer summary writes itself and saves as you type, and
  tasks can be added inline.
- Criteria are one line each with a To do / Done filter; a tap opens the
  criterion's sheet (status, evidence, demo, notes).
- Tenant: four numbers, actions in one menu, long lists folded.
- The email composer appears once you pick what to send.

New opportunity: the customer, where it stands (three buttons) and the
Salesforce link; the rest folds away, with dates defaulting to four weeks.
Connecting a tenant to a deal in discovery or technical sessions moves it
to POV running by itself.

Capabilities: one line each with a search. Insights: one roll-up with a
switch, not four tables. Settings: four looks shown, the rest folded.

On a phone: Capabilities 28,469 → 6,526 px, Tenant 19,342 → 2,045,
Criteria 17,534 → 1,689, Insights 4,681 → 2,110; nothing scrolls
sideways on any screen.

## 1.0.24 · 2026-11-17

**Success criteria as a wizard, with templates; criteria the tenant proves complete themselves**

Wizard (new opportunity, and adding criteria to one):
- Steps: Opportunity, Start from, Engines & agents, Integrations, Review.
- Pick one or more templates and their criteria are chosen. Each capability
  is one chip, clicked through must have, nice to have and left out, with
  All / None per group. Criteria in the customer's own words, the API key,
  and saving the set as a template are on the review step.

Templates:
- Seven built in: Core AppSec, AI-powered AppSec, Software supply chain,
  AI supply chain, Developer workflow, Enterprise governance, Full platform.
- Admins, VPs, leaders and team leads (new permission templates.manage)
  make templates for their team; VPs and leaders can share with everyone.
  Templates can be edited, copied and removed; an Admin can hide a built-in
  one. Uses are counted.
- Managed on the Capabilities page. A permission added after the roles were
  saved follows the default until an Admin decides.

Auto-completion:
- Each tenant read marks a criterion Completed successfully when the tenant
  proves it (engines in completed scans, Fusion or LAST scans, scan origins,
  repository hosts, AI actions; never just a keyword in the notes), with the
  evidence kept and logged.
- A status set by a person is never changed again by Meridian.

## 1.0.23 · 2026-11-17

**Send plain http on the HTTPS port to https**

An address typed without https:// (172.35.0.128:8443) got an empty response.
The port now answers both: a TLS handshake goes to HTTPS, and anything else
gets a redirect to the https address of the same page.

## 1.0.22 · 2026-11-17

**Stop cleanly within seconds when Podman or Docker asks**

Open live-update streams kept the server waiting on stop, so the container
was killed after 10 seconds. The server now closes open connections and
exits within 3 seconds, and the launcher gives it 7 at most.

## 1.0.21 · 2026-11-17

**HTTPS served by Meridian itself: self-signed by default, your certificate when given**

- HTTPS is on in the container image, on port 8443. It uses TLS_CERT_FILE +
  TLS_KEY_FILE (or TLS_PFX_FILE) when given, else a self-signed ECDSA
  certificate made with node:crypto (no openssl) for TLS_HOSTNAMES,
  localhost and the machine, kept in <data>/tls and renewed before expiry.
- TLS 1.2 or newer. Cookies are always Secure over HTTPS, and HSTS is sent
  with a real certificate. A renewed certificate is picked up without a
  restart.
- The launcher's start check and the container health check speak HTTPS,
  so updates and rollbacks keep working.

Adapted from the FTR command center's TLS module.

## 1.0.20 · 2026-11-17

**Auto-update like the FTR command center: every push to main is installed by itself**

- Every push to main is tested and published as a release. The version is
  generated (major.minor from package.json, the commit count as the patch),
  so nobody bumps it by hand. A v* tag still publishes an exact version.
- Servers check every 15 minutes and install a new release as soon as they
  find it: checksum verified, checked backup first, restart, and automatic
  rollback if it does not start. Auto-update is on by default (older
  hour-based choices move to this).
- A version that failed here is never auto-installed again. Going back by
  hand holds that version back until a newer one comes.
- Private repository: CC_UPDATE_TOKEN or CC_UPDATE_TOKEN_FILE, a read-only
  token. Assets download through the API, redirects are followed by hand,
  and the token goes to api.github.com only, never to a download host.
  The rate-limit and private-repository errors say how to fix them.
- Settings → System & backups: on/off and how often it checks, plus what is
  held back. A health check flags updates that cannot be seen.

## 1.0.19 · 2026-11-16

**Salesforce without its API: report drop-in, report mailbox, Email to Salesforce**

In:
- Drop a Salesforce opportunities report (.xlsx or .csv) on the Portfolio.
  Rows match POVs by the Opportunity ID in their Salesforce link (15 or 18
  characters), or by name and account. Stage, amount, close date,
  probability, next step and owner show beside each POV, with changes in
  its history. A narrower report keeps fields an earlier one brought in.
- Or subscribe a mailbox to the report: Meridian reads it over IMAP, only
  from allowed sender domains, from the attachment or the table in the
  email, and files the message away.
- Insights show the pipeline in POV weighted by outlook, and gaps where
  Salesforce and the POV disagree.

Out:
- Each person's Email to Salesforce address, stored encrypted and shown
  masked. It is copied on POV emails, and tasks, notes, the POV status,
  stage changes and the POV result are sent as activities.

Also: nodemailer 10 (fixes known advisories); README updated.

## 1.0.18 · 2026-11-16

**Rename to Meridian**

The product is Meridian: one line of sight on every POV, the technical value it
proves and the revenue it moves. New mark (a globe with its meridian), the main
view is the Portfolio, and the image, compose service, release bundle and first
Admin use the new name. The updater still accepts the old bundle name and the
server still accepts the old request header during an update.

## 1.0.17 · 2026-11-16

**Encrypt all data at rest; checked automatic backups; self-repair and a watchdog**

- Every record, tenant snapshot, frozen results page and demo video is encrypted
  (AES-256-GCM; videos AES-256-CTR so they still seek). The key can come from
  CC_SECRET or CC_SECRET_FILE, off the data volume. Older plain files are read
  and encrypted on their next write.
- Writes are atomic and flushed to disk, with the previous copy kept. A damaged
  record repairs itself from that copy or from the newest backup holding it.
- Backups every 6 hours, before updates and restores, and on request. Each is
  opened and checksummed when taken, never holds the key, is optionally copied
  to CC_BACKUP_DIR, and is kept on a 2-day / 30-day schedule. Restoring a
  backup takes one first, so it can be undone.
- A watchdog restarts a stalled tenant reader, restarts cleanly on runaway
  memory, and records long pauses.
- Settings → System & backups shows health checks with fixes, backups with
  check and restore, what was corrected, and updates.

## 1.0.16 · 2026-11-16

**Region filter on the command center list**

## 1.0.15 · 2026-11-16

**Manager list with a half-screen drawer, executive insights, regions**

- Command center as a status list for managers; a row opens the POV on the
  right half of the screen, with every tab, and the list stays usable beside it.
- Insights: a predicted outcome for every POV with the drivers behind it,
  gaps found in real time with their fix, roll-ups by region, team, SE and
  tenant region, and the POVs most at risk.
- Sales region on people, inherited down the team; colour-coded figure groups.

## 1.0.14 · 2026-11-16

**Scale for 300 tenants: read queue with priority, spread first reads, token reuse, hourly slow parts, quiet and failing tenants read less often; per-POV row cache, per-scope overview cache, gzip; live updates throttled; load test and docs/performance.md**

## 1.0.13 · 2026-11-16

**Mass AI Triage and Remediation from CommandCenter under credit control (POV credit pool, tenant credits re-read, plan before run, confirmed cost, never twice, stop on refusal, ledger and audit); value of AI (hours, money, return) at configurable rates; AI backlog projection; Fusion credits**

## 1.0.12 · 2026-11-16

**Wider status column on success criteria, so "Completed successfully" reads in full**

## 1.0.11 · 2026-11-16

**Integration flow slide (code → commit → build → run → govern) with the customer's tools, the engines at each stage and their value, in the results page and the deck; criteria demonstrated by the SE with a short video that plays in the page; every deck slide in the platform slide's look**

## 1.0.10 · 2026-11-16

**Results pages for every POV: list and .zip of all of them from the Command center, links on each card and line item, a final copy kept when a POV is marked successful**

## 1.0.9 · 2026-11-05

**Auto-update like MissionZero: launcher with automatic rollback, updater (GitHub releases, SHA-256 and optional Ed25519 checks, backup first, auto-update hour), release and test workflows; restart, backups, proxy, trusted certificates, email server checks, sign-in security and a hash-chained audit log on the server**

## 1.0.8 · 2026-11-05

**Orbit, the launch-control look (default): glass instruments, telemetry band, stage track; forecasts for POV pace, credits runway and scanning momentum, with a forecast strip, ring gauges and a forecast column**

## 1.0.7 · 2026-11-05

**"Completed successfully" instead of "proven"/"met" across the results page, PDF, deck, report, emails and app**

## 1.0.6 · 2026-11-05

**Status marks: green tick for proven, yellow clock for in progress, grey clock for planned**

## 1.0.5 · 2026-11-05

**Results page: the Checkmarx One platform slide as designed, showing only the POV's engines with proven/in-progress/planned marks; engine records with proving scans, evidence and timestamps; PDF of every slide plus an engine appendix; same slide first in the .pptx**

## 1.0.4 · 2026-11-05

**House looks (Maison default, Calibre, Joaillier, Hypercar) with bundled typefaces; platform-aligned catalogue with proof and technical checks; IAM people activity; POV success and final .pptx deck**

## 1.0.3 · 2026-11-05

**Full UI: stage-bucketed consolidated view, line items by person, opportunity life cycle, teams, catalogue, settings, looks; container and docs**

## 1.0.2 · 2026-11-05

**Teams, RBAC, opportunity lifecycle, success criteria catalogue, email drafts, reports, credits and Fusion/LAST**

## 1.0.1 · 2026-11-05

**CommandCenter: consolidated view of every POV tenant from Checkmarx One API keys**
