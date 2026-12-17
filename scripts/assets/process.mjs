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

/**
 * Flat background -> transparent. When the border is one flat colour (e.g. white) and the image is not
 * already transparent there, flood-fills from the image edges through pixels within `tolerance` of that
 * colour, so identical colours enclosed by the artwork (white highlights) stay.
 */
export function removeFlatBackground(img, tolerance = 24) {
  const { width, height, data } = img;
  const border = [];
  for (let x = 0; x < width; x++) border.push(x, (height - 1) * width + x);
  for (let y = 1; y < height - 1; y++) border.push(y * width, y * width + width - 1);
  let transparent = 0;
  const buckets = new Map();
  for (const px of border) {
    const i = px * 4;
    if (data[i + 3] < 128) {
      transparent++;
      continue;
    }
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    const g = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    g.n++;
    g.r += data[i];
    g.g += data[i + 1];
    g.b += data[i + 2];
    buckets.set(key, g);
  }
  if (transparent / border.length >= 0.5) return { img, changed: 0 };
  let top = null;
  for (const g of buckets.values()) if (!top || g.n > top.n) top = g;
  if (!top || top.n / border.length < 0.6) return { img, changed: 0 };
  const bg = [Math.round(top.r / top.n), Math.round(top.g / top.n), Math.round(top.b / top.n)];
  const matches = (px) => {
    const i = px * 4;
    return (
      data[i + 3] >= 128 &&
      Math.abs(data[i] - bg[0]) <= tolerance &&
      Math.abs(data[i + 1] - bg[1]) <= tolerance &&
      Math.abs(data[i + 2] - bg[2]) <= tolerance
    );
  };
  const out = new Uint8Array(data);
  const seen = new Uint8Array(width * height);
  const stack = [];
  for (const px of border)
    if (!seen[px] && matches(px)) {
      seen[px] = 1;
      stack.push(px);
    }
  let changed = 0;
  while (stack.length) {
    const px = stack.pop();
    out.fill(0, px * 4, px * 4 + 4);
    changed++;
    const x = px % width;
    const y = (px - x) / width;
    for (const [nx, ny] of [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ]) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const q = ny * width + nx;
      if (!seen[q] && matches(q)) {
        seen[q] = 1;
        stack.push(q);
      }
    }
  }
  return { img: { width, height, data: out }, changed, color: bg };
}

/** Strong colour edges along one axis: [{pos (energy-weighted centroid), e (energy)}]. */
function edgePositions(prof, frac = 0.12) {
  let max = 0;
  for (const v of prof) if (v > max) max = v;
  if (max === 0) return [];
  const tau = max * frac;
  const out = [];
  let g = null;
  const flush = () => g && out.push({ pos: g.wsum / g.sum, e: g.sum });
  for (let i = 0; i < prof.length; i++) {
    if (prof[i] < tau) continue;
    if (g && i - g.last <= 6) {
      g.sum += prof[i];
      g.wsum += prof[i] * i;
      g.last = i;
    } else {
      flush();
      g = { sum: prof[i], wsum: prof[i] * i, last: i };
    }
  }
  flush();
  return out;
}

/**
 * Native cell size along one axis. AI "pixel art" cells are not exactly uniform (here 53-70 px) and some
 * edges are multiples of a cell, so the single-cell width is read from the small end of the edge spacings.
 */
function nativeCell(edges) {
  const sp = [];
  for (let i = 1; i < edges.length; i++) sp.push(edges[i].pos - edges[i - 1].pos);
  const sorted = sp.filter((v) => v >= 8).sort((x, y) => x - y);
  if (sorted.length < 3) return null;
  const p0 = sorted[Math.floor(sorted.length * 0.25)];
  const near = sorted.filter((v) => v >= p0 * 0.75 && v <= p0 * 1.4);
  return near[Math.floor(near.length / 2)];
}

/** Drops edges closer than 0.6 cell to the previous one (sub-cell artefacts), keeping the stronger. */
function cleanEdges(edges, cell) {
  const out = [];
  for (const e of edges) {
    const last = out[out.length - 1];
    if (last && e.pos - last.pos < cell * 0.6) {
      if (e.e > last.e) out[out.length - 1] = e;
    } else out.push(e);
  }
  return out.map((e) => e.pos);
}

