// The top of the Portfolio: a hello, what the quarter looks like in a sentence, and the team's faces. Counted from the
// same figures as the report card; it names people only for what went well.
import { esc, acvText, faceTone, firstNames, initials, quarterLabel } from '../core.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');
export const greeting = (h) => (h < 5 ? ['Still up', '🌙'] : h < 12 ? ['Good morning', '☀️'] : h < 18 ? ['Good afternoon', '👋'] : ['Good evening', '🌙']);

/** The quarter in a sentence or two. `needs`: POVs that need the viewer now. */
export function sayQuarter(card, { needs = 0, open = 0 } = {}) {
  const out = [];
  if (card) {
    const { span, team, people, self } = card;
    const { count, acv } = team.won;
    const short = firstNames(people);
    const one = !self && people.length === 1;
    const who = self ? 'You have' : one ? `${esc(short[people[0].id])} has` : 'Your team has';
    if (count) {
      out.push(`${who} won <b>${plural(count, 'POV')}</b>${acv ? ` worth <b>${esc(acvText(acv))}</b>` : ''} this quarter 🎉`);
      const won = people.filter((p) => p.won.count).sort((a, b) => a.name.localeCompare(b.name));
      if (!self && !one && won.length && won.length <= 4) out.push(`Well done, ${esc(and(won.map((p) => short[p.id])))}!`);
    } else if (team.pipeline.count) out.push(`<b>${plural(team.pipeline.count, 'POV')}</b>${team.pipeline.acv ? ` worth <b>${esc(acvText(team.pipeline.acv))}</b>` : ''} can still close this quarter 💪`);
    if (self && card.team.streak > 1) out.push(`Everything up to date <b>${card.team.streak} days</b> in a row 🔥`);
    const left = span.days - span.day;
    if (left <= 14) out.push(left <= 0 ? `Today is the last day of ${esc(quarterLabel(span.quarter))}.` : `${plural(left, 'day')} left in ${esc(quarterLabel(span.quarter))}.`);
  }
  if (!needs && open) out.push('Nothing needs you right now ☕');
  return out.map((t) => (/[.!]$/.test(t) || /\p{Extended_Pictographic}\uFE0F?$/u.test(t) ? t : `${t}.`)).join(' ');
}

export function helloHtml({ user, card, needs, open, action = '', now = new Date() }) {
  const [hi, icon] = greeting(now.getHours());
  const people = card && !card.self && card.people.length > 1 ? [...card.people].sort((a, b) => a.name.localeCompare(b.name)) : [];
  const short = firstNames(people);
  const shown = people.length > 12 ? people.slice(0, 11) : people;
  const first = String(user?.name ?? '').trim().split(/\s+/)[0] ?? '';
  return `<section class="pf-hello">
    <div class="pf-hi"><h1>${hi}${first ? `, ${esc(first)}` : ''} <span aria-hidden="true">${icon}</span></h1><p>${sayQuarter(card, { needs, open })}</p></div>
    ${shown.length ? `<div class="pf-faces" role="group" aria-label="Your team: pick one to see only their POVs">${shown.map((p) => `<button type="button" data-rc-se="${esc(p.id)}" title="Show only ${esc(p.name)}’s POVs"><span class="face" data-tone="${faceTone(p.name)}" aria-hidden="true">${esc(initials(p.name))}</span><span>${esc(short[p.id])}</span></button>`).join('')}${people.length > shown.length ? `<span class="small muted">+${people.length - shown.length}</span>` : ''}</div>` : ''}
    ${action}
  </section>`;
}
