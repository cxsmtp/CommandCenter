// Who the main technical contact on a POV is: the SE with the customer directly, or a partner. The same question in the
// wizard and in Edit details (the SFDC data tab asks it with what Kendra saw: views/sfdc-tab.js).
import { esc } from '../core.js';

/** The question's fields. `tc` is the POV's techContact; `person` the partner's contact, when one is on the POV. */
export function contactFields(tc = {}, person = null) {
  const lead = tc?.lead ?? '';
  const opt = (v, l) => `<option value="${v}" ${lead === v ? 'selected' : ''}>${l}</option>`;
  return `<div class="contact-q"><label class="field">Who is the main technical contact?<select name="techLead">${opt('', 'Not said yet (as if you work with the customer directly)')}${opt('direct', 'The SE: directly with the customer')}${opt('partner', 'A partner: the SE follows up with them')}</select></label>
    <div class="contact-partner stack" style="gap:8px;margin-top:8px" ${lead === 'partner' ? '' : 'hidden'}>
      <label class="field">Partner<input name="techPartner" maxlength="120" value="${esc(tc?.partner ?? '')}" placeholder="The partner’s company"></label>
      <div class="row"><label class="field">Contact at the partner <span class="muted">(optional)</span><input name="techName" maxlength="120" value="${esc(person?.name ?? '')}" placeholder="Name"></label><label class="field">Their email<input name="techEmail" type="email" value="${esc(person?.email ?? '')}" placeholder="Email"></label></div>
      <p class="small muted" style="margin:0">Meetings, follow-up emails and to-dos are then with the partner. You can change it at any time.</p>
    </div></div>`;
}

/** Shows the partner's fields only when a partner is picked. */
export function wireContact(root) {
  const pick = root?.querySelector('[name="techLead"]');
  pick?.addEventListener('change', () => (root.querySelector('.contact-partner').hidden = pick.value !== 'partner'));
}

/** Takes the question's fields out of a form's values: what is left, with `techContact` for the server. */
export function takeContact({ techLead, techPartner, techName, techEmail, ...rest }) {
  return techLead === undefined ? rest : { ...rest, techContact: { lead: techLead, partner: techPartner ?? '', contact: { name: techName ?? '', email: techEmail ?? '' } } };
}
