/**
 * Proof of each capability in a POV tenant, read from what Checkmarx One's API records (the capability map made
 * from a live tenant in Dec 2026: Kendra_CxOne_Capability_Map). For a capability it says:
 *
 *   state     'proven'   the tenant shows it was really used (a scan that finished with the engine, a scan started
 *                        from the tool, Developer Assist fixes, a report generated…)
 *             'partial'  set up but not shown in use (a Jira feedback app attached to projects: tickets are not
 *                        visible through the API), or used only before the POV started
 *             'none'     nothing yet
 *             'unseen'   the API records nothing for it: the SE confirms it by hand
 *   at        when it was last seen (ISO), and first when known
 *   sentence  the line for the customer: what was seen, with the numbers and the scan or project
 *   refs      the scans, projects or reports behind it
 *   source    the API call it was read from; where: the place in Checkmarx One a person sees it
 *   missing   for 'partial' and 'none': what would make it proven
 *
 * The inputs are what Kendra keeps: the proof record (every engine, scan type, origin and incremental scan seen in a
 * finished scan, with the first and last scan), the latest snapshot's ASPM part and its evidence part
 * (src/collector.js evidenceSources), and the projects. Nothing here calls the tenant.
 */

const fmt = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
const num = (n) => Number(n ?? 0).toLocaleString('en-GB');
const plural = (n, one, many = `${one}s`) => `${num(n)} ${Number(n) === 1 ? one : many}`;
const shortId = (id) => String(id ?? '').slice(0, 8);
const later = (...isos) => isos.filter(Boolean).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;

/** Where each capability is seen in Checkmarx One (from the map). */
export const WHERE = {
  sast: 'Scans → scan → SAST', fusion: 'Scan → SAST results (AI-found results flagged)', last: 'Scan → SAST results', secrets: 'Scan → Secret Detection', iac: 'Scan → IaC Security', apisec: 'Scan → API Security; Resources → API Inventory', malicious: 'Scan → SCA → Packages (malicious badge)', sca: 'Scan → SCA', containers: 'Scan → Container Security', scorecard: 'Scan → Repository Health', sbom: 'Application → Export SBOM; AI Supply Chain Global Inventory → Export', aisc: 'Resources → AI Supply Chain Global Inventory', 'mcp-scanner': 'AI Supply Chain Global Inventory (MCP Server); Environments (type MCP)', 'skills-scanner': 'AI Supply Chain Global Inventory (Skill)', dast: 'Environments → environment → Results', 'dev-assist': 'Analytics & Dashboard → AI Assist Usage → Dev Assist', 'ai-triage': 'Analytics → AI Assist Usage → AI Triage and Remediation; AI Assist History', 'ai-remediation': 'Analytics → AI Assist Usage → AI Triage and Remediation', mcp: 'Scans (origin security-mcp)', 'risk-orchestration': 'ASPM → Risk Orchestration', arm: 'ASPM → Application Risk Management', 'cloud-insights': 'ASPM → Cloud Insights', policy: 'Resource Management → Policies', analytics: 'Analytics & Dashboard → Reports', github: 'Projects → project → Settings → Repository', gitlab: 'Projects', bitbucket: 'Projects', 'azure-repos': 'Projects', webhook: 'Scans (Scan Origin column)', 'scheduled-scans': 'Resource Management → Schedules', cli: 'Scans (Scan Origin column)', api: 'Identity and Access Management → API Keys; Scans', portal: 'Projects → New Scan', jira: 'Integrations → Feedback Apps', 'azure-boards': 'Integrations → Feedback Apps', 'email-feedback': 'Integrations → Feedback Apps', chat: 'Integrations → Feedback Apps', servicenow: 'Integrations → Feedback Apps', sso: 'Identity and Access Management → Identity Providers', rbac: 'Identity and Access Management → Roles / Groups', 'triage-workflow': 'Global Settings → Triage States; result → Triage', presets: 'Resource Management → SAST / IaC Presets', speed: 'Scan → Scan Configuration (incremental)',
};

// The scan origins Checkmarx One writes (sourceOrigin, userAgent), per capability (from the map's 7,308 scans).
const ORIGINS = {
  webhook: /push\s*webhook|pr\s*webhook|web\s*hook|pull[\s_-]*request|^cxoneflow/i,
  'scheduled-scans': /^scheduler$|schedul/i,
  // The CLI itself; a plugin running it underneath ("jenkins /astcli", "vs code /astcli") counts as the plugin.
  cli: /^cli$|^cli-|^astcli|^ast[\s_-]cli|^cx[\s_-]*cli|^command line/i,
  api: /python-requests|^node|bruno-runtime|cxone-multitool|postman|^api$|^rest/i,
  portal: /^webapp$|web\s*portal|^web$|^ui$/i,
  mcp: /security-mcp|\bmcp\b/i,
  jenkins: /jenkins/i,
  'github-actions': /git\s*hub[\s_-]*action|gh[\s_-]*action/i,
  'gitlab-ci': /^gitlab$|gitlab[\s_-]*ci/i,
  'azure-pipelines': /azure\s*devops|azure[\s_-]*pipelines|\bado\b|vsts|\btfs\b/i,
  'bitbucket-pipelines': /^bitbucket$|bitbucket[\s_-]*pipelines/i,
  teamcity: /team\s*city/i,
  bamboo: /bamboo/i,
  circleci: /circle\s*ci/i,
  travis: /travis/i,
  codebuild: /code\s*build/i,
  vscode: /vs\s*code|vscode/i,
  jetbrains: /jetbrains|intellij/i,
  'visual-studio': /^visual\s*studio(?!\s*code)/i,
  eclipse: /eclipse/i,
  cursor: /cursor/i,
  copilot: /copilot/i,
  'claude-code': /claude/i,
  windsurf: /windsurf|codeium/i,
  kiro: /kiro/i,
};
const TOOL_NAMES = { webhook: 'push or pull-request webhooks', 'scheduled-scans': 'a schedule', cli: 'the Checkmarx One CLI', api: 'the REST API (scripts)', portal: 'the web portal', mcp: 'the Checkmarx MCP', jenkins: 'Jenkins', 'github-actions': 'GitHub Actions', 'gitlab-ci': 'GitLab CI', 'azure-pipelines': 'Azure DevOps Pipelines', 'bitbucket-pipelines': 'Bitbucket Pipelines', teamcity: 'TeamCity', bamboo: 'Bamboo', circleci: 'CircleCI', travis: 'Travis CI', codebuild: 'AWS CodeBuild', vscode: 'VS Code', jetbrains: 'JetBrains', 'visual-studio': 'Visual Studio', eclipse: 'Eclipse', cursor: 'Cursor', copilot: 'GitHub Copilot', 'claude-code': 'Claude Code', windsurf: 'Windsurf', kiro: 'Kiro' };
// Engines as Checkmarx One names them in statusDetails.
const ENGINES = { sast: ['sast', 'SAST'], iac: ['kics', 'IaC Security (KICS)'], sca: ['sca', 'SCA'], containers: ['containers', 'Container Security'], apisec: ['apisec', 'API Security'], aisc: ['aisc', 'AI Supply Chain'] };
// What the API cannot show, said plainly (from the map).
const UNSEEN = {
  'llm-scanner': 'Checkmarx One has no LLM Scanner of its own to read: AI models found in the code are risk-evaluated on the scan’s AI Supply Chain view.',
  'dast-ai': 'No DAST environment of type MCP (an AI application or MCP server) has finished a scan yet: scan one, or the SE confirms the AI endpoint test.',
};

