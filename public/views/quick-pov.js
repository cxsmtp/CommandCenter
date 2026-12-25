// A new POV, in one short form: the opportunity's Salesforce link (checked: an opportunity link, and not the link of
// another POV), the customer, the opportunity's name and the POC task link. Nothing is read from Salesforce here: the
// next batch read by an Admin or a manager (Get Salesforce data) brings in the rest — account manager, SE, dates,
// closing quarter, ACV, toolchain, MEDDIC — and puts Salesforce's opportunity name in place of the one typed.
// Goals, criteria and the plan come after, in the wizard, when wanted.
import { esc, api, state, openDialog, closeDialog, toast } from '../core.js';

const TASK = /^https:\/\/([^/]+\.)?(salesforce|force)\.com\/\S+$/i;

/** Returns { id, more } for the new POV, { full: true } for the full wizard, or null when cancelled. */
export async function quickPov() {
  const admin = state.session.user.role === 'admin';
  const st = { url: '', look: null, timer: null };
  let result = null;
  let full = false;
  const html = `<form class="qp" method="dialog" novalidate>
    <h2>New POV</h2>
    <p class="muted" style="margin:0 0 10px">Give the opportunity’s Salesforce link and its name. The next Salesforce read by your manager brings in the rest from Salesforce: the account manager, the SE, the POC task’s dates, the closing quarter, the ACV, the toolchain and MEDDIC.</p>
    <label class="field">Salesforce opportunity link<input name="url" type="url" required autocomplete="off" placeholder="https://…lightning.force.com/lightning/r/Opportunity/006…/view"></label>
    <div id="qpStatus" class="small" aria-live="polite" style="margin:-4px 0 8px"></div>
    <div class="row"><label class="field">Customer<input name="customer" required maxlength="160" autocomplete="off"></label>
      <label class="field">Opportunity name <span class="muted">(as in Salesforce: Salesforce’s replaces it at the next read)</span><input name="name" maxlength="160" autocomplete="off"></label></div>
    <label class="field">POC task link ${admin ? '<span class="muted">(optional for an Admin)</span>' : '<span class="muted">(open the POC task in Salesforce and copy its address)</span>'}<input name="task" type="url" autocomplete="off" placeholder="https://…lightning.force.com/lightning/r/Task/00T…/view"></label>
    <p class="form-error" role="alert" id="qpError"></p>
    <div class="dialog-actions"><button type="button" class="btn ghost" data-act="cancel">Cancel</button><a href="#" class="small" data-act="full" style="align-self:center">Use the full wizard</a><span class="spacer"></span>
      <button type="button" class="btn" data-act="more" disabled>Create, then add goals &amp; criteria</button>
      <button type="button" class="btn primary" data-act="create" disabled>Create the POV</button></div>
  </form>`;
  await openDialog(html, {
    wide: true,
    onOpen: (d) => {
      const f = d.querySelector('form.qp');
      const $ = (s) => f.querySelector(s);
      const v = (n) => $(`[name="${n}"]`).value.trim();
      const ready = () => {
        const linkOk = st.look && !st.look.usedBy.length && st.url === v('url');
        const taskOk = admin ? !v('task') || TASK.test(v('task')) : TASK.test(v('task'));
        const ok = Boolean(linkOk && v('customer') && taskOk);
        $('[data-act="create"]').disabled = !ok;
        $('[data-act="more"]').disabled = !ok;
        $('#qpError').textContent = v('task') && !TASK.test(v('task')) ? 'The POC task link is a Salesforce address (https://…salesforce.com or …force.com).' : '';
      };
      const check = async () => {
        const url = v('url');
        if (url === st.url && st.look) return ready();
        st.url = url;
        st.look = null;
        ready();
        if (!url) return ($('#qpStatus').innerHTML = '');
        try {
          const look = await api(`/salesforce/lookup?url=${encodeURIComponent(url)}`);
          if (url !== v('url')) return;
          st.look = look;
        } catch (e) {
          return ($('#qpStatus').innerHTML = `<span class="bad-t">${esc(e.message)}</span>`);
        }
        const u = st.look.usedBy[0];
        $('#qpStatus').innerHTML = u
          ? `<span class="bad-t">This opportunity is already the POV of ${esc(u.customer)}${u.owner ? ` (${esc(u.owner)})` : ''}: one opportunity, one POV.</span>${u.id ? ` <a href="#/opp/${esc(u.id)}" data-act="open">Open it</a>` : ''}`
          : `<span class="ok-t">Opportunity ${esc(st.look.id)}</span>`;
        ready();
      };
      $('[name="url"]').addEventListener('input', () => {
        clearTimeout(st.timer);
        st.timer = setTimeout(check, 400);
      });
      $('[name="url"]').addEventListener('paste', () => setTimeout(check, 30));
      for (const n of ['customer', 'name', 'task']) $(`[name="${n}"]`).addEventListener('input', ready);
      // On this dialog's own form, never on the shared dialog element (the next dialog reuses it).
      f.addEventListener('click', async (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (!['open', 'cancel', 'full', 'create', 'more'].includes(act)) return;
        if (act === 'open') return closeDialog('');
        e.preventDefault();
        if (act === 'cancel') return closeDialog('');
        if (act === 'full') {
          full = true;
          return closeDialog('');
        }
        const btn = e.target.closest('button');
        btn.disabled = true;
        try {
          const { opportunity } = await api('/opportunities', {
            method: 'POST',
            body: { customer: v('customer'), name: v('name'), salesforceUrl: st.url, sfTaskUrl: v('task'), stage: 'technical' },
          });
          result = { id: opportunity.id, more: act === 'more' };
          toast(`${opportunity.customer} is created: the next Salesforce read fills in the rest`);
          closeDialog('ok');
        } catch (err) {
          btn.disabled = false;
          $('#qpError').textContent = err.message;
        }
      });
      setTimeout(() => $('[name="url"]').focus(), 30);
    },
  });
  if (full) return { full: true };
  return result;
}
