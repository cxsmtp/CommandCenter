// The quarter's report card on the Portfolio: the SE's own work, or their team's, counted from the records only.
// Each figure opens what it is counted from (the POVs behind it) and how it is counted.
import { oppTitle, esc, openDialog, closeDialog, quarterLabel, acvText, stageBadge } from '../core.js';

const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);
const tone = (p) => (p === null ? '' : p >= 100 ? 'ok' : p >= 70 ? 'warn' : 'bad');

/** A bar to the target, with a tick where the quarter's pace puts it today. */
function bar(value, target, pace) {
  if (!target) return '';
  const w = Math.min(100, pct(value, target));
  const at = Math.min(100, pct(pace, target));
  return `<div class="rc-bar" aria-hidden="true"><i class="${value >= pace ? 'ok' : 'warn'}" style="width:${w}%"></i><b style="left:${at}%" title="Where today’s pace puts it"></b></div>`;
}

const HOW = {
  won: 'POVs whose stage became Won this quarter (the day it changed; a POV moved to Won with no change recorded counts on its end date). The tick on the bar is where an even pace through the quarter puts you today.',
  acv: 'The ACV of those POVs, as given on each POV. A won POV with no ACV adds nothing.',
  pipeline: 'Open POVs whose closing quarter (as in Salesforce) is this quarter, and their ACV. Coverage is that ACV over the ACV still to win for the target.',
  winRate: 'Won over Won + Lost, for POVs decided in the last 12 months. Cancelled POVs are not counted.',
  onTime: 'POVs completed, won or lost this quarter, and how many of them were closed by the end date agreed when they started (2 days’ grace). Moving the end date does not make a late POV on time; each move is shown.',
  upToDate: 'Open POVs with nothing to put right today: the same check as the end-of-day email (task link, closing quarter, dates, tenant, notes, next meeting, your manager’s notes…).',
  meetings: 'Customer meetings held this quarter: marked held, or with their notes written.',
};

const ICON = { won: '🏆', acv: '💰', pipeline: '🎯', winRate: '📈', onTime: '⏱️', upToDate: '✅', meetings: '🤝' };
/** The figures as tiles. */
function tiles(f, { self }) {
  const t = f.target;
  const wonP = t.wins ? pct(f.won.count, t.wins) : null;
  const acvP = t.acv ? pct(f.won.acv, t.acv) : null;
  // The line under each number is on hover (and shown on wide screens), so the card stays one short row.
  const tile = (key, label, value, sub, extra = '', cls = '') => `<button type="button" class="rc-tile ${cls}" data-rc="${key}" title="${String(sub).replace(/<[^>]*>/g, '').replace(/"/g, '&quot;')}"><span class="rc-l"><i class="rc-i" aria-hidden="true">${ICON[key]}</i>${label}</span><span class="rc-v">${value}</span>${extra}<span class="rc-s">${sub}</span></button>`;
  return [
    tile('won', 'POVs won', t.wins !== null ? `${f.won.count} <small>of ${t.wins}</small>` : `${f.won.count}`, t.wins !== null ? (f.won.count >= t.wins ? 'Target reached' : `${t.wins - f.won.count} to go · pace says ${f.pace.wins} by today`) : 'Won this quarter', bar(f.won.count, t.wins, f.pace.wins), tone(wonP)),
    tile('acv', 'ACV won', t.acv !== null ? `${acvText(f.won.acv)} <small>of ${acvText(t.acv)}</small>` : acvText(f.won.acv), t.acv !== null ? (f.won.acv >= t.acv ? 'Target reached' : `${acvText(t.acv - f.won.acv)} to go`) : 'Of the POVs won this quarter', bar(f.won.acv, t.acv, f.pace.acv), tone(acvP)),
    tile('pipeline', 'Closing this quarter', `${f.pipeline.count} <small>· ${acvText(f.pipeline.acv)}</small>`, f.pipeline.coverage !== null ? `covers ${f.pipeline.coverage}% of the ${acvText(f.pipeline.left)} left` : f.pipeline.left === 0 ? 'Target already reached' : 'open POVs, as in Salesforce', '', f.pipeline.coverage === null ? '' : f.pipeline.coverage >= 100 ? 'ok' : 'warn'),
    tile('winRate', 'Win rate', f.winRate.pct !== null ? `${f.winRate.pct}%` : '—', f.winRate.decided ? `${f.winRate.won} won of ${f.winRate.decided} decided · 12 months` : 'None decided in 12 months'),
    tile('onTime', 'Closed on time', f.onTime.total ? `${f.onTime.ok} <small>of ${f.onTime.total}</small>` : '—', f.onTime.total ? 'by the agreed end date, this quarter' : 'None closed this quarter', '', f.onTime.total ? (f.onTime.ok === f.onTime.total ? 'ok' : 'warn') : ''),
    tile('upToDate', 'Up to date today', f.upToDate.total ? `${f.upToDate.ok} <small>of ${f.upToDate.total}</small>` : '—', self && f.streak ? `${f.streak}-day streak` : f.upToDate.total ? 'open POVs with nothing to fix' : 'No open POVs', '', f.upToDate.total ? (f.upToDate.ok === f.upToDate.total ? 'ok' : 'bad') : ''),
    tile('meetings', 'Meetings held', `${f.meetings.count}`, 'with customers, this quarter'),
  ].join('');
}

