/**
 * Who the SE works with on a POV: the customer directly, or a partner (a reseller, a service provider) who is the main
 * technical contact and passes things on.
 *
 *   isVia(opp), viaName(opp)      whether the SE's answer is "a partner", and what to call them
 *   contactSigns(opp, people)     people in the tenant who do not look like the customer's, for the SE to say who they are
 *   setContact, setWho            the SE's answers, on the POV
 *
 * Kendra only points at signs; nothing changes until the SE answers. No answer is the same as working directly with the
 * customer. The matching is loose on purpose: when an address could be the customer's, it is taken to be.
 */
import { randomUUID } from 'node:crypto';

const text = (v, n) => String(v ?? '').trim().slice(0, n);
const plain = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const wordsOf = (v) => plain(v).split(/[^a-z0-9]+/).filter(Boolean);
/** Words that name no company by themselves. */
const COMMON = new Set('the and of for de la group groupe holding holdings bank company corp corporation inc llc ltd limited plc gmbh sa ag nv bv spa srl pty pvt private public co services service solutions solution technologies technology tech systems system software digital global international national consulting security cyber cloud data info mail email online web pov poc checkmarx partner'.split(' '));
/** The parts of a domain that say a country or a kind, not a name. */
const SUFFIX = new Set('com co net org gov edu ac io ai app dev cloud info biz eu mil int gob gouv govt nic or ne go example test local'.split(' '));
const PERSONAL = new Set('gmail.com googlemail.com outlook.com hotmail.com live.com msn.com yahoo.com ymail.com icloud.com me.com mac.com proton.me protonmail.com aol.com gmx.com gmx.de gmx.net web.de mail.com mail.ru yandex.com yandex.ru qq.com 163.com 126.com zoho.com fastmail.com rediffmail.com'.split(' '));
const MACHINE = /^(no-?reply|service-account|svc|ci|cicd|jenkins|github|gitlab|azure|bot|automation|admin@cxone)([-_.+@]|$)/;

/** The name in a domain: "mail.contoso-services.co.uk" → ["contososervices", "contoso", …]. */
function namesIn(domain) {
  const parts = plain(domain).split('.');
  const own = parts.slice(0, -1).filter((p, i, a) => !(SUFFIX.has(p) && (i > 0 || a.length > 1)) && !['mail', 'www', 'corp', 'ext', 'external'].includes(p));
  return [...new Set(own.flatMap((p) => [p.replace(/-/g, ''), ...p.split('-')]))].filter((p) => p.length > 1 && !COMMON.has(p));
}

/** Whether a domain could be this company's: a word of its name, its initials, or the start of it. */
export function looksLike(domain, name, { exact = false } = {}) {
  const all = wordsOf(name);
  const words = all.filter((w) => w.length > 2 && !COMMON.has(w));
  if (exact) return namesIn(domain).some((n) => words.some((w) => w.length > 3 && (n === w || n.startsWith(w))));
  const joined = all.join('');
  const initials = [all, all.filter((w) => !['the', 'and', 'of', 'for', 'de', 'la'].includes(w))].map((l) => l.map((w) => w[0]).join('')).filter((x) => x.length > 1);
  return namesIn(domain).some(
    (n) =>
      words.some((w) => (w.length > 3 ? n.includes(w) : n.startsWith(w))) ||
      (n.length > 2 && joined.includes(n)) ||
      initials.some((i) => n === i || (i.length > 2 && n.startsWith(i))) ||
      Boolean(words[0] && words[0].length > 4 && n.startsWith(words[0].slice(0, 5))),
  );
}

/** What a domain is called when nobody said: "contoso-services.com" → "Contoso Services". */
export const nameOfDomain = (domain) => {
  const part = String(domain ?? '').split('.').slice(0, -1).filter((p, i, a) => !(SUFFIX.has(p) && a.length > 1) && p !== 'mail').pop() ?? '';
  return part.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
};

