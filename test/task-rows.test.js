// The POV report has one row per activity task: POC / POV, Demo, RFP / RFI. Each is read for what it is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordsOf, techStatusFlags, taskKindOf } from '../src/salesforce.js';
import { techTagLine, sfUpdatesOf } from '../src/sf-updates.js';

const HEAD = ['Opp ID', 'Account name', 'Opportunity Name', 'Subject', 'Status', 'Start Date', 'End Date', 'Stage', 'Technical status and next steps'];
const ID1 = '006AB000001TSKAYA4';
const ID2 = '006AB000002TSKBYA4';
const rows = [
  HEAD,
  [ID1, 'Northwind A', 'Northwind A-2027', 'POC', 'In Progress', '11/19/2026', '12/18/2026', 'Technical Validation', 'Demo✅ POV🕓 APMA🕓 CONF✅ T&R🕓 AI🕓 DA🕓 Fusion🕓'],
  [ID1, 'Northwind A', 'Northwind A-2027', 'Demo', 'Completed', '10/01/2026', '10/01/2026', 'Technical Validation', 'Demo✅ POV🕓 APMA🕓 CONF✅ T&R🕓 AI🕓 DA🕓 Fusion🕓'],
  [ID1, 'Northwind A', 'Northwind A-2027', 'RFP response', 'In Progress', '11/01/2026', '11/30/2026', 'Technical Validation', 'Demo✅ POV🕓 APMA🕓 CONF✅ T&R🕓 AI🕓 DA🕓 Fusion🕓'],
  [ID2, 'Northwind B', 'Northwind B-2027', 'Demo', 'Not Started', '01/10/2027', '01/10/2027', 'Discovery', 'Demo✅ POV🕓 APMA🕓 CONF✅ T&R🕓 AI🕓 DA🕓 Fusion🕓'],
];

test('task kinds by subject', () => {
  assert.deepEqual(['POC', 'POV - phase 2', 'Proof of value', 'Demo', 'Product demo', 'RFP', 'RFI answers', 'Call'].map(taskKindOf), ['poc', 'poc', 'poc', 'demo', 'demo', 'rfp', 'rfp', 'other']);
});

test('the POC row gives the POV task and dates; Demo and RFP / RFI are kept apart; a demo is never the POV', () => {
  const [a, b] = recordsOf(rows).records;
  assert.deepEqual([a.subject, a.taskStatus, a.startDate, a.endDate, a.povTasks], ['POC', 'In Progress', '2026-11-19', '2026-12-18', 1]);
  assert.equal(a.demoTask.done, true);
  assert.deepEqual([a.rfpTask.subject, a.rfpTask.done], ['RFP response', false]);
  // Only a demo: no POV task, no POV dates.
  assert.equal(b.subject, undefined);
  assert.equal(b.startDate, undefined);
  assert.equal(b.povTasks, 0);
  assert.equal(b.demoTask.done, false);
});

test('tags: Demo from the Demo task, RFP / RFI from its task; Demo ✅ with no Demo task asks for one', () => {
  const [a, b] = recordsOf(rows).records;
  assert.equal(techTagLine({ stage: 'pov', salesforce: a }), 'Demo✅ POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓 RFP🕓');
  assert.equal(techTagLine({ stage: 'technical', salesforce: b }).split(' ')[0], 'Demo✅', 'an open Demo task is seen: green');
  const none = { ...a, demoTask: null };
  assert.ok(techStatusFlags(none, { stage: 'pov' }).some((f) => f.key === 'demo-task'));
  assert.ok(!techStatusFlags(a, { stage: 'pov' }).some((f) => f.key === 'demo-task'));
  // Done RFP: ✅.
  assert.match(techTagLine({ stage: 'pov', salesforce: { ...a, rfpTask: { ...a.rfpTask, done: true } } }), /RFP✅$/);
});

test('a tag line that lost its emoji (Salesforce .xls) is neither checked nor rewritten', () => {
  const sf = { techStatus: 'Demo? POV🕓 APMA? CONF? T&R? AI ? DA ?\n8Dec26HG: POC in progress', demoTask: null };
  assert.deepEqual(techStatusFlags(sf, { stage: 'technical' }), []);
  assert.deepEqual(sfUpdatesOf({ stage: 'technical', sessions: [], salesforce: sf }).filter((u) => u.key === 'tech'), []);
});

