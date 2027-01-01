// The "?" beside each title: what the section is and what to do with it, in a few plain words. One list for the whole
// app, found by the title itself, so a page needs no code of its own; test/help.test.js fails when a title has no words here.

/** By title. A title followed by a number or a name (“Tenant · northwind”) is found by how it starts. */
export const HELP = {
  // A POV: Overview
  'Updates': 'The one place to write how the POV is going. The SE writes a line or two and their manager gets it to read. The manager writes what they need and it lands on the SE’s to-do. The customer never sees any of it.',
  'To do': 'What this POV still needs, the most important first. Each button opens the very place it is done, and the line goes as soon as it is saved. A manager can exclude a line (🚫) with a reason.',
  'Success criteria': 'What the customer wants to see before they say yes. The must-haves decide whether the POV succeeded. Kendra ticks off what it can see in the tenant; you confirm the rest.',
  'Tenant': 'What is happening in the customer’s Checkmarx One: is it being used, and is anything failing? Open it for the details.',
  'Salesforce': 'What Salesforce says about this deal, from the latest report. It cannot be changed here: change it in Salesforce, and it follows at the next read.',
  'Won without a POV?': 'The deal is won, but Salesforce has no live POV task for it. Say in a sentence how it was won, or put the POV task right in Salesforce and this goes at the next read.',
  'What happened on this POV?': 'This POV was added after it had already run, so Kendra could not follow it. Tell the story once, in your own words, and nothing else is asked.',
  'The POV task is cancelled in Salesforce': 'Someone set this POV’s task to cancelled in Salesforce. Say why, and your manager decides what happens next.',
  // Tenant
  'Activity': 'Scans and projects as they happened in the tenant, newest first.',
  'People': 'Who has an account in the tenant, when they last signed in and what they scanned. A quiet list is a good reason to call the customer.',
  'People in the tenant': 'Who has an account in the tenant, when they last signed in and what they scanned. A quiet list is a good reason to call the customer.',
  'Integrations & engines seen': 'Where scans were started from (the web, the CLI, GitHub…) and which engines ran. Good proof when a criterion is about an integration.',
  'Credits': 'AI credits the tenant has, and how many are used.',
  'Credits by project': 'Which projects used the AI credits in the last 30 days.',
  'Running and queued': 'Scans in progress right now.',
  'Scans': 'The tenant’s latest scans. Open one to see how it went.',
  'Projects': 'Every project in the tenant with its latest scan and open findings.',
  'Developer Assist': 'How many developers use Checkmarx inside their editor, and what it helped them fix.',
  // MZ and CG
  'MZ': 'Mission Zero: clear the newest findings with AI, and show the customer the time it saved.',
  'CG': 'Credit Guard: see who uses the AI credits, and set limits before they run out.',
  '1 · What to load': 'Pick the projects and branches to work on, and how far back to look for new findings.',
  '2 · What was found': 'The findings first seen in the days you chose.',
  '3 · AI on all of them': 'Let AI judge or fix them all in one go. You see the plan and its cost first; nothing is spent until you confirm.',
  '4 · How it is going': 'Verdicts and fixes as they come in, with the credits spent and the hours saved.',
  'Where the credits went': 'Who and what used the tenant’s AI credits.',
  'Budgets': 'A limit on AI credits for a person, a group, a project or the whole tenant, so nobody is surprised.',
  'Restrictions so far': 'When a budget ran out: what was switched off, by whom, and when it was given back.',
  // SFDC data
  'From Salesforce': 'What Salesforce holds for this POV, line by line. To change something, change it in Salesforce.',
  'MEDDIC': 'The sales team’s qualification of the deal: why the customer buys, who decides, and how. Empty or vague fields are marked, so you know what to ask the account manager for.',
  'Main technical contact': 'Who you work with day to day: the customer, or a partner. Meetings, emails and reminders are worded for them.',
  'Technical status and next steps': 'The short status line kept in Salesforce for managers. Kendra writes it from your sessions, ready to copy.',
  'What the SE wrote on the POV task': 'The notes on the POV’s task in Salesforce, as they were at the latest read.',
  // AI & value
  'Value of AI in this POV': 'The time and money the AI features saved the customer. Handy for the closing meeting.',
  'AI backlog': 'Findings AI could still judge or fix, and roughly what that would cost in credits.',
  'Run AI on the findings': 'Start AI Triage (is it real?) or AI Remediation (fix it). You see the plan first; nothing is spent until you confirm.',
  'Runs from Kendra': 'The AI runs people started here, and what each one used.',
  'Value rates': 'The minutes and hourly rate behind the savings. If the customer has their own numbers, use those.',
  // Customer
  'Customer logo': 'Goes on the cover of every presentation of this POV.',
  'Stakeholders & POV team': 'Everyone involved: the customer’s people and ours. Whoever “gets emails” is filled in for you when you write one.',
  'Write an email': 'Pick what you want to say and Kendra drafts it from the POV. You check it and send it from your own mailbox.',
  'Outbox': 'Emails drafted or sent from this POV.',
  'What to say': 'Talking points for the goals this customer picked.',
  'Discovery': 'What you learned in the first calls: their goals, tools and pains. Fill in what you know; the decks use it.',
  // Sessions and Results
  'Sessions with': 'Every meeting with the customer, held or planned. After one, write what you did and what comes next, then email the notes: the email is drafted for you.',
  'Email the meeting notes': 'A ready email with the notes as a PDF. Check it, download it, and send it from your own mail.',
  'Documents': 'The presentations and reports for this POV, made from what is already in Kendra. Nothing to fill in twice.',
  'What goes into the decks': 'The few things a deck needs that Kendra cannot know by itself.',
  'Everything that happened': 'Every change on this POV, with who and when.',
  'The customer’s toolchain': 'The tools the customer builds with. It fills the integration slides and keeps Salesforce right.',
  'Objectives': 'What the customer wants to get out of the POV, for the plan slide.',
  'Environment': 'What has to be in place on the customer’s side, such as access and network, for the environment slide.',
  // Managers
  'Updates to read': 'What your team wrote on their POVs since you last looked. “Got it” tells them you read it; “Reply” opens the POV to answer.',
  'Needs attention': 'POVs that slipped, changed or miss something. Start here.',
  'Team': 'How each SE is doing: their open POVs, what is up to date and what is not.',
  'Where the running POVs stand': 'The running POVs by status. Open “How it is counted” to see the rules.',
  'A POV’s status (the first that applies)': 'The rules behind each status word, checked from top to bottom.',
  'An SE’s work': 'What is counted for an SE. These are facts they can put right, not a grade.',
  'In its way': 'What keeps this POV from succeeding right now.',
  'Streaks and badges': 'Working days in a row with every POV up to date. Just for fun, and fair to everyone.',
  'Technical success': 'Whether the must-have criteria are met, whatever the deal does.',
  'The facts': 'The recorded numbers behind the status.',
  'To update today': 'What this SE still has to put right today.',
  'Trials not in Kendra': 'Trials in Salesforce that have no POV here. Add them to Kendra, ask the SE to have the tenant disabled once the deal is closed, or exclude them with a reason.',
  '1 · Bring Salesforce in': 'Reads the POV and MEDDIC reports from Salesforce, with your own sign-in.',
  '2 · The MEDDIC gate': 'When on, a tenant stays closed until the deal is properly qualified in Salesforce.',
  // Settings: yours
  'Profile': 'Your name, title and time zone. Emails you write from Kendra are signed with them.',
  'Your look': 'Colours, light or dark, and the page Kendra opens on. Only for you.',
  'Password': 'Change your password here.',
  'Your Kendra emails': 'Pick the days that suit you. Your manager sets the fewest a week.',
  'Email to Salesforce': 'Your private Salesforce address. With it, what you do here can be saved in Salesforce as an activity.',
  'Your daily email': 'What you need to do on your POVs, at the hour you choose.',
  'Your days and time': 'The days you work, your time zone and the hour your email comes.',
  'Where your team works': 'Each person’s time zone, so their email comes in their own morning.',
  'Your team': 'How often each person at least gets their action email. They pick the days themselves.',
  'For everyone': 'What applies to every person in Kendra unless they or their manager choose otherwise.',
  'Ask for help': 'Something broken, or an idea? It goes to the people who run Kendra.',
  'A POV, step by step': 'The steps of a POV from start to end, with what is open on yours.',
  'Targets for': 'What each SE aims for this quarter.',
  // Settings: Admins
  'Roles & permissions': 'What each role may see and do.',
  'Sessions': 'How long people stay signed in.',
  'Health': 'Anything on the server that needs an Admin. Empty is good.',
  'Corrected by itself': 'Problems Kendra found and fixed without anyone.',
  'Slow spots': 'What took long lately, ready to copy for whoever looks into it.',
  'Recent events': 'Updates, restarts and restores of this server.',
  'Backups': 'Copies of all of Kendra’s data. You can go back to any of them.',
  'Copy to another machine': 'Keeps a copy of the backups on another machine, in case this server is lost.',
  'Update & recovery': 'Which version runs, and how to go back if a new one misbehaves.',
  'Versions': 'Every release and what changed in it.',
  'How often': 'How often Kendra reads each customer’s tenant by itself. Refresh on a POV reads it at once.',
  'Kendra': 'The name and address people know this Kendra by.',
  'Branding': 'The logos on every presentation.',
  'Company proxy': 'Only needed when this server reaches the internet through your company’s proxy.',
  'Trusted certificates': 'Only needed when a company proxy opens HTTPS traffic with its own certificate.',
  'What the network must allow': 'Every address this server talks to, ready to send to the network team.',
  'Where requests go': 'The route each kind of request takes out of this server.',
  'How the server is reached': 'The address people open Kendra at.',
  'Certificate in use': 'The certificate browsers see when they open Kendra, and when it ends.',
  'Email server (SMTP)': 'The mail account Kendra sends its emails to the team through.',
  'From each SE’s own mailbox (Microsoft 365)': 'Lets emails within the team come from the person’s own mailbox instead of Kendra’s.',
  'Forgotten passwords': 'Whether people can reset a forgotten password by email.',
  'Identity provider (SAML 2.0)': 'Lets people sign in with their company account.',
  'This service, for the identity provider': 'What the person who runs your company sign-in needs from Kendra.',
  'Joining by themselves': 'Whether someone with a company email may create their own account.',
  'Salesforce API': 'A direct connection to Salesforce, for when your Salesforce Admin has granted one.',
  'Report mailbox': 'A mailbox Salesforce sends its report to, which Kendra reads.',
  'Logged by itself': 'What Kendra saves in Salesforce by itself, through each SE’s own address.',
  'SharePoint': 'Lets Kendra put a POV’s documents on its SharePoint site.',
  'FTR Credits Command Center': 'The link with the team’s other tool, for credits and sales people.',
  'New from your reports': 'Fields you added to a Salesforce report: Kendra keeps each one by itself and shows it on every POV. Tap who should fill it, and the weekly emails ask them when it is empty.',
  'Sent emails': 'The weekly emails you marked as sent. The next draft reads them: what is still open is asked again, what is done is thanked. Pressed by mistake? “Not sent” takes it back.',
  'Teams and people': 'Whether teams and roles come from the FTR command center instead of being typed here.',
  'Teams and their sales regions': 'Which sales region each team’s POVs count in.',
  'On the FTR command center': 'What to do on the other side to finish the link.',
  'POV WIP deck template': 'Your own PowerPoint design for the working deck.',
  'Customer presentations': 'The designs and slides every customer presentation is made with.',
  'Templates': 'The presentation designs to choose from.',
  'Slides': 'Which slides a presentation has, and in what order.',
  'PowerPoint design': 'Your own PowerPoint file, whose look the slides take.',
  'The template’s words': 'The standard sentences on the slides. Change them to sound like you.',
  'Your data stays yours': 'Where the data is kept and who can see it.',
  'Business goals and the pitch': 'The goals an SE can pick for a customer, with what to say about each.',
  'Success criteria templates': 'Ready-made sets of criteria, so a POV starts in two clicks.',
  'Recognised by': 'The words, engines or sources that tell Kendra this was shown in a tenant.',
};

