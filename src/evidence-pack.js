/**
 * The customer evidence pack: one standalone HTML page (no scripts, prints to PDF) with each success criterion, how
 * it was proven (read from the customer's Checkmarx One, a linked scan, a demonstration, or confirmed by the SE, each
 * said as what it is), who it was shown to, and its timeline; the POV's screenshots at the end.
 * For the customer: no email address appears in it (a name stands in), and nothing an SE confirmed passes for tenant
 * proof.
 */
import { CATEGORIES } from './catalog.js';
import { CRITERION_STATUS, STAGES, progressOf, shownToText, povTeam } from './opportunities.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const day = (d) => (d ? new Date(String(d).length === 10 ? `${d}T12:00:00Z` : d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
/** An email address becomes the name in it: "jane.doe@acme.com" → "Jane Doe". */
export const noEmails = (s) => String(s ?? '').replace(/\b([A-Za-z0-9._%+-]+)@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, (_, local) => local.replace(/[._-]+/g, ' ').replace(/\b\w/g, (x) => x.toUpperCase()));
const t = (s) => esc(noEmails(s));

/** How a criterion was proven, as its kind and the words for it. */
export function proofKind(c) {
  if (c.status !== 'met') return null;
  if (c.proofType === 'demo') return { kind: 'demo', label: 'Demonstrated by the SE' };
  if (c.statusSource === 'tenant' && /linked scan|linked by/i.test(c.autoProof?.sentence ?? '')) return { kind: 'linked', label: 'A scan from the build, read from Checkmarx One' };
  if (c.statusSource === 'tenant') return { kind: 'tenant', label: 'Read from Checkmarx One' };
  return { kind: 'confirmed', label: 'Confirmed by the SE' };
}

/**
 * @param {object} opp            the POV (placed: criteria carry their category)
 * @param {object} o
 * @param {object} o.owner        the SE
 * @param {Function} o.timeline   (criterion) → [{ at, kind, what, by }] with names
 * @param {Array} o.screenshots   [{ caption, data: 'image/png;base64,…' }]
 * @param {string} o.stamp        when it was made, as the file name says it
 */
