/**
 * An SE falling behind: something urgent on their list has stood there for 5 working days. Counted at the daily check,
 * one thing at a time, so it is never about how long the list is, and weekends do not count. Their manager is told once,
 * with what it is, and again only if it is still so a week later. Kept in `seDaily` as `behind`:
 * { [seId]: { items: { "opp|key": n }, told: day } }.
 */
export const BEHIND_DAYS = 5;
const AGAIN_DAYS = 7;
const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** The urgent things on an SE's list: [{ id, customer, text }]. */
export const urgentOf = (povs) => povs.flatMap((p) => p.items.filter((i) => i.level === 'bad').map((i) => ({ id: `${p.id}|${i.key}`, customer: p.customer, text: i.text })));

/** Those that have stood for 5 working days or more, the longest first, with their days. */
export const waitedOf = (kept, povs) => urgentOf(povs).map((u) => ({ ...u, days: kept?.items?.[u.id] ?? 0 })).filter((u) => u.days >= BEHIND_DAYS).sort((a, b) => b.days - a.days);

/** One working day's check: what to keep, and what to tell the manager now ([] for nothing). */
export function behindStep(kept, povs, day) {
  const items = Object.fromEntries(urgentOf(povs).map((u) => [u.id, (kept?.items?.[u.id] ?? 0) + 1]));
  const waited = waitedOf({ items }, povs);
  const tell = waited.length > 0 && (!kept?.told || gap(kept.told, day) >= AGAIN_DAYS);
  const told = !waited.length ? '' : tell ? day : kept.told;
  return { state: { items, ...(told ? { told } : {}) }, tell: tell ? waited : [] };
}

/** What the manager reads. */
export function behindText(name, waited) {
  const some = waited.slice(0, 2).map((w) => `${w.customer}: ${w.text.length > 80 ? `${w.text.slice(0, 77).trimEnd()}…` : w.text}`).join(' · ');
  return `${name} may need a hand: ${waited.length} urgent thing${waited.length === 1 ? '' : 's'} waiting ${BEHIND_DAYS} working days or more. ${some}${waited.length > 2 ? ` · and ${waited.length - 2} more` : ''}`;
}
