/**
 * The customer's toolchain, as the POV WIP deck shows it: six touch points, each with the tools Checkmarx One
 * integrates with there and the access the POV needs. A tool that is also a capability in the catalogue (catalogId)
 * can become a success criterion.
 */
export const TOOLCHAIN = [
  {
    key: 'ide',
    label: 'IDE',
    access: 'add / remove plugins',
    tools: [['VS Code', 'vscode'], ['JetBrains', 'jetbrains'], ['Visual Studio', 'visual-studio'], ['Eclipse', 'eclipse'], ['Cursor', 'cursor'], ['Windsurf', 'windsurf'], ['AWS Kiro', 'kiro']],
  },
  { key: 'scm', label: 'SCM', access: 'read / write (repo)', tools: [['GitHub', 'github'], ['GitLab', 'gitlab'], ['Azure DevOps', 'azure-repos'], ['Bitbucket', 'bitbucket']] },
  { key: 'ai', label: 'AI', access: 'install extension / MCP', tools: [['GitHub Copilot', 'copilot'], ['OpenAI', ''], ['Azure AI', ''], ['Anthropic Claude', 'claude-code']] },
  {
    key: 'feedback',
    label: 'Feedback',
    access: 'read / write access',
    tools: [['Jira', 'jira'], ['Slack', 'chat'], ['Teams', 'chat'], ['GitHub Issues', ''], ['Azure Boards', 'azure-boards'], ['ServiceNow', 'servicenow']],
  },
  {
    key: 'cicd',
    label: 'CI/CD',
    access: 'write / edit pipelines',
    tools: [['Maven', ''], ['Jenkins', 'jenkins'], ['Bamboo', 'bamboo'], ['TeamCity', 'teamcity'], ['GitLab CI/CD', 'gitlab-ci'], ['Bitbucket Pipelines', 'bitbucket-pipelines'], ['AWS CodeBuild', 'codebuild'], ['Azure Pipelines', 'azure-pipelines'], ['GitHub Actions', 'github-actions'], ['CircleCI', 'circleci'], ['Sonar', '']],
  },
  { key: 'registry', label: 'Registry', access: 'read (pull images)', tools: [['GitHub Packages', ''], ['JFrog', ''], ['Docker Hub', ''], ['Amazon ECR', ''], ['Quay', ''], ['Azure ACR', '']] },
];

/** The software lifecycle stages across the top of the toolchain slide. */
export const DEVSECOPS = ['Train', 'Design', 'Code', 'Build', 'Test', 'Deploy', 'Go-live'];

/** POV roles for the people on the POV. */
export const POV_ROLES = ['POV admin', 'Evaluator', 'Decision maker', 'Champion', 'Executive sponsor', 'Account manager', 'Solution engineer', 'Checkmarx technical lead', 'Checkmarx sponsor', 'Partner technical contact'];
/** The Checkmarx side's POV team: account manager and solution engineers (older names kept). */
export const AM_ROLES = ['Account manager', 'Checkmarx sponsor'];
export const SE_ROLES = ['Solution engineer', 'Checkmarx technical lead'];

/** Objectives of the plan, as the WIP deck shows them, with sensible defaults. */
export const PLAN_DEFAULTS = {
  support: ['Custom-made test plan, mapped to your desired outcomes', 'Personalized onboarding session', 'Check-in calls: your questions answered by an AppSec expert', 'Documented POV progress and outcomes'],
  success: ['Frictionless integration with multiple touch points in the SDLC', 'Automation via policy management and developer support for fixes', 'Leverage AI to safely triage and resolve vulnerabilities quickly'],
};

const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const list = (v, n = 12, len = 200) => (Array.isArray(v) ? v : String(v ?? '').split(/\n|;/)).map((x) => text(x, len)).filter(Boolean).slice(0, n);

/** GitLab's own CI, whatever it is called (GitLab CI/CD, CI, Pipelines, Runners): one tool in the build row. */
const GITLAB_CI = 'GitLab CI/CD';
export const isGitlabCi = (name) => /^\s*git\s?lab(?![a-z])/i.test(String(name ?? ''));
const canonTool = (key, name) => (key === 'cicd' && isGitlabCi(name) ? GITLAB_CI : name);

/** The toolchain as stored: names per touch point (known or the customer's own), with the access needed. */
export function cleanToolchain(t) {
  if (!t || typeof t !== 'object') return null;
  const out = {};
  for (const c of TOOLCHAIN) {
    const v = t[c.key];
    const names = Array.isArray(v) ? v : Array.isArray(v?.tools) ? v.tools : [];
    out[c.key] = { tools: [...new Set(names.map((x) => canonTool(c.key, text(x, 60))).filter(Boolean))].slice(0, 20), access: text(v?.access, 80) };
  }
  out.languages = text(t.languages, 300);
  return out;
}

