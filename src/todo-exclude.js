/**
 * To-dos a manager took off a POV, each with the reason: gone from every list, count, email and figure until it is put
 * back. Kept on the POV as `todoExcluded: { [key]: { at, by, byName, reason, text } }`.
 */
/** The POV's page and the to-do list name a few things differently: one key for both. */
const SAME = { stakeholders: 'stakeholder', salesforce: 'sf-link' };
export const todoKey = (key) => SAME[key] ?? String(key ?? '');
export const isExcluded = (opp, key) => Object.hasOwn(opp?.todoExcluded ?? {}, todoKey(key));
/** The items still asked for. */
export const stillAsked = (opp, items) => (opp?.todoExcluded ? items.filter((i) => !isExcluded(opp, i.key)) : items);
export const excludedOf = (opp) => Object.entries(opp?.todoExcluded ?? {}).map(([key, x]) => ({ key, text: x.text, reason: x.reason, by: x.byName, at: x.at })).sort((a, b) => b.at.localeCompare(a.at));