export const isVia = (opp) => opp?.techContact?.lead === 'partner';
/** What to call who the SE follows up with: the partner's name, "the partner", or "the customer". */
export const viaName = (opp) => (isVia(opp) ? opp.techContact.partner || 'the partner' : 'the customer');
/** The partner's people on the POV. */
export const partnerPeople = (opp) => (opp?.stakeholders ?? []).filter((p) => p.side === 'partner');

/** "via Contoso", "through a reseller", "partner: Contoso" written in an opportunity's name or the POC task's subject. */
function saidInName(v) {
  const m = /(?:\bvia\b|\bthrough\b|\bc\/o\b|\bpartner\b(?:\s+led)?)\s*[:–-]?\s*([A-Z][\w&.]*(?:\s+[A-Z][\w&.]*)?)?/.exec(String(v ?? '')) ?? /\bpartner\b/i.exec(String(v ?? ''));
  return m ? { said: true, name: m[1] ?? '' } : null;
}

/**
 * What points at a partner on this POV.
 * @param {object[]} users the tenant's people (src/collector.js peopleActivity().users)
 * @param {{ inside?: string[], partners?: Set<string> }} known our own email domains; domains said to be a partner's on other POVs
 * @returns {{ people: object[], waiting: number, name: { text: string, name: string }|null, ask: boolean }}
 *   `people`: one entry per domain (per address for personal mail), with who they are once the SE said it
 */
export function contactSigns(opp, users = [], { inside = [], partners = new Set() } = {}) {
  const sf = opp.salesforce ?? {};
  const oppNames = [opp.name, sf.name].filter(Boolean);
  // Not named yet (it comes with the next Salesforce read): nothing to compare an address with.
  const customer = opp.customerFromSf ? String(sf.account ?? '') : [opp.customer, sf.account].filter(Boolean).join(' / ');
  const customerNames = customer.split(' / ').filter((x) => wordsOf(x).length);
  const theirs = new Set((opp.stakeholders ?? []).filter((p) => p.side === 'customer' && p.email).map((p) => p.email.toLowerCase().split('@')[1]));
  const ours = new Set([...inside, 'checkmarx.com']);
  const who = Object.fromEntries((opp.contactWho ?? []).map((x) => [x.key, x.is]));
  const groups = new Map();
  for (const u of users) {
    const email = String(u.email || (String(u.username ?? '').includes('@') ? u.username : '')).trim().toLowerCase();
    const domain = email.split('@')[1];
    if (!domain || u.enabled === false || MACHINE.test(email) || ours.has(domain) || /(^|\.)checkmarx\./.test(domain)) continue;
    const personal = PERSONAL.has(domain);
    const key = personal ? email : domain;
    if (!groups.has(key)) groups.set(key, { key, domain, personal, people: [] });
    groups.get(key).people.push({ name: u.name || '', email, lastActiveAt: u.lastActiveAt ?? null });
  }
  const people = [];
  for (const g of customerNames.length ? groups.values() : []) {
    const inName = !g.personal && oppNames.some((n) => looksLike(g.domain, n, { exact: true })) && !customerNames.some((n) => looksLike(g.domain, n));
    const elsewhere = !g.personal && partners.has(g.domain);
    const ofPartner = !g.personal && isVia(opp) && opp.techContact.partner && looksLike(g.domain, opp.techContact.partner);
    const is = who[g.key] ?? (ofPartner ? 'partner' : '');
    if (!is && !g.personal && !inName && !elsewhere && (theirs.has(g.domain) || customerNames.some((n) => looksLike(g.domain, n)))) continue;
    if (!is && g.personal && (opp.stakeholders ?? []).some((p) => p.side !== 'internal' && p.email?.toLowerCase() === g.key)) continue;
    const why = inName ? 'The opportunity’s name has this name in it' : elsewhere ? 'A partner on another POV' : g.personal ? 'A personal address: it does not say who they work for' : `Nothing like “${opp.customer}”`;
    g.people.sort((a, b) => String(b.lastActiveAt ?? '').localeCompare(String(a.lastActiveAt ?? '')));
    people.push({ key: g.key, personal: g.personal, n: g.people.length, people: g.people.slice(0, 5), likely: inName || elsewhere, why, is, name: g.personal ? '' : nameOfDomain(g.domain) });
  }
  people.sort((a, b) => Number(Boolean(a.is)) - Number(Boolean(b.is)) || Number(b.likely) - Number(a.likely) || b.n - a.n);
  const hit = [['The opportunity’s name', oppNames[0]], ['The POC task in Salesforce', sf.subject]].map(([where, v]) => ({ where, v, found: saidInName(v) })).find((x) => x.found);
  const name = hit ? { text: `${hit.where} says “${hit.v}”`, name: hit.found.name } : null;
  const waiting = people.filter((p) => !p.is).length;
  // Asked of the SE only while they have not said who the main technical contact is.
  const ask = !opp.techContact?.lead && Boolean(waiting || name || people.some((p) => p.is === 'partner'));
  return { people, waiting, name, ask };
}