/** The plan: scope, support and success objectives, what is out of scope, and the overview letter if written. */
export function cleanPlan(p) {
  if (!p || typeof p !== 'object') return null;
  return {
    scope: list(p.scope),
    support: list(p.support),
    success: list(p.success),
    outOfScope: text(p.outOfScope, 600),
    accountName: text(p.accountName, 120),
    // The environment: what is scanned and tested (the RW report and the environment slides show them).
    repositories: text(p.repositories, 600),
    targets: text(p.targets, 600),
    letter: String(p.letter ?? '').replace(/\r/g, '').slice(0, 6000).trim(),
    quote: text(p.quote, 200),
  };
}

/** Catalogue ids for the tools picked, so integration criteria can follow the toolchain. */
export function catalogIdsOf(toolchain) {
  const ids = new Set();
  for (const c of TOOLCHAIN) for (const [name, id] of c.tools) if (id && toolchain?.[c.key]?.tools?.some((t) => canonTool(c.key, t) === name)) ids.add(id);
  return [...ids];
}

/** Salesforce's toolchain fields, each with its "Other …" field: free text, for what the main field's list lacks. */
export const SF_OTHER = { scm: 'otherScm', ide: 'otherIde', bugTracking: 'otherBugTracking', build: 'otherBuild', languages: 'otherLanguages' };
/** "N/A" in a toolchain field: the customer did not share it during discovery or the POV, or uses none. An answer. */
export const isNoTool = (v) => /^(n\s*\/?\s*a|none|nil|not applicable)\.?$/i.test(String(v ?? '').trim());
/**
 * One toolchain field as Salesforce has it, its "Other …" field included: `text` to show, `names` the tools in the
 * other field. "-" is empty; "N/A" (`none`) is an answer, so the field is not missing, but no tool either.
 */
export function sfToolOf(sf, key) {
  const main = String(sf?.[key] ?? '').trim();
  const raw = String(sf?.[SF_OTHER[key]] ?? '').trim();
  const other = /^[-–—.\s]*$/.test(raw) ? '' : raw;
  const names = isNoTool(other) ? [] : other.split(/[;,\n]/).map((x) => x.trim()).filter(Boolean);
  // "Other" picked in the list only says that the other field is filled.
  const picked = main.split(/;\s*/).filter((x) => x && !isNoTool(x) && !(names.length && /^other$/i.test(x)));
  const none = !picked.length && !names.length && (isNoTool(main) || isNoTool(other));
  return { none, text: [...picked, ...names.filter((n) => !picked.some((p) => p.toLowerCase() === n.toLowerCase()))].join('; ') || (none ? 'N/A' : ''), names };
}

/**
 * The toolchain from the Salesforce POV report (Source Repository, IDE, Bug tracking, Build management, Development
 * languages): each named tool matched to the toolchain's own names ("Visual Studio Code" → VS Code); null if none.
 */
export function toolchainFromSalesforce(rec) {
  const ALIAS = { 'visual studio code': 'VS Code', vscode: 'VS Code', intellij: 'JetBrains', pycharm: 'JetBrains', 'azure repos': 'Azure DevOps', 'github actions': 'GitHub Actions', 'azure pipelines': 'Azure Pipelines' };
  const from = { scm: 'scm', ide: 'ide', feedback: 'bugTracking', cicd: 'build' };
  const out = {};
  let any = false;
  for (const c of TOOLCHAIN) {
    const others = from[c.key] ? sfToolOf(rec, from[c.key]).names : [];
    const names = [...String(rec[from[c.key]] ?? '').split(/[;,/]/).map((x) => x.trim()).filter(Boolean), ...others];
    const tools = [];
    for (const n of names) {
      const want = canonTool(c.key, ALIAS[n.toLowerCase()] ?? n).toLowerCase();
      const hit = c.tools.find(([label]) => label.toLowerCase() === want);
      // Named in the “Other …” field and not one Kendra lists: kept as written.
      const name = hit?.[0] ?? (others.includes(n) ? n.slice(0, 60) : '');
      if (name && !tools.includes(name)) tools.push(name);
    }
    out[c.key] = { tools, access: '' };
    if (tools.length) any = true;
  }
  const langs = sfToolOf(rec, 'languages');
  out.languages = (langs.none ? '' : langs.text).replace(/;\s*/g, ', ').slice(0, 300);
  return any || out.languages ? out : null;
}