/** Dominant colour of a pixel rectangle (inner 60%): {rgb|null for transparent, share}. */
function cellMode(img, xa, xb, ya, yb) {
  const x0 = Math.round(xa + (xb - xa) * 0.2);
  const x1 = Math.min(img.width, Math.max(x0 + 1, Math.round(xa + (xb - xa) * 0.8)));
  const y0 = Math.round(ya + (yb - ya) * 0.2);
  const y1 = Math.min(img.height, Math.max(y0 + 1, Math.round(ya + (yb - ya) * 0.8)));
  const groups = new Map();
  let total = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * img.width + x) * 4;
      const key =
        img.data[i + 3] < 128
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
  const rgb =
    topKey === -1
      ? null
      : [Math.round(top.r / top.n), Math.round(top.g / top.n), Math.round(top.b / top.n)];
  return { rgb, share: top.n / total };
}

/**
 * Splits runs of 1.5+ cells at the strongest weaker edge that leaves at least 0.6 cell on both sides, so a long
 * run whose middle edge is faint is read as several cells instead of one muddy block.
 */
function refineEdges(edges, weak, cell) {
  const out = [edges[0]];
  const split = (a, b) => {
    if (b - a >= cell * 1.5) {
      let best = null;
      for (const w of weak)
        if (w.pos - a >= cell * 0.6 && b - w.pos >= cell * 0.6 && (!best || w.e > best.e)) best = w;
      if (best) {
        split(a, best.pos);
        out.push(best.pos);
        split(best.pos, b);
        return;
      }
    }
  };
  for (let i = 1; i < edges.length; i++) {
    split(edges[i - 1], edges[i]);
    out.push(edges[i]);
  }
  return out;
}

/** Runs between consecutive edges, each worth round(width / cell) native cells. */
function runsOf(edges, cell) {
  const runs = [];
  for (let i = 1; i < edges.length; i++) {
    const w = edges[i] - edges[i - 1];
    if (w < cell * 0.5) continue; // an edge artefact, not a cell
    runs.push({ a: edges[i - 1], b: edges[i], n: Math.max(1, Math.round(w / cell)) });
  }
  return runs;
}

/**
 * Native-resolution sprite: finds the drawing's own pixel size (any cell count; cells may be non-square and
 * unevenly wide), reads each run of cells as its dominant colour and expands runs to native cells. Content outside the first/last edge is empty.
 * @returns {{img, period:number, cells:[number, number]}|null}
 */
export function readNativeGrid(img) {
  const rawX = edgePositions(edgeProfile(img, 'x'));
  const rawY = edgePositions(edgeProfile(img, 'y'));
  const cellX = nativeCell(rawX);
  const cellY = nativeCell(rawY);
  if (!cellX || !cellY) return null;
  const weakX = edgePositions(edgeProfile(img, 'x'), 0.04);
  const weakY = edgePositions(edgeProfile(img, 'y'), 0.04);
  const rx = runsOf(refineEdges(cleanEdges(rawX, cellX), weakX, cellX), cellX);
  const ry = runsOf(refineEdges(cleanEdges(rawY, cellY), weakY, cellY), cellY);
  if (!rx.length || !ry.length) return null;
  const nx = rx.reduce((t, r) => t + r.n, 0);
  const ny = ry.reduce((t, r) => t + r.n, 0);
  if (nx < 4 || ny < 4 || nx > 256 || ny > 256) return null;
  const out = new Uint8Array(nx * ny * 4);
  let pure = 0;
  let rects = 0;
  let oy = 0;
  for (const y of ry) {
    let ox = 0;
    for (const x of rx) {
      const m = cellMode(img, x.a, x.b, y.a, y.b);
      rects++;
      if (m.share >= 0.6) pure++;
      if (m.rgb) {
        for (let j = 0; j < y.n; j++)
          for (let i = 0; i < x.n; i++) out.set([...m.rgb, 255], ((oy + j) * nx + ox + i) * 4);
      }
      ox += x.n;
    }
    oy += y.n;
  }
  if (pure / rects < 0.9) return null;
  return {
    img: { width: nx, height: ny, data: out },
    period: (cellX + cellY) / 2,
    cells: [cellX, cellY],
  };
}

