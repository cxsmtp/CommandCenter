/**
 * The capability catalogue: every Checkmarx One touch point a POV can test, the name Checkmarx One gives it, and how
 * Kendra recognises it was tested.
 *
 * `detect` rules are read against what the tenant shows (its scans and credits):
 *   engines    engine names in completed scans (sast, sca, kics, containers, apisec, microengines, ai, …)
 *   scanTypes  'fusion' | 'last' (a scan whose AI engine ran with Fusion on / off)
 *   origins    text found in where scans came from (sourceOrigin / user agent: "Jenkins", "GitHub Actions", "cli"…)
 *   repoHosts  text found in projects' repository addresses (github.com, gitlab, dev.azure.com…)
 *   actions    AI actions Checkmarx One counted on the credits (triage, remediation)
 *   aspm       what the ASPM pages hold: applications, risk-scores (Application Risk Management), risks (Risk
 *              Orchestration), cloud (Cloud Insights accounts), dast (a DAST environment scanned),
 *              policy (a policy applied), violations (policy violations raised), feedback:jira|azure|servicenow|
 *              email|slack|teams (a feedback app of that kind set up), sso, ldap, groups (access),
 *              triaged (findings triaged by hand), custom-states, custom-presets (triage states and
 *              SAST presets of their own), malicious (supply chain risk checked on SCA scans),
 *              mcp (risks found through the Checkmarx MCP), schedules (scan schedules active),
 *              ai-inventory (AI assets found by AI Supply Chain),
 *              analytics (the Analytics dashboard has the POV's numbers)
 *   keywords   words looked for in the opportunity's own notes, discovery and sessions (a hint, never proof)
 *
 * Evidence only ever suggests: the SE confirms a criterion is met. An Admin (or anyone with catalog.manage) edits
 * the catalogue, so a naming that differs in a given Checkmarx One release is fixed without a code change.
 */
import { randomUUID } from 'node:crypto';
import { fail, text } from './db.js';
import { impactLine } from './impact.js';

export const CATEGORIES = [
  ['code', 'Code Security'],
  ['supply', 'Supply Chain Security'],
  ['aisc', 'AI Supply Chain Security'],
  ['runtime', 'Runtime Security'],
  ['agents', 'Checkmarx One Assist — agents'],
  ['aspm', 'Govern & unify — orchestration / posture management'],
  ['scm', 'Source code management'],
  ['ci', 'CI/CD & build'],
  ['cli', 'CLI, API & portal'],
  ['ide', 'IDEs & AI coding agents'],
  ['tracking', 'Defect tracking & feedback'],
  ['platform', 'Platform & access'],
];

/**
 * c(id, category, name, cxName, detect, { proof, tech, isNew })
 *   proof  what the SE shows the customer before marking it met
 *   tech   how Kendra recognises it in Checkmarx One (the API and the field it reads)
 */
const c = (id, category, name, cxName, detect = {}, { proof = '', tech = '', isNew = false, description = '' } = {}) => ({ id, category, name, cxName, description, proof, tech, isNew, detect: { engines: [], scanTypes: [], origins: [], repoHosts: [], actions: [], aspm: [], keywords: [], ...detect } });
const SCANS = 'GET /api/scans (last 7 days): a Completed or Partial scan whose engines include';
const MANUAL = 'Not visible through the read-only API: confirmed by the SE (keywords in the notes are shown as a hint).';

