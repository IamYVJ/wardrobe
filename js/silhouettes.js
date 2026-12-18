// Flat drawings of each type of piece, filled with its colour.
// Shown instead of a photo when a piece doesn't have one.

import { SWATCH } from './vocab.js';

const NS = 'http://www.w3.org/2000/svg';

// Each entry: [fill paths, detail lines]. viewBox 0 0 100 125.
const SHAPES = {
  tshirt: [['M30 25 L42 19 Q50 27 58 19 L70 25 L86 41 L76 50 L68 43 L68 104 L32 104 L32 43 L24 50 L14 41 Z'], ['M42 19 Q50 30 58 19']],
  top: [['M39 18 L44 18 Q50 30 56 18 L61 18 L63 36 Q70 46 68 104 L32 104 Q30 46 37 36 Z'], []],
  blouse: [['M32 24 L42 18 Q50 28 58 18 L68 24 L82 52 Q85 62 80 64 L74 46 L70 50 Q72 80 70 104 L30 104 Q28 80 30 50 L26 46 L20 64 Q15 62 18 52 Z'], ['M50 24 L50 40']],
  shirt: [['M30 23 L42 17 L50 25 L58 17 L70 23 L82 31 L91 88 L81 90 L70 47 L70 106 L30 106 L30 47 L19 90 L9 88 L18 31 Z'], ['M42 17 L46 30 L50 25 L54 30 L58 17', 'M50 25 L50 106', 'M81 84 L90 82', 'M19 84 L10 82']],
  polo: [['M30 25 L42 19 L50 25 L58 19 L70 25 L86 41 L76 50 L68 43 L68 104 L32 104 L32 43 L24 50 L14 41 Z'], ['M42 19 L45 29 L50 25 L55 29 L58 19', 'M50 25 L50 42']],
  knitwear: [['M30 23 L42 18 Q50 26 58 18 L70 23 L82 31 L90 92 L80 94 L70 48 L70 104 L30 104 L30 48 L20 94 L10 92 L18 31 Z'], ['M30 97 L70 97', 'M80 87 L89 85', 'M20 87 L11 85', 'M42 18 Q50 29 58 18']],
  dress: [['M40 14 L45 14 Q50 22 55 14 L60 14 L62 38 L58 47 L79 112 L21 112 L42 47 L38 38 Z'], ['M41 47 L59 47']],
  skirt: [['M35 28 L65 28 L67 37 L81 104 L19 104 L33 37 Z'], ['M33 37 L67 37']],
  trousers: [['M31 14 L69 14 L73 112 L56 112 L50 46 L44 112 L27 112 Z'], ['M31 22 L69 22', 'M50 22 L50 40']],
  jeans: [['M31 14 L69 14 L73 112 L56 112 L50 46 L44 112 L27 112 Z'], ['M31 22 L69 22', 'M50 22 L50 40', 'M34 22 Q36 32 44 32', 'M66 22 Q64 32 56 32']],
  shorts: [['M29 34 L71 34 L75 82 L54 84 L50 56 L46 84 L25 82 Z'], ['M29 41 L71 41']],
  jacket: [['M30 22 L42 16 L50 40 L58 16 L70 22 L82 30 L90 90 L80 92 L71 47 L71 98 L29 98 L29 47 L20 92 L10 90 L18 30 Z'], ['M42 16 L38 30 L45 34 L50 40', 'M58 16 L62 30 L55 34 L50 40', 'M50 40 L50 98', 'M36 74 L44 74', 'M56 74 L64 74']],
  coat: [['M31 20 L42 14 L50 38 L58 14 L69 20 L81 28 L89 88 L79 90 L71 46 L74 116 L26 116 L29 46 L21 90 L11 88 L19 28 Z'], ['M42 14 L37 29 L45 33 L50 38', 'M58 14 L63 29 L55 33 L50 38', 'M50 38 L50 116', 'M28 70 L72 70']],
  suit: [['M30 22 L42 16 L50 46 L58 16 L70 22 L82 30 L90 90 L80 92 L71 47 L71 100 L29 100 L29 47 L20 92 L10 90 L18 30 Z'], ['M42 16 L38 30 L45 34 L50 46', 'M58 16 L62 30 L55 34 L50 46', 'M50 46 L50 100']],
  kurta: [['M32 22 L43 17 Q50 22 57 17 L68 22 L80 30 L88 82 L78 84 L69 46 L71 116 L56 116 L54 96 L46 96 L44 116 L29 116 L31 46 L22 84 L12 82 L20 30 Z'], ['M50 20 L50 44', 'M29 96 L71 96']],
  saree: [['M40 14 Q50 10 60 14 L63 40 L72 116 L28 116 L37 40 Z'], ['M40 14 L68 74', 'M46 14 L72 70', 'M28 108 L72 108']],
  activewear: [['M38 14 L44 14 Q50 26 56 14 L62 14 L66 40 Q66 52 63 58 L37 58 Q34 52 34 40 Z', 'M36 62 L64 62 L67 116 L55 116 L50 76 L45 116 L33 116 Z'], ['M36 54 L64 54']],
  shoes: [['M12 86 Q12 72 26 70 L46 68 Q54 56 66 60 L84 74 Q92 82 88 90 L16 92 Q11 91 12 86 Z'], ['M13 86 L89 86', 'M52 66 L58 72', 'M56 63 L62 69']],
  heels: [['M18 72 Q38 86 60 78 L78 64 Q88 60 89 70 L88 78 L82 79 L79 102 L75 102 L74 84 Q46 96 20 86 Q14 80 18 72 Z'], []],
  bag: [['M22 50 Q22 44 28 44 L72 44 Q78 44 78 50 L82 102 Q82 108 76 108 L24 108 Q18 108 18 102 Z'], ['M34 44 Q34 20 50 20 Q66 20 66 44', 'M20 62 L80 62']],
  jewellery: [['M50 86 L57 96 L50 108 L43 96 Z'], ['M24 24 Q26 78 50 86 Q74 78 76 24']],
  watch: [['M42 10 L58 10 L58 42 L42 42 Z', 'M42 82 L58 82 L58 115 L42 115 Z', 'M50 40 A22 22 0 1 1 49.9 40 Z'], ['M50 50 L50 62 L58 66', 'M72 62 L76 62']],
  scarf: [['M34 14 L66 14 L61 58 L71 112 L56 112 L50 66 L44 112 L29 112 L39 58 Z'], ['M29 106 L44 106', 'M56 106 L71 106']],
  hanger: [[], ['M50 30 Q50 22 56 22 Q62 22 62 28 Q62 34 50 40 L14 70 Q10 74 16 74 L84 74 Q90 74 86 70 L50 40']],
};

