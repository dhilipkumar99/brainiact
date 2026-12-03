import * as THREE from 'three';
import * as Atlas from './atlas';

const {
  buildDeepStructures, MESH_LOBES, WHITE_MATTER, INTERNAL_CAPSULE, EXTERNAL_CAPSULE, OUTSIDE, MIDLINE_Z, UNITS_PER_MM, modelToMni,
} = Atlas;

const CELL = 10; // spatial-hash cell size (model units)
const AZ_BINS = 96;
const EL_BINS = 48;
const CORTEX_THICKNESS = 3.5 * UNITS_PER_MM; // ~3.5 mm of gray matter
const DEEP_WM_MM = 18; // deeper than this (below the outer surface), white matter is not attributed to a lobe

function groupKey(meshName) {
  const n = meshName.toLowerCase();
  return Object.keys(MESH_LOBES).find(k => n.includes(k)) || (n.includes('brainstem') ? 'brainstem' : null);
}

/**
 * Answers "what is at this point?" for the scalpel tip.
 * Combines the mesh's labelled surface groups (lobes, cerebellum, corpus callosum)
 * with an ellipsoid atlas for deep nuclei.
 */
class RegionLocator {
  constructor(brainModel) {
    this.deep = buildDeepStructures();
    this.groups = []; // index -> group key
    this.center = new THREE.Vector3(-5, 0, MIDLINE_Z);
    this.buildPointCloud(brainModel);
    this.buildEnvelope();
  }

