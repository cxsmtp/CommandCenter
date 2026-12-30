// The user guide: one item in the side menu (with how many things are left to do on your own POVs), and its own page
// (Settings → User guide): your POVs today, step by step, then how Kendra works. The steps and their counts come from
// the same checks as the daily email (GET /guide), so the guide is never out of date.
import { esc, api, state, can } from '../core.js';

let guide = null;
let lastAt = 0;
let loading = null;
const mac = () => /Mac|iPhone|iPad/.test(navigator.platform);
const todoOf = (g) => (g?.steps ?? []).reduce((t, s) => t + s.count, 0) + (g?.reviews ?? 0);

const CHECK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/></svg>';
const BOOK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z"/></svg>';

/**
 * The side menu's to-dos: My to do (what is left on your own POVs) for everyone, and Team to do (what the people under
 * you have to put right) for managers.
 */
function navItem(g) {
  const mine = todoOf(g);
  const team = g?.team ?? 0;
  const here = location.hash.split('?')[0];
  const link = (href, label, n, tip, on) => `<a href="${href}" ${on ? 'aria-current="page"' : ''} title="${esc(tip)}"><span class="ico">${CHECK}</span>${label}${n ? `<span class="badge-n">${n}</span>` : ''}</a>`;
  return (
    link('#/todo', 'My to do', mine, mine ? `${mine} waiting on you${g?.reviews ? `, ${g.reviews} of them updates from your team to read` : ', each with a link to where it is done'}` : 'Nothing waiting on you', here === '#/todo') +
    (g?.hasTeam ? link('#/todo/team', 'Team to do', team, team ? `${team} to put right on your team’s POVs, a bucket per SE` : 'Your team is up to date', here === '#/todo/team') : '')
  );
}

/** Puts the menu item in place at once, then today's counts (at most every 20 s; 3 s after a change). */
export function refreshGuide({ minAge = 20_000 } = {}) {
  const box = document.getElementById('navGuide');
  if (!box) return;
  const paint = () => {
    const html = navItem(guide);
    const el = document.getElementById('navGuide');
    if (el && el.qgHtml !== html) {
      el.innerHTML = html;
      el.qgHtml = html;
    }
  };
  paint();
  if (loading || Date.now() - lastAt < minAge) return;
  loading = api('/guide')
    .then((g) => {
      guide = g;
      lastAt = Date.now();
      paint();
    })
    .catch(() => {})
    .finally(() => (loading = null));
}