/** Bounding box of pixels with alpha > 0, or null when fully transparent. */
export function opaqueBounds(img) {
  let x0 = img.width,
    y0 = img.height,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (img.data[(y * img.width + x) * 4 + 3] === 0) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

export function crop(img, { x, y, width, height }) {
  const out = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    out.set(
      img.data.subarray(((y + row) * img.width + x) * 4, ((y + row) * img.width + x + width) * 4),
      row * width * 4,
    );
  }
  return { width, height, data: out };
}

/** Integer downscale by the most frequent colour of each f×f block (never averages; ties favour opaque). */
export function modeDownscale(img, f) {
  const w = Math.ceil(img.width / f);
  const h = Math.ceil(img.height / f);
  const out = new Uint8Array(w * h * 4);
  for (let by = 0; by < h; by++) {
    for (let bx = 0; bx < w; bx++) {
      const counts = new Map();
      for (let y = by * f; y < Math.min(img.height, (by + 1) * f); y++) {
        for (let x = bx * f; x < Math.min(img.width, (bx + 1) * f); x++) {
          const i = (y * img.width + x) * 4;
          const key =
            img.data[i + 3] === 0
              ? -1
              : (img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2];
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      }
      let topKey = -1,
        topN = 0;
      for (const [key, n] of counts)
        if (n > topN || (n === topN && topKey === -1)) {
          topKey = key;
          topN = n;
        }
      if (topKey !== -1)
        out.set([topKey >> 16, (topKey >> 8) & 255, topKey & 255, 255], (by * w + bx) * 4);
    }
  }
  return { width: w, height: h, data: out };
}

/** Enlarges by an integer factor (pixel replication). */
export function scaleUp(img, s) {
  if (s === 1) return img;
  const w = img.width * s;
  const out = new Uint8Array(w * img.height * s * 4);
  for (let y = 0; y < img.height * s; y++) {
    for (let x = 0; x < w; x++) {
      const i = (Math.floor(y / s) * img.width + Math.floor(x / s)) * 4;
      out.set(img.data.subarray(i, i + 4), (y * w + x) * 4);
    }
  }
  return { width: w, height: img.height * s, data: out };
}

/**
 * Uniform downscale to exactly w x h where every target pixel takes the most frequent colour of its source
 * block (no blending, so palette colours stay intact). Block edges are fractional, so any ratio works.
 */
export function modeResize(img, w, h) {
  const out = new Uint8Array(w * h * 4);
  for (let ty = 0; ty < h; ty++) {
    const ya = Math.floor((ty * img.height) / h);
    const yb = Math.max(ya + 1, Math.floor(((ty + 1) * img.height) / h));
    for (let tx = 0; tx < w; tx++) {
      const xa = Math.floor((tx * img.width) / w);
      const xb = Math.max(xa + 1, Math.floor(((tx + 1) * img.width) / w));
      const counts = new Map();
      let opaque = 0;
      for (let y = ya; y < yb; y++)
        for (let x = xa; x < xb; x++) {
          const i = (y * img.width + x) * 4;
          if (img.data[i + 3] < 128) continue;
          opaque++;
          const key = (img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2];
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      // A mostly transparent block stays transparent so thin outlines do not grow.
      if (opaque * 2 < (yb - ya) * (xb - xa)) continue;
      let top = -1;
      let topN = 0;
      for (const [key, n] of counts)
        if (n > topN) {
          top = key;
          topN = n;
        }
      out.set([top >> 16, (top >> 8) & 255, top & 255, 255], (ty * w + tx) * 4);
    }
  }
  return { width: w, height: h, data: out };
}

/**
 * Painted (not pixel-art) original: crop to the opaque box and shrink it uniformly so it fits the icon
 * canvas, keeping the aspect ratio; centred with transparent padding.
 */
export function fitPainted(img, target) {
  const box = opaqueBounds(img);
  if (!box)
    return { img: centre({ width: 0, height: 0, data: new Uint8Array(0) }, target), note: 'empty' };
  const sprite = crop(img, box);
  const k = Math.min(target[0] / sprite.width, target[1] / sprite.height);
  const w = Math.max(1, Math.round(sprite.width * k));
  const h = Math.max(1, Math.round(sprite.height * k));
  return {
    img: centre(modeResize(sprite, w, h), target),
    note: `bbox ${box.width}x${box.height}, uniform fit ${w}x${h}`,
  };
}

/** Places `img` centred in a transparent canvas of the target size. */
function centre(img, [tw, th]) {
  const out = new Uint8Array(tw * th * 4);
  const x0 = Math.floor((tw - img.width) / 2);
  const y0 = Math.floor((th - img.height) / 2);
  for (let y = 0; y < img.height; y++)
    out.set(
      img.data.subarray(y * img.width * 4, (y + 1) * img.width * 4),
      ((y0 + y) * tw + x0) * 4,
    );
  return { width: tw, height: th, data: out };
}

/**
 * Fits a native-resolution sprite into an icon canvas: crop to the opaque box; integer-downscale by cell mode
 * when larger than the target; then the largest integer scale that fits, centred.
 * @returns {{img, note:string}}
 */
export function fitIcon(native, target) {
  const box = opaqueBounds(native);
  if (!box)
    return { img: centre({ width: 0, height: 0, data: new Uint8Array(0) }, target), note: 'empty' };
  let sprite = crop(native, box);
  let note = `bbox ${box.width}x${box.height}`;
  const f = Math.ceil(Math.max(sprite.width / target[0], sprite.height / target[1]));
  if (f > 1) {
    sprite = modeDownscale(sprite, f);
    note += `, mode-downscaled /${f}`;
  }
  const s = Math.max(1, Math.floor(Math.min(target[0] / sprite.width, target[1] / sprite.height)));
  note += `, placed ${s}x`;
  return { img: centre(scaleUp(sprite, s), target), note };
}

/**
 * True when the detected grid reproduces the original's proportions: the cells are square (within 12%) and
 * the opaque box of the native sprite has the aspect of the original's opaque box (within 12%). A painted
 * image can yield a "grid" that passes the first test and still stretches the art.
 */
function gridKeepsAspect(native, img) {
  if (Math.abs(native.cells[0] / native.cells[1] - 1) > 0.12) return false;
  const a = opaqueBounds(img);
  const b = opaqueBounds(native.img);
  if (!a || !b) return true;
  return Math.abs(a.width / a.height / (b.width / b.height) - 1) <= 0.12;
}

/**
 * Downscale per design/25 "축소 방법". `mode` 'icon': native grid -> crop -> centred at the largest integer
 * scale. Other kinds (sheets, fx): native grid when it is the target size or an integer multiple of it
 * (mode downscale). Then a grid of target-size cells; last resort: box average (blurry, `warn` is set).
 * @returns {{img, method:string, warn?:string}}
 */
export function downscale(img, target, mode = 'sheet') {
  const native = readNativeGrid(img);
  // Real pixels only: a grid with non-square cells, or one that changes the art's aspect, is noise found in a
  // painted image, and expanding it would stretch the art (taming came out as a narrow oval).
  if (mode === 'icon' && native && !gridKeepsAspect(native, img)) {
    const r = fitPainted(img, target);
    return {
      img: r.img,
      method: `painted original (grid ${native.cells[0].toFixed(1)}x${native.cells[1].toFixed(1)}px does not keep the aspect), ${r.note}`,
    };
  }
  if (native) {
    const grid = `native grid ${native.cells[0].toFixed(1)}x${native.cells[1].toFixed(1)}px, ${native.img.width}x${native.img.height} cells`;
    if (mode === 'icon') {
      const r = fitIcon(native.img, target);
      return { img: r.img, method: `${grid}, ${r.note}` };
    }
    const fx = native.img.width / target[0];
    const fy = native.img.height / target[1];
    if (fx === 1 && fy === 1) return { img: native.img, method: grid };
    if (fx === fy && Number.isInteger(fx))
      return { img: modeDownscale(native.img, fx), method: `${grid}, mode-downscaled /${fx}` };
  }
  const grid = sampleGrid(img, target);
  if (grid)
    return {
      img: grid.img,
      method: `target grid ${grid.cell[0].toFixed(2)}x${grid.cell[1].toFixed(2)}px`,
    };
  return {
    img: boxResize(img, target[0], target[1]),
    method: 'box',
    warn: 'no pixel grid found; box average used (blurry, check the original)',
  };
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
