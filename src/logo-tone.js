// How light a logo is: the mean brightness (0 dark … 1 light) of its visible pixels, read from the PNG itself.
// A dark logo on a dark slide gets a white plate behind it. JPEG (no transparency) and PNGs this does not read
// (interlaced, 16-bit) answer null: they are put on the plate too, which suits a picture with its own background.
import zlib from 'node:zlib';

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function pngTone(buf) {
  try {
    if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(SIG)) return null;
    let i = 8;
    let w = 0;
    let h = 0;
    let depth = 0;
    let type = 0;
    let interlace = 0;
    let palette = null;
    let trns = null;
    const idat = [];
    while (i + 8 <= buf.length) {
      const len = buf.readUInt32BE(i);
      const name = buf.toString('latin1', i + 4, i + 8);
      const data = buf.subarray(i + 8, i + 8 + len);
      if (name === 'IHDR') [w, h, depth, type, interlace] = [data.readUInt32BE(0), data.readUInt32BE(4), data[8], data[9], data[12]];
      else if (name === 'PLTE') palette = data;
      else if (name === 'tRNS') trns = data;
      else if (name === 'IDAT') idat.push(data);
      else if (name === 'IEND') break;
      i += 12 + len;
    }
    const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
    if (!channels || depth !== 8 || interlace || !w || !h || w * h > 40_000_000) return null;
    const raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: (w * channels + 1) * h + 16 });
    const stride = w * channels;
    let prev = Buffer.alloc(stride);
    let sum = 0;
    let weight = 0;
    const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 250_000))); // about 250,000 pixels looked at
    for (let y = 0; y < h; y++) {
      const f = raw[y * (stride + 1)];
      const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
      for (let x = 0; x < stride; x++) {
        const a = x >= channels ? line[x - channels] : 0;
        const b = prev[x];
        const c = x >= channels ? prev[x - channels] : 0;
        let p = 0;
        if (f === 1) p = a;
        else if (f === 2) p = b;
        else if (f === 3) p = (a + b) >> 1;
        else if (f === 4) {
          const q = a + b - c;
          const pa = Math.abs(q - a);
          const pb = Math.abs(q - b);
          const pc = Math.abs(q - c);
          p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
        line[x] = (line[x] + p) & 255;
      }
      prev = line;
      if (y % step) continue;
      for (let x = 0; x < w; x += step) {
        const o = x * channels;
        let r;
        let g;
        let bl;
        let al = 255;
        if (type === 0 || type === 4) {
          r = g = bl = line[o];
          if (type === 4) al = line[o + 1];
        } else if (type === 3) {
          const k = line[o];
          if (!palette || k * 3 + 2 >= palette.length) continue;
          [r, g, bl] = [palette[k * 3], palette[k * 3 + 1], palette[k * 3 + 2]];
          if (trns && k < trns.length) al = trns[k];
        } else {
          [r, g, bl] = [line[o], line[o + 1], line[o + 2]];
          if (type === 6) al = line[o + 3];
        }
        if (al < 128) continue;
        sum += (0.2126 * r + 0.7152 * g + 0.0722 * bl) / 255;
        weight += 1;
      }
    }
    return weight ? sum / weight : null;
  } catch {
    return null;
  }
}

/** A logo that needs a white plate on a dark slide: dark, or a picture whose tone is not known. */
export const needsPlate = (logo) => {
  if (!logo?.buf) return false;
  const t = pngTone(logo.buf);
  return t === null || t < 0.55;
};