// ——— The page ———
const SECTIONS = () => [
  ['start', 'Your day in Kendra', `<ol>
    <li><b>Start on <a href="#/todo">My to do</a></b> — where Kendra opens for you (a manager also has <a href="#/todo/team">Team to do</a>: what each SE under them has to put right). It lists what to put right on each of your POVs, the most urgent first, each with a button to the place it is done; the daily email lists the same things.</li>
    <li><b>Change what is wrong where you see it.</b> The pencil <svg viewBox="0 0 24 24" width="14" height="14" style="vertical-align:-2px" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 3.5l4 4L8 20H4v-4z"/><path d="M14 6l4 4"/></svg> beside a POV’s name, dates, ACV, closing quarter, account manager or SFDC task link changes it right there.</li>
    <li><b>After each meeting,</b> open the POV → Sessions: write what was done and the next steps, then <b>Email the notes</b> — the email is drafted and the notes PDF attached.</li>
    <li><b>Before the end date,</b> mark each success criterion met or not, then Complete the POV and record its result.</li>
  </ol>`],
  ['new', 'Starting a POV', `<p><b>New opportunity</b> (on the Portfolio) asks for the customer, the Salesforce opportunity link and the SFDC task link, the ACV, the account manager, the closing quarter and the dates; then the business goals and the success criteria the customer agreed to. Must-haves are the criteria the POV is judged on.</p>
    <p>Connect the Checkmarx One tenant with its API key (the Tenant tab): Kendra reads it every 15 minutes while the POV runs — scans, findings, users, credits, Developer Assist — and once a day after it ends.</p>`],
  ['pov', 'A POV’s tabs', `<ul>
    <li><b>Overview</b> — where it stands, the one next step (the blue button), and <b>Updates</b>: the one place to write how it is going. Your manager reads it there and answers you there.</li>
    <li><b>Criteria</b> — each success criterion, its evidence from the tenant, and met / not met.</li>
    <li><b>Tenant</b> — what Checkmarx One shows: scans, findings, people, credits. Refresh reads it now.</li>
    <li><b>MZ</b> — choose projects and branches, load the findings first detected in the last 7, 10 or 30 days, then <b>AI Triage all</b> or <b>AI Remediate all confirmed</b> in one click (planned first: nothing is spent until you confirm). It follows the verdicts and fixes as they come, with the credits and the hours saved, and <b>Download the report</b> gives the customer one page. <b>Open for the customer</b> opens the POV on its own page to share your screen: no menu and nothing about any other customer; close the tab when the meeting ends.</li>
    <li><b>CG</b> — where the credits went (by action, user, project, application) and budgets on them: for a user, a group, a project, an application or the whole tenant; all credits, AI Triage &amp; Remediation, or Fusion. When one is used up, <b>Restrict</b> removes the user’s AI roles or turns Fusion and Auto Triage off on the projects; <b>Lift</b> gives back exactly what was changed. A light version to show during the POV.</li>
    <li><b>SFDC data</b> — what Salesforce says about the POV, from the POV report and the MEDDIC report an Admin or manager brings in (Get Salesforce data): the POV task, ACV, primary and secondary solution, technical status, and each MEDDIC field judged (a placeholder, one word or a role instead of a name does not count). Salesforce fills the POV’s dates, closing quarter, ACV and an empty toolchain. When the <b>MEDDIC gate</b> is on, the customer’s users in the tenant stay disabled until MEDDIC is acceptable; <b>Keep the tenant open</b> gives you up to 3 days with a reason, then they are disabled again if it is still missing.</li>
    <li><b>AI &amp; value</b> — what the AI features did and the time they saved.</li>
    <li><b>Sessions</b> — the meetings with the customer: calendar invites, notes, and the email that sends them.</li>
    <li><b>Customer</b> — the stakeholders and POV team, the customer logo, and emails written from the POV.</li>
    <li><b>Results</b> — the decks, the results page and the APMA report.</li>
  </ul>`],
  ['status', 'How a POV’s status is decided', `<p>Only from what is recorded: the criteria met and their planned dates, the end date, the tenant and the result. <b>Proven</b> means every must-have is met; <b>Behind</b> that a criterion is past its planned date; <b>Blocked</b> that something it needs is missing (a tenant, criteria, an end date). Nothing is a guess or a score — open “How it is counted” on Insights for every rule.</p>`],
  ['find', 'Finding anything', `<p><kbd>${mac() ? '⌘' : 'Ctrl'} K</kbd> (or Search at the top) finds a POV, a person, an account manager or a page from the second letter you type. On the Portfolio, every column sorts and filters, and the view you set is kept.</p>`],
  ['mail', 'Emails Kendra sends you', `<p>On the days you pick in <a href="#/settings/profile">Your profile</a> (every working day until you do; your supervisor sets the fewest a week), at your own hour (08:00 where you are, unless you change it under Daily emails): what to update on your POVs — or a thank-you when all is up to date. Your supervisor gets a summary of the team. Set where you work and your hour under <a href="#/settings/dailymail">Daily emails</a>.</p>`],
  ...((state.users ?? []).some((u) => u.managerId === state.session?.user?.id) || state.session?.user?.role === 'admin' ? [['lead', 'For managers', `<p>Insights shows your team’s POVs by region and quarter; Team → SE work, what each SE has up to date. What an SE writes in Updates comes to your My to do: press Got it, or Reply. What you write there (with a date if you like) is on their to-do and daily email until they press Done. Targets sets each SE’s quarter.</p>`]] : []),
  ...(can('settings.manage') ? [['admin', 'For Admins', `<p>Settings → General (how often tenants are read), Email (SMTP), Single sign-on, Linked apps (the FTR command center), Salesforce (the report, its mailbox, the API), Backups &amp; health and Updates. Every change by anyone is in the Audit log; View as shows Kendra as another person sees it.</p>`]] : []),
  ['help', 'Something wrong, or an idea?', `<p><a href="#/settings/help">Get help</a> sends a support case or an idea to the team that runs Kendra.</p>`],
];

function stepsHtml(g) {
  if (!g) return '<p class="muted">Reading your POVs…</p>';
  if (!g.povs) return '<p class="muted small" style="margin:0">You have no open POVs of your own: the steps below are how a POV goes.</p>';
  return `<ol class="ug-steps">${g.steps
    .map((s) => `<li class="${s.count ? 'ug-todo' : 'ug-done'}"><span class="ug-mark" aria-hidden="true">${s.count || '✓'}</span><div><b>${esc(s.title)}</b><span class="sr-only">${s.count ? `, ${s.count} to do` : ', nothing to do'}</span><div class="small muted">${esc(s.how)}</div></div></li>`)
    .join('')}</ol>`;
}

export async function guidePage(body) {
  const draw = () => {
    const n = todoOf(guide);
    body.innerHTML = `<div class="ug">
      <section class="panel st-panel"><div class="st-ph"><h2>A POV, step by step</h2><span class="st-aside">${guide?.povs ? (n ? `<a href="#/todo">${n} waiting on you →</a>` : 'yours are all up to date — thank you') : ''}</span></div><div class="body">${stepsHtml(guide)}</div></section>
      <nav class="ug-toc" aria-label="On this page">${SECTIONS().map(([k, t]) => `<a href="#/settings/guide" data-to="${k}">${esc(t)}</a>`).join('')}</nav>
      ${SECTIONS().map(([k, t, html]) => `<section class="panel st-panel ug-sec" id="ug-${k}"><div class="st-ph"><h2>${esc(t)}</h2></div><div class="body">${html}</div></section>`).join('')}
    </div>`;
    for (const a of body.querySelectorAll('[data-to]'))
      a.addEventListener('click', (e) => {
        e.preventDefault();
        body.querySelector(`#ug-${a.dataset.to}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
  };
  draw();
  try {
    guide = await api('/guide');
    lastAt = Date.now();
    draw();
    refreshGuide();
  } catch {}
}
