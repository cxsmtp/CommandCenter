/**
 * A criterion's words matched to its evidence: what is tested, said as what Checkmarx One will show (and Kendra reads),
 * or, where the API cannot show it, as shown by the SE and confirmed. Only offered: a person picks which to apply.
 */
const ASPM = {
  risks: 'risks listed in Risk Orchestration',
  applications: 'applications defined',
  'risk-scores': 'applications scored by Application Risk Management',
  analytics: 'data in the Analytics dashboard',
  malicious: 'a supply chain risk check on an SCA scan',
  'ai-inventory': 'AI assets in the AI Inventory',
  mcp: 'risks found through the Checkmarx MCP',
  schedules: 'a scan schedule running',
  dast: 'a finished DAST scan',
  policy: 'a policy applied to a project',
  violations: 'policy violations raised',
};

/** What the tenant shows when this capability is proven, as short phrases (empty when the API cannot show it). */
export function evidencePhrases(cap) {
  const d = cap?.detect ?? {};
  const bits = [
    ...(d.engines ?? []).slice(0, 1).map(() => `a completed ${cap.name} scan of the POV’s projects`),
    ...(d.scanTypes ?? []).map((t) => `a completed ${t === 'fusion' ? 'Fusion' : 'LAST'} scan`),
    ...((d.origins ?? []).length ? [`scans that name ${cap.name} as where they started`] : []),
    ...((d.repoHosts ?? []).length ? [`a project whose repository is on ${String(d.repoHosts[0]).replace(/\.$/, '')}`] : []),
    ...(d.actions ?? []).map((a) => `AI ${a} actions used`),
    ...(d.aspm ?? []).map((k) => ASPM[k] ?? (k.startsWith('feedback:') ? `a ${FEEDBACK[k.slice(9)] ?? k.slice(9)} feedback app set up and serving the POV’s projects` : k)),
  ];
  return [...new Set(bits)].slice(0, 3);
}

const FEEDBACK = { jira: 'Jira', slack: 'Slack', teams: 'Microsoft Teams', email: 'email', servicenow: 'ServiceNow', 'azure-boards': 'Azure Boards', github: 'GitHub', gitlab: 'GitLab' };

/** The sentence that says what proves it ("Proven when Checkmarx One shows …", or confirmed by the SE). */
export function evidenceSentence(cap) {
  const bits = evidencePhrases(cap);
  if (!bits.length) return 'Checkmarx One’s API cannot show this: it is shown by the SE and confirmed, with who it was shown to.';
  return `Proven when Checkmarx One shows ${bits.join(', or ')} during the POV.`;
}

export const PROVEN = /\s*(Proven when Checkmarx One shows .*? during the POV\.|Checkmarx One’s API cannot show this: it is shown by the SE and confirmed, with who it was shown to\.)\s*$/;

/**
 * "What is tested", in the words of the evidence: the criterion's own words kept (the capability's way to show it
 * when it has none), then the sentence that says what proves it (an older such sentence is replaced).
 */
export function evidenceWording(cap, current = '') {
  if (!cap) return '';
  const sentence = evidenceSentence(cap);
  // The sentence always whole: a long description gives way, not the proof.
  const own = (String(current ?? '').replace(PROVEN, '').trim() || String(cap.proof ?? '').trim()).slice(0, 1000 - sentence.length - 2);
  return `${own ? `${own.replace(/[.;:,]?$/, '.')} ` : ''}${sentence}`;
}

/** The criteria whose words could match their evidence better: [{ id, title, current, suggested, provable }]. */
export function wordingSuggestions(opp, catalog) {
  const out = [];
  for (const c of opp.criteria ?? []) {
    const cap = catalog.get(c.capabilityId || c.capRef);
    if (!cap || c.status === 'na') continue;
    const suggested = evidenceWording(cap, c.test);
    if (!suggested || String(c.test ?? '').trim() === suggested) continue;
    out.push({ id: c.id, title: c.title, current: c.test ?? '', suggested, provable: evidencePhrases(cap).length > 0 });
  }
  return out;
}
