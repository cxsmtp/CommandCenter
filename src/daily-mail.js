/**
 * The daily emails (at each person's own hour, in their own time zone; morning by default): to each SE, what to put right on their POVs (each with a direct link and the action), or a
 * thank-you when everything is up to date, with their streak and any badge reached; and to each supervisor, a
 * summary of their SEs' day (and, on the last working day of the week, of their week). Text and HTML, both short.
 */
import { BADGES } from './effectiveness.js';
import { daysWords } from './mail-days.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const first = (name) => String(name ?? '').trim().split(/\s+/)[0] || 'there';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const ACCENT = '#2563eb';

function page(title, inner, foot) {
  return `<!doctype html><html><body style="margin:0;background:#f5f7fa;font:15px/1.5 -apple-system,'Segoe UI',Arial,sans-serif;color:#1f2937">
<div style="max-width:640px;margin:0 auto;padding:24px 16px">
<div style="background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:24px">
<h1 style="font-size:19px;margin:0 0 12px">${esc(title)}</h1>
${inner}
</div>
<p style="color:#6b7280;font-size:12px;margin:12px 4px">${foot}</p>
</div></body></html>`;
}
const button = (href, label) => `<a href="${esc(href)}" style="display:inline-block;background:${ACCENT};color:#fff;text-decoration:none;padding:6px 12px;border-radius:6px;font-size:13px;font-weight:600">${esc(label)}</a>`;

/** "🥈 4-week streak" */
const badgeText = (b) => `${b.icon} ${b.label}`;
/** The next badge to reach, and the days to it. */
export function nextBadge(days) {
  const b = BADGES.find((x) => x.days > days);
  return b ? { ...b, left: b.days - days } : null;
}

/**
 * The SE's email. `povs` is [{ id, customer, link, items: [{ text, action, link }] }] (only those with something to
 * do when any has); `streak` { days, best }; `earned` the badges reached today; `from` the supervisor's name.
 */
