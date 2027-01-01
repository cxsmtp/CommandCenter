/**
 * Kendra: discovery → technical sessions → POV → outcome, for every SE in a team, in one place.
 *
 * One dependency (nodemailer). Everything it keeps lives in the data folder (CC_DATA_DIR, /data in the container).
 */
import { stillAsked, excludedOf, isExcluded } from './todo-exclude.js';
import http from 'node:http';
import { AsyncLocalStorage } from 'node:async_hooks';
import { diff as dataDiff, summary as diffSummary, SKIP as UNRECORDED } from './changes.js';
import https from 'node:https';
import net from 'node:net';
import { startMode, tlsOptions, certificateInfo, saveUploaded, removeUploaded } from './tls.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Db, fail, text, dateOnly, email as cleanEmail } from './db.js';
import { Backups } from './backups.js';
import { Trail } from './trail.js';
import { TrailCheck } from './trail-check.js';
import { Watchdog, healthChecks } from './health.js';
import { sfUpdatesOf, hasApma } from './sf-updates.js';
import { id18, readTable, readCsv, recordsOf, matchRecords, logMessage, opportunityIdOf, meddicOf, sfFlagsOf, taskTenantFlags, techStatusFlags, taskUrlOf, isPartnerPov, sameId, trialRunning, SF_LABELS, povStageOf, isTrialsReport, MEDDIC_KEYS } from './salesforce.js';
import { MeddicGate, OVERRIDE_DAYS } from './meddic-gate.js';
import { SfMailbox } from './sf-mailbox.js';
import { Templates } from './templates.js';
import { Bank } from './bank.js';
import { rwReport } from './guide.js';
import { makePass, readPass, newLinkKey, safePath, cleanPartnerUrl, movePage } from './link.js';
import { Links, Help, imageFrom, maskEmail } from './self-service.js';
import { Sso, mergeSso } from './sso.js';
import { tenantEvidence } from './tenant-evidence.js';
import { Library } from './library.js';
import { Users, ROLES, PERMISSIONS, DEFAULT_MATRIX, THEMES, validZone } from './users.js';
import { Catalog, CATEGORIES, tenantFacts, evaluate, provingScans } from './catalog.js';
import { HELPER_RULES, HELPER_VERSION, HELPER_MIN } from './sf-helper-rules.js';
import { meddicSuggestions } from './meddic-suggest.js';
import { cancelOpen, cancelStep, cancelTodo, caseNeeded, knownTimeline, missingOf, saveExplanation, sfOver, trialOf } from './pov-cancel.js';
import { PovLog, REPORTS, diagnose, readOne, troubleFiles } from './troubleshoot.js';
import { saveWon, wonItem, wonWithout } from './won-no-pov.js';
import { lateDone, lateOpen, readComments, readWrote, saveLate, wroteOf } from './late-pov.js';
import { isVia, viaName, partnerPeople, contactSigns, contactQuestion, setContact, setWho } from './partner.js';
import { Opportunities, SF_CLOSED, sfHeld, sfWatched, sfStageClosed, STAGES, CRITERION_STATUS, SESSION_TYPES, followupSplit, hasDetails, ftrOf, sfOppIdOf, sfLockedKeys, publicOpp, keepProof, track, criterionTimeline, progressOf, wordsOf, isMuted, povTeam, nextStepsOf } from './opportunities.js';
import { Monitor } from './monitor.js';
import { Mailer, TEMPLATES, draft, cleanMessage, toEml } from './mail.js';
import { askedOf, chaseMail, dueFrom, groupOf, itemId, progressSince } from './chase.js';
import { notesPdf, notesPdfName, notesMail } from './notes-pdf.js';
import { SfApi, instanceOf as sfInstanceOf } from './sf-api.js';
import { successReport } from './report.js';
import { evidencePack } from './evidence-pack.js';
import { Notices, dueNotices } from './notices.js';
import { wordingSuggestions } from './wording.js';
import { readCriteria, trackingFor, trackingOffer, goalFor, ownGoalKey } from './criteria-import.js';
import { eventsOf, scanLog, exportSbom, peopleActivity, SCAN_WINDOW_DAYS, slimScan } from './collector.js';
import { finalDeck } from './deck.js';
import { wipDeck, checkTemplate, analyzeTemplate } from './wip.js';
import { SharePoint } from './sharepoint.js';
import { measurable } from './measurable.js';
import { calendar, upcoming, invitees } from './ics.js';
import { DeckTemplates, SLIDES, DEFAULT_LAYOUT, SLIDE_VARIANTS, DEFAULT_VARIANTS, cleanLayout, cleanVariants, cleanTitles, cleanAdds } from './deck-templates.js';
import { proofOf, scanFits } from './evidence.js';
import { scopedProof, PROOF_VERSION } from './proof.js';
import { demoOpportunity, demoScreenshot } from './deck-demo.js';
import { canPreview, previewDeck, fingerprint, prunePreviews, previewProblem } from './deck-preview.js';
import { lockDataDir, preflight, AdminAlerts, ErrorLog, verifyManifest, slowSpotsText } from './stability.js';
import { readApma, cleanApma, forAnotherCustomer } from './apma.js';
import { TOOLCHAIN, POV_ROLES, PLAN_DEFAULTS, DEVSECOPS, AM_ROLES, SF_OTHER, sfToolOf } from './toolchain.js';
import { gaps, rollups, dayReading, insightsMore, acvOnce } from './insights.js';
import { povStatus, STATUSES } from './pov-status.js';
import { readable as auditReadable, merged as auditMerged } from './audit-view.js';
import { reportCard, targetOf, cleanTarget, quarterSpan } from './report-card.js';
import { compliance as complianceOf, tenantCloseItem, GUIDE, guideStepOf, effectiveness as effectivenessOf, streak as streakStep, streakDays, badgesHeld, BADGES, EFFECTIVENESS_PARTS } from './effectiveness.js';
import { seMail, summaryMail } from './daily-mail.js';
import { behindStep, behindText, waitedOf } from './behind.js';
import { cleanDays, cleanMin, daysWords, mailPlan } from './mail-days.js';
import { flowView } from './flow.js';
import { Updater, RESTART_CODE } from './updates.js';
import { Audit } from './audit.js';
import { zip } from './zip.js';
import { createStatic } from './static-files.js';
import { gzipSync } from 'node:zlib';
import { AiActions } from './ai-actions.js';
import { LightMissionZero } from './light-mz.js';
import { CreditGuard } from './credit-guard.js';
import { lightReport } from './light-report.js';
import { valueOf, ratesFor, cleanRates, totalValue, VALUE_DEFAULTS } from './value.js';
import { spawn } from 'node:child_process';
import { criteriaForecast, creditsForecast, activityForecast, portfolioForecast } from './forecast.js';
import { resultsPage } from './results.js';
import { platformView, AI_POWERED, stateOf } from './platform.js';
import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { CxClient } from './cxone/client.js';
import { deriveConnection, publicConnection, scrubText } from './cxone/endpoints.js';
import { tenantColours } from '../public/tenant-colour.js';
import { linkGet, peerCertificate, isCertError } from './link-fetch.js';
import { track as busyTrack, startSampler, stopSampler, stallsSince } from './busy.js';

// Whole calendar days from today (UTC) to a date: 27 Nov → 18 Dec is 21, whatever the hour.
const daysTo = (date, now = Date.now()) => Math.round((Date.parse(`${String(date).slice(0, 10)}T00:00:00Z`) - Date.parse(`${new Date(now).toISOString().slice(0, 10)}T00:00:00Z`)) / 86_400_000);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const STARTED_AT = new Date().toISOString();
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };
const MAX_BODY = 512 * 1024;
const DAY = 86_400_000;
const KINDS = new Set(['stakeholders', 'sessions', 'notes', 'tasks', 'criteria']);
// Read on the clock: the POVs in flight and the planned ones (src/monitor.js cadence() paces the rest).
const POLLED_STAGES = new Set(['pov', 'first_call', 'discovery', 'technical']);
const DEFAULT_SETTINGS = { orgName: 'Kendra', refreshMinutes: 480, defaultTheme: 'orbit', defaultMode: 'light', lookForAll: false, weeklyDrafts: true, mailApp: 'outlook', lateCases: true, reportStyle: 'classic', salesRegions: ['AMA', 'AMS', 'Europe'] };

export function createApp({ dataDir = process.env.CC_DATA_DIR || path.join(ROOT, 'data'), collectFn, verifyKey = defaultVerify, secureCookies = process.env.CC_SECURE_COOKIES === 'true', updaterOptions = null, backupOptions = null, startBackground = true, tls = false, clientFor = null } = {}) {
  const SEV_RANK = (v) => { const i = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'].indexOf(v); return i < 0 ? 9 : i; };
  // HTTPS served here (src/tls.js): the given certificate, else a self-signed one; cookies are then always Secure.
  const cert = tls ? tlsOptions(dataDir) : null;
  if (cert) secureCookies = true;
  // One server per data folder, and what a crash left half-written cleared, before anything is read.
  const releaseLock = lockDataDir(dataDir);
  for (const note of preflight(dataDir)) console.warn(`[start] ${note}`);
  const db = new Db(dataDir);
  // A restore chosen before the restart is put in place now, before any record is read.
  {
    const restored = new Backups({ dataDir, vault: db.vault }).applyPending();
    if (restored) console.log(`[start] Restored the backup ${restored}.`);
  }
  const users = new Users(db);
  const catalog = new Catalog(db);
  const library = new Library(db);
  const bank = new Bank(db, { catalog, library });
  const opps = new Opportunities(db, { users, catalog, bank });
  const mailer = new Mailer(db);
  const PREVIEWS = path.join(dataDir, 'previews');
  /** "Read every POV tenant now", per person: how far it got and what it found. */
  const refreshJobs = new Map();
  const links = new Links(db);
  // Single sign-on with SAML 2.0 (src/sso.js, as in the FTR command center).
  const sso = new Sso({ settings: () => db.read('settings', {}).sso, publicUrl: String(process.env.CC_PUBLIC_URL || '') });
  const leadersList = () => users.list().filter((u) => u.active !== false && ['vp', 'leader', 'team_lead'].includes(u.role)).map((u) => ({ id: u.id, name: u.name, role: u.roleLabel }));
  const help = new Help(db);
  // Sign-in rules (Settings → Sign-in): who may reset a forgotten password by email; who may join by themselves.
  const signinRules = () => {
    const v = db.read('settings', {}).signin ?? {};
    // As in the FTR command center: anyone with a checkmarx.com address may join by themselves unless an Admin turned
    // it off (an Admin's own choice is kept; this only fills the gap where nothing was chosen).
    return { reset: ['everyone', 'not-admins', 'nobody'].includes(v.reset) ? v.reset : 'everyone', join: { enabled: v.join?.enabled !== false, domains: Array.isArray(v.join?.domains) && v.join.domains.length ? v.join.domains : ['checkmarx.com'] } };
  };
  const publicUrl = () => String(process.env.CC_PUBLIC_URL || '').replace(/\/$/, '');
  const mailReady = () => {
    const missing = [];
    if (!mailer.configured) missing.push('The email server is not set up (Settings → Email).');
    if (!publicUrl()) missing.push('CC_PUBLIC_URL is not set to the https address people use.');
    return missing;
  };
  const brand = () => {
    const b = db.read('brand', {});
    return { tagline: b.tagline ?? 'One line of sight', logoAt: b.logo?.at ?? null, iconAt: b.icon?.at ?? null, deckLogoAt: b.deckLogo?.at ?? null };
  };
  // What the page may see of the settings: never the email server's or the proxy's secrets.
  const settings = () => {
    const { smtp, network, lastWeeklyDrafts, salesforce, sharepoint: _sp, ...rest } = { ...DEFAULT_SETTINGS, ...db.read('settings', {}) };
    // The product's old names, saved as the organisation's name before it was renamed Kendra, read as Kendra.
    if (['Meridian', 'CommandCenter', 'Command Center'].includes(rest.orgName)) rest.orgName = 'Kendra';
    // The Checkmarx look was the website's for a day (1.0.122): it belongs to the deck's cover only, so it reads as Orbit.
    if (rest.defaultTheme === 'checkmarx') rest.defaultTheme = 'orbit';
    return { ...rest, security: { sessionHours: 12, maxAttempts: 10, ...(rest.security ?? {}) }, brand: brand() };
  };
  const fullSettings = () => db.read('settings', {});
  // Light became the default look (2026-11): once, an organisation still on the old dark default moves to light.
  {
    const all = db.read('settings', {});
    if (!all.lightDefault) {
      if (all.defaultMode === 'dark') all.defaultMode = 'light';
      all.lightDefault = true;
      db.write('settings', all);
    }
  }
  // Linked apps: the FTR Credits Command Center, one sign-in for both (src/link.js).
  const linkSettings = () => {
    const l = db.read('settings', {}).link ?? {};
    return { ftrUrl: l.ftrUrl ?? '', key: l.key ? db.open(l.key) : '', at: l.at ?? null, by: l.by ?? '', teams: l.teams !== false, domains: Array.isArray(l.domains) ? l.domains : ['checkmarx.com'], lastSync: l.lastSync ?? null, certPin: l.certPin ?? null };
  };
  const linkReady = () => {
    const l = linkSettings();
    return Boolean(l.ftrUrl && l.key);
  };
  const usedPasses = new Map();
  /** The FTR command center's team structure, read with a pass made for this alone, made into Kendra's reporting tree. */
  let syncing = null;
  async function syncTeams(by = null) {
    if (syncing) return syncing;
    syncing = (async () => {
      const l = linkSettings();
      const save = (lastSync) => {
        const all = db.read('settings', {});
        if (all.link) all.link.lastSync = lastSync;
        db.write('settings', all);
        return lastSync;
      };
      try {
        if (!linkReady()) throw new Error('Not linked to the FTR command center.');
        const pass = makePass({ key: l.key, from: 'kendra', to: 'ftr', purpose: 'directory' });
        const r = await linkGet(`${l.ftrUrl}/link/kendra/directory`, { headers: { 'X-Link-Pass': pass, Accept: 'application/json' }, pin: l.certPin?.fingerprint });
        const body = r.body;
        if (!r.ok) throw new Error(body.error || `The FTR command center answered ${r.status}.`);
        const counts = users.syncDirectory(body, { teamRegions: settings().teamRegions ?? {} });
        // Kept so an Admin can give each team its sales region, and so that applies at once without another read.
        db.write('ftrDirectory', { at: new Date().toISOString(), teams: body.teams ?? [], people: body.people ?? [] });
        audit.record(by, 'people', `Teams from the FTR command center: ${counts.added} added, ${counts.updated} changed, ${counts.off} turned off`);
        return save({ at: new Date().toISOString(), ok: true, teams: (body.teams ?? []).length, people: (body.people ?? []).length, ...counts });
      } catch (error) {
        audit.record(by, 'people', `Teams from the FTR command center failed: ${error.message}`);
        // "fetch failed" says nothing: name the cause (no route, name not found, certificate, refused) and the address.
        const cause = error.cause?.code || error.cause?.message || '';
        const cert = isCertError(error) && error.code !== 'CERT_PIN_MISMATCH';
        const why = cert
          ? `The FTR command center’s certificate is not trusted by this server (${cause || 'certificate'}). Your browser accepted it, this server does not: use “Trust its certificate” under Linked apps.`
          : /fetch failed/i.test(error.message) ? `Could not reach ${l.ftrUrl || 'the FTR command center'}${cause ? ` (${cause})` : ''}: check the address under Linked apps, and that this server can reach it (network, firewall).` : error.message;
        return save({ at: new Date().toISOString(), ok: false, error: String(why).slice(0, 300), ...(cert ? { cert: true } : {}) });
      } finally {
        syncing = null;
      }
    })();
    return syncing;
  }
  // The FTR command center's credit projections for the opportunities followed here, by their Salesforce ids, read with
  // a pass made for this alone (hourly, and when the Portfolio is opened and the last read is 15 minutes old). Kept
  // as the last answer: what the FTR command center says, not data of this instance.
  let projecting = null;
  async function syncProjections(by = null) {
    if (projecting) return projecting;
    projecting = (async () => {
      const l = linkSettings();
      const ids = [...new Set(opps.raw().map(sfOppIdOf).filter(Boolean))];
      try {
        if (!linkReady()) return null;
        const pass = makePass({ key: l.key, from: 'kendra', to: 'ftr', purpose: 'projections' });
        const r = await linkGet(`${l.ftrUrl}/link/kendra/projections?ids=${ids.join(',')}`, { headers: { 'X-Link-Pass': pass, Accept: 'application/json' }, pin: l.certPin?.fingerprint });
        const body = r.body;
        if (!r.ok) throw new Error(body.error || `The FTR command center answered ${r.status}.`);
        const items = body.items && typeof body.items === 'object' ? body.items : {};
        const before = db.read('ftrProjections', {});
        db.write('ftrProjections', { at: new Date().toISOString(), ok: true, items, asked: ids.join(',') });
        rowCache.clear();
        overviewCache.clear();
        // Recorded when what the FTR command center says changed (it is read every few minutes).
        if (JSON.stringify(before.items ?? {}) !== JSON.stringify(items) || !before.ok) audit.record(by, 'opportunity', `Credit projections from the FTR command center: ${Object.keys(items).length} of ${ids.length} opportunities`);
      } catch (error) {
        const prev = db.read('ftrProjections', {});
        db.write('ftrProjections', { ...prev, at: new Date().toISOString(), ok: false, error: String(error.message).slice(0, 200) });
      } finally {
        projecting = null;
      }
      return db.read('ftrProjections', {});
    })();
    return projecting;
  }
  // The account manager the FTR command center gives with an opportunity's projection (picked there from its Sales people).
  const ftrAccountManagerOf = (opp) => {
    const id = sfOppIdOf(opp);
    const am = id ? db.read('ftrProjections', {}).items?.[id]?.accountManager : null;
    const name = typeof am?.name === 'string' ? am.name.trim().slice(0, 120) : '';
    return name || null;
  };
  // A meeting's notes PDF as an email attachment, when the email carries them (`attachNotes` is the meeting's id).
  const notesAttachment = (opp, sessionId) => {
    if (!sessionId) return null;
    const sess = (opp.sessions ?? []).find((x) => x.id === String(sessionId));
    if (!sess) throw fail(404, 'No such meeting.');
    return { session: sess, file: { filename: notesPdfName(opp, sess), content: notesPdf(opp, sess, { by: users.get(opp.ownerId)?.name ?? '' }), contentType: 'application/pdf' } };
  };
  // The notes went to the customer: kept on the meeting (the end-of-day reminder stops) and in the history.
  const markNotesSent = (user, oppId, sessionId, what) => {
    opps.mutate({ ...user, role: 'admin' }, oppId, fullSettings(), (o) => {
      const sess = (o.sessions ?? []).find((x) => x.id === sessionId);
      if (!sess) return;
      sess.notesSentAt = new Date().toISOString();
      sess.notesSentBy = user.id;
      const line = what.replace('%s', sess.title || 'the meeting');
      (o.history ??= []).push({ at: sess.notesSentAt, by: user.id, what: line });
      opps.onHistory?.({ opp: o, actor: user, what: line });
    });
  };
  const projectionOf = (opp) => {
    const id = sfOppIdOf(opp);
    const p = id ? db.read('ftrProjections', {}).items?.[id] : null;
    return p ? { total: Number(p.total) >= 0 && p.total !== null ? Number(p.total) : null, sold: Number(p.sold) || 0, account: String(p.account ?? '').slice(0, 120), how: String(p.how ?? ''), at: typeof p.at === 'string' ? p.at.slice(0, 40) : null } : null;
  };
  // Insights: one reading of every POV a day (score, critical gaps, amount), 120 days kept, to show what moved.
  const recordReading = () => {
    const day = new Date().toISOString().slice(0, 10);
    const h = db.read('insightsHistory', {});
    if (h[day] && Date.now() - (h[`${day}:at`] ?? 0) < 3_600_000) return;
    const now = Date.now();
    h[day] = dayReading(opps.raw().filter((o) => !o.insightsOff).map((o) => row(o, now)));
    h[`${day}:at`] = now;
    for (const k of Object.keys(h)) if (k.slice(0, 10) < new Date(now - 120 * 86_400_000).toISOString().slice(0, 10)) delete h[k];
    db.write('insightsHistory', h);
  };
  // Software integrity: the files running are the ones installed (checked at start, every 6 hours, and on demand).
  let integrity = null;
  const checkIntegrity = () => {
    try {
      integrity = { at: new Date().toISOString(), ...verifyManifest(ROOT) };
    } catch (error) {
      integrity = { at: new Date().toISOString(), ok: true, checked: false, changed: [], error: String(error.message ?? error).slice(0, 200) };
    }
    return integrity;
  };
  checkIntegrity();
  if (startBackground) setInterval(() => busyTrack('integrity check', checkIntegrity), 6 * 3_600_000).unref();
  // Teams from the FTR command center: a minute after start, then every hour (when linked and turned on).
  if (startBackground) {
    const teamSync = () => busyTrack('team sync', () => linkReady() && linkSettings().teams && syncTeams(null).catch(() => {}));
    setTimeout(teamSync, 60_000).unref();
    setInterval(teamSync, 3_600_000).unref();
    const projSync = () => busyTrack('projection sync', () => linkReady() && syncProjections(null).catch(() => {}));
    setTimeout(projSync, 90_000).unref();
    setInterval(projSync, 3_600_000).unref();
  }
  if (startBackground) setInterval(() => { try { busyTrack('hourly reading', recordReading); } catch {} }, 3_600_000).unref();
  const firstAdmin = users.ensureAdmin();
  // The audit trail: every change (kept for good) and every request (kept CC_ACCESS_DAYS days), chained and encrypted.
  const trail = new Trail({ dataDir, vault: db.vault });
  const audit = new Audit(db, trail);
  // Whether the trail is intact, checked in a thread of its own: soon after the start, then every hour.
  const trailCheck = new TrailCheck({ trail, dataDir });
  if (startBackground) {
    const check = () => trailCheck.run('changes').catch((e) => errorLog.write('audit-check', String(e.message).slice(0, 200)));
    setTimeout(check, 30_000).unref();
    setInterval(check, 3_600_000).unref();
  }
  const healthNow = () => healthChecks({ db, backups: backupStore, monitor, chain: trailCheck.last('changes'), updater, watchdog, version: VERSION, certValidTo: certValidTo(), drill: db.read('drill', null), integrity, pull: db.read('backupPull', null) });
  // Tenants read every 8 hours (2026-12, asked by the owner): once, an organisation still on the old 30-minute default
  // moves to 480 minutes. One that chose another interval keeps it; the change is in the audit log.
  {
    const all = db.read('settings', {});
    if (!all.read8h) {
      const was = all.refreshMinutes;
      if (was === undefined || was === 30) all.refreshMinutes = 480;
      all.read8h = true;
      db.write('settings', all);
      if (was === 30) audit.record({ id: '', name: 'Kendra' }, 'settings', 'Tenant read interval: 30 → 480 minutes (every 8 hours), once, as the owner asked');
    }
  }
  // Each entry carries the request it came from, so an action and the fields it changed read as one (src/audit-view.js).
  audit.ridOf = () => acting.getStore()?.rid;
  // Every change to the data, field by field (src/changes.js): who made it (the request it came from, else Kendra
  // itself), what each field was and became, and which POV or record it is in.
  const acting = new AsyncLocalStorage();
  const STORE_LABEL = { opportunities: 'POV', users: 'Person', settings: 'Settings', catalog: 'Capability', templates: 'Template', bank: 'Criteria bank', library: 'SEAL library', deckTemplates: 'Deck template', teams: 'Team' };
  db.onWrite = (name, beforeText, afterText) => {
    if (UNRECORDED.has(name)) return;
    const ctx = acting.getStore();
    const who = ctx ? (ctx.user ??= (() => { try { return users.fromToken(cookie(ctx.req, 'cc_session'), { slide: false }); } catch { return null; } })()) : null;
    const via = ctx ? `${ctx.req.method} ${ctx.path}` : 'Kendra itself (a scheduled read or job)';
    const rid = ctx?.rid;
    setImmediate(() => {
      try {
        const changes = dataDiff(JSON.parse(beforeText ?? 'null'), JSON.parse(afterText));
        if (!changes.length) return;
        const groups = new Map();
        for (const c of changes) {
          const k = c.top?.id ?? '';
          if (!groups.has(k)) groups.set(k, { top: c.top, list: [] });
          groups.get(k).list.push({ path: c.top ? c.path.replace(/^[^.[]*\[[^\]]*\]\.?/, '') || '(record)' : c.path, before: c.before, after: c.after });
        }
        for (const { top, list } of groups.values()) {
          const isOpp = name === 'opportunities' && top;
          trail.change({
            by: who?.id ?? '',
            byName: who?.name ?? (ctx ? '' : 'Kendra'),
            role: who?.role ?? '',
            type: 'data',
            ...(rid ? { rid } : {}),
            what: `${STORE_LABEL[name] ?? name}${top?.name && !isOpp ? ` “${top.name}”` : ''}: ${diffSummary(list)}`,
            ...(isOpp ? { opp: top.id, customer: top.name } : {}),
            detail: { store: name, record: top?.name ?? '', via, changes: list },
          });
        }
      } catch (error) {
        console.error(`Recording the change to ${name} failed: ${error.message}`);
      }
    });
  };
  const templates = new Templates(db, { users, catalog });
  opps.onHistory = ({ opp, actor, what }) => {
    const who = actor?.id ? users.get(actor.id) ?? actor : null;
    const rid = acting.getStore()?.rid;
    trail.change({ by: who?.id ?? '', byName: who?.name ?? 'Kendra', role: who?.role ?? '', type: 'opportunity', what, opp: opp.id, customer: opp.customer, ...(rid ? { rid } : {}) });
  };
  const ai = new AiActions({ db, ...(clientFor ? { clientFor } : {}) });
  const lmz = new LightMissionZero({ db, ...(clientFor ? { clientFor } : {}) });
  const guard = new CreditGuard({ db, ...(clientFor ? { clientFor } : {}) });
  // ——— The MEDDIC gate (src/meddic-gate.js): on for every POV (Admins) or a manager's team ———
  const gate = new MeddicGate({ db, ...(clientFor ? { clientFor } : {}) });
  const gateApplies = (opp) => {
    const g = gate.settings();
    if (g.all) return true;
    return Object.keys(g.managers).some((mid) => {
      const mgr = users.get(mid);
      return Boolean(mgr && (mgr.id === opp.ownerId || users.isBelow(mgr, opp.ownerId)));
    });
  };
  /** The trial of a POV: created or not, running, expired or stopped (src/pov-cancel.js). */
  const trialOfPov = (opp) => {
    const sfId = opportunityIdOf(opp.salesforceUrl) || opp.salesforce?.id || '';
    return trialOf(opp, opp.tenant ? monitor.tenantLife(opp.id) : null, sfId ? trialRowOf(sfId) : null);
  };
  /** A POV whose task is cancelled holds its tenant closed, also once it is closed here; not a customer's production tenant. */
  const holdOf = (opp) => (opp.povCancel && opp.tenant && !opp.tenantProduction ? { at: opp.povCancel.at, stopped: ['expired', 'stopped'].includes(trialOfPov(opp).state) } : null);
  const gateDecide = (opp) => gate.decide(opp, { applies: gateApplies(opp), hasTenant: Boolean(opp.tenant), hold: holdOf(opp) });
  const KENDRA = { id: '', name: 'Kendra', role: 'admin' };
  /** The people who may cancel a POV once its SE explained it: the SE's manager, else the Admins. */
  const cancelReaders = (opp) => {
    const boss = users.get(users.get(opp.ownerId)?.managerId);
    return boss && boss.active !== false ? [boss] : users.list().filter((u) => u.role === 'admin' && u.active !== false);
  };
  /** The POV is cancelled, with the SE's explanation as its reason. The case raised is on record: the tenant is asked about again in a week. */
  const closeCancelled = (id, actor, how) => {
    const opp = opps.update({ ...actor, role: 'admin' }, id, { stage: 'cancelled', outcomeReason: opps.get(id).povCancel.happened }, fullSettings());
    opps.mutate(KENDRA, id, fullSettings(), (o) => {
      const at = new Date().toISOString();
      o.povCancel.done = { at, by: actor.id, byName: actor.name, how };
      if (o.povCancel.caseUrl) o.todoDone = { ...(o.todoDone ?? {}), 'tenant-close': { at, by: actor.id, kind: 'case' } };
    });
    audit.record(actor, 'opportunity', `${opp.customer}: POV cancelled (${how === 'salesforce' ? 'explained, and the opportunity is closed or omitted in Salesforce' : 'the SE’s explanation read'})`, { oppId: id });
  };
  /** One POV against the last Salesforce read: its task cancelled, taken up again, its trial expired, its opportunity closed. */
  const cancelSync = (id) => {
    let opp = opps.get(id);
    if (!opp) return;
    const s = fullSettings();
    const note = (fn, what) => {
      opps.mutate(KENDRA, id, s, (o) => {
        fn(o);
        (o.history ??= []).push({ at: new Date().toISOString(), by: '', byName: 'Kendra', what });
      });
      audit.record(KENDRA, 'opportunity', `${opp.customer}: ${what}`, { oppId: id });
      opp = opps.get(id);
      notify({ id });
    };
    const step = cancelStep(opp);
    if (step === 'start') {
      const t = trialOfPov(opp);
      const at = new Date().toISOString();
      note((o) => (o.povCancel = { at, trial: t.state }), `The POV task is ${opp.salesforce.taskStatus} in Salesforce; trial: ${{ none: 'none created', active: 'still active', expired: `expired${t.end ? ` on ${t.end}` : ''}`, stopped: 'stopped', unknown: 'created, not known whether it still runs' }[t.state]}`);
      if (opp.ownerId) notices.add(opp.ownerId, { oppId: id, kind: 'pov-cancel', text: `${opp.customer}: the POV task is cancelled in Salesforce. ${caseNeeded(t) ? 'Give the support case link and say' : 'Say'} what happened`, key: `povcancel|${id}|${at}` });
    } else if (step === 'back') {
      note((o) => {
        o.povCancels = [...(o.povCancels ?? []), o.povCancel].slice(-10);
        delete o.povCancel;
      }, `The POV task is ${opp.salesforce.taskStatus} in Salesforce again: the POV goes on`);
    }
    if (!cancelOpen(opp)) return;
    const t = trialOfPov(opp);
    if (t.state === 'expired' && !opp.povCancel.expiredSeen) note((o) => (o.povCancel.expiredSeen = t.end || new Date().toISOString().slice(0, 10)), `The trial expired${t.end ? ` on ${t.end}` : ''}, with the POV task cancelled`);
    if (opp.povCancel.explainedAt && sfOver(opp.salesforce)) {
      closeCancelled(id, KENDRA, 'salesforce');
      notify({ id });
    }
  };
  /** The trials still running on POVs added late or cancelled, for a manager to follow; none once an Admin turned it off. */
  const runningTrials = (viewer) => {
    if (!settings().lateCases) return [];
    return opps.visible(viewer).filter((o) => lateOpen(o) || o.late?.done || o.povCancel).flatMap((o) => {
      const t = o.tenantProduction ? null : trialOfPov(o);
      if (t?.state !== 'active') return [];
      return [{ id: o.id, customer: o.customer, se: users.get(o.ownerId)?.name ?? '', kind: o.povCancel ? 'cancelled' : 'late', end: t.end, caseUrl: o.povCancel?.caseUrl || o.late?.caseUrl || '' }];
    });
  };
  /** What the POV's page shows of it, and who may do what. */
  const cancelView = (opp, viewer) => {
    if (!opp.povCancel) return null;
    const t = trialOfPov(opp);
    const p = gate.pov(opp.id);
    const c = opp.povCancel;
    return {
      ...c, open: cancelOpen(opp), trial: t, caseNeeded: caseNeeded(t), missing: missingOf(c, t), sfOver: sfOver(opp.salesforce), sfStage: opp.salesforce?.stage ?? '', taskStatus: opp.salesforce?.taskStatus ?? '',
      disabled: (p.disabled ?? []).length, gateError: p.error ?? '', production: Boolean(opp.tenantProduction),
      known: knownTimeline(opp, t, { disabledAt: p.cancelled ? p.since : '', lastActivityAt: opp.tenant ? monitor.live(opp.id)?.summary?.lastActivityAt : '' }),
      canExplain: opps.canEdit(viewer, opp, fullSettings()), canCancel: viewer.role === 'admin' || opps.canDirect(viewer, opp), readers: cancelReaders(opp).map((u) => u.name).slice(0, 3),
    };
  };
  const GATE_ACTOR = { id: '', name: 'MEDDIC gate', role: 'system' };
  async function gateRun(opp, actor = null) {
    const d = gateDecide(opp);
    if (!opp.tenant || !['block', 'ok', 'off', 'closed', 'override'].includes(d.state)) return d;
    const errorBefore = gate.pov(opp.id).error ?? '';
    const who = actor ?? (d.cancelled ? KENDRA : GATE_ACTOR);
    const r = await gate.enforce(opp, opps.connection(opp.id), d, d.cancelled ? who : actor);
    if (r.disabled?.length) audit.record(who, 'tenant', `${opp.customer}: ${d.cancelled ? 'disabled' : 'MEDDIC gate disabled'} ${r.disabled.length} customer user(s) in the POV tenant (${d.cancelled ? 'the POV task is cancelled in Salesforce and the trial still runs' : d.stage?.state === 'early' ? `opportunity "${d.stage.stage}" in Salesforce, not Technical Validation` : d.meddic.missing.length ? `MEDDIC not acceptable: ${d.meddic.missing.join(', ')}` : 'MEDDIC not read yet'})`, { oppId: opp.id, users: r.disabled.map((x) => x.email || x.username) });
    if (r.enabled?.length) audit.record(who, 'tenant', `${opp.customer}: MEDDIC gate enabled ${r.enabled.length} customer user(s) again (${/no longer cancelled/.test(r.reason ?? '') ? 'the POV task is no longer cancelled' : d.state === 'ok' ? 'MEDDIC acceptable' : d.state === 'override' ? 'SE override' : d.state === 'closed' ? 'POV closed' : 'gate off'})`, { oppId: opp.id });
    // The same reason is recorded once, not at every check.
    if (r.error && r.error !== errorBefore) audit.record(who, 'tenant', `${opp.customer}: MEDDIC gate could not act: ${r.error}`, { oppId: opp.id });
    if (r.disabled?.length || r.enabled?.length) notify({ id: opp.id });
    return gateDecide(opp);
  }
  let gateRunning = null;
  let gateAgain = false;
  const gateTick = () => {
    if (draining) return gateRunning;
    // Asked for while a check runs (a Salesforce read just came in): once more after it, or that read would wait 5 minutes.
    if (gateRunning) {
      gateAgain = true;
      return gateRunning;
    }
    gateRunning = (async () => {
      for (const o of opps.raw()) {
        try {
          cancelSync(o.id);
          await gateRun(opps.get(o.id) ?? o);
        } catch (e) {
          errorLog.write('meddic-gate', String(e.message).slice(0, 200));
        }
      }
    })().finally(() => {
      gateRunning = null;
      if (!gateAgain) return;
      gateAgain = false;
      setImmediate(() => gateTick()?.catch?.(() => {}));
    });
    return gateRunning;
  };
  if (startBackground) {
    setTimeout(() => busyTrack('MEDDIC gate check', gateTick), 120_000).unref();
    setInterval(() => busyTrack('MEDDIC gate check', gateTick), 5 * 60_000).unref();
  }
  // Where each POV's Salesforce reports are opened (an Admin sets the two report links and their Opp ID filter).
  /** Each POV's own log of what Salesforce reads found for it and did. */
  const povLog = new PovLog(db);
  /** Who brings Salesforce in (the batch read, a dropped report): an Admin for every POV, a manager for their team's. */
  const readsSalesforce = (u) => u.role === 'admin' || users.list().some((x) => x.id !== u.id && users.isBelow(u, x.id));
  /** The Salesforce log: the last 2,000 lines of what each read asked, got and did. */
  const sfTrail = (lines) => {
    const now = new Date().toISOString();
    const all = [...db.read('sflog', []), ...lines.map((l) => ({ at: l.at ?? now, level: l.level ?? 'info', text: String(l.text ?? '').slice(0, 2000) }))];
    db.write('sflog', all.slice(-2000));
  };
  const sfReports = () => ({ pov: { url: '', param: 'fv1' }, meddic: { url: '', param: 'fv0' }, trials: { url: '', param: '' }, batch: 250, ...db.read('sfreports', {}) });
  // ——— The trials report: opportunities with a trial, read first at every Salesforce read. Those not in Kendra are a
  // backlog for their managers (Portfolio); a running trial without a POC task in Salesforce is urgent for its SE. ———
  const sfTrials = () => ({ at: null, by: '', rows: [], dismissed: {}, ...db.read('sftrials', {}) });
  const looseNm = (x) => String(x ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z]/g, '');
  /** The one active Kendra person with exactly this name, or null. */
  const personNamed = (name) => {
    const hits = looseNm(name) ? users.list().filter((u) => u.active !== false && looseNm(u.name) === looseNm(name)) : [];
    return hits.length === 1 ? hits[0] : null;
  };
  /** The opportunity's Lightning link, on the org of the trials report (or the POV report). */
  const oppLinkOf = (id) => {
    try {
      const h = new URL(sfReports().trials?.url || sfReports().pov?.url).hostname.replace(/\.my\.salesforce\.com$/, '.lightning.force.com');
      return `https://${h}/lightning/r/Opportunity/${id}/view`;
    } catch {
      return '';
    }
  };
  /** The POV in Kendra for a Salesforce opportunity ID, or null. */
  const povOfSfId = (id) => opps.raw().find((o) => sameId(opportunityIdOf(o.salesforceUrl) || o.salesforce?.id || '', id)) ?? null;
  /** The trials a person brings in and acts on: an Admin all; a manager those of their team's SEs and those whose SE
   *  is not in Kendra (someone has to add them). */
  const trialsFor = (user) => {
    const t = sfTrials();
    return t.rows.filter((r) => {
      if (user.role === 'admin') return true;
      const se = personNamed(r.se);
      return !se || se.id === user.id || users.isBelow(user, se.id);
    });
  };
  /** The trials report brought in: its rows replace the last ones (a POC task already seen is kept). */
  const saveTrials = (records, actor) => {
    const prev = sfTrials();
    const old = new Map(prev.rows.map((r) => [r.id.slice(0, 15), r]));
    const t = (v, n = 200) => text(String(v ?? ''), n);
    const rows = records.filter((r) => /^006[A-Za-z0-9]{12}/.test(r.id ?? '')).map((r) => ({
      id: r.id,
      account: t(r.account),
      name: t(r.name),
      owner: t(r.owner, 120),
      ownerRole: t(r.ownerRole, 120),
      se: t(r.se, 120),
      stage: t(r.stage, 80),
      type: t(r.type, 80),
      leadSource: t(r.leadSource, 80),
      closeQuarter: r.closeQuarter ?? '',
      closeDate: r.closeDate ?? '',
      createdDate: r.createdDate ?? '',
      nextStep: t(r.nextStep, 400),
      acv: Number.isFinite(r.acv) ? Math.round(r.acv) : null,
      trialStatus: t(r.trialStatus, 60),
      task: old.get(r.id.slice(0, 15))?.task ?? null,
      checkedAt: old.get(r.id.slice(0, 15))?.checkedAt ?? null,
      disableAsk: old.get(r.id.slice(0, 15))?.disableAsk ?? null,
    }));
    const at = new Date().toISOString();
    db.write('sftrials', { ...prev, at, by: actor?.name ?? '', rows });
    const missing = rows.filter((r) => !povOfSfId(r.id) && !prev.dismissed?.[r.id.slice(0, 15)]).length;
    return { rows: rows.length, missing };
  };
  /** A POV report brought in: the POC task of each trial it has; the trials it was asked for and has none of, checked. */
  const noteTrialTasks = (records, actor) => {
    const t = sfTrials();
    if (!t.rows.length) return;
    const mine = new Set((actor ? trialsFor(actor) : t.rows).map((r) => r.id.slice(0, 15)));
    const now = new Date().toISOString();
    for (const row of t.rows) {
      const rec = records.find((r) => sameId(r.id, row.id) && (r.taskId || r.subject || r.taskStatus));
      if (rec) row.task = { id: rec.taskId ?? '', subject: text(rec.subject ?? '', 200), status: text(rec.taskStatus ?? '', 60), start: rec.startDate ?? '', end: rec.endDate ?? '', seenAt: now };
      if (mine.has(row.id.slice(0, 15))) row.checkedAt = now;
    }
    db.write('sftrials', t);
  };
  /** Whether a running trial has its POC task in Salesforce: 'yes', 'no' (checked: none) or 'unknown' (not read yet). */
  const trialTaskOf = (row, opp = povOfSfId(row.id)) => {
    if (row.task || opp?.salesforce?.taskId || opp?.salesforce?.subject) return 'yes';
    return row.checkedAt ? 'no' : 'unknown';
  };
  /** The SE's urgent to-do: the trial is running in Salesforce and it has no POC task there. */
  /** A running POV whose opportunity is before Technical Validation in Salesforce: urgent, with its account manager. */
  const stageTodos = (opp) => {
    const st = povStageOf(opp);
    // Lost, cancelled or disqualified in Salesforce: the POV is to be closed.
    // Closed Won / Closed Lost already ask for it (hygieneOf: won-lost-open); cancelled or disqualified only here.
    if (st?.state === 'negative' && /closed\s*lost/i.test(st.stage)) return [];
    if (st?.state === 'negative') return [{ level: 'bad', key: 'sf-stage-closed', tab: 'overview', text: `The opportunity is "${st.stage}" in Salesforce, but the POV is still running`, action: 'Close the POV: complete or cancel it with the reason, then raise a support case to disable the tenant', how: 'A lost, cancelled or disqualified opportunity has no POV going on.' }];
    if (st?.state !== 'early') return [];
    const am = String(opp.salesforce?.owner ?? '').trim() || (opp.stakeholders ?? []).find((p) => p.side === 'internal' && AM_ROLES.includes(p.povRole) && p.name)?.name || 'the account manager';
    const gated = gateApplies(opp) && opp.tenant;
    return [{ level: 'bad', key: 'sf-stage', tab: 'sfdc', text: `Critical: the POV started with the opportunity "${st.stage}" in Salesforce, not Technical Validation${gated ? ' — the customer’s users will be disabled in a few minutes' : ''}`, action: `Speak with ${am} (account manager) and get the opportunity to Technical Validation in Salesforce ASAP`, how: `Not compliant: a POV runs only with its opportunity in Technical Validation (Qualification → Requirements Definition → Technical Validation).${gated ? ' The MEDDIC gate disables the customer’s users in the POV tenant until the next Salesforce read shows Technical Validation.' : ''}` }];
  };
  // Trials report rows by opportunity ID (first 15 characters), built once per report.
  const trialsByIdKept = new WeakMap();
  const trialRowOf = (id) => {
    const rows = sfTrials().rows;
    let index = trialsByIdKept.get(rows);
    if (!index) {
      index = new Map();
      for (const r of rows) if (r.id && !index.has(r.id.slice(0, 15))) index.set(r.id.slice(0, 15), r);
      trialsByIdKept.set(rows, index);
    }
    return index.get(String(id).slice(0, 15)) ?? null;
  };
  const trialTodos = (opp) => {
    if (['won', 'lost', 'cancelled', 'completed'].includes(opp.stage)) return [];
    const id = opportunityIdOf(opp.salesforceUrl) || opp.salesforce?.id || '';
    const row = id ? trialRowOf(id) : null;
    if (!row || !trialRunning(row.trialStatus) || trialTaskOf(row, opp) !== 'no') return [];
    return [{ level: 'bad', key: 'trial-no-task', text: 'Urgent: the trial is running in Salesforce but the opportunity has no POC task', action: 'Create the POC task on the opportunity in Salesforce now (Subject with POC, assigned to you, with its start and end dates)', tab: 'sfdc' }];
  };
  /** One link per report for many POVs: the Opp IDs comma-separated in the filter, split so the filter value stays
   *  under Salesforce's length limit (250 characters by default: 13 IDs a link). */
  const batchLinks = (r, ids, maxChars = sfReports().batch || 250) => {
    const out = [];
    let cur = [];
    for (const id of [...new Set(ids.filter(Boolean).map(id18))]) {
      if (cur.length && [...cur, id].join(',').length > maxChars) {
        out.push(cur);
        cur = [];
      }
      cur.push(id);
    }
    if (cur.length) out.push(cur);
    return r?.url ? out.map((group) => ({ count: group.length, url: reportLink(r, group.join(',')), download: exportLink(r, group.join(',')) })) : [];
  };
  /** The same report as a file, straight away: Salesforce's direct export (CSV, UTF-8), on the org's my.salesforce.com
   *  host. The Lightning filter fvN is pvN there. Empty when the link is not a Lightning report link. */
  const exportLink = (r, ids) => {
    try {
      const u = new URL(r.url);
      const id = u.pathname.match(/\/Report\/([A-Za-z0-9]{15})/)?.[1];
      if (!id) return '';
      const host = u.hostname.replace(/\.lightning\.force\.com$/, '.my.salesforce.com');
      const n = String(r.param || 'fv0').replace(/^fv/, '');
      return `https://${host}/${id}?isdtp=p1&export=1&enc=UTF-8&xf=csv${ids ? `&pv${n}=${encodeURIComponent(ids).replace(/%2C/g, ',')}` : ''}`;
    } catch {
      return '';
    }
  };
  const reportLink = (r, sfId) => {
    if (!r?.url || !sfId) return '';
    const u = new URL(r.url);
    u.searchParams.set('queryScope', 'UserFolders');
    u.searchParams.set(r.param || 'fv0', sfId.split(',').map(id18).join(','));
    return u.toString();
  };
  // MZ and CG: one load, run or restriction at a time per POV (a second click waits
  // for nothing and is told so), and only while someone has the page open: nothing of theirs runs on a schedule.
  const lightBusy = new Map();
  const oneAtATime = async (key, what, fn) => {
    if (lightBusy.has(key)) throw fail(409, `${lightBusy.get(key)} is already under way on this POV: wait for it to finish.`);
    lightBusy.set(key, what);
    try {
      return await fn();
    } finally {
      lightBusy.delete(key);
    }
  };
  const orgRates = () => ratesFor(db.read('settings', {}).valueRates ?? {});
  const valueFor = (opp, live = opp.tenant ? monitor.live(opp.id) : null) => (live?.summary ? valueOf({ credits: monitor.snapshot(opp.id)?.credits, summary: live.summary, backlog: monitor.snapshot(opp.id)?.findings?.ai ?? null, ledger: ai.ledger(opp.id), rates: ratesFor(db.read('settings', {}).valueRates ?? {}, opp.valueRates ?? {}) }) : null);
  const updater = new Updater({ dataDir, currentVersion: VERSION, restart: () => gracefulExit(RESTART_CODE, 'update'), ...(updaterOptions ?? {}) });
  users.sessionMs = (settings().security.sessionHours || 12) * 3600e3;
  const backupStore = new Backups({ dataDir, vault: db.vault, ...(backupOptions ?? {}) });

  // ——— Salesforce, without its API (see salesforce.js) ———
  const sfSettings = () => ({ logStages: true, logResults: true, ...(fullSettings().salesforce ?? {}) });
  const sfAddressOf = (userId) => {
    const e = db.read('sfaddresses', {})[userId];
    if (!e?.address) return null;
    try {
      return { address: db.open(e.address), copy: e.copy !== false };
    } catch {
      return null;
    }
  };
  /**
   * Who counts as inside: Kendra's own people, by their email domain (e.g. checkmarx.com). Kendra sends an email itself
   * only when every recipient is inside; anything for a customer or anyone else is a draft to download (.eml) and send
   * from the person's own mail, never from the configured server address.
   */
  const internalDomains = () => [...new Set(users.list().filter((u) => u.active !== false).map((u) => String(u.email ?? '').toLowerCase().split('@')[1]).filter((d) => d && d !== 'meridian.local'))];
  const outsiders = (msg) => {
    const inside = new Set(internalDomains());
    const people = new Set(users.list().map((u) => String(u.email ?? '').toLowerCase()));
    return [...(msg.to ?? []), ...(msg.cc ?? [])].map((a) => String(a).trim().toLowerCase()).filter((a) => a && !people.has(a) && !inside.has(a.split('@')[1]));
  };
  const maskEmail = (a) => a.replace(/^(.{3})[^@]*(@.{4})[^.]*/, '$1…$2…');
  const appLink = (opp) => (process.env.CC_PUBLIC_URL ? `${process.env.CC_PUBLIC_URL.replace(/\/$/, '')}/#/opp/${opp.id}` : '');
  /** Send one log message to a person's Email to Salesforce address; recorded on the POV either way. */
  async function sfLog(actor, opp, entry, { addressOf = actor.id } = {}) {
    const who = sfAddressOf(addressOf);
    if (!who) throw fail(409, 'Add your Email to Salesforce address under Settings → Profile & look first.');
    if (!mailer.settings.host) throw fail(409, 'The email server is not set up yet (Settings → Email server).');
    const msg = logMessage(opp, { ...entry, by: actor.name, link: appLink(opp) });
    try {
      await mailer.send({ to: [who.address], cc: [], subject: msg.subject, body: msg.body }, { replyTo: actor.email });
    } catch (error) {
      throw fail(502, `Salesforce did not get it: ${smtpHint(error)}`);
    }
    opps.mutate({ ...actor, role: 'admin' }, opp.id, fullSettings(), (o) => {
      (o.sfLog ??= []).push({ at: new Date().toISOString(), by: actor.id, kind: entry.kind, title: text(entry.title, 200), itemId: entry.itemId ?? '' });
      o.sfLog = o.sfLog.slice(-200);
      if (entry.itemKind && entry.itemId) {
        const item = (o[entry.itemKind] ?? []).find((x) => x.id === entry.itemId);
        if (item) item.sfLoggedAt = new Date().toISOString();
      }
      (o.history ??= []).push({ at: new Date().toISOString(), by: actor.id, what: text(`Logged to Salesforce: ${entry.kind} — ${entry.title}`, 400) });
    });
    notify({ id: opp.id });
    return { subject: msg.subject };
  }
  /** What a POV stands at, as a Salesforce activity. */
  function sfStatus(opp) {
    const p = progressOf(opp);
    const r = row(opp);
    const next = nextStepsOf(opp).slice(0, 3);
    return {
      kind: 'POV status',
      title: `${STAGES[opp.stage]}${p.total ? ` · ${p.met}/${p.total} criteria completed` : ''}${r.status ? ` · ${r.status.label}${r.status.reasons[0] ? ` (${r.status.reasons[0]})` : ''}` : ''}`,
      lines: [
        opp.endDate ? `POV ends: ${opp.endDate}${r.daysLeft !== null ? ` (${r.daysLeft} days)` : ''}` : '',
        r.value?.hours ? `Value delivered: ${Math.round(r.value.hours)} hours saved` : '',
        ...(r.gaps ?? []).filter((g) => g.level === 'bad').slice(0, 3).map((g) => `Gap: ${g.text}`),
        ...next.map((t) => `Next: ${t}`),
      ].filter(Boolean),
    };
  }
  /** One line per report for the read log: what it was read as, and what became of its rows (matched to a POV and
   *  how, trials checked for their POC task, rows no POV holds with their account, MEDDIC acceptable or not). */
  function readLog(name, bytes, r) {
    if (r.trials) return [{ level: r.trials.kept ? 'warn' : 'info', text: `server: ${name} read as the trials report: ${r.trials.kept ? `no opportunities; the ${r.trials.kept} trials of the last good read kept` : `${r.trials.rows} trials, ${r.trials.rows - r.trials.missing} in Kendra, ${r.trials.missing} not in Kendra`}` }];
    const cols = r.detail?.columns ?? [];
    const kind = cols.some((k) => MEDDIC_KEYS.includes(k)) ? 'MEDDIC report' : cols.some((k) => ['subject', 'taskId', 'taskStatus', 'startDate'].includes(k)) ? 'POV report' : 'report';
    const m = r.detail?.matched ?? [];
    const byName = m.filter((x) => x.how === 'name').length;
    const changed = m.filter((x) => x.changes?.length).length;
    let meddic = '';
    if (kind === 'MEDDIC report' && m.length) {
      const ok = m.filter((x) => meddicOf(opps.raw().find((o) => o.id === x.id)?.salesforce).complete).length;
      meddic = `; MEDDIC acceptable on ${ok} of ${m.length}`;
    }
    const miss = (r.detail?.unmatched ?? []).slice(0, 10).map((u) => `${u.account || u.name || '?'} (${u.id || 'no ID'})`).join(', ');
    // Both tasks are followed: the POC task (the POV) and the Demo task. A POV report read with no Demo task row at all
    // is most likely filtered to POC tasks, and every POV would then look as if it had no demo.
    let tasks = '';
    const extra = [];
    if (kind === 'POV report' && cols.includes('subject') && m.length) {
      const sfOf = (x) => opps.raw().find((o) => o.id === x.id)?.salesforce;
      const poc = m.filter((x) => (sfOf(x)?.povTasks ?? 0) > 0).length;
      const demo = m.filter((x) => sfOf(x)?.demoTask).length;
      const demoDone = m.filter((x) => sfOf(x)?.demoTask?.done).length;
      tasks = `; tasks: POC task on ${poc} of ${m.length}, Demo task on ${demo} (${demoDone} completed)`;
      if (!demo) extra.push({ level: 'warn', text: `server: ${name} has no Demo task row for any of its ${m.length} opportunities: if the POV report is filtered to POC tasks, add Demo to its Subject filter (Subject contains POC, Demo) so Kendra follows both tasks; until then Demo stays as the SE set it` });
    }
    return [{ level: r.unmatched ? 'warn' : 'info', text: `server: ${name} read as the ${kind}: ${bytes} bytes, ${r.rows} rows, ${m.length} matched to a POV${byName ? ` (${byName} by opportunity name)` : ''}${changed ? `, ${changed} with changes` : ''}${meddic}${r.trialChecks ? `, ${r.trialChecks} trials not in Kendra checked for their POC task` : ''}${tasks}${r.unmatched ? `, ${r.unmatched} not matched: no POV you can edit holds them (${miss})` : ''}` }, ...extra];
  }
  /** What people wrote on a POV, counted: asked about before it goes back to the trials backlog, and kept with it. */
  function workOn(o) {
    const n = (a) => (Array.isArray(a) ? a.length : 0);
    const filled = Object.values(o.discovery ?? {}).filter((v) => (typeof v === 'string' ? v.trim() : v && typeof v === 'object' ? Object.keys(v).length : v)).length;
    return { notes: n(o.notes), sessions: n(o.sessions), criteria: n(o.criteria), tasks: n(o.tasks), managerNotes: n(o.managerNotes), discovery: filled, stage: o.stage, completed: ['won', 'lost', 'completed', 'cancelled'].includes(o.stage) || Boolean(o.povResult) };
  }
  const workText = (w) => [w.notes && `${w.notes} note${w.notes === 1 ? '' : 's'}`, w.sessions && `${w.sessions} meeting${w.sessions === 1 ? '' : 's'}`, w.criteria && `${w.criteria} criteri${w.criteria === 1 ? 'on' : 'a'}`, w.tasks && `${w.tasks} task${w.tasks === 1 ? '' : 's'}`, w.managerNotes && `${w.managerNotes} manager note${w.managerNotes === 1 ? '' : 's'}`, w.discovery && `${w.discovery} discovery answer${w.discovery === 1 ? '' : 's'}`].filter(Boolean).join(', ');
  const parkedPovs = () => db.read('sfParked', {});
  const parkedOf = (sfId) => Object.entries(parkedPovs()).find(([k]) => sameId(k, sfId))?.[1] ?? null;

  /** Bring a Salesforce report in: match its rows to POVs and keep their fields. */
  async function importReport(buf, meta, actor = null, only = null) {
    const rows = await readTable(buf, meta);
    const { records, columns, extra } = recordsOf(rows);
    // The trials report: kept as the trials backlog, not put onto the POVs (the POV report brings their fields).
    if (isTrialsReport(columns, meta?.name ?? meta?.subject ?? '')) {
      // What Salesforce sent, kept for the trials tab (rows, rows with an Opportunity ID, the columns) and the file
      // itself for an Admin to open: an empty backlog then says why.
      const dataRows = rows.slice(1).filter((r) => r.some((c) => String(c ?? '').trim())).length;
      const withId = records.filter((x) => /^006[A-Za-z0-9]{12}/.test(x.id ?? '')).length;
      const diag = { at: new Date().toISOString(), name: String(meta?.name ?? ''), bytes: buf.length, dataRows, withId, idColumn: columns.includes('id'), headers: (rows[0] ?? []).slice(0, 40).map((h) => String(h).slice(0, 60)) };
      if (buf.length <= 4_000_000) db.write('sftrialsFile', { name: diag.name, at: diag.at, b64: Buffer.from(buf).toString('base64') });
      // An empty read does not wipe a list that had trials: most likely the report showed nothing to who read it.
      const before = sfTrials();
      if (!withId && before.rows.length) {
        db.write('sftrials', { ...before, diag: { ...diag, kept: true } });
        sfTrail([{ level: 'warn', text: `server: ${diag.name}: ${dataRows} rows, ${withId} with an Opportunity ID${diag.idColumn ? '' : ' (no Opportunity ID column)'}; the ${before.rows.length} trials of the last good read are kept` }]);
        audit.record(actor, 'salesforce', `The trials report came back with no opportunities (${dataRows} rows); kept the last good read`);
        notify({ id: null });
        return { rows: 0, matched: 0, unmatched: 0, trials: { rows: 0, missing: 0, kept: before.rows.length }, detail: { matched: [], unmatched: [] } };
      }
      const r = saveTrials(records, actor);
      db.write('sftrials', { ...sfTrials(), diag });
      if (!withId) sfTrail([{ level: 'warn', text: `server: ${diag.name}: ${dataRows} rows, none with an Opportunity ID${diag.idColumn ? '' : ' (no Opportunity ID column)'}` }]);
      if (!meta?.auto || r.missing !== before.rows.filter((x) => !povOfSfId(x.id)).length) audit.record(actor, 'salesforce', `Brought in the trials report: ${r.rows} opportunities with a trial, ${r.missing} not in Kendra`);
      notify({ id: null });
      return { rows: r.rows, matched: r.rows - r.missing, unmatched: r.missing, trials: r, detail: { matched: [], unmatched: [] } };
    }
    if (columns.some((c) => ['subject', 'taskId', 'taskStatus'].includes(c))) noteTrialTasks(records, actor);
    const done = applySfRecords(records, columns, meta, actor, only);
    noteFields(extra, meta, actor);
    return done;
  }
  /** The fields the reports have that Kendra has none of its own for: { [label]: { first, file, ask: '' | 'se' | 'am' } }. */
  const sfFields = () => ({ ...db.read('sffields', {}) });
  /** A column seen for the first time: kept from now on, and said once to who brought the report in (or the Admins). */
  function noteFields(labels, meta, actor) {
    const all = sfFields();
    const fresh = labels.filter((l) => !Object.hasOwn(all, l));
    if (!fresh.length || Object.keys(all).length > 300) return;
    const at = new Date().toISOString();
    for (const l of fresh) all[l] = { first: at, file: text(meta.name || meta.subject, 200), ask: '' };
    db.write('sffields', all);
    const list = `${fresh.slice(0, 6).join(', ')}${fresh.length > 6 ? ` and ${fresh.length - 6} more` : ''}`;
    audit.record(actor, 'salesforce', `New in the Salesforce report, kept from now on: ${fresh.join(', ')}`.slice(0, 900));
    sfTrail([{ level: 'info', text: `server: new columns, kept from now on: ${fresh.join(', ')}` }]);
    for (const id of actor?.id ? [actor.id] : users.list().filter((u) => u.role === 'admin' && u.active !== false).map((u) => u.id)) notices.add(id, { kind: 'chase', text: `☁️ New from Salesforce, now on each POV: ${list}. Tap to have the weekly emails ask for ${fresh.length === 1 ? 'it' : 'them'}`, key: `sffield|${fresh.join('|')}`.slice(0, 200) });
  }
  /** Salesforce opportunities (from a report, the report mailbox or the API) onto the POVs they belong to. */
  function applySfRecords(records, columns, meta, actor = null, only = null) {
    const pool = only ? opps.raw().filter((o) => o.id === only) : actor ? opps.visible(actor).filter((o) => opps.canEdit(actor, o, fullSettings())) : opps.raw();
    const { matched, unmatched: missed } = matchRecords(records, pool);
    // Trials not in Kendra the POV report was asked about for their POC task only: no POV to match, as meant.
    const trialRows = sfTrials().rows;
    const trialChecks = missed.filter((r) => r.id && !povOfSfId(r.id) && trialRows.some((t) => sameId(t.id, r.id)));
    const unmatched = missed.filter((r) => !trialChecks.includes(r));
    const over = new Set(matched.filter((x) => sfHeld(x.opp)).map((x) => x.opp.id));
    const changed = opps.setSalesforce(matched.map((x) => ({ id: x.opp.id, rec: x.rec })), { ...meta, columns }, actor?.name ?? 'Salesforce report');
    const summary = {
      at: new Date().toISOString(),
      source: meta.source,
      file: text(meta.name || meta.subject, 200),
      by: actor?.name ?? (meta.source === 'api' ? 'Salesforce API' : 'Report mailbox'),
      rows: records.length,
      columns,
      matched: matched.map((x) => ({ id: x.opp.id, customer: x.opp.customer, how: x.how, stage: x.rec.stage ?? '', changes: changed.get(x.opp.id) ?? [] })),
      unmatched: unmatched.slice(0, 200).map((r) => ({ id: r.id, name: r.name, account: r.account, stage: r.stage ?? '' })),
    };
    // Said in each POV's own log: the row found (or its POC task missing), and what it changed.
    const isPov = columns.includes('subject');
    const quiet = meta.auto && !matched.some((x) => changed.get(x.opp.id)?.length);
    povLog.add(matched.filter((x) => !meta.auto || changed.get(x.opp.id)?.length).map((x) => {
      const ch = changed.get(x.opp.id) ?? [];
      const task = isPov ? `; POC task: ${x.rec.subject ? `${x.rec.subject} · ${x.rec.taskStatus || 'no status'}${x.rec.taskId ? '' : ' · no task ID, so no link'}` : 'none in the report'}${'demoTask' in x.rec ? `; Demo task: ${x.rec.demoTask ? `${x.rec.demoTask.subject} · ${x.rec.demoTask.status || 'no status'}` : 'none in the report'}` : ''}` : '';
      return { id: x.opp.id, level: isPov && !x.rec.subject ? 'warn' : 'info', text: `${summary.file || summary.source} (${summary.by}): row found by ${x.how === 'id' ? `ID ${x.rec.id}` : 'name'}${task}; ${over.has(x.opp.id) ? `the POV is over: its tasks, comments and extra columns are kept up to date; ${ch.length ? `changed: ${ch.join(' · ')}` : 'nothing changed'}` : ch.length ? `changed: ${ch.join(' · ')}` : 'nothing changed'}` };
    }), new Set(opps.raw().map((o) => o.id)));
    if (!quiet) db.write('sfimports', [summary, ...db.read('sfimports', [])].slice(0, 30));
    rowCache.clear();
    // A fresh MEDDIC read may open or close tenants at once.
    setImmediate(() => gateTick()?.catch?.(() => {}));
    notify({ id: null });
    return { rows: summary.rows, matched: summary.matched.length, unmatched: summary.unmatched.length, trialChecks: trialChecks.length, detail: summary };
  }
  // ——— Salesforce read through its API (Admins set it up; off until then) ———
  const sfApiCfg = () => fullSettings().sfApi ?? {};
  const sfApi = new SfApi({ settings: sfApiCfg, open: (x) => db.open(x) });
  const sfApiState = () => db.read('sfApiState', {});
  let sfApiRunning = null;
  /** Reads every POV's Salesforce opportunity (by the ID in its link) and brings the fields in as a report would. */
  function sfApiSync(actor = null, why = 'scheduled') {
    if (sfApiRunning) return sfApiRunning;
    sfApiRunning = (async () => {
      const started = Date.now();
      const st = sfApiState();
      try {
        const ids = opps.raw().map((o) => opportunityIdOf(o.salesforceUrl)).filter(Boolean);
        const records = ids.length ? await sfApi.opportunities(ids) : [];
        const r = applySfRecords(records, ['id', 'name', 'account', 'stage', 'amount', 'closeDate', 'probability', 'forecast', 'nextStep', 'owner', 'type', 'lastActivity'], { source: 'api', name: 'Salesforce API' }, actor);
        const last = { at: new Date().toISOString(), ok: true, why, by: actor?.name ?? 'Kendra', linked: ids.length, read: records.length, matched: r.matched, ms: Date.now() - started };
        db.write('sfApiState', { ...st, last, lastOk: last.at });
        audit.record(actor, 'salesforce', `Read ${records.length} opportunit${records.length === 1 ? 'y' : 'ies'} from the Salesforce API (${why}): ${r.matched} matched`);
        return last;
      } catch (error) {
        const last = { at: new Date().toISOString(), ok: false, why, by: actor?.name ?? 'Kendra', error: scrubText(error.message), ms: Date.now() - started };
        db.write('sfApiState', { ...st, last });
        audit.record(actor, 'salesforce', `Reading the Salesforce API failed (${why}): ${last.error}`);
        throw error;
      } finally {
        sfApiRunning = null;
      }
    })();
    return sfApiRunning;
  }
  /** Due when it is on and its interval has passed since the last read. */
  const sfApiTick = () => {
    if (!sfApi.ready || draining) return;
    const every = Math.max(15, sfApiCfg().everyMinutes || 60) * 60_000;
    const lastAt = Date.parse(sfApiState().last?.at ?? 0) || 0;
    if (Date.now() - lastAt >= every) sfApiSync(null).catch(() => {});
  };
  const sfMailbox = new SfMailbox({ settings: () => sfSettings().mailbox ?? {}, open: (x) => db.open(x), importFile: (buf, meta) => importReport(buf, meta) });
  // ——— Restarting without dropping anyone ———
  // New requests are answered "restarting, try again in 3 s" (the browser waits and retries), requests under way
  // finish, then sign-ins and the audit queue are saved before the process ends.
  let draining = false;
  let inFlight = 0;
  function gracefulExit(code, why = '') {
    if (draining) return;
    draining = true;
    if (why) console.log(`[meridian] Stopping (${why}): finishing ${inFlight} request(s) first.`);
    const end = Date.now() + 6000;
    const finish = () => {
      // A last backup on the way out (not for a restore, which has its own 'before-restore' one).
      if (why !== 'restore') {
        try {
          backupStore.take('stop', { version: VERSION });
        } catch (error) {
          console.error(`[meridian] The backup on stopping failed: ${error.message}`);
        }
      }
      for (const f of [() => users.stop(), () => trail.stop(), () => monitor.stop()]) {
        try {
          f();
        } catch {}
      }
      process.exit(code);
    };
    const wait = () => (inFlight > 0 && Date.now() < end ? setTimeout(wait, 100) : finish());
    setTimeout(wait, 150);
  }
  const restartServer = (actor, why) => {
    if (!updater.launched) throw fail(409, 'Restarting needs the launcher: start Kendra with "npm start" or the container image.');
    audit.record(actor, 'system', `Restarted the server (${why})`);
    gracefulExit(RESTART_CODE, why);
  };

  const monitor = new Monitor({
    source: {
      ids: () => opps.raw().filter((o) => o.tenant).map((o) => o.id),
      polled: (id) => POLLED_STAGES.has(opps.get(id)?.stage),
      stage: (id) => opps.get(id)?.stage ?? '',
      closed: (id) => ['completed', 'won', 'lost', 'cancelled'].includes(opps.get(id)?.stage),
      connection: (id) => opps.connection(id),
      // The POV's own projects for the Analytics numbers (muted ones left out), and 90 days for a long POV.
      scope: (id) => {
        const o = opps.get(id);
        const days = o?.startDate ? (Date.now() - Date.parse(o.startDate)) / 86_400_000 : 0;
        return { exclude: o?.mute?.projects ?? [], range: days > 30 ? '90d' : '30d' };
      },
    },
    dataDir,
    intervalMinutes: Number(process.env.REFRESH_MINUTES) || settings().refreshMinutes,
    ...(collectFn ? { collectFn } : {}),
  });

  // ——— Live updates (server-sent events), each client told only about what it may see ———
  const clients = new Set();
  const notify = (event) => {
    // Someone changed something: every cached list and this POV's row are worked out again.
    overviewCache.clear();
    if (event.id) rowCache.delete(event.id);
    const opp = event.id ? opps.get(event.id) : null;
    const line = `event: update\ndata: ${JSON.stringify({ id: event.id ?? null, refreshing: Boolean(event.refreshing) })}\n\n`;
    for (const c of clients) if (!opp || opps.canView(users.get(c.userId), opp)) c.res.write(line);
  };
  monitor.on('update', notify);

  // ——— Notifications: the bell in Kendra, and email for those who asked for it ———
  const mailQueue = new Map();
  let mailTimer = null;
  const flushNoticeMail = async () => {
    mailTimer = null;
    const batch = [...mailQueue];
    mailQueue.clear();
    for (const [userId, lines] of batch) {
      const u = users.get(userId);
      if (!u?.email || u.active === false || !mailer.configured || u.email.endsWith('@meridian.local')) continue;
      try {
        await mailer.send({ to: u.email, subject: `${settings().orgName}: ${lines.length === 1 ? lines[0] : `${lines.length} things about your POVs`}`, body: `${lines.map((l) => `• ${l}`).join('\n')}\n\nThe bell in ${settings().orgName} lists them all. You chose to get these by email (Settings → Profile).\n— ${settings().orgName}` });
        audit.record({ id: '', name: 'Kendra' }, 'notifications', `Emailed ${u.name} ${lines.length} notification${lines.length === 1 ? '' : 's'}`);
      } catch (e) {
        errorLog.write('notifications', `Email to ${u.name} not sent: ${String(e.message).slice(0, 200)}`);
      }
    }
  };
  const notices = new Notices(db, (userId, n) => {
    const line = `event: notice\ndata: ${JSON.stringify({ unread: notices.unread(userId), text: n.text, oppId: n.oppId })}\n\n`;
    for (const c of clients) if (c.userId === userId) c.res.write(line);
    if (users.get(userId)?.prefs?.notifyEmail) {
      mailQueue.set(userId, [...(mailQueue.get(userId) ?? []), n.text]);
      mailTimer ??= setTimeout(() => flushNoticeMail().catch(() => {}), 5000);
    }
  });
  /** The SE of a POV, when they can still be told (an active member) and the POV is not muted. */
  const noticeTarget = (opp) => {
    const u = opp && !isMuted(opp) ? users.get(opp.ownerId) : null;
    return u && u.active !== false ? u.id : null;
  };
  /** Each hour: what each running POV should tell its SE now (quiet, end date, API key). Each said once. */
  function noticeSweep(now = Date.now()) {
    for (const opp of opps.raw().filter((o) => o.stage === 'pov')) {
      const to = noticeTarget(opp);
      if (!to) continue;
      for (const n of dueNotices(opp, opp.tenant ? monitor.live(opp.id) : null, now)) notices.add(to, { oppId: opp.id, ...n }, new Date(now));
    }
  }

  const checkKey = async (connection) => {
    try {
      return await verifyKey(connection);
    } catch (error) {
      throw fail(400, `Checkmarx One did not accept that key: ${scrubText(error.message)}`);
    }
  };

  // ——— What the dashboards show of one opportunity ———
  // Asked for once per row: worked out once per change of the data.
  let coloursKept = { writes: -1, map: {} };
  const colours = () => {
    if (coloursKept.writes !== db.writes) coloursKept = { writes: db.writes, map: tenantColours(opps.raw().map((o) => o.id)) };
    return coloursKept.map;
  };
  const evidenceOf = (opp) => {
    const snap = opp.tenant ? monitor.snapshot(opp.id) : null;
    const proof = opp.tenant ? monitor.proof(opp.id) : null;
    const facts = snap || proof ? tenantFacts(snap, proof) : null;
    const words = wordsOf(opp);
    const out = {};
    const latest = opp.tenant ? monitor.snapshot(opp.id) : null;
    // The POV's own projects: those its plan names (Repositories in scope), else all, the muted ones left out. Scans
    // elsewhere in a shared tenant do not prove this POV's criteria.
    const scope = povProjects(opp, latest, proof);
    const scoped = scope.ids ? scopedProof(proof, scope.ids) : scope.exclude ? scopedProof(proof, { exclude: scope.exclude }) : proof;
    for (const c of opp.criteria ?? []) {
      const cap = c.capabilityId || c.capRef ? catalog.get(c.capabilityId || c.capRef) : null;
      const own = { engines: c.engines ?? [], origins: c.origins ?? [], keywords: c.keywords ?? [] };
      const rule = { detect: cap ? { ...cap.detect, engines: [...(cap.detect.engines ?? []), ...own.engines], origins: [...(cap.detect.origins ?? []), ...own.origins], keywords: [...(cap.detect.keywords ?? []), ...own.keywords] } : own };
      const old = evaluate(rule, facts, words);
      // The capability's own proof (src/evidence.js, from the Checkmarx One capability map): what the API records,
      // during the POV, with when, what and where. Words in the notes only hint; the old rules stay for the team's own.
      const p = cap && opp.tenant ? proofOf(cap.id, { proof: scoped, snapshot: latest, projects: scope.list ?? latest?.projects?.list ?? [], since: opp.startDate || null }) : null;
      if (!p) {
        out[c.id] = old;
        continue;
      }
      const level = p.state === 'proven' ? 'detected' : p.state === 'partial' ? 'partial' : p.state === 'unseen' ? 'unseen' : old.level === 'mentioned' ? 'mentioned' : 'none';
      out[c.id] = { level, evidence: p.sentence ? [p.sentence] : level === 'mentioned' ? old.evidence : [], proof: p };
    }
    // Evidence that is not enough on its own: found, but the SE confirms. A criterion with a condition (a number, a
    // share, "every"): Checkmarx One shows the capability was used, not that the condition holds. A tenant that also
    // holds work from outside this POV, with no repositories in scope: the scans may not be this POV's.
    const shared = opp.tenant ? sharedTenant(opp, latest, scope) : '';
    for (const c of opp.criteria ?? []) {
      const e = out[c.id];
      if (e?.level !== 'detected') continue;
      const cond = measurable(c);
      if (cond) e.hold = { reason: 'condition', words: cond, why: `It asks for “${cond}”: Checkmarx One shows the capability was used, not that the condition holds. Check it, then confirm.` };
      else if (shared) e.hold = { reason: 'shared', why: `${shared} Name the repositories in scope (Plan → Repositories in scope) so Kendra counts only this POV’s scans, or check and confirm.` };
    }
    return out;
  };
  /**
   * Whether the POV's tenant also holds work from outside the POV, while the plan names no repositories in scope: an
   * earlier POV on the same tenant, or projects made before the POV's setup began (30 days before its start). Says why.
   */
  function sharedTenant(opp, snap, scope) {
    if (scope?.named) return '';
    const t = opp.tenant;
    const before = opps.raw().find((o) => o.id !== opp.id && o.tenant?.tenant === t.tenant && o.tenant?.iamUrl === t.iamUrl);
    if (before) return 'An earlier opportunity used this tenant.';
    const start = Date.parse(opp.startDate ?? '');
    if (!Number.isFinite(start)) return '';
    const setup = start - 30 * 86_400_000;
    const muted = new Set(opp.mute?.projects ?? []);
    const old = (snap?.projects?.list ?? []).filter((p) => !muted.has(p.id) && p.createdAt && Date.parse(p.createdAt) < setup).length;
    return old ? `The tenant has ${old} project${old === 1 ? '' : 's'} made before this POV began.` : '';
  }

  /**
   * The evidence check: what Kendra read from the tenant and how each criterion was judged, for finding why something
   * shows as not seen. Counts, tool names and dates only: no key, no finding, no person.
   */
  const evidenceCheck = (opp) => {
    const snap = opp.tenant ? monitor.snapshot(opp.id) : null;
    const proof = opp.tenant ? monitor.proof(opp.id) : null;
    const live = opp.tenant ? monitor.live(opp.id) : null;
    const scope = povProjects(opp, snap, proof);
    const keys = (bucket) => Object.fromEntries(Object.entries(bucket ?? {}).sort((a, b) => (b[1].count ?? 0) - (a[1].count ?? 0)).map(([k, v]) => [k, { count: v.count, first: v.first, last: v.last }]));
    const ev = evidenceOf(opp);
    const sources = snap?.evidence ?? null;
    return {
      kendra: VERSION,
      at: new Date().toISOString(),
      pov: { stage: opp.stage, startDate: opp.startDate ?? null, endDate: opp.endDate ?? null, countsFrom: opp.startDate ? new Date(Date.parse(opp.startDate) - 30 * DAY).toISOString().slice(0, 10) : null },
      connection: { tenantSet: Boolean(opp.tenant), error: live?.error ? { kind: live.error.kind ?? null, message: scrubText(String(live.error.message ?? '')).slice(0, 300), since: live.error.since ?? null } : null, lastRead: snap?.at ?? null, nextAt: live?.nextAt ?? null },
      record: proof ? { version: proof.v, current: proof.v === PROOF_VERSION, syncedTo: proof.syncedTo, scans: proof.scans, projects: Object.keys(proof.projects ?? {}).length, projectsCapped: Boolean(proof.projectsCapped), engines: keys(proof.engines), scanTypes: keys(proof.scanTypes), origins: keys(proof.origins), incremental: proof.modes?.incremental?.count ?? 0 } : null,
      snapshot: snap ? { projectsListed: snap.projects?.list?.length ?? 0, projectsTotal: snap.projects?.total ?? null, scansRead: snap.scans?.length ?? 0, notRead: (snap.errors ?? []).map((e) => ({ part: e.part, status: e.status ?? 0, message: scrubText(String(e.message ?? '')).slice(0, 200) })), evidenceSources: sources ? Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, v === null || v === undefined ? 'not read' : Array.isArray(v) ? `${v.length} rows` : typeof v === 'object' ? 'read' : String(v)])) : 'not read yet' } : null,
      scope: scope.named ? { by: 'Repositories in scope (plan)', projects: scope.ids.length } : scope.exclude ? { by: 'every project but the muted ones', muted: scope.exclude.length } : { by: 'every project' },
      criteria: (opp.criteria ?? []).map((c) => ({ text: String(c.text ?? '').slice(0, 160), capability: c.capabilityId || c.capRef || null, status: c.status, level: ev[c.id]?.level ?? null, state: ev[c.id]?.proof?.state ?? null, sentence: ev[c.id]?.proof?.sentence ?? null, missing: ev[c.id]?.proof?.missing ?? null })),
    };
  };

  /**
   * Which of the tenant's projects are the POV's: those whose name or repository matches a line of the plan's
   * "Repositories in scope" (when it names any that exist), the muted ones (demos, tests) left out. { ids: null } when
   * every project counts.
   */
  function povProjects(opp, snap, proof = null) {
    const all = snap?.projects?.list ?? [];
    const muted = new Set(opp.mute?.projects ?? []);
    const words = String(opp.plan?.repositories ?? '').split(/[\n,;]+/).map((x) => x.trim().toLowerCase().replace(/^https?:\/\/[^/]+\//, '').replace(/\.git$/, '')).filter((x) => x.length >= 3);
    // The snapshot lists the first projects only (500); the proof record knows every project that ever scanned.
    const known = new Map(all.map((p) => [p.id, p]));
    for (const [id, pr] of Object.entries(proof?.projects ?? {})) if (!known.has(id)) known.set(id, { id, name: pr.name ?? '', repoUrl: '' });
    const pool = [...known.values()].filter((p) => !muted.has(p.id));
    const named = words.length ? pool.filter((p) => words.some((w) => String(p.name).toLowerCase().includes(w) || String(p.repoUrl ?? '').toLowerCase().includes(w))) : [];
    if (named.length) return { ids: named.map((p) => p.id), list: named, named: named.length };
    // Only muted ones: every project but those (not a list of the others, which would miss those past the first 500).
    if (muted.size) return { ids: null, exclude: [...muted], list: all.filter((p) => !muted.has(p.id)), named: 0 };
    return { ids: null, list: all, named: 0 };
  }

  function alertsOf(opp, live, now = Date.now()) {
    const out = [];
    const add = (level, what) => out.push({ level, what });
    const pov = opp.stage === 'pov';
    // (A connection that fails is a gap with its cause and its fix: src/insights.js. Not said twice here.)
    const s = live?.summary;
    if (pov && s) {
      const mutedProjects = new Set(opp.mute?.projects ?? []);
      const failed = (monitor.snapshot(opp.id)?.scans ?? []).filter((x) => /^failed$/i.test(x.status) && now - Date.parse(x.updatedAt ?? x.createdAt) <= DAY && !mutedProjects.has(x.projectId));
      if (failed.length) add('bad', `${failed.length} scan${failed.length > 1 ? 's' : ''} failed in the last 24 hours`);
      if (!s.lastActivityAt || now - Date.parse(s.lastActivityAt) > 3 * DAY) add('warn', 'No scan activity for 3 days');
    }
    if (opp.tenant?.keyExpiresAt) {
      const left = Math.ceil((Date.parse(opp.tenant.keyExpiresAt) - now) / DAY);
      if (left < 0) add('bad', 'The API key has expired');
      else if (left <= 14) add('warn', `The API key expires in ${left} day${left === 1 ? '' : 's'}`);
    }
    if (pov && opp.endDate) {
      const left = daysTo(opp.endDate, now);
      const p = progressOf(opp);
      if (left < 0) add('bad', `POV end date passed ${-left} day${left === -1 ? '' : 's'} ago`);
      else if (left <= 7 && p.percent < 100) add('warn', `${left} day${left === 1 ? '' : 's'} left with ${p.total - p.met} criteria to go`);
    }
    if (pov && !opp.criteria?.length) add('warn', 'No success criteria yet');
    // Evidence found that is not enough on its own (a condition, or a tenant with work from outside the POV).
    const open = pov && opp.tenant ? (opp.criteria ?? []).filter((c) => ['not_started', 'in_progress'].includes(c.status)) : [];
    if (open.length) {
      const ev = evidenceOf(opp);
      const held = open.filter((c) => ev[c.id]?.hold).length;
      if (held) add('warn', `${held} criteri${held > 1 ? 'a' : 'on'} with evidence to check and confirm`);
    }
    return out;
  }

  // Each POV's row is worked out once per change (its record, its tenant's read, the hour), not on every request:
  // with hundreds of POVs and dozens of people watching, the list is mostly reused.
  const rowCache = new Map();
  const overviewCache = new Map();
  const OVERVIEW_TTL_MS = 3000;
  // A change anyone makes shows at once to everyone: the cached lists go.
  monitor.on('update', () => overviewCache.clear());
  monitor.on('update', (e) => e.id && rowCache.delete(e.id));
  // Each read of a tenant: criteria it now proves are marked completed (a status set by a person is left alone).
  monitor.on('update', (e) => {
    if (!e.id) return;
    const opp = opps.get(e.id);
    if (!opp?.tenant || ['won', 'lost', 'cancelled'].includes(opp.stage)) return;
    const ev = evidenceOf(opp);
    const found = (opp.criteria ?? []).filter((c) => ev[c.id]?.level === 'detected' && !ev[c.id].hold && c.statusSource !== 'manual' && ['not_started', 'in_progress'].includes(c.status)).map((c) => ({ criterionId: c.id, evidence: ev[c.id].evidence, proof: ev[c.id].proof ?? null }));
    const proven = found.length ? opps.autoComplete(opp.id, found) : [];
    if (proven.length) {
      notify({ id: opp.id });
      const to = noticeTarget(opp);
      for (const title of proven) if (to) notices.add(to, { oppId: opp.id, kind: 'proven', text: `${opp.customer}: “${title}” proven in the tenant`, key: `proven|${opp.id}|${title}` });
    }
    // Found in the tenant but not enough on its own: the owner is told once, to check and confirm.
    const held = (opp.criteria ?? []).filter((c) => ev[c.id]?.hold && ['not_started', 'in_progress'].includes(c.status));
    const owner = held.length ? noticeTarget(opp) : null;
    for (const c of held) if (owner) notices.add(owner, { oppId: opp.id, kind: 'confirm', text: `${opp.customer}: evidence found for “${c.title}”: check ${ev[c.id].hold.reason === 'condition' ? `“${ev[c.id].hold.words}”` : 'it is this POV’s'} and confirm`, key: `hold|${opp.id}|${c.id}` });
    // Completed by the tenant before proofs were kept: the proof now, where the new checks find it.
    const backfill = (opp.criteria ?? []).filter((c) => c.status === 'met' && c.statusSource === 'tenant' && !c.autoProof && ev[c.id]?.level === 'detected').map((c) => ({ criterionId: c.id, proof: ev[c.id].proof }));
    if (backfill.length && opps.attachProofs(opp.id, backfill)) notify({ id: opp.id });
  });
  function row(opp, now = Date.now(), colour = colours()[opp.id]) {
    const key = `${opp.updatedAt}|${colour}|${Math.floor(now / 60_000)}|${ai.ledger(opp.id).length}`;
    const hit = rowCache.get(opp.id);
    if (hit?.key === key) return hit.row;
    const value = rowUncached(opp, now, colour);
    rowCache.set(opp.id, { key, row: value });
    return value;
  }
  /** The Portfolio's Partner badge: the SE's answer; until there is one, "partner" in the POC task's subject. */
  const partnerOf = (opp) => ({ partner: opp.techContact?.lead ? isVia(opp) : isPartnerPov(opp.salesforce), partnerName: isVia(opp) ? opp.techContact.partner : '', partnerSaid: Boolean(opp.techContact?.lead) });
  function rowUncached(opp, now, colour) {
    const live = opp.tenant ? monitor.live(opp.id, now) : null;
    const owner = users.get(opp.ownerId);
    const muted = isMuted(opp, now);
    const lastNote = (opp.notes ?? []).reduce((m, n) => (n.at > m ? n.at : m), '');
    const base = {
      id: opp.id,
      name: opp.name,
      // The sales region the SE's team counts in (as on Insights), else the SE's own region.
      region: salesRegionOf(opp.ownerId),
      customer: opp.customer,
      stage: opp.stage,
      povResult: opp.povResult ?? '',
      colour,
      owner: owner ? { id: owner.id, name: owner.name, role: owner.role } : { id: opp.ownerId, name: 'Former member' },
      managers: users.chain(opp.ownerId).map((m) => ({ id: m.id, name: m.name })),
      startDate: opp.startDate,
      endDate: opp.endDate,
      daysLeft: opp.endDate ? daysTo(opp.endDate, now) : null,
      // The Salesforce close date: from the latest report, else as the SE typed it.
      closeDate: opp.salesforce?.closeDate || opp.closeDate || '',
      closeFrom: opp.salesforce?.closeDate ? 'report' : opp.closeDate ? 'typed' : '',
      salesforceUrl: opp.salesforceUrl,
      sfTaskUrl: opp.sfTaskUrl ?? '',
      closeQuarter: opp.closeQuarter ?? '',
      // The account manager: the opportunity's owner in Salesforce; until Salesforce is read, as on the POV team (Customer
      // tab), else as picked in the FTR command center (from its Sales people).
      accountManager: (() => {
        const am = (opp.stakeholders ?? []).find((p) => p.side === 'internal' && AM_ROLES.includes(p.povRole) && p.name);
        // Salesforce's opportunity owner first, everywhere: the POV team's entry only adds its email and title.
        const sfOwner = String(opp.salesforce?.owner ?? '').trim();
        if (sfOwner) {
          const same = am && String(am.name).toLowerCase().replace(/[^a-z]/g, '') === sfOwner.toLowerCase().replace(/[^a-z]/g, '');
          return { name: sfOwner, email: same ? am.email ?? '' : '', title: same ? am.title ?? '' : '', id: same ? am.id : undefined, from: 'salesforce' };
        }
        if (am) return { name: am.name, email: am.email ?? '', title: am.title ?? '', id: am.id, from: 'team' };
        const ftrAm = ftrAccountManagerOf(opp);
        return ftrAm ? { name: ftrAm, from: 'ftr' } : null;
      })(),
      acv: Number.isFinite(opp.acv) ? opp.acv : null,
      managerOpen: (opp.managerNotes ?? []).filter((n) => !n.done).length,
      apma: opp.apma ? { file: Boolean(opp.apma.file), at: opp.apma.file?.at ?? null, name: opp.apma.file?.name ?? '' } : null,
      outcome: opp.outcome ? { result: opp.outcome.result, reason: opp.outcome.reason ?? '' } : null,
      sharepointUrl: opp.sharepointUrl,
      sf: opp.salesforce ? { stage: opp.salesforce.stage ?? '', closeDate: opp.salesforce.closeDate ?? '', probability: opp.salesforce.probability ?? null, forecast: opp.salesforce.forecast ?? '', nextStep: opp.salesforce.nextStep ?? '', reportAt: opp.salesforce.reportAt, source: opp.salesforce.source } : null,
      tenant: publicOpp(opp).tenant,
      progress: progressOf(opp),
      live,
      alerts: [...(cancelOpen(opp) ? [{ level: 'bad', what: opp.povCancel.explainedAt ? 'POV task cancelled in Salesforce: explained, a manager reads it and cancels the POV' : 'POV task cancelled in Salesforce: the SE says what happened' }] : []), ...alertsOf(opp, live, now), ...(povStageOf(opp, now)?.state === 'advancing' ? [{ level: 'info', what: `Opportunity advancing: "${opp.salesforce.stage}" in Salesforce, past Technical Validation` }] : [])],
      // For managers: won or lost with the POV or tenant still open, and a 🔶 the SE raised in the status line.
      hygiene: [...hygieneOf(opp, now), ...(opp.salesforce && !['cancelled', 'won', 'lost'].includes(opp.stage) ? techStatusFlags(opp.salesforce, { stage: opp.stage, hasApma: hasApmaOf(opp), now }).filter((f) => f.manager) : [])],
      sfLocked: sfLockedKeys(opp),
      ...partnerOf(opp),
      pocTask: opp.salesforce?.subject ?? null,
      muted,
      mute: opp.mute,
      insightsOff: opp.insightsOff === true,
      next: nextStepsOf(opp, now)[0] ?? '',
      toReview: opps.toReview(opp).length,
      value: live?.summary ? valueFor(opp, live) : null,
      creditPool: opp.tenant ? ai.pool(opp) : null,
      forecast: {
        criteria: ['pov', 'completed'].includes(opp.stage) ? criteriaForecast(opp, now) : null,
        credits: live?.summary ? creditsForecast(live.summary, monitor.history(opp.id), now) : null,
        activity: live?.summary ? activityForecast(live.summary) : null,
      },
      lastNoteAt: lastNote || null,
      sessions: (opp.sessions ?? []).length,
      updatedAt: opp.updatedAt,
      ftr: ftrOf(opp),
      devAssist: live?.summary?.devAssist ?? null,
      creditUse: live?.summary?.credits ? { used: live.summary.credits.used ?? null, available: live.summary.credits.available ?? null, total: live.summary.credits.total ?? null, used30d: live.summary.credits.used30d ?? null } : null,
      projection: projectionOf(opp),
      sfId: sfOppIdOf(opp),
      sfIdFull: id18(opportunityIdOf(opp.salesforceUrl)),
    };
    const snap = opp.tenant ? monitor.snapshot(opp.id) : null;
    base.status = povStatus(opp, base, { now });
    base.gaps = stillAsked(opp, gaps(placed(opp), base, { facts: snap ? tenantFacts(snap, monitor.proof(opp.id)) : null, people: snap ? peopleActivity(snap, now) : null, catalog, now }));
    return base;
  }

  /** A person's sales region: their own, else their nearest manager's. */
  /** The people with open POVs whom the last team sync did not find in the FTR command center (by email). */
  function notInDirectory(lastSync) {
    if (!lastSync?.ok) return [];
    const since = Date.parse(lastSync.at) - 120_000;
    const out = new Map();
    for (const o of opps.raw().filter((x) => !['won', 'lost', 'cancelled'].includes(x.stage))) {
      const u = users.get(o.ownerId);
      if (!u || u.active === false || (u.ftrSyncedAt && Date.parse(u.ftrSyncedAt) >= since)) continue;
      const g = out.get(u.id) ?? { id: u.id, name: u.name, email: u.email, role: u.role, povs: 0 };
      g.povs += 1;
      out.set(u.id, g);
    }
    return [...out.values()].sort((a, b) => b.povs - a.povs);
  }
  /** A POV is in a sales region when its SE's region is it, whatever the case, or names it ("AMA – India" is in AMA). */
  function inRegion(have, want) {
    const n = (x) => String(x ?? '').trim().toLowerCase();
    if (!n(want)) return true;
    return n(have) === n(want) || n(have).split(/[^a-z0-9]+/).includes(n(want));
  }
  /** The sales region a person counts in (their team's, from the FTR command center or as an Admin gave it), else their own region. */
  function salesRegionOf(userId) {
    const r = regionOf(userId);
    return (settings().salesRegions ?? []).find((x) => r && inRegion(r, x)) ?? r;
  }
  /** The regions the open POVs' SEs have, and how many POVs each: to see what does not fall in a sales region. */
  function regionsSeen(rows) {
    const sales = settings().salesRegions ?? [];
    const out = new Map();
    for (const r of rows.filter((x) => !['won', 'lost', 'cancelled'].includes(x.stage))) {
      const k = r.region || '';
      const g = out.get(k) ?? { region: k, povs: 0, inSales: Boolean(k) && sales.some((s) => inRegion(k, s)), people: new Set() };
      g.povs += 1;
      g.people.add(r.owner.name);
      out.set(k, g);
    }
    return [...out.values()].map((g) => ({ region: g.region, povs: g.povs, inSales: g.inSales, people: [...g.people].slice(0, 8) })).sort((a, b) => b.povs - a.povs);
  }
  function regionOf(userId) {
    const u = users.get(userId);
    if (u?.region) return u.region;
    return users.chain(userId).find((m) => m.region)?.region ?? '';
  }
  /**
   * The teams last read from the FTR command center, top first: their leaders, how many people, the region they have
   * there, and the sales region they count in here (given by an Admin, else matched from theirs, else from above).
   */
  function ftrTeams() {
    const dir = db.read('ftrDirectory', null);
    if (!dir?.teams?.length) return null;
    const given = settings().teamRegions ?? {};
    const sales = settings().salesRegions ?? [];
    const byId = new Map(dir.teams.map((t) => [t.id, t]));
    const names = new Map((dir.people ?? []).map((p) => [p.id, p.name || p.email]));
    const depth = (t, seen = new Set()) => (t?.parentId && byId.has(t.parentId) && !seen.has(t.id) ? (seen.add(t.id), 1 + depth(byId.get(t.parentId), seen)) : 0);
    // What a person in the team gets, worked out as the import does (users.syncDirectory), then matched to a sales region.
    const up = (t) => { const c = []; const seen = new Set(); while (t && !seen.has(t.id)) { seen.add(t.id); c.push(t); t = byId.get(t.parentId); } return c; };
    const out = [];
    const walk = (parentId) => {
      for (const t of dir.teams.filter((x) => (x.parentId && byId.has(x.parentId) ? x.parentId : null) === parentId).sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
        const chain = up(t);
        const below = chain.filter((x) => depth(x) >= 1);
        const givenAt = chain.find((x) => given[x.id]);
        const raw = givenAt ? given[givenAt.id] : below.find((x) => x.region)?.region || below.find((x) => depth(x) === 1)?.name || chain.find((x) => x.region)?.region || '';
        out.push({ id: t.id, name: t.name, depth: depth(t), region: t.region ?? '', given: given[t.id] ?? '', reads: raw, countsIn: sales.find((x) => raw && inRegion(raw, x)) ?? '', fromAbove: Boolean(givenAt && givenAt.id !== t.id), leaders: (t.leaderIds ?? []).map((id) => names.get(id)).filter(Boolean), people: (dir.people ?? []).filter((p) => p.teamId === t.id).length });
        walk(t.id);
      }
    };
    walk(null);
    return { at: dir.at, teams: out };
  }
  /** A person's team: named after their team lead (or their manager, whoever that is). */
  function teamOf(userId) {
    const u = users.get(userId);
    if (!u) return '—';
    if (['team_lead', 'leader', 'vp', 'admin'].includes(u.role)) return u.name;
    const m = users.chain(userId)[0];
    return m ? m.name : u.name;
  }

  function overview(viewer, q) {
    const now = Date.now();
    const visible = opps.visible(viewer);
    const owner = q.get('owner');
    const scope = owner ? new Set([owner, ...users.descendants(owner)]) : null;
    const list = visible.filter((o) => !scope || scope.has(o.ownerId));
    const col = colours();
    const rows = list.map((o) => row(o, now, col[o.id]));
    // The MEDDIC gate, where an Admin or a manager turned it on: its state on the row, and a POV it holds as an alert.
    for (const r of rows) {
      const o = opps.get(r.id);
      if (!o || !gateApplies(o)) continue;
      const d = gateDecide(o);
      const disabled = (gate.pov(o.id).disabled ?? []).length;
      r.gate = { state: d.state, why: d.why, disabled, until: d.override?.until ?? null };
      if (['block', 'stale', 'override'].includes(d.state)) r.alerts = [...(r.alerts ?? []), { level: d.state === 'override' ? 'warn' : 'bad', what: d.state === 'override' ? `MEDDIC gate: tenant kept open until ${d.override?.until}` : `MEDDIC gate: ${disabled ? `${disabled} customer user${disabled === 1 ? '' : 's'} disabled` : 'customer users to be disabled'} (MEDDIC not acceptable)` }];
    }
    const live = rows.filter((r) => r.live?.summary);
    const sum = (f) => live.reduce((n, r) => n + (f(r.live.summary) ?? 0), 0);
    const byStage = Object.fromEntries(Object.keys(STAGES).map((k) => [k, rows.filter((r) => r.stage === k).length]));
    const totals = {
      opportunities: rows.length,
      byStage,
      povs: byStage.pov,
      needsAttention: rows.filter((r) => !r.muted && r.alerts.some((a) => a.level === 'bad')).length,
      endingSoon: rows.filter((r) => r.stage === 'pov' && r.daysLeft !== null && r.daysLeft >= 0 && r.daysLeft <= 7).length,
      running: sum((s) => s.running + s.queued),
      scans24h: sum((s) => s.scans24h),
      failed24h: sum((s) => s.failed24h),
      fusion7d: sum((s) => s.fusion7d),
      last7d: sum((s) => s.last7d),
      critical: sum((s) => s.findings?.critical),
      high: sum((s) => s.findings?.high),
      usersActive: live.some((r) => r.live.summary.users?.total != null) ? sum((s) => s.users?.active ?? 0) : null,
      usersTotal: live.some((r) => r.live.summary.users?.total != null) ? sum((s) => s.users?.total ?? 0) : null,
      creditsAvailable: live.some((r) => r.live.summary.credits?.available != null) ? sum((s) => s.credits?.available) : null,
      creditsUsed30d: live.some((r) => r.live.summary.credits?.used30d != null) ? sum((s) => s.credits?.used30d) : null,
      criteriaMet: rows.reduce((n, r) => n + r.progress.met, 0),
      criteriaTotal: rows.reduce((n, r) => n + r.progress.total, 0),
      value: totalValue(rows.map((r) => r.value).filter(Boolean), orgRates().currency),
    };
    const since = Date.parse(q.get('since') ?? '') || 0;
    const events = list
      .filter((o) => o.tenant)
      .flatMap((o) => eventsOf(monitor.snapshot(o.id), { povId: o.id, since }).filter((e) => !(o.mute?.projects ?? []).includes(e.projectId)).slice(0, 30))
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, 250);
    // What the team did in Kendra (notes, stage changes, criteria met), newest first.
    const activity = list
      .flatMap((o) => (o.history ?? []).slice(-40).map((h) => ({ ...h, oppId: o.id, opp: o.name, byName: users.get(h.by)?.name ?? '' })))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 150);
    const people = [...users.visibleIds(viewer)].map((id) => users.get(id)).filter(Boolean).map((u) => {
      const own = rows.filter((r) => r.owner.id === u.id);
      return { id: u.id, name: u.name, role: u.role, roleLabel: u.roleLabel, managerId: u.managerId, opportunities: own.length, povs: own.filter((r) => r.stage === 'pov').length, attention: own.filter((r) => !r.muted && r.alerts.some((a) => a.level === 'bad')).length };
    });
    return { at: new Date(now).toISOString(), intervalMinutes: monitor.intervalMs / 60_000, totals, forecast: portfolioForecast(rows, now), rows, events, activity, people, reportCard: cardFor(viewer, list, rows, owner, now) };
  }

  /** The quarter's report card for what the viewer sees: their own, or their team's with each SE's. */
  function cardFor(viewer, list, rows, owner, now) {
    const pairs = list.map((o, i) => ({ opp: o, row: rows[i] }));
    const self = !owner && !users.descendants(viewer.id).size && viewer.role !== 'admin';
    const ids = new Set(list.map((o) => o.ownerId).filter(Boolean));
    if (self) ids.add(viewer.id);
    const seen = users.visibleIds(viewer);
    const people = [...ids].filter((id) => seen.has(id)).map((id) => ({ id, name: users.get(id)?.name ?? 'Former member' })).sort((a, b) => a.name.localeCompare(b.name));
    const card = reportCard(self ? pairs.filter(({ opp }) => opp.ownerId === viewer.id) : pairs, self ? people.filter((p) => p.id === viewer.id) : people, db.read('targets', {}), { now });
    const st = seStore();
    const tday = clockIn(dailyCfg().tz).day;
    for (const p of card.people) p.streak = streakDays(st.streaks[p.id], tday);
    card.team.streak = self ? card.people[0]?.streak ?? 0 : null;
    const slim = (f) => ({ ...f, won: { ...f.won, list: undefined }, pipeline: { ...f.pipeline, list: undefined }, winRate: { ...f.winRate, list: undefined }, onTime: { ...f.onTime, list: undefined }, upToDate: { ...f.upToDate, list: undefined }, meetings: { count: f.meetings.count } });
    return { self, span: card.span, team: card.team, people: card.people.map(slim), canTarget: can(viewer, 'settings.manage') || users.descendants(viewer.id).size > 0 };
  }

  function detail(viewer, opp) {
    const now = Date.now();
    const snap = opp.tenant ? monitor.snapshot(opp.id) : null;
    const byProject = snap?.findings?.byProject ?? {};
    const lastScan = new Map();
    for (const s of snap?.scans ?? []) if (!lastScan.has(s.projectId)) lastScan.set(s.projectId, s);
    const credits = new Map((snap?.credits?.byProject ?? []).map((c) => [c.projectId, c]));
    const projects = (snap?.projects?.list ?? []).map((p) => ({ ...p, findings: byProject[p.id] ?? null, lastScan: lastScan.get(p.id) ?? null, credits: credits.get(p.id) ?? null, muted: (opp.mute?.projects ?? []).includes(p.id) }));
    const ids = new Set([opp.ownerId, ...(opp.managerNotes ?? []).flatMap((n) => [n.by, n.doneBy]), ...(opp.history ?? []).map((h) => h.by), ...(opp.notes ?? []).map((n) => n.by), ...(opp.criteria ?? []).map((c) => c.confirmedBy)].filter(Boolean));
    return {
      opportunity: publicOpp(placed(opp)),
      row: row(opp, now),
      canEdit: opps.canEdit(viewer, opp, fullSettings()),
      canDirect: opps.canDirect(viewer, opp),
      cancel: cancelView(opp, viewer),
      // Added too late to follow: the SE's reason and what happened, with what the POV task's comments say.
      late: lateOpen(opp) || opp.late?.done ? { ...(opp.late ?? {}), open: lateOpen(opp), comments: wroteOf(opp.salesforce).text, read: readWrote(opp.salesforce), trial: trialOfPov(opp), askCase: settings().lateCases, start: opp.salesforce?.startDate ?? '', taskStatus: opp.salesforce?.taskStatus ?? '', canExplain: opps.canEdit(viewer, opp, fullSettings()) } : null,
      // Won, with its POV task cancelled or none in Salesforce: how, in the SE's words.
      won: wonWithout(opp) || opp.wonNoPov ? { ...(opp.wonNoPov ?? {}), why: wonWithout(opp) || opp.wonNoPov.why, open: Boolean(wonItem(opp)), readAt: opp.salesforce?.importedAt ?? '', canExplain: opps.canEdit(viewer, opp, fullSettings()) } : null,
      people: Object.fromEntries([...ids].map((id) => [id, users.get(id)?.name ?? 'Former member'])),
      // The opportunity's SE: first in the POV team on the Customer tab.
      owner: users.get(opp.ownerId) ? { id: opp.ownerId, name: users.get(opp.ownerId).name, email: users.get(opp.ownerId).email ?? '', title: users.get(opp.ownerId).title ?? '' } : null,
      evidence: evidenceOf(opp),
      // What Kendra could track by itself, for criteria the SE has not decided on (typed in, or from the customer).
      tracking: Object.fromEntries((opp.criteria ?? []).map((c) => [c.id, trackingOffer(c, catalog)]).filter(([, t]) => t)),
      tenant: snap
        ? {
            identity: snap.identity,
            at: snap.at,
            projects,
            active: snap.active ?? [],
            scans: snap.scans ?? [],
            credits: snap.credits,
            // Developer Assist, as the tenant's analytics show it, with its seats and the clients developers use.
            devAssist: snap.evidence?.devAssist || snap.evidence?.assistClients || snap.identity?.license?.daSeats != null ? { ...(snap.evidence?.devAssist ?? {}), seats: snap.identity?.license?.daSeats ?? null, clients: snap.evidence?.assistClients ?? null, ai: snap.evidence?.aiAssist ?? null } : null,
            ai: snap.ai,
            errors: snap.errors,
            events: eventsOf(snap, { povId: opp.id }),
            people: peopleActivity(snap, now),
            history: monitor.history(opp.id),
          }
        : null,
      outbox: mailer.outbox(new Set([opp.id])).slice(0, 100),
      finals: finals(opp.id),
      mailConfigured: mailer.configured || sendsOwn(viewer),
      internalDomains: internalDomains(),
      mailFromOwn: sendsOwn(viewer),
    };
  }

  // ——— HTTP plumbing ———
  const send = (res, status, body, headers = {}) => {
    const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    const type = headers['Content-Type'] ?? 'application/json; charset=utf-8';
    // Lists of hundreds of POVs are large and very repetitive: compressed, they are about a tenth of the size.
    const accepts = /\bgzip\b/.test(String(res.req?.headers['accept-encoding'] ?? ''));
    if (accepts && data.length > 8 * 1024 && /json|html|text|csv/.test(type) && !headers['Content-Disposition']) {
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
      return res.end(gzipSync(data, { level: 5 }));
    }
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers });
    res.end(data);
  };
  const file = (res, name, type, content, extra = {}) => send(res, 200, content, { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${name.replace(/[^\w.\- ]+/g, '_')}"`, ...extra });
  /** "2026-12-11 14-32-05": a date and time for a file name, in the downloader's time zone (with "UTC" when unknown). */
  const stampOf = (when, tz) => {
    let zone = 'UTC';
    try {
      if (tz && String(tz).length < 60) zone = new Intl.DateTimeFormat('en-GB', { timeZone: String(tz) }).resolvedOptions().timeZone;
    } catch {}
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(when).map((x) => [x.type, x.value]));
    return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}-${parts.minute}-${parts.second}${zone === 'UTC' ? ' UTC' : ''}`;
  };
  /** A file sent as the request body (a Salesforce report), up to `max` bytes. */
  const readRaw = (req, max) =>
    new Promise((resolve, reject) => {
      let size = 0;
      const parts = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > max) {
          reject(fail(413, `The file is larger than ${Math.round(max / 1048576)} MB.`));
          req.destroy();
        } else parts.push(c);
      });
      req.on('end', () => (size ? resolve(Buffer.concat(parts)) : reject(fail(400, 'The file was empty.'))));
      req.on('error', reject);
    });
  const readBody = (req) =>
    new Promise((resolve, reject) => {
      let size = 0;
      const parts = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > MAX_BODY) {
          reject(fail(413, 'Request too large.'));
          req.destroy();
        } else parts.push(c);
      });
      req.on('end', () => {
        try {
          resolve(parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {});
        } catch {
          reject(fail(400, 'Body is not JSON.'));
        }
      });
      req.on('error', reject);
    });
  const cookie = (req, name) => String(req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? '';
  const sessionCookie = (token, maxAge) => `cc_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secureCookies ? '; Secure' : ''}`;
  const attempts = new Map();
  const throttle = (key) => {
    const now = Date.now();
    const list = (attempts.get(key) ?? []).filter((t) => now - t < 15 * 60_000);
    if (list.length >= (settings().security.maxAttempts || 10)) throw fail(429, 'Too many sign-in attempts. Wait a few minutes.');
    list.push(now);
    attempts.set(key, list);
  };

  const need = (user, permission) => {
    if (!users.can(user, permission, fullSettings())) throw fail(403, `Your role may not do that (${PERMISSIONS[permission]}).`);
  };
  // A criterion sits in its capability's current group (catalogue groups can move).
  const placed = (opp) => ({ ...opp, criteria: (opp.criteria ?? []).map((c) => ({ ...c, category: (c.capabilityId && catalog.get(c.capabilityId)?.category) || (c.capRef && catalog.get(c.capRef)?.category) || c.category })) });
  const viewOpp = (user, id) => {
    const opp = opps.get(id);
    if (!opp || !opps.canView(user, opp)) throw fail(404, 'No such opportunity.');
    return placed(opp);
  };

  async function api(req, res, url) {
    const parts = url.pathname.split('/').filter(Boolean).slice(1);
    const m = req.method;
    const route = `${m} /${parts.map((p, i) => (i > 0 && /^[0-9a-f-]{8,}$/i.test(p) ? ':id' : p)).join('/')}`;

    // Public
    if (route === 'POST /login') {
      const body = await readBody(req);
      res.auditEmail = text(body.email, 254).toLowerCase();
      throttle(`${req.socket.remoteAddress}|${res.auditEmail}`);
      if (sso.ready() && sso.config().passwordSignIn === 'admins' && users.list().find((u) => u.email === res.auditEmail)?.role !== 'admin') throw fail(403, `Passwords are kept for Admins: use “${sso.config().label}”.`);
      const { token, user } = users.signIn(body.email, body.password);
      return send(res, 200, { user, expiresAt: users.expiresAt(token) }, { 'Set-Cookie': sessionCookie(token, 30 * 86400) });
    }
    // ——— Self-service, before signing in: forgotten passwords and joining with a work address ———
    if (m === 'GET' && (route === 'GET /brand/logo' || route === 'GET /brand/icon' || route === 'GET /brand/deckLogo')) {
      const img = db.read('brand', {})[parts[1]];
      if (!img) return send(res, 404, { error: 'Not set.' });
      return send(res, 200, Buffer.from(img.b64, 'base64'), { 'Content-Type': img.type, 'Cache-Control': 'no-cache', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'X-Content-Type-Options': 'nosniff' });
    }
    if (route === 'GET /auth/options') {
      const r = signinRules();
      const ready = !mailReady().length;
      return send(res, 200, { reset: ready && r.reset !== 'nobody', join: ready && r.join.enabled ? { domains: r.join.domains } : null, sso: sso.ready() ? { label: sso.config().label, adminsOnlyPasswords: sso.config().passwordSignIn === 'admins' } : null });
    }
    if (route.startsWith('POST /auth/')) {
      if (!['Kendra', 'Meridian', 'CommandCenter'].includes(req.headers['x-requested-with'])) return send(res, 403, { error: 'Missing request header.' });
      const b = await readBody(req);
      const ip = req.socket.remoteAddress;
      const ASKED = 'Check your inbox. If the address may do this, an email is on its way with a link. It works once, for 30 minutes.';
      const DEAD = 'This link no longer works: it was used, a newer one was sent, or it is more than 30 minutes old. Ask for a new one.';
      const mayReset = (u) => u && u.active !== false && signinRules().reset !== 'nobody' && !(signinRules().reset === 'not-admins' && u.role === 'admin');
      const mailLink = async (to, subject, lines, link) => mailer.send({ to: [to], subject, body: `${lines.join('\n\n')}\n\n${link}\n\nIt works once, for 30 minutes. Did not ask for this? Ignore this email: nothing changes.` });
      if (route === 'POST /auth/forgot' || route === 'POST /auth/join') {
        const email = text(b.email, 254).toLowerCase();
        if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw fail(400, 'Enter your work email address.');
        throttle(`${ip}|self|${email}`);
        // The same answer, and the work after it, whether or not the address has an account.
        setImmediate(async () => {
          try {
            if (mailReady().length) return;
            const existing = users.list().find((u) => u.email === email);
            const domain = email.split('@')[1];
            if (existing && mayReset(existing) && links.maySend('reset', email)) {
              const { token } = links.issue('reset', email, { userId: existing.id });
              await mailLink(email, `Reset your ${settings().orgName} password`, [`Someone, hopefully you, asked to choose a new password for ${email} on ${settings().orgName}.`], `${publicUrl()}/#/reset?token=${token}`);
              audit.record(null, 'auth', `Sent a password reset link to ${email}`);
            } else if (!existing && route === 'POST /auth/join' && signinRules().join.enabled && signinRules().join.domains.includes(domain) && links.maySend('join', email)) {
              const { token } = links.issue('join', email);
              await mailLink(email, `Join ${settings().orgName}`, [`Someone, hopefully you, asked to join ${settings().orgName} with ${email}.`, 'Open the link to give your name, who you report to and a password.'], `${publicUrl()}/#/join?token=${token}`);
              audit.record(null, 'auth', `Sent a link to join to ${email}`);
            }
          } catch (error) {
            audit.record(null, 'auth', `A self-service email to ${email} failed: ${error.message}`);
          }
        });
        return send(res, 200, { message: ASKED });
      }
      if (route === 'POST /auth/reset/check' || route === 'POST /auth/reset') {
        const l = links.check('reset', b.token);
        if (!l) {
          throttle(`${ip}|badlink`);
          throw fail(400, DEAD);
        }
        if (route === 'POST /auth/reset/check') return send(res, 200, { email: maskEmail(l.email) });
        const u = users.setPasswordByLink(l.userId, b.password);
        links.consume(b.token);
        audit.record(u, 'auth', 'Chose a new password with an emailed link (every sign-in ended)');
        return send(res, 200, { email: u.email });
      }
      if (route === 'POST /auth/join/check' || route === 'POST /auth/join/finish') {
        const l = links.check('join', b.token);
        if (!l) {
          throttle(`${ip}|badlink`);
          throw fail(400, DEAD);
        }
        const managers = users.list().filter((u) => u.active !== false && ['vp', 'leader', 'team_lead'].includes(u.role)).map((u) => ({ id: u.id, name: u.name, role: u.roleLabel, region: u.region ?? '' }));
        if (route === 'POST /auth/join/check') return send(res, 200, { email: l.email, managers });
        const added = users.addJoined({ email: l.email, name: b.name, title: b.title, region: b.region, managerId: b.managerId, password: b.password });
        links.consume(b.token);
        audit.record(added, 'people', `Joined by themselves (${added.email}), to be reviewed`);
        const { token } = users.signIn(added.email, b.password);
        return send(res, 200, { user: added }, { 'Set-Cookie': sessionCookie(token, 30 * 86400) });
      }
      return send(res, 404, { error: 'Not found.' });
    }
    // A look at the session that does not renew it (the browser's expiry warning).
    const realUser = users.fromToken(cookie(req, 'cc_session'), { slide: req.headers['x-peek'] !== '1' });
    // An Admin viewing Kendra as someone else: every answer is that person's, and nothing can be changed.
    const asId = realUser?.role === 'admin' ? users.viewingAs(cookie(req, 'cc_session')) : null;
    const asUser = asId && asId !== realUser.id ? users.get(asId) : null;
    const user = asUser && asUser.active !== false ? { ...asUser, mustChangePassword: false } : realUser;
    const viewing = user !== realUser ? { id: user.id, name: user.name, by: { id: realUser.id, name: realUser.name } } : null;
    if (asId && !viewing && realUser) users.setViewAs(cookie(req, 'cc_session'), null);
    if (route === 'GET /session') {
      const linked = linkReady() ? { ftr: linkSettings().ftrUrl } : null;
      return send(res, 200, user ? { user, viewing, canViewAs: realUser?.role === 'admin', permissions: users.permissionsOf(user, fullSettings()), settings: settings(), version: VERSION, expiresAt: users.expiresAt(cookie(req, 'cc_session')), sessionHours: settings().security.sessionHours, linked, stage: updater.stage, unread: notices.unread(user.id) } : { user: null, settings: { orgName: settings().orgName, defaultTheme: settings().defaultTheme, defaultMode: settings().defaultMode, lookForAll: settings().lookForAll, brand: brand() }, version: VERSION, linked });
    }
    if (!user) return send(res, 401, { error: 'Sign in first.' });
    // State-changing calls only from this page (with SameSite=Strict, no cross-site requests).
    if (m !== 'GET' && !['Kendra', 'Meridian', 'CommandCenter'].includes(req.headers['x-requested-with'])) return send(res, 403, { error: 'Missing request header.' });

    if (route === 'POST /view-as') {
      if (realUser.role !== 'admin') throw fail(403, 'Only an Admin views Kendra as someone else.');
      const b = await readBody(req);
      const who = users.get(String(b.id ?? ''));
      if (!who || who.active === false) throw fail(404, 'That person is not active in Kendra.');
      if (who.id === realUser.id) throw fail(400, 'That is you.');
      users.setViewAs(cookie(req, 'cc_session'), who.id);
      audit.record(realUser, 'auth', `Started viewing Kendra as ${who.name} (read-only)`);
      return send(res, 200, { ok: true });
    }
    if (route === 'POST /view-as/stop') {
      if (viewing) audit.record(realUser, 'auth', `Stopped viewing Kendra as ${viewing.name}`);
      users.setViewAs(cookie(req, 'cc_session'), null);
      return send(res, 200, { ok: true });
    }
    if (viewing && m !== 'GET' && route !== 'POST /logout') return send(res, 403, { error: `You are viewing Kendra as ${viewing.name}: nothing can be changed. Go back to your own view to make changes.` });
    if (route === 'POST /logout') {
      users.signOut(cookie(req, 'cc_session'));
      return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
    }
    if (route === 'GET /meta') {
      return send(res, 200, { oppTabs: settings().oppTabs ?? [], portfolioColumns: settings().portfolioColumns ?? [], stages: STAGES, criterionStatus: CRITERION_STATUS, sessionTypes: SESSION_TYPES, categories: catalog.categories(), roles: Object.fromEntries(Object.entries(ROLES).map(([k, v]) => [k, v.label])), permissions: PERMISSIONS, templates: TEMPLATES, themes: THEMES, scanWindowDays: SCAN_WINDOW_DAYS, toolchain: TOOLCHAIN, povRoles: POV_ROLES, planDefaults: PLAN_DEFAULTS, devsecops: DEVSECOPS });
    }
    // ——— Salesforce ———
    if (route === 'GET /me/salesforce') {
      const a = sfAddressOf(user.id);
      return send(res, 200, { set: Boolean(a), hint: a ? maskEmail(a.address) : '', copy: a?.copy ?? true, sender: mailer.settings.from || '' });
    }
    if (route === 'PUT /me/salesforce') {
      const b = await readBody(req);
      const all = db.read('sfaddresses', {});
      if ('address' in b) {
        const address = cleanEmail(b.address);
        if (b.address && !address) throw fail(400, 'That is not an email address. Salesforce shows yours under Settings → My Email to Salesforce.');
        if (address) all[user.id] = { address: db.seal(address), copy: b.copy !== false };
        else delete all[user.id];
      } else if (all[user.id]) all[user.id].copy = b.copy !== false;
      db.write('sfaddresses', all);
      audit.record(user, 'settings', 'address' in b ? (b.address ? 'Set their Email to Salesforce address' : 'Removed their Email to Salesforce address') : 'Changed copying emails to Salesforce');
      const a = sfAddressOf(user.id);
      return send(res, 200, { set: Boolean(a), hint: a ? maskEmail(a.address) : '', copy: a?.copy ?? true });
    }
    if (route === 'POST /salesforce/import') {
      // Brought in by an Admin or a manager only: what comes from Salesforce is trusted (the MEDDIC gate reads it).
      if (!readsSalesforce(user)) throw fail(403, 'Salesforce data is brought in by an Admin or a manager (Get Salesforce data).');
      const buf = await readRaw(req, 15 * 1048576);
      if (req.headers['x-auto-read'] === '1' && user.role !== 'admin') throw fail(403, 'Only an Admin’s Kendra reads Salesforce by itself.');
      const r = await importReport(buf, { source: 'file', name: text(decodeURIComponent(req.headers['x-file-name'] ?? 'report'), 200), type: String(req.headers['content-type'] ?? ''), auto: req.headers['x-auto-read'] === '1' }, user);
      // A quiet read an hour: recorded when it changed something.
      const auto = req.headers['x-auto-read'] === '1';
      if (!auto) db.write('sfauto', { ...db.read('sfauto', {}), [user.id]: { at: new Date().toISOString(), state: 'ok' } });
      if (auto && !(r.detail?.matched ?? []).some((x) => x.changes?.length)) return send(res, 200, r);
      audit.record(user, 'salesforce', `${auto ? 'By itself: b' : 'B'}rought in a Salesforce report: ${r.rows} rows, ${r.matched} matched`);
      sfTrail(readLog(decodeURIComponent(req.headers['x-file-name'] ?? 'report'), buf.length, r));
      return send(res, 200, r);
    }
    // The read Kendra does by itself in the browser of an Admin who has it open: one an hour for each, in one
    // tab. `done`: how it went, for the page and the Salesforce log.
    if (route === 'POST /salesforce/auto') {
      // Admins only: a manager's Kendra reads when they press Read, never by itself.
      if (user.role !== 'admin') return send(res, 200, { go: false });
      const b = await readBody(req);
      const all = db.read('sfauto', {});
      const at = new Date().toISOString();
      if (b.done) {
        db.write('sfauto', { ...all, [user.id]: { at, state: ['ok', 'signin'].includes(b.done) ? b.done : 'failed' } });
        sfTrail((Array.isArray(b.lines) ? b.lines : []).slice(0, 60).map((l) => ({ level: ['info', 'warn', 'error'].includes(l?.level) ? l.level : 'info', text: `${user.name}: ${text(l?.text, 2000)}` })));
        return send(res, 200, { ok: true });
      }
      const last = all[user.id]?.at;
      const go = !(db.read('sfpause', null) > at) && !(last && Date.now() - Date.parse(last) < 60 * 60_000);
      if (go) db.write('sfauto', { ...all, [user.id]: { ...all[user.id], at } });
      return send(res, 200, { go });
    }
    // ——— The MEDDIC gate's scope and the Salesforce report links (Admins for all; a manager for their team) ———
    if (route === 'GET /meddic-gate' || route === 'PUT /meddic-gate') {
      const isAdmin = user.role === 'admin';
      const hasTeam = users.list().some((u) => u.id !== user.id && users.isBelow(user, u.id));
      if (!isAdmin && !hasTeam) throw fail(403, 'Only Admins and managers with a team set the MEDDIC gate.');
      if (m === 'PUT') {
        const b = await readBody(req);
        if (b.all !== undefined) {
          if (!isAdmin) throw fail(403, 'Only Admins turn the MEDDIC gate on for every POV.');
          gate.setScope({ all: Boolean(b.all) }, user);
          audit.record(user, 'settings', `MEDDIC gate ${b.all ? 'on for every POV' : 'off for every POV (managers’ own choices stay)'}`);
        }
        if (b.stage !== undefined) {
          if (!isAdmin) throw fail(403, 'Only Admins set what the MEDDIC gate checks.');
          gate.setScope({ stage: Boolean(b.stage) }, user);
          audit.record(user, 'settings', `MEDDIC gate ${b.stage ? 'also holds' : 'no longer holds'} a running POV whose opportunity is before Technical Validation in Salesforce`);
        }
        if (b.team !== undefined && hasTeam) {
          gate.setScope({ managerId: user.id, on: Boolean(b.team) }, user);
          audit.record(user, 'settings', `MEDDIC gate ${b.team ? 'on' : 'off'} for ${user.name}’s team`);
        }
        if (b.helperStore !== undefined && isAdmin) {
          const u = String(b.helperStore ?? '').trim();
          if (u && !/^https:\/\/chrome(webstore)?\.google\.com\/(webstore\/)?detail\/[\w%.-]+(\/[a-p]{32})?\/?(\?.*)?$/i.test(u)) throw fail(400, 'Give the helper’s link in the Chrome Web Store (https://chromewebstore.google.com/detail/…).');
          db.write('sfhelperstore', u.split('?')[0]);
          audit.record(user, 'settings', u ? 'Set the Chrome Web Store link of the Kendra Salesforce helper' : 'Removed the Chrome Web Store link of the Kendra Salesforce helper');
        }
        if (b.reports && isAdmin) {
          const clean = (r, def) => {
            const url = String(r?.url ?? '').trim();
            if (url && !/^https:\/\/[\w.-]+\.(lightning\.force|my\.salesforce|salesforce)\.com\//i.test(url)) throw fail(400, 'Give the report’s Salesforce link (https://…lightning.force.com/lightning/r/Report/…/view).');
            const param = /^fv\d{1,2}$/.test(String(r?.param ?? '')) ? r.param : def;
            return { url: url.split('?')[0], param };
          };
          db.write('sfreports', { pov: b.reports.pov ? clean(b.reports.pov, 'fv1') : sfReports().pov, meddic: b.reports.meddic ? clean(b.reports.meddic, 'fv0') : sfReports().meddic, trials: b.reports.trials ? { url: clean(b.reports.trials, '').url, param: '' } : sfReports().trials, batch: Math.min(4000, Math.max(19, Math.trunc(Number(b.reports.batch)) || sfReports().batch || 250)) });
          audit.record(user, 'settings', 'Changed the Salesforce report links (POV report, MEDDIC report, trials report)');
        }
        setImmediate(() => gateTick()?.catch?.(() => {}));
      }
      const g = gate.settings();
      const scope = opps.visible(user).filter((o) => isAdmin || o.ownerId === user.id || users.isBelow(user, o.ownerId));
      // Every POV, whatever its stage: Insights needs the won and lost ones too (POV focus).
      const povs = scope.map((o) => {
        const d = gateDecide(o);
        const sfId = opportunityIdOf(o.salesforceUrl) || o.salesforce?.id || '';
        return { id: o.id, customer: o.customer, name: o.name ?? '', owner: users.get(o.ownerId)?.name ?? '', stage: STAGES[o.stage], state: d.state, why: d.why, disabled: (gate.pov(o.id).disabled ?? []).length, override: d.override, meddic: { known: d.meddic.known, filled: d.meddic.filled, total: d.meddic.total, at: d.meddic.at }, sfId, links: { pov: reportLink(sfReports().pov, sfId), meddic: reportLink(sfReports().meddic, sfId) } };
      });
      // A POV that is over and already read once after it closed is not asked again (Salesforce would not change it).
      // One that has not had its name from Salesforce yet is asked once more, for the name alone.
      const held = new Set(scope.filter((o) => sfHeld(o) && o.sfNamedAt && !sfWatched(o)).map((o) => o.id));
      for (const p of povs) p.held = held.has(p.id);
      const ids = povs.filter((p) => !p.held).map((p) => p.sfId);
      // The trials not in Kendra are asked of the POV report too: it says whether each has its POC task.
      const backlogIds = readsSalesforce(user) ? trialsFor(user).filter((r) => !povOfSfId(r.id)).map((r) => r.id) : [];
      const trialsRep = sfReports().trials;
      const trialsLink = trialsRep?.url ? [{ count: 0, url: (() => { const u = new URL(trialsRep.url); u.searchParams.set('queryScope', 'userFolders'); return u.toString(); })(), download: exportLink(trialsRep, '') }] : [];
      return send(res, 200, { all: g.all, stage: g.stage, team: Boolean(g.managers[user.id]), isAdmin, hasTeam, reads: readsSalesforce(user), helperRules: HELPER_RULES, helperNeed: HELPER_MIN, helperLatest: HELPER_VERSION, helperStore: db.read('sfhelperstore', ''), reports: sfReports(), povs, sfPausedUntil: db.read('sfpause', null) > new Date().toISOString() ? db.read('sfpause', null) : null, auto: db.read('sfauto', {})[user.id] ?? null, lastRead: [...db.read('sfimports', []).map((x) => x.at), ...opps.raw().map((o) => o.salesforce?.importedAt)].filter(Boolean).sort().pop() ?? null, batches: { trials: trialsLink, pov: batchLinks(sfReports().pov, [...ids, ...backlogIds]), meddic: batchLinks(sfReports().meddic, ids), povs: ids.filter(Boolean).length, missing: povs.filter((p) => !p.sfId).length, unlinked: povs.filter((p) => !p.sfId).map((p) => ({ id: p.id, customer: p.customer, owner: p.owner })) } });
    }
    // ——— The Kendra Salesforce helper (a browser extension): Kendra reads the Salesforce exports with the person's own
    // signed-in Salesforce, with no file to drop. Built for this server's address, so it runs on this Kendra only. ———
    // ——— New POV: its Salesforce opportunity link checked (an opportunity, not on another POV). Nothing is read from
    // Salesforce here: the next batch read by an Admin or a manager brings the opportunity in. ———
    // ——— The trials backlog: opportunities with a trial in Salesforce that are not in Kendra (Admins and managers) ———
    if (route === 'GET /salesforce/trials') {
      if (!readsSalesforce(user)) throw fail(403, 'The trials backlog is for Admins and managers.');
      const t = sfTrials();
      const rows = trialsFor(user).map((r) => {
        const pov = povOfSfId(r.id);
        const se = personNamed(r.se);
        const canGive = se && (user.role === 'admin' || se.id === user.id || users.isBelow(user, se.id));
        const pk = pov ? null : parkedOf(r.id);
        return { ...r, parked: pk ? { by: pk.by, at: pk.at, kept: workText(pk.work ?? {}), owner: users.get(pk.opp?.ownerId)?.name ?? '' } : null, link: oppLinkOf(r.id), pov: pov ? { id: pov.id, customer: pov.customer, link: linkTo(`opp/${pov.id}`) } : null, seUser: se ? { id: se.id, name: se.name, mine: Boolean(canGive) } : null, running: trialRunning(r.trialStatus), taskState: trialTaskOf(r, pov), dismissed: t.dismissed?.[r.id.slice(0, 15)] ?? null };
      });
      const team = users.list().filter((u) => u.active !== false && (u.id === user.id || users.isBelow(user, u.id) || user.role === 'admin')).map((u) => ({ id: u.id, name: u.name }));
      // The last time the trials report was asked for, and what came of it (from the Salesforce log), so an empty tab says why.
      const tries = db.read('sflog', []).filter((l) => /trials report/i.test(l.text));
      const lastTry = tries.length ? { at: tries.at(-1).at, level: tries.at(-1).level, text: tries.at(-1).text.replace(/^[^:]+: /, '').slice(0, 300) } : null;
      // Before 1.0.228 a MEDDIC or POV report with a Trial Status column was taken for the trials report and left its
      // warning (and its file) here: not shown, so the tab speaks only of the trials report itself.
      const notTrials = (n) => /meddic|pov report/i.test(String(n ?? ''));
      const diag = t.diag && !notTrials(t.diag.name) ? t.diag : null;
      const sent = db.read('sftrialsFile', null);
      return send(res, 200, { at: t.at, by: t.by, configured: Boolean(sfReports().trials?.url), rows, team, lastTry, diag, hasFile: user.role === 'admin' && Boolean(sent) && !notTrials(sent.name) });
    }
    // What Salesforce last sent as the trials report, for an Admin to open (why the backlog is what it is).
    if (route === 'GET /salesforce/trials/file') {
      if (user.role !== 'admin') throw fail(403, 'Only an Admin opens what Salesforce sent.');
      const f = db.read('sftrialsFile', null);
      if (!f) throw fail(404, 'Nothing from the trials report yet.');
      audit.record(user, 'salesforce', `Downloaded what Salesforce last sent as the trials report (${f.name})`);
      const ext = /\.(xlsx?|csv|html?)$/i.exec(f.name)?.[0] ?? '.csv';
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="trials-report-as-received${ext}"`, 'Cache-Control': 'no-store' });
      return res.end(Buffer.from(f.b64, 'base64'));
    }
    if (route === 'POST /salesforce/trials') {
      if (!readsSalesforce(user)) throw fail(403, 'The trials backlog is for Admins and managers.');
      const b = await readBody(req);
      const t = sfTrials();
      const row = t.rows.find((r) => sameId(r.id, String(b.id ?? '')));
      if (!row || !trialsFor(user).some((r) => r.id === row.id)) throw fail(404, 'That trial is not in the last trials report.');
      const key = row.id.slice(0, 15);
      if (b.act === 'dismiss' || b.act === 'restore') {
        t.dismissed ??= {};
        const why = text(b.why ?? '', 300);
        if (b.act === 'dismiss' && !why) throw fail(400, 'Give a reason: your team sees it.');
        if (b.act === 'dismiss') t.dismissed[key] = { by: user.name, at: new Date().toISOString(), why };
        else delete t.dismissed[key];
        db.write('sftrials', t);
        audit.record(user, 'salesforce', `${b.act === 'dismiss' ? 'Excluded' : 'Put back'} the trial of ${row.account} (${row.id})${why ? `: ${why}` : ''}`);
        // The SE who was asked to have its tenant disabled: it leaves (or is back on) their to-do list.
        if (row.disableAsk?.seId && row.disableAsk.seId !== user.id) notices.add(row.disableAsk.seId, { oppId: null, kind: 'todo', text: b.act === 'dismiss' ? `${user.name} took the trial of ${row.account} off your to-dos (${why.slice(0, 120)})` : `${user.name} put the trial of ${row.account} back on your to-dos`, key: `trialoff|${key}|${Date.now()}` });
        notify({ id: null });
        return send(res, 200, { ok: true });
      }
      // Won or lost in Salesforce and not in Kendra: no POV to add; its SE is asked to have the trial tenant disabled.
      if (b.act === 'disable') {
        if (!/closed\s*(won|lost)/i.test(row.stage ?? '')) throw fail(409, 'Only a trial whose deal is won or lost is to be disabled.');
        const se = users.get(String(b.seId ?? '')) ?? personNamed(row.se);
        if (!se || se.active === false) throw fail(400, 'Choose the SE who has the tenant disabled.');
        row.disableAsk = { seId: se.id, seName: se.name, by: user.name, at: new Date().toISOString() };
        db.write('sftrials', t);
        notices.add(se.id, { oppId: null, kind: 'trial-disable', text: `${user.name} asked you to have the trial tenant of ${row.account} disabled: the deal is ${/won/i.test(row.stage) ? 'won' : 'lost'} in Salesforce`, key: `trialdis|${key}` });
        audit.record(user, 'salesforce', `Asked ${se.name} to have the trial tenant of ${row.account} disabled (${row.id}, ${row.stage})`);
        notify({ id: null });
        return send(res, 200, { ok: true, se: se.name });
      }
      if (b.act !== 'add') throw fail(400, 'Say what to do with the trial.');
      if (povOfSfId(row.id)) throw fail(409, 'This opportunity is already in Kendra.');
      const parked = parkedOf(row.id);
      if (parked?.opp) {
        const back = opps.putBack(parked.opp);
        const all = parkedPovs();
        for (const k of Object.keys(all)) if (sameId(k, row.id)) delete all[k];
        db.write('sfParked', all);
        if (back) {
          const kept = workText(parked.work ?? workOn(back));
          audit.record(user, 'opportunity', `Brought "${back.customer}" back from Trials not in Kendra (${row.id}), as it was${kept ? `, with ${kept}` : ''}`);
          notify(opps.get(back.id));
          return send(res, 201, { id: back.id, link: linkTo(`opp/${back.id}`), restored: true, kept });
        }
      }
      const se = personNamed(row.se);
      const ownerId = String(b.ownerId ?? '') || se?.id || '';
      if (!ownerId || !users.get(ownerId)) throw fail(400, `Choose the SE of the POV${row.se ? ` (${row.se} is not in Kendra by that name)` : ''}.`);
      if (user.role !== 'admin' && ownerId !== user.id && !users.isBelow(user, ownerId)) throw fail(403, 'Give the POV to someone in your team.');
      // Created as its manager would in New POV, then filled at once from Salesforce: what the trials report has now,
      // the POC task if the POV report showed one; the next read brings the rest (POV and MEDDIC reports).
      const opp = opps.create(user, { salesforceUrl: oppLinkOf(row.id), customer: row.account, name: row.name, stage: 'technical', ownerId }, fullSettings());
      const kind = /renewal/i.test(row.type) ? 'acvRenewal' : /upsell|existing/i.test(row.type) ? 'acvUpsell' : 'acvNew';
      const rec = { id: row.id, name: row.name, account: row.account, owner: row.owner, se: row.se, stage: row.stage, type: row.type, nextStep: row.nextStep, closeQuarter: row.closeQuarter, closeDate: row.closeDate, ...(row.acv !== null ? { acvNew: 0, acvUpsell: 0, acvRenewal: 0, [kind]: row.acv } : {}), ...(row.task ? { taskId: row.task.id, subject: row.task.subject, taskStatus: row.task.status, startDate: row.task.start, endDate: row.task.end } : {}) };
      const cols = Object.keys(rec);
      applySfRecords([rec], cols, { source: 'trials', name: 'Trials report' }, user, opp.id);
      audit.record(user, 'opportunity', `Added the trial of ${row.account} to Kendra from the trials report (${row.id}), for ${users.get(ownerId)?.name ?? ''}`);
      notify(opps.get(opp.id));
      return send(res, 201, { id: opp.id, link: linkTo(`opp/${opp.id}`), noTask: trialRunning(row.trialStatus) && trialTaskOf(row) === 'no' });
    }
    if (route === 'GET /salesforce/lookup') {
      if (!users.can(user, 'opps.create', fullSettings())) throw fail(403, 'Your role may not create opportunities.');
      const link = String(url.searchParams.get('url') ?? '').trim();
      const id = opportunityIdOf(link);
      if (!id) throw fail(400, 'This is not a Salesforce opportunity link: open the opportunity in Salesforce and copy its address (it has /Opportunity/006… in it).');
      const usedBy = opps.raw().filter((o) => sameId(opportunityIdOf(o.salesforceUrl), id)).map((o) => ({ customer: o.customer, owner: users.get(o.ownerId)?.name ?? '', id: opps.visible(user).some((v) => v.id === o.id) ? o.id : null }));
      return send(res, 200, { id, usedBy });
    }
    if (route === 'GET /salesforce/helper.zip' || route === 'GET /salesforce/helper-store.zip') {
      const store = route.endsWith('helper-store.zip');
      if (!readsSalesforce(user)) throw fail(403, 'The helper is for Admins and managers, who read Salesforce for their POVs.');
      if (store && user.role !== 'admin') throw fail(403, 'The Chrome Web Store package is for Admins (who publish the helper).');
      // Built for this Kendra's address: the address people open it on (its public address for the store package).
      let host = String(req.headers.host ?? '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
      if (store && publicUrl()) host = new URL(publicUrl()).hostname;
      if (!/^[A-Za-z0-9.-]+$/.test(host)) throw fail(400, 'This address cannot be used for the helper.');
      const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sf-helper');
      const manifest = {
        manifest_version: 3,
        name: 'Kendra Salesforce helper',
        version: HELPER_VERSION,
        description: `Lets Kendra (${host}) read Salesforce report exports with your own Salesforce sign-in. It reads nothing else.`.slice(0, 132),
        icons: { 16: 'icons/icon-16.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' },
        background: { service_worker: 'background.js' },
        // Kendra's own address too: after an update the helper puts itself back into the Kendra tabs already open.
        host_permissions: ['https://*.my.salesforce.com/*', 'https://*.lightning.force.com/*', `https://${host}/*`, `http://${host}/*`],
        permissions: ['scripting', 'downloads'],
        content_scripts: [{ matches: [`https://${host}/*`, `http://${host}/*`], js: ['content.js'], run_at: 'document_start' }],
      };
      const { default: JSZip } = await import('jszip');
      const z = new JSZip();
      // The store takes the files at the zip's root; a folder to load unpacked otherwise.
      const folder = store ? z : z.folder('kendra-salesforce-helper');
      folder.file('manifest.json', JSON.stringify(manifest, null, 2));
      for (const f of ['background.js', 'content.js']) folder.file(f, fs.readFileSync(path.join(dir, f)));
      for (const n of [16, 48, 128]) folder.file(`icons/icon-${n}.png`, fs.readFileSync(path.join(dir, 'icons', `icon-${n}.png`)));
      audit.record(user, 'salesforce', store ? `Downloaded the Kendra Salesforce helper ${HELPER_VERSION} for the Chrome Web Store` : 'Downloaded the Kendra Salesforce helper');
      return file(res, store ? `kendra-salesforce-helper-${HELPER_VERSION}-store.zip` : 'kendra-salesforce-helper.zip', 'application/zip', await z.generateAsync({ type: 'nodebuffer' }), { 'Cache-Control': 'no-store' });
    }
    // ——— The Salesforce log (Admins): each Get Salesforce data, line by line, to read, copy or download ———
    if (route === 'GET /salesforce/log') {
      if (!readsSalesforce(user)) throw fail(403, 'Only an Admin or a manager reads the Salesforce log.');
      const lines = db.read('sflog', []);
      if (url.searchParams.get('as') === 'text') return file(res, `Kendra Salesforce log ${new Date().toISOString().slice(0, 10)}.txt`, 'text/plain; charset=utf-8', Buffer.from(lines.map((l) => `${l.at} ${l.level.toUpperCase().padEnd(5)} ${l.text}`).join('\n') + '\n'), { 'Cache-Control': 'no-store' });
      return send(res, 200, { lines });
    }
    if (route === 'POST /salesforce/log') {
      if (!readsSalesforce(user)) throw fail(403, 'Only an Admin or a manager writes the Salesforce log.');
      const b = await readBody(req);
      if (b.pause) {
        const until = new Date(Date.now() + 60 * 60_000).toISOString();
        db.write('sfpause', until);
        sfTrail([{ level: 'warn', text: `server: Salesforce's verification-code limit reached: reads held until ${until}` }]);
        audit.record(user, 'salesforce', "Salesforce's verification-code limit reached: reads held for an hour");
      }
      if (b.unpause) db.write('sfpause', null);
      const seen = new Map(opps.visible(user).map((o) => [o.id, o]));
      povLog.add((Array.isArray(b.noRow) ? b.noRow : []).filter((x) => REPORTS[x?.kind] && Array.isArray(x.ids)).flatMap((x) => [...new Set(x.ids)].filter((i) => seen.has(i)).map((i) => ({ id: i, level: 'warn', text: `${REPORTS[x.kind]} (${user.name}): asked for ${id18(opportunityIdOf(seen.get(i).salesforceUrl) || seen.get(i).salesforce?.id || '')}, no row came back` }))));
      sfTrail((Array.isArray(b.lines) ? b.lines : []).slice(0, 500).map((l) => ({ level: ['info', 'warn', 'error'].includes(l?.level) ? l.level : 'info', text: `${user.name}: ${text(l?.text, 2000)}`, at: /^\d{4}-\d{2}-\d{2}T/.test(l?.at ?? '') ? String(l.at).slice(0, 24) : undefined })));
      return send(res, 200, { ok: true });
    }
    if (route === 'DELETE /salesforce/log') {
      if (user.role !== 'admin') throw fail(403, 'Only an Admin clears the Salesforce log.');
      db.write('sflog', []);
      audit.record(user, 'salesforce', 'Cleared the Salesforce log');
      return send(res, 200, { ok: true });
    }
    if (route === 'GET /salesforce/imports') {
      const mine = new Set(opps.visible(user).map((o) => o.id));
      const list = db.read('sfimports', []).map((x) => ({ ...x, matched: x.matched.filter((m) => mine.has(m.id)), unmatched: can(user, 'settings.manage') || x.by === user.name ? x.unmatched : [] }));
      return send(res, 200, { imports: list, mailbox: can(user, 'settings.manage') ? sfMailbox.last : undefined });
    }
    if (route === 'GET /salesforce/settings') {
      need(user, 'settings.manage');
      const s2 = sfSettings();
      const mb = s2.mailbox ?? {};
      return send(res, 200, { logStages: s2.logStages, logResults: s2.logResults, mailbox: { enabled: Boolean(mb.enabled), host: mb.host ?? '', port: mb.port ?? 993, secure: mb.secure !== false, user: mb.user ?? '', hasPassword: Boolean(mb.pass), folder: mb.folder ?? 'INBOX', senders: mb.senders ?? 'salesforce.com', everyMinutes: mb.everyMinutes ?? 30 }, last: sfMailbox.last, sender: mailer.settings.from || '', publicUrl: process.env.CC_PUBLIC_URL || '' });
    }
    if (route === 'PUT /salesforce/settings') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const all = fullSettings();
      const before = all.salesforce ?? {};
      const mb = before.mailbox ?? {};
      const nb = b.mailbox ?? {};
      const host = text(nb.host ?? mb.host ?? '', 200);
      if (host && !/^[a-z0-9.-]+$/i.test(host)) throw fail(400, 'The mailbox host is a name like outlook.office365.com.');
      all.salesforce = {
        logStages: 'logStages' in b ? Boolean(b.logStages) : before.logStages ?? true,
        logResults: 'logResults' in b ? Boolean(b.logResults) : before.logResults ?? true,
        mailbox: {
          enabled: 'enabled' in nb ? Boolean(nb.enabled) : Boolean(mb.enabled),
          host,
          port: Math.min(65535, Math.max(1, Math.trunc(Number(nb.port ?? mb.port)) || 993)),
          secure: 'secure' in nb ? Boolean(nb.secure) : mb.secure !== false,
          user: text(nb.user ?? mb.user ?? '', 200),
          pass: nb.pass ? db.seal(String(nb.pass)) : nb.clearPass ? '' : mb.pass ?? '',
          folder: text(nb.folder ?? mb.folder ?? 'INBOX', 200) || 'INBOX',
          senders: text(nb.senders ?? mb.senders ?? 'salesforce.com', 500),
          everyMinutes: Math.min(1440, Math.max(5, Math.trunc(Number(nb.everyMinutes ?? mb.everyMinutes)) || 30)),
        },
      };
      db.write('settings', all);
      audit.record(user, 'settings', 'Changed the Salesforce settings');
      return send(res, 200, { ok: true });
    }
    // The Salesforce API: what is set (never the secret), the last read, and changes (checked; the last good kept).
    const sfApiView = () => {
      const c = sfApiCfg();
      return { enabled: Boolean(c.enabled), instanceUrl: c.instanceUrl ?? '', clientId: c.clientId ?? '', hasSecret: Boolean(c.clientSecret), everyMinutes: c.everyMinutes ?? 60, testedAt: c.testedAt ?? null, ready: sfApi.ready, state: sfApiState() };
    };
    if (route === 'GET /salesforce/api') {
      need(user, 'settings.manage');
      return send(res, 200, sfApiView());
    }
    if (route === 'PUT /salesforce/api') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const all = fullSettings();
      const before = all.sfApi ?? {};
      const instanceUrl = 'instanceUrl' in b ? sfInstanceOf(b.instanceUrl) : before.instanceUrl ?? '';
      const clientId = 'clientId' in b ? text(b.clientId, 300).replace(/\s+/g, '') : before.clientId ?? '';
      const next = {
        enabled: 'enabled' in b ? Boolean(b.enabled) : Boolean(before.enabled),
        instanceUrl,
        clientId,
        // A new address or app never keeps the old secret.
        clientSecret: b.clientSecret ? db.seal(String(b.clientSecret).trim()) : b.clearSecret || instanceUrl !== before.instanceUrl || clientId !== before.clientId ? '' : before.clientSecret ?? '',
        everyMinutes: Math.min(1440, Math.max(15, Math.trunc(Number(b.everyMinutes ?? before.everyMinutes)) || 60)),
        testedAt: before.testedAt ?? null,
      };
      const signIn = next.instanceUrl !== before.instanceUrl || next.clientId !== before.clientId || next.clientSecret !== before.clientSecret;
      all.sfApi = next;
      db.write('settings', all);
      sfApi.forget();
      audit.record(user, 'settings', `Changed the Salesforce API settings${next.enabled !== Boolean(before.enabled) ? (next.enabled ? ' (turned on)' : ' (turned off)') : ''}`);
      // New sign-in details are tried at once; if they do not work and others did, those are put back.
      let check = null;
      if (signIn && next.instanceUrl && next.clientId && next.clientSecret) {
        try {
          await sfApi.test(next);
          const now = fullSettings();
          now.sfApi = { ...now.sfApi, testedAt: new Date().toISOString() };
          now.sfApiLastGood = { ...now.sfApi };
          db.write('settings', now);
          check = { ok: true };
        } catch (error) {
          const good = fullSettings().sfApiLastGood;
          if (good) {
            const now = fullSettings();
            now.sfApi = { ...good, enabled: next.enabled, everyMinutes: next.everyMinutes };
            db.write('settings', now);
            sfApi.forget();
            audit.record(user, 'settings', 'The new Salesforce API sign-in did not work: the last working one was put back');
          }
          check = { ok: false, restored: Boolean(good), error: scrubText(error.message) };
        }
      }
      return send(res, 200, { ...sfApiView(), check });
    }
    if (route === 'POST /salesforce/api/test') {
      need(user, 'settings.manage');
      try {
        await sfApi.test();
        const all = fullSettings();
        all.sfApi = { ...(all.sfApi ?? {}), testedAt: new Date().toISOString() };
        all.sfApiLastGood = { ...all.sfApi };
        db.write('settings', all);
        audit.record(user, 'settings', 'Tested the Salesforce API sign-in: it works');
        return send(res, 200, { ok: true });
      } catch (error) {
        audit.record(user, 'settings', `Tested the Salesforce API sign-in: ${scrubText(error.message)}`);
        throw error;
      }
    }
    if (route === 'POST /salesforce/api/sync') {
      need(user, 'settings.manage');
      if (!sfApiCfg().instanceUrl || !sfApiCfg().clientSecret) throw fail(400, 'Set up the Salesforce API first.');
      return send(res, 200, await sfApiSync(user, 'Sync now'));
    }
    if (route === 'POST /salesforce/mailbox/test') {
      need(user, 'settings.manage');
      try {
        return send(res, 200, await sfMailbox.test());
      } catch (error) {
        throw fail(error.status ?? 502, error.status ? error.message : `Could not open the mailbox: ${scrubText(String(error.responseText ?? error.message))}`);
      }
    }
    if (route === 'POST /salesforce/mailbox/run') {
      need(user, 'settings.manage');
      const r = await sfMailbox.run();
      audit.record(user, 'salesforce', `Read the report mailbox: ${r.imported?.length ?? 0} reports`);
      return send(res, 200, r);
    }
    if (route === 'PATCH /me') return send(res, 200, { user: users.update(user, user.id, await readBody(req)) });
    if (route === 'POST /me/password') {
      const b = await readBody(req);
      users.changePassword(user.id, b.current, b.next, cookie(req, 'cc_session'));
      return send(res, 200, { ok: true });
    }

    if (route === 'GET /notices') return send(res, 200, notices.list(user.id));
    if (route === 'POST /notices/read') {
      const b = await readBody(req);
      const n = notices.markRead(user.id, Array.isArray(b.ids) ? b.ids.map(String).slice(0, 200) : null);
      return send(res, 200, { changed: n, unread: notices.unread(user.id) });
    }
    if (route === 'GET /stream') {
      // A handful of tabs per person; a browser stuck reconnecting cannot use up the server.
      if ([...clients].filter((c) => c.userId === user.id).length >= 6) return send(res, 429, { error: 'Too many open Kendra tabs: close a few.' }, { 'Retry-After': '30' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`event: hello\ndata: ${JSON.stringify({ version: VERSION })}\n\n`);
      const client = { res, userId: user.id };
      clients.add(client);
      const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
      req.on('close', () => {
        clearInterval(ping);
        clients.delete(client);
      });
      return;
    }

    // People and teams
    // The account managers already on any opportunity (POV team, as Account manager), and those picked in the FTR
    // command center: offered wherever an account manager is chosen, so someone added once is there for the next.
    // Which of the Portfolio's opportunities this person may change in place: asked beside the Portfolio, whose list
    // is shared by everyone who sees the same POVs.
    if (route === 'GET /overview/editable') {
      const s = fullSettings();
      return send(res, 200, { ids: opps.visible(user).filter((o) => opps.canEdit(user, o, s)).map((o) => o.id) });
    }
    if (route === 'GET /account-managers') {
      const seen = new Map();
      const put = (p, from) => {
        const name = String(p?.name ?? '').trim().slice(0, 120);
        if (!name) return;
        const email = String(p?.email ?? '').trim().toLowerCase().slice(0, 200);
        const key = email || name.toLowerCase();
        const had = seen.get(key);
        if (had) {
          had.count += 1;
          if (!had.title && p.title) had.title = String(p.title).slice(0, 120);
          return;
        }
        seen.set(key, { name, email, title: String(p?.title ?? '').slice(0, 120), count: 1, from });
      };
      for (const o of opps.raw()) for (const p of o.stakeholders ?? []) if (p.side === 'internal' && AM_ROLES.includes(p.povRole)) put(p, 'kendra');
      for (const item of Object.values(db.read('ftrProjections', {}).items ?? {})) if (item?.accountManager) put(item.accountManager, 'ftr');
      const list = [...seen.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      return send(res, 200, { accountManagers: list });
    }
    if (route === 'GET /users') return send(res, 200, { users: [...users.visibleIds(user)].map((id) => users.get(id)).filter(Boolean), tree: users.tree(user) });
    if (route === 'POST /users') {
      need(user, 'users.manage');
      const added = users.add(user, await readBody(req));
      audit.record(user, 'people', `Added ${added.name} (${added.roleLabel})`, { id: added.id });
      return send(res, 201, { user: added });
    }
    if (route === 'PATCH /users/:id') {
      if (parts[1] !== user.id) need(user, 'users.manage');
      const b = await readBody(req);
      const changed = users.update(user, parts[1], b);
      const fields = Object.keys(b).filter((k) => k !== 'prefs');
      if (parts[1] !== user.id || fields.length) audit.record(user, 'people', `Changed ${changed.name}: ${fields.map((k) => (k === 'password' ? 'password reset' : k)).join(', ') || 'preferences'}`, { id: changed.id });
      return send(res, 200, { user: changed });
    }
    if (route === 'DELETE /users/:id') {
      need(user, 'users.manage');
      const gone = users.get(parts[1]);
      const heir = gone?.managerId ?? user.id;
      for (const o of opps.raw().filter((x) => x.ownerId === parts[1])) opps.mutate({ ...user, role: 'admin' }, o.id, fullSettings(), (opp) => {
        opp.ownerId = heir;
        (opp.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `Handed over from ${gone?.name ?? 'a removed person'}` });
      });
      const removed = users.remove(user, parts[1]);
      audit.record(user, 'people', `Removed ${removed.name}; their opportunities went to ${users.get(heir)?.name ?? 'their manager'}`, { id: removed.id });
      return send(res, 200, { user: removed });
    }

    // Settings
    if (route === 'GET /settings') return send(res, 200, { valueRates: orgRates(), valueDefaults: VALUE_DEFAULTS, settings: settings(), smtp: mailer.settings, roles: { matrix: fullSettings().roles ?? DEFAULT_MATRIX, permissions: PERMISSIONS, labels: Object.fromEntries(Object.entries(ROLES).map(([k, v]) => [k, v.label])) } });
    if (route === 'PUT /settings') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const all = fullSettings();
      if ('orgName' in b) all.orgName = text(b.orgName, 80) || DEFAULT_SETTINGS.orgName;
      if ('refreshMinutes' in b) all.refreshMinutes = Math.min(1440, Math.max(1, Math.trunc(Number(b.refreshMinutes)) || 10));
      if (THEMES.includes(b.defaultTheme)) all.defaultTheme = b.defaultTheme;
      if (['auto', 'light', 'dark'].includes(b.defaultMode)) all.defaultMode = b.defaultMode;
      if ('lookForAll' in b) all.lookForAll = Boolean(b.lookForAll);
      if ('weeklyDrafts' in b) all.weeklyDrafts = Boolean(b.weeklyDrafts);
      if (['outlook', 'gmail'].includes(b.mailApp)) all.mailApp = b.mailApp;
      if ('lateCases' in b) all.lateCases = Boolean(b.lateCases);
      if (['classic', 'team'].includes(b.reportStyle)) all.reportStyle = b.reportStyle;
      if ('salesRegions' in b) all.salesRegions = [...new Set((Array.isArray(b.salesRegions) ? b.salesRegions : String(b.salesRegions ?? '').split(',')).map((r) => text(r, 40)).filter(Boolean))].slice(0, 20);
      db.write('settings', all);
      audit.record(user, 'settings', `Changed organisation settings: ${Object.keys(b).join(', ')}`);
      monitor.setInterval(all.refreshMinutes);
      monitor.reschedule();
      return send(res, 200, { settings: settings() });
    }
    if (route === 'PUT /settings/smtp') {
      need(user, 'settings.manage');
      const smtp = mailer.save(await readBody(req));
      audit.record(user, 'settings', `Changed the email server (${smtp.host}:${smtp.port})`);
      // Checked straight away: settings that do not work never replace ones that did.
      const r = smtp.host ? await mailer.checkOrRevert() : { ok: true };
      if (r.restored) audit.record(user, 'settings', `The new email settings did not work (${scrubText(smtpHint(r.error))}); put back the last working ones (${r.to})`);
      return send(res, 200, { smtp: mailer.settings, verified: r.ok, restored: Boolean(r.restored), error: r.ok ? undefined : smtpHint(r.error) });
    }
    if (route === 'POST /settings/smtp/test') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const to = cleanEmail(b.to) || user.email;
      try {
        await mailer.test(to);
      } catch (error) {
        throw fail(400, smtpHint(error));
      }
      audit.record(user, 'settings', `Sent a test email to ${to}`);
      return send(res, 200, { ok: true, to });
    }
    if (route === 'PUT /settings/value') {
      need(user, 'settings.manage');
      const all = fullSettings();
      all.valueRates = cleanRates(await readBody(req));
      db.write('settings', all);
      audit.record(user, 'settings', 'Changed the value rates (minutes to triage and fix, hourly rate, credit price, currency)', { rates: all.valueRates });
      return send(res, 200, { rates: orgRates() });
    }
    if (route === 'PUT /settings/roles') {
      need(user, 'roles.manage');
      const b = await readBody(req);
      const matrix = {};
      for (const role of Object.keys(DEFAULT_MATRIX)) matrix[role] = (Array.isArray(b.matrix?.[role]) ? b.matrix[role] : []).filter((p) => PERMISSIONS[p]);
      const all = fullSettings();
      all.roles = matrix;
      all.rolesKnown = Object.keys(PERMISSIONS);
      db.write('settings', all);
      audit.record(user, 'settings', 'Changed what each role may do', { matrix });
      return send(res, 200, { matrix });
    }

    if (route === 'POST /settings/smtp/verify') {
      need(user, 'settings.manage');
      try {
        await mailer.verify();
      } catch (error) {
        throw fail(400, smtpHint(error));
      }
      return send(res, 200, { ok: true, smtp: mailer.settings });
    }
    if (route === 'GET /settings/signin') {
      need(user, 'settings.manage');
      return send(res, 200, { ...signinRules(), missing: mailReady(), publicUrl: publicUrl(), security: settings().security, joined: users.list().filter((u) => u.joined && !u.joined.reviewedAt && u.active !== false).length });
    }
    if (route === 'PUT /settings/signin') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const all = fullSettings();
      const prev = signinRules();
      const domains = 'domains' in b ? [...new Set(String(b.domains ?? '').split(/[\s,;]+/).map((x) => x.trim().toLowerCase().replace(/^@/, '')).filter((x) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x)))].slice(0, 10) : prev.join.domains;
      if ('domains' in b && !domains.length) throw fail(400, 'Give at least one email domain, such as checkmarx.com.');
      all.signin = { reset: ['everyone', 'not-admins', 'nobody'].includes(b.reset) ? b.reset : prev.reset, join: { enabled: 'joinEnabled' in b ? Boolean(b.joinEnabled) : prev.join.enabled, domains } };
      db.write('settings', all);
      audit.record(user, 'settings', `Sign-in: forgotten passwords by email for ${all.signin.reset}; joining by themselves ${all.signin.join.enabled ? `on (${domains.join(', ')})` : 'off'}`);
      return send(res, 200, signinRules());
    }
    if (route === 'GET /help') {
      const admin = users.can(user, 'settings.manage', fullSettings());
      return send(res, 200, { email: admin ? fullSettings().help?.email ?? '' : undefined, ready: Boolean(fullSettings().help?.email) && mailer.configured, requests: help.list({ userId: admin ? null : user.id }) });
    }
    if (route === 'PUT /settings/help') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const email = text(b.email, 254).toLowerCase();
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw fail(400, 'Give a valid email address, or leave it empty.');
      const all = fullSettings();
      all.help = { email };
      db.write('settings', all);
      audit.record(user, 'settings', email ? `Get help requests go to ${email}` : 'Get help requests are only kept (no address)');
      return send(res, 200, { email });
    }
    if (route === 'POST /help') {
      const row = help.add(user, await readBody(req));
      audit.record(user, 'help', `${row.kind === 'idea' ? 'Asked for an enhancement' : 'Raised a support case'}: ${row.subject}`);
      const to = fullSettings().help?.email;
      if (to && mailer.configured) {
        try {
          await mailer.send({ to: [to], subject: `[Kendra ${row.kind === 'idea' ? 'enhancement' : 'support'}] ${row.subject}`, body: `${row.details}\n\n— ${user.name} <${user.email}>, ${row.at}\nKendra ${VERSION}` }, { replyTo: user.email });
          help.mark(row.id, { mailed: new Date().toISOString() });
          return send(res, 200, { ...row, mailed: true });
        } catch (error) {
          help.mark(row.id, { error: String(error.message).slice(0, 200) });
          return send(res, 200, { ...row, mailed: false, error: 'It is kept here, but the email did not go: an Admin can see it on Get help.' });
        }
      }
      return send(res, 200, { ...row, mailed: false, error: to ? 'It is kept here; the email server is not set up yet.' : 'It is kept here: no address is set for requests yet (Settings → Get help).' });
    }
    if (route === 'PUT /settings/brand') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const cur = db.read('brand', {});
      const all = fullSettings();
      if ('orgName' in b) all.orgName = text(b.orgName, 80) || DEFAULT_SETTINGS.orgName;
      if ('tagline' in b) cur.tagline = text(b.tagline, 60);
      for (const k of ['logo', 'icon', 'deckLogo']) {
        if (b[k] === null) delete cur[k];
        else if (b[k]) {
          // The presentations' Checkmarx logo goes into PowerPoint: a PNG or JPEG picture.
          if (k === 'deckLogo' && !/^data:image\/(png|jpeg);/.test(b[k])) throw fail(400, 'For presentations, choose a PNG or JPEG picture.');
          cur[k] = imageFrom(b[k]);
        }
      }
      if (['auto', 'light', 'dark'].includes(b.defaultMode)) all.defaultMode = b.defaultMode;
      if (THEMES.includes(b.defaultTheme)) all.defaultTheme = b.defaultTheme;
      if ('lookForAll' in b) all.lookForAll = Boolean(b.lookForAll);
      db.write('brand', cur);
      db.write('settings', all);
      audit.record(user, 'settings', `Branding: ${Object.keys(b).join(', ')}`);
      return send(res, 200, { settings: settings() });
    }
    if (m === 'POST' && parts[0] === 'users' && parts[2] === 'approve') {
      need(user, 'users.manage');
      if (!users.isBelow(user, parts[1])) throw fail(403, 'You can only approve people in your team.');
      const u = users.approveJoined(parts[1], user.name);
      audit.record(user, 'people', `Approved ${u.name}, who joined by themselves`);
      return send(res, 200, { user: u });
    }
    // ——— HTTPS (Settings → HTTPS & network): how the server is reached, and the certificate it presents ———
    if (route === 'GET /settings/https') {
      need(user, 'settings.manage');
      const envCert = Boolean(process.env.TLS_CERT_FILE || process.env.TLS_PFX_FILE);
      let info = null;
      try {
        info = cert ? (cert.load().cert ? certificateInfo(cert.load().cert) : { subject: 'the .pfx certificate' }) : null;
      } catch {}
      return send(res, 200, { mode: cert ? 'https' : 'http', viewedOver: req.socket.encrypted ? 'https' : 'http', envCert, uploaded: fs.existsSync(path.join(dataDir, 'tls', 'uploaded.crt')), cert: info, publicUrl: process.env.CC_PUBLIC_URL || '', port: Number(process.env.PORT) || 4310 });
    }
    if (route === 'POST /settings/https/certificate' || route === 'DELETE /settings/https/certificate') {
      need(user, 'settings.manage');
      if (process.env.TLS_CERT_FILE || process.env.TLS_PFX_FILE) throw fail(409, 'This server takes its certificate from TLS_CERT_FILE / TLS_PFX_FILE: change those files instead.');
      let info = null;
      if (m === 'POST') info = saveUploaded(dataDir, await readBody(req));
      else removeUploaded(dataDir);
      // In use at once when this server does HTTPS itself; otherwise from its next start with HTTPS on.
      let live = false;
      if (cert && tlsServer) {
        const next = tlsOptions(dataDir);
        tlsServer.setSecureContext({ ...next.load(), minVersion: 'TLSv1.2' });
        Object.assign(cert, { load: next.load, files: next.files, selfSigned: next.selfSigned });
        live = true;
      }
      audit.record(user, 'settings', m === 'POST' ? `Put a certificate to use: ${info.subject}, until ${info.validTo.slice(0, 10)}` : 'Removed the uploaded certificate (back to the self-signed one)');
      return send(res, 200, { cert: info, live });
    }
    if (route === 'GET /settings/sso') {
      need(user, 'settings.manage');
      return send(res, 200, { ...sso.view(), leaders: leadersList(), publicUrl: process.env.CC_PUBLIC_URL || '' });
    }
    if (route === 'PUT /settings/sso') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const all = fullSettings();
      all.sso = mergeSso(all.sso ?? {}, b, { leaders: leadersList() });
      db.write('settings', all);
      audit.record(user, 'settings', `Single sign-on ${all.sso.enabled ? 'on' : 'off'} (changed: ${Object.keys(b).filter((k) => k !== 'idpCert').join(', ')}${b.idpCert ? ', certificate' : ''})`);
      return send(res, 200, { ...sso.view(), leaders: leadersList() });
    }
    if (route === 'GET /settings/link') {
      need(user, 'settings.manage');
      const l = linkSettings();
      return send(res, 200, { ftrTeams: ftrTeams(), salesRegions: settings().salesRegions ?? [], ftrUrl: l.ftrUrl, hasKey: Boolean(l.key), at: l.at, by: l.by, ready: linkReady(), here: process.env.CC_PUBLIC_URL || '', teams: l.teams, domains: l.domains, lastSync: l.lastSync, certPin: l.certPin ?? null, notLinked: notInDirectory(l.lastSync) });
    }
    // The FTR command center's own certificate (self-signed inside the network): seen, then trusted by its fingerprint.
    if (route === 'GET /settings/link/cert') {
      need(user, 'settings.manage');
      const l = linkSettings();
      if (!l.ftrUrl) throw fail(400, 'Give the FTR command center’s address first.');
      try {
        return send(res, 200, { cert: await peerCertificate(l.ftrUrl), pinned: l.certPin ?? null });
      } catch (error) {
        throw fail(502, `Could not reach ${l.ftrUrl}: ${scrubText(error.message)}`);
      }
    }
    if (route === 'POST /settings/link/cert') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const all = fullSettings();
      if (!all.link?.ftrUrl) throw fail(400, 'Give the FTR command center’s address first.');
      if (b.remove) {
        delete all.link.certPin;
        db.write('settings', all);
        audit.record(user, 'settings', 'Stopped trusting the FTR command center’s own certificate');
        return send(res, 200, { certPin: null });
      }
      // Trusted only as it is now: the one the Admin was shown.
      const now = await peerCertificate(all.link.ftrUrl).catch((e) => {
        throw fail(502, `Could not reach ${all.link.ftrUrl}: ${scrubText(e.message)}`);
      });
      if (now.fingerprint !== String(b.fingerprint ?? '')) throw fail(409, 'The FTR command center now presents another certificate than the one shown: look again before trusting it.');
      all.link.certPin = { fingerprint: now.fingerprint, subject: now.subject, validTo: now.validTo, at: new Date().toISOString(), by: user.name };
      db.write('settings', all);
      audit.record(user, 'settings', `Trusted the FTR command center’s certificate (${now.subject}, SHA-256 ${now.fingerprint.slice(0, 23)}…)`);
      syncTeams(user).catch(() => {});
      return send(res, 200, { certPin: all.link.certPin });
    }
    // Each team read from the FTR command center, with its leaders and the sales region it counts in.
    if (route === 'PUT /settings/link/team-region') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const dir = db.read('ftrDirectory', null);
      const team = dir?.teams?.find((t) => t.id === String(b.teamId ?? ''));
      if (!team) throw fail(404, 'That team is not among those read from the FTR command center: sync the teams first.');
      const region = text(b.region ?? '', 40);
      const all = fullSettings();
      if (region && !(all.salesRegions ?? DEFAULT_SETTINGS.salesRegions).includes(region)) throw fail(400, `“${region}” is not one of the sales regions (Settings → General).`);
      const before = all.teamRegions?.[team.id] ?? '';
      all.teamRegions = { ...(all.teamRegions ?? {}) };
      if (region) all.teamRegions[team.id] = region;
      else delete all.teamRegions[team.id];
      db.write('settings', all);
      const counts = users.syncDirectory(dir, { teamRegions: all.teamRegions });
      audit.record(user, 'settings', `Team “${team.name}” counts in the sales region: ${before || 'as in the FTR command center'} → ${region || 'as in the FTR command center'} (${counts.updated} people changed)`);
      return send(res, 200, { teams: ftrTeams(), updated: counts.updated });
    }
    if (route === 'POST /settings/link/sync') {
      need(user, 'settings.manage');
      return send(res, 200, { lastSync: await syncTeams(user) });
    }
    if (route === 'PUT /settings/link') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const all = fullSettings();
      const prev = all.link ?? {};
      const ftrUrl = 'ftrUrl' in b ? cleanPartnerUrl(b.ftrUrl) : prev.ftrUrl ?? '';
      let shown = null;
      let key = prev.key ?? '';
      if (b.remove) key = '';
      else if (b.newKey) {
        shown = newLinkKey();
        key = db.seal(shown);
      } else if (b.key) {
        const k = String(b.key).trim();
        if (!/^[A-Za-z0-9_-]{32,128}$/.test(k)) throw fail(400, 'The shared key is the 43 letters and digits the other app shows when it makes one.');
        key = db.seal(k);
      }
      const domains = 'domains' in b ? [...new Set(String(Array.isArray(b.domains) ? b.domains.join(',') : b.domains ?? '').split(/[\s,;]+/).map((x) => x.trim().toLowerCase().replace(/^@/, '')).filter((x) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x)))].slice(0, 10) : prev.domains;
      all.link = b.remove ? null : { ...prev, ftrUrl, key, at: new Date().toISOString(), by: user.name, teams: 'teams' in b ? Boolean(b.teams) : prev.teams !== false, domains, certPin: ftrUrl === prev.ftrUrl ? prev.certPin : undefined };
      db.write('settings', all);
      audit.record(user, 'settings', b.remove ? 'Unlinked the FTR Credits Command Center' : `Linked the FTR Credits Command Center at ${ftrUrl}${shown ? ' (new shared key)' : b.key ? ' (key pasted)' : ''}`);
      return send(res, 200, { ftrUrl, hasKey: Boolean(key), ready: Boolean(ftrUrl && key), key: shown });
    }
    if (route === 'PUT /settings/security') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const all = fullSettings();
      const hours = Math.trunc(Number(b.sessionHours));
      const attempts = Math.trunc(Number(b.maxAttempts));
      all.security = { sessionHours: hours >= 1 && hours <= 168 ? hours : 12, maxAttempts: attempts >= 3 && attempts <= 100 ? attempts : 10 };
      db.write('settings', all);
      users.sessionMs = all.security.sessionHours * 3600e3;
      audit.record(user, 'settings', `Sign-ins last ${all.security.sessionHours} h; ${all.security.maxAttempts} attempts per 15 min`);
      return send(res, 200, { security: all.security });
    }

    // Network & proxy, trusted certificates
    if (route === 'GET /settings/network') {
      need(user, 'settings.manage');
      const n = fullSettings().network ?? {};
      return send(res, 200, { network: { proxy: n.proxy ?? '', proxyUser: n.proxyUser ?? '', hasProxyPass: Boolean(n.proxyPass), noProxy: n.noProxy ?? '', active: Boolean(process.env.HTTPS_PROXY) }, allowlist: allowlist(), certs: certList(), launched: updater.launched, restartNeeded: restartNeeded() });
    }
    // ——— SharePoint (Microsoft Graph app registration) ———
    if (route === 'GET /settings/sharepoint') {
      need(user, 'settings.manage');
      const c = db.read('settings', {}).sharepoint ?? {};
      return send(res, 200, { tenantId: c.tenantId ?? '', clientId: c.clientId ?? '', folder: c.folder ?? 'POV/{customer}', hasSecret: Boolean(c.clientSecret) });
    }
    if (route === 'PUT /settings/sharepoint') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const all = db.read('settings', {});
      const prev = all.sharepoint ?? {};
      const guid = (v) => (/^[0-9a-f-]{36}$/i.test(String(v ?? '').trim()) ? String(v).trim() : '');
      all.sharepoint = b.remove ? null : { tenantId: guid(b.tenantId) || text(b.tenantId, 120), clientId: guid(b.clientId), folder: text(b.folder, 200) || 'POV/{customer}', clientSecret: b.clientSecret ? db.seal(String(b.clientSecret).slice(0, 400)) : prev.clientSecret ?? '' };
      db.write('settings', all);
      audit.record(user, 'settings', b.remove ? 'Removed the SharePoint connection' : 'Saved the SharePoint connection');
      return send(res, 200, { ok: true });
    }
    // ——— POV emails from each SE's own Microsoft 365 mailbox (through the Microsoft app) ———
    if (route === 'GET /settings/mail-own') {
      need(user, 'settings.manage');
      return send(res, 200, { ...mailOwn(), appReady: Boolean(spConfig()?.clientSecret) });
    }
    if (route === 'PUT /settings/mail-own') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const all = db.read('settings', {});
      all.mailOwn = { enabled: Boolean(b.enabled), domains: String(b.domains ?? '').toLowerCase().split(/[\s,;]+/).map((d) => d.replace(/^@/, '').trim()).filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)).slice(0, 20) };
      db.write('settings', all);
      audit.record(user, 'settings', `${all.mailOwn.enabled ? 'Turned on' : 'Turned off'} POV emails from the SEs’ own Microsoft 365 mailboxes`);
      return send(res, 200, mailOwn());
    }
    if (route === 'POST /settings/mail-own/test') {
      need(user, 'settings.manage');
      if (!sendsOwn(user)) throw fail(400, `Turn it on, and use an address of ${mailOwn().domains.join(', ') || 'an allowed domain'}: yours is ${user.email}.`);
      await sharepoint.sendMail(spConfig(), user.email, { to: [user.email], subject: 'Kendra: a test from your own mailbox', body: 'This email was sent by Kendra from your Microsoft 365 mailbox. POV emails from Kendra now go out this way, and are kept in your Sent Items.' });
      return send(res, 200, { to: user.email });
    }
    if (route === 'POST /settings/sharepoint/test') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      return send(res, 200, await sharepoint.test(spConfig(), text(b.siteUrl, 500)));
    }
    if (route === 'PUT /settings/network') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const all = fullSettings();
      const before = all.network ?? {};
      let proxy = text(b.proxy, 500);
      if (proxy) {
        try {
          const u = new URL(proxy);
          if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) throw new Error();
          proxy = `${u.protocol}//${u.host}`;
        } catch {
          throw fail(400, 'The proxy is an address such as http://proxy.company.com:8080 (the user name and password go in their own fields).');
        }
      }
      all.network = { proxy, proxyUser: text(b.proxyUser, 200), proxyPass: b.proxyPass ? db.seal(b.proxyPass) : b.proxyUser && before.proxyUser === b.proxyUser ? before.proxyPass ?? '' : '', noProxy: text(b.noProxy, 1000) };
      db.write('settings', all);
      audit.record(user, 'settings', proxy ? `Set the company proxy to ${proxy}` : 'Removed the company proxy');
      if (b.restart && updater.launched) restartServer(user, 'network settings');
      return send(res, 200, { ok: true, restarting: Boolean(b.restart && updater.launched) });
    }
    if (route === 'POST /settings/certs') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const pems = String(b.pem ?? '').match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [];
      if (!pems.length) throw fail(400, 'That is not a certificate: paste or upload a PEM file (-----BEGIN CERTIFICATE-----).');
      const list = readCerts();
      let added = 0;
      for (const pem of pems.slice(0, 50)) {
        let cert;
        try {
          cert = new X509Certificate(pem);
        } catch {
          throw fail(400, 'One of those certificates cannot be read.');
        }
        if (list.some((c) => c.fingerprint === cert.fingerprint256)) continue;
        list.push({ fingerprint: cert.fingerprint256, subject: cert.subject.replace(/\n/g, ', '), issuer: cert.issuer.replace(/\n/g, ', '), validTo: cert.validTo, ca: cert.ca, pem: cert.toString(), addedBy: user.name, addedAt: new Date().toISOString() });
        added += 1;
      }
      writeCerts(list);
      audit.record(user, 'settings', `Trusted ${added} certificate${added === 1 ? '' : 's'}`);
      return send(res, 200, { certs: certList(), added, restartNeeded: restartNeeded() });
    }
    if (m === 'DELETE' && parts[0] === 'settings' && parts[1] === 'certs' && parts[2]) {
      need(user, 'settings.manage');
      const fp = decodeURIComponent(parts[2]);
      writeCerts(readCerts().filter((c) => c.fingerprint !== fp));
      audit.record(user, 'settings', `Stopped trusting certificate ${fp.slice(0, 23)}…`);
      return send(res, 200, { certs: certList(), restartNeeded: restartNeeded() });
    }

    // Update & recovery
    if (route === 'GET /updates') {
      need(user, 'settings.manage');
      return send(res, 200, updater.status());
    }
    if (route === 'POST /updates/check') {
      need(user, 'settings.manage');
      try {
        return send(res, 200, await updater.check());
      } catch (error) {
        throw fail(502, `Could not read the published releases: ${scrubText(error.message)}`);
      }
    }
    if (route === 'POST /updates/install') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const r = await updater.install(text(b.version, 40) || undefined, { by: user.name });
      audit.record(user, 'system', `Installed version ${r.version}; restarting into it`);
      return send(res, 202, r);
    }
    if (route === 'POST /updates/dismiss-failure') {
      need(user, 'settings.manage');
      const v = updater.dismissFailure();
      audit.record(user, 'system', `Dismissed the notice that ${v ?? 'a version'} did not start`);
      return send(res, 200, updater.status());
    }
    if (route === 'POST /updates/rollback') {
      need(user, 'settings.manage');
      const r = updater.rollback({ by: user.name });
      audit.record(user, 'system', `Went back to ${r.version}`);
      return send(res, 202, r);
    }
    if (route === 'PUT /updates/auto') {
      need(user, 'settings.manage');
      const a = updater.setAuto(await readBody(req));
      audit.record(user, 'system', a.enabled ? `Auto-update on: checks every ${a.everyMinutes} minutes, installs as soon as a release is found` : 'Turned off auto-update');
      if (a.stage !== undefined) audit.record(user, 'system', `This installation is marked ${a.stage || 'unmarked'}`);
      return send(res, 200, updater.status());
    }
    if (route === 'POST /system/restart') {
      need(user, 'settings.manage');
      restartServer(user, 'from Settings');
      return send(res, 202, { restarting: true });
    }
    // Everything needed to see what went wrong, in one file (no secrets: keys, passwords and tokens are never in it).
    if (route === 'GET /system/report') {
      need(user, 'settings.manage');
      const u = updater.status();
      let disk = null;
      try {
        const st = fs.statfsSync(dataDir);
        disk = { freeMb: Math.round((st.bavail * st.bsize) / 1048576), totalMb: Math.round((st.blocks * st.bsize) / 1048576) };
      } catch {}
      const report = {
        generatedAt: new Date().toISOString(),
        version: VERSION,
        node: process.versions.node,
        uptimeMinutes: Math.round(process.uptime() / 60),
        memoryMb: Math.round(process.memoryUsage().rss / 1048576),
        launched: updater.launched,
        disk,
        signedIn: users.sessionCount,
        checks: healthNow(),
        log: errorLog.tail(80),
        versions: { active: u.active ?? null, previous: u.previous ?? null, lastFailure: u.lastFailure ?? null, history: u.history ?? [] },
        corrections: watchdog.corrections,
        repairs: db.repairs,
        recentErrors,
        reading: monitor.load(),
        backups: backupStore.list().slice(0, 10).map(({ name, at, label, verified, bytes }) => ({ name, at, label, verified, bytes })),
        key: { source: db.vault.source, fingerprint: db.vault.fingerprint },
      };
      audit.record(user, 'system', 'Downloaded the troubleshooting report');
      return file(res, `meridian-report-${new Date().toISOString().slice(0, 16).replace(/:/g, '-')}.json`, 'application/json', JSON.stringify(report, null, 2));
    }
    if (route === 'GET /system/health') {
      need(user, 'settings.manage');
      await trailCheck.show('changes');
      return send(res, 200, { checks: healthNow(), corrections: watchdog.corrections, repairs: db.repairs, backups: backupStore.list(), offsite: backupStore.offsite, key: { source: db.vault.source, fingerprint: db.vault.fingerprint }, launched: updater.launched });
    }
    if (route === 'GET /system/slow') {
      need(user, 'settings.manage');
      const day = stallsSince(Date.now() - 86_400_000);
      return send(res, 200, { text: slowSpotsText(), count: day.list.filter((x) => x.ms > 2000).length, longestMs: day.list[0]?.ms ?? 0 });
    }
    if (route === 'POST /system/drill') {
      need(user, 'settings.manage');
      const r = runDrill();
      audit.record(user, 'system', `Ran the restore drill: ${r.message}`);
      return send(res, 200, r);
    }
    if (route === 'POST /system/backup') {
      need(user, 'settings.manage');
      const name = backupStore.take('manual', { version: VERSION });
      audit.record(user, 'system', `Took a backup (${name})`);
      return send(res, 200, { backup: name, backups: backupStore.list() });
    }
    if (m === 'POST' && parts[0] === 'system' && parts[1] === 'backups' && parts[2] && parts[3] === 'verify') {
      need(user, 'settings.manage');
      return send(res, 200, backupStore.verify(parts[2]));
    }
    if (route === 'POST /system/restore') {
      need(user, 'settings.manage');
      if (!updater.launched) throw fail(409, 'Restoring needs the launcher (npm start or the container image), which restarts the server with the restored records.');
      const b = await readBody(req);
      const r = backupStore.restore(text(b.name, 200), { version: VERSION, staged: true });
      audit.record(user, 'system', `Restored the backup ${r.restored} (the data before it is in ${r.undo})`);
      gracefulExit(RESTART_CODE, 'restore');
      return send(res, 202, { ...r, restarting: true });
    }
    if (route === 'GET /system/backup/download') {
      need(user, 'settings.manage');
      audit.record(user, 'system', 'Downloaded a backup of the data');
      res.writeHead(200, { 'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="meridian-backup-${new Date().toISOString().slice(0, 10)}.tar.gz"`, 'Cache-Control': 'no-store' });
      // Encrypted records only: never the key, the snapshots (read again from Checkmarx One) or temporary copies.
      const tar = spawn('tar', ['-czf', '-', '--exclude=./app', '--exclude=./backups', '--exclude=./snapshots', '--exclude=./secret.key', '--exclude=*.prev', '--exclude=*.tmp', '--exclude=*.damaged-*', '-C', dataDir, '.']);
      tar.stdout.pipe(res);
      tar.on('error', () => res.end());
      return;
    }
    if (route === 'GET /system/backup/pull') {
      need(user, 'settings.manage');
      const cfg = db.read('backupPull', null);
      return send(res, 200, { set: Boolean(cfg?.hash), at: cfg?.at ?? null, by: cfg?.by ?? '', last: cfg?.last ?? null, https: Boolean(cert), selfSigned: Boolean(cert?.selfSigned), pin: cert?.selfSigned ? ownKeyPin() : '' });
    }
    if (route === 'POST /system/backup/pull') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      if (b.remove) {
        db.write('backupPull', null);
        audit.record(user, 'system', 'Turned off copying the backups to another machine (its key no longer works)');
        return send(res, 200, { set: false });
      }
      const token = randomBytes(32).toString('base64url');
      const prev = db.read('backupPull', null);
      db.write('backupPull', { hash: tokenHash(token).toString('hex'), at: new Date().toISOString(), by: user.name, last: prev?.last ?? null });
      audit.record(user, 'system', prev?.hash ? 'Made a new key for copying the backups to another machine (the old one stops working)' : 'Turned on copying the backups to another machine');
      return send(res, 200, { set: true, token, pin: cert?.selfSigned ? ownKeyPin() : '', origin: publicUrl() || seenOrigin || '' });
    }
    if (route === 'GET /system/integrity') {
      need(user, 'settings.manage');
      return send(res, 200, { integrity: url.searchParams.get('now') ? checkIntegrity() : integrity });
    }
    if (route === 'GET /system/about') {
      return send(res, 200, { version: VERSION, node: process.version, repo: updater.status().repo, licence: 'Internal use', startedAt: STARTED_AT, launched: updater.launched, dataDir: can(user, 'settings.manage') ? dataDir : undefined, backups: can(user, 'settings.manage') ? backupStore.list().slice(0, 10).map((x) => x.name) : undefined, audit: can(user, 'settings.manage') ? await trailCheck.show('changes') : undefined });
    }
    // ——— The audit trail: Admins see everything; VPs and leaders what they and the people below them did ———
    if (route === 'GET /audit' || route === 'GET /audit/export') {
      need(user, 'audit.view');
      const q = url.searchParams;
      const stream = q.get('kind') === 'access' ? 'access' : 'changes';
      const visible = user.role === 'admin' ? null : users.visibleIds(user);
      const words = String(q.get('q') ?? '').toLowerCase().trim();
      const who = q.get('who') ?? '';
      const oppId = q.get('opp') ?? '';
      const writes = q.get('writes') === '1';
      const errors = q.get('errors') === '1';
      const type = q.get('type') ?? '';
      const match = (r) => {
        if (type === 'data' && r.type !== 'data') return false;
        if (type === 'actions' && r.type === 'data') return false;
        if (visible && !(r.by && visible.has(r.by)) && !(r.opp && opps.canView(user, opps.get(r.opp) ?? null))) return false;
        if (who && r.by !== who) return false;
        if (oppId && r.opp !== oppId) return false;
        if (writes && r.method === 'GET') return false;
        if (errors && !(r.status >= 400)) return false;
        return !words || [r.byName, r.what, r.type, r.path, r.customer, r.ip, r.ua, r.detail?.changes ? JSON.stringify(r.detail.changes).slice(0, 4000) : ''].join(' ').toLowerCase().includes(words);
      };
      const from = /^\d{4}-\d{2}-\d{2}$/.test(q.get('from') ?? '') ? q.get('from') : '';
      const to = /^\d{4}-\d{2}-\d{2}$/.test(q.get('to') ?? '') ? q.get('to') : '';
      if (route === 'GET /audit/export') {
        const nameOf = (id) => users.get(id)?.name ?? opps.get(id)?.customer ?? '';
        const records = stream === 'access' ? (await trail.search(stream, { match, from, to, limit: 50_000 })).records : auditMerged((await trail.search(stream, { match, from, to, limit: 50_000 })).records, { nameOf }).map((r) => ({ ...r, what: [r.headline, ...r.lines.map((l) => `${l.field}: ${l.before} → ${l.after}`)].join(' | ') }));
        audit.record(user, 'audit', `Exported ${records.length} ${stream === 'access' ? 'requests' : 'changes'} from the audit trail`);
        const cols = stream === 'access' ? ['seq', 'at', 'byName', 'role', 'ip', 'ua', 'method', 'path', 'status', 'ms', 'customer', 'hash'] : ['seq', 'at', 'byName', 'role', 'type', 'what', 'customer', 'hash'];
        const cell = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`;
        const csv = [cols.join(','), ...records.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
        return file(res, `meridian-audit-${stream}-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv; charset=utf-8', csv);
      }
      const before = Number(q.get('before')) || Infinity;
      const page = await trail.search(stream, { match, before, from, to, limit: Math.min(200, Number(q.get('limit')) || 100) });
      const chain = await trailCheck.show(stream);
      const nameOf = (id) => users.get(id)?.name ?? opps.get(id)?.customer ?? '';
      const records = stream === 'access' ? page.records : type ? page.records.map((r) => ({ ...r, ...auditReadable(r, { nameOf }) })).filter((r) => !r.empty) : auditMerged(page.records, { nameOf });
      return send(res, 200, { kind: stream, records, next: page.next, chain, keepDays: stream === 'access' ? trail.accessDays : null, people: user.role === 'admin' ? state_people() : state_people(visible) });
    }

    // Capability catalogue
    // ——— The SEAL library: business goals, capabilities, value messages, value map, use cases ———
    if (route === 'GET /library') {
      const d = library.data;
      return send(res, 200, { summary: library.summary(), canManage: can(user, 'catalog.manage'), goals: d?.goals ?? [], values: d?.values ?? [], useCases: (d?.useCases ?? []).map((u) => ({ id: u.id, title: u.title, definition: u.definition, winThemes: u.winThemes })), capabilities: (d?.capabilities ?? []).map((c) => ({ id: c.id, title: c.title, category: c.category, what: c.what, metrics: c.metrics, catalogId: c.catalogId })) });
    }
    if (route === 'POST /library/import') {
      need(user, 'catalog.manage');
      const body = JSON.parse((await readRaw(req, 8 * 1048576)).toString('utf8'));
      const files = (Array.isArray(body.files) ? body.files : []).slice(0, 10).map((f) => ({ name: text(f.name, 200), text: String(f.text ?? '') }));
      const taken = library.import(files, user);
      audit.record(user, 'catalog', `Imported the SEAL library: ${taken.map((t) => `${t.title} (${t.entries})`).join(', ')}`);
      return send(res, 200, { taken, summary: library.summary() });
    }
    if (route === 'DELETE /library') {
      need(user, 'catalog.manage');
      library.remove();
      audit.record(user, 'catalog', 'Removed the SEAL library');
      return send(res, 200, { summary: null });
    }
    if (route === 'GET /library/talk') {
      const ids = String(url.searchParams.get('goals') ?? '').split(',').filter(Boolean).slice(0, 12);
      return send(res, 200, { talk: library.talkTrack(ids) });
    }

    // ——— The success criteria bank ———
    if (route === 'GET /bank') return send(res, 200, { ...bank.info(), canManage: can(user, 'catalog.manage'), canEdit: user.role === 'admin' });
    if (route === 'POST /bank/import') {
      need(user, 'catalog.manage');
      const buf = await readRaw(req, 5 * 1048576);
      let rows;
      const head = buf.subarray(0, 1).toString();
      if (head === '[' || head === '{') {
        const j = JSON.parse(buf.toString('utf8'));
        rows = Array.isArray(j) ? j : j.entries ?? j.rows ?? [];
      } else {
        const table = await readTable(buf, { name: text(decodeURIComponent(req.headers['x-file-name'] ?? ''), 200), type: String(req.headers['content-type'] ?? '') });
        const [header, ...body] = table;
        rows = body.map((r) => Object.fromEntries((header ?? []).map((h, i) => [h, r[i] ?? ''])));
      }
      const r = bank.import(rows, user);
      audit.record(user, 'catalog', `Imported the success criteria bank: ${r.taken} criteria, ${r.goals} business goals`);
      return send(res, 200, { ...r, ...bank.info() });
    }
    // Editing the bank, goal by goal and criterion by criterion: Admins only.
    if (parts[0] === 'bank' && (parts[1] === 'goals' || parts[1] === 'entries') && ['POST', 'PUT', 'DELETE'].includes(m)) {
      if (user.role !== 'admin') throw fail(403, 'Only Admins edit the success criteria bank.');
      const id = parts[2] ? decodeURIComponent(parts[2]) : '';
      const goals = parts[1] === 'goals';
      if (m === 'DELETE') {
        if (goals) bank.removeGoal(user, id);
        else bank.removeEntry(user, id);
        audit.record(user, 'catalog', `Removed a ${goals ? 'business goal' : 'success criterion'} from the bank`);
      } else {
        const b = await readBody(req);
        const saved = goals ? bank.saveGoal(user, id, b) : bank.saveEntry(user, id, b);
        audit.record(user, 'catalog', `${id ? 'Changed' : 'Added'} the ${goals ? 'business goal' : 'success criterion'} “${saved.title}” in the bank`);
      }
      return send(res, 200, { ...bank.info(), canManage: can(user, 'catalog.manage'), canEdit: true });
    }
    if (route === 'POST /bank/reset') {
      need(user, 'catalog.manage');
      bank.reset();
      audit.record(user, 'catalog', 'Went back to the built-in success criteria bank');
      return send(res, 200, bank.info());
    }

    // An APMA report read without keeping it, for the new-opportunity wizard.
    if (route === 'POST /apma/read') {
      const a = readApma(await readRaw(req, 25 * 1048576));
      const customer = text(decodeURIComponent(req.headers['x-customer'] ?? ''), 160);
      return send(res, 200, { apma: { ...cleanApma(a), found: a.found }, otherCustomer: forAnotherCustomer(a, customer) });
    }
    // ——— Presentation templates ———
    if (route === 'GET /deck-templates') {
      const mine = db.read('deckDefaults', { org: null, teams: {} });
      return send(res, 200, { templates: deckTemplates.list(user), slides: SLIDES, defaultLayout: DEFAULT_LAYOUT, canManage: can(user, 'templates.manage'), canSetOrg: can(user, 'settings.manage'), orgDefault: mine.org, myTeamDefault: mine.teams?.[user.id] ?? null });
    }
    if (route === 'POST /deck-templates') {
      need(user, 'templates.manage');
      const t = deckTemplates.create(user, await readBody(req));
      audit.record(user, 'templates', `Made the presentation template “${t.name}”`);
      return send(res, 201, { template: t });
    }
    if (parts[0] === 'deck-templates' && parts[1] && !['default'].includes(parts[1])) {
      const id = parts[1];
      if (!parts[2] && m === 'PUT') {
        need(user, 'templates.manage');
        const t = deckTemplates.update(user, id, await readBody(req));
        audit.record(user, 'templates', `Changed the presentation template “${t.name}”`);
        return send(res, 200, { template: t });
      }
      if (!parts[2] && m === 'DELETE') {
        need(user, 'templates.manage');
        const t = deckTemplates.remove(user, id);
        audit.record(user, 'templates', `Removed the presentation template “${t.name}”`);
        return send(res, 200, { ok: true });
      }
      if (parts[2] === 'design' && m === 'POST') {
        need(user, 'templates.manage');
        const buf = await readRaw(req, 60 * 1048576);
        const found = await checkTemplate(buf);
        if (!found) throw fail(400, 'That is not a PowerPoint file (.pptx).');
        const tpl = deckTemplates.get(id);
        if (!deckTemplates.canEdit(user, tpl)) throw fail(403, 'Only its maker, a manager above them or an Admin may change this template.');
        db.vault.writeFile(deckTemplates.fileOf(id), buf, { keepPrevious: false });
        const t = deckTemplates.setDesign(user, id, { ...found, found: await analyzeTemplate(buf).catch(() => null), name: text(decodeURIComponent(req.headers['x-file-name'] ?? 'design.pptx'), 200), at: new Date().toISOString(), by: user.name });
        audit.record(user, 'templates', `Uploaded the design of the presentation template “${t.name}”`);
        return send(res, 200, { template: t });
      }
      if (parts[2] === 'design' && m === 'DELETE') {
        need(user, 'templates.manage');
        const tpl = deckTemplates.get(id);
        if (!deckTemplates.canEdit(user, tpl)) throw fail(403, 'Only its maker, a manager above them or an Admin may change this template.');
        fs.rmSync(deckTemplates.fileOf(id), { force: true });
        return send(res, 200, { template: deckTemplates.setDesign(user, id, null) });
      }
    }
    // ——— The presentation designer (Settings → Presentation templates): previews of each slide, both designs ———
    if (parts[0] === 'deck-templates' && parts[1] === 'preview' && parts[2] && parts[3] && m === 'GET') {
      need(user, 'templates.manage');
      const f = path.join(PREVIEWS, String(parts[2]).replace(/[^a-f0-9]/g, ''), String(parts[3]).replace(/[^\w.-]/g, ''));
      if (!/\.png$/.test(f) || !fs.existsSync(f)) return send(res, 404, { error: 'Not found.' });
      return send(res, 200, fs.readFileSync(f), { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=86400' });
    }
    if (parts[0] === 'deck-templates' && parts[1] && parts[2] === 'designer' && m === 'GET') {
      need(user, 'templates.manage');
      const tpl = deckTemplates.get(parts[1]);
      if (!tpl) throw fail(404, 'No such template.');
      const file = designFileOf(tpl);
      const found = file ? await analyzeTemplate(file) : null;
      return send(res, 200, { template: { ...tpl, variants: cleanVariants(tpl.variants), canEdit: deckTemplates.canEdit(user, tpl) }, found, slides: SLIDES, variants: SLIDE_VARIANTS, defaultVariants: DEFAULT_VARIANTS, canPreview: await canPreview(), previewProblem: previewProblem() });
    }
    if (parts[0] === 'deck-templates' && parts[1] && (parts[2] === 'preview' || parts[2] === 'demo') && m === 'POST') {
      need(user, 'templates.manage');
      const tpl = deckTemplates.get(parts[1]);
      if (!tpl) throw fail(404, 'No such template.');
      const b = await readBody(req);
      const deck = b.deck === 'results' ? 'results' : 'wip';
      // What is on screen in the designer (saved or not): its order, designs and titles.
      const layout = cleanLayout(b.layout ?? tpl.layout);
      const variants = b.allVariants === 'template' || b.allVariants === 'kendra' ? Object.fromEntries(Object.keys(SLIDE_VARIANTS).map((k) => [k, b.allVariants])) : cleanVariants(b.variants ?? tpl.variants);
      const texts = { ...(tpl.texts ?? {}), titles: cleanTitles(b.titles ?? tpl.texts?.titles), adds: cleanAdds(b.adds ?? tpl.texts?.adds) };
      const designFile = designFileOf(tpl);
      const demo = demoOpportunity({ opps, actor: user, settings: fullSettings() });
      const shots = [demoScreenshot('Analytics and Dashboard'), demoScreenshot('Total scans by integration')];
      const make = () => wipDeck(placed(demo), { story: resultsData(demo), owner: user, catalog, screenshots: shots, logos: logosOf(demo), template: designFile, mode: deck, layout, texts, variants });
      if (tpl.classic && deck === 'results') throw fail(400, 'The Classic presentation is Kendra’s fixed design: it has no slides to arrange.');
      if (parts[2] === 'demo') {
        const buf = await make();
        return file(res, `${tpl.name} - demo ${deck === 'wip' ? 'WIP deck' : 'results'}.pptx`, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buf);
      }
      if (!(await canPreview())) return send(res, 200, { available: false });
      // Drawn once for the same template file, order, designs, titles and Kendra version (the demo's dates aside).
      const key = fingerprint(VERSION, tpl.id, tpl.design?.at ?? '', deck, layout, variants, texts.titles, texts.adds, new Date().toISOString().slice(0, 10), db.read('brand', {}).deckLogo?.at ?? '');
      const buf = fs.existsSync(path.join(PREVIEWS, key, 'done.json')) ? null : await make();
      const keys = buf?.slideKeys ?? JSON.parse(fs.existsSync(path.join(PREVIEWS, key, 'keys.json')) ? fs.readFileSync(path.join(PREVIEWS, key, 'keys.json'), 'utf8') : '[]');
      const names = await previewDeck(buf, PREVIEWS, key);
      if (buf) fs.writeFileSync(path.join(PREVIEWS, key, 'keys.json'), JSON.stringify(keys));
      prunePreviews(PREVIEWS);
      return send(res, 200, { available: true, slides: names.map((n, i) => ({ key: keys[i] ?? '', img: `/api/deck-templates/preview/${key}/${n}` })) });
    }
    if (route === 'PUT /deck-templates/default') {
      need(user, 'templates.manage');
      const b = await readBody(req);
      if (b.org) need(user, 'settings.manage');
      deckTemplates.setDefault(user, b.templateId ? text(b.templateId, 80) : null, { org: Boolean(b.org) });
      const t = b.templateId ? deckTemplates.get(b.templateId) : null;
      audit.record(user, 'templates', `${t ? `Shared “${t.name}” with customers` : 'Cleared the customer presentation'} for ${b.org ? 'everyone' : 'their team'}`);
      return send(res, 200, { ok: true });
    }

    // ——— The WIP deck template (.pptx): its look, layouts and closing slide are used for every POV's WIP deck ———
    if (route === 'GET /wip-template') {
      if (!fs.existsSync(WIP_TEMPLATE)) return send(res, 200, { template: null });
      const info = db.read('wipTemplate', null);
      return send(res, 200, { template: info });
    }
    if (route === 'POST /wip-template') {
      need(user, 'settings.manage');
      const buf = await readRaw(req, 60 * 1048576);
      const found = await checkTemplate(buf);
      if (!found) throw fail(400, 'That is not a PowerPoint file (.pptx).');
      db.vault.writeFile(WIP_TEMPLATE, buf, { keepPrevious: false });
      const info = { ...found, name: text(decodeURIComponent(req.headers['x-file-name'] ?? 'template.pptx'), 200), at: new Date().toISOString(), by: user.name };
      db.write('wipTemplate', info);
      // The organisation's presentation template takes this design (made the first time).
      const orgId = db.read('deckDefaults', { org: null }).org;
      const target = orgId && deckTemplates.get(orgId) && !deckTemplates.get(orgId).builtIn ? deckTemplates.get(orgId) : deckTemplates.create(user, { name: 'Team template', description: 'The team’s PowerPoint design.', scope: 'everyone' });
      db.vault.writeFile(deckTemplates.fileOf(target.id), buf, { keepPrevious: false });
      deckTemplates.setDesign({ ...user, role: 'admin' }, target.id, info);
      if (!orgId) deckTemplates.setDefault(user, target.id, { org: true });
      audit.record(user, 'settings', `Uploaded the POV WIP template “${info.name}”`);
      return send(res, 200, { template: info });
    }
    if (route === 'DELETE /wip-template') {
      need(user, 'settings.manage');
      fs.rmSync(WIP_TEMPLATE, { force: true });
      db.write('wipTemplate', null);
      audit.record(user, 'settings', 'Removed the POV WIP template');
      return send(res, 200, { template: null });
    }

    // ——— Success criteria templates ———
    if (route === 'GET /templates') return send(res, 200, { templates: templates.list(user, { includeHidden: user.role === 'admin' && url.searchParams.get('all') === '1' }), canManage: can(user, 'templates.manage') });
    if (route === 'POST /templates') {
      need(user, 'templates.manage');
      const b = await readBody(req);
      if (b.scope === 'everyone' && !['admin', 'vp', 'leader'].includes(user.role)) b.scope = 'team';
      const tpl = templates.create(user, b);
      audit.record(user, 'settings', `Made the success criteria template "${tpl.name}" (${tpl.scope === 'everyone' ? 'for everyone' : 'for their team'})`);
      return send(res, 201, { template: tpl, templates: templates.list(user) });
    }
    if (parts[0] === 'templates' && parts[1] && !parts[2] && ['PUT', 'DELETE'].includes(m)) {
      need(user, 'templates.manage');
      const tid = decodeURIComponent(parts[1]);
      if (m === 'PUT') {
        const b = await readBody(req);
        if (b.scope === 'everyone' && !['admin', 'vp', 'leader'].includes(user.role)) b.scope = 'team';
        const tpl = templates.update(user, tid, b);
        audit.record(user, 'settings', `Changed the success criteria template "${tpl.name}"`);
      } else {
        const name = templates.get(tid)?.name ?? tid;
        templates.remove(user, tid);
        audit.record(user, 'settings', `Removed the success criteria template "${name}"`);
      }
      return send(res, 200, { templates: templates.list(user, { includeHidden: user.role === 'admin' }) });
    }
    if (m === 'POST' && parts[0] === 'templates' && parts[1] && parts[2] === 'show') {
      templates.unhide(user, decodeURIComponent(parts[1]));
      return send(res, 200, { templates: templates.list(user, { includeHidden: true }) });
    }
    if (route === 'GET /catalog') return send(res, 200, { catalog: catalog.list(), categories: catalog.categories() });
    if (route === 'POST /catalog') {
      need(user, 'catalog.manage');
      const capability = catalog.save(await readBody(req));
      audit.record(user, 'catalog', `Saved capability "${capability.name}"`, { id: capability.id });
      return send(res, 200, { capability });
    }
    if (route === 'POST /catalog/reset') {
      need(user, 'catalog.manage');
      catalog.reset();
      audit.record(user, 'catalog', 'Restored the built-in capability catalogue');
      return send(res, 200, { catalog: catalog.list() });
    }
    if (m === 'DELETE' && parts[0] === 'catalog' && parts[1]) {
      need(user, 'catalog.manage');
      catalog.remove(parts[1]);
      audit.record(user, 'catalog', `Deleted capability ${parts[1]}`);
      return send(res, 200, { ok: true });
    }

    // Dashboards
    if (route === 'GET /overview') {
      // The FTR command center's projections, read again when the last read is 2 minutes old or an opportunity link
      // changed: a report just made there shows here on this load (waited for a few seconds at most).
      if (linkReady()) {
        const last = db.read('ftrProjections', {});
        const asked = [...new Set(opps.raw().map(sfOppIdOf).filter(Boolean))].join(',');
        if (Date.now() - Date.parse(last.at ?? 0) > 2 * 60_000 || (last.asked !== undefined && last.asked !== asked)) {
          await Promise.race([syncProjections(user).catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
        }
      }
      // The same scope (the people one can see) and filters give the same answer for a few seconds: worked out
      // and compressed once, served to everyone looking at it.
      const scope = [...users.visibleIds(user)].sort().join(',');
      const key = `${createHash('sha256').update(scope).digest('hex')}|${url.searchParams}`;
      const hit = overviewCache.get(key);
      const gz = /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
      if (!hit || Date.now() - hit.at > OVERVIEW_TTL_MS) {
        const json = JSON.stringify(overview(user, url.searchParams));
        overviewCache.set(key, { at: Date.now(), json, gzip: gzipSync(json, { level: 5 }) });
        if (overviewCache.size > 500) overviewCache.delete(overviewCache.keys().next().value);
      }
      const c = overviewCache.get(key);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding', ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
      return res.end(gz ? c.gzip : c.json);
    }
    if (route === 'GET /results') return send(res, 200, { results: resultsList(user, url.searchParams) });
    if (route === 'GET /insights') {
      const o = overview(user, url.searchParams);
      const region = url.searchParams.get('region');
      // POVs left out of Insights (tests, internal, demos) count nowhere here.
      // One ACV per Salesforce opportunity, however many POVs share it.
      const counted = acvOnce(o.rows.filter((r) => !r.insightsOff));
      const rows = region ? counted.filter((r) => inRegion(r.region, region)) : counted;
      recordReading();
      const more = insightsMore(rows, { oppOf: (id) => opps.get(id), catalog, history: db.read('insightsHistory', {}) });
      // SE effectiveness of the SEs the viewer can see (themselves and their team), with today's check and streak.
      const st = seStore();
      const tday = clockIn(dailyCfg().tz).day;
      const seen = users.visibleIds(user);
      const effectiveness = sesNow().filter((u) => seen.has(u.id) && (!region || inRegion(regionOf(u.id), region))).map((u) => {
        const t = seToday(u);
        return { id: u.id, name: u.name, team: teamOf(u.id), parts: t.eff.parts.map(({ key, label, ok, n }) => ({ key, label, ok, n })), ok: t.ok, items: t.items, running: t.running, late: t.late, streak: streakDays(st.streaks[u.id], tday), best: st.streaks[u.id]?.best ?? 0, badges: badgesHeld(st.streaks[u.id]) };
      }).sort((a, b) => a.name.localeCompare(b.name));
      // The open POVs by the closing quarter the SEs gave (as in Salesforce).
      const quarters = new Map();
      for (const r of rows.filter((x) => !['won', 'lost', 'cancelled'].includes(x.stage) && !sfStageClosed(x.sf?.stage))) {
        const k = r.closeQuarter || '';
        if (!quarters.has(k)) quarters.set(k, { quarter: k, povs: 0, running: 0, acv: 0, acvProven: 0, late: 0, status: {}, list: [] });
        const g = quarters.get(k);
        g.povs += 1;
        if (r.stage === 'pov') g.running += 1;
        const st = r.status?.key ?? '';
        g.status[st] = (g.status[st] ?? 0) + 1;
        g.acv += r.acv ?? 0;
        if (['proven', 'successful'].includes(st)) g.acvProven += r.acv ?? 0;
        if (r.stage === 'pov' && r.daysLeft !== null && r.daysLeft < 0) g.late += 1;
        g.list.push({ id: r.id, customer: r.customer, name: r.name ?? '', owner: r.owner.name, status: st, label: r.status?.label ?? '', tone: r.status?.tone ?? '', stage: r.stage, acv: r.acv ?? null });
      }
      // POV focus: the POVs by the primary solution on their POV task in Salesforce, with the secondary as the pair.
      const focus = new Map();
      for (const r of rows) {
        const sf = opps.get(r.id)?.salesforce;
        const prim = String(sf?.primarySolution ?? '').trim() || '';
        const sec = String(sf?.secondarySolution ?? '').trim();
        if (!focus.has(prim)) focus.set(prim, { solution: prim, povs: 0, running: 0, won: 0, lost: 0, proven: 0, finished: 0, acv: 0, acvWon: 0, pairs: {}, list: [] });
        const g = focus.get(prim);
        const st = r.status?.key ?? '';
        g.povs += 1;
        if (r.stage === 'pov') g.running += 1;
        if (r.stage === 'won') g.won += 1;
        if (r.stage === 'lost') g.lost += 1;
        if (['completed', 'won', 'lost'].includes(r.stage)) {
          g.finished += 1;
          if (['proven', 'successful'].includes(st) || r.stage === 'won') g.proven += 1;
        }
        // ACV open: the same rule as every ACV sum (not won, lost or cancelled, nor closed in Salesforce).
        if (!['won', 'lost', 'cancelled'].includes(r.stage) && !sfStageClosed(r.sf?.stage)) g.acv += r.acv ?? 0;
        if (r.stage === 'won') g.acvWon += r.acv ?? 0;
        if (sec) g.pairs[sec] = (g.pairs[sec] ?? 0) + 1;
        g.list.push({ id: r.id, customer: r.customer, name: r.name ?? '', owner: r.owner.name, stage: r.stage, secondary: sec, acv: r.acv ?? null, label: r.status?.label ?? '', tone: r.status?.tone ?? '' });
      }
      const byFocus = [...focus.values()].map((g) => ({ ...g, pairs: Object.entries(g.pairs).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })) })).sort((a, b) => (a.solution ? 0 : 1) - (b.solution ? 0 : 1) || b.povs - a.povs);
      const byQuarter = [...quarters.values()].map((g) => ({ ...g, acv: Math.round(g.acv) })).sort((a, b) => (a.quarter || '9999').localeCompare(b.quarter || '9999'));
      return send(res, 200, { at: o.at, ...rollups(rows, { teamOf, regionOf: salesRegionOf }), more, effectiveness, effectivenessParts: EFFECTIVENESS_PARTS, badges: BADGES, byQuarter, byFocus, statuses: STATUSES.map(([key, label, tone]) => ({ key, label, tone })), leftOut: o.rows.filter((r) => r.insightsOff).length, regionsSeen: regionsSeen(counted), regions: settings().salesRegions?.length ? settings().salesRegions : [...new Set(o.rows.map((r) => r.region).filter(Boolean))].sort() });
    }
    // Notes from the SE's manager on a POV: an action for the SE; the SE marks it done and replies.
    if (route === 'POST /opportunities/:id/manager-notes') {
      const note = opps.addManagerNote(user, parts[1], await readBody(req), fullSettings());
      const opp = opps.get(parts[1]);
      if (opp.ownerId) notices.add(opp.ownerId, { oppId: opp.id, kind: 'manager', text: `${user.name} on ${opp.customer}: ${note.text.slice(0, 160)}${note.due ? ` (by ${note.due})` : ''}`, key: `mnote|${note.id}` });
      notify({ id: opp.id });
      return send(res, 201, { note, opportunity: publicOpp(placed(opp)) });
    }
    // ——— To do: marked done where Kendra cannot see it yet, and the tenant kept for production ———
    if (route === 'POST /opportunities/:id/todo-done') {
      const b = await readBody(req);
      const opp = opps.markTodoDone(user, parts[1], { key: b.key, kind: b.kind, text: b.text }, fullSettings());
      audit.record(user, 'opportunity', `Marked a to-do done on ${opp.customer} (${b.kind === 'sf' ? 'in Salesforce' : 'support case raised'}): ${String(b.text ?? b.key).slice(0, 200)}`);
      notify({ id: opp.id });
      return send(res, 200, { ok: true });
    }
    // ——— A manager takes a to-do off a POV, with the reason, or puts it back ———
    if (route === 'POST /opportunities/:id/todo-exclude') {
      const b = await readBody(req);
      const back = b.back === true;
      const before = opps.get(parts[1])?.todoExcluded?.[String(b.key)];
      const opp = opps.excludeTodo(user, parts[1], b, fullSettings(), { back });
      const what = String((back ? before?.text : b.text) || b.key).slice(0, 200);
      audit.record(user, 'opportunity', back ? `Put a to-do back on ${opp.customer}: ${what}` : `Excluded a to-do on ${opp.customer}: ${what}. Reason: ${String(b.reason).slice(0, 300)}`, { oppId: opp.id });
      notices.add(opp.ownerId, { oppId: opp.id, kind: 'todo', text: back ? `${user.name} put a to-do back on ${opp.customer}: ${what}` : `${user.name} took a to-do off ${opp.customer}: ${what} (${String(b.reason).slice(0, 120)})`, key: `todo|${b.key}|${Date.now()}` });
      notify({ id: opp.id });
      return send(res, 200, { ok: true });
    }
    if (route === 'POST /opportunities/:id/tenant-production') {
      const b = await readBody(req);
      const opp = opps.setTenantProduction(user, parts[1], b.keep !== false, fullSettings());
      audit.record(user, 'opportunity', `${b.keep !== false ? 'Kept the tenant for production' : 'No longer keeps the tenant for production'} on ${opp.customer}`);
      notify({ id: opp.id });
      return send(res, 200, { ok: true, opportunity: publicOpp(placed(opp)) });
    }
    if (route === 'PATCH /opportunities/:id/manager-notes/:id') {
      const b = await readBody(req);
      const note = opps.answerManagerNote(user, parts[1], parts[3], b, fullSettings());
      const opp = opps.get(parts[1]);
      if ('done' in b && note.done && note.by && note.by !== user.id) notices.add(note.by, { oppId: opp.id, kind: 'manager-done', text: `${user.name} did it on ${opp.customer}: “${note.text.slice(0, 100)}”${note.reply ? ` — ${note.reply.slice(0, 120)}` : ''}`, key: `mdone|${note.id}|${note.doneAt}` });
      else if ('reply' in b && note.by && note.by !== user.id) notices.add(note.by, { oppId: opp.id, kind: 'manager-reply', text: `${user.name} replied on ${opp.customer}: ${note.reply.slice(0, 160)}`, key: `mreply|${note.id}|${Date.now()}` });
      notify({ id: opp.id });
      return send(res, 200, { note, opportunity: publicOpp(placed(opp)) });
    }
    // An update read by the SE's manager: gone from their to-do, and its writer is told.
    if (route === 'POST /opportunities/:id/updates/:id/reviewed') {
      const was = opps.toReview(opps.get(parts[1]) ?? {}).some((x) => x.id === parts[3]);
      const x = opps.reviewUpdate(user, parts[1], parts[3], fullSettings());
      const opp = opps.get(parts[1]);
      const to = x.doneBy || (x.byName === undefined ? x.by : '') || '';
      if (was && to && to !== user.id) notices.add(to, { oppId: opp.id, kind: 'update-read', text: `${user.name} read your update on ${opp.customer}`, key: `uread|${x.id}|${x.review.at}` });
      notify({ id: opp.id });
      return send(res, 200, { opportunity: publicOpp(placed(opp)) });
    }
    if (route === 'DELETE /opportunities/:id/manager-notes/:id') {
      opps.removeManagerNote(user, parts[1], parts[3], fullSettings());
      notify({ id: parts[1] });
      return send(res, 200, { ok: true });
    }
    // One POV's score, line by line (from 50, each thing that moved it, to the score), and what stands in its way.
    if (route === 'GET /insights/pov/:id') {
      const opp = opps.get(parts[2]);
      if (!opp || !opps.canView(user, opp)) throw fail(404, 'No such POV.');
      const r = row(opp);
      return send(res, 200, { id: opp.id, customer: opp.customer, owner: users.get(opp.ownerId)?.name ?? '', stage: opp.stage, status: r.status, gaps: r.gaps ?? [], compliance: complianceOf(opp, r, { sharedWith: sharedSfOf(opp) }) });
    }
    // One SE's effectiveness, part by part and POV by POV, their streak and badges, and the last 90 days.
    if (route === 'GET /insights/se/:id') {
      const se = users.get(parts[2]);
      if (!se || !users.visibleIds(user).has(se.id)) throw fail(404, 'No such person.');
      const t = seToday(se);
      const st = seStore();
      const tday = clockIn(dailyCfg().tz).day;
      const days = Object.keys(st.days).sort().slice(-90).map((d) => ({ day: d, ...(st.days[d]?.[se.id] ?? {}) })).filter((x) => x.ok !== undefined);
      return send(res, 200, { id: se.id, name: se.name, parts: t.eff.parts, ok: t.ok, povs: t.povs, streak: streakDays(st.streaks[se.id], tday), best: st.streaks[se.id]?.best ?? 0, badges: badgesHeld(st.streaks[se.id]), allBadges: BADGES, days, mailOn: teamMailOn(se) });
    }
    // The end-of-day emails: Kendra's settings (Admin), the supervisor's own switch for their team, a preview, and a run now.
    // The order of the Portfolio's columns, for everyone (the Admin drags a heading). Empty: the default order.
    // The quarter's targets: one for every SE (Admin) and one per person (Admin, or the person's supervisor).
    if (route === 'GET /targets') {
      const span = quarterSpan();
      const quarters = [0, 1, 2, 3].map((i) => { const d = new Date(`${span.start}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 3 * i); return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`; });
      const quarter = quarters.includes(url.searchParams.get('quarter')) ? url.searchParams.get('quarter') : span.quarter;
      const all = db.read('targets', {});
      const t = all[quarter] ?? {};
      const manage = can(user, 'settings.manage');
      const below = users.descendants(user.id);
      const list = users.list().filter((u) => u.active !== false && (manage || below.has(u.id) || u.id === user.id));
      return send(res, 200, {
        quarter, quarters, manage,
        default: { wins: t.wins ?? null, acv: t.acv ?? null },
        people: list.map((u) => ({ id: u.id, name: u.name, team: teamOf(u.id), own: { wins: t.people?.[u.id]?.wins ?? null, acv: t.people?.[u.id]?.acv ?? null }, target: targetOf(all, u.id, quarter), editable: manage || below.has(u.id) })).sort((a, b) => a.team.localeCompare(b.team) || a.name.localeCompare(b.name)),
      });
    }
    if (route === 'PUT /targets') {
      const b = await readBody(req);
      if (!/^\d{4}-Q[1-4]$/.test(String(b.quarter ?? ''))) throw fail(400, 'Choose the quarter.');
      const who = String(b.who ?? '');
      if (who === 'default') need(user, 'settings.manage');
      else if (!users.get(who)) throw fail(404, 'That person is not in Kendra.');
      else if (!can(user, 'settings.manage') && !users.descendants(user.id).has(who)) throw fail(403, 'Only an Admin, or the person’s supervisor, sets their target.');
      const wins = cleanTarget(b.wins);
      const acv = cleanTarget(b.acv, { money: true });
      const all = db.read('targets', {});
      const q = (all[b.quarter] ??= {});
      if (who === 'default') Object.assign(q, { wins, acv });
      else {
        q.people ??= {};
        if (wins === null && acv === null) delete q.people[who];
        else q.people[who] = { wins, acv };
      }
      db.write('targets', all);
      const label = `${b.quarter.slice(5)} ${b.quarter.slice(0, 4)}`;
      const what = [wins !== null ? `${wins} won` : '', acv !== null ? `ACV $${acv >= 1e6 ? `${acv / 1e6}M` : `${Math.round(acv / 1e3)}K`}` : ''].filter(Boolean).join(', ') || 'none (the default applies)';
      audit.record(user, 'settings', who === 'default' ? `Set every SE’s ${label} target: ${what}` : `Set ${users.get(who).name}’s ${label} target: ${what}`);
      return send(res, 200, { ok: true });
    }
    // The order of a POV page's tabs, for everyone (an Admin sets it; none set: the built-in order).
    if (route === 'PUT /settings/opp-tabs') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const order = Array.isArray(b.order) ? [...new Set(b.order.filter((k) => typeof k === 'string' && /^[a-z]{1,16}$/.test(k)))].slice(0, 20) : [];
      const all = db.read('settings', {});
      all.oppTabs = order;
      db.write('settings', all);
      audit.record(user, 'settings', order.length ? `Changed the order of the POV page’s tabs for everyone: ${order.join(', ')}` : 'Put the POV page’s tabs back in their default order');
      notify({ id: null });
      return send(res, 200, { order });
    }
    if (route === 'PUT /settings/portfolio-columns') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const order = Array.isArray(b.order) ? [...new Set(b.order.filter((k) => typeof k === 'string' && /^[a-zA-Z]{1,24}$/.test(k)))].slice(0, 60) : [];
      const all = db.read('settings', {});
      all.portfolioColumns = order;
      db.write('settings', all);
      audit.record(user, 'settings', order.length ? `Changed the order of the Portfolio’s columns for everyone: ${order.join(', ')}` : 'Put the Portfolio’s columns back in their default order');
      return send(res, 200, { order });
    }
    // The quick guide in the menu: the steps of a POV, each with how many of the person's own POVs need it today.
    if (route === 'GET /guide') {
      const mine = seToday(user).povs;
      const steps = [...GUIDE.map(({ key, title, how }) => ({ key, title, how })), { key: 'other', title: 'Anything else', how: 'As the daily email says.' }].map((st) => {
        const hits = mine.flatMap((p) => p.items.filter((i) => guideStepOf(i.key) === st.key).map((i) => ({ id: p.id, customer: p.customer, text: i.text, action: i.action, href: `#/opp/${encodeURIComponent(p.id)}/${i.tab}`, level: i.level })));
        return { ...st, count: hits.length, items: hits.slice(0, 5) };
      });
      // A manager's badge also counts what their team has to put right (the To do page lists it, a bucket per SE).
      const below = teamBelow(user);
      const team = below.reduce((n, u) => n + seToday(u).items, 0);
      return send(res, 200, { povs: mine.length, steps: steps.filter((st) => st.key !== 'other' || st.count), team, hasTeam: below.length > 0, reviews: reviewsFor(user).reduce((n, p) => n + p.updates.length, 0) });
    }
    // The SE's to-do list (the page they land on): every POV of theirs with something to put right, each with a link
    // straight to where it is done. The same checks as the daily email.
    if (route === 'GET /todo') {
      const t = seToday(user);
      const title = Object.fromEntries(GUIDE.map((g) => [g.key, g.title]));
      const canExcludeTrial = new Set(readsSalesforce(user) ? trialsFor(user).map((r) => `trial-${r.id}`) : []);
      const shape = (list, forManager = false) =>
        list
          .map((p) => (p.questions?.length ? { ...p, items: [...p.items, ...p.questions] } : p))
          .filter((p) => p.items.length || (forManager && p.excluded?.length))
          .map((p) => ({ ...(forManager ? { canExclude: String(p.id).startsWith('trial-') ? canExcludeTrial.has(p.id) : opps.canDirect(user, opps.get(p.id)), excluded: p.excluded ?? [] } : {}), id: p.id, customer: p.customer, name: p.name ?? '', stage: p.stage, late: p.late, external: p.external ?? '', via: p.via ?? '', items: p.items.map(({ level, key, text, action, tab, how, done, production, href: out }) => ({ level, key, text, action, how: how ?? '', done: done ?? '', production: Boolean(production), step: title[guideStepOf(key)] ?? 'Other', stepKey: guideStepOf(key), href: out || (String(p.id).startsWith('trial-') ? '#/dashboard' : '') || `#/opp/${encodeURIComponent(p.id)}/${tab}${/\(Edit details\)\s*$/.test(action) ? '?edit=1' : ''}` })) }))
          .sort((a, b) => b.items.filter((i) => i.level === 'bad').length - a.items.filter((i) => i.level === 'bad').length || b.items.length - a.items.length || String(a.customer).localeCompare(String(b.customer)));
      const povs = shape(t.povs);
      // A manager also sees what each SE under them has to put right: one bucket per SE, most to do first.
      const waits = seStore().behind ?? {};
      const team = teamBelow(user)
        .map((u) => {
          const st = seToday(u);
          const list = shape([...st.povs, ...st.trialsOff], true);
          return { id: u.id, name: u.name, waited: waitedOf(waits[u.id], st.povs).slice(0, 20).map(({ customer, text: what, days }) => ({ customer, text: what, days })), team: teamOf(u.id), open: st.povs.length, items: st.items, bad: list.reduce((n, p) => n + p.items.filter((i) => i.level === 'bad').length, 0), povs: list };
        })
        .filter((x) => x.open || x.povs.length)
        .sort((a, b) => b.bad - a.bad || b.items - a.items || a.name.localeCompare(b.name));
      return send(res, 200, { reviews: reviewsFor(user), povs, open: t.povs.length, upToDate: t.povs.filter((p) => !p.items.length).length, items: t.items, name: user.name, team, cases: team.length || user.role === 'admin' ? runningTrials(user) : [], guide: GUIDE.map(({ key, title: tt, how }) => ({ key, title: tt, how })) });
    }
    // ——— Weekly emails: what each SE and each account manager is asked to complete, drafted for the manager to send ———
    if (parts[0] === 'chase') {
      if (!readsSalesforce(user)) throw fail(403, 'The weekly emails are for managers and Admins.');
      const today = clockIn(tzOf(user)).day;
      if (route === 'GET /chase') {
        const people = chasePeople(user, today);
        const log = chaseStore().log.filter((x) => chaseMine(user, x));
        const brief = (i) => ({ id: i.id, field: i.field, where: i.where, part: i.part, level: i.level });
        const reads = people.flatMap((p) => p.povs.map((x) => x.readAt)).filter(Boolean).sort();
        return send(res, 200, {
          today, due: dueFrom(today), readAt: reads.at(-1) ?? '',
          people: people.map(({ povs, progress, ...p }) => ({ ...p, povs: povs.map((x) => ({ id: x.id, customer: x.customer, name: x.name, group: groupOf(x.stage), items: x.items.map(brief) })), still: progress.still, fresh: progress.fresh, done: progress.done.length, unread: progress.unread, reminder: progress.reminder, last: progress.last ? { at: progress.last.at, due: progress.last.due, by: progress.last.byName, n: progress.last.items.length } : null })),
          fields: chaseFields(user),
          log: log.slice(0, 200).map(({ id, at, byName, by, kind, name, to, subject, items, due }) => ({ id, at, byName, mine: by === user.id, kind, name, to, subject, n: items.length, due })),
        });
      }
      if (m === 'GET' && parts[1] === 'sent' && parts[2]) {
        const x = chaseStore().log.find((l) => l.id === parts[2] && chaseMine(user, l));
        if (!x) throw fail(404, 'No such email.');
        return send(res, 200, { subject: x.subject, to: x.to, cc: x.cc, at: x.at, html: x.html || '<p>The text of older emails is not kept.</p>' });
      }
      if (m === 'DELETE' && parts[1] === 'sent' && parts[2]) {
        const st = chaseStore();
        const x = st.log.find((l) => l.id === parts[2] && l.by === user.id);
        if (!x) throw fail(404, 'Only who marked an email as sent takes it back.');
        st.log = st.log.filter((l) => l !== x);
        db.write('chase', st);
        audit.record(user, 'email', `Marked as not sent: the weekly email to ${x.name} of ${x.at.slice(0, 10)}`);
        return send(res, 200, { ok: true });
      }
      if (m === 'POST') {
        const b = await readBody(req);
        const due = dateOnly(b.due) || dueFrom(today);
        const note = text(b.note, 2000);
        const want = (Array.isArray(b.who) ? b.who : []).map(String).slice(0, 300);
        const picked = chasePeople(user, today).filter((p) => want.includes(p.key));
        if (route === 'POST /chase/field') {
          const all = sfFields();
          const l = String(b.label ?? '');
          if (!Object.hasOwn(all, l)) throw fail(404, 'No such field.');
          if (!['', 'se', 'am'].includes(b.ask)) throw fail(400, 'Ask whom?');
          all[l] = { ...all[l], ask: b.ask };
          db.write('sffields', all);
          audit.record(user, 'salesforce', b.ask ? `The weekly emails ask the ${b.ask === 'se' ? 'SE' : 'account manager'} for “${l}” when it is empty in Salesforce` : `The weekly emails no longer ask for “${l}”`);
          return send(res, 200, { ok: true });
        }
        if (route === 'POST /chase/address') {
          const p = picked[0];
          const to = cleanEmail(b.email);
          if (!p || p.kind !== 'am') throw fail(404, 'No such account manager.');
          if (!to) throw fail(400, 'That is not an email address.');
          const st = chaseStore();
          st.emails[looseNm(p.name)] = to;
          db.write('chase', st);
          audit.record(user, 'email', `Set the email address of the account manager ${p.name}`);
          return send(res, 200, { ok: true });
        }
        const build = (p) => ({ ...chaseMail({ kind: p.kind, name: p.name, from: user.name, povs: p.povs, progress: p.progress, due, note }), to: p.email ? [p.email] : [], cc: p.cc });
        if (route === 'POST /chase/preview') {
          if (!picked[0]?.povs.length) throw fail(404, 'Nothing to ask them now.');
          const x = build(picked[0]);
          return send(res, 200, { subject: x.subject, to: x.to, cc: x.cc, html: x.html });
        }
        if (route === 'POST /chase/eml') {
          const ready = picked.filter((p) => p.povs.length && p.email);
          if (b.as === 'gmail' && ready.length > 1) throw fail(400, 'Gmail opens one email at a time.');
          if (!ready.length) throw fail(400, picked.some((p) => p.povs.length) ? 'Add their email address first.' : 'Nothing to ask them now.');
          const st = chaseStore();
          const files = [];
          let last = null;
          for (const p of ready) {
            const x = build(p);
            last = { to: x.to, cc: x.cc, subject: x.subject, body: x.text, html: x.html };
            files.push({ name: `${p.kind === 'se' ? 'SE' : 'AM'} - ${p.name}.eml`.replace(/[^\w.\- ]+/g, '_'), data: await toEml({ to: x.to, cc: x.cc, subject: x.subject, body: x.text, html: x.html, urgent: true }, user.email) });
            // Kept as downloaded: what is marked as sent is what was in the file, whatever changed since.
            st.drafts[`${user.id}|${p.key}`] = { at: new Date().toISOString(), due, to: x.to, cc: x.cc, subject: x.subject, html: x.html, items: chaseItems(p) };
          }
          db.write('chase', st);
          audit.record(user, 'email', `Downloaded the weekly email for ${ready.map((p) => p.name).join(', ').slice(0, 400)}`);
          if (b.as === 'gmail') return send(res, 200, last);
          if (files.length === 1) return file(res, files[0].name, 'message/rfc822', files[0].data);
          const z = new (await import('jszip')).default();
          files.forEach((f, i) => z.file(files.findIndex((y) => y.name === f.name) === i ? f.name : f.name.replace(/\.eml$/, ` ${i + 1}.eml`), f.data));
          return file(res, `Weekly emails ${today}.zip`, 'application/zip', await z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
        }
        if (route === 'POST /chase/sent') {
          const st = chaseStore();
          const done = [];
          for (const p of picked) {
            const d = st.drafts[`${user.id}|${p.key}`];
            if (!d) continue;
            st.log.unshift({ id: randomUUID(), at: new Date().toISOString(), by: user.id, byName: user.name, kind: p.kind, key: p.key, name: p.name, ...d, at: new Date().toISOString() });
            delete st.drafts[`${user.id}|${p.key}`];
            done.push(p.name);
          }
          if (!done.length) throw fail(400, 'Download the email first.');
          // The last 2,000 are kept; the text of the last 300.
          st.log = st.log.slice(0, 2000).map((x, i) => (i < 300 || !x.html ? x : { ...x, html: '' }));
          db.write('chase', st);
          audit.record(user, 'email', `Marked as sent: the weekly email to ${done.join(', ').slice(0, 400)}`);
          return send(res, 200, { sent: done.length });
        }
      }
      throw fail(404, 'Not found.');
    }
    if (route === 'GET /daily-mail') {
      const cfg = dailyCfg();
      const mine = users.list().filter((u) => u.managerId === user.id && u.active !== false);
      const st = seStore();
      return send(res, 200, { enabled: cfg.enabled !== false, hour: cfg.hour, tz: cfg.tz, weeklyOn: cfg.weeklyOn, alsoTo: can(user, 'settings.manage') ? cfg.alsoTo : [], admin: can(user, 'settings.manage'), supervisor: mine.length > 0, teamMail: user.prefs?.teamMail !== false, teamBehind: user.prefs?.teamBehind !== false, teamMin: cleanMin(user.prefs?.teamMailMin ?? null) ?? 5, people: mailPeople(user), team: mine.map((u) => ({ id: u.id, name: u.name, tz: u.prefs?.tz ?? '', location: u.prefs?.location ?? '', mailHour: Number.isInteger(u.prefs?.mailHour) ? u.prefs.mailHour : null })), managers: can(user, 'settings.manage') ? users.list().filter((u) => users.list().some((x) => x.managerId === u.id)).map((u) => ({ id: u.id, name: u.name, teamMail: u.prefs?.teamMail !== false, teamMin: cleanMin(u.prefs?.teamMailMin ?? null) ?? 5 })) : [], last: st.last, lastWeek: st.lastWeek, me: { tz: user.prefs?.tz ?? '', location: user.prefs?.location ?? '', mailHour: Number.isInteger(user.prefs?.mailHour) ? user.prefs.mailHour : null }, mailReady: Boolean(mailer.configured || mailOwn().enabled), linksTo: publicUrl() || seenOrigin || '' });
    }
    if (route === 'PUT /daily-mail') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const all = db.read('settings', {});
      const was = dailyCfg();
      const tz = typeof b.tz === 'string' && b.tz ? b.tz : was.tz;
      try {
        new Intl.DateTimeFormat('en', { timeZone: tz });
      } catch {
        throw fail(400, `“${tz}” is not a time zone (for example Europe/London or Asia/Kolkata).`);
      }
      const alsoTo = Array.isArray(b.alsoTo) ? b.alsoTo.map((x) => ({ email: String(x?.email ?? '').trim().toLowerCase(), name: text(x?.name, 120), team: users.get(x?.team) ? x.team : '' })).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.email)).slice(0, 50) : was.alsoTo;
      all.dailyMail = { enabled: 'enabled' in b ? Boolean(b.enabled) : was.enabled, hour: Number.isInteger(Number(b.hour)) && Number(b.hour) >= 5 && Number(b.hour) <= 23 ? Number(b.hour) : was.hour, tz, weeklyOn: [1, 2, 3, 4, 5].includes(Number(b.weeklyOn)) ? Number(b.weeklyOn) : was.weeklyOn, alsoTo };
      db.write('settings', all);
      audit.record(user, 'settings', `Daily emails: ${all.dailyMail.enabled ? `on at ${all.dailyMail.hour}:00 in each person’s time zone (else ${tz})` : 'off'}; ${alsoTo.length} other recipient${alsoTo.length === 1 ? '' : 's'} of the summaries`);
      return send(res, 200, { ok: true });
    }
    // Each person's own days, at least as many as their supervisor asks for.
    if (route === 'GET /me/mail-days') return send(res, 200, { ...planOf(users.get(user.id)), boss: users.get(user.managerId)?.name ?? '' });
    if (route === 'PUT /me/mail-days') {
      const days = cleanDays((await readBody(req)).days);
      const { min } = planOf(users.get(user.id));
      if (!days || days.length < min) throw fail(400, min >= 5 ? 'Your supervisor asks for these emails every working day.' : `Pick at least ${min} day${min === 1 ? '' : 's'} a week.`);
      users.setMail(user.id, { mailDays: days });
      audit.record(user, 'settings', `Their emails come ${daysWords(days)}`);
      return send(res, 200, { ...planOf(users.get(user.id)), boss: users.get(user.managerId)?.name ?? '' });
    }
    // The fewest a week: a supervisor's for their team, or for one person below them (an Admin's for anyone).
    if (route === 'PUT /daily-mail/minimum') {
      const b = await readBody(req);
      const min = cleanMin(b.min);
      if (b.min !== null && b.min !== '' && min === null) throw fail(400, 'Choose from 1 to 5 a week.');
      const said = (n) => (n === 5 ? 'every working day' : `at least ${n} a week`);
      const before = new Map(users.list().map((u) => [u.id, planOf(u).min]));
      if (b.id) {
        const who = users.get(b.id);
        if (!who || who.id === user.id || !users.isBelow(user, who.id)) throw fail(403, 'Only their supervisor or an Admin sets this.');
        users.setMail(who.id, { mailMin: min });
        audit.record(user, 'settings', `Emails to ${who.name}: ${min ? said(min) : 'the fewest a week as the team'}`);
      } else {
        const lead = b.managerId && b.managerId !== user.id ? (need(user, 'settings.manage'), users.get(b.managerId)) : user;
        if (!lead) throw fail(404, 'No such person.');
        if (!min) throw fail(400, 'Choose from 1 to 5 a week.');
        if (!users.list().some((u) => u.managerId === lead.id)) throw fail(400, 'Only a supervisor (someone people report to) sets this for their team.');
        users.setMail(lead.id, { teamMailMin: min });
        audit.record(user, 'settings', `Emails to ${lead.id === user.id ? 'their' : `${lead.name}’s`} team: ${said(min)}`);
      }
      // Told to those it changes something for: what is asked, and that the days are theirs to pick.
      for (const u of users.list()) {
        const p = planOf(u);
        if (u.active !== false && u.id !== user.id && p.min !== before.get(u.id)) notices.add(u.id, { kind: 'mail', text: p.min === 5 ? `${user.name} asks for your Kendra emails every working day` : `${user.name} asks for your Kendra emails ${said(p.min)}: pick your days in Settings → Your profile & look` });
      }
      return send(res, 200, { ok: true, people: mailPeople(user) });
    }
    if (route === 'PUT /daily-mail/team') {
      const b = await readBody(req);
      const who = b.managerId && b.managerId !== user.id ? (need(user, 'settings.manage'), users.get(b.managerId)) : user;
      if (!who) throw fail(404, 'No such person.');
      if (!users.list().some((u) => u.managerId === who.id)) throw fail(400, 'Only a supervisor (someone people report to) turns these on or off for their team.');
      users.update({ ...user, role: 'admin' }, who.id, { prefs: { teamMail: Boolean(b.on) } });
      audit.record(user, 'settings', `${b.on ? 'Turned on' : 'Turned off'} the end-of-day emails for ${who.id === user.id ? 'their' : `${who.name}’s`} team`);
      return send(res, 200, { ok: true, teamMail: Boolean(b.on) });
    }
    if (route === 'GET /daily-mail/preview') {
      const kind = url.searchParams.get('kind') ?? 'se';
      const st = seStore();
      const { day } = clockIn(dailyCfg().tz);
      const org = settings().orgName;
      if (kind === 'se') {
        const se = users.get(url.searchParams.get('id') || user.id);
        if (!se || !users.visibleIds(user).has(se.id)) throw fail(404, 'No such person.');
        const t = seToday(se);
        const boss = users.get(se.managerId);
        return send(res, 200, seMail({ se, from: boss?.name ?? '', org, povs: t.povs, streak: { days: streakDays(st.streaks[se.id], day), best: st.streaks[se.id]?.best ?? 0 }, earned: [], portfolioLink: linkTo('dashboard'), when: whenOf(hourOf(se)), days: planOf(se).days }));
      }
      const bossId = url.searchParams.get('id') || user.id;
      if (bossId !== user.id && !can(user, 'settings.manage')) throw fail(403, 'Only your own team.');
      const ses = sesNow().filter((u) => u.managerId === bossId).map((u) => seToday(u));
      if (!ses.length) throw fail(400, 'Nobody who reports to you carries a POV yet.');
      const weekFrom = Object.keys(st.days).filter((d) => d <= day).sort().slice(-5)[0] ?? day;
      return send(res, 200, summaryMail({ to: users.get(bossId), org, ses: summaryFor(st, ses, { weekly: kind === 'weekly', day }), weekly: kind === 'weekly', day, weekFrom, insightsLink: linkTo('insights'), when: whenOf(hourOf(users.get(bossId))), days: planOf(users.get(bossId)).days }));
    }
    if (route === 'POST /daily-mail/run') {
      need(user, 'settings.manage');
      const b = await readBody(req);
      const r = await dailyMails({ force: b.weekly ? 'weekly' : true });
      audit.record(user, 'notifications', `Sent the end-of-day emails now: ${r.sent} sent${r.failed?.length ? `, ${r.failed.length} not sent` : ''}${r.skipped ? ` (${r.skipped})` : ''}`);
      return send(res, 200, r);
    }
    if (route === 'GET /results/download') {
      const list = resultsList(user, url.searchParams);
      if (!list.length) throw fail(404, 'No POV with success criteria to make a results page for.');
      const files = list.map((r) => {
        const last = r.finalAt ? finals(r.id)[0] : null;
        const html = last ? db.vault.readFile(path.join(resultsDir(r.id), last.file)).toString('utf8') : resultsPage(resultsData(opps.get(r.id)));
        return { name: `${r.customer} - POV results${last ? ' (final)' : ''}.html`, data: html };
      });
      const esc2 = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
      const index = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>POV results</title><style>body{font:15px/1.5 Aptos,"Segoe UI",Arial,sans-serif;background:#140920;color:#fff;margin:40px}a{color:#c9b6ff}td,th{padding:8px 14px;border-bottom:1px solid #3a2352;text-align:left}th{color:#b9b0cc;font-size:12px;text-transform:uppercase;letter-spacing:.1em}</style></head><body><h1>POV results</h1><p style="color:#b9b0cc">${list.length} POV${list.length === 1 ? '' : 's'} · made ${new Date().toUTCString()}</p><table><tr><th>Customer</th><th>SE</th><th>Stage</th><th>Criteria</th><th>Result</th></tr>${list.map((r, i) => `<tr><td><a href="${encodeURI(files[i].name)}">${esc2(r.customer)}</a></td><td>${esc2(r.owner)}</td><td>${esc2(STAGES[r.stage])}</td><td>${r.progress.met}/${r.progress.total} (${r.progress.percent}%)</td><td>${r.finalAt ? `Final, ${esc2(new Date(r.finalAt).toUTCString())}` : 'Live'}</td></tr>`).join('')}</table></body></html>`;
      audit.record(user, 'reports', `Downloaded ${list.length} POV results page${list.length === 1 ? '' : 's'}`);
      return file(res, `POV results ${stampOf(new Date(), url.searchParams.get('tz'))}.zip`, 'application/zip', zip([{ name: 'index.html', data: index }, ...files]));
    }
    // Read every tenant this person sees, now, whatever the POV's stage: with progress, and a result to show.
    if (route === 'POST /refresh') {
      // Every tenant at once is the Admin's: anyone else refreshes a POV's own tenant from the POV.
      need(user, 'settings.manage');
      const list = opps.raw().filter((o) => o.tenant);
      const key = user.id;
      const running = refreshJobs.get(key);
      if (running && !running.doneAt) return send(res, 202, running);
      const provenBefore = new Map(list.map((o) => [o.id, (o.criteria ?? []).filter((c) => c.status === 'met' && c.statusSource === 'tenant').length]));
      const job = { startedAt: new Date().toISOString(), total: list.length, done: 0, ok: 0, problems: [], proven: 0, doneAt: null };
      refreshJobs.set(key, job);
      const one = async (o) => {
        await monitor.refresh(o.id, { force: true }).catch(() => {});
        const e = monitor.live(o.id).error;
        const fresh = opps.get(o.id);
        job.proven += Math.max(0, (fresh?.criteria ?? []).filter((c) => c.status === 'met' && c.statusSource === 'tenant').length - (provenBefore.get(o.id) ?? 0));
        if (e && Date.parse(e.at) >= Date.parse(job.startedAt)) job.problems.push({ id: o.id, customer: o.customer, name: o.name ?? '', kind: e.kind || 'read', message: e.message });
        else job.ok += 1;
        job.done += 1;
      };
      (async () => {
        // A few at a time (each tenant's own lane keeps it polite); the slow parts are read as well.
        const queue = [...list];
        await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
          while (queue.length) await one(queue.shift());
        }));
        job.doneAt = new Date().toISOString();
        audit.record(user, 'tenants', `Read every POV tenant now: ${job.ok} read, ${job.problems.length} with a problem, ${job.proven} criteria newly proven`);
      })().catch(() => {});
      return send(res, 202, job);
    }
    if (route === 'GET /refresh') return send(res, 200, refreshJobs.get(user.id) ?? null);
    if (route === 'POST /keys/inspect') {
      const b = await readBody(req);
      const connection = deriveConnection(b.apiKey, b.overrides ?? {});
      const identity = await checkKey(connection);
      const clash = opps.clash(connection);
      return send(res, 200, { connection: publicConnection(connection), identity, inUse: clash ? (opps.canView(user, clash) ? clash.name : 'another opportunity') : null });
    }

    // Opportunities
    if (route === 'POST /opportunities') {
      const b = await readBody(req);
      // The SFDC task link is required of everyone but an Admin.
      // The SFDC task link: brought by the next Salesforce read when the opportunity link is there; asked otherwise.
      if (user.role !== 'admin' && !String(b.sfTaskUrl ?? '').trim() && !opportunityIdOf(String(b.salesforceUrl ?? ''))) throw fail(400, 'Give the opportunity’s Salesforce link (Salesforce then brings the rest), or the SFDC task link of the POV.');
      if (b.apiKey) {
        const connection = deriveConnection(b.apiKey, b.overrides ?? {});
        if (opps.clash(connection)) throw fail(409, `Tenant "${connection.tenant}" is already on another opportunity.`);
        await checkKey(connection);
      }
      let opp = opps.create(user, b, fullSettings());
      // A business goal's criteria, but those the SE took out in the wizard ("goal|title").
      const skip = new Set((Array.isArray(b.skipGoalEntries) ? b.skipGoalEntries : []).slice(0, 200).map((x) => text(x, 400)));
      for (const g of (Array.isArray(b.goalIds) ? b.goalIds : []).slice(0, 12)) for (const e of bank.forGoal(text(g, 60))) if (!skip.has(`${e.goal}|${e.title}`)) opps.upsertItem(user, opp.id, 'criteria', { ...e, fromGoal: true, statement: e.title }, fullSettings());
      // From the first-call wizard: who joined, the session itself and the agreed next step, saved with it.
      for (const [kind, list] of [['stakeholders', b.stakeholders], ['sessions', b.sessions], ['tasks', b.tasks]]) {
        for (const item of (Array.isArray(list) ? list : []).slice(0, 30)) {
          try {
            opps.upsertItem(user, opp.id, kind, item, fullSettings());
          } catch {}
        }
      }
      opp = opps.get(opp.id);
      if (Array.isArray(b.templateIds)) templates.used(b.templateIds.slice(0, 20).map((x) => text(x, 60)));
      if (b.apiKey) {
        opp = opps.setTenant(user, opp.id, { apiKey: b.apiKey, overrides: b.overrides }, fullSettings());
        monitor.refresh(opp.id, { force: true }).catch(() => {});
      }
      notify({ id: opp.id });
      return send(res, 201, { opportunity: publicOpp(opp) });
    }
    if (parts[0] === 'opportunities' && parts[1]) {
      const id = parts[1];
      const sub = parts[2];
      const s = fullSettings();
      const done = (opp, status = 200) => {
        notify({ id });
        return send(res, status, detail(user, opps.get(id) ?? opp));
      };
      if (!sub && m === 'GET') return send(res, 200, detail(user, viewOpp(user, id)));
      if (!sub && m === 'PATCH') {
        const wasSuccessful = opps.get(id)?.povResult === 'successful';
        const stageBefore = opps.get(id)?.stage;
        const body = await readBody(req);
        // The SFDC task link stays once given: only an Admin can take it away; reviving a POV needs it too.
        if (user.role !== 'admin' && 'sfTaskUrl' in body && !String(body.sfTaskUrl ?? '').trim() && opps.get(id)?.sfTaskUrl) throw fail(400, 'The SFDC task link is required: give the link of the POV task in Salesforce.');
        if (user.role !== 'admin' && stageBefore === 'cancelled' && body.stage && body.stage !== 'cancelled' && !opportunityIdOf(opps.get(id)?.salesforceUrl ?? '') && !String(body.sfTaskUrl ?? opps.get(id)?.sfTaskUrl ?? '').trim()) throw fail(400, 'Give the SFDC task link of the POV to revive it.');
        if (stageBefore === 'cancelled' && body.stage && body.stage !== 'cancelled' && body.startDate && body.endDate && body.endDate < body.startDate) throw fail(400, 'The POV ends before it starts: pick an end date after the start.');
        // Its task cancelled in Salesforce: closed here only once the SE explained it, by the manager who read it.
        if (['won', 'lost', 'cancelled', 'completed'].includes(body.stage) && cancelOpen(opps.get(id))) throw fail(409, 'The POV task is cancelled in Salesforce: the SE says what happened first, and a manager who read it cancels the POV (at the top of its Overview).');
        const opp = opps.update(user, id, body, s);
        // Revived: users held for its cancelled task are enabled again now, not at the next check.
        if (stageBefore === 'cancelled' && opp.stage !== 'cancelled') setImmediate(() => gateTick()?.catch?.(() => {}));
        // A running POV is read now; one that just completed gets a final read for its report and deck.
        const read = opp.tenant && (POLLED_STAGES.has(opp.stage) || opp.stage === 'completed') ? monitor.refresh(id, { force: true }).catch(() => {}) : Promise.resolve();
        // Marked successful: once that final read is in, its results page is kept as it stands now.
        if (!wasSuccessful && opp.povResult === 'successful') read.then(() => freezeResults(id, user)).catch(() => {});
        // Salesforce hears about stage changes and the POV result from the SE's own Email to Salesforce address.
        const sfs = sfSettings();
        const logIt = (entry) => {
          const from = sfAddressOf(user.id) ? user.id : sfAddressOf(opp.ownerId) ? opp.ownerId : null;
          if (from && mailer.settings.host) sfLog(user, opps.get(id), entry, { addressOf: from }).catch((error) => console.error(`Salesforce log failed: ${error.message}`));
        };
        if (sfs.logStages && opp.stage !== stageBefore) logIt({ kind: 'Stage', title: `${STAGES[stageBefore]} → ${STAGES[opp.stage]}`, lines: sfStatus(opp).lines });
        if (sfs.logResults && !wasSuccessful && opp.povResult === 'successful') logIt({ kind: 'POV result', title: 'POV successful', lines: progressOf(opp).total ? [`${progressOf(opp).met} of ${progressOf(opp).total} success criteria completed successfully`] : [] });
        return done(opp);
      }
      // Back to the trials backlog (Trials not in Kendra): the POV leaves the live list whole and comes back, with all that
      // was written on it, when it is added to Kendra again. Only for an opportunity in the last trials report.
      if (sub === 'to-backlog') {
        const opp = viewOpp(user, id);
        if (!readsSalesforce(user) || !opps.canEdit(user, opp, s)) throw fail(403, 'Admins and managers move a POV back to the trials backlog.');
        const sfId = opportunityIdOf(opp.salesforceUrl) || opp.salesforce?.id || '';
        const row = sfId ? sfTrials().rows.find((r) => sameId(r.id, sfId)) : null;
        const w = workOn(opp);
        if (m === 'GET') return send(res, 200, { trial: Boolean(row), work: w, workText: workText(w), owner: users.get(opp.ownerId)?.name ?? '', disabled: gate.pov(id).disabled?.length ?? 0 });
        if (m !== 'POST') throw fail(405, 'Not allowed.');
        if (!row) throw fail(409, 'This opportunity is not in the last trials report, so it has no place in Trials not in Kendra.');
        if (gate.pov(id).disabled?.length) throw fail(409, opps.get(id)?.povCancel ? 'Kendra has customer users disabled on this POV, because its task is cancelled in Salesforce: it leaves the list by being cancelled, not by going back.' : 'The MEDDIC gate has customer users disabled on this POV: they are enabled again first (MEDDIC acceptable, or the SE keeps the tenant open).');
        const b = await readBody(req);
        const why = text(b.why ?? '', 300);
        const out = opps.takeOut(id);
        const parked = parkedPovs();
        parked[row.id.slice(0, 15)] = { opp: out, by: user.name, at: new Date().toISOString(), why, work: w };
        db.write('sfParked', parked);
        const t = sfTrials();
        if (t.dismissed?.[row.id.slice(0, 15)]) {
          delete t.dismissed[row.id.slice(0, 15)];
          db.write('sftrials', t);
        }
        const kept = workText(w);
        audit.record(user, 'opportunity', `Moved "${out.customer}" back to Trials not in Kendra (${row.id})${why ? `: ${why}` : ''}${kept ? `; kept with it: ${kept}` : ''}`);
        if (out.ownerId && out.ownerId !== user.id) notices.add(out.ownerId, { oppId: null, kind: 'trial-backlog', text: `${user.name} moved ${out.customer} back to Trials not in Kendra${why ? ` (${why})` : ''}. ${kept ? `What you wrote (${kept}) is kept and comes back` : 'It comes back as it was'} if it is added to Kendra again.`, key: `trial-backlog:${row.id}:${Date.now()}` });
        notify({ id });
        return send(res, 200, { ok: true });
      }
      if (!sub && m === 'DELETE') {
        opps.remove(user, id, s);
        ai.forget(id);
        lmz.forget(id);
        guard.forget(id);
        gate.forget(id);
        monitor.forget(id);
        return send(res, 200, { ok: true });
      }
      if (sub === 'tenant' && m === 'POST') {
        viewOpp(user, id);
        const b = await readBody(req);
        const connection = deriveConnection(b.apiKey, b.overrides ?? {});
        const prev = opps.get(id).tenant;
        if (prev && prev.tenant !== connection.tenant && !b.replaceTenant) throw fail(409, `This opportunity is on tenant "${prev.tenant}"; that key is for "${connection.tenant}". Tick "connect a different tenant" to switch.`);
        await checkKey(connection);
        let opp = opps.setTenant(user, id, b, s);
        // A tenant means the POV has started: a deal still in discovery or technical sessions moves on by itself, with
        // today as its start and four weeks to run unless dates were set.
        if (['discovery', 'technical'].includes(opp.stage)) {
          const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
          opp = opps.update(user, id, { stage: 'pov', startDate: opp.startDate || day(0), endDate: opp.endDate || day(30) }, s);
        }
        monitor.refresh(id, { force: true }).catch(() => {});
        return done(opp);
      }
      if (sub === 'tenant' && m === 'DELETE') {
        const opp = opps.removeTenant(user, id, s);
        monitor.forget(id);
        return done(opp);
      }
      // The tenant tab over a longer range: 30 days (the default), 60, 90 or the tenant's whole history.
      if (sub === 'tenant-range' && m === 'GET') {
        const opp = viewOpp(user, id);
        if (!opp.tenant) throw fail(400, 'Connect a Checkmarx One tenant first.');
        const range = String(url.searchParams.get('range') ?? '30');
        if (!['30', '60', '90', 'all'].includes(range)) throw fail(400, 'The range is 30, 60 or 90 days, or all.');
        try {
          return send(res, 200, await monitor.range(id, range, { povId: id, fresh: url.searchParams.get('fresh') === '1' }));
        } catch (error) {
          throw fail(502, `Checkmarx One did not answer for that range: ${String(error.message).slice(0, 200)}`);
        }
      }
      if (sub === 'refresh' && m === 'POST') {
        const opp = viewOpp(user, id);
        if (!opp.tenant) throw fail(400, 'Connect a Checkmarx One tenant first.');
        monitor.refresh(id, { force: true }).catch(() => {});
        return send(res, 202, { ok: true });
      }
      if (sub === 'mute' && m === 'PUT') return done(opps.setMute(user, id, await readBody(req), s));
      if (sub === 'criteria' && parts[3] === 'merge' && m === 'POST') {
        const r = opps.mergeDuplicates(user, id, s);
        return send(res, 200, r ?? { merged: 0 });
      }
      if (sub === 'criteria' && parts[3] === 'bulk' && m === 'POST') {
        const b = await readBody(req);
        for (const capabilityId of (b.capabilityIds ?? []).slice(0, 200)) opps.upsertItem(user, id, 'criteria', { capabilityId, priority: b.priority }, s);
        // From the wizard: each capability with its own priority, and criteria in the team's own words.
        for (const it of (Array.isArray(b.items) ? b.items : []).slice(0, 200)) if (it?.capabilityId) opps.upsertItem(user, id, 'criteria', { capabilityId: text(it.capabilityId, 60), priority: it.priority === 'nice' ? 'nice' : 'must' }, s);
        for (const c of (b.custom ?? []).slice(0, 50)) {
          const title = typeof c === 'string' ? c : c?.title;
          if (text(title)) opps.upsertItem(user, id, 'criteria', { title, category: 'custom', priority: c?.priority === 'must' ? 'must' : 'nice', ...(c?.engines ? { engines: c.engines } : {}) }, s);
        }
        if (Array.isArray(b.templateIds)) templates.used(b.templateIds.slice(0, 20).map((x) => text(x, 60)));
        const skip = new Set((Array.isArray(b.skipGoalEntries) ? b.skipGoalEntries : []).slice(0, 200).map((x) => text(x, 400)));
        for (const g of (Array.isArray(b.goalIds) ? b.goalIds : []).slice(0, 12)) for (const e of bank.forGoal(text(g, 60))) if (!skip.has(`${e.goal}|${e.title}`)) opps.upsertItem(user, id, 'criteria', { ...e, fromGoal: true, statement: e.title }, s);
        return done();
      }
      // A scan linked by the SE (a Bamboo or Travis build that runs the CLI): read from the tenant and checked, then kept
      // as the criterion's proof. The scan must be this tenant's, finished, from the POV, and not another tool's.
      if (sub === 'criteria' && parts[3] && parts[4] === 'link-scan' && m === 'POST') {
        const b = await readBody(req);
        const opp = viewOpp(user, id);
        if (!opps.canEdit(user, opps.get(id), s)) throw fail(403, 'You can view this POV but not change its criteria.');
        if (!opp.tenant) throw fail(409, 'Connect the tenant first: the scan is read from it.');
        const c = (opp.criteria ?? []).find((x) => x.id === parts[3]);
        if (!c) throw fail(404, 'No such criterion.');
        const capId = c.capabilityId || c.capRef || '';
        const scanId = (String(b.scan ?? '').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i) ?? [])[0];
        if (!scanId) throw fail(400, 'Paste the scan ID, or the scan’s link from Checkmarx One (it holds the ID).');
        const build = text(b.build, 500);
        let buildHost = '';
        if (build) {
          try {
            buildHost = /^https:$/i.test(new URL(build).protocol) ? new URL(build).host : '';
          } catch {}
          if (!buildHost) throw fail(400, 'The build link should be a full https:// address.');
        }
        let raw;
        try {
          raw = await new CxClient(opps.connection(opp.id)).request(`/api/scans/${scanId}`, { retries: 1 });
        } catch (error) {
          throw fail(error.status === 404 ? 404 : 502, error.status === 404 ? 'This tenant has no scan with that ID.' : `Could not read the scan: ${scrubText(error.message)}`);
        }
        const scan = slimScan(raw ?? {});
        if (!/completed|partial/i.test(scan.status)) throw fail(400, `That scan has not finished (${scan.status}).`);
        const at = scan.updatedAt ?? scan.createdAt;
        const from = opp.startDate ? Date.parse(opp.startDate) - 30 * DAY : null;
        if (from && Date.parse(at) < from) throw fail(400, `That scan is from ${at.slice(0, 10)}, before the POV: link one from a build run during the POV.`);
        const fit = scanFits(capId, scan);
        if (!fit.ok) throw fail(400, fit.reason);
        const tool = c.title;
        const now = new Date().toISOString();
        const sentence = `${tool}: scan ${scanId.slice(0, 8)} of ${scan.projectName || 'a project'} finished on ${at.slice(0, 10)}${fit.named ? `, started from ${fit.from}` : `, started by ${fit.from} in the build`}${buildHost ? ` (${buildHost})` : ''}; linked by ${user.name || 'the SE'} and read from Checkmarx One.`;
        opps.mutate(user, id, s, (o) => {
          const x = (o.criteria ?? []).find((y) => y.id === c.id);
          if (!x) throw fail(404, 'No such criterion.');
          Object.assign(x, { status: 'met', statusSource: 'tenant', proofType: 'tenant', confirmedBy: user.id, confirmedAt: now, autoEvidence: [sentence], autoProof: keepProof({ at, sentence, source: `GET /api/scans/${scanId}${build ? ` · build ${build}` : ''}`, refs: [{ kind: 'scan', id: scanId, projectId: scan.projectId, project: scan.projectName, at, origin: scan.origin || scan.originRaw }] }, now) });
          (o.history ??= []).push({ at: now, by: user.id, what: text(`"${x.title}": completed by a linked scan — ${sentence}`, 400) });
          track(x, 'linked', `Completed by a linked scan: ${sentence}`, user.id, now);
        });
        audit.record(user, 'opportunity', `Linked scan ${scanId.slice(0, 8)} to "${tool}" (${opp.customer})`);
        return done();
      }
      // A demo session recorded against a criterion (completed by the SE's demonstration, not in the tenant)
      // Success criteria from the customer: read (a sheet, a CSV or pasted lines), each with the business goal it
      // serves and the capability its words point to; then added, with any new business goal in the customer's words.
      if (sub === 'import-criteria' && parts[3] === 'read' && m === 'POST') {
        const opp = viewOpp(user, id);
        const buf = await readRaw(req, 5 * 1048576);
        const name = text(decodeURIComponent(req.headers['x-file-name'] ?? ''), 200);
        const type = String(req.headers['content-type'] ?? '');
        const isText = !name && /^text\/plain|^application\/json/.test(type);
        let list;
        if (isText) {
          const raw = buf.toString('utf8');
          const pasted = /^application\/json/.test(type) ? String(JSON.parse(raw || '{}').text ?? '') : raw;
          // Pasted from a spreadsheet: tab-separated cells are a table.
          list = pasted.includes('\t') ? readCriteria({ table: await readTable(Buffer.from(pasted), { name: 'pasted.tsv' }) }) : readCriteria({ pasted });
        } else if (/\.txt$/i.test(name) || (/\.(md|text)$/i.test(name))) list = readCriteria({ pasted: buf.toString('utf8') });
        else {
          const table = await readTable(buf, { name, type });
          list = readCriteria({ table });
        }
        if (!list.length) throw fail(400, 'No success criteria found: one per line, or a sheet with a column named Criterion, Requirement or Success criteria.');
        const povGoals = (opp.goals ?? []).map((g) => ({ key: g.key, title: g.title }));
        const bankGoals = bank.goals().map((g) => ({ key: g.key, title: g.title }));
        const have = new Set((opp.criteria ?? []).map((c) => String(c.title).toLowerCase()));
        const rows = list.map((c) => ({ ...c, goal: goalFor(c.goalText, { povGoals, bankGoals }), there: have.has(c.title.toLowerCase()), tracking: trackingFor([c.title, c.statement].filter(Boolean).join(' · '), catalog) }));
        return send(res, 200, { rows, goals: { pov: povGoals, bank: bankGoals.filter((g) => !povGoals.some((p) => p.key === g.key)) } });
      }
      if (sub === 'import-criteria' && !parts[3] && m === 'POST') {
        const b = await readBody(req);
        const items = (Array.isArray(b.items) ? b.items : []).slice(0, 200).map((x) => ({ title: text(x.title, 300), statement: text(x.statement, 200), priority: x.priority === 'nice' ? 'nice' : 'must', goal: text(x.goal, 60), newGoal: text(x.newGoal, 120) })).filter((x) => x.title);
        if (!items.length) throw fail(400, 'Tick at least one success criterion to add.');
        const opp = viewOpp(user, id);
        if (!opps.canEdit(user, opp, s)) throw fail(403, 'You can view this POV but not change its criteria.');
        // A new business goal, in the customer's words: one per title, whatever the rows call it.
        const newGoals = new Map();
        for (const x of items) {
          if (!x.newGoal) continue;
          const key = ownGoalKey(x.newGoal);
          if (!newGoals.has(key)) newGoals.set(key, { key, title: x.newGoal });
          x.goal = key;
        }
        // A bank goal the POV does not have yet is added from the bank.
        for (const x of items) if (x.goal && !newGoals.has(x.goal) && !(opp.goals ?? []).some((g) => g.key === x.goal)) {
          const g = bank.goal(x.goal);
          if (g) newGoals.set(g.key, { key: g.key, title: g.title, statement: g.statement ?? '' });
          else x.goal = '';
        }
        const r = opps.importCriteria(user, id, items, [...newGoals.values()], s);
        audit.record(user, 'opportunity', `Imported ${r.added} success criteri${r.added === 1 ? 'on' : 'a'} from the customer (${opp.customer})${newGoals.size ? `, with ${newGoals.size} business goal${newGoals.size === 1 ? '' : 's'}` : ''}`, { oppId: id });
        notify({ id });
        return send(res, 200, r);
      }
      // Criteria in the words of their evidence: offered, and applied only to those the person ticks.
      if (sub === 'wording' && m === 'GET') return send(res, 200, { suggestions: wordingSuggestions(viewOpp(user, id), catalog) });
      if (sub === 'wording' && m === 'POST') {
        const b = await readBody(req);
        const want = new Set((Array.isArray(b.ids) ? b.ids : []).map(String).slice(0, 300));
        const opp = viewOpp(user, id);
        const pick = wordingSuggestions(opp, catalog).filter((x) => want.has(x.id));
        if (!pick.length) return send(res, 200, { changed: 0 });
        opps.mutate(user, id, s, (o) => {
          if (!opps.canEdit(user, o, s)) throw fail(403, 'You can view this POV but not change its criteria.');
          const now = new Date().toISOString();
          for (const x of pick) {
            const c = (o.criteria ?? []).find((y) => y.id === x.id);
            if (!c) continue;
            c.test = x.suggested;
            track(c, 'changed', 'What is tested: matched to the evidence', user.id, now);
          }
          (o.history ??= []).push({ at: now, by: user.id, what: text(`Matched ${pick.length} criteri${pick.length === 1 ? 'on' : 'a'} to the evidence: ${pick.map((x) => x.title).join(', ')}`, 400) });
        });
        audit.record(user, 'opportunity', `Matched ${pick.length} criteri${pick.length === 1 ? 'on' : 'a'} to the evidence (${opp.customer})`, { oppId: id });
        notify({ id });
        return send(res, 200, { changed: pick.length });
      }
      // A criterion's timeline: when it was planned, started, proven, shown and to whom, by whom.
      if (sub === 'criteria' && parts[3] && parts[4] === 'timeline' && m === 'GET') {
        const opp = viewOpp(user, id);
        const c = (opp.criteria ?? []).find((x) => x.id === parts[3]);
        if (!c) throw fail(404, 'No such criterion.');
        return send(res, 200, { timeline: timelineWithNames(c, opp) });
      }
      if (sub === 'criteria' && parts[3] && parts[4] === 'demo' && m === 'POST') {
        const b = await readBody(req);
        opps.mutate(user, id, s, (o) => {
          const c = (o.criteria ?? []).find((x) => x.id === parts[3]);
          if (!c) throw fail(404, 'No such criterion.');
          const before = c.status;
          const next = opps.cleanCriterion({ ...c, status: b.markCompleted === false ? c.status : 'met', proofType: b.markCompleted === false ? c.proofType : 'demo', demo: { ...b, by: c.demo?.by || user.id } }, user, c);
          Object.assign(c, next);
          (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `"${c.title}": demonstrated by the SE on ${c.demo.date}${before !== c.status ? ' — Completed successfully' : ''}` });
          track(c, 'demo', `Demonstrated by the SE on ${c.demo.date}${c.demo.attendees ? ` to ${c.demo.attendees}` : ''}${c.demo.environment ? ` (${c.demo.environment})` : ''}${before !== c.status ? ' — completed' : ''}`, user.id);
        });
        return done();
      }
      // The customer's logo, on the cover of every presentation of this POV.
      if (sub === 'logo') {
        const opp = viewOpp(user, id);
        if (m === 'GET') {
          if (!opp.logo) throw fail(404, 'No logo yet.');
          return send(res, 200, db.vault.readFile(logoPath(opp.id)), { 'Content-Type': opp.logo.type, 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' });
        }
        if (!opps.canEdit(user, opps.get(id), s)) throw fail(403, 'You can view this POV but not change its logo.');
        if (m === 'POST') {
          const buf = await readRaw(req, 2 * 1048576);
          const info = imageInfo(buf);
          if (!info) throw fail(400, 'A logo is a PNG or JPEG picture.');
          fs.mkdirSync(path.dirname(logoPath(opp.id)), { recursive: true });
          db.vault.writeFile(logoPath(opp.id), buf, { keepPrevious: false });
          opps.mutate(user, id, s, (o) => {
            o.logo = { ...info, at: new Date().toISOString() };
            (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: 'Added the customer logo' });
          });
          audit.record(user, 'opportunity', `${opp.customer}: customer logo added`, { oppId: id });
          return done();
        }
        if (m === 'DELETE') {
          fs.rmSync(logoPath(opp.id), { force: true });
          opps.mutate(user, id, s, (o) => {
            delete o.logo;
            (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: 'Removed the customer logo' });
          });
          audit.record(user, 'opportunity', `${opp.customer}: customer logo removed`, { oppId: id });
          return done();
        }
      }
      if (sub === 'screenshots') {
        const opp = viewOpp(user, id);
        const shot = parts[3] ? (opp.screenshots ?? []).find((x) => x.id === parts[3]) : null;
        if (parts[3] && !shot) throw fail(404, 'No such screenshot.');
        if (m === 'GET' && shot) return send(res, 200, db.vault.readFile(shotPath(opp.id, shot.id)), { 'Content-Type': shot.type, 'Cache-Control': 'private, max-age=300' });
        if (!opps.canEdit(user, opps.get(id), s)) throw fail(403, 'You can view this POV but not change its screenshots.');
        if (m === 'POST' && !parts[3]) {
          const buf = await readRaw(req, 8 * 1048576);
          const info = imageInfo(buf);
          if (!info) throw fail(400, 'A screenshot is a PNG or JPEG picture.');
          if ((opp.screenshots ?? []).length >= 30) throw fail(400, 'A POV keeps at most 30 screenshots.');
          const sid = randomUUID();
          db.vault.writeFile(shotPath(opp.id, sid), buf, { keepPrevious: false });
          // A screenshot for a success criterion: its evidence, on that criterion's slide in the final presentation.
          const crit = (opp.criteria ?? []).find((c) => c.id === url.searchParams.get('criterion')) ?? null;
          const caption = text(url.searchParams.get('caption'), 120) || crit?.title.slice(0, 120) || text(decodeURIComponent(req.headers['x-file-name'] ?? ''), 120).replace(/\.(png|jpe?g)$/i, '') || 'Screenshot';
          opps.mutate(user, id, s, (o) => {
            (o.screenshots ??= []).push({ id: sid, caption, ...info, ...(crit ? { criterionId: crit.id } : {}), at: new Date().toISOString(), by: user.id });
            (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `Added the screenshot "${caption}"` });
          });
          return done();
        }
        if (m === 'PUT' && shot) {
          const b = await readBody(req);
          opps.mutate(user, id, s, (o) => {
            const list = o.screenshots ?? [];
            const i = list.findIndex((x) => x.id === shot.id);
            if (b.caption !== undefined) list[i].caption = text(b.caption, 120) || list[i].caption;
            if (b.criterionId !== undefined) {
              if (!b.criterionId) delete list[i].criterionId;
              else if ((o.criteria ?? []).some((c) => c.id === b.criterionId)) list[i].criterionId = b.criterionId;
            }
            // Moved up or down: the order of the slides.
            const to = Number(b.move) ? Math.max(0, Math.min(list.length - 1, i + Math.sign(Number(b.move)))) : i;
            if (to !== i) list.splice(to, 0, ...list.splice(i, 1));
          });
          return done();
        }
        if (m === 'DELETE' && shot) {
          fs.rmSync(shotPath(opp.id, shot.id), { force: true });
          opps.mutate(user, id, s, (o) => {
            o.screenshots = (o.screenshots ?? []).filter((x) => x.id !== shot.id);
            (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `Removed the screenshot "${shot.caption}"` });
          });
          return done();
        }
      }
      if (sub === 'criteria' && parts[3] && parts[4] === 'demo-video') {
        const opp = viewOpp(user, id);
        const c = (opp.criteria ?? []).find((x) => x.id === parts[3]);
        if (!c) throw fail(404, 'No such criterion.');
        if (m === 'GET') return streamVideo(req, res, opp.id, c);
        if (!opps.canEdit(user, opps.get(id), s)) throw fail(403, 'You can view this POV but not change its demos.');
        if (m === 'DELETE') {
          removeVideo(opp.id, c);
          opps.mutate(user, id, s, (o) => {
            const x = o.criteria.find((y) => y.id === c.id);
            if (x.demo) x.demo.video = null;
            (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `"${x.title}": removed the demo video` });
          });
          return done();
        }
        if (m === 'PUT') {
          const video = await saveVideo(req, opp.id, c, url.searchParams.get('name'));
          opps.mutate(user, id, s, (o) => {
            const x = o.criteria.find((y) => y.id === c.id);
            x.demo = { ...(x.demo ?? { date: new Date().toISOString().slice(0, 10), by: user.id, at: new Date().toISOString() }), video };
            (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `"${x.title}": uploaded a demo video (${video.name}, ${(video.size / 1048576).toFixed(1)} MB)` });
          });
          return done();
        }
      }
      // ——— Check-ins still to come, as a follow-up meeting and a follow-up email each week (POVs planned before) ———
      if (sub === 'split-followups' && (m === 'GET' || m === 'POST')) {
        const opp = viewOpp(user, id);
        const ids = followupSplit(opp.sessions);
        if (m === 'GET') return send(res, 200, { count: ids.length, dates: (opp.sessions ?? []).filter((x) => ids.includes(x.id)).map((x) => x.date) });
        if (!opps.canEdit(user, opp, s)) throw fail(403, 'You can view this opportunity but not change it.');
        if (!ids.length) return done(opps.get(id));
        const generic = /^(check-in call|checkpoint|check-in)$/i;
        const changed = opps.mutate(user, id, s, (o) => {
          for (const x of o.sessions ?? []) {
            if (ids.includes(x.id)) {
              x.type = 'followup_email';
              if (!x.title || generic.test(x.title)) x.title = 'Follow-up email';
            } else if (x.type === 'checkpoint' && x.date >= new Date().toISOString().slice(0, 10) && x.status !== 'done' && !hasDetails(x) && generic.test(x.title ?? '')) x.title = 'Follow-up meeting';
          }
          (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `Made ${ids.length} check-in${ids.length === 1 ? '' : 's'} still to come follow-up emails (a follow-up meeting and a follow-up email each week)` });
        });
        audit.record(user, 'opportunity', `"${opp.customer}": ${ids.length} check-in${ids.length === 1 ? '' : 's'} still to come made follow-up emails`, { id });
        return done(changed ?? opps.get(id));
      }
      // ——— A meeting's notes: the PDF, the email that sends it, and "sent" (which ends the reminder) ———
      if (sub === 'sessions' && parts[3] && ['pdf', 'mail', 'sent'].includes(parts[4])) {
        const opp = viewOpp(user, id);
        const sess = (opp.sessions ?? []).find((x) => x.id === parts[3]);
        if (!sess) throw fail(404, 'No such meeting.');
        const by = users.get(opp.ownerId)?.name ?? user.name;
        if (parts[4] === 'pdf' && m === 'GET') return file(res, notesPdfName(opp, sess), 'application/pdf', notesPdf(opp, sess, { by }));
        if (parts[4] === 'mail' && m === 'POST') return send(res, 200, { ...notesMail(opp, sess, { by: user.name }), sessionId: sess.id, pdf: notesPdfName(opp, sess), sentAt: sess.notesSentAt ?? null });
        if (parts[4] === 'sent' && m === 'POST') {
          if (!opps.canEdit(user, opp, s)) throw fail(403, 'You can view this opportunity but not change it.');
          markNotesSent(user, id, sess.id, 'Marked the notes of "%s" as sent');
          return done();
        }
      }
      if (sub === 'blocker' && m === 'PUT') {
        opps.setBlocker(user, id, await readBody(req), s);
        return done();
      }
      if (KINDS.has(sub) && m === 'POST') {
        const b = await readBody(req);
        const made = opps.upsertItem(user, id, sub, parts[3] ? { ...b, id: parts[3] } : b, s);
        if (sub === 'notes' && !parts[3] && made.review?.open) {
          const opp = opps.get(id);
          const boss = opps.reviewerOf(opp);
          if (boss) notices.add(boss.id, { oppId: id, kind: 'update', text: `${user.name} on ${opp.customer}: ${made.text.slice(0, 160)}`, key: `update|${made.id}` });
        }
        return done();
      }
      if (KINDS.has(sub) && parts[3] && m === 'DELETE') {
        opps.removeItem(user, id, sub, parts[3], s, { reason: url.searchParams.get('reason') ?? '' });
        return done();
      }
      // ——— AI actions and credits ———
      if (sub === 'ai') {
        const opp = viewOpp(user, id);
        const raw = opps.get(id);
        const canEdit = opps.canEdit(user, raw, s);
        const canRun = canEdit && users.can(user, 'ai.run', s);
        const canAllocate = users.can(user, 'credits.allocate', s) && (user.role === 'admin' || users.isBelow(user, raw.ownerId));
        const state = () => ({ pool: ai.pool(raw), ledger: [...ai.ledger(id)].reverse().slice(0, 200).map(({ alternateIds, ...e }) => e), value: valueFor(raw), rates: ratesFor(db.read('settings', {}).valueRates ?? {}, raw.valueRates ?? {}), ownRates: raw.valueRates ?? {}, orgRates: orgRates(), canRun, canAllocate, canEditRates: canEdit, hasTenant: Boolean(raw.tenant), ai: monitor.snapshot(id)?.ai ?? null, backlog: monitor.snapshot(id)?.findings?.ai ?? null });
        const loaded = async (force = false) => {
          if (!raw.tenant) throw fail(400, 'Connect a Checkmarx One tenant first.');
          const projects = monitor.snapshot(id)?.projects?.list ?? [];
          if (!projects.length) throw fail(409, 'The tenant has not been read yet, or has no projects: refresh it first.');
          return ai.findings(raw, opps.connection(id), projects, { force });
        };
        const tenantLeft = async () => {
          try {
            const info = await new CxClient(opps.connection(id)).request('/api/credits/info', { retries: 1 });
            return Number.isFinite(Number(info?.available)) ? Number(info.available) : null;
          } catch {
            return null;
          }
        };
        if (!parts[3] && m === 'GET') return send(res, 200, state());
        if (parts[3] === 'pool' && m === 'PUT') {
          if (!canAllocate) throw fail(403, 'Only a manager of this POV’s SE may set its credit pool (Set the credit pool of POVs in their team).');
          const b = await readBody(req);
          const size = b.size === null || b.size === '' ? null : Math.trunc(Number(b.size));
          if (size !== null && !(size >= 0 && size <= 1_000_000)) throw fail(400, 'The pool is a number of credits.');
          opps.mutate({ ...user, role: 'admin' }, id, s, (o) => {
            o.creditPool = size === null ? null : { size, by: user.name, at: new Date().toISOString() };
            (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: size === null ? 'Removed the credit pool' : `Set the credit pool to ${size} credits` });
          });
          audit.record(user, 'credits', `${raw.customer}: credit pool ${size === null ? 'removed' : `set to ${size}`}`, { oppId: id });
          notify({ id });
          return send(res, 200, state());
        }
        if (parts[3] === 'findings' && m === 'POST') {
          const b = await readBody(req);
          const l = await loaded(Boolean(b.force));
          return send(res, 200, { ...state(), loaded: { readAt: l.readAt, projects: l.projects, errors: l.errors, total: l.findings.length } });
        }
        if ((parts[3] === 'plan' || parts[3] === 'run') && m === 'POST') {
          if (!canRun) throw fail(403, 'Your role may not run AI actions on this POV.');
          const b = await readBody(req);
          const l = await loaded();
          const plan = ai.plan(raw, l, { action: b.action, projectIds: b.projectIds ?? [], severities: b.severities ?? [], tenantAvailable: await tenantLeft() });
          const { selected, ...shown } = plan;
          if (parts[3] === 'plan') return send(res, 200, { plan: shown });
          if (!b.confirm || Number(b.credits) !== plan.credits) throw fail(409, `Confirm the run: it costs ${plan.credits} credits.`);
          const result = await ai.run(raw, opps.connection(id), plan, user);
          const what = plan.action === 'triage' ? 'AI Triage' : 'AI Remediation';
          audit.record(user, 'credits', `${raw.customer}: ${what} on ${result.sent} finding${result.sent === 1 ? '' : 's'} (${plan.severities.join(', ').toLowerCase()}), ${result.charged} credits`, { oppId: id, failed: result.failed, jobs: result.jobs });
          opps.mutate({ ...user, role: 'admin' }, id, s, (o) => (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `Ran ${what} on ${result.sent} finding${result.sent === 1 ? '' : 's'}: ${result.charged} credits${result.failed ? `, ${result.failed} failed` : ''}` }));
          monitor.refresh(id, { force: true }).catch(() => {});
          notify({ id });
          return send(res, 200, { result, ...state() });
        }
      }
      // ——— Added too late to follow: what happened, then done; or still running, and followed as any other ———
      if (sub === 'late' && m === 'POST') {
        const opp = viewOpp(user, id);
        if (!opps.canEdit(user, opp, s)) throw fail(403, 'Only the POV’s SE, their manager or an Admin explains this.');
        if (!lateOpen(opp)) throw fail(409, 'This POV is not waiting for an explanation.');
        const b = await readBody(req);
        let said = '';
        if (b.track) {
          said = 'Added late, still running: followed as any other POV from now on';
          opps.mutate(user, id, s, (o) => {
            o.late = { ...(o.late ?? {}), track: { at: new Date().toISOString(), by: user.id } };
            (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: said });
          });
        } else {
          // On a copy first: what is refused leaves nothing behind.
          const next = structuredClone(opp);
          said = saveLate(next, b, user);
          opps.mutate(user, id, s, (o) => {
            o.late = next.late;
            (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: said.slice(0, 400) });
          });
          if (next.late.done) opps.update(user, id, { stage: 'completed', povResult: next.late.result }, s);
        }
        audit.record(user, 'opportunity', `${opp.customer}: ${said}`, { oppId: id });
        const boss = users.get(users.get(opp.ownerId)?.managerId);
        if (opps.get(id).late?.done && boss && boss.id !== user.id) notices.add(boss.id, { oppId: id, kind: 'late-pov', text: `${opp.customer}: ${user.name} said what happened on the POV and marked it done`, key: `latepov|${id}` });
        return done(opps.get(id));
      }
      // ——— Won without a POV: how, in the SE's words ———
      if (sub === 'won-no-pov' && m === 'POST') {
        const opp = viewOpp(user, id);
        if (!opps.canEdit(user, opp, s)) throw fail(403, 'Only the POV’s SE, their manager or an Admin explains this.');
        const b = await readBody(req);
        let said = '';
        opps.mutate(user, id, s, (o) => {
          said = saveWon(o, b, user);
          (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: said });
        });
        audit.record(user, 'opportunity', `${opp.customer}: ${said}`, { oppId: id });
        const boss = users.get(users.get(opp.ownerId)?.managerId);
        if (boss && boss.id !== user.id) notices.add(boss.id, { oppId: id, kind: 'pov-cancel', text: `${opp.customer}: ${user.name} said how it was won without a POV`, key: `wonnopov|${id}|${opps.get(id).wonNoPov.at}` });
        return done(opps.get(id));
      }
      // ——— The POV task cancelled in Salesforce: the SE's explanation, and the manager who read it ———
      if (sub === 'pov-cancel' && m === 'POST') {
        const opp = viewOpp(user, id);
        if (!cancelOpen(opp)) throw fail(409, 'This POV is not waiting for an explanation.');
        const b = await readBody(req);
        const c = opp.povCancel;
        if (!parts[3]) {
          if (!opps.canEdit(user, opp, s)) throw fail(403, 'Only the POV’s SE, their manager or an Admin explains this.');
          if (c.explainedAt) throw fail(409, 'It is explained already: a manager reads it now.');
          let said = '';
          opps.mutate(user, id, s, (o) => {
            // On a copy first: what is refused leaves nothing behind.
            const next = structuredClone(o);
            said = saveExplanation(next, b, trialOfPov(o), user);
            o.povCancel = next.povCancel;
            (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: said.slice(0, 400) });
          });
          audit.record(user, 'opportunity', `${opp.customer}: ${said}`, { oppId: id });
          cancelSync(id);
          const now = opps.get(id);
          if (cancelOpen(now) && now.povCancel.explainedAt) for (const r of cancelReaders(now)) if (r.id !== user.id) notices.add(r.id, { oppId: id, kind: 'pov-cancel', text: `${now.customer}: ${user.name} explained the cancelled POV task. Read it, then cancel the POV or send it back`, key: `povcancelread|${id}|${now.povCancel.explainedAt}` });
          return done(now);
        }
        if (!(user.role === 'admin' || opps.canDirect(user, opp))) throw fail(403, 'Only the SE’s manager or an Admin cancels it, once they have read the explanation.');
        if (!c.explainedAt) throw fail(409, 'The SE has not explained it yet.');
        if (parts[3] === 'approve') {
          if (b.read !== c.explainedAt) throw fail(409, 'Read the explanation first: it may have changed since this page was opened.');
          closeCancelled(id, user, 'manager');
          if (opp.ownerId && opp.ownerId !== user.id) notices.add(opp.ownerId, { oppId: id, kind: 'pov-cancel', text: `${user.name} read your explanation and cancelled the POV of ${opp.customer}`, key: `povcanceldone|${id}|${c.explainedAt}` });
          return done(opps.get(id));
        }
        if (parts[3] === 'return') {
          const why = text(b.note, 1000);
          if (!why) throw fail(400, 'Say what is missing in the explanation.');
          opps.mutate({ ...user, role: 'admin' }, id, s, (o) => {
            Object.assign(o.povCancel, { explainedAt: null, returned: { note: why, by: user.id, byName: user.name, at: new Date().toISOString() } });
            (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `Sent the explanation back: ${why}`.slice(0, 400) });
          });
          audit.record(user, 'opportunity', `${opp.customer}: sent the cancelled POV’s explanation back: ${why.slice(0, 200)}`, { oppId: id });
          if (opp.ownerId !== user.id) notices.add(opp.ownerId, { oppId: id, kind: 'pov-cancel', text: `${user.name} asks more about the cancelled POV of ${opp.customer}: ${why.slice(0, 160)}`, key: `povcancelback|${id}|${Date.now()}` });
          return done(opps.get(id));
        }
        throw fail(404, 'Not found.');
      }
      // ——— Troubleshooting: the reports now, what Kendra holds, the screen and the POV's log, in one file ———
      if (sub === 'sf-check') {
        viewOpp(user, id);
        const raw = opps.get(id);
        if (!opps.canEdit(user, raw, s)) throw fail(403, 'Only the POV’s SE, their manager or an Admin can troubleshoot it.');
        const sfId = id18(opportunityIdOf(raw.salesforceUrl) || raw.salesforce?.id || '');
        const reps = sfReports();
        const plan = Object.keys(REPORTS).map((kind) => {
          const download = sfId && reps[kind]?.url ? exportLink(reps[kind], sfId) : '';
          return { kind, label: REPORTS[kind], download, why: download ? '' : !sfId ? 'The POV has no valid Salesforce opportunity link.' : `No link to the ${REPORTS[kind]} is set (Get Salesforce data, an Admin).` };
        });
        const paused = db.read('sfpause', null) > new Date().toISOString() ? db.read('sfpause', null) : null;
        if (m === 'GET') return send(res, 200, { sfId, reports: plan, pausedUntil: paused, helperRules: HELPER_RULES, helperNeed: HELPER_MIN });
        if (m !== 'POST') throw fail(405, 'Not allowed.');
        let b;
        try {
          b = JSON.parse((await readRaw(req, 12 * 1048576)).toString('utf8')) ?? {};
        } catch (e) {
          throw e.status ? e : fail(400, 'Not readable.');
        }
        if (b.limit && !paused) db.write('sfpause', new Date(Date.now() + 60 * 60_000).toISOString());
        const at = new Date().toISOString();
        const texts = {};
        const reports = [];
        for (const p of plan) {
          const g = b.reports?.[p.kind];
          const ok = g?.ok === true && typeof g.text === 'string' && Boolean(p.download);
          if (ok) texts[p.kind] = g.text;
          reports.push(await readOne(p.kind, { url: p.download, ok, text: ok ? g.text : '', why: p.why || text(g?.why, 300) }, raw));
        }
        const held = sfHeld(raw);
        const diag = diagnose(raw, reports, { held });
        povLog.add([{ id, level: diag.findings.some((f) => f.level === 'bad') ? 'warn' : 'info', text: `troubleshooting by ${user.name}: ${diag.findings.map((f) => f.text).join(' ')}` }]);
        const p = gate.pov(id);
        const life = raw.tenant ? monitor.tenantLife(id) : null;
        const facts = {
          opportunity: Object.fromEntries(['id', 'customer', 'name', 'stage', 'salesforceUrl', 'sfTaskUrl', 'startDate', 'endDate', 'closeQuarter', 'acvUsd', 'toolchain', 'createdAt', 'updatedAt', 'sfHeldAt', 'sfNamedAt', 'povCancel', 'late'].map((k) => [k, raw[k] ?? null])),
          se: users.get(raw.ownerId)?.name ?? '',
          salesforce: raw.salesforce ?? null,
          tenant: raw.tenant ? { life } : null,
          meddicGate: { decision: gateDecide(raw), lastCheck: p.lastCheck ?? null, error: p.error ?? '' },
          reportsPutOnThisPov: db.read('sfimports', []).filter((x) => x.matched.some((y) => y.id === id)).map((x) => ({ at: x.at, file: x.file, by: x.by, columns: x.columns, row: x.matched.find((y) => y.id === id) })),
        };
        const trailed = (await trail.search('changes', { match: (r) => r.opp === id || r.detail?.oppId === id, limit: 300 })).records;
        const short = sfId.slice(0, 15);
        const log = [
          ...povLog.read(id),
          ...(raw.history ?? []).filter((h) => /salesforce/i.test(h.what ?? '')).map((h) => ({ at: h.at, text: `history: ${h.what}` })),
          ...trailed.map((r) => ({ at: r.at, text: `audit: ${r.byName || 'Kendra'}: ${r.what}` })),
          // The shared Salesforce log names other POVs too: only for who may read it.
          ...(short && readsSalesforce(user) ? db.read('sflog', []).filter((l) => l.text.includes(short)).map((l) => ({ ...l, text: `Salesforce log: ${l.text}` })) : []),
          ...(Array.isArray(b.lines) ? b.lines : []).slice(0, 200).map((l) => ({ at: /^\d{4}-\d{2}-\d{2}T/.test(l?.at ?? '') ? String(l.at).slice(0, 30) : at, text: `this read: ${text(l?.text, 1000)}` })),
        ];
        const files = troubleFiles({ opp: raw, version: VERSION, by: user.name, at, reports, texts, diag, held, log, screen: String(b.screen ?? '').slice(0, 100_000), facts });
        const { default: JSZip } = await import('jszip');
        const zip = new JSZip();
        for (const [n, t] of Object.entries(files)) zip.file(n, t);
        audit.record(user, 'opportunity', `${raw.customer}: downloaded the troubleshooting file`, { oppId: id });
        const safe = (t) => String(t).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60);
        return send(res, 200, { findings: diag.findings, compare: diag.compare, name: `Kendra troubleshooting ${safe(raw.customer)} ${at.slice(0, 16).replace(/[:T]/g, '-')}.zip`, zip: (await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })).toString('base64') });
      }
      // ——— SFDC data: what the Salesforce reports say about the POV, MEDDIC and the gate ———
      if (sub === 'sfdc') {
        viewOpp(user, id);
        let raw = opps.get(id);
        const canEdit = opps.canEdit(user, raw, s);
        const canOverride = canEdit && (!raw.povCancel || user.role === 'admin' || opps.canDirect(user, raw));
        const view = () => {
          const sf = raw.salesforce ?? null;
          const owner = users.get(raw.ownerId);
          const running = raw.stage === 'pov';
          const d = gateDecide(raw);
          const p = gate.pov(id);
          const sfId = opportunityIdOf(raw.salesforceUrl) || sf?.id || '';
          return {
            sf,
            // The toolchain, each field with its “Other …” field.
            tools: Object.fromEntries(Object.keys(SF_OTHER).map((k) => [k, sfToolOf(sf, k).text])),
            labels: SF_LABELS,
            meddic: meddicOf(sf),
            meddicTips: meddicSuggestions(raw),
            flags: sfFlagsOf(sf, { running, ownerName: owner?.name ?? '', tenant: raw.tenant ? monitor.tenantLife(raw.id) : null, stage: raw.stage, hasApma: hasApmaOf(raw) })
              // As on the to-do list: a POV that is completed is not asked for its toolchain any more.
              .filter((f) => raw.stage !== 'completed' || f.key !== 'tools'),
            updates: sfUpdatesOf(raw, { ownerName: owner?.name ?? '' }),
            taskUrl: taskUrlOf(raw.salesforceUrl, raw.salesforce?.taskId),
            oppUrl: raw.salesforceUrl || (sfId ? oppLinkOf(sfId) : ''),
            partner: isVia(raw),
            contact: { ...signsOf(raw), lead: raw.techContact?.lead ?? '', partner: raw.techContact?.partner ?? '', at: raw.techContact?.at ?? null, person: partnerPeople(raw)[0] ?? null, canAnswer: canEdit || opps.canDirect(user, raw), customer: raw.customer },
            gate: { state: d.state, why: d.why, applies: gateApplies(raw), disabled: (p.disabled ?? []).length, disabledUsers: canEdit ? (p.disabled ?? []).map((x) => x.email || x.username) : [], since: p.since ?? null, lastCheck: p.lastCheck ?? null, error: p.error ?? '', override: d.override, history: [...(p.history ?? [])].reverse().slice(0, 20) },
            canOverride, cancelled: Boolean(d.cancelled), comments: readComments(sf?.taskComments),
            overrideDays: OVERRIDE_DAYS,
            canTrouble: canEdit,
            links: { pov: reportLink(sfReports().pov, sfId), meddic: reportLink(sfReports().meddic, sfId) },
            sfId,
          };
        };
        if (m === 'GET' && !parts[3]) return send(res, 200, view());
        // Who the main technical contact is (the SE with the customer, or a partner), and who someone in the tenant is.
        if (['contact', 'who'].includes(parts[3]) && m === 'POST') {
          if (!canEdit && !opps.canDirect(user, raw)) throw fail(403, 'Only the POV’s SE, their manager or an Admin says this.');
          const b = await readBody(req);
          if (parts[3] === 'contact' && !['direct', 'partner', ''].includes(b.lead)) throw fail(400, 'Say who the main technical contact is: you, or a partner.');
          if (parts[3] === 'who' && (!text(b.key, 200) || !['customer', 'partner', 'other', ''].includes(b.is))) throw fail(400, 'Say who they are: the customer, a partner or someone else.');
          let said = '';
          opps.mutate({ ...user, role: 'admin' }, id, s, (o) => {
            said = parts[3] === 'contact' ? setContact(o, b) : setWho(o, b.key, b.is);
            if (said) (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: said.slice(0, 400) });
          });
          if (said) audit.record(user, 'opportunity', `${raw.customer}: ${said}`, { oppId: id });
          raw = opps.get(id);
          notify({ id });
          return send(res, 200, view());
        }
        if (parts[3] === 'override') {
          if (!canOverride) throw fail(403, raw.povCancel ? 'The POV task is cancelled in Salesforce: only the SE’s manager or an Admin can keep the tenant open.' : 'Only the POV’s SE, their manager or an Admin can keep the tenant open.');
          if (m === 'POST') {
            const b = await readBody(req);
            const o = gate.setOverride(raw, { reason: b.reason, until: b.until }, user).override;
            audit.record(user, 'tenant', `${raw.customer}: MEDDIC gate override until ${o.until}: ${o.reason}`, { oppId: id });
            opps.mutate({ ...user, role: 'admin' }, id, s, (x) => (x.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `MEDDIC gate: tenant kept open until ${o.until} (${o.reason.slice(0, 200)})` }));
          } else if (m === 'DELETE') {
            gate.clearOverride(raw, user);
            audit.record(user, 'tenant', `${raw.customer}: MEDDIC gate override removed`, { oppId: id });
          } else throw fail(405, 'Not allowed.');
          await gateRun(opps.get(id), user).catch((e) => errorLog.write('meddic-gate', String(e.message).slice(0, 200)));
          return send(res, 200, view());
        }
        if (parts[3] === 'check' && m === 'POST') {
          if (!canEdit) throw fail(403, 'Not allowed.');
          await gateRun(opps.get(id), user);
          return send(res, 200, view());
        }
        throw fail(404, 'Not found.');
      }
      // ——— MZ: load findings, AI on all of them, follow it ———
      if (sub === 'lmz') {
        viewOpp(user, id);
        const raw = opps.get(id);
        const canRun = opps.canEdit(user, raw, s) && users.can(user, 'ai.run', s);
        const conn = () => {
          if (!raw.tenant) throw fail(400, 'Connect a Checkmarx One tenant first (the Tenant tab).');
          return opps.connection(id);
        };
        const tenantLeft = async () => {
          try {
            const info = await (clientFor ?? ((c) => new CxClient(c)))(conn()).request('/api/credits/info', { retries: 1 });
            return Number.isFinite(Number(info?.available)) ? Number(info.available) : null;
          } catch {
            return null;
          }
        };
        const view = () => {
          const kept = lmz.saved(id);
          const load = lmz.loaded(id);
          return { hasTenant: Boolean(raw.tenant), canRun, scope: kept.scope, summary: load ? lmz.summarise(load) : kept.summary, live: Boolean(load), findings: load ? load.findings.slice().sort((a, b) => SEV_RANK(a.severity) - SEV_RANK(b.severity) || (a.foundAt < b.foundAt ? 1 : -1)).slice(0, 300) : [], progress: lmz.progressOf(id), pool: ai.pool(raw), ledger: [...ai.ledger(id)].reverse().slice(0, 50).map(({ alternateIds, ...e }) => e), value: valueFor(raw), rates: ratesFor(db.read('settings', {}).valueRates ?? {}, raw.valueRates ?? {}) };
        };
        if (!parts[3] && m === 'GET') return send(res, 200, view());
        if (parts[3] === 'projects' && m === 'GET') return send(res, 200, { projects: await lmz.projects(raw, conn(), { force: url.searchParams.get('force') === '1' }) });
        if (parts[3] === 'branches' && m === 'GET') return send(res, 200, { branches: await lmz.branches(conn(), text(url.searchParams.get('project'), 100)) });
        if (parts[3] === 'load' && m === 'POST') {
          const b = await readBody(req);
          const load = await oneAtATime(`lmz|${id}`, 'A load of the findings', () => lmz.load(raw, conn(), { projectIds: b.projectIds, branchFor: b.branchFor ?? {}, days: Number(b.days) }));
          audit.record(user, 'tenant', `${raw.customer}: MZ loaded ${load.findings.length} finding${load.findings.length === 1 ? '' : 's'} from ${load.projects.length} project${load.projects.length === 1 ? '' : 's'} (last ${load.days} days)`, { oppId: id });
          return send(res, 200, view());
        }
        if (parts[3] === 'progress' && m === 'POST') {
          // Two people asking at once: the second gets what the first finds.
          if (!lightBusy.has(`lmzp|${id}`)) await oneAtATime(`lmzp|${id}`, 'A progress check', () => lmz.progress(raw, conn()));
          return send(res, 200, view());
        }
        if ((parts[3] === 'plan' || parts[3] === 'run') && m === 'POST') {
          if (!canRun) throw fail(403, 'Your role may not run AI actions on this POV.');
          const b = await readBody(req);
          const loaded = lmz.forAi(id);
          const severities = Array.isArray(b.severities) && b.severities.length ? b.severities : ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
          const plan = ai.plan(raw, loaded, { action: b.action, projectIds: [], severities, tenantAvailable: await tenantLeft() });
          const { selected, ...shown } = plan;
          if (parts[3] === 'plan') return send(res, 200, { plan: shown });
          if (!b.confirm || Number(b.credits) !== plan.credits) throw fail(409, `Confirm the run: it costs ${plan.credits} credits.`);
          const result = await oneAtATime(`lmz|${id}`, 'An AI run', () => ai.run(raw, conn(), plan, user));
          const sentIds = new Set(ai.ledger(id).filter((e) => ['charged', 'not-charged'].includes(e.outcome)).flatMap((e) => e.alternateIds ?? []));
          lmz.track(id, plan.action, selected.filter((r) => sentIds.has(r.alternateId)));
          const what = plan.action === 'triage' ? 'AI Triage' : 'AI Remediation';
          audit.record(user, 'credits', `${raw.customer}: MZ ${what} on ${result.sent} finding${result.sent === 1 ? '' : 's'}, ${result.charged} credits`, { oppId: id, failed: result.failed, jobs: result.jobs });
          opps.mutate({ ...user, role: 'admin' }, id, s, (o) => (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `MZ: ${what} on ${result.sent} finding${result.sent === 1 ? '' : 's'}, ${result.charged} credits${result.failed ? `, ${result.failed} failed` : ''}` }));
          monitor.refresh(id, { force: true }).catch(() => {});
          notify({ id });
          return send(res, 200, { result, ...view() });
        }
        if (parts[3] === 'report' && m === 'GET') {
          let cg = null;
          if (raw.tenant) {
            try {
              const data = await guard.read(raw, opps.connection(id));
              cg = { budgets: guard.status(id, data), breakdown: guard.breakdown(data, lmz.saved(id).scope?.days ?? 30), pool: data.pool };
            } catch {}
          }
          const v = view();
          const html = lightReport({ opp: raw, orgName: settings().orgName || 'Kendra', ...v, creditGuard: cg, by: user.name });
          audit.record(user, 'export', `${raw.customer}: downloaded the MZ report`, { oppId: id });
          return file(res, `${raw.customer} - MZ ${stampOf(new Date(), url.searchParams.get('tz'))}.html`, 'text/html; charset=utf-8', html, { 'Cache-Control': 'no-store' });
        }
      }
      // ——— CG: budgets on the tenant's credits ———
      if (sub === 'guard') {
        viewOpp(user, id);
        const raw = opps.get(id);
        const canEdit = opps.canEdit(user, raw, s);
        if (!raw.tenant) {
          if (!parts[3] && m === 'GET') return send(res, 200, { hasTenant: false, canEdit, budgets: [], restrictions: [] });
          throw fail(400, 'Connect a Checkmarx One tenant first (the Tenant tab).');
        }
        const days = [7, 10, 30].includes(Number(url.searchParams.get('days'))) ? Number(url.searchParams.get('days')) : 30;
        const view = async (force = false) => {
          const data = await guard.read(raw, opps.connection(id), { force });
          const auto = canEdit && !lightBusy.has(`guard|${id}`) ? await oneAtATime(`guard|${id}`, 'A restriction or lift', () => guard.enforce(raw, opps.connection(id), data)).catch(() => []) : [];
          for (const r of auto) audit.record({ id: '', name: 'CG', role: 'system' }, 'credits', `${raw.customer}: CG restricted ${r.budget}: ${r.targets.map((t) => `${t.label} (${t.what})`).join('; ')}`, { oppId: id });
          const st = guard.state(id);
          return { hasTenant: true, canEdit, readAt: data.readAt, activityOk: data.activityOk, errors: data.errors, pool: data.pool, days, breakdown: guard.breakdown(data, days), budgets: guard.status(id, data), targets: guard.targets(data), restrictions: st.restrictions.slice().reverse().slice(0, 50).map((r) => ({ ...r, targets: r.targets.map(({ before, clientUuid, ...t }) => t) })) };
        };
        if (!parts[3] && m === 'GET') return send(res, 200, await view(url.searchParams.get('force') === '1'));
        if (!canEdit) throw fail(403, 'Only the POV’s SE, their managers or an Admin may change its budgets.');
        if (parts[3] === 'budgets' && (m === 'POST' || m === 'PUT')) {
          const b = await readBody(req);
          const data = await guard.read(raw, opps.connection(id));
          const saved = guard.saveBudget(id, { ...b, id: m === 'PUT' ? parts[4] : undefined }, user, guard.targets(data));
          audit.record(user, 'credits', `${raw.customer}: CG budget ${m === 'PUT' ? 'changed' : 'set'}: ${saved.kind === 'ai' ? 'AI Triage & Remediation' : saved.kind === 'fusion' ? 'Fusion' : 'all credits'} for ${saved.scope === 'tenant' ? 'the whole tenant' : `${saved.scope} ${saved.target.label}`}, ${saved.credits} credits over ${saved.days} days${saved.enforce ? ', restricts by itself' : ''}`, { oppId: id });
          return send(res, 200, await view());
        }
        if (parts[3] === 'budgets' && m === 'DELETE' && parts[4]) {
          const gone = guard.removeBudget(id, parts[4]);
          audit.record(user, 'credits', `${raw.customer}: CG budget removed (${gone.scope === 'tenant' ? 'whole tenant' : `${gone.scope} ${gone.target.label}`})`, { oppId: id });
          return send(res, 200, await view());
        }
        if (parts[3] === 'restrict' && m === 'POST' && parts[4]) {
          const data = await guard.read(raw, opps.connection(id), { force: true });
          const r = await oneAtATime(`guard|${id}`, 'A restriction or lift', () => guard.restrict(raw, opps.connection(id), parts[4], user, data));
          audit.record(user, 'credits', `${raw.customer}: CG restricted ${r.budget}: ${r.targets.map((t) => `${t.label} (${t.what})`).join('; ')}`, { oppId: id, problems: r.problems });
          return send(res, 200, { restricted: { targets: r.targets.length, problems: r.problems }, ...(await view()) });
        }
        if (parts[3] === 'lift' && m === 'POST' && parts[4]) {
          const r = await oneAtATime(`guard|${id}`, 'A restriction or lift', async () => guard.lift(raw, opps.connection(id), parts[4], user, await guard.read(raw, opps.connection(id), { force: true })));
          audit.record(user, 'credits', `${raw.customer}: CG lifted a restriction: ${r.lifted} given back${r.problems.length ? `; not given back: ${r.problems.join('; ')}` : ''}`, { oppId: id });
          return send(res, 200, { lifted: r, ...(await view(true)) });
        }
      }
      if (sub === 'results' && m === 'GET' && url.searchParams.get('final')) {
        const opp = viewOpp(user, id);
        const last = finals(id)[0];
        if (!last) throw fail(404, 'This POV has no final results yet: it gets one when it is marked successful.');
        const html = db.vault.readFile(path.join(resultsDir(id), last.file)).toString('utf8');
        if (url.searchParams.get('download')) return file(res, `${opp.customer} - POV results (final, kept ${stampOf(Number.isFinite(Date.parse(last.at)) ? new Date(last.at) : new Date(), url.searchParams.get('tz'))}).html`, 'text/html; charset=utf-8', html, { 'Cache-Control': 'no-store' });
        const nonce = randomBytes(12).toString('base64');
        return send(res, 200, html.replace('<script>', `<script nonce="${nonce}">`), { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src data:; media-src data:; frame-ancestors 'self'` });
      }
      if (sub === 'results' && m === 'POST' && parts[3] === 'freeze') {
        const opp = viewOpp(user, id);
        if (!opps.canEdit(user, opps.get(id), s)) throw fail(403, 'You can view this POV but not keep its results.');
        freezeResults(opp.id, user);
        return done(opps.get(id));
      }
      if (sub === 'results' && m === 'GET') {
        const opp = viewOpp(user, id);
        const nonce = randomBytes(12).toString('base64');
        const html = resultsPage(resultsData(opp), { nonce });
        if (url.searchParams.get('download')) return file(res, `${opp.customer} - POV results ${stampOf(new Date(), url.searchParams.get('tz'))}.html`, 'text/html; charset=utf-8', resultsPage(resultsData(opp)), { 'Cache-Control': 'no-store' });
        return send(res, 200, html, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src data:; media-src data:; frame-ancestors 'self'` });
      }
      // The RW report: the POV guide as one interactive page (goals and success criteria, toolchain, platform, plan, team).
      if (sub === 'rw' && m === 'GET') {
        const opp = viewOpp(user, id);
        const make = (nonce = '') => rwReport(placed(opp), resultsData(opp), { owner: users.get(opp.ownerId), catalog, texts: deckFor(opp).tpl?.texts ?? {}, nonce });
        if (url.searchParams.get('download')) return file(res, `${opp.customer} - POV guide (RW report) ${stampOf(new Date(), url.searchParams.get('tz'))}.html`, 'text/html; charset=utf-8', make(), { 'Cache-Control': 'no-store' });
        const nonce = randomBytes(12).toString('base64');
        return send(res, 200, make(nonce), { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src data:; frame-ancestors 'self'` });
      }
      // The evidence check (Tenant tab, •••): why a criterion shows as seen or not, to send to whoever looks into it.
      if (sub === 'evidence-check' && m === 'GET') {
        const opp = viewOpp(user, id);
        audit.record(user, 'opportunity', `Downloaded the evidence check of ${opp.customer}`);
        return file(res, `${opp.customer} - evidence check ${stampOf(new Date(), url.searchParams.get('tz'))}.json`, 'application/json', JSON.stringify(evidenceCheck(opp), null, 2), { 'Cache-Control': 'no-store' });
      }
      if (sub === 'deck' && m === 'GET') {
        const opp = viewOpp(user, id);
        if (opp.stage !== 'completed') throw fail(409, 'The final presentation is made once the POV is marked completed: every success criterion with its evidence, or why it was not completed.');
        return file(res, `${opp.customer} - POV results ${stampOf(new Date(), url.searchParams.get('tz'))}.pptx`, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', await deckOf(opp, url.searchParams.get('style')), { 'Cache-Control': 'no-store' });
      }
      // The POV work-in-progress deck, in the team's template when there is one.
      if (sub === 'wip' && m === 'GET') {
        const opp = viewOpp(user, id);
        const { tpl, file: design } = deckFor(opp, url.searchParams.get('template'));
        const buf = await wipDeck(placed(opp), { story: resultsData(opp), owner: users.get(opp.ownerId), catalog, screenshots: shotsOf(opp), logos: logosOf(opp), template: design, layout: tpl?.layout, texts: tpl?.texts ?? {}, variants: tpl?.variants });
        // Made new on every click; the name says when, in the downloader's time zone, so copies never get mixed up.
        return file(res, `${opp.customer} - POV WIP ${stampOf(new Date(), url.searchParams.get('tz'))}.pptx`, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buf, { 'Cache-Control': 'no-store' });
      }
      // The APMA assessment: the PDF read into the POV (optional; it fills the APMA slide), kept encrypted.
      if (sub === 'apma' && m === 'POST') {
        const buf = await readRaw(req, 25 * 1048576);
        const a = readApma(buf);
        const name = text(decodeURIComponent(req.headers['x-file-name'] ?? 'APMA report.pdf'), 200);
        const other = forAnotherCustomer(a, viewOpp(user, id).customer);
        const opp = opps.update(user, id, { apma: { ...a, file: { name, at: new Date().toISOString() } } }, fullSettings());
        db.vault.writeFile(path.join(dataDir, 'apma', `${id.replace(/[^0-9a-f-]/gi, '')}.pdf`), buf, { keepPrevious: false });
        return send(res, 200, { opportunity: publicOpp(placed(opp)), apma: opp.apma, found: a.found, otherCustomer: other });
      }
      if (sub === 'apma' && m === 'GET') {
        const opp = viewOpp(user, id);
        const p = path.join(dataDir, 'apma', `${id.replace(/[^0-9a-f-]/gi, '')}.pdf`);
        if (!opp.apma?.file || !fs.existsSync(p)) return send(res, 404, { error: 'No APMA report on this POV.' });
        return file(res, opp.apma.file.name || 'APMA report.pdf', 'application/pdf', db.vault.readFile(p));
      }
      if (sub === 'apma' && m === 'DELETE') {
        const opp = opps.update(user, id, { apma: null }, fullSettings());
        fs.rmSync(path.join(dataDir, 'apma', `${id.replace(/[^0-9a-f-]/gi, '')}.pdf`), { force: true });
        return send(res, 200, { opportunity: publicOpp(placed(opp)) });
      }
      // Publish the POV's documents to its SharePoint site.
      if (sub === 'sharepoint' && m === 'POST') {
        const opp = viewOpp(user, id);
        if (!opps.canEdit(user, opps.get(id), fullSettings())) throw fail(403, 'Only those who may edit this POV publish its documents.');
        if (!opp.sharepointUrl) throw fail(400, 'Add the POV’s SharePoint site link first (Edit details).');
        const b = await readBody(req);
        const want = new Set(Array.isArray(b.what) ? b.what : ['wip', 'deck', 'results']);
        const stamp = new Date().toISOString().slice(0, 10);
        const files = [];
        const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
        if (want.has('wip')) {
          const tpl = fs.existsSync(WIP_TEMPLATE) ? db.vault.readFile(WIP_TEMPLATE) : null;
          files.push({ name: `${opp.customer} - POV WIP ${stamp}.pptx`, type: PPTX, data: await wipDeck(placed(opp), { story: resultsData(opp), owner: users.get(opp.ownerId), catalog, screenshots: shotsOf(opp), logos: logosOf(opp), template: tpl }) });
        }
        if (want.has('deck') && opp.stage !== 'completed') throw fail(409, 'The final presentation is published once the POV is marked completed.');
        if (want.has('deck')) files.push({ name: `${opp.customer} - POV results ${stamp}.pptx`, type: PPTX, data: await deckOf(opp) });
        if (want.has('results')) files.push({ name: `${opp.customer} - POV results ${stamp}.html`, type: 'text/html', data: Buffer.from(resultsPage(resultsData(opp))) });
        if (want.has('rw')) files.push({ name: `${opp.customer} - POV guide ${stamp}.html`, type: 'text/html', data: Buffer.from(rwReport(placed(opp), resultsData(opp), { owner: users.get(opp.ownerId), catalog, texts: deckFor(opp).tpl?.texts ?? {} })) });
        if (!files.length) throw fail(400, 'Pick at least one document.');
        const r = await sharepoint.publish(spConfig(), { siteUrl: opp.sharepointUrl, customer: opp.customer, files });
        opps.mutate({ ...user, role: 'admin' }, id, fullSettings(), (o) => {
          o.sharepointPublished = { at: new Date().toISOString(), by: user.name, folder: r.folder, files: r.files };
          (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `Published to SharePoint: ${r.files.map((f) => f.name).join(', ')}` });
        });
        audit.record(user, 'sharepoint', `${opp.customer}: published ${r.files.length} document${r.files.length === 1 ? '' : 's'} to SharePoint (${r.folder})`, { oppId: id });
        notify({ id });
        return send(res, 200, r);
      }
      // The POV's meetings as calendar invites: one recurring invite for the whole series (accept once, every meeting is
      // in the calendar) or one file per meeting; the SE opens it in Outlook or Google Calendar and sends it from there.
      if (sub === 'calendar' && m === 'POST') {
        const opp = viewOpp(user, id);
        const b = await readBody(req);
        const tz = String(url.searchParams.get('tz') || 'UTC').slice(0, 64);
        const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time ?? '') ? b.time : '10:00';
        const minutes = [15, 30, 45, 60, 90, 120, 180].includes(Number(b.minutes)) ? Number(b.minutes) : 60;
        const owner = users.get(opp.ownerId);
        const one = b.sessionId ? (opp.sessions ?? []).filter((x) => x.id === b.sessionId && x.type !== 'followup_email') : null;
        const list = one ?? upcoming(opp);
        if (!list.length) throw fail(400, one ? 'That meeting is no longer there.' : 'No meetings are planned from today on. Add the dates under Sessions first.');
        const stamp = stampOf(new Date(), tz);
        const opts = { owner, tz, defaultTime: time, defaultMinutes: minutes };
        const safe = (t) => String(t).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80);
        audit.record(user, 'opportunity', `Downloaded ${one ? 'a meeting invite' : b.series === false ? `${list.length} meeting invites` : `the meeting series invite (${list.length} meetings)`} (${opp.customer})`, { oppId: id });
        if (one || b.series !== false) {
          const cal = calendar(opp, list, { ...opts, series: !one });
          return file(res, `${opp.customer} - Checkmarx POV ${one ? safe(list[0].title || list[0].date) : 'meetings'} ${stamp}.ics`, 'text/calendar; charset=utf-8; method=REQUEST', cal.text, { 'Cache-Control': 'no-store' });
        }
        const { default: JSZip } = await import('jszip');
        const zip = new JSZip();
        for (const s of list) zip.file(`${s.date} ${safe(s.title || 'Meeting')}.ics`, calendar(opp, [s], { ...opts, series: false }).text);
        return file(res, `${opp.customer} - Checkmarx POV meetings ${stamp}.zip`, 'application/zip', await zip.generateAsync({ type: 'nodebuffer' }), { 'Cache-Control': 'no-store' });
      }
      if (sub === 'calendar' && m === 'GET') {
        const opp = viewOpp(user, id);
        return send(res, 200, { meetings: upcoming(opp).map((s) => ({ id: s.id, date: s.date, time: s.time || '', minutes: s.minutes || 60, title: s.title, type: s.type })), invitees: invitees(opp, users.get(opp.ownerId)), left: (opp.stakeholders ?? []).filter((p) => p.invite !== false && !p.email).map((p) => p.name) });
      }
      // The customer evidence pack: each criterion, how it was proven, who saw it, its timeline; screenshots at the end.
      if (sub === 'evidence-pack' && m === 'GET') {
        const opp = viewOpp(user, id);
        const stamp = stampOf(new Date(), url.searchParams.get('tz'));
        const html = evidencePack(opp, { accountManager: ftrAccountManagerOf(opp) ?? '', owner: users.get(opp.ownerId), timeline: (c) => timelineWithNames(c, opp), screenshots: shotsOf(opp), org: settings().orgName, stamp, categories: catalog.categories() });
        if (url.searchParams.get('download')) {
          audit.record(user, 'opportunity', `Downloaded the evidence pack (${opp.customer})`, { oppId: id });
          return file(res, `${opp.customer} - POV evidence pack ${stamp}.html`, 'text/html; charset=utf-8', html, { 'Cache-Control': 'no-store' });
        }
        return send(res, 200, html, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:", 'Cache-Control': 'no-store' });
      }
      if (sub === 'report' && m === 'GET') {
        const opp = viewOpp(user, id);
        const html = successReport(opp, { accountManager: ftrAccountManagerOf(opp) ?? '', owner: users.get(opp.ownerId), live: opp.tenant ? monitor.live(id) : null, evidence: evidenceOf(opp), org: settings().orgName, categories: catalog.categories() });
        if (url.searchParams.get('download')) return file(res, `${opp.customer} - POV success criteria ${stampOf(new Date(), url.searchParams.get('tz'))}.html`, 'text/html; charset=utf-8', html, { 'Cache-Control': 'no-store' });
        return send(res, 200, html, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:" });
      }
      if (sub === 'salesforce' && parts[3] === 'log' && m === 'POST') {
        const opp = viewOpp(user, id);
        if (!opps.canEdit(user, opp, s)) throw fail(403, 'You can view this opportunity but not log it to Salesforce.');
        const b = await readBody(req);
        let entry;
        if (b.kind === 'task' || b.kind === 'note') {
          const list = b.kind === 'task' ? 'tasks' : 'notes';
          const item = (opp[list] ?? []).find((x) => x.id === b.itemId);
          if (!item) throw fail(404, `No such ${b.kind}.`);
          entry = b.kind === 'task'
            ? { kind: item.done ? 'Task completed' : 'Task', title: item.title, due: item.due ?? '', lines: [item.notes ?? ''].filter(Boolean), itemKind: 'tasks', itemId: item.id }
            : { kind: 'Note', title: String(item.text ?? '').split('\n')[0].slice(0, 90), lines: [String(item.text ?? '')], itemKind: 'notes', itemId: item.id };
        } else entry = sfStatus(opp);
        return send(res, 200, await sfLog(user, opp, entry));
      }
      if (sub === 'email' && parts[3] === 'draft' && m === 'POST') {
        const opp = viewOpp(user, id);
        const b = await readBody(req);
        const template = TEMPLATES[b.template] ? b.template : 'blank';
        const out = draft(template, opp, { owner: users.get(opp.ownerId), live: opp.tenant ? monitor.live(id) : null, catalog });
        return send(res, 200, { template, ...out });
      }
      if (sub === 'email' && parts[3] === 'send' && m === 'POST') {
        const opp = viewOpp(user, id);
        if (!opps.canEdit(user, opp, s)) throw fail(403, 'You can view this opportunity but not email from it.');
        need(user, 'mail.send');
        const b = await readBody(req);
        const msg = cleanMessage(b);
        const outside = outsiders(msg);
        if (outside.length) throw fail(409, `Kendra does not send to anyone outside the team (${outside.slice(0, 3).join(', ')}${outside.length > 3 ? '…' : ''}): download the email (.eml) and send it from your own mail.`);
        let messageId;
        if (b.attachDeck && opp.stage !== 'completed') throw fail(409, 'The final presentation is attached once the POV is marked completed.');
        const attachments = b.attachDeck ? [{ filename: `${opp.customer} - POV results.pptx`, content: await deckOf(opp) }] : [];
        const notesOf = notesAttachment(opp, b.attachNotes);
        if (notesOf) attachments.push(notesOf.file);
        const own = sendsOwn(user);
        try {
          const sf = sfAddressOf(user.id);
          if (own) await sharepoint.sendMail(spConfig(), user.email, { ...msg, bcc: sf?.copy ? [sf.address] : [] }, attachments);
          else messageId = await mailer.send(msg, { replyTo: user.email, attachments, bcc: sf?.copy ? [sf.address] : [] });
        } catch (error) {
          throw fail(error.status ?? 502, `The email was not sent: ${scrubText(error.message)}`);
        }
        mailer.record({ oppId: id, by: user.id, status: 'sent', template: text(b.template, 20), ...msg, messageId, from: own ? user.email : undefined, attachments: attachments.map((a) => a.filename) });
        opps.mutate({ ...user, role: 'admin' }, id, s, (o) => (o.history ??= []).push({ at: new Date().toISOString(), by: user.id, what: `Emailed "${msg.subject}" to ${msg.to.join(', ')}${own ? ` from ${user.email}` : ''}` }));
        if (notesOf) markNotesSent(user, id, notesOf.session.id, 'Emailed the notes of "%s"');
        return done();
      }
      if (sub === 'email' && parts[3] === 'eml' && m === 'POST') {
        const opp = viewOpp(user, id);
        const b = await readBody(req);
        const msg = cleanMessage(b);
        if (b.attachDeck && opp.stage !== 'completed') throw fail(409, 'The final presentation is attached once the POV is marked completed.');
        const attachments = b.attachDeck ? [{ filename: `${opp.customer} - POV results.pptx`, content: await deckOf(opp) }] : [];
        const notesOf = notesAttachment(opp, b.attachNotes);
        if (notesOf) attachments.push(notesOf.file);
        // The draft opened in the SE's own mail: the reminder ends, as the SE is sending it from there.
        if (notesOf && opps.canEdit(user, opp, s)) markNotesSent(user, id, notesOf.session.id, 'Drafted the notes email of "%s" (.eml with the PDF)');
        mailer.record({ oppId: id, by: user.id, status: 'downloaded', template: text(b.template, 20), ...msg, attachments: attachments.map((a) => a.filename) });
        // Gmail opens no .eml: the page opens its compose window with this, the files saved beside it.
        if (b.as === 'gmail') return send(res, 200, { ...msg, files: attachments.map((a) => ({ name: a.filename, type: a.contentType ?? '', b64: Buffer.from(a.content).toString('base64') })) });
        return file(res, `${opp.customer} - ${msg.subject}.eml`.slice(0, 120), 'message/rfc822', await toEml(msg, user.email, attachments));
      }
      if (sub === 'logs' && parts[3] && parts[4] && m === 'GET') {
        const opp = viewOpp(user, id);
        need(user, 'tenant.logs');
        const log = await scanLog(opps.connection(opp.id), parts[3], parts[4]);
        return file(res, `${opp.tenant.tenant}-${parts[3]}-${parts[4]}.log`, 'text/plain; charset=utf-8', log);
      }
      if (sub === 'sbom' && m === 'GET') {
        // The SBOM evidence: made from the newest completed scan that ran SCA (or the one asked for).
        const opp = viewOpp(user, id);
        if (!opp.tenant) return send(res, 409, { error: 'Connect the tenant first.' });
        const snap = monitor.snapshot(opp.id);
        const scans = [...(snap?.scans ?? []), ...(snap?.older ?? [])].filter((s) => /completed|partial/i.test(s.status) && (s.engines ?? []).includes('sca')).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        const asked = text(url.searchParams.get('scan'), 80);
        const scan = asked ? scans.find((s) => s.id === asked) ?? { id: asked } : scans[0];
        if (!scan) return send(res, 409, { error: 'No completed SCA scan on this tenant yet: run one, then make the SBOM.' });
        const format = url.searchParams.get('format') === 'spdx' ? 'spdx' : 'cyclonedx';
        const sbom = await exportSbom(new CxClient(opps.connection(opp.id)), scan.id, format);
        audit.record(user, 'opportunity', `Made a ${format === 'spdx' ? 'SPDX' : 'CycloneDX'} SBOM for ${opp.customer}`);
        const name = `${opp.customer} - SBOM ${format === 'spdx' ? 'SPDX' : 'CycloneDX'}${scan.projectName ? ` - ${scan.projectName}` : ''}.json`.replace(/[\\/:*?"<>|]/g, '-').slice(0, 150);
        return file(res, name, 'application/json; charset=utf-8', sbom);
      }
      if (sub === 'troubleshoot' && m === 'GET') {
        const opp = viewOpp(user, id);
        need(user, 'tenant.logs');
        return file(res, `${opp.tenant?.tenant ?? 'tenant'}-troubleshooting-${new Date().toISOString().slice(0, 10)}.txt`, 'text/plain; charset=utf-8', await troubleshootBundle(opp));
      }
    }
    return send(res, 404, { error: 'Not found.' });
  }

  /** Everything the results page shows, for one opportunity. */
  /** A criterion's timeline with each person's name (Kendra for what the tenant did). */
  function timelineWithNames(c, opp) {
    return criterionTimeline(c, opp).map((e) => ({ at: e.at, kind: e.kind, what: e.what, by: e.by ? users.get(e.by)?.name ?? 'Former member' : e.byName || 'Kendra' }));
  }

  function resultsData(raw) {
    const opp = placed(raw);
    const snap = opp.tenant ? monitor.snapshot(opp.id) : null;
    const evidence = evidenceOf(opp);
    const groups = Object.fromEntries([...catalog.categories(), ['custom', 'Other']]);
    const history = opp.history ?? [];
    const completed = [...history].reverse().find((h) => /Marked the POV successful|→ POV completed/.test(h.what));
    const criteria = (opp.criteria ?? [])
      .filter((c) => c.status !== 'na')
      .map((c) => {
        const cap = c.capabilityId || c.capRef ? catalog.get(c.capabilityId || c.capRef) : null;
        const rule = { detect: { ...(cap?.detect ?? {}), engines: [...(cap?.detect?.engines ?? []), ...(c.engines ?? [])], origins: [...(cap?.detect?.origins ?? []), ...(c.origins ?? [])] } };
        const b = c.capabilityId ? bank.forCapability(c.capabilityId) : null;
        return {
          id: c.id,
          capabilityId: c.capabilityId,
          title: c.title,
          goal: c.goal || b?.goal || '',
          statement: c.statement || b?.title || c.title,
          test: [c.test, b?.test, cap?.proof].find((t) => t && t.trim().toLowerCase() !== String(c.title ?? '').trim().toLowerCase()) || '',
          benefit: c.benefit || b?.benefit || '',
          milestone: c.milestone ?? '',
          refs: c.refs ?? '',
          group: groups[c.category] ?? 'Other',
          priority: c.priority,
          state: stateOf(c),
          demo: c.demo ? { ...c.demo, by: c.demo.by ? users.get(c.demo.by)?.name ?? '' : '', video: demoVideoData(opp.id, c) } : null,
          ai: AI_POWERED.has(c.capabilityId),
          cxName: cap?.cxName ?? '',
          proof: cap?.proof ?? '',
          tech: cap?.tech ?? '',
          notes: c.notes,
          evidenceLink: c.evidenceLink,
          confirmedAt: c.confirmedAt,
          confirmedBy: c.confirmedBy ? users.get(c.confirmedBy)?.name ?? '' : '',
          evidence: evidence[c.id],
          // How it was proven, as kept when it was completed: by the tenant (with what and where), or by a person.
          autoProof: c.status === 'met' && c.statusSource === 'tenant' ? c.autoProof ?? null : null,
          statusSource: c.statusSource ?? '',
          confirmNote: c.confirmNote ?? '',
          shownTo: c.status === 'met' ? c.shownTo ?? [] : [],
          notMet: c.status === 'not_met' ? c.notMet ?? null : null,
          scans: opp.tenant ? provingScans(rule, monitor.provingSnapshot(opp.id)) : [],
          timeline: history.filter((h) => h.what.includes(`"${c.title}"`)).map((h) => ({ at: h.at, what: h.what.replace(`"${c.title}": `, '').replace(` "${c.title}"`, ''), by: users.get(h.by)?.name ?? '' })),
        };
      });
    return {
      org: settings().orgName,
      customer: opp.customer,
      name: opp.name,
      owner: users.get(opp.ownerId),
      team: povTeam(opp, users.get(opp.ownerId), ftrAccountManagerOf(opp) ?? ''),
      startDate: opp.startDate,
      endDate: opp.endDate,
      stage: opp.stage,
      povResult: opp.povResult ?? '',
      completedAt: completed?.at ?? opp.outcome?.closedAt ?? null,
      generatedAt: new Date().toISOString(),
      progress: progressOf(opp),
      value: valueFor(raw),
      platform: platformView(opp, catalog),
      flow: flowView(opp, catalog, opp.tenant ? monitor.provingSnapshot(opp.id) : null, opp.tenant ? monitor.live(opp.id).summary : null),
      criteria,
      ...storyOf(opp, criteria, snap),
      tenant: opp.tenant ? monitor.live(opp.id).summary : null,
      analytics: opp.tenant ? monitor.analytics(opp.id) : null,
      tenantEvidence: opp.tenant ? tenantEvidence(monitor.snapshot(opp.id)) : null,
      sessions: [...(opp.sessions ?? [])].sort((a, b) => a.date.localeCompare(b.date)).map((x) => ({ date: x.date, title: x.title, type: SESSION_TYPES[x.type] ?? '' })),
      next: nextStepsOf(opp).slice(0, 8),
    };
  }

  /**
   * The report's story: the POV's business goals with their criteria and progress, and the expansion — what was
   * proven and can be rolled out, and what on the platform comes next (the closest to the proven goals first).
   */
  function storyOf(opp, criteria, snap) {
    const keys = [...(opp.goals ?? []).map((g) => g.key)];
    for (const c of criteria) if (c.goal && !keys.includes(c.goal)) keys.push(c.goal);
    const goals = keys
      .map((key) => {
        const g = (opp.goals ?? []).find((x) => x.key === key) ?? bank.goal(key);
        if (!g) return null;
        const list = criteria.filter((c) => c.goal === key);
        return { key, title: g.title, statement: g.statement ?? '', driver: g.driver ?? '', measures: g.measures ?? [], ids: list.map((c) => c.id), total: list.length, done: list.filter((c) => ['done', 'demo'].includes(c.state)).length };
      })
      .filter((g) => g && g.total);
    const others = criteria.filter((c) => !c.goal || !goals.some((g) => g.key === c.goal));
    if (others.length && goals.length) goals.push({ key: 'other', title: 'Further criteria', statement: 'Agreed with the team during the POV.', ids: others.map((c) => c.id), total: others.length, done: others.filter((c) => ['done', 'demo'].includes(c.state)).length });
    const inPov = new Set(criteria.map((c) => c.capabilityId).filter(Boolean));
    const platformCats = new Set(['code', 'supply', 'aisc', 'runtime', 'agents', 'aspm']);
    const goalRank = (k) => (goals.some((g) => g.key === k) ? 0 : 1);
    const next = catalog
      .list()
      .filter((c) => platformCats.has(c.category) && !inPov.has(c.id))
      .map((c) => {
        const b = bank.forCapability(c.id);
        return { id: c.id, name: c.name, group: (catalog.categories().find(([k]) => k === c.category) ?? [, ''])[1], goal: b?.goal ? bank.goal(b.goal)?.title ?? '' : '', benefit: library.capability(c.id)?.what?.split(/(?<=\.)\s/)[0] || b?.benefit || c.proof || '', isNew: Boolean(c.isNew), rank: goalRank(b?.goal) };
      })
      .sort((a, b) => a.rank - b.rank || Number(b.isNew) - Number(a.isNew));
    const live = opp.tenant ? monitor.live(opp.id).summary : null;
    const proven = criteria.filter((c) => ['done', 'demo'].includes(c.state));
    return {
      goals,
      expansion: {
        proven: proven.map((c) => c.statement || c.title).slice(0, 12),
        projects: live?.projects ?? null,
        integrations: (live?.origins ?? []).map((o) => o.name),
        people: live?.users?.total ?? null,
        organisation: opp.discovery?.teamSize ?? '',
        next: next.slice(0, 9),
      },
    };
  }

  /** The results presentation: Classic (Kendra's own design), or Team (the WIP design, in the team's template). */
  function deckOf(opp, style = null) {
    // The POV's presentation template (or one asked for: a template id, or the older 'classic' / 'team').
    const own = db.read('deckTemplates', []);
    const orgId = db.read('deckDefaults', { org: null }).org;
    const pick = style === 'classic' ? 'builtin-classic' : style === 'team' ? (own.find((t) => t.id === orgId) ?? own[0])?.id ?? 'builtin-meridian' : style;
    const { tpl, file: design } = deckFor(opp, pick);
    if (!tpl?.classic) return wipDeck(placed(opp), { story: resultsData(opp), owner: users.get(opp.ownerId), catalog, screenshots: shotsOf(opp), logos: logosOf(opp), template: design, mode: 'results', live: opp.tenant ? monitor.live(opp.id) : null, layout: tpl?.layout, texts: tpl?.texts ?? {}, variants: tpl?.variants });
    const snap = opp.tenant ? monitor.snapshot(opp.id) : null;
    return finalDeck(opp, { owner: users.get(opp.ownerId), live: opp.tenant ? monitor.live(opp.id) : null, people: snap ? peopleActivity(snap) : null, evidence: evidenceOf(opp), categories: catalog.categories(), org: settings().orgName, catalog, flow: flowView(placed(opp), catalog, opp.tenant ? monitor.provingSnapshot(opp.id) : null, opp.tenant ? monitor.live(opp.id).summary : null), story: resultsData(opp) });
  }

  /** One text file: the tenant's read, every failed scan of the last 7 days and each failed engine's log. */
  async function troubleshootBundle(opp) {
    if (!opp.tenant) throw fail(400, 'Connect a Checkmarx One tenant first.');
    const snap = monitor.snapshot(opp.id);
    const live = monitor.live(opp.id);
    const lines = [`Kendra troubleshooting bundle — ${opp.customer} — tenant ${opp.tenant.tenant} (${opp.tenant.regionLabel})`, `Made ${new Date().toISOString()}`, `API ${opp.tenant.baseUrl}`, `Last read: ${snap?.at ?? 'never'} (${snap?.ms ?? '?'} ms)${live.error ? `; last error ${live.error.at}: ${live.error.message}` : ''}`, ...(snap?.errors ?? []).map((e) => `Part not read: ${e.part}: ${e.message}`), ''];
    const failed = (snap?.scans ?? []).filter((s) => /fail|partial/i.test(s.status)).slice(0, 10);
    lines.push(`${failed.length} failed or partial scan(s) in the last ${SCAN_WINDOW_DAYS} days${failed.length === 10 ? ' (newest 10)' : ''}`, '');
    const connection = opps.connection(opp.id);
    for (const s of failed) {
      lines.push('='.repeat(80), `Scan ${s.id} · ${s.projectName} · ${s.branch} · ${s.status} · ${s.createdAt} · by ${s.initiator || '?'} from ${s.origin || '?'}`, `Reason: ${s.reason || 'not said'}`);
      const engines = s.reason ? [...new Set(s.reason.split(';').map((x) => x.split(':')[0].trim().toLowerCase()).filter(Boolean))] : s.engines;
      for (const engine of engines.slice(0, 4)) {
        lines.push('-'.repeat(80), `Log: ${engine}`);
        try {
          const log = await scanLog(connection, s.id, engine);
          lines.push(log.length > 200_000 ? `${log.slice(-200_000)}\n[only the last 200 KB kept]` : log);
        } catch (error) {
          lines.push(`(not available: ${scrubText(error.message)})`);
        }
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  // ——— Weekly emails to the SEs and the account managers (src/chase.js) ———
  const chaseStore = () => ({ log: [], drafts: {}, emails: {}, ...structuredClone(db.read('chase', {})) });
  /** The emails to people whose POVs this manager sees: their own, and those sent within their team. */
  const chaseMine = (user, x) => user.role === 'admin' || x.by === user.id || users.isBelow(user, x.by);
  /** The new fields on this person's POVs, with how many have them filled. */
  const chaseFields = (user) => {
    const sfs = opps.raw().filter((o) => groupOf(o.stage) && !o.insightsOff && (user.role === 'admin' || o.ownerId === user.id || users.isBelow(user, o.ownerId))).map((o) => o.salesforce?.extra).filter(Boolean);
    return Object.entries(sfFields()).map(([label, x]) => ({ label, ask: x.ask, first: x.first, file: x.file, on: sfs.filter((e) => e[label]).length, filled: sfs.filter((e) => e[label]?.v).length })).filter((x) => x.on || x.ask).sort((a, b) => b.first.localeCompare(a.first) || a.label.localeCompare(b.label));
  };
  const chaseItems = (p) => p.povs.flatMap((x) => x.items.map((i) => ({ id: i.id, opp: x.id, customer: x.customer, field: i.field })));
  /** Everyone to write to: the SEs under this manager and the account managers of the POVs, each with what is open. */
  const chasePeople = (user, today, now = Date.now()) => {
    const st = chaseStore();
    const by = new Map();
    const at = (kind, key, name, more) => {
      if (!by.has(key)) by.set(key, { kind, key, name, cc: [], povs: [], ...more });
      return by.get(key);
    };
    const raw = opps.raw();
    // An account manager's address: the one a manager gave, a person in Kendra by that name, or as on any POV.
    const amMail = (name) => {
      const k = looseNm(name);
      const inSf = raw.find((o) => cleanEmail(o.salesforce?.ownerEmail) && looseNm(o.salesforce.owner) === k)?.salesforce.ownerEmail;
      const onPov = raw.flatMap((o) => o.stakeholders ?? []).find((p) => p.side === 'internal' && p.email && looseNm(p.name) === k)?.email;
      return st.emails[k] || cleanEmail(inSf) || personNamed(name)?.email || onPov || '';
    };
    const guess = (name) => {
      const d = String(user.email ?? '').split('@')[1];
      const w = String(name).toLowerCase().normalize('NFKD').replace(/[^a-z\s-]/g, '').trim().split(/\s+/).filter(Boolean);
      return d && d !== 'meridian.local' && w.length > 1 ? `${w[0]}.${w.at(-1)}@${d}` : '';
    };
    const asks = Object.entries(sfFields()).filter(([, x]) => x.ask).map(([label, x]) => ({ label, ask: x.ask }));
    const readAt = new Map();
    for (const opp of raw) {
      if (!groupOf(opp.stage) || opp.insightsOff || cancelOpen(opp)) continue;
      if (user.role !== 'admin' && opp.ownerId !== user.id && !users.isBelow(user, opp.ownerId)) continue;
      const owner = users.get(opp.ownerId);
      if (!owner) continue;
      const sf = opp.salesforce;
      const read = String(sf?.importedAt ?? '');
      readAt.set(opp.id, read);
      // Taken off by its manager, or marked done in Salesforce and not read since.
      const skip = (k) => isExcluded(opp, k) || Boolean(opp.todoDone?.[k] && !(read > opp.todoDone[k].at));
      const { se, am } = askedOf(opp, { seName: owner.name, today, now, tenant: opp.tenant ? monitor.tenantLife(opp.id) : null, hasApma: hasApmaOf(opp), asks, late: lateOpen(opp) || lateDone(opp), updates: sf ? sfUpdatesOf(opp, { ownerName: owner.name, now }) : [], tips: sf ? meddicSuggestions(opp) : {}, skip });
      const sfId = opportunityIdOf(opp.salesforceUrl) || sf?.id || '';
      const pov = { id: opp.id, customer: opp.customer, name: opp.name ?? '', stage: opp.stage, se: owner.name, readAt: read, links: { opp: opp.salesforceUrl || (sfId ? oppLinkOf(sfId) : ''), task: taskUrlOf(opp.salesforceUrl, sf?.taskId) || opp.sfTaskUrl || '', kendra: linkTo(`opp/${opp.id}`) } };
      const put = (p, items) => items.length && p.povs.push({ ...pov, items: items.map((i) => ({ ...i, opp: opp.id, id: itemId(opp.id, i) })) });
      if (owner.id !== user.id && owner.active !== false) put(at('se', `se:${owner.id}`, owner.name, { email: canMail(owner) ? owner.email : '' }), se);
      const amName = String(sf?.owner ?? '').trim() || (opp.stakeholders ?? []).find((p) => p.side === 'internal' && AM_ROLES.includes(p.povRole) && p.name)?.name || '';
      if (amName) {
        const email = amMail(amName);
        const p = at('am', `am:${looseNm(amName)}`, amName, { email, guess: email ? '' : guess(amName) });
        put(p, am);
        // The SE is copied: they help with the technical answers.
        if (am.length && owner.id !== user.id && canMail(owner) && !p.cc.includes(owner.email) && owner.email !== email) p.cc.push(owner.email);
      }
    }
    const order = { pov: 0, completed: 1, planned: 2 };
    return [...by.values()].map((p) => {
      p.povs.sort((a, b) => order[groupOf(a.stage)] - order[groupOf(b.stage)] || a.customer.localeCompare(b.customer));
      const open = p.povs.flatMap((x) => x.items);
      const progress = progressSince(st.log.filter((x) => x.key === p.key && chaseMine(user, x)), open, (id) => readAt.get(id) ?? '');
      const { last } = progress;
      // To send: never written to, a week since the last one, or its date passed with something still open.
      const state = !open.length ? 'clear' : !last ? 'new' : (progress.still && last.due < today) || now - Date.parse(last.at) >= 6.5 * 86_400_000 ? (progress.still ? 'remind' : 'new') : 'sent';
      return { ...p, n: open.length, urgent: open.filter((i) => i.level === 'bad').length, state, progress, drafted: Boolean(st.drafts[`${user.id}|${p.key}`]) };
    }).filter((p) => p.n || p.progress.last).sort((a, b) => b.urgent - a.urgent || b.n - a.n || a.name.localeCompare(b.name));
  };
  /** Told in Kendra, only who uses these emails: Monday morning, the week's are ready; after a date passed, the reminders. */
  const chaseNotices = (now = Date.now()) => {
    for (const id of new Set(chaseStore().log.map((x) => x.by))) {
      const u = users.get(id);
      if (!u || u.active === false || !readsSalesforce(u)) continue;
      const c = clockIn(tzOf(u), now);
      if (c.hour < hourOf(u) || c.weekday === 0 || c.weekday === 6) continue;
      const people = chasePeople(u, c.day, now);
      const say = (list) => [[list.filter((p) => p.kind === 'se').length, 'SE'], [list.filter((p) => p.kind === 'am').length, 'account manager']].filter(([n]) => n).map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`).join(' and ');
      const ready = people.filter((p) => ['new', 'remind'].includes(p.state));
      if (c.weekday === 1 && ready.length) notices.add(u.id, { kind: 'chase', text: `This week’s emails are drafted: ${say(ready)}`, key: `chase|${c.day}` });
      else {
        const late = people.filter((p) => p.state === 'remind' && p.progress.last.by === u.id);
        const due = late.map((p) => p.progress.last.due).sort().at(-1);
        if (late.length) notices.add(u.id, { kind: 'chase', text: `Still open after the date you gave: ${say(late)}. The reminders are drafted`, key: `chase-late|${due}` });
      }
    }
  };
  // ——— Weekly status drafts: each Monday, one per running POV, waiting in its Email tab ———
  function weeklyDrafts(now = new Date()) {
    if (!settings().weeklyDrafts || now.getUTCDay() !== 1) return;
    const week = now.toISOString().slice(0, 10);
    const all = fullSettings();
    if (all.lastWeeklyDrafts === week) return;
    for (const opp of opps.raw().filter((o) => o.stage === 'pov')) {
      const out = draft('weekly', opp, { owner: users.get(opp.ownerId), live: opp.tenant ? monitor.live(opp.id) : null, catalog });
      mailer.record({ oppId: opp.id, by: '', status: 'draft', template: 'weekly', to: out.to, cc: out.cc, subject: out.subject, body: out.body });
    }
    all.lastWeeklyDrafts = week;
    db.write('settings', all);
  }
  // ——— SE effectiveness, and the end-of-day emails: to each SE what to put right (or a thank-you), to supervisors a summary ———
  // The day's check of each SE (up to date or not, how many things, their score) is kept 400 days, with each streak.
  let seenOrigin = '';
  const linkTo = (hash) => `${publicUrl() || seenOrigin}/#/${hash}`;
  // The organisation's default: 8 in the morning, so the list is on top of the day's work. Each person's own time zone
  // and hour (their profile, or set by their supervisor) come first.
  const dailyCfg = () => ({ enabled: true, hour: 8, tz: process.env.TZ || 'UTC', weeklyOn: 5, alsoTo: [], ...(settings().dailyMail ?? {}) });
  const tzOf = (u) => (u?.prefs?.tz && validZone(u.prefs.tz) ? u.prefs.tz : dailyCfg().tz);
  const hourOf = (u) => (Number.isInteger(u?.prefs?.mailHour) ? u.prefs.mailHour : dailyCfg().hour);
  /** The days a person's emails come on, and the fewest a week their supervisor asks for. */
  const planOf = (u) => mailPlan(u, u?.managerId ? users.get(u.managerId) : null);
  /** Everyone below a person (for an Admin, everyone with a supervisor), with their days and the fewest asked of them. */
  const mailPeople = (who) => users.list()
    .filter((u) => u.active !== false && u.id !== who.id && u.managerId && users.isBelow(who, u.id))
    .map((u) => {
      const p = planOf(u);
      return { id: u.id, name: u.name, boss: users.get(u.managerId)?.name ?? '', days: p.days, picked: Boolean(p.own), min: p.min, own: p.minFrom === 'person' ? p.min : null, teamMin: cleanMin(users.get(u.managerId)?.prefs?.teamMailMin ?? null) ?? 5 };
    })
    .sort((a, b) => a.boss.localeCompare(b.boss) || a.name.localeCompare(b.name));
  const whenOf = (hour) => (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening');
  const clockIn = (tz, t = Date.now()) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
  };
  /** Whether an SE's daily emails are on: on for Kendra, and not turned off by their supervisor for the team. */
  const teamMailOn = (se) => dailyCfg().enabled !== false && users.get(se.managerId)?.prefs?.teamMail !== false;
  /** One SE today: their POVs with what to put right, their effectiveness, and whether all is up to date. */
  /** Everyone active under a person (their whole tree), for the team's to-dos. */
  const teamBelow = (who) => [...users.descendants(who.id)].map((uid) => users.get(uid)).filter((u) => u && u.active !== false);
  /** The other POVs with the same Salesforce opportunity ID (left from before each ID had to be unique). */
  /**
   * What the POV's Salesforce data lacks or gets wrong, as the SE's to-dos: the POV report a manager reads must be
   * complete and right (task and tenant dates, empty fields, toolchain, Technical status and its flags, MEDDIC).
   * The SE's name not found in Kendra is an Admin's to fix, not the SE's.
   */
  const SF_TODO_ACTION = 'Put it right in Salesforce (SFDC data shows what Salesforce has)';
  // A deal closed in Salesforce (won or lost) asks for nothing more than putting Kendra right (hygiene).
  const sfTodos = (opp, se, now) => [...hygieneOf(opp, now), ...(sfStageClosed(opp.salesforce?.stage) ? [] : sfTodosOf(opp, se, now))];
  const sfTodosOf = (opp, se, now) => {
    if (!opp.salesforce || ['won', 'lost', 'cancelled'].includes(opp.stage)) return [];
    // A completed POV is not asked for what comes before or during it (MEDDIC, the toolchain on the POV task).
    return sfFlagsOf(opp.salesforce, { running: opp.stage === 'pov', ownerName: se.name, now, tenant: opp.tenant ? monitor.tenantLife(opp.id) : null, stage: opp.stage, hasApma: hasApmaOf(opp) }).filter((f) => opp.stage !== 'completed' || !['meddic', 'tools'].includes(f.key))
      .filter((f) => f.key !== 'se' && !f.manager)
      .map((f) => ({ ...f, action: f.action ?? SF_TODO_ACTION, tab: 'sfdc' }));
  };
  /**
   * Hygiene for managers: the opportunity is won or lost (in Salesforce, or in Kendra) but the POV is still open in
   * Kendra, or its tenant is still active. Shown even on a closed POV: the tenant is what is left running.
   */
  const hygieneOf = (opp, now = Date.now()) => {
    if (opp.stage === 'cancelled') return [];
    const st = String(opp.salesforce?.stage ?? '');
    const won = /closed\s*won|^won\b/i.test(st) || opp.stage === 'won';
    const lost = !won && (/closed\s*lost|^lost\b/i.test(st) || opp.stage === 'lost');
    if (!won && !lost) return [];
    const label = won ? 'Won' : 'Lost';
    const out = [];
    if (!['completed', 'won', 'lost', 'cancelled'].includes(opp.stage)) out.push({ level: 'bad', key: 'won-lost-open', text: `${label} in Salesforce, but the POV is still ${STAGES[opp.stage] ?? opp.stage} in Kendra`, action: 'Close the POV in Kendra (close-out), or tell your manager why it stays open', tab: 'overview' });
    const life = opp.tenant ? monitor.tenantLife(opp.id) : null;
    const today = new Date(now).toISOString().slice(0, 10);
    // A closed POV's live tenant is its SE's tenant-close item (support case, or production); here only while open.
    const noPov = won ? wonItem(opp, now) : null;
    if (noPov) out.push(noPov);
    const closedPov = ['completed', 'won', 'lost', 'cancelled'].includes(opp.stage);
    if (!closedPov && !opp.tenantProduction && life?.answering && (!life.end || life.end >= today)) out.push({ level: 'bad', key: 'won-lost-tenant', text: `${label}, but the POV tenant is still active${life.end ? ` (licence to ${life.end})` : ''}`, action: won ? 'Move the customer to their production tenant and have the POV tenant closed, or tell your manager why it stays' : 'Have the POV tenant closed (support case), or tell your manager why it stays', tab: 'tenant' });
    return out;
  };
  /** The POV has its APMA in Kendra (POV plan & APMA). */
  const hasApmaOf = hasApma;
  // POVs by Salesforce opportunity ID, built once per change to the list (it was a pass over every POV for each POV).
  const bySfIdKept = new WeakMap();
  const sharedSfOf = (opp) => {
    const id = sfOppIdOf(opp);
    if (!id) return [];
    const all = opps.raw();
    let index = bySfIdKept.get(all);
    if (!index) {
      index = new Map();
      for (const o of all) {
        const k = sfOppIdOf(o);
        if (k) index.set(k, [...(index.get(k) ?? []), o]);
      }
      bySfIdKept.set(all, index);
    }
    return (index.get(id) ?? []).filter((o) => o.id !== opp.id).map((o) => o.customer);
  };
  /**
   * What the SE can mark done on the to-do list itself: what is done in Salesforce (Kendra sees it at the next
   * Salesforce read) and the support case for a closed POV's tenant. One marked done is gone until it can be checked
   * again; one still there after that comes back, saying so.
   */
  const todoKind = (i) => (i.key === 'tenant-close' ? 'case' : i.tab === 'sfdc' || i.key === 'sf-update' || i.key.startsWith('trial-') ? 'sf' : '');
  const todoMarked = (opp, i, now) => {
    const kind = todoKind(i);
    if (!kind) return [i];
    const d = opp.todoDone?.[i.key];
    if (d && kind === 'sf' && !(String(opp.salesforce?.importedAt ?? '') > d.at)) return [];
    if (d && kind === 'case' && now - Date.parse(d.at) < 7 * 86_400_000) return [];
    const back = d ? (kind === 'sf' ? ` — still so in Salesforce after you marked it done on ${d.at.slice(0, 10)}` : ` — support case raised on ${d.at.slice(0, 10)}, and the tenant still works`) : '';
    return [{ ...i, text: i.text + back, done: kind }];
  };
  // Team to do, My to do, the side menu's counts and the daily emails all ask for the same SE's list, often several
  // times a second (every open page asks again after each change): it is worked out once and kept until something is
  // saved, a tenant is read, or a minute passes (days left, lateness).
  const seTodayKept = new Map();
  /** The people in a POV's tenant, worked out once per read of it. */
  const tenantPeople = new WeakMap();
  const tenantPeopleOf = (id) => {
    const snap = monitor.snapshot(id);
    if (!snap) return [];
    if (!tenantPeople.has(snap)) tenantPeople.set(snap, peopleActivity(snap).users.map(({ email, username, name, enabled, lastActiveAt }) => ({ email, username, name, enabled, lastActiveAt })));
    return tenantPeople.get(snap);
  };
  /** Our own email domains, and the domains an SE said are a partner's (on any POV). */
  let partnersKept = { writes: -1, value: null };
  const knownContacts = () => {
    if (partnersKept.writes !== db.writes) partnersKept = { writes: db.writes, value: { inside: internalDomains(), partners: new Set(opps.raw().flatMap((o) => (o.contactWho ?? []).filter((x) => x.is === 'partner' && !x.key.includes('@')).map((x) => x.key))) } };
    return partnersKept.value;
  };
  /** What points at a partner on a POV (src/partner.js): people in its tenant who do not look like the customer's. */
  const signsOf = (opp) => contactSigns(opp, opp.tenant ? tenantPeopleOf(opp.id) : [], knownContacts());
  /** What the people reporting to this person wrote on their POVs and wait to have read: [{ id, customer, name, se, updates }]. */
  const reviewsFor = (who) =>
    opps
      .raw()
      .map((o) => [o, opps.toReview(o)])
      .filter(([o, list]) => list.length && opps.reviewerOf(o)?.id === who.id)
      .map(([o, list]) => ({ id: o.id, customer: o.customer, name: o.name ?? '', stage: o.stage, se: users.get(o.ownerId)?.name ?? '', updates: list.map((x) => ({ id: x.id, kind: x.kind, at: x.at, by: users.get(x.by)?.name ?? '', text: x.text.slice(0, 1000) })) }))
      .sort((a, b) => a.updates[0].at.localeCompare(b.updates[0].at));
  const seToday = (se, now) => {
    if (now !== undefined) return seTodayOf(se, now);
    const t = Date.now();
    const key = `${db.writes}|${monitor.stats.reads}|${monitor.stats.failures}|${Math.floor(t / 60_000)}|${se.name}|${se.managerId ?? ''}`;
    const hit = seTodayKept.get(se.id);
    if (hit?.key === key) return hit.value;
    const value = seTodayOf(se, t);
    seTodayKept.set(se.id, { key, value });
    return value;
  };
  const cancelItemOf = (opp) => cancelTodo(opp, trialOfPov(opp), (gate.pov(opp.id).disabled ?? []).length);
  const seTodayOf = (se, now = Date.now()) => {
    const owned = opps.raw().filter((o) => o.ownerId === se.id && !o.insightsOff);
    const list = owned.map((o) => ({ opp: o, row: row(o, now) }));
    // A finished POV comes back only for its tenant: still working after the POV closed.
    const closing = new Map(list.filter(({ opp }) => opp.tenant && ['completed', 'won', 'lost', 'cancelled'].includes(opp.stage)).map(({ opp }) => [opp.id, tenantCloseItem(opp, monitor.tenantLife(opp.id), { now })]).filter(([, it]) => it));
    // A won or lost POV still holding a live tenant stays on the list until it is put right (hygiene).
    const open = list.filter(({ opp }) => ['first_call', 'discovery', 'technical', 'on_hold', 'pov', 'completed'].includes(opp.stage) || closing.has(opp.id) || hygieneOf(opp).length);
    const povs = open.map(({ opp, row: r }) => ({
      id: opp.id,
      customer: opp.customer,
      name: opp.name ?? '',
      stage: opp.stage,
      link: linkTo(`opp/${opp.id}`),
      late: Boolean(opp.stage === 'pov' && opp.endDate && r.daysLeft !== null && r.daysLeft < 0),
      // A question for the SE, not something to put right: on the To do page only, never counted, emailed or against the streak.
      questions: [cancelOpen(opp) ? cancelItemOf(opp)?.waiting : lateOpen(opp) ? null : contactQuestion(opp, signsOf(opp))].filter((q) => q && !isExcluded(opp, q.key)),
      via: isVia(opp) ? viaName(opp) : '',
      // Its task cancelled in Salesforce: nothing is asked of it but that (and what the manager asked).
      items: (cancelOpen(opp) ? [cancelItemOf(opp)?.todo, ...complianceOf(opp, r, { now }).filter((i) => i.key.startsWith('manager-'))].filter(Boolean) : lateOpen(opp) || lateDone(opp) ? complianceOf(opp, r, { now }) : [...(closing.has(opp.id) ? [closing.get(opp.id)] : []), ...(() => {
        const u = opp.stage === 'cancelled' || sfStageClosed(opp.salesforce?.stage) ? [] : sfUpdatesOf(opp, { ownerName: se.name, now });
        return u.length ? [{ level: 'warn', key: 'sf-update', text: `Update Salesforce: ${u.map((x) => x.field).join(', ')}`, action: 'Kendra has the values ready to copy (SFDC data → Update in Salesforce)', tab: 'sfdc' }] : [];
      })(), ...stageTodos(opp, se), ...trialTodos(opp), ...sfTodos(opp, se, now), ...complianceOf(opp, r, { now, sharedWith: sharedSfOf(opp) })]).map((i) => ({ ...i, link: linkTo(`opp/${opp.id}/${i.tab}`) })).filter((i) => !isExcluded(opp, i.key)).flatMap((i) => todoMarked(opp, i, now)),
      excluded: excludedOf(opp),
    }));
    // Trials not in Kendra, won or lost in Salesforce, whose manager asked this SE to have the trial tenant disabled
    // (Trials not in Kendra tab): a card of its own, opening the opportunity in Salesforce, until the trial stops.
    // One a manager excluded is not asked for: only their Team to do shows it, with the way back.
    const trialsOff = [];
    const { rows: trialRows, dismissed: trialsDismissed } = sfTrials();
    for (const t of trialRows.filter((x) => x.disableAsk?.seId === se.id && trialRunning(x.trialStatus) && !povOfSfId(x.id))) {
      const off = trialsDismissed?.[t.id.slice(0, 15)];
      const res = /won/i.test(t.stage) ? 'won' : 'lost';
      const card = { id: `trial-${t.id}`, customer: t.account, name: t.name, stage: res, external: oppLinkOf(t.id), link: oppLinkOf(t.id), late: false };
      if (off) {
        trialsOff.push({ ...card, items: [], excluded: [{ key: 'trial-closed', text: 'Have the trial tenant disabled', reason: off.why, by: off.by, at: off.at }] });
        continue;
      }
      povs.push({ ...card, items: [{ level: 'bad', key: 'trial-closed', text: `Closed ${res} in Salesforce, but the trial is still ${t.trialStatus}: ${t.disableAsk.by} asked you to have the tenant disabled`, action: 'Raise a support case to disable the trial tenant, then set the Trial Status in Salesforce', how: res === 'won' ? 'The customer moves to their production tenant; the trial does not go on.' : 'The deal is lost: the trial tenant is disabled.', tab: '', href: oppLinkOf(t.id) }] });
    }
    const eff = effectivenessOf(list, { now });
    return { se, povs, trialsOff, items: povs.reduce((t, p) => t + p.items.length, 0), ok: povs.every((p) => !p.items.length), eff, running: open.filter(({ opp }) => opp.stage === 'pov').length, late: povs.filter((p) => p.late).length };
  };
  const seStore = () => ({ days: {}, streaks: {}, last: '', lastWeek: '', ...db.read('seDaily', {}) });
  /** The SEs: everyone active who owns a POV that is not closed. */
  const sesNow = () => users.list().filter((u) => u.active !== false && opps.raw().some((o) => o.ownerId === u.id && !o.insightsOff && ['first_call', 'discovery', 'technical', 'on_hold', 'pov', 'completed'].includes(o.stage)));
  /** Send as the supervisor: from their own Microsoft 365 mailbox when Kendra may, else from Kendra's address with their name and replies to them. */
  const deliver = async ({ to, from, msg }) => {
    if (from && sendsOwn(from)) return sharepoint.sendMail(spConfig(), from.email, { to: [to], subject: msg.subject, body: msg.text, html: msg.html });
    return mailer.send({ to: [to], cc: [], subject: msg.subject, body: msg.text, html: msg.html }, { replyTo: from?.email, fromName: from ? `${from.name} (via ${settings().orgName})` : '' });
  };
  const canMail = (u) => u?.email && !u.email.endsWith('@meridian.local') && u.active !== false;
  /** Who gets a supervisor's summary: the SEs' own supervisor, and the people the Admin added for that team (or for all). */
  const summaryFor = (st, ses, { weekly, day, now }) => {
    const weekDays = Object.keys(st.days).filter((d) => d <= day).sort().slice(-5);
    return ses.map((t) => {
      const hist = weekDays.map((d) => st.days[d]?.[t.se.id]).filter(Boolean);
      const before = Object.keys(st.days).filter((d) => d < (weekly ? weekDays[0] ?? day : day)).sort().pop();
      const earnedWeek = (st.streaks[t.se.id]?.badges ?? []).filter((b) => weekDays.includes(b.at)).map((b) => BADGES.find((x) => x.key === b.key)).filter(Boolean);
      return { name: t.se.name, ok: t.ok, items: t.items, schedule: t.eff.parts.find((p) => p.key === 'schedule'), streak: streakDays(st.streaks[t.se.id], day), badges: badgesHeld(st.streaks[t.se.id]), running: t.running, late: t.late, povs: t.povs, days: hist.length, okDays: hist.filter((h) => h.ok).length, earned: earnedWeek };
    });
  };
  /**
   * Each working day, at each person's own hour in their own time zone: the SE's check (kept for the streaks) and their
   * email; each supervisor's summary (and the week's, on the day set), at theirs. Run every 10 minutes; `force` sends now.
   */
  const dailyMails = async ({ force = false, now = Date.now() } = {}) => {
    const cfg = dailyCfg();
    const kept = seStore();
    // Before 1.0.154 one email went to everyone at once: the day it went counts as sent for all, so nobody gets two.
    const legacy = kept.sent ? null : kept.last;
    const st = { ...kept, sent: kept.sent ?? {} };
    // A person's emails come on their days; a supervisor's weekly summary on its own day, whatever theirs are.
    const onDay = (who, c) => Boolean(force) || !who || planOf(who).days.includes(c.weekday);
    const due = (key, who) => {
      const c = clockIn(tzOf(who), now);
      const ok = force || ((st.sent[key] ?? legacy) !== c.day && c.hour >= hourOf(who) && c.weekday !== 0 && c.weekday !== 6);
      return ok ? c : null;
    };
    const ready = mailer.configured || mailOwn().enabled;
    const org = settings().orgName;
    let sent = 0;
    const failed = [];
    let changed = false;
    // Each SE: the check, then their email.
    const checked = new Map();
    for (const se of sesNow()) {
      const c = due(`se:${se.id}`, se);
      if (!c) continue;
      const t = seToday(se, now);
      checked.set(se.id, t);
      st.days[c.day] = st.days[c.day] ?? {};
      let earned = [];
      if (!st.days[c.day][se.id]) {
        const step = streakStep(st.streaks[se.id], t.ok, c.day);
        st.streaks[se.id] = step.state;
        // Something urgent standing for 5 working days: their manager is told (an Admin when they have none).
        const b = behindStep(st.behind?.[se.id], t.povs, c.day);
        (st.behind ??= {})[se.id] = b.state;
        if (b.tell.length) {
          const boss = users.get(se.managerId);
          const to = (boss && boss.active !== false ? [boss] : users.list().filter((u) => u.role === 'admin' && u.active !== false && u.id !== se.id)).filter((u) => u.prefs?.teamBehind !== false);
          for (const u of to) notices.add(u.id, { kind: 'behind', text: behindText(se.name, b.tell), key: `behind|${se.id}|${c.day}` }, new Date(now));
          if (to.length) audit.record({ id: '', name: 'Kendra' }, 'notifications', `Told ${to.map((u) => u.name).join(', ')} that ${se.name} has ${b.tell.length} urgent thing${b.tell.length === 1 ? '' : 's'} waiting 5 working days or more`);
        }
        earned = step.earned;
        for (const bd of earned) trail.change({ by: '', byName: 'Kendra', role: '', type: 'badge', what: `${se.name} earned the ${bd.label} badge (every POV up to date for ${bd.days} days)` });
      }
      st.days[c.day][se.id] = { ok: t.ok, items: t.items };
      st.sent[`se:${se.id}`] = c.day;
      st.last = c.day > (st.last ?? '') ? c.day : st.last;
      changed = true;
      if (!cfg.enabled || !ready || !teamMailOn(se) || !canMail(se)) continue;
      // Not one of their days: the check and the streak are kept; a badge earned today is told in the next email.
      if (!onDay(se, c)) {
        if (earned.length) (st.untold ??= {})[se.id] = [...(st.untold?.[se.id] ?? []), ...earned.map((bd) => bd.key)];
        continue;
      }
      if (st.untold?.[se.id]) {
        earned = [...BADGES.filter((bd) => st.untold[se.id].includes(bd.key)), ...earned];
        delete st.untold[se.id];
      }
      const boss = users.get(se.managerId);
      const msg = seMail({ se, from: boss?.name ?? '', org, povs: t.povs, streak: { days: streakDays(st.streaks[se.id], c.day), best: st.streaks[se.id]?.best ?? 0 }, earned, portfolioLink: linkTo('dashboard'), when: whenOf(hourOf(se)), days: planOf(se).days });
      try {
        await deliver({ to: se.email, from: boss && canMail(boss) ? boss : null, msg });
        sent += 1;
        audit.record({ id: '', name: 'Kendra' }, 'notifications', `Emailed ${se.name} the ${whenOf(hourOf(se))} ${msg.ok ? 'thank-you' : `list (${t.items} to update)`} (${hourOf(se)}:00 ${tzOf(se)})`);
      } catch (e) {
        failed.push(se.name);
        errorLog.write('daily-mail', `To ${se.name}: ${String(e.message).slice(0, 200)}`);
      }
    }
    for (const d of Object.keys(st.days)) if (d < new Date(now - 400 * 86_400_000).toISOString().slice(0, 10)) delete st.days[d];
    // Each supervisor, about their own SEs; and whoever the Admin added (at the organisation's time).
    const all = sesNow();
    const todayOf = (se) => checked.get(se.id) ?? seToday(se, now);
    const targets = [];
    for (const boss of users.list().filter((u) => u.active !== false && u.prefs?.teamMail !== false)) {
      const mine = all.filter((se) => se.managerId === boss.id);
      if (mine.length) targets.push({ key: `sum:${boss.id}`, to: boss, who: boss, list: mine });
    }
    for (const extra of cfg.alsoTo ?? []) {
      const list = extra.team ? all.filter((se) => se.managerId === extra.team || users.descendants(extra.team).has(se.id)) : all;
      if (list.length) targets.push({ key: `sum:${extra.email}`, to: { name: extra.name || extra.email, email: extra.email }, who: null, list });
    }
    for (const x of targets) {
      const c = due(x.key, x.who);
      if (!c) continue;
      st.sent[x.key] = c.day;
      changed = true;
      if (!cfg.enabled || !ready || !canMail(x.to)) continue;
      const weekly = c.weekday === cfg.weeklyOn || force === 'weekly';
      const daily = onDay(x.who, c);
      if (!daily && !weekly) continue;
      if (weekly) st.lastWeek = c.day;
      const ses = x.list.map(todayOf);
      const weekFrom = Object.keys(st.days).filter((d) => d <= c.day).sort().slice(-5)[0] ?? c.day;
      const when = whenOf(hourOf(x.who));
      for (const isWeekly of [...(daily ? [false] : []), ...(weekly ? [true] : [])]) {
        const msg = summaryMail({ to: x.to, org, ses: summaryFor(st, ses, { weekly: isWeekly, day: c.day, now }), weekly: isWeekly, day: c.day, weekFrom, insightsLink: linkTo('insights'), reviews: x.who && !isWeekly ? reviewsFor(x.who).reduce((n, p) => n + p.updates.length, 0) : 0, todoLink: linkTo('todo'), when, days: x.who ? planOf(x.who).days : null });
        try {
          await deliver({ to: x.to.email, from: null, msg });
          sent += 1;
          audit.record({ id: '', name: 'Kendra' }, 'notifications', `Emailed ${x.to.name} the ${isWeekly ? 'weekly' : when} summary of ${ses.length} SE${ses.length === 1 ? '' : 's'}`);
        } catch (e) {
          failed.push(x.to.name);
          errorLog.write('daily-mail', `Summary to ${x.to.name}: ${String(e.message).slice(0, 200)}`);
        }
      }
    }
    if (changed) db.write('seDaily', st);
    if (!cfg.enabled || !ready) return { sent, failed, skipped: !cfg.enabled ? 'turned off' : 'no email server' };
    return { sent, failed };
  };
  const mailTick = setInterval(() => busyTrack('daily emails check', dailyMails).catch((e) => errorLog.write('daily-mail', String(e.message).slice(0, 200))), 10 * 60_000);
  mailTick.unref();
  const hourly = setInterval(() => busyTrack('hourly upkeep', () => {
    try {
      weeklyDrafts();
    } catch {}
    try {
      chaseNotices();
    } catch (e) {
      errorLog.write('weekly-emails', String(e.message).slice(0, 200));
    }
    try {
      noticeSweep();
    } catch (e) {
      errorLog.write('notifications', String(e.message).slice(0, 200));
    }
  }), 3600e3);
  hourly.unref();
  // The first look a few minutes after start (the tenants read by then), then each hour.
  if (startBackground) setTimeout(() => {
    try {
      noticeSweep();
    } catch {}
  }, 4 * 60_000).unref();

  // The page and its files (src/static-files.js): kept by the browser until a version changes them.
  const pageFiles = createStatic(PUBLIC, TYPES);
  const serveStatic = (req, res, url) => pageFiles(req, res, url, () => send(res, 404, { error: 'Not found.' }));

  // ——— Single sign-on (SAML 2.0): the identity provider signs people in ———
  async function samlRoute(req, res, url) {
    const htmlPage = (body, headers = {}) => send(res, 200, body, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', ...headers });
    try {
      if (req.method === 'GET' && url.pathname === '/saml/metadata') return send(res, 200, sso.metadata(), { 'Content-Type': 'application/samlmetadata+xml; charset=utf-8' });
      if (req.method === 'GET' && url.pathname === '/saml/login') return send(res, 302, '', { Location: await sso.loginUrl() });
      if (req.method === 'POST' && url.pathname === '/saml/acs') {
        let text_ = '';
        for await (const chunk of req) {
          text_ += chunk;
          if (text_.length > 1024 * 1024) throw fail(413, 'Too large.');
        }
        let who;
        try {
          who = await sso.verify(new URLSearchParams(text_).get('SAMLResponse'));
        } catch (error) {
          audit.record(null, 'auth', `Single sign-on refused: ${error.message}`);
          return htmlPage(movePage('/#/login?linked=none', 'Single sign-on failed', `${error.message} Ask an Admin, or sign in with your password if you have one.`));
        }
        const c = sso.config();
        let r;
        try {
          r = users.signInSso(who.email, { name: who.name, jit: c.jit, managerId: c.jitManagerId });
        } catch (error) {
          audit.record(null, 'auth', `Single sign-on refused for ${who.email}: ${error.message}`);
          return htmlPage(movePage('/#/login?linked=none', 'No access yet', error.message));
        }
        if (r.added) audit.record(r.user, 'people', `Added on their first single sign-on (${r.user.email})`);
        audit.record(r.user, 'auth', 'Signed in with single sign-on');
        return htmlPage(movePage('/#/', 'Signed in'), { 'Set-Cookie': sessionCookie(r.token, 30 * 86400) });
      }
      return send(res, 404, { error: 'Not found.' });
    } catch (error) {
      return send(res, error.status ?? 500, { error: error.message });
    }
  }

  // ——— Linked apps: one sign-in for Kendra and the FTR Credits Command Center ———
  const html = (res, body, headers = {}) => send(res, 200, body, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', ...headers });
  function linkRoute(req, res, url) {
    const l = linkSettings();
    const step = url.pathname.slice('/link/ftr'.length) || '/';
    if (!linkReady()) return html(res, movePage('/#/', 'Not linked', 'This Kendra is not linked to an FTR Credits Command Center: an Admin links them in Settings → Linked apps.'));
    const to = safePath(url.searchParams.get('to') || '/');
    const passFor = (u) => makePass({ key: l.key, from: 'kendra', to: 'ftr', email: u.email, name: u.name });
    const me = () => users.fromToken(cookie(req, 'cc_session'));
    // Kendra's menu: go to the FTR command center, signed in.
    if (step === '/' || step === '') {
      const u = me();
      if (!u) return html(res, movePage('/#/login', 'Sign in to Kendra first'));
      audit.record(u, 'auth', 'Opened the FTR Credits Command Center, signed in');
      return send(res, 302, '', { Location: `${l.ftrUrl}/link/kendra/in?pass=${makePassSafe(passFor(u))}&to=${encodeURIComponent(to)}` });
    }
    // The FTR command center asks who is signed in here. A redirect from another site carries no SameSite=Strict
    // cookie: one hop through a page of this site, and the cookie comes with it.
    if (step === '/authorize') return html(res, movePage(`/link/ftr/authorize2?to=${encodeURIComponent(to)}`, 'Checking your Kendra sign-in…'));
    if (step === '/authorize2') {
      const u = me();
      if (!u) return send(res, 302, '', { Location: `${l.ftrUrl}/link/kendra/none` });
      audit.record(u, 'auth', 'Signed in to the FTR Credits Command Center through Kendra');
      return send(res, 302, '', { Location: `${l.ftrUrl}/link/kendra/in?pass=${makePassSafe(passFor(u))}&to=${encodeURIComponent(to)}` });
    }
    // The FTR command center vouches for someone signed in there.
    if (step === '/in') {
      try {
        const who = readPass(url.searchParams.get('pass'), { key: l.key, me: 'kendra', from: 'ftr', used: usedPasses });
        const { token, user, added } = users.signInLinked(who.email, { name: who.name, domains: l.domains });
        if (added) {
          audit.record(user, 'people', `Added ${user.email} on their first sign-in through the FTR Credits Command Center`);
          if (l.teams) syncTeams(null).catch(() => {});
        }
        audit.record(user, 'auth', 'Signed in through the FTR Credits Command Center');
        return html(res, movePage(to === '/' ? '/#/' : to, 'Signed in'), { 'Set-Cookie': sessionCookie(token, 30 * 86400) });
      } catch (error) {
        audit.record(null, 'auth', `Refused a sign-in from the FTR Credits Command Center: ${error.message}`);
        return html(res, movePage('/#/login?linked=none', 'Could not sign you in', error.message));
      }
    }
    // Nobody signed in on the FTR side: Kendra's own sign-in, without asking again.
    if (step === '/none') return html(res, movePage('/#/login?linked=none', 'Sign in to Kendra'));
    return send(res, 404, { error: 'Not found.' });
  }
  const makePassSafe = (p) => encodeURIComponent(p);

  // ——— A copy of the backups on another machine (an Ubuntu server, a NAS): it pulls the newest checked backup with
  // its own key, on its own schedule. Nothing to mount into Kendra's container and nothing to restart. The records in
  // a backup stay encrypted and the key is never in it.
  const tokenHash = (t) => createHash('sha256').update(String(t)).digest();
  let pulling = false;
  function backupPull(req, res) {
    const cfg = db.read('backupPull', null);
    const given = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
    const ok = Boolean(cfg?.hash && given && timingSafeEqual(tokenHash(given), Buffer.from(cfg.hash, 'hex')));
    const ip = req.socket.remoteAddress ?? '';
    if (!ok) {
      audit.record(null, 'system', `A backup copy was refused (wrong or no key) from ${ip}`);
      return send(res, 401, { error: 'Not allowed: the key is missing, wrong or was replaced.' });
    }
    if (pulling) return send(res, 429, { error: 'A copy is already being sent. Try again in a minute.' }, { 'Retry-After': '60' });
    const newest = backupStore.list().find((b) => b.verified !== false);
    if (!newest) return send(res, 404, { error: 'No checked backup yet.' });
    pulling = true;
    res.writeHead(200, { 'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="kendra-backup-${newest.name}.tar.gz"`, 'Cache-Control': 'no-store', 'X-Backup-Name': newest.name });
    const tar = spawn('tar', ['-czf', '-', '-C', path.join(backupStore.root, newest.name), '.']);
    let bytes = 0;
    tar.stdout.on('data', (c) => (bytes += c.length));
    tar.stdout.pipe(res);
    const done = (fine) => {
      if (!pulling) return;
      pulling = false;
      const all = db.read('backupPull', null);
      if (all && fine) db.write('backupPull', { ...all, last: { at: new Date().toISOString(), ip, name: newest.name, bytes } });
      audit.record(null, 'system', fine ? `The backup ${newest.name} was copied to another machine (${ip}, ${Math.round(bytes / 1048576)} MB)` : `Copying the backup ${newest.name} to ${ip} stopped before the end`);
    };
    tar.on('close', (code) => done(code === 0));
    tar.on('error', () => (res.end(), done(false)));
    res.on('close', () => !res.writableFinished && done(false));
  }
  /** The SHA-256 of this server's public key, for curl --pinnedpubkey when its certificate is self-signed. */
  function ownKeyPin() {
    try {
      if (!cert) return '';
      const x = new X509Certificate(cert.options.cert ?? '');
      return `sha256//${createHash('sha256').update(x.publicKey.export({ type: 'spki', format: 'der' })).digest('base64')}`;
    } catch {
      return '';
    }
  }

  const handler = async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (draining && url.pathname.startsWith('/api/')) return send(res, 503, { error: 'Kendra is restarting. Try again in a few seconds.', restarting: true }, { 'Retry-After': '3' });
    if (url.pathname !== '/api/stream') {
      inFlight += 1;
      res.once('close', () => (inFlight -= 1));
    }
    if (url.pathname.startsWith('/api/')) logAccess(req, res, url);
    try {
      if (url.pathname === '/healthz') {
        // Healthy means the data can be read and written, not only that the port answers.
        try {
          db.read('users', []);
          fs.writeFileSync(path.join(dataDir, '.healthz'), String(Date.now()));
        } catch (error) {
          return send(res, 503, { ok: false, version: VERSION, error: `The data folder cannot be used: ${error.message}` });
        }
        return send(res, draining ? 503 : 200, { ok: !draining, restarting: draining || undefined, version: VERSION, reading: monitor.load(), memoryMb: Math.round(process.memoryUsage().rss / 1048576), signedIn: users.sessionCount });
      }
      // Where people open Kendra, for the links in emails when CC_PUBLIC_URL is not set.
      if (!seenOrigin && url.pathname.startsWith('/api/') && /^[\w.-]+(:\d+)?$/.test(req.headers.host ?? '')) seenOrigin = `${req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${req.headers.host}`;
      if (url.pathname.startsWith('/api/')) await busyTrack(`${req.method} ${url.pathname.replace(/[0-9a-f-]{36}/gi, ':id')}${req.headers['x-file-name'] ? ` (${String(req.headers['x-file-name']).slice(0, 80)}, ${Math.round(Number(req.headers['content-length'] || 0) / 1024)} KB)` : ''}`, () => acting.run({ req, rid: randomUUID(), path: url.pathname.replace(/[0-9a-f-]{36}/gi, ':id') }, () => api(req, res, url)));
      else if (req.method === 'GET' && url.pathname.startsWith('/link/ftr')) linkRoute(req, res, url);
      else if (req.method === 'GET' && url.pathname === '/backup/pull') backupPull(req, res);
      else if (url.pathname.startsWith('/saml/')) await samlRoute(req, res, url);
      else if (req.method === 'GET') serveStatic(req, res, url);
      else send(res, 405, { error: 'Method not allowed.' });
    } catch (error) {
      const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500;
      if (status === 500) {
        console.error(error);
        recentErrors.unshift({ at: new Date().toISOString(), path: url.pathname.replace(/[0-9a-f-]{36}/gi, ':id'), message: scrubText(String(error.message ?? error)).slice(0, 300) });
        recentErrors.length = Math.min(recentErrors.length, 50);
        errorLog.write('error', `${req.method} ${recentErrors[0].path} ${recentErrors[0].message}`);
      }
      if (!res.headersSent) send(res, status === 401 && !String(error.message).includes('match') ? 400 : status, { error: scrubText(String(error.message ?? error)) });
    }
  };
  const state_people = (only = null) => users.list().filter((u) => !only || only.has(u.id)).map((u) => ({ id: u.id, name: u.name }));

  /** Every API request, once it is answered: who, from where, what, which POV, how it ended, how long it took. */
  function logAccess(req, res, url) {
    const t0 = Date.now();
    res.on('close', () => {
      try {
        const u = users.fromToken(cookie(req, 'cc_session'));
        const as = u?.role === 'admin' ? users.get(users.viewingAs(cookie(req, 'cc_session')) ?? '') : null;
        const parts = url.pathname.split('/').filter(Boolean).slice(1);
        const oppId = parts[0] === 'opportunities' && /^[0-9a-f-]{36}$/i.test(parts[1] ?? '') ? parts[1] : null;
        const ip = (process.env.CC_TRUST_PROXY === 'true' && String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()) || req.socket.remoteAddress || '';
        trail.access({
          by: u?.id ?? '',
          byName: u ? `${u.name}${as ? ` (viewing as ${as.name})` : ''}` : res.auditEmail ? `sign-in as ${res.auditEmail}` : '',
          role: u?.role ?? '',
          ip: ip.replace(/^::ffff:/, ''),
          ua: shortAgent(req.headers['user-agent']),
          method: req.method,
          route: `/${parts.map((p, i) => (i > 0 && /^[0-9a-f-]{8,}$/i.test(p) ? ':id' : p)).join('/')}`,
          path: (url.pathname + url.search).slice(0, 300),
          status: res.statusCode,
          ms: Date.now() - t0,
          ...(oppId ? { opp: oppId, customer: opps.get(oppId)?.customer ?? '' } : {}),
        });
      } catch {}
    });
  }

  const tlsServer = cert
    ? https.createServer({ ...cert.options, minVersion: 'TLSv1.2' }, (req, res) => {
        // A real certificate: browsers are told to keep to HTTPS. (Not for a self-signed one: they would ignore it.)
        if (!cert.selfSigned) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
        return handler(req, res);
      })
    : null;
  const server = cert ? sharedPort(tlsServer) : http.createServer(handler);
  if (cert) {
    // A renewed certificate is taken without a restart.
    let reloadTimer = null;
    for (const f of cert.files)
      fs.watchFile(f, { interval: 60_000, persistent: false }, () => {
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(() => {
          try {
            tlsServer.setSecureContext({ ...cert.load(), minVersion: 'TLSv1.2' });
            console.log('[https] Certificate reloaded.');
          } catch (error) {
            console.error(`[https] The new certificate was not taken: ${error.message}`);
          }
        }, 2000);
      });
    server.on('close', () => cert.files.forEach((f) => fs.unwatchFile(f)));
  }
  server.tlsInfo = cert ? { selfSigned: cert.selfSigned, description: cert.description } : null;
  // ——— Demo videos: small (≤ 25 MB) MP4 or WebM, kept in the data folder, played in the app and embedded in the results page ———
  const MAX_VIDEO = 25 * 1048576;
  const VIDEO_TYPES = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
  // ——— POV screenshots: images the SE adds, each a slide of the decks (kept encrypted, like everything else) ———
  const shotPath = (oppId, sid) => path.join(dataDir, 'screenshots', oppId.replace(/[^0-9a-f-]/gi, ''), `${String(sid).replace(/[^0-9a-f-]/gi, '')}.img`);
  /** PNG or JPEG only, read from its first bytes (never from the name), with its size in pixels. */
  function imageInfo(buf) {
    if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { type: 'image/png', w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
      for (let i = 2; i + 9 < buf.length; ) {
        if (buf[i] !== 0xff) break;
        const marker = buf[i + 1];
        const len = buf.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { type: 'image/jpeg', w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
        i += 2 + len;
      }
      return { type: 'image/jpeg', w: 1600, h: 900 };
    }
    return null;
  }
  /** The POV's screenshots with their pictures, for the decks. */
  // The two logos on every presentation's cover: Checkmarx's (Settings → Branding) and the customer's (the POV's
  // Customer tab), each as a picture with its size, or null.
  function logosOf(opp) {
    const pic = (buf) => {
      const info = buf && imageInfo(buf);
      return info ? { data: `${info.type};base64,${buf.toString('base64')}`, ext: info.type === 'image/png' ? 'png' : 'jpeg', buf, w: info.w, h: info.h } : null;
    };
    const cx = db.read('brand', {}).deckLogo;
    let customer = null;
    try {
      if (opp.logo) customer = pic(db.vault.readFile(logoPath(opp.id)));
    } catch {}
    return { cx: cx ? pic(Buffer.from(cx.b64, 'base64')) : null, customer };
  }
  const logoPath = (oppId) => path.join(dataDir, 'logos', `${oppId.replace(/[^0-9a-f-]/gi, '')}.img`);
  function shotsOf(opp) {
    return (opp.screenshots ?? [])
      .map((x) => {
        try {
          return { caption: x.caption, w: x.w, h: x.h, criterionId: x.criterionId ?? '', data: `${x.type};base64,${db.vault.readFile(shotPath(opp.id, x.id)).toString('base64')}` };
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }
  const videoPath = (oppId, v) => path.join(dataDir, 'demos', oppId.replace(/[^0-9a-f-]/gi, ''), `${String(v.id).replace(/[^0-9a-f-]/gi, '')}.${VIDEO_TYPES[v.type] ?? 'bin'}`);
  function saveVideo(req, oppId, c, name) {
    const type = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    if (!VIDEO_TYPES[type]) throw fail(415, 'Upload an MP4 or WebM video.');
    const declared = Number(req.headers['content-length']);
    if (declared > MAX_VIDEO) throw fail(413, 'The video is larger than 25 MB: trim it or export it smaller (720p is plenty).');
    const v = { id: randomUUID(), name: text(name, 120) || `demo.${VIDEO_TYPES[type]}`, type, size: 0, at: new Date().toISOString() };
    const file = videoPath(oppId, v);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    return new Promise((resolve, reject) => {
      const out = fs.createWriteStream(file, { mode: 0o600 });
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_VIDEO) {
          req.destroy();
          out.destroy();
          fs.rmSync(file, { force: true });
          reject(fail(413, 'The video is larger than 25 MB: trim it or export it smaller (720p is plenty).'));
        }
      });
      req.pipe(db.vault.encryptingStream()).pipe(out);
      out.on('finish', () => {
        if (size > MAX_VIDEO) return;
        if (!size) {
          fs.rmSync(file, { force: true });
          return reject(fail(400, 'The video was empty.'));
        }
        if (c.demo?.video) removeVideo(oppId, c);
        resolve({ ...v, size });
      });
      out.on('error', reject);
    });
  }
  function removeVideo(oppId, c) {
    if (c.demo?.video) fs.rmSync(videoPath(oppId, c.demo.video), { force: true });
  }
  /** Played, never offered as a download: inline, with seeking (Range) support. */
  function streamVideo(req, res, oppId, c) {
    const v = c.demo?.video;
    if (!v) throw fail(404, 'No demo video.');
    const file = videoPath(oppId, v);
    const size = db.vault.plainSize(file);
    const head = { 'Content-Type': v.type, 'Content-Disposition': 'inline', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
    if (m) {
      const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
      const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      if (start >= size || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` });
        return res.end();
      }
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
      return db.vault.readStream(file, start, end).pipe(res);
    }
    res.writeHead(200, { ...head, 'Content-Length': size });
    db.vault.readStream(file).pipe(res);
  }
  /** The video as a data: address for the self-contained results page (it plays offline, from the file itself). */
  function demoVideoData(oppId, c) {
    const v = c.demo?.video;
    if (!v) return null;
    try {
      return { name: v.name, type: v.type, size: v.size, src: `data:${v.type};base64,${db.vault.readFile(videoPath(oppId, v)).toString('base64')}` };
    } catch {
      return null;
    }
  }

  // ——— Results pages: one per POV; a final copy kept when it is marked successful ———
  const WIP_TEMPLATE = path.join(dataDir, 'templates', 'wip-template.pptx');
  const recentErrors = [];
  const errorLog = new ErrorLog(dataDir);
  // The weekly restore drill: the newest backup, restored into a scratch folder and opened with the same key.
  const runDrill = () => {
    const r = backupStore.drill({
      open: (dir) => {
        if (!process.env.CC_SECRET && !process.env.CC_SECRET_FILE && fs.existsSync(path.join(dataDir, 'secret.key'))) fs.copyFileSync(path.join(dataDir, 'secret.key'), path.join(dir, 'secret.key'));
        const d = new Db(dir);
        return { users: d.read('users', []).length, opportunities: d.read('opportunities', []).length, settings: Boolean(d.read('settings', null)) };
      },
    });
    db.write('drill', r);
    if (!r.ok) errorLog.write('drill', r.message);
    return r;
  };
  const sharepoint = new SharePoint();
  // Presentation templates (design, slides, words), set by managers; the template uploaded before them becomes the first.
  const deckTemplates = new DeckTemplates(db, { users, dataDir });
  try {
    const legacy = fs.existsSync(WIP_TEMPLATE) ? path.join(dataDir, 'templates', 'legacy-plain.pptx') : null;
    if (legacy && !db.read('deckTemplates', []).length) {
      fs.writeFileSync(legacy, db.vault.readFile(WIP_TEMPLATE));
      const t = deckTemplates.migrate(legacy);
      fs.rmSync(legacy, { force: true });
      if (t) db.vault.writeFile(deckTemplates.fileOf(t.id), fs.readFileSync(WIP_TEMPLATE) && db.vault.readFile(WIP_TEMPLATE), { keepPrevious: false });
    }
  } catch (error) {
    console.error(`[start] The earlier WIP template could not become a presentation template: ${error.message}`);
  }
  /** The presentation template a POV's decks use, with its design's file (or none for Kendra's own). */
  /** The PowerPoint a presentation template is drawn in (its own, or the team's for a built-in arrangement), or null. */
  const designFileOf = (tpl) => {
    const d = deckTemplates.designOf(tpl);
    return d && fs.existsSync(deckTemplates.fileOf(d.id)) ? db.vault.readFile(deckTemplates.fileOf(d.id)) : null;
  };
  /** POV emails from the SE's own Microsoft 365 mailbox: on, the Microsoft app set up, and the SE's address allowed. */
  const mailOwn = () => ({ enabled: false, domains: [], ...(db.read('settings', {}).mailOwn ?? {}) });
  const sendsOwn = (u) => {
    const o = mailOwn();
    const domain = String(u?.email ?? '').toLowerCase().split('@')[1] ?? '';
    return Boolean(o.enabled && spConfig()?.clientSecret && domain && (!o.domains.length || o.domains.includes(domain)));
  };
  const deckFor = (opp, chosen = null) => {
    const tpl = (chosen && deckTemplates.get(chosen)) || deckTemplates.resolve(opp, { legacyStyle: settings().reportStyle });
    const file = designFileOf(tpl);
    return { tpl, file };
  };
  function certValidTo() {
    try {
      return cert && !cert.selfSigned ? new X509Certificate(cert.options.cert ?? cert.options.pfx).validTo : null;
    } catch {
      return null;
    }
  }
  const spConfig = () => {
    const c = db.read('settings', {}).sharepoint ?? null;
    return c ? { ...c, clientSecret: c.clientSecret ? db.open(c.clientSecret) : '' } : null;
  };
  const resultsDir = (id) => path.join(dataDir, 'results', id.replace(/[^0-9a-f-]/gi, ''));
  const finals = (id) => {
    try {
      return fs.readdirSync(resultsDir(id)).filter((f) => f.endsWith('.html')).sort().reverse().map((f) => ({ file: f, at: f.replace(/\.html$/, '').replace(/^(\d{4}-\d{2}-\d{2}T\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/, '$1:$2:$3.$4Z') }));
    } catch {
      return [];
    }
  };
  function freezeResults(id, actor) {
    const opp = opps.get(id);
    if (!opp) return;
    const dir = resultsDir(id);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    db.vault.writeFile(path.join(dir, `${new Date().toISOString().replace(/:/g, '-').replace('.', '-')}.html`), resultsPage(resultsData(opp)), { keepPrevious: false });
    opps.mutate({ ...actor, role: 'admin' }, id, fullSettings(), (o) => (o.history ??= []).push({ at: new Date().toISOString(), by: actor?.id ?? '', what: 'Kept the final results page' }));
    notify({ id });
  }
  function resultsList(viewer, q) {
    const owner = q.get('owner');
    const scope = owner ? new Set([owner, ...users.descendants(owner)]) : null;
    const stage = q.get('stage');
    return opps
      .visible(viewer)
      .filter((o) => (o.criteria ?? []).length && (!scope || scope.has(o.ownerId)) && (!stage || o.stage === stage || (stage === 'open' && !['won', 'lost', 'cancelled'].includes(o.stage))))
      .map((o) => ({ id: o.id, customer: o.customer, name: o.name, owner: users.get(o.ownerId)?.name ?? '', stage: o.stage, povResult: o.povResult ?? '', progress: progressOf(o), tenant: o.tenant?.tenant ?? null, finalAt: finals(o.id)[0]?.at ?? null }))
      .sort((a, b) => a.customer.localeCompare(b.customer));
  }

  // ——— Helpers for Settings ———
  const certFile = path.join(dataDir, 'certs', 'trusted.json');
  const readCerts = () => {
    try {
      return JSON.parse(fs.readFileSync(certFile, 'utf8'));
    } catch {
      return [];
    }
  };
  const writeCerts = (list) => {
    fs.mkdirSync(path.dirname(certFile), { recursive: true, mode: 0o700 });
    fs.writeFileSync(certFile, JSON.stringify(list, null, 1), { mode: 0o600 });
    // The launcher hands this file to the server it starts (NODE_EXTRA_CA_CERTS).
    fs.writeFileSync(path.join(dataDir, 'certs', 'trusted.pem'), list.map((c) => c.pem.trim()).join('\n') + (list.length ? '\n' : ''), { mode: 0o644 });
  };
  const certList = () => readCerts().map(({ pem, ...c }) => c);
  const startedCerts = (() => {
    try {
      return fs.readFileSync(path.join(dataDir, 'certs', 'trusted.pem'), 'utf8');
    } catch {
      return '';
    }
  })();
  const startedNetwork = JSON.stringify(db.read('settings', {}).network ?? {});
  const restartNeeded = () => {
    let now = '';
    try {
      now = fs.readFileSync(path.join(dataDir, 'certs', 'trusted.pem'), 'utf8');
    } catch {}
    return now !== startedCerts || JSON.stringify(db.read('settings', {}).network ?? {}) !== startedNetwork;
  };
  /** Every connection the server makes or takes, for the network team. */
  const allowlist = () => {
    const out = [{ direction: 'in', host: 'this server', port: Number(process.env.PORT) || 4310, why: 'People opening Kendra (HTTPS when behind your reverse proxy)' }];
    const seen = new Set();
    for (const o of opps.raw().filter((x) => x.tenant && !['won', 'lost', 'cancelled'].includes(x.stage))) {
      for (const [label, addr] of [['IAM (sign-in, users)', o.tenant.iamUrl], ['API (projects, scans, results, credits, logs)', o.tenant.baseUrl]]) {
        try {
          const h = new URL(addr).host;
          if (seen.has(h)) continue;
          seen.add(h);
          out.push({ direction: 'out', host: h, port: 443, why: `Checkmarx One ${label} — POV tenants` });
        } catch {}
      }
    }
    const smtp = mailer.settings;
    if (smtp.host) out.push({ direction: 'out', host: smtp.host, port: smtp.port, why: 'Email server (SMTP)' });
    for (const h of ['api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']) out.push({ direction: 'out', host: h, port: 443, why: 'Updates: published releases and their downloads' });
    return out;
  };
  const can = (u, p) => users.can(u, p, fullSettings());
  updater.start();
  if (startBackground) backupStore.start({ version: VERSION });
  // Seal finished days of the trail and drop access days past their keeping time.
  if (startBackground) {
    setTimeout(() => busyTrack('audit log upkeep', () => trail.maintain()), 20_000).unref();
    setInterval(() => busyTrack('audit log upkeep', () => trail.maintain()), 6 * 3_600_000).unref();
  }
  const watchdog = new Watchdog({ monitor, launched: updater.launched, restart: () => gracefulExit(RESTART_CODE, 'watchdog'), onNote: (what, action) => errorLog.write('watchdog', `${what} — ${action}`) });
  if (startBackground) {
    watchdog.start();
    startSampler();
  }
  if (startBackground) sfMailbox.start();
  if (startBackground) setInterval(() => busyTrack('Salesforce API check', sfApiTick), 5 * 60_000).unref();

  // The Admins hear about trouble (and about its end) by email, without looking.
  const alerts = new AdminAlerts({
    db,
    mailer,
    org: settings().orgName,
    checks: () => healthNow(),
    corrections: () => watchdog.corrections,
    admins: () => users.list().filter((u) => u.role === 'admin' && u.active !== false && u.email && !u.email.endsWith('@meridian.local')).map((u) => u.email),
  });
  if (startBackground) alerts.start();
  if (startBackground) {
    setTimeout(() => runDrill(), 10 * 60_000).unref();
    setInterval(() => runDrill(), 7 * 86_400_000).unref();
  }

  server.on('close', () => {
    alerts.stop();
    releaseLock();
    users.stop();
    updater.stop();
    backupStore.stop();
    trailCheck.stop();
    trail.stop();
    sfMailbox.stop();
    watchdog.stop();
    stopSampler();
    monitor.stop();
    clearInterval(hourly);
  });
  return { server, errorLog, runDrill, dailyMails, db, users, opps, catalog, monitor, mailer, firstAdmin, weeklyDrafts, noticeSweep, chaseNotices, notices, updater, audit, trail, backups: backupStore, watchdog };
}

/**
 * HTTPS and plain http on one port: a browser given "172.35.0.128:8443" without https:// is sent to the https address
 * instead of getting an empty answer. The first byte tells them apart (a TLS handshake starts with 0x16).
 */
function sharedPort(tlsServer) {
  const redirect = http.createServer((req, res) => {
    const host = String(req.headers.host ?? '').replace(/[^\w.:[\]-]/g, '');
    if (!host) return res.writeHead(400).end();
    res.writeHead(301, { Location: `https://${host}${req.url.startsWith('/') ? req.url : '/'}`, 'Cache-Control': 'no-store' }).end();
  });
  const front = net.createServer({ pauseOnConnect: true }, (sock) => {
    sock.on('error', () => sock.destroy());
    sock.setTimeout(30_000, () => sock.destroy());
    sock.once('readable', () => {
      const first = sock.read(1);
      if (!first) return sock.destroy();
      sock.unshift(first);
      sock.setTimeout(0);
      (first[0] === 0x16 ? tlsServer : redirect).emit('connection', sock);
    });
    sock.resume();
    sock.pause();
  });
  front.closeAllConnections = () => {
    tlsServer.closeAllConnections?.();
    redirect.closeAllConnections?.();
  };
  return front;
}

/** "Safari on iPhone", "Chrome on Windows"… from a User-Agent header. */
function shortAgent(ua = '') {
  const s = String(ua);
  const browser = /Edg\//.test(s) ? 'Edge' : /Chrome\//.test(s) ? 'Chrome' : /Firefox\//.test(s) ? 'Firefox' : /Safari\//.test(s) ? 'Safari' : /curl|node|python|undici/i.test(s) ? s.split('/')[0] : 'Other';
  const os = /iPhone|iPad/.test(s) ? 'iOS' : /Android/.test(s) ? 'Android' : /Mac OS X/.test(s) ? 'macOS' : /Windows/.test(s) ? 'Windows' : /Linux/.test(s) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}

/** An email server error, said so it can be fixed. */
function smtpHint(error) {
  const m = String(error?.message ?? error);
  const code = error?.code ?? '';
  const hints = [
    [/wrong version number|ssl3_get_record|EPROTO/i, 'The port and the TLS setting do not match: port 465 is TLS from the start, 587 / 25 upgrade with STARTTLS.'],
    [/SmtpClientAuthentication is disabled|5\.7\.139|5\.7\.57/i, 'Microsoft 365 has SMTP sign-in turned off for this mailbox: turn on Authenticated SMTP (admin center → the mailbox → Mail → Manage email apps).'],
    [/Application-specific password required|5\.7\.9|534-5\.7/i, 'Gmail needs an App Password here, not the account password.'],
    [/EAUTH|535|Invalid login|authentication failed/i, 'The user name or password is not accepted by the email server.'],
    [/ENOTFOUND|EAI_AGAIN/i, 'The email server’s name cannot be found (DNS). Check the host.'],
    [/ECONNREFUSED/i, 'The email server refused the connection on that port.'],
    [/ETIMEDOUT|ESOCKET|timeout/i, 'No answer from the email server: a firewall may block the port.'],
    [/self[- ]signed|unable to verify|certificate/i, 'The email server’s certificate is not trusted here: add your company root certificate under Network & certificates, or turn off “Check the server’s certificate” for an internal relay.'],
    [/requireTLS|STARTTLS/i, 'The email server does not offer STARTTLS, so the password would travel unencrypted: use port 465 with TLS, or a server that offers STARTTLS.'],
  ];
  const hint = hints.find(([re]) => re.test(m) || re.test(code))?.[1];
  return `${hint ?? 'The email server did not accept the connection.'} (${scrubText(m).slice(0, 200)})`;
}

/** A key is only saved once Checkmarx One accepts it: one sign-in and one cheap read. */
async function defaultVerify(connection) {
  const client = new CxClient(connection);
  await client.request('/api/projects', { query: { limit: 1, offset: 0 }, retries: 1 });
  return client.identity();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT) || 4310;
  let app;
  try {
    app = createApp({ tls: startMode() === 'https' });
  } catch (error) {
    if (error.code !== 'STATE') throw error;
    // A problem with the data or its key: say what and how to fix it; the launcher waits instead of rolling back.
    console.error(`\n  Kendra did not start: ${error.message}\n`);
    process.exit(error.exitCode);
  }
  if (app.firstAdmin) {
    console.log(`\n  First start. Sign in as ${app.firstAdmin.email} with password: ${app.firstAdmin.password}\n  (you will be asked to change it)\n`);
  }
  app.server.listen(port, host, () => {
    if (app.server.tlsInfo) console.log(`[https] ${app.server.tlsInfo.selfSigned ? 'Self-signed certificate (browsers warn until it is trusted; set TLS_CERT_FILE and TLS_KEY_FILE for your own)' : 'Certificate'}: ${app.server.tlsInfo.description}`);
    console.log(`Kendra ${VERSION} on ${app.server.tlsInfo ? 'https' : 'http'}://${host}:${port} — reading POV tenants every ${app.monitor.intervalMs / 60_000} min`);
    app.monitor.start();
  });
  // A clean stop within seconds: open live-update streams are closed rather than waited for (Podman and Docker give
  // 10 seconds before they kill). Records are written atomically, so nothing is ever half-saved.
  const stop = () => {
    // Sign-ins and the audit queue are saved first: a stop or an update signs nobody out.
    for (const f of [() => app.users.stop(), () => app.trail.stop()]) {
      try {
        f();
      } catch {}
    }
    app.server.close(() => process.exit(0));
    app.server.closeAllConnections?.();
    setTimeout(() => process.exit(0), 3000).unref();
  };
  // The last line of defence: an unexpected error is logged; a thrown one ends the process, and the launcher starts
  // a clean one within seconds (records are written atomically, so nothing is half-saved).
  process.on('unhandledRejection', (error) => console.error('Unhandled rejection:', error));
  process.on('uncaughtException', (error) => {
    console.error('Uncaught exception, restarting:', error);
    try {
      app.errorLog.write('crash', error?.stack ?? error);
      app.users.stop();
      app.trail.stop();
    } catch {}
    process.exit(1);
  });
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
