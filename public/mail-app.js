// The mail app the person sends from: Outlook (a .eml draft opens in it) or Gmail (which opens no .eml: its own compose
// window is opened, filled in, and the files are saved beside it to attach). Kendra sends neither itself.
import { api, esc, state, toast, download, openDialog, closeDialog } from './core.js';

/** 'gmail' or 'outlook': the person's own choice, else the organisation's. */
export const mailApp = () => state.session?.user?.prefs?.mailApp || state.session?.settings?.mailApp || 'outlook';
export const isGmail = () => mailApp() === 'gmail';
export const mailName = () => (isGmail() ? 'Gmail' : 'Outlook');
/** The button that gets the email, in the words of the app it opens in. */
export const getLabel = () => (isGmail() ? 'Open in Gmail' : 'Download the email (.eml)');
export const getTitle = () => (isGmail() ? 'Opens in Gmail, filled in, from your own address: check it and press Send there' : 'Opens in Outlook as a draft from your own address: check it and press Send there');

const MAX_LINK = 6000;
const link = (m, body) => `https://mail.google.com/mail/?${Object.entries({ view: 'cm', fs: '1', to: m.to.join(','), cc: m.cc.join(','), su: m.subject, body }).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;

/** The message on the clipboard, with its layout when it has one. */
async function clip(m) {
  if (m.html && window.ClipboardItem && navigator.clipboard?.write) return navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([m.html], { type: 'text/html' }), 'text/plain': new Blob([m.body], { type: 'text/plain' }) })]);
  return navigator.clipboard.writeText(m.body);
}
function saveFile(f) {
  const bytes = Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: f.type || 'application/octet-stream' }));
  Object.assign(document.createElement('a'), { href: url, download: f.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** The last step, in a dialog: the files to attach, then Gmail (a browser opens a new tab only on a press). */
function gmailDialog(m) {
  const full = link(m, m.body);
  // An email with a layout of its own, or a long one, is pasted: a link carries short plain text only.
  const paste = Boolean(m.html) || full.length > MAX_LINK;
  const href = paste ? link(m, '') : full;
  const files = m.files ?? [];
  if (document.querySelector('#dialog')?.open) closeDialog();
  openDialog(
    `<form method="dialog" class="stack" id="gmailGo" style="gap:12px"><h3>Your email is ready for Gmail</h3>
      <p class="small" style="margin:0"><b>To</b> ${esc(m.to.join(', '))}${m.cc.length ? ` · <b>Cc</b> ${esc(m.cc.join(', '))}` : ''}<br><b>${esc(m.subject)}</b></p>
      ${files.map((f, i) => `<div class="row center" style="gap:8px">📎 <span style="flex:1;overflow-wrap:anywhere">${esc(f.name)}</span><button type="button" class="btn sm" data-gfile="${i}">Save</button></div>`).join('')}
      ${files.length ? '<p class="small muted" style="margin:0">Save it, then drop it into the email: Gmail cannot be given files from here.</p>' : ''}
      ${paste ? '<p class="small" style="margin:0">📋 The message is copied for you: in Gmail, click in the empty message and press <b>Ctrl+V</b> (⌘V on a Mac).</p>' : ''}
      <div class="row" style="justify-content:flex-end;gap:8px"><button class="btn ghost" value="">Close</button><button type="button" class="btn primary" data-gopen>Open in Gmail</button></div></form>`,
    {
      onOpen(d) {
        d.querySelectorAll('[data-gfile]').forEach((b) => b.addEventListener('click', () => {
          saveFile(files[Number(b.dataset.gfile)]);
          b.textContent = '✓ Saved';
        }));
        d.querySelector('[data-gopen]').addEventListener('click', async () => {
          if (paste) {
            try {
              await clip(m);
            } catch {
              toast('Could not copy the message here: use “See” and copy it, or download the .eml.', { bad: true });
            }
          }
          const w = window.open(href, '_blank');
          if (!w) return toast('The browser stopped the new tab: allow pop-ups for Kendra, then press again.', { bad: true });
          w.opener = null;
          if (!files.length) closeDialog();
        });
      },
    },
  );
}

/** The email from `path` in the person's own mail app: a .eml draft, or Gmail filled in. Returns what to say. */
export async function getEmail(path, body, name = 'email.eml', { app = mailApp() } = {}) {
  if (app === 'gmail') {
    gmailDialog(await api(path, { method: 'POST', body: { ...body, as: 'gmail' } }));
    return '';
  }
  await download(path, body, name);
  return 'Draft downloaded: open it, check it and press Send';
}
