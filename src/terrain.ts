// Destructible terrain: a density grid split into chunks.
// Each chunk is turned into a smooth outline with marching squares:
//  - filled triangles for rendering (WebGL mesh)
//  - line segments for the physics collider (Rapier polyline)
// Only chunks touched by an explosion are rebuilt.

import { Config } from "./config";
import { makeNoise1D, makeNoise2D, Rng } from "./rng";

const ISO = 0.5;

export interface ChunkGeometry {
  /** triangle vertices (x,y pairs, world px) */
  positions: Float32Array;
  indices: Uint32Array;
  /** contour segments x1,y1,x2,y2 (world px) */
  segments: Float32Array;
  /** 1 = surface facing up (grass), 0 = other per segment */
  segUp: Uint8Array;
}

export class TerrainField {
  readonly cell: number;
  readonly nx: number; // samples in x
  readonly ny: number;
  readonly cellsX: number;
  readonly cellsY: number;
  readonly chunkCells: number;
  readonly chunksX: number;
  readonly chunksY: number;
  readonly d: Float32Array;
  readonly width: number;
  readonly height: number;

  constructor(cfg: Config["map"]) {
    this.cell = cfg.cellSize;
    this.cellsX = Math.ceil(cfg.width / this.cell);
    this.cellsY = Math.ceil(cfg.height / this.cell);
    this.nx = this.cellsX + 1;
    this.ny = this.cellsY + 1;
    this.width = this.cellsX * this.cell;
    this.height = this.cellsY * this.cell;
    this.chunkCells = cfg.chunkCells;
    this.chunksX = Math.ceil(this.cellsX / this.chunkCells);
    this.chunksY = Math.ceil(this.cellsY / this.chunkCells);
    this.d = new Float32Array(this.nx * this.ny);
  }

  get(i: number, j: number) {
    if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return 0;
    return this.d[j * this.nx + i];
  }

  /** Is world point inside solid terrain? (bilinear) */
  solidAt(x: number, y: number): boolean {
    return this.sample(x, y) > ISO;
  }

  sample(x: number, y: number): number {
    const fx = x / this.cell;
    const fy = y / this.cell;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = fx - i;
    const ty = fy - j;
    const a = this.get(i, j);
    const b = this.get(i + 1, j);
    const c = this.get(i + 1, j + 1);
    const d = this.get(i, j + 1);
    return (a * (1 - tx) + b * tx) * (1 - ty) + (d * (1 - tx) + c * tx) * ty;
  }

  /** Generate an island over water. */
  generate(cfg: Config["map"], rng: Rng) {
    const n1 = makeNoise1D(rng);
    const n1b = makeNoise1D(rng);
    const n2 = makeNoise2D(rng);
    const n2b = makeNoise2D(rng);
    const W = this.width;
    const H = this.height;
    const tops = new Float32Array(this.nx);
    const margin = cfg.islandMargin;
    for (let i = 0; i < this.nx; i++) {
      const x = i * this.cell;
      let top =
        H * cfg.baseHeight +
        cfg.hilliness * (0.65 * n1(x / 420) + 0.25 * n1b(x / 140) + 0.1 * n1(x / 45 + 100));
      const t = x / W;
      const e = Math.min(t, 1 - t);
      const f = Math.min(1, Math.max(0, (e - margin * 0.4) / (margin * 2)));
      const s = f * f * (3 - 2 * f);
      top = (H + 80) * (1 - s) + top * s;
      tops[i] = top;
    }
    const caveThr = 1 - cfg.caves * 0.75;
    for (let j = 0; j < this.ny; j++) {
      const y = j * this.cell;
      for (let i = 0; i < this.nx; i++) {
        const x = i * this.cell;
        let v = clamp01((y - tops[i]) / this.cell + 0.5);
        if (v > 0 && y > tops[i] + 35) {
          const c = 0.7 * n2(x / 110, y / 70) + 0.3 * n2b(x / 40, y / 40);
          v = Math.min(v, clamp01((caveThr - c) * 6 + 0.5));
        }
        this.d[j * this.nx + i] = v;
      }
    }
  }