test('INF is retired: flagged to be taken off the status line, and left out of the line Kendra drafts', async () => {
  const { techTagPlan } = await import('../src/sf-updates.js');
  const sf = { techStatus: 'Demo✅ POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓 INF✅\n20Dec26AB: kickoff done' };
  const texts = techStatusFlags(sf, { stage: 'pov', now: Date.parse('2026-12-28') }).map((f) => f.text);
  assert.ok(texts.some((t) => /INF is retired \(take it off the status line\)/.test(t)), texts.join(' | '));
  assert.ok(!texts.some((t) => /not the process/.test(t)), 'not an unknown code any more');
  assert.equal(techTagPlan({ stage: 'pov', criteria: [] }, sf).line, 'Demo✅ POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓');
});

test('what to put right in Salesforce says on which record: the opportunity or the POV task', async () => {
  const { sfFlagsOf } = await import('../src/salesforce.js');
  const sf = { startDate: '', products: '', presalesStage: '', closeQuarter: '', taskStatus: 'In Progress', ide: '', build: '', techStatus: 'Demo✅ POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓 INF✅\n20Dec26AB: kickoff' };
  const flags = sfFlagsOf(sf, { running: true, stage: 'pov', now: Date.parse('2026-12-28') });
  const at = (where) => flags.filter((f) => f.where === where).map((f) => f.text).join(' | ');
  assert.match(at('opportunity'), /Closed Quarter/);
  assert.doesNotMatch(JSON.stringify(flags), /Product\/s Interested In|Presales Stage/, 'no longer checked');
  assert.doesNotMatch(at('opportunity'), /Start Date/);
  assert.match(at('opportunity'), /INF is retired/);
  assert.match(at('task'), /Start Date/);
  assert.match(at('task'), /IDE, Build management/);
  assert.ok(flags.every((f) => ['opportunity', 'task', 'other'].includes(f.where)));
});

test('Demo is done only by a completed Demo task the SE created, never by Solution Demos in the MEDDIC report', async () => {
  const { techTagPlan } = await import('../src/sf-updates.js');
  const line = 'Demo❌ POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓\n20Dec26AB: kickoff';
  const ticked = { techStatus: line, demos: true, demoTask: null };
  assert.match(techTagPlan({ stage: 'pov', criteria: [] }, ticked).line, /^Demo❌/, 'Solution Demos alone changes nothing');
  assert.ok(!techStatusFlags(ticked, { stage: 'pov', now: Date.parse('2026-12-28') }).some((f) => /Solution Demos/.test(f.text)));
  const done = { techStatus: line, demos: false, demoTask: { subject: 'Demo', status: 'Completed', done: true } };
  assert.match(techTagPlan({ stage: 'pov', criteria: [] }, done).line, /^Demo✅/);
  // Seen is enough: an open Demo task makes Demo green too; none in a report that holds Demo tasks turns it off.
  assert.match(techTagPlan({ stage: 'pov', criteria: [] }, { techStatus: line, demoTask: { subject: 'Demo', status: 'Open', done: false } }).line, /^Demo✅/);
  const none = techTagPlan({ stage: 'pov', criteria: [] }, { techStatus: 'Demo✅ POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓', demoTask: null });
  assert.match(none.line, /^Demo❌/);
  assert.ok(none.reasons.includes('Demo: no Demo task in Salesforce'));
  assert.match(techTagPlan({ stage: 'pov', criteria: [] }, { techStatus: 'Demo✅ POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓' }).line, /^Demo✅/, 'no Demo task rows read at all: left as the SE set it');
  assert.ok(techStatusFlags(done, { stage: 'pov', now: Date.parse('2026-12-28') }).some((f) => /a Demo task is in Salesforce but Demo is not ✅/.test(f.text)));
});

test('"Azure DevOps (on-prem)" in Salesforce stands for every Azure DevOps tool: nothing of that family is asked for on top of it', () => {
  const opp = { stage: 'pov', sessions: [], toolchain: { cicd: { tools: ['Azure Pipelines'] }, scm: { tools: ['Azure Repos', 'GitHub'] } }, salesforce: { build: 'Azure DevOps (on-prem); Other', scm: 'Azure DevOps (on-prem)' } };
  const ups = sfUpdatesOf(opp).filter((u) => u.key.startsWith('tool-'));
  assert.ok(!ups.some((u) => u.field === 'Build management'), JSON.stringify(ups));
  assert.equal(ups.find((u) => u.field === 'Source Repository')?.kendra, 'Azure DevOps (on-prem); GitHub', 'another tool is still asked for');
});

