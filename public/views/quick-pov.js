// A new POV from its Salesforce opportunity link: paste the link, Kendra reads the opportunity's POV (POC task) and
// MEDDIC reports through the Kendra Salesforce helper, with the person's own Salesforce sign-in, shows what Salesforce
// says, and creates the POV with it. Goals, criteria and the plan come after, in the wizard, when wanted.
import { esc, api, state, openDialog, closeDialog, toast } from '../core.js';

const NEED = '1.8.0';
const helper = () => document.documentElement.dataset.kendraSfHelper || '';

/** The helper fetches the export links in this browser; `onMsg` gets its progress and sign-in messages. */
export const viaHelper = (urls, onMsg = () => {}) =>
  new Promise((resolve) => {
    const id = Math.random().toString(36).slice(2);
    const on = (e) => {
      if (e.source !== window || e.data?.kendraSf !== 'reply' || e.data.id !== id) return;
      onMsg(e.data);
      if (e.data.done) {
        window.removeEventListener('message', on);
        resolve(e.data.done);
      }
    };
    window.addEventListener('message', on);
    window.postMessage({ kendraSf: 'fetch', id, urls }, window.location.origin);
  });

const money = (n) => (Number(n) > 0 ? `$${Math.round(Number(n)).toLocaleString('en')}` : '');
const dayOf = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const quarter = (q) => (/^\d{4}-Q[1-4]$/.test(q ?? '') ? `${q.slice(5)} ${q.slice(0, 4)}` : '');

