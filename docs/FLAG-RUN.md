# Flag Run integration notes

QwakeTF keeps the existing simulation, WebGL 2 renderer and navigation graph. No donor
repository is needed at runtime or to build the standalone game. The following excerpts
were adapted under the repository's Apache-2.0 licence. Credits are also visible in the game.

| QSOLKCB donor | Pinned commit | Source and changes |
|---|---|---|
| VANILLAJS v3.6.0 | `a44fba969df9af058d778e92fea87824ffb574f8` | `modules/input/index.js` Actions → `src/input.js` MouseActions. Retain a quick press until a simulation update takes a step. Clear on focus loss, pause and teardown. |
| FPSJS v1.0.0 | `f0cc54bb5b9df01b3a65ea1c90f3cbedb43050e12c1107b0c112890bff8862e7` | `modules/fx/composite.js` → `src/renderer.js`. Adapt the nine-sample filter to GLSL ES 3, copy the resolved opaque frame and limit highlight gain. |
| FOUNDRY v1.0.0 | `366eeb755ec2dfcaad4fa8af287f48352a447064` | `foundry/lod-policy.js` selectLOD → `src/banners.js` selectCloth. Two resident procedural meshes use distance bands and an eight-frame dwell. |

VANILLAJS copyright 2026 QSOL–IMC / Trent Slade and contributors. FPSJS — The First-Person
Foundry, QSOL-IMC. FOUNDRY, QSOL-IMC. The earlier gamepad and clock adaptations predate this change.

## Upstream file SHA-256

| File | SHA-256 |
|---|---|
| VANILLAJS input | `e157c0eaee89ea240fa0abe43ca24d02620c917f3188f75dcc4d765392eca025` |
| FPSJS composite | `4bf2b739bab6519c657103da8862ae6e79f72b078ca7076f874261868e3d8194` |
| FOUNDRY LOD policy | `c1cb6df48dec375b1e3f7b2e64f53ea1c8968a3aeec420c32ec0149ee28dc2dd` |

## Scope and checks

The banners use 16 animation frames and 384 or 32 double-sided mesh triangles counted
with both windings. The lower-detail mesh enters at 768 game units and exits at 600.
Collision and flag pickup still use the original simulation. The integration uses only
the FOUNDRY switching policy. No external GLB, private asset, model conversion or
FOUNDRY asset qualification is involved.

- `bun tools/check-flag-run.mjs` follows guide waypoints using movement commands, with a 70-second
  simulated timeout per course. The test observes real pickup and capture events.
- `node tools/check-parity.mjs` retains the seeded reference hashes for normal bot matches.
- `node tools/browser-check.cjs` covers file and HTTP launch, switches maps, then starts a
  solo run. It places the runner at the flag and pad to exercise split timing and retry,
  checks bloom against an unfiltered frame and checks for WebGL errors.
- `node tools/browser-features.cjs` covers the scripted gamepad, focus and culling comparisons.

Browser checks require Playwright and Chromium. Use QWAKE_CHROMIUM for an existing executable.
Software rendering can check correctness but cannot establish native GPU frame rates.
