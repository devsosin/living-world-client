// Pixel processing for the asset importer (pure functions on {width,height,data:RGBA}).

/** Nearest-neighbour resize. Samples the centre of each source block (robust to unaligned grids). */
export function resizeNearest(img, width, height) {
  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(img.height - 1, Math.floor(((y + 0.5) * img.height) / height));
    for (let x = 0; x < width; x++) {
      const sx = Math.min(img.width - 1, Math.floor(((x + 0.5) * img.width) / width));
      const s = (sy * img.width + sx) * 4;
      out.set(img.data.subarray(s, s + 4), (y * width + x) * 4);
    }
  }
  return { width, height, data: out };
}

/**
 * Plans how to bring a source (sw×sh) to the target (tw×th): same size passes through, smaller is an error,
 * anything bigger is downscaled by `downscale` (grid detection, else box average).
 * @returns {{kind:'same'|'scale'|'error', error?:string}}
 */
export function planResize([sw, sh], [tw, th]) {
  if (sw === tw && sh === th) return { kind: 'same' };
  if (sw < tw || sh < th)
    return { kind: 'error', error: `source ${sw}x${sh} is smaller than target ${tw}x${th}` };
  return { kind: 'scale' };
}

/** Sum of absolute RGBA differences between neighbouring columns (axis 'x') or rows ('y'); index i = edge before i. */
function edgeProfile(img, axis) {
  const { width, height, data } = img;
  const len = axis === 'x' ? width : height;
  const prof = new Float64Array(len + 1);
  const lines = axis === 'x' ? height : width;
  for (let i = 1; i < len; i++) {
    let sum = 0;
    for (let l = 0; l < lines; l++) {
      const a = axis === 'x' ? (l * width + i) * 4 : (i * width + l) * 4;
      const b = axis === 'x' ? a - 4 : a - width * 4;
      sum +=
        Math.abs(data[a] - data[b]) +
        Math.abs(data[a + 1] - data[b + 1]) +
        Math.abs(data[a + 2] - data[b + 2]) +
        Math.abs(data[a + 3] - data[b + 3]);
    }
    prof[i] = sum;
  }
  return prof;
}

/** Finds cell size and start offset on one axis so that n cells land on the strongest edges. */
function findAxis(prof, len, n) {
  const nominal = len / n;
  let best = { cell: nominal, offset: 0, score: -1 };
  for (let step = 0; step <= 40; step++) {
    const cell = nominal * (1 - 0.1 * (step / 40));
    const slack = len - n * cell;
    for (let offset = 0; offset <= slack + 1e-9; offset += 0.5) {
      let score = 0;
      for (let k = 1; k < n; k++) score += prof[Math.round(offset + k * cell)];
      if (score > best.score + 1e-9) best = { cell, offset, score };
    }
  }
  return best;
}

/**
 * Pixel-art grid detection: finds the grid of an n-pixel-wide drawing, reads each cell's dominant colour from
 * its inner area and accepts the grid only when almost every cell is a single colour.
 * @returns {{img, cell:[number,number]}|null}
 */
export function sampleGrid(img, [nx, ny]) {
  const gx = findAxis(edgeProfile(img, 'x'), img.width, nx);
  const gy = findAxis(edgeProfile(img, 'y'), img.height, ny);
  const out = new Uint8Array(nx * ny * 4);
  let pure = 0;
  for (let cy = 0; cy < ny; cy++) {
    const y0 = Math.round(gy.offset + (cy + 0.2) * gy.cell);
    const y1 = Math.max(y0 + 1, Math.round(gy.offset + (cy + 0.8) * gy.cell));
    for (let cx = 0; cx < nx; cx++) {
      const x0 = Math.round(gx.offset + (cx + 0.2) * gx.cell);
      const x1 = Math.max(x0 + 1, Math.round(gx.offset + (cx + 0.8) * gx.cell));
      const groups = new Map();
      let total = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * img.width + x) * 4;
          const t = img.data[i + 3] < 128;
          const key = t
            ? -1
            : ((img.data[i] >> 4) << 8) | ((img.data[i + 1] >> 4) << 4) | (img.data[i + 2] >> 4);
          const g = groups.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
          g.n++;
          g.r += img.data[i];
          g.g += img.data[i + 1];
          g.b += img.data[i + 2];
          groups.set(key, g);
          total++;
        }
      }
      let topKey = -1;
      let top = null;
      for (const [key, g] of groups)
        if (!top || g.n > top.n || (g.n === top.n && key > topKey)) {
          top = g;
          topKey = key;
        }
      if (top.n / total >= 0.8) pure++;
      const o = (cy * nx + cx) * 4;
      if (topKey !== -1)
        out.set(
          [Math.round(top.r / top.n), Math.round(top.g / top.n), Math.round(top.b / top.n), 255],
          o,
        );
    }
  }
  if (pure / (nx * ny) < 0.9) return null;
  return { img: { width: nx, height: ny, data: out }, cell: [gx.cell, gy.cell] };
}

