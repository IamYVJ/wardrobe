// On-device tagging. The photo never leaves the browser:
//  - colour comes from reading the pixels directly;
//  - type, occasion and warmth come from CLIP, an image model that runs
//    in the browser via Transformers.js. The model files (~150 MB) download
//    once from Hugging Face and are cached by the browser after that.

const TRANSFORMERS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
const MODEL = 'Xenova/clip-vit-base-patch32';

// Text prompts per tag. CLIP compares the photo against each prompt.
const PROMPTS = {
  type: {
    'Top': 'a sleeveless top',
    'T-shirt': 'a t-shirt',
    'Shirt': 'a button-up shirt',
    'Blouse': 'a blouse',
    'Polo': 'a polo shirt',
    'Kurta': 'a kurta, a long Indian tunic',
    'Saree': 'a saree',
    'Heels': 'a pair of high heels',
    'Jewellery': 'jewellery such as a necklace, earrings or a bracelet',
    'Watch': 'a wristwatch',
    'Knitwear': 'a knitted sweater or cardigan',
    'Dress': 'a dress',
    'Skirt': 'a skirt',
    'Trousers': 'a pair of trousers',
    'Jeans': 'a pair of denim jeans',
    'Shorts': 'a pair of shorts',
    'Jacket': 'a jacket',
    'Coat': 'a long winter coat',
    'Suit': 'a tailored suit',
    'Activewear': 'athletic sportswear',
    'Shoes': 'a pair of shoes',
    'Bag': 'a handbag',
    'Accessory': 'an accessory such as a scarf, belt or hat',
  },
  occasion: {
    'Everyday': 'casual everyday clothing',
    'Work': 'smart office workwear',
    'Formal': 'elegant formal eveningwear',
    'Party': 'a party outfit',
    'Wedding': 'festive wedding attire',
    'Travel': 'practical travel clothing',
    'Sport': 'athletic gym clothing',
    'Lounge': 'comfortable loungewear',
  },
  warmth: {
    warm: 'warm heavy clothing for cold winter weather',
    light: 'light breathable clothing for hot summer weather',
  },
};

const prompt = (s) => `a photo of ${s}`;

let modelPromise;

function loadModel(onProgress) {
  if (!modelPromise) {
    modelPromise = (async () => {
      const tf = await import(TRANSFORMERS);
      tf.env.allowLocalModels = false;
      const files = new Map();
      const progress_callback = (p) => {
        if (p.status === 'progress' && p.total) {
          files.set(p.file, [p.loaded, p.total]);
          let loaded = 0, total = 0;
          files.forEach(([l, t]) => { loaded += l; total += t; });
          onProgress?.(loaded / total);
        }
      };
      const opts = { dtype: 'q8', progress_callback };
      const [tokenizer, processor, textModel, visionModel] = await Promise.all([
        tf.AutoTokenizer.from_pretrained(MODEL),
        tf.AutoProcessor.from_pretrained(MODEL),
        tf.CLIPTextModelWithProjection.from_pretrained(MODEL, opts),
        tf.CLIPVisionModelWithProjection.from_pretrained(MODEL, opts),
      ]);

      // Embed every prompt once; reuse for every photo.
      const groups = {};
      for (const [group, map] of Object.entries(PROMPTS)) {
        const labels = Object.keys(map);
        const inputs = tokenizer(labels.map((k) => prompt(map[k])), { padding: true, truncation: true });
        const { text_embeds } = await textModel(inputs);
        groups[group] = { labels, embeds: text_embeds.tolist().map(normalise) };
      }
      return { tf, processor, visionModel, groups };
    })();
    modelPromise.catch(() => { modelPromise = undefined; });
  }
  return modelPromise;
}

