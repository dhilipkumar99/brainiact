/* eslint no-param-reassign: ["error", { "props": false }] */
import * as THREE from 'three';
import { TweenMax, Power2, Power3 } from 'gsap';
import 'three/examples/js/controls/TransformControls';
import Scalpel from './Scalpel';
import RegionLocator from './RegionLocator';
import ScalpelPanel from './ScalpelPanel';
import { MESH_LOBES, MIDLINE_Z } from './atlas';

const DEG = Math.PI / 180;
const BOUNDS = { min: new THREE.Vector3(-220, -200, -200), max: new THREE.Vector3(220, 200, 200) };
const LOBE_TARGET_GROUPS = [
  { key: 'frontal', mesh: 'episodic', name: 'Frontal lobe' },
  { key: 'parietal', mesh: 'process', name: 'Parietal lobe' },
  { key: 'temporal', mesh: 'semantic', name: 'Temporal lobe' },
  { key: 'occipital', mesh: null, name: 'Occipital lobe' },
];
const ORIENTATION = [
  ['A', 'Anterior', [165, 0, MIDLINE_Z]],
  ['P', 'Posterior', [-180, 0, MIDLINE_Z]],
  ['S', 'Superior', [0, 150, MIDLINE_Z]],
  ['I', 'Inferior', [-30, -150, MIDLINE_Z]],
  ['R', 'Right', [0, 0, 145]],
  ['L', 'Left', [0, 0, -150]],
];

/** Hemisphere of a mesh from its geometry (+Z is the right hemisphere). */
function meshSide(mesh) {
  const a = mesh.geometry.attributes.position.array;
  let z = 0;
  for (let i = 2; i < a.length; i += 3) z += a[i];
  z /= a.length / 3;
  if (Math.abs(z - MIDLINE_Z) < 8) return 'Midline';
  return z > MIDLINE_Z ? 'Right' : 'Left';
}

class ScalpelController {
  constructor(app) {
    this.app = app;
    this.scene = app.scene;
    this.camera = app.camera;
    this.orbit = app.orbitControls;
    this.orbit.enableKeys = false; // arrow keys drive the scalpel, not the camera
    this.clock = 0;
    this.dirty = true;
    this.azimuth = 25; // degrees; 0 = from anterior, 90 = from the right
    this.elevation = 45; // degrees above horizontal; 90 = from directly above
    this.options = {
      showStructures: false, showTrajectory: true, showGizmo: true, showLabels: true,
    };

    this.locator = new RegionLocator(app.loaders.BRAIN_MODEL);
    this.addLights();
    this.scalpel = new Scalpel();
    this.scalpel.group.visible = false;
    this.scene.add(this.scalpel.group);
    this.buildTrajectory();
    this.buildStructureMeshes();
    this.buildLobeMeshes(app.loaders.BRAIN_MODEL);
    this.buildTargets();
    this.buildGizmo();
    this.buildOverlay();

    this.panel = new ScalpelPanel(this);
    this.setApproach(this.azimuth, this.elevation);
    this.scalpel.group.position.set(100, 128, 20);
    this.onKeyDown = this.onKeyDown.bind(this);
    window.addEventListener('keydown', this.onKeyDown, false);
  }

  /* ----------------------------------------------------------- scene ---- */

  addLights() {
    this.scene.add(new THREE.HemisphereLight(0xe6efff, 0x1a2233, 0.45));
    const head = new THREE.DirectionalLight(0xffffff, 0.5);
    head.position.set(0.3, 0.6, 1);
    this.camera.add(head);
    if (!this.camera.parent) this.scene.add(this.camera);
  }