export function seMail({ se, from, org, povs, streak = { days: 0, best: 0 }, earned = [], score = null, portfolioLink = '', when = 'evening', days = null }) {
  const am = when === 'morning';
  const todo = povs.filter((p) => p.items.length);
  const n = todo.reduce((t, p) => t + p.items.length, 0);
  const sign = from ? `${from}` : org;
  const foot = `Sent ${am ? 'at the start' : when === 'afternoon' ? 'in the afternoon' : 'at the end'} of ${daysWords(days).replace(/^each (?!working)/, '')} by ${esc(org)}${from ? ` for ${esc(from)}` : ''}. Pick your days in Settings → Your profile & look. Your supervisor can turn these emails off for their team.`;
  if (n) {
    const subject = `${am ? 'Today: ' : ''}${plural(n, 'thing')} to update on ${todo.length === 1 ? todo[0].customer : `${todo.length} POVs`}${am ? '' : ' today'}`;
    const text = [
      `Hi ${first(se.name)},`,
      '',
      `${am ? 'To start your day' : 'Before you finish today'}, please update ${todo.length === 1 ? 'this POV' : 'these POVs'}:`,
      '',
      ...todo.flatMap((p) => [`${p.customer}`, ...p.items.map((i) => `  • ${i.action} — ${i.text}\n    ${i.link}`), '']),
      streak.best ? `Your best streak of everything up to date is ${plural(streak.best, 'day')}. Everything up to date ${am ? 'tomorrow morning' : 'today'} starts a new one.` : 'Get everything up to date to start a streak: 2 weeks in a row earns your first badge.',
      '',
      `Thanks,`,
      sign,
    ].join('\n');
    const html = page(
      am ? `Your first ${plural(n, 'thing')} today` : `${plural(n, 'thing')} to update today`,
      `<p style="margin:0 0 16px">Hi ${esc(first(se.name))}, ${am ? 'to start your day' : 'before you finish today'}, please update ${todo.length === 1 ? 'this POV' : 'these POVs'}:</p>
${todo
  .map(
    (p) => `<div style="border:1px solid #e5e7eb;border-radius:8px;padding:12px 14px;margin:0 0 12px">
<div style="font-weight:700;margin:0 0 8px"><a href="${esc(p.link)}" style="color:#111827;text-decoration:none">${esc(p.customer)}</a></div>
${p.items
  .map(
    (i) => `<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 8px"><tr><td style="vertical-align:top;padding-right:10px"><div style="font-weight:600">${esc(i.action)}</div><div style="color:#6b7280;font-size:13px">${esc(i.text)}</div></td><td style="vertical-align:top;text-align:right;white-space:nowrap">${button(i.link, 'Open')}</td></tr></table>`,
  )
  .join('')}
</div>`,
  )
  .join('')}
<p style="color:#6b7280;font-size:13px;margin:12px 0 0">${streak.best ? `Your best streak is ${plural(streak.best, 'day')}. Everything up to date ${am ? 'tomorrow morning' : 'today'} starts a new one.` : 'Everything up to date for 2 weeks in a row earns your first badge.'}</p>
<p style="margin:16px 0 0">Thanks,<br>${esc(sign)}</p>`,
      foot,
    );
    return { subject, text, html, ok: false };
  }
  const next = nextBadge(streak.days);
  const subject = earned.length ? `${badgeText(earned[earned.length - 1])}: every POV up to date — thank you` : `Every POV up to date — thank you, ${first(se.name)}`;
  const streakLine = `${streak.days > 1 ? `That is ${plural(streak.days, 'day')} in a row.` : 'That starts your streak.'}${next ? ` ${plural(next.left, 'more day')} to the ${next.label} badge.` : ''}`;
  const text = [
    `Hi ${first(se.name)},`,
    '',
    `${am ? 'Good morning, and thank you' : 'Thank you'}: all ${plural(povs.length, 'POV')} of yours are up to date ${am ? 'as the day starts' : 'today'} — notes written, meetings planned, links and dates in order. It makes everyone's work easier.`,
    '',
    ...(earned.length ? [`You earned a badge: ${earned.map(badgeText).join(', ')}. Well done!`, ''] : []),
    streakLine,
    ...(score !== null ? ['', `Your effectiveness score today: ${score}/100.`] : []),
    '',
    portfolioLink,
    '',
    'Thanks again,',
    sign,
  ].join('\n');
  const html = page(
    earned.length ? `${badgeText(earned[earned.length - 1])}!` : 'Everything is up to date — thank you',
    `<p style="margin:0 0 12px">Hi ${esc(first(se.name))}, ${am ? 'good morning, and thank you' : 'thank you'}: all ${plural(povs.length, 'POV')} of yours are up to date ${am ? 'as the day starts' : 'today'} — notes written, meetings planned, links and dates in order. It makes everyone’s work easier.</p>
${earned.length ? `<div style="background:#fef9c3;border:1px solid #fde68a;border-radius:8px;padding:12px 14px;margin:0 0 12px;font-weight:600">You earned ${earned.map((b) => esc(badgeText(b))).join(', ')}. Well done!</div>` : ''}
<p style="margin:0 0 12px">${esc(streakLine)}</p>
${score !== null ? `<p style="margin:0 0 12px;color:#6b7280">Your effectiveness score today: <b style="color:#111827">${score}/100</b>.</p>` : ''}
${portfolioLink ? `<p style="margin:0 0 12px">${button(portfolioLink, 'Open your POVs')}</p>` : ''}
<p style="margin:16px 0 0">Thanks again,<br>${esc(sign)}</p>`,
    foot,
  );
  return { subject, text, html, ok: true };
}

/**
 * The supervisor's summary. `ses` is [{ name, ok, items, schedule: { ok, n }, streak, badges, running, late, povs:
 * [{ customer, link, items }] }]; `weekly` adds { days, okDays } for each SE and says the week.
 */
