/**
 * Zero-dependency ISO/IEC 18004 QR Code Generator (Byte Mode, Error Correction Level M, Versions 1–10).
 * Generates crisp scannable SVG markup & Canvas-ready boolean module grids offline.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

const gfMul = (a: number, b: number): number =>
  a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];

const rsGeneratorPoly = (degree: number): Uint8Array => {
  let poly: number[] = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return Uint8Array.from(poly);
};

const rsEncode = (data: Uint8Array, ecCount: number): Uint8Array => {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const factor = res[i];
    if (factor === 0) continue;
    for (let j = 0; j < gen.length; j++) {
      res[i + j] ^= gfMul(gen[j], factor);
    }
  }
  return res.slice(data.length);
};

interface VersionSpec {
  version: number;
  totalCodewords: number;
  ecPerBlock: number;
  groups: Array<[number, number]>; // [blockCount, dataCodewordsPerBlock]
  align: number[];
}

// ISO/IEC 18004 EC Level M tables for Versions 1..10 (supports up to 213 UTF-8 bytes)
const VERSION_SPECS: VersionSpec[] = [
  { version: 1, totalCodewords: 26, ecPerBlock: 10, groups: [[1, 16]], align: [] },
  { version: 2, totalCodewords: 44, ecPerBlock: 16, groups: [[1, 28]], align: [6, 18] },
  { version: 3, totalCodewords: 70, ecPerBlock: 26, groups: [[1, 44]], align: [6, 22] },
  { version: 4, totalCodewords: 100, ecPerBlock: 18, groups: [[2, 32]], align: [6, 26] },
  { version: 5, totalCodewords: 134, ecPerBlock: 24, groups: [[2, 43]], align: [6, 30] },
  { version: 6, totalCodewords: 172, ecPerBlock: 16, groups: [[4, 27]], align: [6, 34] },
  { version: 7, totalCodewords: 196, ecPerBlock: 18, groups: [[4, 31]], align: [6, 22, 38] },
  { version: 8, totalCodewords: 242, ecPerBlock: 22, groups: [[2, 38], [2, 39]], align: [6, 24, 42] },
  { version: 9, totalCodewords: 292, ecPerBlock: 22, groups: [[3, 36], [2, 37]], align: [6, 26, 46] },
  { version: 10, totalCodewords: 346, ecPerBlock: 26, groups: [[4, 43], [1, 44]], align: [6, 28, 50] }
];

// Format info strings for EC Level M (00), masks 0..7 (15-bit BCH ^ 0x5412)
const FORMAT_M = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0];

const VERSION_INFO_BITS = [
  0, 0, 0, 0, 0, 0, 0, 0x07c94, 0x085bc, 0x09a99, 0x0a4d3
];

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSION_SPECS.find((v) => {
    const cap = v.groups.reduce((acc, [b, d]) => acc + b * d, 0);
    const hdrBytes = v.version <= 9 ? 2 : 3;
    return bytes.length + hdrBytes <= cap;
  });
  if (!spec) {
    throw new Error("URL too long for compact QR code");
  }

  const totalDataCw = spec.groups.reduce((acc, [b, d]) => acc + b * d, 0);
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = totalDataCw * 8;
  pushBits(0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = new Uint8Array(totalDataCw);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
    dataCw[i] = byte;
  }
  const padBytes = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < totalDataCw; i++, p = (p + 1) % 2) {
    dataCw[i] = padBytes[p];
  }

  // Split into RS blocks & interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const [blockCount, cwPerBlock] of spec.groups) {
    for (let b = 0; b < blockCount; b++) {
      const slice = dataCw.slice(offset, offset + cwPerBlock);
      offset += cwPerBlock;
      dataBlocks.push(slice);
      ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
    }
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) interleaved.push(blk[i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of ecBlocks) interleaved.push(blk[i]);
  }

  const size = spec.version * 4 + 17;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFn = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      grid[r][c] = val;
      reserved[r][c] = true;
    }
  };

  const drawFinder = (tr: number, tc: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = tr + dr;
        const c = tc + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 && (dr === 0 || dr === 6 || dc === 0 || dc === 6);
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFn(r, c, inOuter || inInner);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  for (const ar of spec.align) {
    for (const ac of spec.align) {
      if (reserved[ar][ac]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const val = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setFn(ar + dr, ac + dc, val);
        }
      }
    }
  }

  // Reserve format & optional version cells + dark module
  setFn(size - 8, 8, true);
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
    if (i < 7) reserved[size - 1 - i][8] = true;
  }
  if (spec.version >= 7) {
    const vBits = VERSION_INFO_BITS[spec.version];
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = i % 3;
      setFn(size - 11 + b, a, bit);
      setFn(a, size - 11 + b, bit);
    }
  }

  // Place data bits in zig-zag columns
  const allBits: number[] = [];
  for (const byte of interleaved) {
    for (let b = 7; b >= 0; b--) allBits.push((byte >> b) & 1);
  }
  let bitIdx = 0;
  let up = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const row = up ? size - 1 - i : i;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!reserved[row][c]) {
          grid[row][c] = bitIdx < allBits.length ? allBits[bitIdx] === 1 : false;
          bitIdx++;
        }
      }
    }
    up = !up;
  }

  // Evaluate mask patterns 0..7 and pick lowest penalty score
  const maskFns: Array<(r: number, c: number) => boolean> = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  ];

  const writeFormat = (target: boolean[][], maskId: number) => {
    const fmt = FORMAT_M[maskId];
    for (let i = 0; i < 15; i++) {
      const bit = ((fmt >> i) & 1) === 1;
      if (i < 6) target[i][8] = bit;
      else if (i < 8) target[i + 1][8] = bit;
      else target[size - 15 + i][8] = bit;

      if (i < 8) target[8][size - 1 - i] = bit;
      else if (i < 9) target[8][15 - i] = bit;
      else target[8][14 - i] = bit;
    }
  };

  let bestGrid = grid;
  let bestPenalty = Infinity;
  for (let m = 0; m < 8; m++) {
    const candidate = grid.map((row, r) =>
      row.map((val, c) => (!reserved[r][c] && maskFns[m](r, c) ? !val : val))
    );
    writeFormat(candidate, m);

    let penalty = 0;
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (candidate[r][c] === candidate[r][c - 1]) run++;
        else {
          if (run >= 5) penalty += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) penalty += 3 + (run - 5);
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (candidate[r][c] === candidate[r - 1][c]) run++;
        else {
          if (run >= 5) penalty += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) penalty += 3 + (run - 5);
    }
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestGrid = candidate;
    }
  }

  return bestGrid;
}

export function buildQrSvg(text: string, margin = 4): string {
  const matrix = encodeQrMatrix(text);
  const size = matrix.length;
  const total = size + margin * 2;
  const rects: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (matrix[r][c]) {
        rects.push(`<rect x="${c + margin}" y="${r + margin}" width="1" height="1" />`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><g fill="#111827">${rects.join("")}</g></svg>`;
}