  buildPointCloud(brainModel) {
    const seen = new Map();
    const xs = [];
    const gs = [];
    brainModel.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const key = groupKey(child.name);
      if (!key) return;
      let gi = this.groups.indexOf(key);
      if (gi < 0) { this.groups.push(key); gi = this.groups.length - 1; }
      const pos = child.geometry.attributes.position.array;
      for (let i = 0; i < pos.length; i += 3) {
        const h = `${Math.round(pos[i] * 10)},${Math.round(pos[i + 1] * 10)},${Math.round(pos[i + 2] * 10)},${gi}`;
        if (!seen.has(h)) {
          seen.set(h, true);
          xs.push(pos[i], pos[i + 1], pos[i + 2]);
          gs.push(gi);
        }
      }
    });
    this.points = new Float32Array(xs);
    this.pointGroup = new Uint8Array(gs);
    this.grid = new Map();
    for (let i = 0; i < gs.length; i += 1) {
      const k = this.cellKey(xs[i * 3], xs[(i * 3) + 1], xs[(i * 3) + 2]);
      if (!this.grid.has(k)) this.grid.set(k, []);
      this.grid.get(k).push(i);
    }
  }

  static cellCoord(v) { return Math.floor(v / CELL); }

  cellKey(x, y, z) {
    return `${RegionLocator.cellCoord(x)},${RegionLocator.cellCoord(y)},${RegionLocator.cellCoord(z)}`;
  }

  /**
   * Nearest surface vertex, optionally restricted to a set of group keys.
   * Searches expanding cubic shells of grid cells.
   */
  nearest(p, allowed) {
    const allowedIdx = allowed ? allowed.map(k => this.groups.indexOf(k)).filter(i => i >= 0) : null;
    const cx = RegionLocator.cellCoord(p.x);
    const cy = RegionLocator.cellCoord(p.y);
    const cz = RegionLocator.cellCoord(p.z);
    let best = -1;
    let bestD2 = Infinity;
    for (let r = 0; r < 40; r += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        for (let dy = -r; dy <= r; dy += 1) {
          for (let dz = -r; dz <= r; dz += 1) {
            if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) === r) {
              const list = this.grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
              if (list) {
                for (let j = 0; j < list.length; j += 1) {
                  const i = list[j];
                  if (!allowedIdx || allowedIdx.indexOf(this.pointGroup[i]) >= 0) {
                    const ddx = this.points[i * 3] - p.x;
                    const ddy = this.points[(i * 3) + 1] - p.y;
                    const ddz = this.points[(i * 3) + 2] - p.z;
                    const d2 = (ddx * ddx) + (ddy * ddy) + (ddz * ddz);
                    if (d2 < bestD2) { bestD2 = d2; best = i; }
                  }
                }
              }
            }
          }
        }
      }
      // Anything in shell r+1 is at least r*CELL away.
      if (best >= 0 && Math.sqrt(bestD2) <= r * CELL) break;
    }
    if (best < 0) return null;
    return { index: best, group: this.groups[this.pointGroup[best]], distance: Math.sqrt(bestD2) };
  }

  dirBin(dx, dy, dz) {
    const r = Math.sqrt((dx * dx) + (dy * dy) + (dz * dz)) || 1e-6;
    const el = Math.acos(Math.max(-1, Math.min(1, dy / r)));
    const az = Math.atan2(dz, dx) + Math.PI;
    const ei = Math.min(EL_BINS - 1, Math.floor((el / Math.PI) * EL_BINS));
    const ai = Math.min(AZ_BINS - 1, Math.floor((az / (2 * Math.PI)) * AZ_BINS));
    return { bin: (ei * AZ_BINS) + ai, r };
  }

  /** Radial "outer hull" of the brain as seen from its centre. */
  buildEnvelope() {
    const env = new Float32Array(AZ_BINS * EL_BINS);
    const n = this.pointGroup.length;
    for (let i = 0; i < n; i += 1) {
      const { bin, r } = this.dirBin(
        this.points[i * 3] - this.center.x,
        this.points[(i * 3) + 1] - this.center.y,
        this.points[(i * 3) + 2] - this.center.z,
      );
      if (r > env[bin]) env[bin] = r;
    }
    // Fill sparse bins from their neighbours.
    const filled = new Float32Array(env);
    for (let e = 0; e < EL_BINS; e += 1) {
      for (let a = 0; a < AZ_BINS; a += 1) {
        const idx = (e * AZ_BINS) + a;
        if (env[idx] === 0) {
          let sum = 0;
          let cnt = 0;
          for (let de = -2; de <= 2; de += 1) {
            for (let da = -2; da <= 2; da += 1) {
              const ee = e + de;
              if (ee >= 0 && ee < EL_BINS) {
                const v = env[(ee * AZ_BINS) + (((a + da) + AZ_BINS) % AZ_BINS)];
                if (v > 0) { sum += v; cnt += 1; }
              }
            }
          }
          filled[idx] = cnt ? sum / cnt : 0;
        }
      }
    }
    this.envelope = filled;
  }

  /** Radial depth (model units) below the outer brain surface; negative = outside. */
  envelopeDepth(p) {
    const { bin, r } = this.dirBin(p.x - this.center.x, p.y - this.center.y, p.z - this.center.z);
    return this.envelope[bin] - r;
  }

  /** Signed-ish distance from p to an ellipsoid part (negative = inside). */
  static ellipsoidDistance(p, part) {
    const d = new THREE.Vector3().subVectors(p, part.center);
    const q = Math.sqrt(((d.x / part.radii.x) ** 2) + ((d.y / part.radii.y) ** 2) + ((d.z / part.radii.z) ** 2));
    const len = d.length();
    if (len < 1e-6) return -Math.min(part.radii.x, part.radii.y, part.radii.z);
    const rDir = len / q; // radius of the ellipsoid along d
    return len - rDir;
  }

  static sideOf(p) {
    const dz = p.z - MIDLINE_Z;
    if (Math.abs(dz) < 3) return 'Midline';
    return dz > 0 ? 'Right' : 'Left';
  }

  locate(p) {
    const mni = modelToMni(p);
    const distances = this.deep.map(s => ({
      s,
      d: Math.min(...s.parts.map(part => RegionLocator.ellipsoidDistance(p, part))),
    }));
    const containing = distances.filter(x => x.d <= 0).sort((a, b) => a.s.volume - b.s.volume);

    const radial = this.envelopeDepth(p);
    const inside = radial >= 0 || containing.length > 0;
    const cortexGroups = ['episodic', 'process', 'semantic', 'affective', 'analytic', 'cerebellum'];
    const surface = this.nearest(p, cortexGroups);
    const depthMm = Math.max(0, radial) / UNITS_PER_MM;

    let region;
    let tissue = '';
    if (containing.length) {
      region = containing[0].s;
    } else if (!inside) {
      region = OUTSIDE;
    } else if (surface && surface.group === 'cerebellum') {
      region = MESH_LOBES.cerebellum;
      tissue = surface.distance < CORTEX_THICKNESS ? 'Cerebellar cortex' : 'Cerebellar white matter / deep nuclei';
    } else if (surface && surface.distance < CORTEX_THICKNESS) {
      region = MESH_LOBES[surface.group];
      tissue = 'Gray matter (cortex)';
    } else if (surface && depthMm < DEEP_WM_MM) {
      const lobe = MESH_LOBES[surface.group];
      region = { ...WHITE_MATTER, name: `${lobe.name} white matter` };
      tissue = 'Subcortical white matter';
    } else if (Math.abs(mni.x) <= 34 && mni.y > -35 && mni.y < 25 && mni.z > -10 && mni.z < 25) {
      // Around the basal ganglia, lobe attribution is meaningless: name the capsules instead.
      region = Math.abs(mni.x) <= 26 ? INTERNAL_CAPSULE : EXTERNAL_CAPSULE;
      tissue = 'Deep white matter';
    } else if (surface) {
      const lobe = MESH_LOBES[surface.group];
      region = { ...WHITE_MATTER, name: `${lobe.name} white matter` };
      tissue = mni.z > 15 ? 'Deep white matter (centrum semiovale)' : 'Deep white matter';
    } else {
      region = WHITE_MATTER;
      tissue = 'Deep white matter';
    }

    const nearby = distances
      .filter(x => x.d > 0 && x.s !== region)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map(x => ({
        name: x.s.name, side: x.s.side, mm: x.d / UNITS_PER_MM, key: x.s.key
}));

    let side = RegionLocator.sideOf(p);
    if (region.side) ({ side } = region);
    if (region === OUTSIDE) side = '';

    return {
      region,
      key: region.key || region.id,
      side,
      tissue,
      inside: region !== OUTSIDE,
      depthMm: region === OUTSIDE ? 0 : depthMm,
      outsideMm: region === OUTSIDE && surface ? surface.distance / UNITS_PER_MM : 0,
      lobeGroup: surface ? surface.group : null,
      mni,
      nearby,
    };
  }
}

export default RegionLocator;
