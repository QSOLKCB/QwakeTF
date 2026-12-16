// Follow only the HUD's waypoint and traversal hint with ordinary movement inputs.
import assert from 'node:assert/strict';
import { MAPS } from '../src/maps.js';
import { Game } from '../src/game.js';
import { CLASS_LIST } from '../src/defs.js';
import { NavMesh } from '../src/nav.js';
import { RouteGuide, objective, bearing } from '../src/guide.js';
import { FlagRun, runTime } from '../src/flag-run.js';
import { clothMesh, selectCloth } from '../src/banners.js';
import { MouseActions } from '../src/input.js';

const mouse = new MouseActions();
mouse.set(0, true); mouse.set(0, false);
assert(mouse.active(0), 'quick click survives until a tick');
mouse.edges.clear();
assert(!mouse.active(0));
mouse.set(0, true); mouse.edges.clear();
assert(mouse.active(0), 'held input survives tick');
mouse.clear();
assert(!mouse.active(0), 'pause clears input');

const lod = { level: 0, dwell: 0 };
for (let i = 0; i < 7; i++) assert.equal(selectCloth(lod, 900), 0);
assert.equal(selectCloth(lod, 900), 1);
for (let i = 0; i < 10; i++) assert.equal(selectCloth(lod, 670), 1);
assert.equal(selectCloth(lod, 599), 0);
for (const [x, y] of [[16, 6], [4, 2]]) {
  const mesh = clothMesh(x, y);
  assert.equal(mesh.vcount / 3, 4 * x * y);
  assert.notDeepEqual(mesh.framePos[0], mesh.framePos[1]);
  for (const a of [...mesh.framePos, ...mesh.frameNrm]) {
    assert.equal(a.length, mesh.vcount * 3);
    assert(a.every(Number.isFinite));
  }
}

assert.equal(bearing([0, 0], [0, 1], 0), -Math.PI / 2);
assert.equal(runTime(3600), '1:00.00');
const timer = new FlagRun('fixture', 1, 'scout');
for (const [type, tick] of [['spawn', 1], ['flagtake', 200], ['spawn', 420],
  ['flagtake', 450], ['capture', 500], ['capture', 550]]) timer.event({ type, tick });
assert.equal(timer.split, 199);
assert.equal(timer.finish, 499);

for (const def of MAPS) {
  const map = def.build();
  const nav = new NavMesh(map.world, { seeds: map.spawns.map(s => s[0].origin) });
  for (const team of [0, 1]) for (const cls of CLASS_LIST) {
    const game = new Game({ map, nav, settings: { flagRun: true, capLimit: 1 } });
    const guide = new RouteGuide(), run = new FlagRun(def.id, team, cls);
    const h = game.human = game.addPlayer({ team, cls, name: 'Runner' });
    game.respawnPlayer(h, true);
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 70 && !game.roundOver; i++) {
      const { pos, hint } = guide.sample(game, h);
      const [x, y, z] = pos.map((v, j) => v - h.origin[j]);
      h.cmd.angles = [0, Math.atan2(y, x) * 180 / Math.PI, 0];
      h.cmd.forward = Math.min(1, Math.hypot(x, y) / 95);
      h.cmd.jump = hint === 'JUMP' && !h.jumpHeld;
      h.cmd.up = h.waterLevel > 1 ? Math.sign(z) : 0;
      game.step(dt);
      for (const ev of game.events) if (ev.p === h) run.event(ev);
      game.events.length = 0;
    }
    assert.equal(game.score[team], 10, `${def.id}/${team}/${cls} stalled at ${h.origin}`);
    assert(run.split > 0 && run.split < run.finish);
    assert.equal(run.finish, game.tickCount);
    game.step(dt);
    assert.equal(run.finish, game.tickCount, 'freeze on result');
    game.flags[team].state = 'dropped';
    assert.equal(objective(game, h).label, 'RETURN FLAG');
    game.flags[team].state = 'home';
    game.flags[1 - team].carrier = { origin: [1, 2, 3] };
    assert.equal(objective(game, h).label, 'ESCORT ALLY');
    game.dispose();
  }
  console.log(`PASS: ${def.name} Flag Run, both teams and all ${CLASS_LIST.length} classes`);
}