export const DEFAULT_CATALOG = [
  // ——— Code Security ———
  c('sast', 'code', 'SAST', 'SAST', { engines: ['sast'], keywords: ['sast', 'static analysis'] }, { proof: 'Scan the agreed applications; walk through results, attack vectors and best fix location; show the scan time and the false-positive review.', tech: `${SCANS} "sast".` }),
  c('fusion', 'code', 'Fusion SAST', 'AI engine with Fusion on (scan.config.ai.fusionEnabled)', { scanTypes: ['fusion'], keywords: ['fusion'] }, { isNew: true, proof: 'Run a Fusion scan on an agreed project; show what the AI engine added beyond SAST and the credits it used.', tech: `${SCANS} "ai", with its AI settings (metadata.configs, type "ai") not setting fusionEnabled to false. Fusion credits: GET /api/credits/consumption.` }),
  c('last', 'code', 'LLM-based SAST (LAST)', 'AI engine with Fusion off (scan.config.sast.extendedAnalysis)', { scanTypes: ['last'], keywords: ['last scan', 'llm-based', 'llm based'] }, { proof: 'Run an AI scan with Fusion off; compare its results with the SAST engine’s.', tech: `${SCANS} "ai" with fusionEnabled false.` }),
  c('secrets', 'code', 'Secrets Detection', 'Secret Detection (micro engines, 2MS)', { engines: ['microengines', 'secrets', '2ms'], keywords: ['secret', 'credentials', 'hardcoded password', 'api key leak'] }, { proof: 'Show secrets found in code and history, with their validity and where they are.', tech: `${SCANS} "microengines" (or "secrets").` }),
  c('iac', 'code', 'IaC Security', 'IaC Security (KICS)', { engines: ['kics'], keywords: ['iac', 'terraform', 'kics', 'cloudformation', 'helm', 'kubernetes manifest'] }, { proof: 'Scan Terraform/CloudFormation/Kubernetes files; show misconfigurations and their fixes.', tech: `${SCANS} "kics".` }),
  c('apisec', 'code', 'API Security', 'API Security', { engines: ['apisec', 'api-security'], keywords: ['api security', 'swagger', 'openapi', 'shadow api'] }, { proof: 'Show the API inventory found in code (including shadow and zombie APIs) and its risks.', tech: `${SCANS} "apisec".` }),
  // ——— Supply Chain Security ———
  c('malicious', 'supply', 'Malicious Packages', 'SCA — Malicious Package Protection', { aspm: ['malicious'], keywords: ['malicious package', 'typosquat', 'malicious packages'] }, { proof: 'Show a malicious package being flagged (and blocked at install time where agreed).', tech: 'Supply chain risks of each project’s latest SCA scan (POST /api/sca/graphql/graphql, supplyChainRisksByScanId), as the SCA results page asks for them.' }),
  c('sca', 'supply', 'SCA', 'SCA (Software Composition Analysis)', { engines: ['sca'], keywords: ['sca', 'open source', 'dependencies', 'third-party', 'licence', 'license'] }, { proof: 'Show vulnerable direct and transitive dependencies, exploitable path, licences and the upgrade advice.', tech: `${SCANS} "sca".` }),
  c('containers', 'supply', 'Container Security', 'Container Security', { engines: ['containers'], keywords: ['container', 'docker', 'image scan', 'dockerfile'] }, { proof: 'Scan the agreed images; show base-image findings and the recommended base image.', tech: `${SCANS} "containers".` }),
  c('scorecard', 'supply', 'Repository Health', 'Repository Health (OpenSSF Scorecard, micro engines)', { engines: ['scorecard', 'repository-health'], keywords: ['scorecard', 'repository health', 'repo health'] }, { proof: 'Show the repository health score and the checks that failed.', tech: `${SCANS} "scorecard" (some tenants report it under "microengines": confirm by hand then).` }),
  c('sbom', 'supply', 'SBOM export', 'SCA — SBOM (CycloneDX / SPDX)', { keywords: ['sbom', 'cyclonedx', 'spdx'] }, { proof: 'Export an SBOM in the customer’s format and open it in their tool.', tech: 'Made from the latest SCA scan on the POV page (Tenant → Download an SBOM), the way the SCA results page exports it (POST /api/sca/export/requests). Keep the file as the evidence.' }),
  // ——— AI Supply Chain Security ———
  c('aisc', 'aisc', 'AI Inventory', 'AI Supply Chain Security — AI Inventory (AI-BOM)', { aspm: ['ai-inventory'], engines: ['aisc', 'ai-inventory', 'aibom', 'ai-supply-chain'], keywords: ['ai inventory', 'ai-bom', 'aibom', 'ai supply chain', 'aisc', 'models in use'] }, { proof: 'Show the AI models, frameworks and providers found in the code, and their risks.', tech: `${SCANS} aisc; or AI assets listed in GET /api/ai-sc/global-inventory/results.` }),
  c('llm-scanner', 'aisc', 'LLM Scanner', 'AI Supply Chain Security — LLM Scanner', { engines: ['aisc', 'llm-scanner', 'llmscanner', 'llm'], keywords: ['llm scanner', 'prompt injection', 'llm risk'] }, { isNew: true, proof: 'Show LLM-specific risks found in the application code (prompt injection, insecure output handling…).', tech: `${SCANS} aisc: the LLM Scanner runs inside the AI Supply Chain engine.` }),
  c('mcp-scanner', 'aisc', 'MCP Scanner', 'AI Supply Chain Security — MCP Scanner', { engines: ['mcp-scanner', 'mcpscanner'], keywords: ['mcp scanner', 'mcp server risk', 'tool poisoning'] }, { isNew: true, proof: 'Scan the MCP servers the customer’s developers and agents use; show the risky tools and permissions found.', tech: 'Not released yet. Once it is, scans that ran it are recognised (engine mcp-scanner, or aisc if it runs inside AI Supply Chain); until then confirmed by the SE.' }),
  c('skills-scanner', 'aisc', 'Skills Scanner', 'AI Supply Chain Security — Skills Scanner', { engines: ['skills-scanner', 'skillsscanner'], keywords: ['skills scanner', 'agent skills', 'skill files'] }, { isNew: true, proof: 'Scan the agent skills and rules files in the customer’s repositories; show the risky instructions found.', tech: 'Not released yet. Once it is, scans that ran it are recognised (engine skills-scanner, or aisc if it runs inside AI Supply Chain); until then confirmed by the SE.' }),
  // ——— Runtime Security ———
  c('dast-ai', 'runtime', 'DAST for AI', 'DAST for AI', { engines: ['dast-ai', 'dast'], aspm: ['dast'], keywords: ['dast for ai', 'ai red team', 'llm pentest', 'dast'] }, { isNew: true, proof: 'Run DAST for AI against the customer’s AI endpoint; show the findings.', tech: `${SCANS} dast or dast-ai (DAST scans may not appear in /api/scans on every tenant: confirm by hand then).` }),
  c('dast', 'runtime', 'DAST', 'DAST', { engines: ['dast'], aspm: ['dast'], keywords: ['dast', 'dynamic scan', 'zap'] }, { proof: 'Scan the agreed web application; correlate with SAST where possible.', tech: `${SCANS} "dast", or a scanned environment in GET /api/dast/scans/environments.` }),
  // ——— Agents ———
  c('dev-assist', 'agents', 'Developer Assist', 'Checkmarx One Assist — Developer Assist (prevention in the IDE & coding assistants)', { origins: ['vs code', 'vscode', 'jetbrains', 'intellij', 'cursor', 'windsurf', 'kiro', 'visual studio', 'copilot'], keywords: ['developer assist', 'one assist', 'coding assistant', 'cursor', 'copilot', 'windsurf'] }, { proof: 'In the developer’s IDE or coding assistant, show a vulnerability prevented as the code is written, and the fix it proposes.', tech: 'Scans whose origin (sourceOrigin / user agent in GET /api/scans) names an IDE or coding assistant: VS Code, JetBrains, Visual Studio, Cursor, Windsurf, Kiro, Copilot.' }),
  c('ai-triage', 'agents', 'Triage Assist', 'Checkmarx One Assist — Triage Assist (attackability-first ranking)', { actions: ['triage'], keywords: ['triage assist', 'ai triage', 'attackability', 'auto triage'] }, { isNew: true, proof: 'Run Triage Assist on the agreed findings; show the attackability ranking and the not-exploitable verdicts.', tech: 'AI triage actions counted by GET /api/credits/consumption in the last 30 days (actionType containing "triage").' }),
  c('ai-remediation', 'agents', 'Remediation Assist', 'Checkmarx One Assist — Remediation Assist (merge-ready fixes)', { actions: ['remediation'], keywords: ['remediation assist', 'ai remediation', 'auto remediation', 'ai fix', 'merge-ready'] }, { isNew: true, proof: 'Generate a fix for an agreed finding and open the merge-ready pull request; show the rescan confirming it.', tech: 'AI remediation actions counted by GET /api/credits/consumption in the last 30 days (actionType containing "remediation").' }),
  c('mcp', 'aspm', 'Checkmarx MCP', 'Checkmarx MCP server (agent & platform access)', { origins: ['mcp'], aspm: ['mcp'], keywords: ['mcp', 'model context protocol', 'agent access'] }, { proof: 'Connect the customer’s agent (Claude, Copilot, Cursor…) to the Checkmarx MCP server and query findings or start a scan from it.', tech: 'Scans whose origin or user agent names "mcp" (GET /api/scans), or risks whose origin names it ("security-mcp" in GET /api/risks).' }),
  // ——— ASPM ———
  c('risk-orchestration', 'aspm', 'Risk Orchestration', 'ASPM — Risk Orchestration (risks across engines, triaged and fixed by agents)', { aspm: ['risks'], keywords: ['risk orchestration', 'risk hub', 'unified risk', 'aspm'] }, { isNew: true, proof: 'Open Risk Orchestration; show the risks from every engine in one list, ranked, and an agent triaging or fixing one.', tech: 'GET /api/risks answers with risks on the tenant (metaData.totalResults above 0).' }),
  c('arm', 'aspm', 'Application Risk Management', 'ASPM — Application Risk Management (applications, criticality, risk score)', { aspm: ['applications', 'risk-scores'], keywords: ['application risk', 'risk score', 'business impact', 'criticality', 'applications'] }, { proof: 'Group the in-scope projects into applications with their business criticality; show each application’s risk score and its top risks.', tech: 'Applications in GET /api/applications, and risk scores for them in GET /api/risk-management/summary.' }),
  c('cloud-insights', 'aspm', 'Cloud Insights', 'ASPM — Cloud Insights (cloud accounts, exposed resources, code to cloud)', { aspm: ['cloud'], keywords: ['cloud insights', 'cloud account', 'kubernetes', 'eks', 'aks', 'runtime context', 'code to cloud'] }, { proof: 'Connect a cloud account; show the running images and resources, which are exposed to the internet, and the risks that are therefore urgent.', tech: 'Cloud accounts in GET /api/cnas/accounts (total above 0), with the date each was last scanned.' }),
  c('policy', 'aspm', 'Policy Management', 'Policy Management (rules, break build)', { aspm: ['policy', 'violations'], keywords: ['policy', 'break build', 'break the build', 'threshold', 'gate', 'violation'] }, { proof: 'Create a policy, show a violation on a project and the pipeline breaking on it.', tech: 'A policy of their own (not the default) applied to projects or tags in GET /api/policy_management_service_uri/policies/v3; violations from .../incidents/total. The pipeline breaking is shown by the SE.' }),
  c('analytics', 'aspm', 'Analytics & Reporting', 'Analytics and Reports (PDF, SARIF, JSON)', { aspm: ['analytics'], keywords: ['analytics', 'dashboard', 'kpi', 'report', 'sarif', 'pdf report', 'mttr'] }, { proof: 'Walk through the analytics dashboard (trends, MTTR, ageing); export the agreed report formats.', tech: 'The Analytics dashboard answers for the POV’s projects (POST /api/data_analytics/kpi/query/…): fix time, triage and scan numbers. Walking the customer through it and exporting their report formats is shown by the SE.' }),
  // ——— SCM ———
  c('github', 'scm', 'GitHub integration (repo import, PR decoration)', 'Code Repository integration — GitHub', { repoHosts: ['github.com', 'github.'], keywords: ['github'] }, { proof: 'Import repositories from GitHub; show a pull request decorated with new findings.', tech: 'A project whose repository address (repoUrl in GET /api/projects) is on GitHub.' }),
  c('gitlab', 'scm', 'GitLab integration', 'Code Repository integration — GitLab', { repoHosts: ['gitlab'], keywords: ['gitlab'] }, { proof: 'Import repositories from GitLab; show a merge request decorated with findings.', tech: 'A project whose repoUrl is on GitLab.' }),
  c('bitbucket', 'scm', 'Bitbucket integration', 'Code Repository integration — Bitbucket', { repoHosts: ['bitbucket'], keywords: ['bitbucket'] }, { proof: 'Import repositories from Bitbucket; show a pull request decorated with findings.', tech: 'A project whose repoUrl is on Bitbucket.' }),
  c('azure-repos', 'scm', 'Azure Repos integration', 'Code Repository integration — Azure DevOps', { repoHosts: ['dev.azure.com', 'visualstudio.com'], keywords: ['azure repos'] }, { proof: 'Import repositories from Azure Repos; show a pull request decorated with findings.', tech: 'A project whose repoUrl is on dev.azure.com or visualstudio.com.' }),
  c('webhook', 'scm', 'Scan on push / pull request (webhook)', 'Code Repository webhook scans', { origins: ['webhook', 'scm', 'pull request', 'pr-'], keywords: ['webhook', 'pull request', 'pr decoration', 'scan on push'] }, { proof: 'Push a change and open a pull request; show the scan starting by itself and the decoration.', tech: 'Scans whose origin names a webhook, SCM or pull request (GET /api/scans).' }),
  c('scheduled-scans', 'scm', 'Scheduled scans', 'Project scan scheduling', { aspm: ['schedules'], keywords: ['schedule', 'scheduled scan', 'nightly scan', 'daily scan'] }, { proof: 'Schedule the agreed projects to scan by themselves (daily or weekly) and show the scans arriving.', tech: 'Active schedules in GET /api/projects/schedules.' }),
  // ——— CI/CD ———
  ...[
    ['jenkins', 'Jenkins', 'Checkmarx One Jenkins plugin', ['jenkins'], ['jenkins']],
    ['github-actions', 'GitHub Actions', 'Checkmarx One GitHub Action', ['github action', 'github-action', 'gh-action', 'githubactions'], ['github actions', 'github action']],
    ['gitlab-ci', 'GitLab CI', 'Checkmarx One GitLab CI template', ['gitlab-ci', 'gitlab ci'], ['gitlab ci', 'gitlab pipeline', 'gitlab runner']],
    ['azure-pipelines', 'Azure DevOps Pipelines', 'Checkmarx One Azure DevOps extension', ['azure', 'ado', 'vsts', 'tfs'], ['azure devops', 'azure pipeline']],
    ['bitbucket-pipelines', 'Bitbucket Pipelines', 'Checkmarx One Bitbucket pipe', ['bitbucket'], ['bitbucket pipeline']],
    ['teamcity', 'TeamCity', 'Checkmarx One TeamCity plugin', ['teamcity'], ['teamcity']],
    ['bamboo', 'Bamboo', 'Checkmarx One Bamboo plugin', ['bamboo'], ['bamboo']],
    ['circleci', 'CircleCI', 'Checkmarx One CircleCI orb', ['circleci', 'circle'], ['circleci']],
    ['travis', 'Travis CI', 'CLI in Travis CI', ['travis'], ['travis']],
    ['codebuild', 'AWS CodeBuild', 'CLI in AWS CodeBuild', ['codebuild'], ['codebuild', 'aws pipeline']],
  ].map(([id, name, cx, origins, keywords]) => c(id, 'ci', name, cx, { origins, keywords }, { proof: `Run the agreed pipeline in ${name} with the Checkmarx One step; show results in the build and the break-build threshold.`, tech: `Scans whose origin (sourceOrigin, or the user agent the plugin sends) names ${name} (GET /api/scans).` })),
  // ——— CLI, API, portal ———
  c('cli', 'cli', 'Checkmarx One CLI', 'ast-cli (cx)', { origins: ['cli', 'ast-cli', 'cx-cli'], keywords: ['cli'] }, { proof: 'Run a scan from the CLI in the customer’s environment.', tech: 'Scans whose origin names the CLI (GET /api/scans).' }),
  c('api', 'cli', 'REST API', 'Checkmarx One REST API', { origins: ['api', 'rest', 'postman'], keywords: ['rest api', 'api integration'] }, { proof: 'Start a scan and read results through the REST API from the customer’s script.', tech: 'Scans whose origin names the API or Postman (GET /api/scans).' }),
  c('portal', 'cli', 'Web portal (upload / Git URL scan)', 'Checkmarx One web application', { origins: ['web', 'portal', 'webapp', 'ui'], keywords: ['portal', 'zip upload'] }, { proof: 'Create a project and scan it from the portal (zip or Git URL).', tech: 'Scans whose origin names the web application (GET /api/scans).' }),
  // ——— IDE ———
  ...[
    ['vscode', 'VS Code extension', ['vs code', 'vscode']],
    ['jetbrains', 'JetBrains plugin', ['jetbrains', 'intellij']],
    ['visual-studio', 'Visual Studio extension', ['visual studio']],
    ['eclipse', 'Eclipse plugin', ['eclipse']],
  ].map(([id, name, origins]) => c(id, 'ide', name, `Checkmarx One ${name}`, { origins, keywords: origins }, { proof: `In ${name.split(' ')[0]}, show results of the project and a scan started from the IDE.`, tech: `Scans whose origin names ${name.split(' ')[0]} (GET /api/scans). Browsing results alone leaves no scan: confirmed by the SE then.` })),
  ...[
    ['copilot', 'GitHub Copilot', ['copilot'], ['copilot', 'github copilot']],
    ['cursor', 'Cursor', ['cursor'], ['cursor']],
    ['claude-code', 'Claude Code', ['claude', 'claude-code'], ['claude code', 'claude']],
    ['windsurf', 'Windsurf', ['windsurf'], ['windsurf']],
    ['kiro', 'Kiro', ['kiro'], ['kiro']],
  ].map(([id, name, origins, keywords]) => c(id, 'ide', `${name} (AI coding agent)`, `Checkmarx One Developer Assist in ${name}`, { origins, keywords }, { proof: `In ${name}, show Developer Assist (or the Checkmarx MCP server) catching a vulnerability in AI-written code and the fix it proposes.`, tech: `Scans whose origin or user agent names ${name} (GET /api/scans). Prevention in the agent alone leaves no scan: confirmed by the SE then.` })),
  // ——— Tracking ———
  c('jira', 'tracking', 'Jira ticketing', 'Feedback Apps — Jira', { aspm: ['feedback:jira'], keywords: ['jira'] }, { proof: 'Create Jira tickets from findings (by hand and by the feedback app’s rules); show them closing when fixed.', tech: 'GET /api/feedback-app/v2/apps: a Jira feedback app set up; GET /api/feedback-app/v3/profiles: the projects it serves. Tickets made by hand are shown by the SE.' }),
  c('azure-boards', 'tracking', 'Azure Boards', 'Feedback Apps — Azure Boards', { aspm: ['feedback:azure'], keywords: ['azure boards', 'work item'] }, { proof: 'Create work items from findings.', tech: 'GET /api/feedback-app/v2/apps: a Azure Boards feedback app set up; GET /api/feedback-app/v3/profiles: the projects it serves. Tickets made by hand are shown by the SE.' }),
  c('servicenow', 'tracking', 'ServiceNow', 'ServiceNow integration', { aspm: ['feedback:servicenow'], keywords: ['servicenow'] }, { proof: 'Create ServiceNow tickets from findings.', tech: 'GET /api/feedback-app/v2/apps: a ServiceNow feedback app set up; GET /api/feedback-app/v3/profiles: the projects it serves. Tickets made by hand are shown by the SE.' }),
  c('email-feedback', 'tracking', 'Email notifications', 'Feedback Apps — Email', { aspm: ['feedback:email'], keywords: ['email notification', 'feedback app'] }, { proof: 'Show the notification email a team gets for new findings.', tech: 'GET /api/feedback-app/v2/apps: a email feedback app set up; GET /api/feedback-app/v3/profiles: the projects it serves. Tickets made by hand are shown by the SE.' }),
  c('chat', 'tracking', 'Slack / Teams notifications', 'Notifications', { aspm: ['feedback:slack', 'feedback:teams'], keywords: ['slack', 'teams'] }, { proof: 'Show the notification in the team’s channel.', tech: 'GET /api/feedback-app/v2/apps: a Slack or Teams feedback app set up; GET /api/feedback-app/v3/profiles: the projects it serves. Tickets made by hand are shown by the SE.' }),
  // ——— Platform ———
  c('sso', 'platform', 'Single sign-on (SAML / OIDC)', 'Identity & Access Management — SSO', { aspm: ['sso', 'ldap'], keywords: ['sso', 'saml', 'okta', 'entra', 'azure ad'] }, { proof: 'Sign in through the customer’s identity provider; show group mapping.', tech: 'Identity providers in the IAM (GET /auth/admin/realms/{tenant}/identity-provider/instances), or an LDAP directory (…/components). Needs a key that may read the IAM; otherwise confirmed by the SE.' }),
  c('rbac', 'platform', 'Roles, groups & access control', 'Identity & Access Management — roles and groups', { aspm: ['groups'], keywords: ['rbac', 'roles', 'groups', 'permissions'] }, { proof: 'Show a developer seeing only their team’s projects.', tech: 'Groups in GET /api/access-management/groups. Which roles they hold on which projects is shown by the SE.' }),
  c('triage-workflow', 'platform', 'Triage workflow & custom states', 'Results — triage states', { aspm: ['triaged', 'custom-states'], keywords: ['triage', 'not exploitable', 'custom state'] }, { proof: 'Triage results with the customer’s states and comments; show the audit trail.', tech: 'Findings moved by hand to Confirmed, Urgent or Not exploitable (state counters of each project’s latest scan in GET /api/scan-summary), and triage states of their own in GET /api/custom-states.' }),
  c('presets', 'platform', 'Presets & query customisation', 'SAST presets / CxQL', { aspm: ['custom-presets'], keywords: ['preset', 'cxql', 'custom query'] }, { proof: 'Tune a preset or a query for the customer’s framework.', tech: 'A SAST preset of their own in GET /api/queries/presets (built-in presets have small ids). Query changes are shown by the SE.' }),
  c('speed', 'platform', 'Scan speed & accuracy benchmark', 'Scan duration / false-positive rate', { keywords: ['scan time', 'false positive', 'accuracy', 'benchmark'] }, { proof: 'Compare scan times and the false-positive rate on the agreed applications.', tech: 'Scan durations are shown in the Live tenant tab (createdAt → updatedAt); the comparison is confirmed by the SE.' }),
];

