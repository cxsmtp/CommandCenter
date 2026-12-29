// A POV's troubleshooting, on its SFDC data tab: one press reads the POV and the MEDDIC report for this opportunity,
// puts them beside what Kendra holds, says what is missing and why, and downloads it all as one file to share.
import { esc, api, toast, when } from '../core.js';
import { fromStore, helper, older, viaHelper } from '../sf-helper-client.js';

export const troubleButton = () => '<button type="button" class="btn" data-trouble>Troubleshoot this POV’s data</button>';
export const troubleBox = (st) => `<div class="tr-box" id="sfTrouble" aria-live="polite">${st.html ?? ''}</div>`;

function save(name, b64) {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function resultHtml(r) {
  const off = r.compare.filter((c) => !c.same);
  const TONE = { bad: 'bad-t', warn: 'warn-t', ok: 'ok-t' };
  return `<div class="tr-out"><b>What Kendra found</b>
    <ul class="sf-flags">${r.findings.map((f) => `<li class="${TONE[f.level]}">${esc(f.text)}</li>`).join('')}</ul>
    ${off.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Field</th><th>Salesforce now</th><th>Kendra</th><th>Why</th></tr></thead><tbody>${off.map((c) => `<tr><td data-label="Field"><b>${esc(c.field)}</b><br><span class="small muted">${esc(c.report)}</span></td><td class="small" data-label="Salesforce now">${esc(c.salesforce)}</td><td class="small" data-label="Kendra">${esc(c.kendra)}</td><td class="small muted" data-label="${c.why ? 'Why' : ''}">${esc(c.why)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="row" style="gap:8px;align-items:center;margin-top:8px"><button type="button" class="btn" data-trouble-save>Download the file again</button><span class="small muted">Nothing on the POV was changed. The file holds customer data: share it only with whoever looks into it.</span></div></div>`;
}

/** Wire the button; `st` keeps what was found while the tab redraws. */
export function wireTrouble(box, base, st) {
  const out = () => box.querySelector('#sfTrouble');
  const put = (html) => {
    st.html = html;
    if (out()) out().innerHTML = html;
    wireSave();
  };
  const wireSave = () => out()?.querySelector('[data-trouble-save]')?.addEventListener('click', () => save(st.name, st.zip));
  wireSave();
  const btn = box.querySelector('[data-trouble]');
  if (!btn) return;
  btn.disabled = Boolean(st.busy);
  btn.addEventListener('click', async () => {
    // What is on the screen, before this panel changes it.
    const screen = document.getElementById('main')?.innerText ?? '';
    st.busy = btn.disabled = true;
    const lines = [];
    const note = (text) => lines.push({ at: new Date().toISOString(), text });
    try {
      put('<p class="small muted">Reading both reports for this opportunity…</p>');
      const plan = await api(`${base}/sf-check`);
      const got = {};
      const ask = plan.reports.filter((r) => r.download);
      for (const r of plan.reports) if (!r.download) got[r.kind] = { ok: false, why: r.why };
      const no = !ask.length ? '' : plan.pausedUntil ? `Salesforce reads are held until ${when(plan.pausedUntil)} (it stopped sending verification codes).` : !helper() ? 'The Kendra Salesforce helper is not in this browser, so the report was not read.' : older(helper(), plan.helperNeed) ? `The Kendra Salesforce helper here is ${helper()}; ${plan.helperNeed} is needed.` : '';
      note(`helper ${helper() ? `${helper()}${fromStore() ? ' (store)' : ''}` : 'not in this browser'} · ${navigator.userAgent.match(/(Edg|Chrome)\/[\d.]+/)?.[0] ?? 'another browser'}`);
      let limit = false;
      if (no) for (const r of ask) got[r.kind] = { ok: false, why: no };
      else if (ask.length) {
        const res = await viaHelper(ask.map((r) => r.download), plan.helperRules, (m) => {
          if (m.log) note(m.log);
          if (m.tabState === 'denied') put('<p class="small bad-t">Your Salesforce user cannot open this report.</p>');
          else if (m.login || ['code', 'signin'].includes(m.tabState)) put('<p class="small warn-t"><b>Salesforce wants you to sign in or to enter its code</b>: do it in the Salesforce tab, never in Kendra. This carries on by itself.</p>');
        });
        ask.forEach((r, i) => (got[r.kind] = res[i]?.ok ? { ok: true, text: res[i].text } : { ok: false, why: res[i]?.why ?? 'No answer from Salesforce.' }));
        limit = res.some((x) => x.limit);
      }
      put('<p class="small muted">Comparing with Kendra…</p>');
      const r = await api(`${base}/sf-check`, { method: 'POST', body: { reports: got, screen, lines, limit } });
      Object.assign(st, { name: r.name, zip: r.zip });
      put(resultHtml(r));
      save(r.name, r.zip);
      toast(`Downloaded: ${r.name}`);
    } catch (e) {
      put(`<p class="small bad-t">${esc(e.message)}</p>`);
    } finally {
      st.busy = false;
      const b = box.querySelector('[data-trouble]');
      if (b) b.disabled = false;
    }
  });
}