/** The report card: the viewer's own quarter, or their team's with a line per SE. */
export function reportCardHtml(card, { open = false } = {}) {
  if (!card) return '';
  const { span, team, people, self } = card;
  const who = self ? 'Your quarter' : people.length === 1 ? people[0].name : `Your team · ${people.length} SEs`;
  const left = span.days - span.day;
  const perSe = !self && people.length > 1
    ? `<details class="rc-fold" ${open ? 'open' : ''}><summary>Each SE</summary><div class="table-wrap"><table class="itable rc-table"><thead><tr><th>SE</th><th class="n">Won</th><th class="n">ACV won</th><th class="n">Closing this quarter</th><th class="n">Win rate</th><th class="n">On time</th><th class="n">Up to date</th><th class="n">Streak</th></tr></thead><tbody>${people.map((p) => `<tr><td><button type="button" class="linkish" data-rc-se="${esc(p.id)}" title="Show only their POVs">${esc(p.name)}</button></td><td class="n" data-sort="${p.won.count}">${p.won.count}${p.target.wins !== null ? ` <span class="muted">/ ${p.target.wins}</span>` : ''}</td><td class="n" data-sort="${p.won.acv}">${acvText(p.won.acv)}${p.target.acv !== null ? ` <span class="muted">/ ${acvText(p.target.acv)}</span>` : ''}</td><td class="n" data-sort="${p.pipeline.acv}">${p.pipeline.count} · ${acvText(p.pipeline.acv)}</td><td class="n" data-sort="${p.winRate.pct ?? -1}">${p.winRate.pct !== null ? `${p.winRate.pct}% <span class="muted small">(${p.winRate.won}/${p.winRate.decided})</span>` : '—'}</td><td class="n">${p.onTime.total ? `${p.onTime.ok}/${p.onTime.total}` : '—'}</td><td class="n ${p.upToDate.total && p.upToDate.ok < p.upToDate.total ? 'bad-t' : ''}">${p.upToDate.total ? `${p.upToDate.ok}/${p.upToDate.total}` : '—'}</td><td class="n">${p.streak ? `${p.streak} d` : '—'}</td></tr>`).join('')}</tbody></table></div></details>`
    : '';
  return `<section class="panel rc" aria-label="Report card">
    <div class="rc-head"><h2>${esc(quarterLabel(span.quarter))} report card <span class="muted">· ${esc(who)}</span></h2><span class="small muted">Day ${span.day} of ${span.days} · ${left} day${left === 1 ? '' : 's'} left${card.canTarget && ((team.target?.wins ?? null) !== null || (team.target?.acv ?? null) !== null) ? ' · <a href="#/settings/targets">Targets</a>' : ''} · <button type="button" class="linkish" data-rc="how">How it is counted</button></span></div>
    <div class="rc-tiles">${tiles(team, { self })}</div>
    ${perSe}
  </section>`;
}

