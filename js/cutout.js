// Page side of background removal: send the photo to the worker,
// get a mask back, and cut the piece out onto a transparent background.

let worker;
let seq = 0;
const pending = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./cutout-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') {
        pending.forEach((p) => p.onStatus(`Downloading the background remover, one time only… ${Math.round(data.value * 100)}%`));
        return;
      }
      const p = pending.get(data.id);
      if (!p) return;
      if (data.type === 'status') p.onStatus(data.text);
      else if (data.type === 'done') { pending.delete(data.id); p.resolve(data); }
      else if (data.type === 'error') { pending.delete(data.id); p.reject(new Error(data.message)); }
    };
    worker.onerror = (e) => {
      pending.forEach((p) => p.reject(new Error(e.message || 'Worker failed')));
      pending.clear();
      worker = null;
    };
  }
  return worker;
}

const toBlob = (canvas, type, q) => new Promise((resolve) => canvas.toBlob(resolve, type, q));

// Encode with transparency. WebP is small; browsers that can't write it give PNG.
async function encode(canvas, q) {
  const webp = await toBlob(canvas, 'image/webp', q);
  if (webp && webp.type === 'image/webp') return webp;
  return toBlob(canvas, 'image/png');
}

function scaled(source, max) {
  const s = Math.min(1, max / Math.max(source.width, source.height));
  const c = document.createElement('canvas');
  c.width = Math.round(source.width * s);
  c.height = Math.round(source.height * s);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

// Returns { image, thumb } with the background made transparent,
// trimmed to the piece with a little margin.
export async function removeBackground(blob, onStatus = () => {}) {
  onStatus('Loading the background remover…');
  const id = ++seq;
  const result = await new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onStatus });
    getWorker().postMessage({ id, blob });
  });

  const bmp = await createImageBitmap(blob);
  const { width: w, height: h, mask } = result;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const px = ctx.getImageData(0, 0, w, h);

  // Mask may come back with 1 channel (or more); use the first.
  const channels = mask.length / (w * h);
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let i = 0, p = 0; i < w * h; i++, p += channels) {
    const a = mask[p];
    px.data[i * 4 + 3] = a;
    if (a > 40) {
      const x = i % w, y = (i / w) | 0;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) throw new Error('No piece found in this photo.');
  ctx.putImageData(px, 0, 0);

  // Trim to the piece, keeping a 6% margin.
  const m = Math.round(Math.max(maxX - minX, maxY - minY) * 0.06);
  const x0 = Math.max(0, minX - m), y0 = Math.max(0, minY - m);
  const x1 = Math.min(w, maxX + m), y1 = Math.min(h, maxY + m);
  const trimmed = document.createElement('canvas');
  trimmed.width = x1 - x0;
  trimmed.height = y1 - y0;
  trimmed.getContext('2d').drawImage(canvas, x0, y0, trimmed.width, trimmed.height, 0, 0, trimmed.width, trimmed.height);

  const [image, thumb] = await Promise.all([
    encode(scaled(trimmed, 1400), 0.9),
    encode(scaled(trimmed, 520), 0.85),
  ]);
  return { image, thumb };
}
