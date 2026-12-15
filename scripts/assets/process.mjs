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
 * Plans how to bring a source (sw×sh) to the target (tw×th).
 * @returns {{kind:'same'|'scale'|'error', warnings:string[], error?:string, mid?:[number,number]}}
 * `mid` is the integer-multiple size to snap to first when the ratio is not an integer.
 */
export function planResize([sw, sh], [tw, th]) {
  if (sw === tw && sh === th) return { kind: 'same', warnings: [] };
  if (sw < tw || sh < th)
    return {
      kind: 'error',
      warnings: [],
      error: `source ${sw}x${sh} is smaller than target ${tw}x${th}`,
    };
  const fx = sw / tw;
  const fy = sh / th;
  const warnings = [];
  let mid;
  if (!Number.isInteger(fx) || !Number.isInteger(fy)) {
    const f = Math.max(1, Math.round(Math.min(fx, fy)));
    mid = [tw * f, th * f];
    warnings.push(
      `size ${sw}x${sh} is not an integer multiple of ${tw}x${th}; snapping to ${mid[0]}x${mid[1]} first`,
    );
  }
  return { kind: 'scale', warnings, mid };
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
