/**
 * The POV's meetings as calendar invites (.ics) for the SE to open and send from their own calendar.
 *
 *   series   one invite for every planned meeting: a single recurring event (daily, with the days without a meeting
 *            taken out) whose occurrences are each meeting, with its own title, time, length and agenda. Accepting it
 *            once puts every meeting in the invitee's calendar, in Outlook and in Google Calendar alike.
 *   single   one invite for one meeting.
 *
 * Titles: "<Customer> - Checkmarx POV: <meeting>". The organiser is the SE; the invitees are the POV's people with an
 * email who are invited (Customer tab: "Invite to the POV meetings"), on both sides. Times are written in UTC, worked
 * out from the SE's own time zone, so every invitee sees them in theirs.
 */
/** What each kind of meeting is for: the first lines of its invite. */
export const AGENDA = {
  first_call: ['Introductions', 'Your goals and challenges', 'How a Checkmarx POV works'],
  discovery: ['Your applications, languages and toolchain', 'What success looks like', 'Who should be involved'],
  pre_pov: ['Success criteria and business goals', 'Tenant, access and integrations to prepare', 'Dates and people'],
  technical: ['Hands-on session in Checkmarx One', 'Questions and next steps'],
  workshop: ['Hands-on workshop in Checkmarx One', 'Questions and next steps'],
  launch: ['Kick-off: goals and success criteria', 'Tenant access and first scans', 'Integrations: repositories, pipelines, IDE', 'Plan and check-ins'],
  checkpoint: ['Progress on the success criteria', 'Findings and questions', 'What is next until the next check-in'],
  gate: ['Review of the criteria met so far', 'Decision on the next phase'],
  wrapup: ['Results against every success criterion', 'What was shown, and what is open', 'Next steps'],
  readout: ['The POV results presentation', 'Business value and next steps'],
};
const TYPE_NAMES = { first_call: 'First call', discovery: 'Discovery', pre_pov: 'Pre-POV call', technical: 'Technical session', workshop: 'Workshop', launch: 'Launch', checkpoint: 'Check-in', gate: 'Approval gate', wrapup: 'Wrap-up', readout: 'Readout' };

/** "Northwind Media - Checkmarx POV: Launch": the meeting's own title when it says more than its kind. */
export function meetingTitle(customer, s) {
  const kind = TYPE_NAMES[s.type] ?? 'Meeting';
  const own = String(s.title ?? '').trim();
  const generic = !own || /^(pov launch & setup|check-in call|wrap-up call|first call|discovery|pre-pov call|technical session|workshop|approval gate|readout|session)$/i.test(own);
  return `${customer} - Checkmarx POV: ${generic ? kind : own}`;
}

/** The UTC instant of a local date and time in a time zone (daylight saving included). */
export function zonedToUtc(date, time, tz) {
  const [y, m, d] = String(date).split('-').map(Number);
  const [h, mi] = String(time || '10:00').split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const offset = (at) => {
    let parts;
    try {
      parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(at)).map((p) => [p.type, p.value]));
    } catch {
      return 0;
    }
    return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second) - at;
  };
  const first = guess - offset(guess);
  return guess - offset(first);
}