  /** Remove a circle of terrain. Returns indices of chunks that changed. */
  carve(cx: number, cy: number, r: number): number[] {
    const c = this.cell;
    const i0 = Math.max(0, Math.floor((cx - r) / c) - 1);
    const i1 = Math.min(this.nx - 1, Math.ceil((cx + r) / c) + 1);
    const j0 = Math.max(0, Math.floor((cy - r) / c) - 1);
    const j1 = Math.min(this.ny - 1, Math.ceil((cy + r) / c) + 1);
    let changed = false;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dist = Math.hypot(i * c - cx, j * c - cy);
        const v = clamp01((dist - r) / c + 0.5);
        const k = j * this.nx + i;
        if (v < this.d[k]) {
          this.d[k] = v;
          changed = true;
        }
      }
    }
    if (!changed) return [];
    // a sample affects the cells around it
    const ci0 = Math.max(0, Math.floor((i0 - 1) / this.chunkCells));
    const ci1 = Math.min(this.chunksX - 1, Math.floor(i1 / this.chunkCells));
    const cj0 = Math.max(0, Math.floor((j0 - 1) / this.chunkCells));
    const cj1 = Math.min(this.chunksY - 1, Math.floor(j1 / this.chunkCells));
    const out: number[] = [];
    for (let cj = cj0; cj <= cj1; cj++) for (let ci = ci0; ci <= ci1; ci++) out.push(cj * this.chunksX + ci);
    return out;
  }

  /** Marching squares for one chunk. */
  buildChunk(chunk: number): ChunkGeometry {
    const ci = chunk % this.chunksX;
    const cj = Math.floor(chunk / this.chunksX);
    const ia = ci * this.chunkCells;
    const ib = Math.min(this.cellsX, ia + this.chunkCells);
    const ja = cj * this.chunkCells;
    const jb = Math.min(this.cellsY, ja + this.chunkCells);
    const c = this.cell;
    const pos: number[] = [];
    const idx: number[] = [];
    const seg: number[] = [];
    const up: number[] = [];
    const poly: number[] = [];
    const isX: boolean[] = [];

    const addPoly = () => {
      const n = poly.length / 2;
      if (n < 3) return;
      const base = pos.length / 2;
      for (let k = 0; k < poly.length; k++) pos.push(poly[k]);
      for (let k = 1; k < n - 1; k++) idx.push(base, base + k, base + k + 1);
    };

    for (let j = ja; j < jb; j++) {
      let runStart = -1;
      const flushRun = (end: number) => {
        if (runStart < 0) return;
        const x0 = runStart * c;
        const x1 = end * c;
        const y0 = j * c;
        const y1 = (j + 1) * c;
        const base = pos.length / 2;
        pos.push(x0, y0, x1, y0, x1, y1, x0, y1);
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        runStart = -1;
      };
      for (let i = ia; i < ib; i++) {
        const a = this.get(i, j);
        const b = this.get(i + 1, j);
        const cc = this.get(i + 1, j + 1);
        const d = this.get(i, j + 1);
        const ina = a > ISO, inb = b > ISO, inc = cc > ISO, ind = d > ISO;
        if (ina && inb && inc && ind) {
          if (runStart < 0) runStart = i;
          continue;
        }
        flushRun(i);
        if (!ina && !inb && !inc && !ind) continue;
        // walk the cell perimeter TL -> TR -> BR -> BL
        const x0 = i * c, y0 = j * c, x1 = x0 + c, y1 = y0 + c;
        const cx = [x0, x1, x1, x0];
        const cy = [y0, y0, y1, y1];
        const v = [a, b, cc, d];
        poly.length = 0;
        isX.length = 0;
        for (let k = 0; k < 4; k++) {
          const k2 = (k + 1) & 3;
          if (v[k] > ISO) {
            poly.push(cx[k], cy[k]);
            isX.push(false);
          }
          if (v[k] > ISO !== v[k2] > ISO) {
            const t = (ISO - v[k]) / (v[k2] - v[k]);
            poly.push(cx[k] + (cx[k2] - cx[k]) * t, cy[k] + (cy[k2] - cy[k]) * t);
            isX.push(true);
          }
        }
        addPoly();
        // contour = polygon edges joining two crossing points
        const n = isX.length;
        const gx = (b + cc - a - d) * 0.5;
        const gy = (d + cc - a - b) * 0.5;
        const isUp = gy > 0.35 * Math.hypot(gx, gy) ? 1 : 0;
        for (let k = 0; k < n; k++) {
          const k2 = (k + 1) % n;
          if (isX[k] && isX[k2]) {
            seg.push(poly[k * 2], poly[k * 2 + 1], poly[k2 * 2], poly[k2 * 2 + 1]);
            up.push(isUp);
          }
        }
      }
      flushRun(ib);
    }
    return {
      positions: new Float32Array(pos),
      indices: new Uint32Array(idx),
      segments: new Float32Array(seg),
      segUp: new Uint8Array(up),
    };
  }

  /** Highest solid y at x (or null). */
  surfaceY(x: number, fromY = 0): number | null {
    for (let y = fromY; y < this.height; y += 2) if (this.solidAt(x, y)) return y;
    return null;
  }
}

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
