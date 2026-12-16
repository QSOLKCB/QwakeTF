// SPDX-License-Identifier: Apache-2.0
// Original looping cloth for QwakeTF's interpolated model renderer. Both mesh
// densities sample one surface, with a fixed hoist and a free, forked fly.
import { m4, v3 } from './math.js';

const FRAMES = 16;
const palette = { data: new Uint8Array([
  29, 69, 225,  236, 48, 38,  247, 246, 217,  13, 26, 53,  255, 194, 76,
]) };

function skin(team) {
  const pixels = new Uint8Array(128 * 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) {
    const u = Math.abs(x - 56), v = Math.abs(y - 31.5);
    const emblem = team ? v < 21 && Math.abs(u - 0.84 * v) < 5 :
      Math.abs(u + v - 20) < 5;
    pixels[y * 128 + x] = v > 29 || x < 5 ? 3 :
      v > 27 || x < 8 || x > 123 ? 4 : emblem || x > 111 && x < 116 ? 2 : team;
  }
  return pixels;
}

export function clothMesh(columns, rows) {
  const uv = [];
  for (let x = 0; x < columns; x++) for (let y = 0; y < rows; y++) {
    const a = x / columns, b = (x + 1) / columns, c = y / rows, d = (y + 1) / rows;
    // Two faces per triangle, since the alias renderer culls back faces.
    uv.push(a,c, b,c, b,d, a,c, b,d, a,d, a,c, b,d, b,c, a,c, a,d, b,d);
  }
  const framePos = [], frameNrm = [];
  for (let f = 0; f < FRAMES; f++) {
    const phase = f * Math.PI * 2 / FRAMES;
    const pos = [], normals = [];
    for (let i = 0; i < uv.length; i += 2) {
      const u = uv[i], v = uv[i + 1];
      const wave = 7 * u - phase + v * 0.65;
      const span = 43 - 7 * (1 - Math.abs(2 * v - 1));
      pos.push(4 * u * Math.sin(wave), 2 + u * span,
        54 - 27 * v - 3 * u * u + 1.5 * u * Math.cos(wave));
      const slope = 4 * (Math.sin(wave) + 7 * u * Math.cos(wave)) / span;
      normals.push(...v3.norm(i % 24 < 12 ? [1, -slope, 0] : [-1, slope, 0]));
    }
    framePos.push(new Float32Array(pos));
    frameNrm.push(new Float32Array(normals));
  }
  return { framePos, frameNrm, uv: new Float32Array(uv), vcount: uv.length / 2,
    numFrames: FRAMES, skins: [skin(0), skin(1)], skinW: 128, skinH: 64 };
}

// Distance bands and minimum dwell adapted from FOUNDRY foundry/lod-policy.js
// selectLOD for two resident procedural meshes, in engine units.
export function selectCloth(state, distance) {
  state.dwell = Math.min(8, state.dwell + 1);
  if (state.dwell === 8 && (state.level ? distance <= 600 : distance >= 768)) {
    state.level = 1 - state.level;
    state.dwell = 0;
  }
  return state.level;
}

export class Banners {
  constructor(r) {
    this.r = r;
    const skins = { team0: { skin: 0 }, team1: { skin: 1 } };
    this.mesh = [[16, 6], [4, 2]].map(([x, y], i) =>
      r.uploadModel('cloth' + i, clothMesh(x, y), palette, skins));
    this.reset();
  }
  reset() { this.states = [0, 1].map(() => ({ level: 0, dwell: 0 })); }
  draw(team, origin, angles, eye, time) {
    const level = selectCloth(this.states[team], v3.dist(eye, origin));
    const t = time * 13 + team * 5, frame = Math.floor(t);
    this.r.drawModel(this.mesh[level], frame % FRAMES, (frame + 1) % FRAMES, t - frame,
      m4.model(origin, angles), 'team' + team, [1.65, 1.65, 1.65]);
  }
}