const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
const esc = (v) => String(v ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** Lines of at most 75 octets, continued with a space (RFC 5545), never cutting a character in two. */
function fold(line) {
  const out = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}
const cn = (name) => `"${String(name ?? '').replace(/["\r\n]/g, '').slice(0, 120)}"`;

/** The invitees: the POV's people with an email who are invited, the SE aside (the organiser). */
export function invitees(opp, owner) {
  const me = String(owner?.email ?? '').toLowerCase();
  const seen = new Set();
  return (opp.stakeholders ?? [])
    .filter((p) => p.email && p.invite !== false && p.email.toLowerCase() !== me)
    .filter((p) => !seen.has(p.email.toLowerCase()) && seen.add(p.email.toLowerCase()))
    .map((p) => ({ name: p.name, email: p.email, side: p.side }));
}

/** The meetings still to come (not held, today or later), in date order. */
export function upcoming(opp, today = new Date().toISOString().slice(0, 10)) {
  // A follow-up email is not a meeting: no invite for it.
  return (opp.sessions ?? []).filter((s) => s.type !== 'followup_email' && s.status !== 'done' && s.date >= today).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
}

function description(opp, s, owner) {
  const lines = [...(AGENDA[s.type] ?? ['Agenda to follow'])].map((l) => `• ${l}`);
  const crit = (opp.criteria ?? []).length;
  return [`${opp.customer} and Checkmarx: Proof of Value${opp.startDate && opp.endDate ? ` (${opp.startDate} to ${opp.endDate})` : ''}.`, '', 'Agenda', ...lines, ...(crit && ['launch', 'checkpoint', 'wrapup', 'readout'].includes(s.type) ? ['', `${crit} success criteria agreed for this POV.`] : []), '', owner?.name ? `Organised by ${owner.name}${owner.title ? `, ${owner.title}` : ''}, Checkmarx.` : ''].join('\n').trim();
}

/**
 * The calendar file. `meetings` (sessions), each with a time (else `defaultTime`) and a length (else `defaultMinutes`);
 * `series` true writes them as one recurring invite. `now` makes the sequence number (a later download updates the
 * invites already sent).
 */
export function calendar(opp, meetings, { owner, tz = 'UTC', defaultTime = '10:00', defaultMinutes = 60, series = true, now = Date.now() } = {}) {
  const people = invitees(opp, owner);
  const seq = Math.max(0, Math.floor(now / 1000) - 1_700_000_000);
  const at = (s) => zonedToUtc(s.date, s.time || defaultTime, tz);
  const len = (s) => (Number(s.minutes) || defaultMinutes) * 60_000;
  const who = [
    owner?.email ? `ORGANIZER;CN=${cn(owner.name || owner.email)}:mailto:${owner.email}` : '',
    ...people.map((p) => `ATTENDEE;CN=${cn(p.name || p.email)};ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${p.email}`),
  ].filter(Boolean);
  const head = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Checkmarx//Kendra POV//EN', 'CALSCALE:GREGORIAN', 'METHOD:REQUEST'];
  const event = (s, extra = []) => [
    'BEGIN:VEVENT',
    ...extra,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(at(s))}`,
    `DTEND:${stamp(at(s) + len(s))}`,
    `SUMMARY:${esc(meetingTitle(opp.customer, s))}`,
    `DESCRIPTION:${esc(description(opp, s, owner))}`,
    `SEQUENCE:${seq}`,
    'STATUS:CONFIRMED',
    'TRANSP:OPAQUE',
    ...who,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(meetingTitle(opp.customer, s))}`, 'TRIGGER:-PT15M', 'END:VALARM',
    'END:VEVENT',
  ];
  const lines = [...head];
  if (!series || meetings.length < 2) {
    for (const s of meetings) lines.push(...event(s, [`UID:${s.id}@kendra.pov`]));
  } else {
    // One recurring event: every day from the first meeting to the last, the days without one taken out; each
    // meeting is its own occurrence (RECURRENCE-ID), with its own title, time and length.
    const first = meetings[0];
    const t0 = at(first);
    const DAY = 86_400_000;
    const day0 = Date.UTC(...first.date.split('-').map((n, i) => (i === 1 ? n - 1 : +n)));
    const dayOf = (s) => Math.round((Date.UTC(...s.date.split('-').map((n, i) => (i === 1 ? n - 1 : +n))) - day0) / DAY);
    const days = new Map();
    for (const s of meetings) if (!days.has(dayOf(s))) days.set(dayOf(s), s);
    const last = Math.max(...days.keys());
    // The same series id every time: a later download (a meeting added, moved or dropped) updates the series already sent.
    const uid = `${opp.id}-series@kendra.pov`;
    const occ = (k) => t0 + k * DAY;
    const ex = [];
    for (let k = 1; k <= last; k++) if (!days.has(k)) ex.push(stamp(occ(k)));
    const master = { ...first, title: '', type: '' };
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(t0)}`,
      `DTEND:${stamp(t0 + len(first))}`,
      `RRULE:FREQ=DAILY;UNTIL=${stamp(occ(last))}`,
      ...(ex.length ? [`EXDATE:${ex.join(',')}`] : []),
      `SUMMARY:${esc(`${opp.customer} - Checkmarx POV`)}`,
      `DESCRIPTION:${esc(description(opp, master, owner))}`,
      `SEQUENCE:${seq}`,
      'STATUS:CONFIRMED',
      ...who,
      'END:VEVENT',
    );
    for (const [k, s] of [...days].sort((a, b) => a[0] - b[0])) lines.push(...event(s, [`UID:${uid}`, `RECURRENCE-ID:${stamp(occ(k))}`]));
  }
  lines.push('END:VCALENDAR');
  return { text: `${lines.map(fold).join('\r\n')}\r\n`, people, meetings: meetings.length, sameDay: meetings.length - (series ? new Set(meetings.map((s) => s.date)).size : meetings.length) };
}
