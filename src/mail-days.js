/**
 * Which working days a person gets their Kendra emails on. Their supervisor says the fewest a week (for the team, or
 * for one person); within that, each person picks their own days. Until they pick, every working day.
 */
export const WORK_DAYS = [1, 2, 3, 4, 5];
const NAMES = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
/** The days as a sorted list of 1 (Monday) to 5 (Friday), or null when there is none. */
export function cleanDays(v) {
  const out = Array.isArray(v) ? [...new Set(v.map(Number))].filter((d) => WORK_DAYS.includes(d)).sort() : [];
  return out.length ? out : null;
}
export const cleanMin = (v) => (WORK_DAYS.includes(Number(v)) && v !== null && v !== '' ? Number(v) : null);
/** { days, min, minFrom: 'person' | 'team' | '', own }: `own` is what they picked, topped up when the minimum went up since. */
export function mailPlan(person, boss = null) {
  const mine = cleanMin(person?.prefs?.mailMin ?? null);
  const team = cleanMin(boss?.prefs?.teamMailMin ?? null);
  const min = mine ?? team ?? (boss ? 5 : 1);
  const own = cleanDays(person?.prefs?.mailDays);
  const days = own ? [...own] : [...WORK_DAYS];
  // Spread over the week: the days that are not next to one another first.
  for (const d of [1, 3, 5, 2, 4]) if (days.length < min && !days.includes(d)) days.push(d);
  return { days: days.sort(), min, minFrom: mine ? 'person' : team ? 'team' : '', own };
}
/** "each working day", or "each Mon, Wed and Fri". */
export function daysWords(days) {
  if (!days || days.length >= 5) return 'each working day';
  const n = days.map((d) => NAMES[d]);
  return `each ${n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0]}`;
}