/** A picture for a title, so it is found without reading. */
export const ICON = {
  'Updates': '💬',
  'To do': '📌',
  'Success criteria': '🎯',
  'Sent emails': '📨',
  'New from your reports': '🆕',
  'Tenant': '📡',
  'Salesforce': '☁️',
  'From Salesforce': '☁️',
  'Won without a POV?': '🏆',
  'What happened on this POV?': '🕰️',
  'The POV task is cancelled in Salesforce': '🛑',
  'Activity': '🕒',
  'People': '👥',
  'People in the tenant': '👥',
  'Integrations & engines seen': '🔌',
  'Credits': '💳',
  'Credits by project': '💳',
  'Running and queued': '⏳',
  'Scans': '🔍',
  'Projects': '📁',
  'Developer Assist': '👩‍💻',
  'Where the credits went': '💳',
  'Budgets': '💰',
  'Restrictions so far': '⛔',
  'MEDDIC': '🩺',
  'Main technical contact': '📇',
  'Technical status and next steps': '📝',
  'What the SE wrote on the POV task': '📝',
  'Value of AI in this POV': '💎',
  'AI backlog': '📥',
  'Run AI on the findings': '🤖',
  'Runs from Kendra': '🏃',
  'Value rates': '⚖️',
  'Customer logo': '🖼️',
  'Stakeholders & POV team': '👥',
  'Write an email': '✉️',
  'Outbox': '📤',
  'What to say': '🗣️',
  'Discovery': '🔍',
  'Sessions with': '🤝',
  'Documents': '📚',
  'What goes into the decks': '🧩',
  'Everything that happened': '📜',
  'The customer’s toolchain': '🧰',
  'Objectives': '🏹',
  'Environment': '🌍',
  'Updates to read': '💬',
  'Needs attention': '🚨',
  'Team': '👥',
  'Your team': '👥',
  'Technical success': '🏅',
  'Streaks and badges': '🔥',
  'To update today': '📌',
  'Trials not in Kendra': '🧭',
  'Profile': '🙂',
  'Your look': '🎨',
  'Password': '🔑',
  'Your Kendra emails': '📬',
  'Email to Salesforce': '☁️',
  'Your daily email': '📬',
  'Ask for help': '🛟',
  'A POV, step by step': '🪜',
  'Backups': '💾',
  'Health': '💚',
  'Slow spots': '🐢',
  'Versions': '🏷️',
  'Update & recovery': '🔄',
  'Branding': '🖼️',
  'Templates': '🧱',
  'Slides': '🎞️',
};