/** Returns the new POV's id, or null when cancelled; `full` asks for the full step-by-step wizard instead. */
export async function quickPov() {
  const admin = state.session.user.role === 'admin';
  const st = { url: '', look: null, pv: null, files: null, busy: false, timer: null };
  let result = null;
  const html = `<form class="qp" method="dialog" novalidate>
    <h2>New POV</h2>
    <p class="muted" style="margin:0 0 10px">Paste the opportunity’s Salesforce link: Kendra brings in the account, the account manager, the SE, the POC task and its dates, the closing quarter, the ACV, the toolchain and MEDDIC from Salesforce.</p>
    <label class="field">Salesforce opportunity link<input name="url" type="url" required autocomplete="off" placeholder="https://…lightning.force.com/lightning/r/Opportunity/006…/view"></label>
    <div id="qpStatus" class="small" aria-live="polite"></div>
    <div id="qpSummary"></div>
    <div id="qpExtra"></div>
    <div class="dialog-actions"><button type="button" class="btn ghost" data-act="cancel">Cancel</button><a href="#" class="small" data-act="full" style="align-self:center">Use the full wizard</a><span class="spacer"></span>
      <button type="button" class="btn" data-act="more" disabled>Create, then add goals &amp; criteria</button>
      <button type="button" class="btn primary" data-act="create" disabled>Create the POV</button></div>
  </form>`;
  let full = false;
  await openDialog(html, {
    wide: true,
    onOpen: (d) => {
      const $ = (s) => d.querySelector(s);
      const status = (h) => ($('#qpStatus').innerHTML = h);
      const ready = () => {
        const ok = st.look && !st.look.usedBy.length && !st.busy && (st.pv?.found || $('[name="customer"]')?.value.trim());
        const taskOk = admin || st.pv?.taskUrl || /^https:\/\/([^/]+\.)?(salesforce|force)\.com\//i.test($('[name="task"]')?.value.trim() ?? '');
        $('[data-act="create"]').disabled = !(ok && taskOk);
        $('[data-act="more"]').disabled = !(ok && taskOk);
      };
      const extra = () => {
        const needTask = !st.pv?.taskUrl;
        const needCustomer = !st.pv?.found;
        $('#qpExtra').innerHTML = st.look && !st.look.usedBy.length && !st.busy
          ? `${needCustomer ? `<label class="field">Customer <span class="muted">(Salesforce fills the rest at the next read)</span><input name="customer" maxlength="160" required></label>` : ''}
             ${needTask ? `<label class="field">POC task link ${admin ? '<span class="muted">(optional for an Admin)</span>' : '<span class="muted">(open the POC task in Salesforce and copy its address; or add the Activity ID column to the POV report and Kendra finds it)</span>'}<input name="task" type="url" placeholder="https://…lightning.force.com/lightning/r/Task/00T…/view"></label>` : ''}`
          : '';
        $('#qpExtra').querySelectorAll('input').forEach((i) => i.addEventListener('input', ready));
        ready();
      };
      const summary = () => {
        const p = st.pv;
        if (!p?.found) return ($('#qpSummary').innerHTML = '');
        const r = p.rec;
        const tools = [['Source repository', r.scm], ['IDE', r.ide], ['Bug tracking', r.bugTracking], ['Build', r.build], ['Dashboard', r.dashboard], ['Languages', r.languages]].filter(([, v]) => v);
        const rows = [
          ['Customer', r.account],
          ['Opportunity', r.name],
          ['Account manager', r.owner],
          ['SE', p.se ? p.se.name : r.se ? `${r.se} <span class="warn-t">(nobody in Kendra has this name: the POV is yours until they are added in Settings → People)</span>` : ''],
          ['POC task', [r.subject, r.taskStatus].filter(Boolean).map(esc).join(' · ') + (p.partner ? ' <span class="badge">Partner</span>' : '') + (p.taskUrl ? ` · <a href="${esc(p.taskUrl)}" target="_blank" rel="noopener">open</a>` : '')],
          ['POV dates', r.startDate || r.endDate ? `${esc(dayOf(r.startDate) || '—')} → ${esc(dayOf(r.endDate) || '—')}` : ''],
          ['Starts as', esc(state.meta?.stages?.[p.stage] ?? p.stage)],
          ['Closing quarter', esc(quarter(r.closeQuarter))],
          ['ACV', [money(r.acvNew) && `${money(r.acvNew)} new`, money(r.acvUpsell) && `${money(r.acvUpsell)} upsell`].filter(Boolean).join(' + ')],
          ['Solution', [r.primarySolution, r.secondarySolution].filter(Boolean).map(esc).join(' · ')],
          ['Toolchain', tools.length ? tools.map(([k, v]) => `${esc(k)}: ${esc(v)}`).join('<br>') : '<span class="warn-t">empty in Salesforce: fill it in the POC task</span>'],
          ['MEDDIC', p.meddicCheck ? `${p.meddicCheck.filled} of ${p.meddicCheck.total} filled${p.meddicCheck.missing.length ? ` <span class="muted">(missing: ${esc(p.meddicCheck.missing.join(', '))})</span>` : ''}` : '<span class="muted">not in the MEDDIC report</span>'],
        ].filter(([, v]) => v);
        $('#qpSummary').innerHTML = `<div class="table-wrap"><table><thead><tr><th>From Salesforce</th><th></th></tr></thead><tbody>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${['Customer', 'Opportunity', 'Account manager'].includes(k) ? esc(v) : v}</td></tr>`).join('')}</tbody></table></div><p class="small muted" style="margin:6px 0 0">These come from Salesforce and stay in step with it: change them in Salesforce.</p>`;
      };
      const fetchSf = async () => {
        if (!st.look.pov) {
          status('<span class="warn-t">An Admin has not set the Salesforce POV report yet (Get Salesforce data), so Kendra cannot fetch the details: give the customer below, and Salesforce fills the rest at the next read.</span>');
          return extra();
        }
        if (!helper() || helper() < NEED) {
          status(`<span class="warn-t">${helper() ? `Your Kendra Salesforce helper is ${esc(helper())}; ${NEED} is needed.` : 'Kendra fetches the details with the Kendra Salesforce helper in your browser.'}</span> <a href="/api/salesforce/helper.zip" download>Download it</a>, unzip it, open <code>chrome://extensions</code>, turn on Developer mode, Load unpacked → the folder (or press its reload arrow), then reload Kendra. Or give the customer below and Salesforce fills the rest at the next read.`);
          return extra();
        }
        st.busy = true;
        extra();
        status('<span class="muted">Reading the opportunity from Salesforce…</span>');
        const urls = [st.look.pov, st.look.meddic].filter(Boolean);
        const got = await viaHelper(urls, (m) => {
          if (m.tabState === 'denied') status('<span class="bad-t"><b>Your Salesforce user cannot open the POV report</b>: ask your Admin to share its folder with you. Meanwhile give the customer below; the next read fills the rest.</span>');
          else if (m.tabState === 'limit') status('<span class="bad-t"><b>Salesforce cannot send a verification code now</b> (too many in the last hour): try again later, or give the customer below.</span>');
          else if (m.tabState === 'code' || m.login) status('<span class="warn-t"><b>Salesforce wants its verification code</b>: enter it in the Salesforce tab that opened (never into Kendra), then come back: Kendra carries on by itself.</span>');
          else if (m.login === false) status('<span class="muted">Reading the opportunity from Salesforce…</span>');
        });
        st.busy = false;
        const [pov, meddic] = got;
        if (!pov?.ok) {
          status(`<span class="bad-t">Salesforce did not give the POV report: ${esc(pov?.why ?? 'no answer')}.</span> Give the customer below to create the POV now; Salesforce fills the rest at the next read.`);
          return extra();
        }
        st.files = { pov: pov.text, meddic: meddic?.ok ? meddic.text : '' };
        try {
          st.pv = await api('/salesforce/preview', { method: 'POST', body: { id: st.look.id, url: st.url, ...st.files } });
        } catch (e) {
          status(`<span class="bad-t">${esc(e.message)}</span>`);
          return extra();
        }
        status(st.pv.found ? '<span class="ok-t">Read from Salesforce.</span>' : '<span class="warn-t">This opportunity has no POC task in the POV report: create the POC task in Salesforce (Subject with POC) and paste the link again, or give the customer below.</span>');
        summary();
        extra();
      };
      const check = async () => {
        const url = $('[name="url"]').value.trim();
        if (url === st.url) return;
        st.url = url;
        st.look = st.pv = st.files = null;
        summary();
        extra();
        if (!url) return status('');
        try {
          st.look = await api(`/salesforce/lookup?url=${encodeURIComponent(url)}`);
        } catch (e) {
          return status(`<span class="bad-t">${esc(e.message)}</span>`);
        }
        if (st.look.usedBy.length) {
          const u = st.look.usedBy[0];
          status(`<span class="bad-t">This opportunity is already the POV of ${esc(u.customer)}${u.owner ? ` (${esc(u.owner)})` : ''}: one opportunity, one POV.</span>${u.id ? ` <a href="#/opp/${esc(u.id)}" data-act="open">Open it</a>` : ''}`);
          return extra();
        }
        await fetchSf();
      };
      const url = $('[name="url"]');
      url.addEventListener('input', () => {
        clearTimeout(st.timer);
        st.timer = setTimeout(check, 500);
      });
      url.addEventListener('paste', () => setTimeout(check, 50));
      // On this dialog's own form, not on the shared dialog element: that one is reused by the next dialog (the wizard),
      // and a listener left on it would swallow that dialog's clicks.
      $('form.qp').addEventListener('click', async (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (!['open', 'cancel', 'full', 'create', 'more'].includes(act)) return;
        if (act === 'open') return closeDialog('');
        e.preventDefault();
        if (act === 'cancel') return closeDialog('');
        if (act === 'full') {
          full = true;
          return closeDialog('');
        }
        if (act !== 'create' && act !== 'more') return;
        const btn = e.target.closest('button');
        btn.disabled = true;
        const r = st.pv?.found ? st.pv.rec : null;
        try {
          const { opportunity } = await api('/opportunities', {
            method: 'POST',
            body: {
              customer: r?.account || $('[name="customer"]')?.value.trim(),
              name: r?.name || '',
              salesforceUrl: st.url,
              sfTaskUrl: st.pv?.taskUrl || $('[name="task"]')?.value.trim() || '',
              stage: st.pv?.found ? st.pv.stage : 'discovery',
              ...(st.files && st.pv?.found ? { sfFiles: st.files } : {}),
            },
          });
          result = { id: opportunity.id, more: act === 'more' };
          toast(`${opportunity.customer} is created${st.pv?.found ? ' from Salesforce' : ''}`);
          closeDialog('ok');
        } catch (err) {
          btn.disabled = false;
          status(`<span class="bad-t">${esc(err.message)}</span>`);
        }
      });
      setTimeout(() => url.focus(), 30);
    },
  });
  if (full) return { full: true };
  return result;
}