/** The one line on the SE's to-do list, or null: a question, never something overdue. */
export function contactQuestion(opp, signs) {
  if (!signs?.ask || !['first_call', 'discovery', 'technical', 'on_hold', 'pov', 'completed'].includes(opp.stage)) return null;
  const open = signs.people.filter((p) => !p.is);
  const partner = signs.people.find((p) => p.is === 'partner');
  const said = open.length
    ? `${open.slice(0, 2).map((p) => p.key).join(' and ')}${open.length > 2 ? ` and ${open.length - 2} more` : ''} ${open.length === 1 ? 'has' : 'have'} access to the tenant: the customer’s, or a partner’s?`
    : partner ? `${partner.name || partner.key} is a partner with access to the tenant` : signs.name.text;
  return { level: 'info', key: 'tech-contact', text: said, action: 'Say who your main technical contact is (SFDC data)', how: 'You with the customer directly, or a partner? Your follow-ups are worded for whoever it is.', tab: 'sfdc' };
}

/** The SE's answer. `b`: { lead: 'direct'|'partner'|'', partner, contact: { name, email, title } }. Returns what changed, in words, or ''. */
export function setContact(opp, b) {
  const lead = ['direct', 'partner'].includes(b?.lead) ? b.lead : '';
  const partner = lead === 'partner' ? text(b.partner, 120) : '';
  const was = opp.techContact ?? {};
  const said = [];
  if ((was.lead ?? '') !== lead || (was.partner ?? '') !== partner) {
    if (lead) opp.techContact = { lead, partner, at: new Date().toISOString() };
    else delete opp.techContact;
    said.push(lead === 'partner' ? `The main technical contact is ${partner || 'a partner'}: follow-ups go through them` : lead ? 'The main technical contact is the SE, directly with the customer' : 'The main technical contact is not said any more');
  }
  const email = text(b?.contact?.email, 200).toLowerCase();
  if (lead === 'partner' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const name = text(b.contact.name, 120) || email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const list = (opp.stakeholders ??= []);
    const there = list.find((p) => p.email?.toLowerCase() === email);
    if (there && there.side === 'customer') {
      there.side = 'partner';
      said.push(`${there.name} is ${partner || 'the partner'}’s`);
    } else if (!there) {
      list.push({ id: randomUUID(), name, email, title: text(b.contact.title, 120), side: 'partner', povRole: 'Partner technical contact', notify: true, inDeck: true, invite: true });
      said.push(`Added ${name} (${partner || 'the partner'})`);
    }
  }
  return said.join('. ');
}

/** Who a domain (or a personal address) in the tenant is: 'customer', 'partner', 'other', or '' to ask again. */
export function setWho(opp, key, is) {
  const k = text(key, 200).toLowerCase();
  const list = (opp.contactWho ?? []).filter((x) => x.key !== k);
  if (['customer', 'partner', 'other'].includes(is)) list.push({ key: k, is, at: new Date().toISOString() });
  opp.contactWho = list.slice(-100);
  return `${k} ${{ customer: 'is the customer', partner: 'is a partner', other: 'is someone else' }[is] ?? 'is asked about again'}`;
}