function normalise(v) {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

// Rank only the labels in `allowed` (the user's chips), when given.
function rank(imageEmbed, { labels, embeds }, allowed) {
  const keep = labels.map((l, i) => i).filter((i) => !allowed || allowed.includes(labels[i]));
  if (!keep.length) return [];
  labels = keep.map((i) => labels[i]);
  embeds = keep.map((i) => embeds[i]);
  const logits = embeds.map((e) => 100 * e.reduce((s, x, i) => s + x * imageEmbed[i], 0));
  const max = Math.max(...logits);
  const exps = logits.map((l) => Math.exp(l - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return labels
    .map((label, i) => ({ label, p: exps[i] / sum }))
    .sort((a, b) => b.p - a.p);
}

export const modelReady = () => !!modelPromise;

// Main entry. Returns { type, colour[], occasion[], season[], error? }.
// Colour always works; if the model can't load, the rest come back empty.
// onStatus(text) reports what is happening, for the UI.
// opts: { types, occasions, seasons, colours } are the chips the user keeps;
// suggestions only come from those lists.
export async function suggest(blob, onStatus = () => {}, opts = {}) {
  let colour = await detectColours(blob);
  if (opts.colours) colour = colour.filter((c) => opts.colours.includes(c));
  try {
    return { colour, ...(await classify(blob, onStatus, opts)) };
  } catch (error) {
    console.error(error);
    return { colour, type: '', occasion: [], season: [], error };
  }
}

async function classify(blob, onStatus, opts) {
  onStatus('Loading the on-device model…');
  const m = await loadModel((f) => onStatus(`Downloading the on-device model, one time only… ${Math.round(f * 100)}%`));
  onStatus('Looking at the photo…');

  const image = await m.tf.RawImage.fromBlob(blob);
  const inputs = await m.processor(image);
  const { image_embeds } = await m.visionModel(inputs);
  const embed = normalise(image_embeds.tolist()[0]);

  const types = rank(embed, m.groups.type, opts.types);
  const type = types[0]?.label || '';

  const occ = rank(embed, m.groups.occasion, opts.occasions);
  const occasion = occ.filter((o, i) => i === 0 || o.p >= 0.25).slice(0, 2).map((o) => o.label);

  // Warm or light, mapped onto the seasons the user uses.
  const all = opts.seasons || ['Spring', 'Summer', 'Autumn', 'Winter'];
  const cold = all.filter((x) => ['Autumn', 'Winter'].includes(x));
  const hot = all.filter((x) => ['Spring', 'Summer'].includes(x));
  const warm = rank(embed, m.groups.warmth).find((r) => r.label === 'warm').p;
  let season = warm > 0.7 ? cold : warm < 0.3 ? hot : all;
  if (['Coat', 'Knitwear'].includes(type)) season = cold;
  if (type === 'Shorts') season = hot;

  return { type, occasion, season };
}

/* ---------- Colour, from pixels ---------- */

// Reference colours per name, in sRGB. Several per name to cover shades.
const REFS = {
  Black: [[20, 20, 22], [45, 42, 40]],
  White: [[245, 245, 242], [232, 228, 218]],
  Grey: [[128, 128, 128], [90, 90, 92], [175, 175, 172]],
  Navy: [[28, 36, 66], [40, 50, 85]],
  Blue: [[50, 100, 190], [100, 150, 210], [70, 100, 140], [160, 190, 225]],
  Brown: [[110, 70, 40], [80, 52, 35], [140, 95, 60]],
  Beige: [[215, 195, 160], [195, 175, 135], [230, 215, 190]],
  Green: [[60, 120, 60], [100, 110, 60], [40, 80, 50], [140, 170, 120]],
  Red: [[190, 35, 40], [120, 25, 35], [220, 70, 60]],
  Pink: [[230, 150, 170], [240, 190, 200], [210, 90, 140]],
  Yellow: [[230, 200, 50], [240, 220, 120], [200, 160, 40]],
  Orange: [[230, 120, 40], [200, 100, 50]],
  Purple: [[110, 60, 140], [150, 110, 180], [80, 40, 90]],
};

function toLab([r, g, b]) {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const REF_LAB = Object.entries(REFS).flatMap(([name, list]) => list.map((c) => [name, toLab(c)]));
const nearest = (lab) => {
  let best, bestD = Infinity;
  for (const [name, ref] of REF_LAB) {
    const d = dist(lab, ref);
    if (d < bestD) { bestD = d; best = name; }
  }
  return best;
};

export async function detectColours(blob) {
  const bmp = await createImageBitmap(blob);
  const S = 72;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, S, S);
  bmp.close?.();
  const { data } = ctx.getImageData(0, 0, S, S);

  const px = [];
  const border = [];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const lab = toLab([data[i], data[i + 1], data[i + 2]]);
      const edge = x < 4 || y < 4 || x >= S - 4 || y >= S - 4;
      (edge ? border : px).push({ lab, x, y });
    }
  }

  // The background is whatever dominates the edges. Drop pixels close to it.
  const bgCount = new Map();
  border.forEach(({ lab }) => { const n = nearest(lab); bgCount.set(n, (bgCount.get(n) || 0) + 1); });
  const [bgName, bgN] = [...bgCount].sort((a, b) => b[1] - a[1])[0];
  const bgLabs = bgN / border.length > 0.5 ? border.filter(({ lab }) => nearest(lab) === bgName).map((b) => b.lab) : [];
  const bgMean = bgLabs.length ? [0, 1, 2].map((k) => bgLabs.reduce((s, l) => s + l[k], 0) / bgLabs.length) : null;

  let subject = bgMean ? px.filter(({ lab }) => dist(lab, bgMean) > 14) : px;
  if (subject.length < px.length * 0.08) {
    // Item fills the frame or matches the background: use the centre.
    subject = px.filter(({ x, y }) => Math.abs(x - S / 2) < S / 4 && Math.abs(y - S / 2) < S / 4);
  }

  const counts = new Map();
  subject.forEach(({ lab, x, y }) => {
    // Weight the centre a little more than the edges.
    const w = 1.5 - Math.hypot(x - S / 2, y - S / 2) / S;
    const n = nearest(lab);
    counts.set(n, (counts.get(n) || 0) + w);
  });
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const ranked = [...counts].map(([name, c]) => ({ name, share: c / total })).sort((a, b) => b.share - a.share);

  const picked = ranked.filter((r, i) => i === 0 || r.share >= 0.22).slice(0, 2).map((r) => r.name);
  if (ranked.filter((r) => r.share >= 0.15).length >= 4) return ['Multi'];
  return picked;
}