const TYPE_SHAPE = {
  'top': 'top', 't-shirt': 'tshirt', 'tee': 'tshirt', 'shirt': 'shirt', 'blouse': 'blouse', 'polo': 'polo',
  'knitwear': 'knitwear', 'sweater': 'knitwear', 'jumper': 'knitwear', 'cardigan': 'knitwear', 'hoodie': 'knitwear',
  'dress': 'dress', 'gown': 'dress', 'skirt': 'skirt', 'trousers': 'trousers', 'pants': 'trousers', 'chinos': 'trousers',
  'jeans': 'jeans', 'shorts': 'shorts', 'jacket': 'jacket', 'blazer': 'jacket', 'coat': 'coat', 'suit': 'suit',
  'kurta': 'kurta', 'kurti': 'kurta', 'saree': 'saree', 'sari': 'saree', 'activewear': 'activewear', 'sportswear': 'activewear',
  'shoes': 'shoes', 'sneakers': 'shoes', 'boots': 'shoes', 'sandals': 'shoes', 'heels': 'heels', 'bag': 'bag', 'handbag': 'bag',
  'jewellery': 'jewellery', 'jewelry': 'jewellery', 'necklace': 'jewellery', 'watch': 'watch',
  'accessory': 'scarf', 'scarf': 'scarf', 'stole': 'scarf', 'dupatta': 'scarf',
};

const MULTI = ['#9c3b32', '#d8b84a', '#566b4a', '#4d6fa3', '#6b4f7a'];

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

const node = (tag, attrs) => {
  const n = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
  return n;
};

export function silhouette(type = '', colours = []) {
  const shape = SHAPES[TYPE_SHAPE[type.trim().toLowerCase()] || (type ? 'hanger' : 'hanger')];
  const known = colours.filter((c) => SWATCH[c] || c === 'Multi');
  const stops = known.includes('Multi') ? MULTI : known.slice(0, 2).map((c) => SWATCH[c]);
  const base = stops[0] || '#b9b3a8';
  const dark = luminance(base) < 0.45;

  const svg = node('svg', { viewBox: '0 0 100 125', class: 'silhouette', 'aria-hidden': 'true', focusable: 'false' });
  let fill = base;
  if (stops.length > 1) {
    const id = `sil-${stops.join('').replace(/#/g, '')}`;
    const grad = node('linearGradient', { id, x1: '0', y1: '0', x2: '1', y2: '1' });
    stops.forEach((c, i) => {
      grad.append(node('stop', { offset: `${(i / stops.length) * 100}%`, 'stop-color': c }));
      grad.append(node('stop', { offset: `${((i + 1) / stops.length) * 100}%`, 'stop-color': c }));
    });
    const defs = node('defs', {});
    defs.append(grad);
    svg.append(defs);
    fill = `url(#${id})`;
  }
  const [fills, lines] = shape;
  fills.forEach((d) => svg.append(node('path', { d, fill, stroke: 'rgba(0,0,0,.22)', 'stroke-width': '0.8', 'stroke-linejoin': 'round' })));
  const lineColour = fills.length ? (dark ? 'rgba(255,255,255,.4)' : 'rgba(0,0,0,.28)') : 'currentColor';
  lines.forEach((d) => svg.append(node('path', { d, fill: 'none', stroke: lineColour, 'stroke-width': fills.length ? '0.9' : '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
  return svg;
}