/** Area-average (box) downscale with fractional coverage; colours are weighted by alpha, alpha is averaged. */
export function boxResize(img, width, height) {
  const { width: sw, height: sh, data } = img;
  const hor = new Float64Array(width * sh * 4); // premultiplied r,g,b + alpha, averaged along x
  for (let y = 0; y < sh; y++) {
    for (let ox = 0; ox < width; ox++) {
      const a = (ox * sw) / width;
      const b = ((ox + 1) * sw) / width;
      let r = 0,
        g = 0,
        bl = 0,
        al = 0;
      for (let x = Math.floor(a); x < Math.ceil(b); x++) {
        const w = Math.min(b, x + 1) - Math.max(a, x);
        const i = (y * sw + x) * 4;
        const al1 = data[i + 3] / 255;
        r += w * al1 * data[i];
        g += w * al1 * data[i + 1];
        bl += w * al1 * data[i + 2];
        al += w * al1;
      }
      const o = (y * width + ox) * 4;
      const span = b - a;
      hor[o] = r / span;
      hor[o + 1] = g / span;
      hor[o + 2] = bl / span;
      hor[o + 3] = al / span;
    }
  }
  const out = new Uint8Array(width * height * 4);
  for (let oy = 0; oy < height; oy++) {
    const a = (oy * sh) / height;
    const b = ((oy + 1) * sh) / height;
    for (let ox = 0; ox < width; ox++) {
      let r = 0,
        g = 0,
        bl = 0,
        al = 0;
      for (let y = Math.floor(a); y < Math.ceil(b); y++) {
        const w = Math.min(b, y + 1) - Math.max(a, y);
        const i = (y * width + ox) * 4;
        r += w * hor[i];
        g += w * hor[i + 1];
        bl += w * hor[i + 2];
        al += w * hor[i + 3];
      }
      const span = b - a;
      const o = (oy * width + ox) * 4;
      if (al > 0) out.set([Math.round(r / al), Math.round(g / al), Math.round(bl / al)], o);
      out[o + 3] = Math.round((al / span) * 255);
    }
  }
  return { width, height, data: out };
}

/** Downscale per design/25 "축소 방법": grid detection first, else area average. Never plain nearest. */
export function downscale(img, [tw, th]) {
  const grid = sampleGrid(img, [tw, th]);
  if (grid)
    return {
      img: grid.img,
      method: `grid ${grid.cell[0].toFixed(2)}x${grid.cell[1].toFixed(2)}px`,
    };
  return { img: boxResize(img, tw, th), method: 'box' };
}

/** Magenta (#FF00FF within tolerance) -> transparent. Only done when the border is magenta. */
export function magentaToAlpha(img, tolerance = 40) {
  const { data, width, height } = img;
  const isMagenta = (i) =>
    Math.abs(data[i] - 255) <= tolerance &&
    data[i + 1] <= tolerance &&
    Math.abs(data[i + 2] - 255) <= tolerance &&
    data[i + 3] > 0;
  let border = 0;
  let total = 0;
  for (let x = 0; x < width; x++)
    for (const y of [0, height - 1]) {
      total++;
      if (isMagenta((y * width + x) * 4)) border++;
    }
  for (let y = 1; y < height - 1; y++)
    for (const x of [0, width - 1]) {
      total++;
      if (isMagenta((y * width + x) * 4)) border++;
    }
  if (total === 0 || border / total < 0.5) return { img, changed: 0 };
  let changed = 0;
  const out = new Uint8Array(data);
  for (let i = 0; i < out.length; i += 4) {
    if (isMagenta(i)) {
      out[i + 3] = 0;
      changed++;
    }
  }
  return { img: { width, height, data: out }, changed };
}

/** Alpha < 128 -> 0, else 255. Fully transparent pixels get RGB 0 so output is deterministic. */
export function binarizeAlpha(img) {
  const out = new Uint8Array(img.data);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] < 128) out.fill(0, i, i + 4);
    else out[i + 3] = 255;
  }
  return { width: img.width, height: img.height, data: out };
}

/** Parses a GIMP .gpl palette into [[r,g,b],...]. */
export function parseGpl(text) {
  const colors = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\d+)/.exec(line);
    if (m) colors.push([Number(m[1]), Number(m[2]), Number(m[3])]);
  }
  return colors;
}

/** Maps every opaque pixel to the nearest palette colour (no dithering). */
export function mapPalette(img, palette) {
  const out = new Uint8Array(img.data);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    let best = 0;
    let bestD = Infinity;
    for (let p = 0; p < palette.length; p++) {
      const d =
        (palette[p][0] - out[i]) ** 2 +
        (palette[p][1] - out[i + 1]) ** 2 +
        (palette[p][2] - out[i + 2]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    out.set(palette[best], i);
  }
  return { width: img.width, height: img.height, data: out };
}

/** Checks size, alpha 0/255 only, and colour count (opaque colours). */
export function inspect(img, expected, maxColors = 32) {
  const problems = [];
  if (img.width !== expected[0] || img.height !== expected[1])
    problems.push(`size ${img.width}x${img.height} != ${expected[0]}x${expected[1]}`);
  const colors = new Set();
  let badAlpha = 0;
  for (let i = 0; i < img.data.length; i += 4) {
    const a = img.data[i + 3];
    if (a !== 0 && a !== 255) badAlpha++;
    if (a === 255) colors.add((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]);
  }
  if (badAlpha) problems.push(`${badAlpha} pixels with alpha other than 0/255`);
  return { problems, colors: colors.size, overColors: colors.size > maxColors };
}
