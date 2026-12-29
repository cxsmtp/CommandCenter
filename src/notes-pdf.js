/**
 * A meeting's notes as a PDF to send to the customer: what was done, the next steps on both sides, the other notes and
 * the follow-ups, on A4 pages. Plain PDF 1.4 with the standard Helvetica fonts, so it needs no library and no font file.
 *
 *   notesPdf(opp, session, { by })  → Buffer
 */
import { isVia } from './partner.js';

// Helvetica's character widths (1/1000 em) for the printable ASCII range; anything else counts as 556.
const W = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const width = (s, size, bold = false) => [...s].reduce((t, ch) => t + (W[ch.charCodeAt(0) - 32] ?? 556), 0) * (bold ? 1.08 : 1) * size / 1000;

// Characters people type that Windows-1252 (the fonts' encoding) has outside Latin-1.
const CP1252 = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };
function encode(s) {
  let out = '';
  for (const ch of String(s).normalize('NFC')) {
    const c = CP1252[ch] ?? ch.codePointAt(0);
    const byte = c < 32 ? 32 : c <= 0x7e || (c >= 0xa0 && c <= 0xff) || CP1252[ch] ? c : 0x3f;
    out += byte === 0x28 || byte === 0x29 || byte === 0x5c ? `\\${String.fromCharCode(byte)}` : byte > 0x7e ? `\\${byte.toString(8).padStart(3, '0')}` : String.fromCharCode(byte);
  }
  return out;
}

/** Breaks a paragraph into lines no wider than `max` points. */
function wrap(text, size, max, bold = false) {
  const lines = [];
  for (const para of String(text ?? '').replace(/\r/g, '').split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (width(next, size, bold) <= max) line = next;
      else {
        if (line) lines.push(line);
        // A word longer than the line (a link) is cut where it has to be.
        let w = word;
        while (width(w, size, bold) > max) {
          let n = w.length;
          while (n > 1 && width(w.slice(0, n), size, bold) > max) n--;
          lines.push(w.slice(0, n));
          w = w.slice(n);
        }
        line = w;
      }
    }
    lines.push(line);
  }
  return lines;
}

const PAGE = { w: 595.28, h: 841.89, margin: 56 };
const longDay = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d ?? '') ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');