// How to make a tool show in the tenant, when nothing shows it yet: each of these leaves a record Kendra reads.
const HOWTO = {
  bamboo: 'A scan from a Bamboo build: the Checkmarx One Bamboo plugin, or the CLI in a Bamboo task with --agent "Bamboo" (or --tags bamboo), names Bamboo on the scan. Or link the build’s scan to this criterion.',
  travis: 'A scan from a Travis CI build: run the CLI in .travis.yml with --agent "Travis CI" (or --tags travis) so the scan names Travis. Or link the build’s scan to this criterion.',
  codebuild: 'A scan from AWS CodeBuild: run the CLI in buildspec.yml with --agent "AWS CodeBuild" (or --tags codebuild) so the scan names CodeBuild. Or link the build’s scan to this criterion.',
  circleci: 'A scan from a CircleCI pipeline: the Checkmarx One orb, or the CLI with --agent "CircleCI" (or --tags circleci). Or link the pipeline’s scan to this criterion.',
  'gitlab-ci': 'A scan from a GitLab CI pipeline: the Checkmarx One template, or the CLI with --agent "GitLab" (or --tags gitlab-ci). Or link the pipeline’s scan to this criterion.',
  'bitbucket-pipelines': 'A scan from Bitbucket Pipelines: the Checkmarx One pipe, or the CLI with --agent "Bitbucket Pipelines". Or link the pipeline’s scan to this criterion.',
  windsurf: 'A developer using Checkmarx Developer Assist in Windsurf (the Checkmarx extension from Open VSX, signed in to this tenant): Windsurf is then listed as a client. A scan started from Windsurf with the CLI (--agent "Windsurf") or a linked scan also proves it.',
  servicenow: 'ServiceNow’s Checkmarx One integration (Vulnerability Response) connecting with its own OAuth client: name the client “ServiceNow” so Kendra can see it connect. The tickets themselves stay in ServiceNow: confirm one was made.',
};
const INTEGRATION_NAMES = { servicenow: 'ServiceNow', bamboo: 'Bamboo', travis: 'Travis CI', codebuild: 'AWS CodeBuild', circleci: 'CircleCI', windsurf: 'Windsurf', jenkins: 'Jenkins', teamcity: 'TeamCity', 'gitlab-ci': 'GitLab CI', 'bitbucket-pipelines': 'Bitbucket Pipelines', 'azure-pipelines': 'Azure DevOps Pipelines', 'github-actions': 'GitHub Actions' };

const result = (state, { at = null, first = null, sentence = '', refs = [], source = '', missing = '' } = {}) => ({ state, at, first, sentence, refs, source, missing });