export function summaryMail({ to, org, ses, weekly = false, day, insightsLink = '', weekFrom = '', when = 'evening', days = null, reviews = 0, todoLink = '' }) {
  const am = when === 'morning';
  const okCount = ses.filter((s) => (weekly ? s.okDays === s.days && s.days : s.ok)).length;
  const subject = weekly ? `Your team’s week: ${okCount} of ${ses.length} SEs kept every POV up to date` : `Your team ${am ? 'this morning' : 'today'}: ${okCount} of ${ses.length} SEs up to date`;
  // Running POVs on schedule, as a count: never a score.
  const sched = (s) => (s.schedule?.n ? `${s.schedule.ok}/${s.schedule.n}` : '—');
  const status = (s) => (weekly ? `${s.okDays}/${s.days} days up to date` : s.ok ? 'Up to date' : `${plural(s.items, 'thing')} to update`);
  const sorted = [...ses].sort((a, b) => (weekly ? a.okDays / (a.days || 1) - b.okDays / (b.days || 1) : b.items - a.items) || a.name.localeCompare(b.name));
  const text = [
    `Hi ${first(to.name)},`,
    '',
    weekly ? `Your team's week (${weekFrom} to ${day}):` : am ? `Your team as ${day} starts: what each SE has to put right today.` : `Your team at the end of ${day}:`,
    '',
    ...sorted.map((s) => `• ${s.name}: ${status(s)} · on schedule ${sched(s)} · streak ${plural(s.streak, 'day')} · ${s.running} running${s.late ? `, ${s.late} late` : ''}${s.badges.length ? ` · ${s.badges.map((b) => b.icon).join('')}` : ''}${weekly && s.earned?.length ? ` · earned ${s.earned.map(badgeText).join(', ')}` : ''}`),
    '',
    ...(weekly ? [] : sorted.filter((s) => s.povs.some((p) => p.items.length)).flatMap((s) => [`${s.name}:`, ...s.povs.filter((p) => p.items.length).map((p) => `  ${p.customer}: ${p.items.map((i) => i.action).join('; ')}\n    ${p.link}`), ''])),
    reviews ? `${plural(reviews, 'update')} from your team to read: ${todoLink}` : '',
    insightsLink ? `Every SE's figures and every POV: ${insightsLink}` : '',
    '',
    `— ${org}`,
  ].join('\n');
  const cell = 'padding:8px 10px;border-bottom:1px solid #e5e7eb;vertical-align:top';
  const html = page(
    weekly ? 'Your team’s week' : am ? 'Your team this morning' : 'Your team today',
    `<p style="margin:0 0 14px">Hi ${esc(first(to.name))}, ${weekly ? `your team’s week, ${esc(weekFrom)} to ${esc(day)}` : am ? `your team as ${esc(day)} starts` : `your team at the end of ${esc(day)}`}: <b>${okCount} of ${ses.length}</b> SEs ${weekly ? 'kept every POV up to date all week' : 'have every POV up to date'}.</p>
${reviews ? `<p style="margin:0 0 14px"><a href="${esc(todoLink)}" style="color:${ACCENT};font-weight:600">${plural(reviews, 'update')} from your team to read</a></p>` : ''}
<table role="presentation" width="100%" style="border-collapse:collapse;font-size:14px">
<tr style="color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:.04em"><td style="${cell}">SE</td><td style="${cell}">${weekly ? 'Week' : 'Today'}</td><td style="${cell};text-align:right">On schedule</td><td style="${cell};text-align:right">Streak</td><td style="${cell};text-align:right">POVs</td></tr>
${sorted
  .map(
    (s) => `<tr><td style="${cell}"><b>${esc(s.name)}</b>${s.badges.length ? ` <span title="${esc(s.badges.map((b) => b.label).join(', '))}">${s.badges.map((b) => b.icon).join('')}</span>` : ''}${weekly && s.earned?.length ? `<div style="font-size:12px;color:#92400e">earned ${esc(s.earned.map(badgeText).join(', '))}</div>` : ''}</td>
<td style="${cell};color:${(weekly ? s.okDays === s.days : s.ok) ? '#047857' : '#b91c1c'}">${esc(status(s))}</td>
<td style="${cell};text-align:right">${esc(sched(s))}</td>
<td style="${cell};text-align:right">${s.streak} d</td>
<td style="${cell};text-align:right">${s.running}${s.late ? ` <span style="color:#b91c1c">· ${s.late} late</span>` : ''}</td></tr>`,
  )
  .join('')}
</table>
${
  weekly
    ? ''
    : sorted
        .filter((s) => s.povs.some((p) => p.items.length))
        .map(
          (s) => `<h2 style="font-size:15px;margin:18px 0 6px">${esc(s.name)}</h2>${s.povs
            .filter((p) => p.items.length)
            .map((p) => `<div style="margin:0 0 6px"><a href="${esc(p.link)}" style="color:${ACCENT};font-weight:600">${esc(p.customer)}</a> <span style="color:#6b7280;font-size:13px">— ${esc(p.items.map((i) => i.action).join('; '))}</span></div>`)
            .join('')}`,
        )
        .join('')
}
${insightsLink ? `<p style="margin:18px 0 0">${button(insightsLink, 'Open Insights')}</p>` : ''}`,
    `Sent by ${esc(org)} ${am ? 'at the start' : when === 'afternoon' ? 'in the afternoon' : 'at the end'} of ${daysWords(days).replace(/^each (?!working)/, '')}${weekly ? ', and each week' : ''} to the SEs’ supervisor. You can turn these emails off for your team in Settings → Daily emails.`,
  );
  return { subject, text, html };
}