/** The tabs of a POV: said at the end of the tab bar, for the tab that is open. */
export const TAB_HELP = {
  overview: ['Overview', 'Where the POV stands, what it needs, and Updates: the one place to write how it is going.'],
  criteria: ['Criteria', 'What the customer wants proven, with the evidence for each. Mark one met when they agree they saw it.'],
  tenant: ['Tenant', 'Live from the customer’s Checkmarx One: scans, findings, people and credits. Press Refresh to read it now.'],
  lmz: ['MZ (Mission Zero)', 'Clear the newest findings with AI: load them, let AI judge or fix them, and show the customer the time saved.'],
  guard: ['CG (Credit Guard)', 'See who uses the AI credits, and set limits before they run out.'],
  sfdc: ['SFDC data', 'What Salesforce says about this deal, and what is worth updating there. Kendra has the values ready to copy.'],
  ai: ['AI & value', 'What the AI features did for the customer, in hours and money.'],
  notes: ['Sessions', 'Your meetings with the customer: plan them, write what was done, and email the notes.'],
  email: ['Customer', 'The people involved, their logo, and emails Kendra drafts for you.'],
  report: ['Results', 'The presentations and reports, made from what is already here.'],
};

const clean = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
const KEYS = Object.keys(HELP).sort((a, b) => b.length - a.length);
/** The known title: exactly it, else the longest one it starts with (“Backups (12)”, “Tenant · northwind”). */
const known = (title) => {
  const t = clean(title);
  return Object.hasOwn(HELP, t) ? t : (KEYS.find((x) => t.startsWith(x) && /^[\s·(:,]/.test(t.slice(x.length))) ?? '');
};
export const helpFor = (title) => HELP[known(title)] ?? '';
export const iconFor = (title) => ICON[known(title)] ?? '';

export const helpButton = (title, words) => `<button type="button" class="help-q" data-help="${encodeURIComponent(words)}" data-help-title="${encodeURIComponent(title)}" aria-expanded="false" aria-label="What is ${title.replace(/[&<>"]/g, '')}?">?</button>`;

const TITLES = '.head h3, summary h3, .st-ph h2, .sec-title, .dbody h3';
/** Puts a "?" after every title that has words and none yet. */
export function addHelp(root) {
  for (const h of root.querySelectorAll(TITLES)) {
    if (h.querySelector('.help-q') || h.nextElementSibling?.classList.contains('help-q')) continue;
    const title = clean(h.textContent);
    const words = helpFor(title);
    // Inside the title: panels lay their head out in a row, and the "?" stays by the words it explains.
    if (!words) continue;
    const icon = iconFor(title);
    if (icon) h.insertAdjacentHTML('afterbegin', `<span class="h-i" aria-hidden="true">${icon}</span>`);
    h.insertAdjacentHTML('beforeend', helpButton(title, words));
  }
}

let open = null; // { button, pop }
function close(focus = false) {
  if (!open) return;
  open.pop.remove();
  open.button.setAttribute('aria-expanded', 'false');
  if (focus) open.button.focus();
  open = null;
}
function show(button) {
  const pop = document.createElement('div');
  pop.className = 'help-pop';
  pop.setAttribute('role', 'status');
  const b = document.createElement('b');
  b.textContent = decodeURIComponent(button.dataset.helpTitle);
  pop.append(b, decodeURIComponent(button.dataset.help));
  (button.closest('dialog') ?? document.body).append(pop);
  const r = button.getBoundingClientRect();
  const w = pop.offsetWidth;
  const h = pop.offsetHeight;
  pop.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, r.left - 12))}px`;
  pop.style.top = `${r.bottom + 8 + h > innerHeight - 8 ? Math.max(8, r.top - h - 8) : r.bottom + 8}px`;
  button.setAttribute('aria-expanded', 'true');
  open = { button, pop };
}

/** Once, at the start: every page and dialog drawn from then on has its "?". */
export function startHelp() {
  addHelp(document.body);
  new MutationObserver((list) => {
    if (open && !open.button.isConnected) close();
    if (list.some((m) => m.addedNodes.length)) addHelp(document.body);
  }).observe(document.body, { childList: true, subtree: true });
  // Before anything else hears of it: a "?" in a fold’s title must not open the fold.
  document.addEventListener('click', (e) => {
    const q = e.target.closest?.('.help-q');
    if (!q) return e.target.closest?.('.help-pop') ? undefined : close();
    e.preventDefault();
    e.stopPropagation();
    const same = open?.button === q;
    close();
    if (!same) show(q);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !open) return;
    e.preventDefault();
    e.stopPropagation();
    close(true);
  }, true);
  addEventListener('scroll', () => close(), { passive: true, capture: true });
}