/** The proof of one capability. `since` (the POV's start) separates what happened in the POV from what came before. */
// Setting up a POV starts before its first day (the tenant, the first scans): work from up to 30 days before the start
// counts; older work (a reused or shared tenant) is shown, but as before the POV.
const SETUP_DAYS = 30;
export function proofOf(capId, { proof = null, snapshot = null, projects = [], since: start = null } = {}) {
  const since = start ? new Date(Date.parse(start) - SETUP_DAYS * 86_400_000).toISOString() : null;
  const a = snapshot?.aspm ?? {};
  const ev = snapshot?.evidence ?? {};
  const audit = ev.audit ?? null;
  const where = WHERE[capId] ?? '';
  const scanRef = (s) => (s?.id ? [{ kind: 'scan', id: s.id, projectId: s.projectId ?? '', project: s.project ?? s.projectName ?? '', at: s.at ?? s.updatedAt ?? null, origin: s.origin ?? '', engines: s.engines ?? [] }] : []);
  // A thing seen in finished scans (the proof record's bucket entry): proven, or only before the POV started.
  const seenIn = (rec, sentence, source = 'GET /api/scans') => {
    if (!rec) return null;
    // The latest scan that shows it, and the first when it is another one.
    const refs = [...scanRef(rec.lastScan), ...(rec.firstScan?.id && rec.firstScan.id !== rec.lastScan?.id ? scanRef(rec.firstScan) : [])];
    const out = result('proven', { at: rec.last, first: rec.first, sentence, refs, source });
    if (since && rec.last && Date.parse(rec.last) < Date.parse(since)) return { ...out, state: 'partial', missing: `Last seen on ${fmt(rec.last)}, more than a month before the POV started (${fmt(start)}): run it again during the POV.` };
    return out;
  };
  const origin = (re) => {
    const hits = Object.entries(proof?.origins ?? {}).filter(([k]) => re.test(k)).map(([, v]) => v);
    if (!hits.length) return null;
    const lastRec = hits.sort((x, y) => Date.parse(y.last) - Date.parse(x.last))[0];
    const count = hits.reduce((t, v) => Math.max(t, v.count ?? 0), 0);
    return { ...lastRec, count };
  };
  const withWhere = (r) => ({ ...r, where });
  // An IAM client or service account named after the tool (it connected), or an audit event naming it (a key made).
  const integration = (key) => {
    const c = a.integrations?.[key];
    const m = audit?.mentions?.[key];
    if (!c && !m) return null;
    const name = INTEGRATION_NAMES[key] ?? key;
    const at = later(c?.lastSeen, m?.last);
    const inPov = at && (!since || Date.parse(at) >= Date.parse(since));
    const bits = [c ? `${plural(c.clients, 'IAM client')} named after ${name}${c.lastSeen ? `, last connected on ${fmt(c.lastSeen)}` : ''}` : '', m ? `${plural(m.count, 'audit event')} naming ${name} (latest ${fmt(m.last)})` : ''].filter(Boolean);
    return { at, inPov, connected: Boolean(c?.lastSeen), sentence: `${bits.join('; ').replace(/^./, (x) => x.toUpperCase())}.`, source: [c ? 'GET /auth/admin/realms/{tenant}/clients (sessions)' : '', m ? 'GET /api/audit-events' : ''].filter(Boolean).join('; ') };
  };

  // ——— Scanning engines: finished in a scan ———
  if (ENGINES[capId]) {
    const [key, name] = ENGINES[capId];
    const rec = proof?.engines?.[key];
    if (rec) return withWhere(seenIn(rec, `${name} finished in ${plural(rec.count, 'scan')}; latest on ${fmt(rec.last)} (${rec.lastScan?.project ?? 'a project'}, scan ${shortId(rec.lastScan?.id)}).`));
    if (capId === 'aisc' && ev.aiAssets && Object.values(ev.aiAssets).some((n) => n > 0)) {
      const total = Object.values(ev.aiAssets).reduce((t, n) => t + n, 0);
      return withWhere(result('proven', { sentence: `The AI Supply Chain inventory lists ${plural(total, 'AI asset')} (${Object.entries(ev.aiAssets).filter(([, n]) => n).map(([k, n]) => `${num(n)} ${k}`).join(', ')}).`, source: 'GET /api/ai-sc/global-inventory/results/aggregate' }));
    }
    return withWhere(result('none', { missing: `A scan with ${name} that finishes.`, source: 'GET /api/scans' }));
  }
  switch (capId) {
    case 'fusion':
    case 'last': {
      const rec = proof?.scanTypes?.[capId];
      const name = capId === 'fusion' ? 'Fusion SAST' : 'LLM-based SAST';
      if (rec) return withWhere(seenIn(rec, `${name} ran in ${plural(rec.count, 'scan')}; latest on ${fmt(rec.last)} (${rec.lastScan?.project ?? 'a project'}, scan ${shortId(rec.lastScan?.id)}).`));
      return withWhere(result('none', { missing: `A SAST scan with ${capId === 'fusion' ? 'Fusion' : 'LLM-based scanning'} turned on that finishes.`, source: 'GET /api/scans (metadata.configs ai)' }));
    }
    case 'secrets':
    case 'scorecard': {
      const r = ev.results?.[capId];
      const name = capId === 'secrets' ? 'Secret Detection' : 'Repository Health (OSSF Scorecard)';
      if (r?.count) {
        const out = result('proven', { at: r.at, sentence: `${name} ran: ${plural(r.count, 'finding')} on ${r.project || 'a project'} (scan ${shortId(r.scanId)}, ${fmt(r.at)}).`, refs: [{ kind: 'scan', id: r.scanId, projectId: r.projectId ?? '', project: r.project, at: r.at, findings: r.count }], source: 'GET /api/results?scan-id=…' });
        return withWhere(since && r.at && Date.parse(r.at) < Date.parse(since) ? { ...out, state: 'partial', missing: 'Seen before the POV started: run it again during the POV.' } : out);
      }
      const rec = proof?.engines?.microengines;
      if (rec) return withWhere({ ...seenIn(rec, `The micro-engines (secrets, Repository Health) finished in ${plural(rec.count, 'scan')}; latest on ${fmt(rec.last)}.`), state: 'partial', missing: `No ${name} finding is visible yet on the latest scans.` });
      return withWhere(result('none', { missing: `A scan with ${name} that finishes.`, source: 'GET /api/scans; GET /api/results' }));
    }
    case 'malicious': {
      const sc = a.supplyChain;
      if (sc?.checked > 0) return withWhere(result('proven', { sentence: `Supply chain risk checked on the latest SCA scan of ${plural(sc.checked, 'project')}: ${sc.risks ? `${plural(sc.risks, 'malicious or suspicious package')} found` : 'none found'}.`, source: 'POST /api/sca/graphql/graphql' }));
      return withWhere(result('none', { missing: 'An SCA scan that finishes (its packages are checked for malicious ones).' }));
    }
    case 'mcp-scanner': {
      const servers = (ev.aiAssets?.['MCP Server'] ?? 0) + (ev.aiAssets?.['MCP Client'] ?? 0);
      const dm = a.dast?.finished?.mcp;
      if (servers || dm) return withWhere(result('proven', { at: dm?.last ?? null, sentence: [servers ? `${plural(ev.aiAssets?.['MCP Server'] ?? 0, 'MCP server')} and ${plural(ev.aiAssets?.['MCP Client'] ?? 0, 'MCP client')} found in the code` : '', dm ? `${plural(dm.count, 'MCP server')} tested dynamically, latest on ${fmt(dm.last)}${dm.risk ? ` (risk ${dm.risk})` : ''}` : ''].filter(Boolean).join('; ') + '.', refs: dm?.scanId ? [{ kind: 'dast', id: dm.scanId, at: dm.last }] : [], source: 'GET /api/ai-sc/global-inventory/results/aggregate; GET /api/dast/scans/environments' }));
      return withWhere(result('none', { missing: 'A scan that finds MCP servers in the code, or a DAST scan of an MCP environment.' }));
    }
    case 'skills-scanner': {
      const n = ev.aiAssets?.Skill ?? 0;
      if (n) return withWhere(result('proven', { sentence: `${plural(n, 'agent skill')} found in the code by the Skills Scanner (Checkmarx One lists them; it does not risk-score skills yet).`, source: 'GET /api/ai-sc/global-inventory/results/aggregate' }));
      return withWhere(result('none', { missing: 'A scan of a repository holding agent skills.' }));
    }
    case 'dast': {
      const w = a.dast?.finished?.web ?? null;
      const api = a.dast?.finished?.api ?? null;
      const any = w ?? api;
      if (any) return withWhere(result(since && any.last && Date.parse(any.last) < Date.parse(since) ? 'partial' : 'proven', { at: later(w?.last, api?.last), sentence: `DAST finished a scan on ${plural((w?.count ?? 0) + (api?.count ?? 0), 'environment')}; latest on ${fmt(later(w?.last, api?.last))}${any.risk ? ` (risk ${any.risk})` : ''}.`, refs: any.scanId ? [{ kind: 'dast', id: any.scanId, at: any.last }] : [], source: 'GET /api/dast/scans/environments', missing: since && any.last && Date.parse(any.last) < Date.parse(since) ? 'Seen before the POV started: scan an environment during the POV.' : '' }));
      if (a.dast?.scanned) return withWhere(result('partial', { at: a.dast.lastScanAt, sentence: `DAST scanned ${plural(a.dast.scanned, 'environment')}; latest on ${fmt(a.dast.lastScanAt)}.`, missing: 'A DAST scan that finishes with results.', source: 'GET /api/dast/scans/environments' }));
      return withWhere(result('none', { missing: 'A DAST environment scanned to the end.' }));
    }
    case 'dev-assist': {
      const d = ev.devAssist;
      if (d?.users && d?.fixes) return withWhere(result('proven', { sentence: `Developer Assist used by ${plural(d.users, 'developer')} in the last year (${plural(d.fixes, 'fix', 'fixes')}${d.byScanner ? `: ${Object.entries(d.byScanner).filter(([, n]) => n).slice(0, 4).map(([k, n]) => `${num(n)} ${k}`).join(', ')}` : ''})${d.users30d ? `; ${plural(d.users30d, 'developer')} in the last 30 days` : ''}.`, source: 'POST /api/data_analytics/devAssist' }));
      const tools = Object.keys(a.contributors?.tools ?? {}).filter((k) => /vs\s*code|jetbrains|intellij|cursor|windsurf|kiro|visual studio|copilot|claude/i.test(k));
      if (d?.users || tools.length) return withWhere(result('partial', { sentence: d?.users ? `Developer Assist used by ${plural(d.users, 'developer')} in the last year.` : `Developers use Checkmarx from ${tools.slice(0, 3).join(', ')}.`, missing: 'A fix made with Developer Assist.', source: 'POST /api/data_analytics/devAssist' }));
      return withWhere(result('none', { missing: 'Developers using Developer Assist in their IDE (a suggestion or fix).' }));
    }
    case 'ai-triage': {
      const n = ev.aiAssist?.triages ?? 0;
      const credits = snapshot?.credits?.actions?.triage ?? Object.entries(ev.byAction ?? {}).find(([k]) => /^triage/i.test(k))?.[1]?.count ?? 0;
      if (n || credits) return withWhere(result('proven', { sentence: n ? `Triage Assist made ${plural(n, 'triage')} in the last year.` : `Checkmarx One counted ${plural(credits, 'AI triage action')}.`, source: 'POST /api/data_analytics/aiTriage' }));
      return withWhere(result('none', { missing: 'A finding triaged by Triage Assist.' }));
    }
    case 'ai-remediation': {
      const r = ev.aiAssist;
      const credits = snapshot?.credits?.actions?.remediation ?? Object.entries(ev.byAction ?? {}).find(([k]) => /^remediation/i.test(k))?.[1]?.count ?? 0;
      if (r?.remediations || credits) {
        const pr = r?.byOutcome?.['PR Created'] ?? 0;
        const merged = r?.byOutcome?.['PR Merged'] ?? 0;
        return withWhere(result('proven', { sentence: r?.remediations ? `Remediation Assist produced ${plural(r.remediations, 'fix', 'fixes')} in the last year${pr ? `: ${plural(pr, 'pull request')} opened${merged ? `, ${num(merged)} merged` : ''}` : ''}.` : `Checkmarx One counted ${plural(credits, 'AI remediation action')}.`, source: 'POST /api/data_analytics/aiTriage' }));
      }
      return withWhere(result('none', { missing: 'A fix made by Remediation Assist (a pull request or a fix applied).' }));
    }
    case 'llm-scanner': {
      const models = ev.aiAssets?.['AI Model'] ?? 0;
      const lr = ev.llmRisk;
      const RISKS = 'GET /api/ai-sc/reader/scans/{scan}/assets/{model}/risks';
      // Proven: the LLM Scanner evaluated the risk of at least one model (a model with no risk found counts: it was evaluated).
      if (lr?.evaluated) {
        const sev = ['critical', 'high', 'medium', 'low', 'info'].filter((k) => lr.bySeverity?.[k]).map((k) => `${num(lr.bySeverity[k])} ${k}`).join(', ');
        return withWhere(result('proven', { sentence: `The LLM Scanner evaluated the risk of ${plural(lr.evaluated, 'AI model')}${lr.models > lr.evaluated ? ` of the ${num(lr.models)} found` : ''}: ${lr.risks ? `${plural(lr.risks, 'risk')} found${sev ? ` (${sev})` : ''}` : 'no risk found'}.`, source: RISKS }));
      }
      // Every model found is a hosted one (OpenAI, Anthropic, Google…): Checkmarx One cannot evaluate those, and says so.
      if (lr?.notScannable && models) return withWhere(result('partial', { sentence: `${plural(models, 'AI model')} found in the code${lr.examples?.length ? ` (${lr.examples.join(', ')}${models > lr.examples.length ? '…' : ''})` : ''}.`, missing: `${lr.notScannable === lr.models ? 'All of them are hosted models' : `${plural(lr.notScannable, 'is a hosted model', 'are hosted models')}`}: Checkmarx One evaluates the risk of open models only (e.g. from Hugging Face), not of a hosted model like these. To prove it in the tenant, scan code that uses an open model; or confirm the LLM risks were reviewed with the customer.`, source: RISKS }));
      if (models) return withWhere(result('partial', { sentence: `${plural(models, 'AI model')} found in the code.`, missing: 'Their risk evaluation could not be read yet (it is on the scan’s AI Supply Chain view): confirm the LLM risks were reviewed.', source: 'GET /api/ai-sc/global-inventory/results/aggregate' }));
      return withWhere(result('unseen', { missing: UNSEEN['llm-scanner'] }));
    }
    case 'risk-orchestration': {
      const corr = Object.entries(ev.byAction ?? {}).find(([k]) => /correlation/i.test(k))?.[1];
      const r = a.risks;
      const projectName = (id) => (projects ?? []).find((p) => p.id === id)?.name ?? '';
      const top = r?.top;
      const on = top ? ` on ${projectName(top.projectId) || 'a project'}` : '';
      if (r?.multiEngine > 0 || corr?.count) return withWhere(result('proven', { sentence: [r?.multiEngine ? `Risk Orchestration brings together ${plural(top.risks, 'risk')} from ${top.engines.length} engines (${top.engines.join(', ')})${on}` : '', corr?.count ? `DAST correlation ran ${plural(corr.count, 'time')} in the last 90 days` : ''].filter(Boolean).join('; ') + '.', source: 'GET /api/risks/aggregate?groupBy=engine', refs: top ? [{ kind: 'project', id: top.projectId, project: projectName(top.projectId) }] : [] }));
      if (r?.total > 0) return withWhere(result('partial', { sentence: `Risk Orchestration lists ${plural(r.total, 'risk')}${on}, from one engine.`, missing: 'Results from two engines on one project (they are brought together in Risk Orchestration).', source: 'GET /api/risks/aggregate?groupBy=engine' }));
      return withWhere(result('none', { missing: 'Results from two engines on one project (they are correlated in Risk Orchestration).' }));
    }
    case 'dast-ai': {
      // DAST for AI applications and MCP servers: an environment of type MCP scanned to the end.
      const m = a.dast?.finished?.mcp ?? null;
      if (m) return withWhere(result(since && m.last && Date.parse(m.last) < Date.parse(since) ? 'partial' : 'proven', { at: m.last, sentence: `DAST for AI (MCP servers) finished on ${plural(m.count, 'environment')}; latest on ${fmt(m.last)}${m.risk ? ` (risk ${m.risk})` : ''}.`, refs: m.scanId ? [{ kind: 'dast', id: m.scanId, at: m.last }] : [], source: 'GET /api/dast/scans/environments (type DASTMCP)', missing: since && m.last && Date.parse(m.last) < Date.parse(since) ? 'Seen before the POV started: scan an AI environment during the POV.' : '' }));
      return withWhere(result('unseen', { missing: UNSEEN['dast-ai'] }));
    }
    case 'arm': {
      if (a.armScores?.scored > 0) return withWhere(result('proven', { sentence: `Application Risk Management scores ${plural(a.armScores.scored, 'application')}${a.armScores.top != null ? ` (highest ${Number(a.armScores.top).toFixed(1)})` : ''}${a.applications?.withRules ? `; ${plural(a.applications.withRules, 'application')} use rules` : ''}.`, source: 'GET /api/risk-management/summary' }));
      if (a.applications?.total > 0) return withWhere(result('partial', { sentence: `${plural(a.applications.total, 'application')} defined.`, missing: 'An application scored by Application Risk Management.', source: 'GET /api/applications' }));
      return withWhere(result('none', { missing: 'An application with projects, scored by Application Risk Management.' }));
    }
    case 'cloud-insights': {
      if (a.cloud?.accounts > 0 && a.cloud.lastScanAt) return withWhere(result('proven', { at: a.cloud.lastScanAt, sentence: `Cloud Insights has ${plural(a.cloud.accounts, 'cloud account')} connected; last synced ${fmt(a.cloud.lastScanAt)}.`, source: 'GET /api/cnas/accounts' }));
      if (a.cloud?.accounts > 0) return withWhere(result('partial', { sentence: `${plural(a.cloud.accounts, 'cloud account')} connected.`, missing: 'A completed Cloud Insights sync.', source: 'GET /api/cnas/accounts' }));
      return withWhere(result('none', { missing: 'A cloud account connected to Cloud Insights and synced.' }));
    }
    case 'policy': {
      const p = a.policies;
      if (p?.applied > 0 && (p.violations > 0 || p.lastViolated)) return withWhere(result('proven', { at: p.lastViolated, sentence: `${plural(p.applied, 'policy', 'policies')} applied to projects${p.breakBuild ? ` (${num(p.breakBuild)} breaking the build)` : ''}; ${plural(p.violations ?? 0, 'violation')} raised${p.lastViolated ? `, latest on ${fmt(p.lastViolated)}` : ''}.`, source: 'GET /api/policy_management_service_uri/policies/v3' }));
      if (p?.made > 0) return withWhere(result('partial', { sentence: `${plural(p.made, 'policy', 'policies')} made${p.applied ? `, ${num(p.applied)} applied` : ''}.`, missing: 'A policy applied to a project that raises a violation (or breaks a build).', source: 'GET /api/policy_management_service_uri/policies/v3' }));
      return withWhere(result('none', { missing: 'A policy of their own, applied to a project.' }));
    }
    case 'analytics':
    case 'sbom': {
      const isSbom = (k) => /sbom|aibom/i.test(k);
      const reports = Object.entries(audit?.reports ?? {}).filter(([k]) => (capId === 'sbom' ? isSbom(k) : !isSbom(k)));
      if (reports.length) {
        const count = reports.reduce((t, [, v]) => t + v.count, 0);
        const last = later(...reports.map(([, v]) => v.last));
        const top = reports.sort((x, y) => y[1].count - x[1].count).slice(0, 3).map(([k, v]) => `${num(v.count)} × ${k.replace(/-/g, ' ')}`).join(', ');
        const out = result('proven', { at: last, sentence: capId === 'sbom' ? `SBOM generated ${plural(count, 'time')} (${top}); latest on ${fmt(last)}.` : `${plural(count, 'report')} generated (${top}); latest on ${fmt(last)}.`, source: 'GET /api/audit-events (report.request)' });
        return withWhere(since && last && Date.parse(last) < Date.parse(since) ? { ...out, state: 'partial', missing: 'Generated before the POV started: generate one during the POV.' } : out);
      }
      if (capId === 'analytics' && snapshot?.analytics && (snapshot.analytics.scans > 0 || snapshot.analytics.states?.total > 0)) return withWhere(result('partial', { sentence: `The Analytics dashboard holds the POV's data (${plural(snapshot.analytics.scans ?? 0, 'scan')} in the last 30 days).`, missing: 'A report generated from Analytics (it shows in the audit log).', source: 'POST /api/data_analytics/kpi/query' }));
      if (capId === 'sbom') return withWhere(result(audit ? 'none' : 'unseen', { missing: 'An SBOM generated as a report (an application SBOM or AI-BOM). An SBOM exported from a scan leaves no trace in Checkmarx One (no audit event, no list): if that is how it was shown, confirm it by hand.' }));
      return withWhere(result('none', { missing: 'A report generated in Checkmarx One.' }));
    }
    case 'github':
    case 'gitlab':
    case 'bitbucket':
    case 'azure-repos': {
      const host = { github: /github\./i, gitlab: /gitlab/i, bitbucket: /bitbucket/i, 'azure-repos': /dev\.azure\.com|visualstudio\.com/i }[capId];
      const name = { github: 'GitHub', gitlab: 'GitLab', bitbucket: 'Bitbucket', 'azure-repos': 'Azure Repos' }[capId];
      const list = (projects ?? []).filter((p) => p.repoUrl && host.test(p.repoUrl));
      if (list.length) return withWhere(result('proven', { sentence: `${plural(list.length, 'project')} imported from ${name} (e.g. ${list[0].name}).`, refs: list.slice(0, 3).map((p) => ({ kind: 'project', id: p.id, project: p.name })), source: 'GET /api/projects' }));
      if (ev.scmOrgs > 0) return withWhere(result('partial', { sentence: `${plural(ev.scmOrgs, 'code-host organization')} connected.`, missing: `A project imported from ${name}.`, source: 'GET /api/repos-manager/organizations/count' }));
      return withWhere(result('none', { missing: `A project imported from ${name}.` }));
    }
    case 'scheduled-scans': {
      const rec = origin(ORIGINS[capId]);
      if (rec) return withWhere(seenIn(rec, `${plural(rec.count, 'scan')} started by a schedule; latest on ${fmt(rec.last)}${a.schedules?.active ? `; ${plural(a.schedules.active, 'schedule')} active` : ''}.`));
      if (a.schedules?.active > 0) return withWhere(result('partial', { sentence: `${plural(a.schedules.active, 'scan schedule')} active.`, missing: 'A scan started by the schedule.', source: 'GET /api/projects/schedules' }));
      return withWhere(result('none', { missing: 'A scan schedule that has run.' }));
    }
    case 'api': {
      const rec = origin(ORIGINS.api);
      const keys = audit?.byType?.['api-key.create'];
      if (rec) return withWhere(seenIn(rec, `${plural(rec.count, 'scan')} started through the REST API by a script; latest on ${fmt(rec.last)}${keys ? `; ${plural(keys.count, 'API key')} made` : ''}.`));
      if (keys) return withWhere(result('proven', { at: keys.last, sentence: `${plural(keys.count, 'API key')} made for the REST API; latest on ${fmt(keys.last)}.`, source: 'GET /api/audit-events (api-key.create)' }));
      return withWhere(result('none', { missing: 'An API key used by a script, or a scan started through the REST API.' }));
    }
    case 'mcp': {
      const rec = origin(ORIGINS.mcp);
      const viaRisks = a.risks?.viaMcp ?? 0;
      const own = audit?.mcp;
      if (rec || viaRisks || own) return withWhere(result(rec && since && Date.parse(rec.last) < Date.parse(since) ? 'partial' : 'proven', { at: later(rec?.last, own?.last), sentence: [rec ? `the Checkmarx MCP started ${plural(rec.count, 'scan')} (latest ${fmt(rec.last)})` : '', own ? `took ${plural(own.count, 'action')} recorded in the audit log` : '', viaRisks ? `found ${plural(viaRisks, 'risk')}` : ''].filter(Boolean).join('; ').replace(/^./, (c) => c.toUpperCase()) + '.', refs: rec ? scanRef(rec.lastScan) : [], source: 'GET /api/scans; GET /api/audit-events' }));
      return withWhere(result('none', { missing: 'The Checkmarx MCP used from an AI assistant (a scan or a triage).' }));
    }
    case 'jira':
    case 'azure-boards':
    case 'email-feedback':
    case 'chat':
    case 'servicenow': {
      const kinds = { jira: ['jira'], 'azure-boards': ['azure'], 'email-feedback': ['email'], chat: ['slack', 'teams'], servicenow: ['servicenow'] }[capId];
      const rows = kinds.map((k) => a.feedback?.[k]).filter(Boolean);
      const apps = rows.reduce((t, r) => t + (r.apps ?? 0), 0);
      const projects2 = rows.reduce((t, r) => t + (r.projects ?? 0), 0);
      const name = { jira: 'Jira', 'azure-boards': 'Azure Boards', 'email-feedback': 'Email', chat: 'Slack / Teams', servicenow: 'ServiceNow' }[capId];
      if (projects2) return withWhere(result('partial', { sentence: `${name} feedback ${apps === 1 ? 'app' : 'apps'} set up (${num(apps)}) and attached to ${plural(projects2, 'project')}.`, missing: 'Tickets or messages it sent are not visible through the API: confirm one was created.', source: 'GET /api/feedback-app/v2/apps; /v3/profiles' }));
      if (apps) return withWhere(result('partial', { sentence: `${name} feedback ${apps === 1 ? 'app' : 'apps'} set up (${num(apps)}).`, missing: 'Attach it to a project (a feedback profile), and confirm a ticket was created.', source: 'GET /api/feedback-app/v2/apps' }));
      // ServiceNow pulls findings with its own OAuth client: that client connecting during the POV is the integration working.
      const linked = capId === 'servicenow' ? integration('servicenow') : null;
      if (linked?.connected && linked.inPov) return withWhere(result('proven', { at: linked.at, sentence: `ServiceNow’s integration reads Checkmarx One: ${linked.sentence.replace(/^./, (x) => x.toLowerCase())}`, source: linked.source }));
      if (linked) return withWhere(result('partial', { at: linked.at, sentence: linked.sentence, missing: linked.inPov ? 'ServiceNow reading findings during the POV (its client connecting); then confirm a ticket was made.' : 'Seen before the POV: ServiceNow reading findings during the POV.', source: linked.source }));
      if (HOWTO[capId]) return withWhere(result('none', { missing: HOWTO[capId] }));
      return withWhere(result('none', { missing: `A ${name} feedback app set up and attached to a project.` }));
    }
    case 'sso': {
      const x = a.access;
      const signIns = snapshot?.people?.sso;
      if (x?.sso > 0 && signIns?.logins > 0) return withWhere(result('proven', { at: signIns.last, sentence: `Single sign-on (${(x.ssoKinds ?? []).join(', ') || 'identity provider'}) used: ${plural(signIns.logins, 'sign-in')} by ${plural(signIns.users, 'person', 'people')} in the last 7 days; latest on ${fmt(signIns.last)}.`, source: 'GET /auth/admin/realms/{tenant}/events (LOGIN, identity_provider)' }));
      if (x?.sso > 0) return withWhere(result('partial', { sentence: `Single sign-on configured and enabled (${(x.ssoKinds ?? []).join(', ') || 'identity provider'}).`, missing: 'Sign-ins through it are not recorded against the provider: confirm someone signed in with it.', source: 'GET /auth/admin/realms/{tenant}/identity-provider/instances' }));
      if (x?.ldap > 0) return withWhere(result('proven', { sentence: `Users come from ${plural(x.ldap, 'LDAP directory', 'LDAP directories')}.`, source: 'IAM components' }));
      return withWhere(result('none', { missing: 'An identity provider (SAML or OIDC) set up and enabled.' }));
    }
    case 'rbac': {
      const g = a.access?.groups ?? 0;
      const assigned = audit?.byType?.['role.assign'];
      if (g && assigned) return withWhere(result('proven', { at: assigned.last, sentence: `${plural(g, 'group')} set up; ${plural(assigned.count, 'role assignment')} recorded, latest on ${fmt(assigned.last)}.`, source: 'GET /api/access-management/groups; GET /api/audit-events (role.assign)' }));
      if (g) return withWhere(result('partial', { sentence: `${plural(g, 'group')} set up.`, missing: 'A role given to a group or a person (role.assign in the audit log).', source: 'GET /api/access-management/groups' }));
      return withWhere(result('none', { missing: 'Groups and roles set up for the team.' }));
    }
    case 'triage-workflow': {
      const states = a.triage?.customStates ?? 0;
      const changes = (audit?.byType?.['sast-result.update']?.count ?? 0) + (audit?.byType?.['sca-results.update']?.count ?? 0);
      const changedAt = later(audit?.byType?.['sast-result.update']?.last, audit?.byType?.['sca-results.update']?.last);
      if (changes) return withWhere(result('proven', { at: changedAt, sentence: `${plural(changes, 'triage change')} recorded${states ? ` with ${plural(states, 'triage state')} of their own` : ''}; latest on ${fmt(changedAt)}.`, source: 'GET /api/audit-events (sast-result.update, sca-results.update)' }));
      if (states) return withWhere(result('partial', { sentence: `${plural(states, 'triage state')} of their own.`, missing: 'A finding triaged (its state or severity changed).', source: 'GET /api/custom-states' }));
      return withWhere(result('none', { missing: 'A finding triaged, ideally with a triage state of their own.' }));
    }
    case 'presets': {
      const p = ev.presets;
      const inUse = (p?.sast?.inUse ?? 0) + (p?.iac?.inUse ?? 0);
      const custom = (p?.sast?.custom ?? 0) + (p?.iac?.custom ?? 0) || (a.triage?.customPresets ?? 0);
      if (inUse) return withWhere(result('proven', { sentence: `${plural(custom, 'preset')} of their own; ${plural(inUse, 'preset')} in use on projects.`, source: 'GET /api/preset-manager/{sast,iac}/presets' }));
      if (custom) return withWhere(result('partial', { sentence: `${plural(custom, 'preset')} of their own.`, missing: 'A preset of their own used by a project.', source: 'GET /api/preset-manager/sast/presets' }));
      return withWhere(result('none', { missing: 'A SAST or IaC preset of their own, used by a project.' }));
    }
    case 'speed': {
      const inc = proof?.modes?.incremental;
      const med = (xs) => (xs.length ? [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)] : null);
      const pair = Object.entries(proof?.speed ?? {}).map(([k, v]) => ({ project: k, inc: med(v.inc), full: med(v.full) })).filter((x) => x.inc && x.full).sort((x, y) => y.full - y.inc - (x.full - x.inc))[0];
      if (inc) return withWhere({ ...seenIn(inc, `Incremental SAST ran in ${plural(inc.count, 'scan')}; latest on ${fmt(inc.last)}${pair ? `; on ${pair.project} it took ${pair.inc} s against ${pair.full} s for a full scan` : ''}.`), ...(pair ? {} : { state: 'partial', missing: 'A full and an incremental scan of the same project, to compare their times.' }) });
      return withWhere(result('none', { missing: 'A full SAST scan, then an incremental one, of the same project.' }));
    }
    default:
      break;
  }
  // ——— IDEs and AI coding agents: developers using Developer Assist from them (counts, no dates) ———
  const CLIENTS = { vscode: /^vs\s*code/i, 'visual-studio': /^visual\s*studio(?!\s*code)/i, eclipse: /^eclipse/i, jetbrains: /jetbrains|intellij/i, cursor: /^cursor/i, 'claude-code': /^claude/i, kiro: /^kiro/i, copilot: /^copilot/i, windsurf: /^windsurf|^codeium/i };
  if (CLIENTS[capId] && ev.assistClients) {
    const hits = Object.entries(ev.assistClients).filter(([k]) => CLIENTS[capId].test(k));
    const n = hits.reduce((t, [, v]) => t + v, 0);
    const rec = ORIGINS[capId] ? origin(ORIGINS[capId]) : null;
    if (n) return withWhere(result('proven', { at: rec?.last ?? null, sentence: `${plural(n, 'developer')} use${n === 1 ? 's' : ''} Checkmarx Developer Assist from ${TOOL_NAMES[capId]}${rec ? `; ${plural(rec.count, 'scan')} started from it, latest on ${fmt(rec.last)}` : ''}.`, refs: rec ? scanRef(rec.lastScan) : [], source: 'GET /api/contributors/insights_details' }));
    if (hits.length && !rec) return withWhere(result('partial', { sentence: `${TOOL_NAMES[capId]} is listed as a Developer Assist client.`, missing: `A developer using Developer Assist from ${TOOL_NAMES[capId]} (none counted now).`, source: 'GET /api/contributors/insights_details' }));
  }
  // ——— Where scans came from: CI/CD, IDEs, AI coding agents, CLI, portal, webhooks ———
  if (ORIGINS[capId]) {
    const rec = origin(ORIGINS[capId]);
    if (rec) return withWhere(seenIn(rec, `${plural(rec.count, 'scan')} started from ${TOOL_NAMES[capId]}; latest on ${fmt(rec.last)} (${rec.lastScan?.project ?? 'a project'}, scan ${shortId(rec.lastScan?.id)}).`));
    const tool = Object.entries(a.contributors?.tools ?? {}).find(([k]) => ORIGINS[capId].test(k));
    if (tool) return withWhere(result('proven', { sentence: `${plural(tool[1], 'developer')} use${tool[1] === 1 ? 's' : ''} Checkmarx from ${tool[0]}.`, source: 'GET /api/contributors/insights' }));
    // Set up but no scan yet: a service account or client for the tool, or a key made for it.
    const set = integration(capId);
    if (set) return withWhere(result('partial', { at: set.at, sentence: set.sentence, missing: HOWTO[capId] ?? `A scan started from ${TOOL_NAMES[capId]}.`, source: set.source }));
    if (UNSEEN[capId]) return withWhere(result('unseen', { missing: UNSEEN[capId] }));
    return withWhere(result('none', { missing: HOWTO[capId] ?? `A scan started from ${TOOL_NAMES[capId]}.`, source: 'GET /api/scans (sourceOrigin, userAgent, tags)' }));
  }
  if (UNSEEN[capId]) return withWhere(result('unseen', { missing: UNSEEN[capId] }));
  return null;
}