  buildTrajectory() {
    const make = (color, opacity) => {
      const geo = new THREE.BufferGeometry();
      geo.addAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -1, 0], 3));
      const line = new THREE.Line(geo, new THREE.LineDashedMaterial({
        color, dashSize: 4, gapSize: 3, transparent: true, opacity, depthWrite: false,
      }));
      line.frustumCulled = false;
      return line;
    };
    // Path ahead of the tip (where the blade would go if inserted further).
    this.aheadLine = make(0xff6680, 0.55);
    this.scene.add(this.aheadLine);
  }

  updateTrajectory() {
    const { tip } = this.scalpel;
    const ahead = tip.clone().addScaledVector(this.scalpel.approach, -260);
    const pos = this.aheadLine.geometry.attributes.position;
    pos.setXYZ(0, tip.x, tip.y, tip.z);
    pos.setXYZ(1, ahead.x, ahead.y, ahead.z);
    pos.needsUpdate = true;
    this.aheadLine.computeLineDistances();
    this.aheadLine.visible = this.options.showTrajectory && this.scalpel.group.visible;
  }

  buildStructureMeshes() {
    this.structureMeshes = new Map();
    const unit = new THREE.SphereGeometry(1, 28, 18);
    this.locator.deep.forEach((s) => {
      const group = new THREE.Group();
      s.parts.forEach((p) => {
        const m = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({
          color: new THREE.Color(s.color), transparent: true, opacity: 0.14, depthWrite: false,
        }));
        m.position.copy(p.center);
        m.scale.copy(p.radii);
        m.renderOrder = 2;
        group.add(m);
      });
      group.visible = false;
      this.scene.add(group);
      this.structureMeshes.set(s.key, group);
    });
  }

  buildLobeMeshes(model) {
    this.lobeMeshes = [];
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const n = child.name.toLowerCase();
      const groupKey = Object.keys(MESH_LOBES).find(k => n.includes(k));
      if (!groupKey) return;
      const lobe = MESH_LOBES[groupKey];
      const mesh = new THREE.Mesh(child.geometry, new THREE.MeshBasicMaterial({
        color: new THREE.Color(lobe.color),
        transparent: true,
        opacity: groupKey === 'bridge' ? 0.35 : 0.085,
        depthWrite: false,
        side: THREE.DoubleSide,
      }));
      mesh.visible = false;
      mesh.renderOrder = 1;
      mesh.userData = { id: lobe.id, side: meshSide(child) };
      this.scene.add(mesh);
      this.lobeMeshes.push(mesh);
    });
  }

  /** Quick-navigation targets for the panel's "Go to" list. */
  buildTargets() {
    this.targets = [];
    this.locator.deep.forEach((s) => {
      const c = s.parts[0].center.clone();
      this.targets.push({
        key: s.key, label: s.side === 'Midline' ? s.name : `${s.name} (${s.side})`, category: s.category, point: c,
      });
    });
    const centroid = new THREE.Vector3();
    LOBE_TARGET_GROUPS.forEach((t) => {
      ['Left', 'Right'].forEach((side) => {
        const meshes = this.lobeMeshes.filter(m => m.userData.id === t.key && m.userData.side === side);
        if (!meshes.length) return;
        centroid.set(0, 0, 0);
        let n = 0;
        meshes.forEach((m) => {
          const a = m.geometry.attributes.position.array;
          for (let i = 0; i < a.length; i += 3) {
            centroid.x += a[i]; centroid.y += a[i + 1]; centroid.z += a[i + 2]; n += 1;
          }
        });
        centroid.divideScalar(n);
        // Project the centroid onto the lobe surface, then step ~2 mm into the cortex.
        const surf = this.locator.nearest(centroid, t.mesh ? [t.mesh] : ['affective', 'analytic']);
        const p = new THREE.Vector3().fromArray(this.locator.points, surf.index * 3);
        p.addScaledVector(new THREE.Vector3().subVectors(this.locator.center, p).normalize(), 3);
        this.targets.push({
          key: `${t.key}-${side}`, label: `${t.name} (${side})`, category: 'cortex', point: p,
        });
      });
    });
    const cb = this.lobeMeshes.find(m => m.userData.id === 'cerebellum');
    if (cb) {
      this.targets.push({
        key: 'cerebellum', label: 'Cerebellum', category: 'cereb', point: new THREE.Vector3(-75, -60, 30),
      });
    }
  }

  buildGizmo() {
    this.gizmo = new THREE.TransformControls(this.camera, this.app.renderer.domElement);
    this.gizmo.setSize(0.75);
    this.gizmo.setSpace('world');
    this.gizmo.addEventListener('mouseDown', () => { this.orbit.enabled = false; this.cancelTween(); });
    this.gizmo.addEventListener('mouseUp', () => { this.orbit.enabled = true; });
    this.gizmo.addEventListener('objectChange', () => {
      this.clampTip();
      this.dirty = true;
    });
  }

  buildOverlay() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'bx-overlay';
    document.body.appendChild(this.overlay);
    this.tipLabel = document.createElement('div');
    this.tipLabel.className = 'bx-tip-label';
    this.overlay.appendChild(this.tipLabel);
    this.axisLabels = ORIENTATION.map(([letter, title, p]) => {
      const el = document.createElement('div');
      el.className = 'bx-axis-label';
      el.textContent = letter;
      el.title = title;
      this.overlay.appendChild(el);
      return { el, p: new THREE.Vector3(p[0], p[1], p[2]) };
    });
  }

  /* --------------------------------------------------------- control ---- */

  activate() {
    this.scalpel.group.visible = true;
    this.scalpel.group.scale.set(0.01, 0.01, 0.01);
    TweenMax.to(this.scalpel.group.scale, 1.0, {
      x: 1, y: 1, z: 1, ease: Power2.easeOut
});
    this.setGizmo(this.options.showGizmo);
    this.dirty = true;
  }

  setApproach(azimuthDeg, elevationDeg) {
    this.azimuth = azimuthDeg;
    this.elevation = elevationDeg;
    const az = azimuthDeg * DEG;
    const el = elevationDeg * DEG;
    this.scalpel.setApproach(new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)));
    this.dirty = true;
  }

  setTip(x, y, z) {
    this.scalpel.group.position.set(x, y, z);
    this.clampTip();
    this.dirty = true;
  }

  moveBy(dx, dy, dz) {
    this.cancelTween();
    const p = this.scalpel.tip;
    this.setTip(p.x + dx, p.y + dy, p.z + dz);
  }

  /** Positive = deeper along the blade axis. */
  insert(amount) {
    this.cancelTween();
    this.scalpel.tip.addScaledVector(this.scalpel.approach, -amount);
    this.clampTip();
    this.dirty = true;
  }

  clampTip() {
    this.scalpel.tip.clamp(BOUNDS.min, BOUNDS.max);
  }

  cancelTween() {
    if (this.tween) { this.tween.kill(); this.tween = null; }
  }

  /** Stereotactic-style approach: withdraw, align, then advance to the target along the blade axis. */
  goTo(key) {
    const target = this.targets.find(t => t.key === key);
    if (!target) return;
    this.cancelTween();
    const { tip } = this.scalpel;
    const entry = target.point.clone().addScaledVector(this.scalpel.approach, 190);
    const from = tip.clone();
    const state = { t: 0 };
    this.tween = TweenMax.to(state, 0.7, {
      t: 1,
      ease: Power2.easeInOut,
      onUpdate: () => { tip.lerpVectors(from, entry, state.t); this.dirty = true; },
      onComplete: () => {
        const s2 = { t: 0 };
        this.tween = TweenMax.to(s2, 1.6, {
          t: 1,
          ease: Power3.easeOut,
          onUpdate: () => { tip.lerpVectors(entry, target.point, s2.t); this.dirty = true; },
          onComplete: () => { this.tween = null; },
        });
      },
    });
  }

  setOption(name, value) {
    this.options[name] = value;
    if (name === 'showGizmo') this.setGizmo(value);
    if (name === 'showLabels') this.overlay.style.display = value ? '' : 'none';
    this.dirty = true;
  }

  setGizmo(on) {
    if (on && this.scalpel.group.visible) {
      this.gizmo.attach(this.scalpel.group);
      if (!this.gizmo.parent) this.scene.add(this.gizmo);
    } else {
      this.gizmo.detach();
      this.scene.remove(this.gizmo);
    }
  }

  setView(name) {
    const d = this.camera.position.distanceTo(this.orbit.target) || 380;
    const views = {
      left: [0, 0, -1], right: [0, 0, 1], front: [1, 0, 0], back: [-1, 0, 0], top: [0.001, 1, 0], bottom: [0.001, -1, 0],
    };
    const v = views[name];
    if (!v) return;
    const to = new THREE.Vector3(v[0], v[1], v[2]).normalize().multiplyScalar(d);
    TweenMax.to(this.orbit.target, 1.0, {
      x: 0, y: 0, z: 0, ease: Power2.easeInOut
});
    TweenMax.to(this.camera.position, 1.0, {
      x: to.x, y: to.y, z: to.z, ease: Power2.easeInOut
});
  }

  /** Arrow keys: anatomical axes. PgUp/PgDn (or R/F): superior/inferior. W/S: insert/withdraw. */
  onKeyDown(e) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) {
      if (t.type !== 'range' && t.type !== 'checkbox') return;
      t.blur();
    }
    const step = e.shiftKey ? 0.6 : 2.5;
    let handled = true;
    switch (e.key) {
      case 'ArrowUp': this.moveBy(step, 0, 0); break; // anterior
      case 'ArrowDown': this.moveBy(-step, 0, 0); break; // posterior
      case 'ArrowLeft': this.moveBy(0, 0, -step); break; // toward left hemisphere
      case 'ArrowRight': this.moveBy(0, 0, step); break; // toward right hemisphere
      case 'PageUp': case 'r': case 'R': this.moveBy(0, step, 0); break;
      case 'PageDown': case 'f': case 'F': this.moveBy(0, -step, 0); break;
      case 'w': case 'W': this.insert(step); break;
      case 's': case 'S': this.insert(-step); break;
      case 'g': case 'G': this.panel.toggleOption('showGizmo'); break;
      case 't': case 'T': this.panel.toggleOption('showStructures'); break;
      case 'p': case 'P': this.panel.toggleCollapsed(); break;
      default: handled = false;
    }
    if (handled) e.preventDefault();
  }

  /* ---------------------------------------------------------- update ---- */

  update(dt) {
    this.clock += dt;
    this.scalpel.pulse(this.clock);
    if (this.gizmo.parent) this.gizmo.update();
    if (this.dirty) {
      this.dirty = false;
      this.result = this.locator.locate(this.scalpel.tip);
      this.updateHighlights(this.result);
      this.updateTrajectory();
      this.panel.update(this.result, this.scalpel.tip);
    }
    this.updateOverlay();
  }

  updateHighlights(res) {
    const activeKey = res.region.key;
    this.structureMeshes.forEach((group, key) => {
      const active = key === activeKey;
      group.visible = this.options.showStructures || active;
      group.children.forEach((m) => {
        // eslint-disable-next-line no-param-reassign
        m.material.opacity = active ? 0.5 : 0.13;
      });
    });
    const lobeId = res.region.id === 'white-matter' && res.lobeGroup ? (MESH_LOBES[res.lobeGroup] || {}).id : res.region.id;
    this.lobeMeshes.forEach((m) => {
      const sideOk = m.userData.side === 'Midline' || res.side === 'Midline' || m.userData.side === res.side;
      // eslint-disable-next-line no-param-reassign
      m.visible = res.inside && m.userData.id === lobeId && sideOk;
    });
  }

  updateOverlay() {
    if (!this.options.showLabels) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const project = (p, el) => {
      const v = p.clone().project(this.camera);
      const behind = v.z > 1;
      el.style.display = behind ? 'none' : '';
      el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
    };
    this.axisLabels.forEach(({ el, p }) => project(p, el));
    if (this.result && this.scalpel.group.visible) {
      const r = this.result;
      const side = r.side && r.side !== 'Midline' && r.inside ? ` · ${r.side}` : '';
      const text = `${r.region.name}${side}`;
      if (this.tipLabel.textContent !== text) this.tipLabel.textContent = text;
      this.tipLabel.style.borderColor = r.region.color;
      project(this.scalpel.tip, this.tipLabel);
    } else {
      this.tipLabel.style.display = 'none';
    }
  }
}

export default ScalpelController;