/** Each tile opens the POVs it is counted from. */
export function wireReportCard(main, card, { rows, onSe }) {
  if (!card) return;
  const name = Object.fromEntries((rows ?? []).map((r) => [r.owner.id, r.owner.name]));
  const showOwner = !card.self;
  const f = card.team;
  const list = (items, cols) => (items.length
    ? `<table class="itable"><thead><tr><th>POV</th>${showOwner ? '<th>SE</th>' : ''}${cols.map(([h]) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${items.map((x) => `<tr><td><a href="#/opp/${esc(x.id)}">${esc(oppTitle(x))}</a></td>${showOwner ? `<td>${esc(name[x.ownerId] ?? '')}</td>` : ''}${cols.map(([, v]) => `<td>${v(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    : '<p class="muted">None.</p>');
  const views = {
    won: ['POVs won', () => list(f.won.list, [['Won on', (x) => esc(x.at)], ['ACV', (x) => esc(acvText(x.acv) || '—')]])],
    acv: ['ACV won', () => list(f.won.list, [['Won on', (x) => esc(x.at)], ['ACV', (x) => esc(acvText(x.acv) || 'not given')]])],
    pipeline: ['Closing this quarter', () => list(f.pipeline.list, [['Stage', (x) => stageBadge(x.stage)], ['End date', (x) => esc(x.endDate || '—')], ['ACV', (x) => esc(acvText(x.acv) || 'not given')]])],
    winRate: ['Win rate', () => list(f.winRate.list, [['Result', (x) => (x.stage === 'won' ? '<span class="ok-t">Won</span>' : '<span class="bad-t">Lost</span>')], ['On', (x) => esc(x.at)]])],
    onTime: ['Closed on time', () => list(f.onTime.list, [['Agreed end', (x) => `${esc(x.endDate)}${x.moves ? `<div class="small muted">moved ${x.moves}×${x.movedTo ? ` to ${esc(x.movedTo)}` : ''}</div>` : ''}`], ['Closed on', (x) => esc(x.at)], ['', (x) => (x.late ? `<span class="bad-t">${x.late} days late</span>` : '<span class="ok-t">On time</span>')]])],
    upToDate: ['Up to date today', () => list(f.upToDate.list, [['To put right', (x) => (x.items.length ? `<span class="bad-t">${esc(x.items.slice(0, 3).join(' · '))}${x.items.length > 3 ? ` (+${x.items.length - 3})` : ''}</span>` : '<span class="ok-t">Nothing</span>')]])],
    meetings: ['Meetings held', () => list(f.meetings.list, [['Meeting', (x) => esc(x.title)], ['On', (x) => esc(x.date)]])],
  };
  const how = () => `<table class="itable"><thead><tr><th>Figure</th><th>How it is counted</th></tr></thead><tbody>${Object.entries(views).map(([k, [label]]) => `<tr><td><b>${esc(label)}</b></td><td class="small">${esc(HOW[k])}</td></tr>`).join('')}</tbody></table><p class="small muted">Targets are set per quarter by an Admin (one for every SE, and per person) or by a supervisor for their team. A team’s target is the sum of its SEs’. Nothing here is estimated: every figure is counted from the POVs’ stages, dates, meetings and ACV.</p>`;
  const shut = () => { for (const x of document.querySelectorAll('#dialog [data-close], #dialog a[href^="#/opp/"]')) x.addEventListener('click', () => closeDialog()); };
  for (const b of main.querySelectorAll('[data-rc]')) b.addEventListener('click', () => {
    const k = b.dataset.rc;
    if (k === 'how') return openDialog(`<div class="dbody"><h2>How the report card is counted</h2>${how()}</div><div class="dialog-actions"><button class="btn primary" data-close>Close</button></div>`, { wide: true, onOpen: shut });
    const [label, body] = views[k];
    openDialog(`<div class="dbody"><h2>${esc(label)} <span class="muted">· ${esc(quarterLabel(card.span.quarter))}</span></h2><p class="small muted">${esc(HOW[k])}</p>${body()}</div><div class="dialog-actions"><button class="btn primary" data-close>Close</button></div>`, { wide: true, onOpen: shut });
  });
  for (const b of main.querySelectorAll('[data-rc-se]')) b.addEventListener('click', () => onSe(b.dataset.rcSe));
  main.querySelector('.rc-fold')?.addEventListener('toggle', (e) => onSe(null, e.target.open));
}