export function notesPdf(opp, s, { by = '' } = {}) {
  const pages = [];
  let ops = [];
  let y = 0;
  const max = PAGE.w - 2 * PAGE.margin;
  const newPage = () => {
    if (ops.length) pages.push(ops);
    ops = [];
    y = PAGE.h - PAGE.margin;
  };
  const text = (str, size, { bold = false, x = PAGE.margin, grey = false } = {}) => {
    ops.push(`BT ${grey ? '0.42 0.45 0.5 rg' : '0.07 0.09 0.15 rg'} /${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${encode(str)}) Tj ET`);
  };
  const room = (h) => {
    if (y - h < PAGE.margin + 24) newPage();
  };
  const para = (str, size = 10.5, { bold = false, indent = 0, bullet = false, grey = false } = {}) => {
    const lead = size * 1.4;
    const lines = wrap(str, size, max - indent - (bullet ? 12 : 0), bold);
    lines.forEach((line, i) => {
      room(lead);
      y -= lead;
      if (bullet && i === 0) text('•', size, { x: PAGE.margin + indent });
      text(line, size, { bold, x: PAGE.margin + indent + (bullet ? 12 : 0), grey });
    });
  };
  const section = (title, body, { bullets = false } = {}) => {
    const lines = String(body ?? '').split('\n').map((l) => l.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
    if (!lines.length) return;
    room(40);
    y -= 14;
    para(title, 12.5, { bold: true });
    y -= 2;
    if (bullets) for (const l of lines) para(l, 10.5, { bullet: true });
    else para(String(body).trim(), 10.5);
  };

  newPage();
  para('Meeting notes', 22, { bold: true });
  y -= 2;
  para(`${opp.customer} · Checkmarx proof of value`, 12, { grey: true });
  y -= 10;
  ops.push(`0.85 0.87 0.9 RG 0.8 w ${PAGE.margin} ${y.toFixed(2)} m ${(PAGE.w - PAGE.margin).toFixed(2)} ${y.toFixed(2)} l S`);
  y -= 4;
  const meta = [
    ['Meeting', s.title || 'Meeting'],
    ['Date', `${longDay(s.date)}${s.time ? `, ${s.time}` : ''}`],
    ['Attendees', s.attendees || ''],
  ].filter(([, v]) => v);
  for (const [k, v] of meta) {
    const lines = wrap(v, 10.5, max - 80);
    lines.forEach((line, i) => {
      room(15);
      y -= 15;
      if (i === 0) text(k, 10.5, { bold: true });
      text(line, 10.5, { x: PAGE.margin + 80 });
    });
  }
  section('What we did', s.did, { bullets: true });
  section(`Next steps from ${opp.customer}`, s.theirNext, { bullets: true });
  section('Next steps from Checkmarx', s.ourNext, { bullets: true });
  section('Notes', s.notes);
  section('Follow-ups', s.followUps, { bullets: true });
  pages.push(ops);

  // The footer on every page: who wrote it, and the page.
  const foot = `${by ? `Prepared by ${by}, Checkmarx` : 'Checkmarx'} · ${opp.customer} · ${longDay(s.date)}`;
  pages.forEach((p, i) => {
    p.push(`BT 0.42 0.45 0.5 rg /F1 8.5 Tf ${PAGE.margin} 30 Td (${encode(foot)}) Tj ET`);
    const n = `${i + 1} / ${pages.length}`;
    p.push(`BT 0.42 0.45 0.5 rg /F1 8.5 Tf ${(PAGE.w - PAGE.margin - width(n, 8.5)).toFixed(2)} 30 Td (${n}) Tj ET`);
  });

  // The file: catalog, page tree, the two fonts, then each page and its content.
  const objs = [];
  const add = (body) => objs.push(body) && objs.length;
  const catalog = add('');
  const tree = add('');
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const info = add(`<< /Title (${encode(`${opp.customer} - ${s.title || 'Meeting'} - notes`)}) /Producer (Kendra) >>`);
  const kids = pages.map((p) => {
    const content = Buffer.from(p.join('\n'), 'latin1');
    const c = add(`<< /Length ${content.length} >>\nstream\n${content.toString('latin1')}\nendstream`);
    return add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${c} 0 R >>`);
  });
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objs[tree - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offsets = objs.map((body, i) => {
    const at = Buffer.byteLength(out, 'latin1');
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** The file name the PDF goes by. */
export const notesPdfName = (opp, s) => `${opp.customer} - ${s.title || 'Meeting'} notes ${s.date}.pdf`.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 150);

/** The draft email that goes with it: to the customer's attendees, the Checkmarx ones copied. */
export function notesMail(opp, s, { by = '' } = {}) {
  const names = String(s.attendees ?? '').split(/[,;\n]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const people = (opp.stakeholders ?? [])
    .filter((p) => p.email && (!names.length || names.includes(String(p.name ?? '').trim().toLowerCase())))
    // Nobody named in the meeting, and a partner is the main technical contact: to the partner, not the customer.
    .filter((p) => names.length || !isVia(opp) || p.side !== 'customer');
  const external = people.filter((p) => p.side !== 'internal');
  const internal = people.filter((p) => p.side === 'internal');
  const list = (txt) => String(txt ?? '').split('\n').map((l) => l.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
  const first = (n) => String(n ?? '').trim().split(/\s+/)[0];
  const greet = external.length === 1 ? `Hi ${first(external[0].name)},` : 'Hi all,';
  const block = (title, txt) => (list(txt).length ? ['', `${title}:`, ...list(txt).map((l) => `- ${l}`)] : []);
  const body = [
    greet,
    '',
    `Thank you for your time ${s.date ? `on ${longDay(s.date)}` : 'today'}. Please find the notes of "${s.title || 'our meeting'}" attached.`,
    ...block('What we covered', s.did),
    ...block('Next steps from your side', s.theirNext),
    ...block('Next steps from Checkmarx', s.ourNext),
    '',
    'Let me know if I missed anything.',
    '',
    'Best regards,',
    by,
  ].join('\n');
  return {
    to: external.map((p) => p.email).join(', '),
    cc: internal.map((p) => p.email).join(', '),
    subject: `${opp.customer} - Checkmarx POV: notes of ${s.title || 'our meeting'} (${s.date})`,
    body,
  };
}
