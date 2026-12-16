import { v3, DEG } from './math.js';
import { TEAM_NAMES } from './defs.js';

// Only public objectives and friendly carriers. Never track an enemy through walls.
export function objective(g, h) {
  const own = g.flags[h.team], other = g.flags[1 - h.team];
  const team = TEAM_NAMES[other.team].toUpperCase();
  if (h.flag) {
    const cap = g.map.caps[h.team];
    const pos = v3.lerp(cap.mins, cap.maxs, 0.5);
    pos[2] = cap.mins[2] + 24;
    return { label: 'CAPTURE PAD', pos, team: h.team };
  }
  if (own.state === 'dropped')
    return { label: 'RETURN FLAG', pos: v3.add(own.origin, [0, 0, 24]), team: h.team };
  if (other.carrier)
    return { label: 'ESCORT ALLY', pos: other.carrier.origin, team: h.team };
  return { label: (other.state === 'home' ? 'TAKE ' : 'GRAB ') + team + ' FLAG',
    pos: v3.add(other.origin, [0, 0, 24]), team: other.team };
}

export function bearing(from, to, yaw) {
  return yaw * DEG - Math.atan2(to[1] - from[1], to[0] - from[0]);
}

export class RouteGuide {
  sample(g, h) {
    const goal = objective(g, h);
    // A stationary player and target can reuse the complete path indefinitely.
    const key = h.team + goal.label;
    if (key !== this.key || g.tickCount >= this.nextCheck || (this.from && v3.dist(h.origin, this.from.p) > 80)) {
      const nav = g.nav;
      const allowed = n => n.teamOnly < 0 || n.teamOnly === h.team;
      const a = nav.nearest(h.origin, 180, allowed), b = nav.nearest(goal.pos, 180, allowed);
      if (key !== this.key || a !== this.from || b !== this.to) {
        this.path = a && b ? nav.findPath(a, b, h.team) : null;
        this.key = key;
        this.from = a;
        this.to = b;
      }
      this.nextCheck = g.tickCount + 5;
    }
    const path = this.path;
    if (!path) return { ...goal, hint: 'BEARING' };
    // Look ahead across short walk edges, never past a jump, drop or swim.
    let i = 0, hint = 'ROUTE';
    while (i + 1 < path.length && v3.dist(h.origin, path[i].p) < 68) {
      const edge = path[i].edges.find(e => e.to === path[i + 1]);
      // Keep the corner waypoint when a shortcut would clip a wall.
      if (i > 0 && !g.nav.walkable(h.origin, path[i + 1].p)) break;
      i++;
      if (edge.type !== 'walk') { hint = edge.type.toUpperCase(); break; }
    }
    const pos = i === path.length - 1 && v3.dist(h.origin, goal.pos) < 90 ? goal.pos : path[i].p;
    if (hint === 'ROUTE' && Math.abs(pos[2] - h.origin[2]) > 20)
      hint = pos[2] > h.origin[2] ? 'UP' : 'DOWN';
    return { ...goal, pos, hint };
  }
}