/**
 * Whether a scan the SE links to a criterion can prove it (a pipeline or an IDE whose scans do not name it): the scan
 * names the tool (tags, origin, user agent), or comes from the CLI or the API, which a pipeline runs. A scan another
 * tool started, or one from the portal, a webhook or a schedule, cannot. { ok, named, from, reason }.
 */
export function scanFits(capId, scan) {
  if (!ORIGINS[capId] || ['webhook', 'scheduled-scans', 'portal', 'cli', 'api', 'mcp'].includes(capId)) return { ok: false, reason: 'A linked scan proves a pipeline or an IDE only: this criterion is read from the tenant by itself.' };
  const keys = [scan?.origin, scan?.originRaw, scan?.userAgent, scan?.toolTag].map((v) => String(v ?? '').toLowerCase().replace(/\(.*$/, '').replace(/[/\s_-]*v?\d+(?:\.\d+)*[\w.+-]*/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (keys.some((k) => ORIGINS[capId].test(k))) return { ok: true, named: true, from: TOOL_NAMES[capId] };
  const other = Object.keys(ORIGINS).find((id) => id !== capId && !['cli', 'api', 'mcp'].includes(id) && keys.some((k) => ORIGINS[id].test(k)));
  if (other) return { ok: false, reason: `That scan was started from ${TOOL_NAMES[other]}, not ${TOOL_NAMES[capId]}.` };
  return { ok: true, named: false, from: keys.some((k) => ORIGINS.api.test(k)) ? 'the REST API' : 'the Checkmarx One CLI' };
}