/** Where an older saved catalogue's groups now live. */
const MOVED = { engines: { sast: 'code', secrets: 'code', iac: 'code', apisec: 'code', sca: 'supply', containers: 'supply', scorecard: 'supply', malicious: 'supply', sbom: 'supply', dast: 'runtime' }, ai: { fusion: 'code', last: 'code', aisc: 'aisc', 'ai-triage': 'agents', 'ai-remediation': 'agents', 'dev-assist': 'agents' } };

const list = (v, max = 30) => (Array.isArray(v) ? v : String(v ?? '').split(',')).map((x) => text(x, 80).toLowerCase()).filter(Boolean).slice(0, max);

export class Catalog {
  #db;
  constructor(db) {
    this.#db = db;
  }

  /** The groups: the built-in ones, then any an Admin added. */
  categories() {
    return [...CATEGORIES, ...this.#db.read('catalogGroups', []).filter(([k]) => !CATEGORIES.some(([d]) => d === k))];
  }

  addCategory(label) {
    const name = text(label, 80);
    if (!name) throw fail(400, 'Name the group.');
    const existing = this.categories().find(([, l]) => l.toLowerCase() === name.toLowerCase());
    if (existing) return existing[0];
    const key = `g-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || randomUUID().slice(0, 6)}`;
    this.#db.write('catalogGroups', [...this.#db.read('catalogGroups', []), [key, name]]);
    return key;
  }

  /** The saved catalogue, with every built-in capability it does not have yet (unless deleted) added. */
  list() {
    const saved = this.#db.read('catalog', null);
    if (!saved) return DEFAULT_CATALOG;
    const deleted = new Set(this.#db.read('catalogDeleted', []));
    const groups = new Set(this.categories().map(([k]) => k));
    const out = saved.map((x) => {
      const moved = MOVED[x.category]?.[x.id];
      const def = DEFAULT_CATALOG.find((d) => d.id === x.id);
      return { ...x, // Engine names added to a built-in rule since it was saved join it (e.g. the LLM Scanner found to run as aisc).
      detect: { ...x.detect, engines: [...new Set([...(x.detect?.engines ?? []), ...(def?.detect?.engines ?? [])])], aspm: x.detect?.aspm ?? def?.detect?.aspm ?? [] }, category: groups.has(x.category) ? x.category : moved ?? def?.category ?? 'platform', proof: x.proof ?? def?.proof ?? '', tech: x.tech && !(/does not count them yet/.test(x.tech) || (x.tech === MANUAL && def?.detect?.aspm?.length)) ? x.tech : def?.tech ?? x.tech ?? '', isNew: x.isNew ?? def?.isNew ?? false };
    });
    for (const d of DEFAULT_CATALOG) if (!out.some((x) => x.id === d.id) && !deleted.has(d.id)) out.push(d);
    return out;
  }

  get(id) {
    return this.list().find((x) => x.id === id) ?? null;
  }

  save(entry) {
    const all = [...this.list()];
    const category = entry.newGroup ? this.addCategory(entry.newGroup) : this.categories().some(([k]) => k === entry.category) ? entry.category : 'platform';
    const clean = {
      id: text(entry.id, 60) || `x-${randomUUID().slice(0, 8)}`,
      category,
      name: text(entry.name, 160),
      cxName: text(entry.cxName, 300),
      description: text(entry.description, 1000),
      proof: text(entry.proof, 2000),
      tech: text(entry.tech, 2000),
      isNew: Boolean(entry.isNew),
      detect: Object.fromEntries(['engines', 'scanTypes', 'origins', 'repoHosts', 'actions', 'aspm', 'keywords'].map((k) => [k, list(entry.detect?.[k])])),
    };
    if (!clean.name) throw fail(400, 'Give the capability a name.');
    const i = all.findIndex((x) => x.id === clean.id);
    if (i === -1) all.push(clean);
    else all[i] = clean;
    this.#db.write('catalog', all);
    return clean;
  }

  remove(id) {
    this.#db.write('catalog', this.list().filter((x) => x.id !== id));
    this.#db.write('catalogDeleted', [...new Set([...this.#db.read('catalogDeleted', []), id])]);
  }

  reset() {
    this.#db.write('catalog', DEFAULT_CATALOG);
    this.#db.write('catalogDeleted', []);
  }
}

/** What a tenant shows, in the shape the rules read. */
export function tenantFacts(snapshot, proof = null) {
  const completed = (snapshot?.scans ?? []).filter((s) => /completed|partial/i.test(s.status));
  const first = {};
  for (const [kind, bucket] of [['engine', proof?.engines], ['scanType', proof?.scanTypes], ['origin', proof?.origins]]) for (const [k, v] of Object.entries(bucket ?? {})) first[`${kind}:${k}`] = v.first;
  return {
    engines: new Set([...completed.flatMap((s) => s.engines ?? []), ...Object.keys(proof?.engines ?? {})]),
    scanTypes: new Set([...completed.map((s) => s.scanType).filter((t) => t && t !== 'none'), ...Object.keys(proof?.scanTypes ?? {})]),
    origins: [...new Set([...(snapshot?.scans ?? []).flatMap((s) => [s.origin, s.originRaw, s.userAgent].filter(Boolean)), ...Object.keys(proof?.origins ?? {})].map((o) => o.toLowerCase()))],
    repoHosts: [...new Set((snapshot?.projects?.list ?? []).map((p) => p.repoUrl).filter(Boolean).map((u) => u.toLowerCase()))],
    actions: new Set(Object.entries(snapshot?.credits?.actions ?? {}).filter(([, n]) => n > 0).map(([k]) => k)),
    aspm: aspmFacts(snapshot?.aspm, snapshot?.findings, snapshot?.analytics),
    tools: Object.entries(snapshot?.aspm?.contributors?.tools ?? {}).map(([name, count]) => ({ name, key: name.toLowerCase(), count })),
    first,
  };
}

/** ASPM signal → the sentence that proves it, from the counts the collector kept. */
function aspmFacts(a, findings = null, analytics = null) {
  const out = new Map();
  // The Analytics dashboard has the POV's data: its numbers are the evidence.
  if (analytics && (analytics.scans > 0 || analytics.states?.total > 0)) out.set('analytics', impactLine(analytics));
  const n = (v, one, many = `${one}s`) => `${v} ${v === 1 ? one : many}`;
  // Manual triage: findings a person moved to Confirmed, Urgent or Not exploitable (AI triage only proposes), from
  // the state counters of every project's latest scan (GET /api/scan-summary).
  const per = Object.values(findings?.byProject ?? {});
  const moved = per.reduce((t, p) => t + (p.confirmed ?? 0) + (p.urgent ?? 0) + (p.notExploitable ?? 0), 0);
  if (moved > 0) out.set('triaged', `${n(moved, 'finding')} triaged by hand to Confirmed, Urgent or Not exploitable, in ${n(per.filter((p) => (p.confirmed ?? 0) + (p.urgent ?? 0) + (p.notExploitable ?? 0) > 0).length, 'project')}`);
  if (!a) return out;
  if (a.supplyChain?.checked > 0) out.set('malicious', `Supply chain risk checked on the latest SCA scan of ${n(a.supplyChain.checked, 'project')}: ${a.supplyChain.risks ? n(a.supplyChain.risks, 'malicious or suspicious package') + ' found' : 'none found'}`);
  if (a.applications?.total > 0) out.set('applications', `${n(a.applications.total, 'application')} defined${a.applications.projects ? `, holding ${n(a.applications.projects, 'project')}` : ''}`);
  if (a.armScores?.scored > 0) out.set('risk-scores', `Application Risk Management scored ${n(a.armScores.scored, 'application')}${a.armScores.top != null ? ` (highest ${a.armScores.top.toFixed(1)})` : ''}`);
  if (a.risks?.viaMcp > 0) out.set('mcp', `${n(a.risks.viaMcp, 'risk')} found through the Checkmarx MCP`);
  if (a.aiInventory?.assets > 0) out.set('ai-inventory', `AI Inventory lists ${n(a.aiInventory.assets, 'AI asset')} (models, agents, MCP servers) found in the code`);
  if (a.schedules?.active > 0) out.set('schedules', `${n(a.schedules.active, 'scan schedule')} running by ${a.schedules.active === 1 ? 'itself' : 'themselves'}`);
  if (a.risks?.total > 0) out.set('risks', `Risk Orchestration lists ${n(a.risks.total, 'risk')} across engines`);
  if (a.dast?.scanned > 0) out.set('dast', `DAST scanned ${n(a.dast.scanned, 'environment')}${a.dast.lastScanAt ? `, last on ${new Date(a.dast.lastScanAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}` : ''}`);
  if (a.policies?.applied > 0) out.set('policy', `${n(a.policies.applied, 'policy', 'policies')} applied to projects${a.policies.breakBuild ? `, ${a.policies.breakBuild} breaking the build` : ''}`);
  if (a.policies?.violations > 0) out.set('violations', `Policies raised ${n(a.policies.violations, 'violation')}`);
  const NAMES = { jira: 'Jira', azure: 'Azure Boards', servicenow: 'ServiceNow', email: 'email', slack: 'Slack', teams: 'Teams' };
  for (const [k, f] of Object.entries(a.feedback ?? {})) if (f?.apps > 0) out.set(`feedback:${k}`, `${f.apps === 1 ? 'A' : f.apps} ${NAMES[k] ?? k} feedback app${f.apps === 1 ? ' is' : 's are'} set up${f.projects ? `, used by ${n(f.projects, 'project')}` : ', not yet on a project'}`);
  if (a.access?.sso > 0) out.set('sso', `Single sign-on through ${n(a.access.sso, 'identity provider')}${a.access.ssoKinds?.length ? ` (${a.access.ssoKinds.join(', ')})` : ''}`);
  if (a.access?.ldap > 0) out.set('ldap', `Users come from ${n(a.access.ldap, 'LDAP directory', 'LDAP directories')}`);
  if (a.access?.groups > 0) out.set('groups', `${n(a.access.groups, 'group')} set up for access`);
  if (a.triage?.customStates > 0) out.set('custom-states', `${n(a.triage.customStates, 'triage state')} of their own`);
  if (a.triage?.customPresets > 0) out.set('custom-presets', `${n(a.triage.customPresets, 'SAST preset')} of their own`);
  if (a.cloud?.accounts > 0) out.set('cloud', `Cloud Insights has ${n(a.cloud.accounts, 'cloud account')} connected${a.cloud.lastScanAt ? `, last scanned ${new Date(a.cloud.lastScanAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}` : ''}`);
  return out;
}

const since = (facts, key) => {
  const at = facts.first?.[key];
  return at ? ` (since ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })})` : '';
};

/**
 * Evidence for one criterion: { level: 'detected' | 'mentioned' | 'none', evidence: [text] }. `detected` comes from
 * the tenant, `mentioned` only from the opportunity's own words.
 */
export function evaluate(capability, facts, notesText = '') {
  const d = capability?.detect ?? {};
  const evidence = [];
  if (facts) {
    for (const e of d.engines ?? []) if (facts.engines.has(e)) evidence.push(`Completed scans ran the ${e} engine${since(facts, `engine:${e}`)}`);
    for (const t of d.scanTypes ?? []) if (facts.scanTypes.has(t)) evidence.push(`A ${t === 'fusion' ? 'Fusion' : 'LAST'} scan completed${since(facts, `scanType:${t}`)}`);
    for (const o of d.origins ?? []) {
      const tool = (facts.tools ?? []).find((x) => x.key === o) ?? (facts.tools ?? []).find((x) => wordIn(x.key, o) || wordIn(x.key.replace(/[\s-]+/g, ''), o));
      if (tool) evidence.push(`${tool.count} ${tool.count === 1 ? 'developer uses' : 'developers use'} Checkmarx from ${tool.name}`);
      const hit = facts.origins.find((x) => wordIn(x, o));
      if (hit) evidence.push(`Scans came from "${hit}"`);
    }
    for (const h of d.repoHosts ?? []) {
      const hit = facts.repoHosts.find((x) => x.includes(h));
      if (hit) evidence.push(`A project's repository is on ${h}`);
    }
    for (const a of d.actions ?? []) if (facts.actions.has(a)) evidence.push(`Checkmarx One counted AI ${a} actions`);
    for (const k of d.aspm ?? []) if (facts.aspm?.has(k)) evidence.push(facts.aspm.get(k));
  }
  if (evidence.length) return { level: 'detected', evidence: [...new Set(evidence)].slice(0, 5) };
  const words = String(notesText).toLowerCase();
  const said = (d.keywords ?? []).filter((k) => k && wordIn(words, k));
  return said.length ? { level: 'mentioned', evidence: said.slice(0, 5).map((k) => `Notes mention "${k}"`) } : { level: 'none', evidence: [] };
}

/** `needle` in `hay` on word boundaries ("ado" must not match "shadow"). */
function wordIn(hay, needle) {
  const n = needle.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${n}($|[^a-z0-9])`, 'i').test(hay);
}

/** The scans in a snapshot that prove a rule (its engines, scan types or origins), newest first. */
export function provingScans(rule, snapshot, limit = 12) {
  const d = rule?.detect ?? {};
  const out = [];
  for (const s of snapshot?.scans ?? []) {
    if (!/completed|partial/i.test(s.status)) continue;
    const why = [];
    for (const e of d.engines ?? []) if ((s.engines ?? []).includes(e)) why.push(`${e} engine`);
    for (const t of d.scanTypes ?? []) if (s.scanType === t) why.push(t === 'fusion' ? 'Fusion scan' : 'LAST scan');
    const origin = [s.origin, s.originRaw, s.userAgent].filter(Boolean).join(' ').toLowerCase();
    for (const o of d.origins ?? []) if (wordIn(origin, o)) why.push(`from ${s.origin || o}`);
    if (why.length) out.push({ id: s.id, project: s.projectName, branch: s.branch, status: s.status, at: s.updatedAt ?? s.createdAt, startedAt: s.createdAt, initiator: s.initiator, origin: s.origin, engines: s.engines, scanType: s.scanType, why: [...new Set(why)] });
  }
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, limit);
}