export function evidencePack(opp, { owner, timeline = () => [], screenshots = [], org = 'Kendra', stamp = '', categories = CATEGORIES, accountManager = '' } = {}) {
  const catLabel = Object.fromEntries([...categories, ['custom', 'Other']]);
  const p = progressOf(opp);
  const list = (opp.criteria ?? []).filter((c) => c.status !== 'na');
  const met = list.filter((c) => c.status === 'met');
  const open = list.filter((c) => c.status !== 'met');
  const kinds = { tenant: 0, linked: 0, demo: 0, confirmed: 0 };
  for (const c of met) kinds[proofKind(c).kind] += 1;
  const tally = [kinds.tenant && `${kinds.tenant} read from Checkmarx One`, kinds.linked && `${kinds.linked} by a scan from the build`, kinds.demo && `${kinds.demo} demonstrated by the SE`, kinds.confirmed && `${kinds.confirmed} confirmed by the SE`].filter(Boolean);

  const proofHtml = (c) => {
    const k = proofKind(c);
    if (!k) return '';
    const rows = [];
    if (k.kind === 'tenant' || k.kind === 'linked') {
      const a = c.autoProof;
      if (a?.sentence) rows.push(`<p>${t(a.sentence)}</p>`);
      else if (c.autoEvidence?.length) rows.push(`<p>${c.autoEvidence.map(t).join('<br>')}</p>`);
      const refs = (a?.refs ?? []).filter((r) => r.id || r.project);
      if (refs.length) rows.push(`<ul class="refs">${refs.map((r) => `<li>${r.kind === 'scan' ? 'Scan' : esc(r.kind || 'Item')} <code>${esc(String(r.id ?? '').slice(0, 8))}</code>${r.project ? ` · ${t(r.project)}` : ''}${r.at ? ` · ${day(r.at)}` : ''}${Number.isFinite(r.findings) ? ` · ${r.findings} findings` : ''}</li>`).join('')}</ul>`);
      const meta = [a?.where && `Where to see it: ${t(a.where)}`, (a?.at || a?.seenAt) && `Seen ${day(a.at || a.seenAt)}`].filter(Boolean);
      if (meta.length) rows.push(`<p class="muted small">${meta.join(' · ')}</p>`);
    }
    if (k.kind === 'demo' && c.demo) {
      const d = c.demo;
      rows.push(`<p>On ${day(d.date)}${d.environment ? ` in ${t(d.environment)}` : ''}${d.attendees ? `, to ${t(d.attendees)}` : ''}.</p>`);
      if (d.notes) rows.push(`<p class="muted">${t(d.notes).replace(/\n/g, '<br>')}</p>`);
      if (d.recordingUrl) rows.push(`<p class="small">Recording: <a href="${esc(d.recordingUrl)}">${esc(d.recordingUrl)}</a></p>`);
    }
    if (k.kind === 'confirmed') rows.push(`<p>${c.confirmNote ? t(c.confirmNote) : 'Shown during the POV.'} <span class="muted">(not read from the tenant)</span></p>`);
    return `<div class="proof proof-${k.kind}"><div class="kind">${esc(k.label)}</div>${rows.join('')}</div>`;
  };

  const card = (c, n) => {
    const shown = (c.shownTo ?? []).length ? shownToText(c) : '';
    const tl = timeline(c);
    return `<section class="crit ${c.status === 'met' ? 'met' : 'open'}">
  <div class="crit-head"><span class="n">${n}</span><div><h3>${esc(c.title)}</h3><div class="muted small">${esc(catLabel[c.category] ?? 'Other')}${c.priority === 'nice' ? ' · nice to have' : ' · must have'}${c.goal ? ` · goal: ${esc(c.goal)}` : ''}</div></div><span class="st st-${esc(c.status)}">${esc(c.proofType === 'demo' && c.status === 'met' ? 'Demonstrated' : CRITERION_STATUS[c.status] ?? c.status)}</span></div>
  ${c.statement && c.statement !== c.title ? `<p class="statement">${t(c.statement)}</p>` : ''}
  ${proofHtml(c)}
  ${shown ? `<p class="shown"><b>Shown to</b> ${t(shown.replace(/^Shown to /, ''))}</p>` : ''}
  ${c.evidenceLink ? `<p class="small">Evidence: <a href="${esc(c.evidenceLink)}">${esc(c.evidenceLink)}</a></p>` : ''}
  ${c.status !== 'met' && c.notes ? `<p class="muted small">${t(c.notes)}</p>` : ''}
  ${tl.length ? `<details${c.status === 'met' ? ' open' : ''}><summary>Timeline</summary><ol class="tl">${tl.map((e) => `<li><span class="w">${day(e.at)}</span><span>${t(e.what)}</span><span class="by">${t(e.by)}</span></li>`).join('')}</ol></details>` : ''}
</section>`;
  };

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(opp.customer)} — POV evidence pack</title>
<style>
  :root { --ink:#1b1f24; --muted:#646b73; --line:#e2dfd6; --accent:#0e8a8a; --good:#2f8a4c; --warn:#b7791f; }
  body { font: 14px/1.5 Aptos, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; color: var(--ink); margin: 0; background: #fff; }
  .page { max-width: 900px; margin: 0 auto; padding: 40px 32px; }
  header { border-bottom: 3px solid var(--accent); padding-bottom: 16px; margin-bottom: 20px; }
  h1 { margin: 0 0 4px; font-size: 26px; } h2 { font-size: 18px; margin: 30px 0 12px; } h3 { margin: 0; font-size: 15px; }
  .muted { color: var(--muted); } .small { font-size: 12px; }
  .answer { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 18px 0 8px; }
  .answer div { border: 1px solid var(--line); border-radius: 10px; padding: 12px; } .answer b { display: block; font-size: 24px; }
  .how { margin: 8px 0 0; }
  .crit { border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; margin: 0 0 12px; break-inside: avoid; }
  .crit.met { border-left: 4px solid var(--good); } .crit.open { border-left: 4px solid var(--line); }
  .crit-head { display: flex; gap: 12px; align-items: flex-start; } .crit-head > div { flex: 1; }
  .n { font-weight: 700; color: var(--muted); min-width: 22px; }
  .st { font-size: 12px; font-weight: 600; padding: 2px 10px; border-radius: 999px; border: 1px solid var(--line); white-space: nowrap; }
  .st-met { color: var(--good); border-color: var(--good); } .st-in_progress, .st-not_started { color: var(--warn); }
  .statement { font-style: italic; margin: 8px 0 0; }
  .proof { margin: 10px 0 0; padding: 10px 12px; background: #f7f6f2; border-radius: 8px; } .proof p { margin: 4px 0; }
  .proof .kind { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--accent); }
  .proof-confirmed .kind, .proof-demo .kind { color: var(--warn); }
  .refs { margin: 4px 0; padding-left: 18px; } code { font-size: 12px; }
  .shown { margin: 8px 0 0; }
  details { margin-top: 8px; } summary { cursor: pointer; font-size: 12px; color: var(--muted); }
  .tl { list-style: none; margin: 6px 0 0; padding: 0 0 0 12px; border-left: 2px solid var(--line); font-size: 12px; }
  .tl li { display: grid; grid-template-columns: 90px 1fr auto; gap: 10px; padding: 2px 0; } .tl .w, .tl .by { color: var(--muted); white-space: nowrap; }
  .shots { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; } .shots figure { margin: 0; break-inside: avoid; }
  .shots img { width: 100%; border: 1px solid var(--line); border-radius: 6px; } figcaption { font-size: 12px; color: var(--muted); }
  footer { margin-top: 36px; font-size: 12px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 10px; }
  @media (max-width: 640px) { .page { padding: 24px 16px; } .answer, .shots { grid-template-columns: 1fr; } .tl li { grid-template-columns: 1fr; gap: 0; } }
  @media print { .page { padding: 0; } details > summary { display: none; } details { display: block; } h2 { break-after: avoid; } }
</style></head><body><div class="page">
<header>
  <div class="muted">Checkmarx One proof of value · evidence pack</div>
  <h1>${esc(opp.customer)}</h1>
  <div class="muted">${esc(STAGES[opp.stage] ?? '')} · ${opp.startDate ? `${day(opp.startDate)}${opp.endDate ? ` – ${day(opp.endDate)}` : ''}` : ''} · ${povTeam(opp, owner, accountManager).map((x) => esc(x.name)).join(', ')}${stamp ? ` · prepared ${esc(stamp)}` : ''}</div>
</header>
<div class="answer">
  <div><b>${met.length} / ${list.length}</b>criteria proven</div>
  <div><b>${p.mustMet} / ${p.must}</b>must-haves proven</div>
  <div><b>${met.filter((c) => (c.shownTo ?? []).length).length}</b>with the people it was shown to</div>
</div>
${tally.length ? `<p class="how muted">How: ${tally.join(', ')}. What was read from Checkmarx One names the scans behind it; what the SE demonstrated or confirmed says so.</p>` : ''}
${met.length ? `<h2>Proven</h2>${met.map((c, i) => card(c, i + 1)).join('')}` : ''}
${open.length ? `<h2>Not proven yet</h2>${open.map((c, i) => card(c, met.length + i + 1)).join('')}` : ''}
${screenshots.length ? `<h2>Screenshots</h2><div class="shots">${screenshots.map((s) => `<figure><img alt="${t(s.caption)}" src="data:${esc(s.data)}"><figcaption>${t(s.caption)}</figcaption></figure>`).join('')}</div>` : ''}
<footer>${esc(org)} · read from the customer’s Checkmarx One through its API, as of the time above. Statuses set by the SE are stated as such.</footer>
</div></body></html>`;
}