test('GitLab Runners, GitLab CI/CD and GitLab Pipelines are one tool', async () => {
  const { toolchainFromSalesforce, cleanToolchain, catalogIdsOf } = await import('../src/toolchain.js');
  const asked = (tools, build) => sfUpdatesOf({ stage: 'pov', sessions: [], toolchain: { cicd: { tools } }, salesforce: { build } }).find((u) => u.field === 'Build management')?.kendra;
  for (const sf of ['GitLab Runners', 'GitLab CI/CD', 'GitLab Pipelines', 'Gitlab CI', 'Jenkins; GitLab Runners']) for (const k of ['GitLab CI/CD', 'GitLab Pipelines', 'GitLab Runners']) assert.equal(asked([k], sf), undefined, `${k} against ${sf}`);
  assert.equal(asked(['GitLab CI/CD', 'GitLab Pipelines'], ''), 'GitLab Runners', 'asked once, by the name Salesforce has');
  assert.equal(asked(['GitLab CI/CD', 'Jenkins'], 'GitLab Runners'), 'GitLab Runners; Jenkins', 'another tool is still asked for');
  assert.deepEqual(toolchainFromSalesforce({ build: 'GitLab Runners; GitLab CI/CD', scm: 'GitLab' }).cicd.tools, ['GitLab CI/CD']);
  const t = cleanToolchain({ cicd: { tools: ['GitLab Pipelines', 'GitLab CI/CD', 'Jenkins'] }, scm: { tools: ['GitLab'] } });
  assert.deepEqual([t.cicd.tools, t.scm.tools], [['GitLab CI/CD', 'Jenkins'], ['GitLab']], 'the repository stays GitLab');
  assert.ok(catalogIdsOf({ cicd: { tools: ['GitLab Runners'] } }).includes('gitlab-ci'));
});

test('the "Other …" toolchain fields stand in for an empty main field; "N/A" is an answer, "-" is not', async () => {
  const { toolchainFromSalesforce, sfToolOf } = await import('../src/toolchain.js');
  const { recordsOf, sfFlagsOf } = await import('../src/salesforce.js');
  const [rec] = recordsOf([
    ['Account Name', 'Opportunity Name', 'Trial Status', 'Other Build management', 'Other Development Languages', 'Other IDE', 'Other Source Repository'],
    ['Northwind', 'Northwind - CxOne', '', 'N/A', '', '-', 'Local'],
  ]).records;
  assert.deepEqual([rec.otherBuild, rec.otherLanguages, rec.otherIde, rec.otherScm], ['N/A', '', '-', 'Local']);
  assert.equal('scm' in rec, false, 'never taken for the main field');
  const sf = { scm: '', ide: '', bugTracking: 'JIRA', build: '', languages: '', ...rec };
  assert.equal(sfFlagsOf(sf).find((f) => f.key === 'tools').text, 'Empty in Salesforce (POV task toolchain): IDE, Development languages');
  const tc = toolchainFromSalesforce(sf);
  assert.deepEqual([tc.scm.tools, tc.cicd.tools, tc.feedback.tools, tc.languages], [['Local'], [], ['Jira'], '']);
  // Beside what the list has: "Other" there is replaced by what it stands for; a tool Kendra knows is matched.
  assert.equal(sfToolOf({ build: 'Jenkins; Other', otherBuild: 'Harness' }, 'build').text, 'Jenkins; Harness');
  assert.equal(sfToolOf({ build: 'Jenkins', otherBuild: 'N/A' }, 'build').text, 'Jenkins');
  assert.deepEqual(toolchainFromSalesforce({ build: 'Other', otherBuild: 'teamcity, Harness' }).cicd.tools, ['TeamCity', 'Harness']);
  assert.equal(toolchainFromSalesforce({ languages: '', otherLanguages: 'COBOL; RPG' }).languages, 'COBOL, RPG');
  assert.equal(toolchainFromSalesforce({ languages: '', otherLanguages: 'N/A' }), null);
  // N/A in the main field is the same answer: no tool, no language, nothing missing.
  assert.equal(toolchainFromSalesforce({ languages: 'N/A', ide: 'NA' }), null);
  assert.equal(sfFlagsOf({ scm: 'N/A', ide: 'GitHub' }).find((f) => f.key === 'tools'), undefined);
  assert.deepEqual(sfToolOf({ build: 'N/A', otherBuild: 'Harness' }, 'build').text, 'Harness');
  // What Kendra has and the other field already names is not asked for.
  const ask = (o) => sfUpdatesOf({ stage: 'pov', sessions: [], toolchain: { cicd: { tools: ['Harness', 'Jenkins'] } }, salesforce: o }).find((u) => u.field === 'Build management')?.kendra;
  assert.equal(ask({ build: 'Jenkins', otherBuild: 'Harness' }), undefined);
  assert.equal(ask({ build: '', otherBuild: 'Harness' }), 'Jenkins', 'only the main field’s own value');
  assert.equal(ask({ build: 'N/A' }), 'Harness; Jenkins', 'known in Kendra after all: put in place of N/A');
});
