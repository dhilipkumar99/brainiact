import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Procedural surgical scalpel (#11-style pointed blade).
 * The group's origin is the blade TIP; the instrument extends along local +Y.
 */
class Scalpel {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'scalpel';
    this.group.add(Scalpel.buildBlade());
    this.group.add(Scalpel.buildHandle());
    this.tipMarker = Scalpel.buildTip();
    this.group.add(this.tipMarker);
    this.group.traverse((o) => {
      // eslint-disable-next-line no-param-reassign
      o.frustumCulled = false;
    });
    this.approach = new THREE.Vector3(0, 1, 0); // unit vector from tip toward handle
  }

  static steel(color, shininess = 120, specular = 0x555555) {
    return new THREE.MeshPhongMaterial({
      color,
      specular,
      shininess,
      side: THREE.DoubleSide,
    });
  }

  static buildBlade() {
    const s = new THREE.Shape();
    s.moveTo(0, 0); // tip
    s.lineTo(-1.6, 38); // straight spine
    s.lineTo(-1.6, 44);
    s.lineTo(1.2, 44);
    s.lineTo(1.2, 54); // tang
    s.lineTo(4.4, 54);
    s.lineTo(4.4, 44);
    s.lineTo(6.8, 44);
    s.quadraticCurveTo(6.8, 26, 0, 0); // cutting edge
    const geo = new THREE.ExtrudeGeometry(s, {
      amount: 0.7, depth: 0.7, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelSegments: 1, curveSegments: 16,
    });
    geo.translate(0, 0, -0.35);
    const mesh = new THREE.Mesh(geo, Scalpel.steel(0x6c7886, 40, 0x2a2a2a));
    mesh.name = 'blade';
    return mesh;
  }

  static buildHandle() {
    const g = new THREE.Group();
    const handleMat = Scalpel.steel(0x3e4a58, 50);
    const gripMat = Scalpel.steel(0x232b35, 20);

    const bolster = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 2.2, 8, 20), handleMat);
    bolster.position.y = 54;
    g.add(bolster);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.2, 112, 20), handleMat);
    shaft.position.y = 58 + 56;
    shaft.scale.z = 0.55;
    g.add(shaft);

    for (let i = 0; i < 9; i += 1) {
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.55, 6, 24), gripMat);
      ridge.rotation.x = Math.PI / 2;
      ridge.scale.y = 0.55;
      ridge.position.y = 72 + (i * 4.5);
      g.add(ridge);
    }

    const cap = new THREE.Mesh(new THREE.SphereGeometry(4.2, 20, 12), handleMat);
    cap.position.y = 170;
    cap.scale.set(1, 0.6, 0.55);
    g.add(cap);
    return g;
  }

  static buildTip() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff3355, depthTest: false, transparent: true }),
    );
    core.renderOrder = 10;
    g.add(core);
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(4.5, 20, 14),
      new THREE.MeshBasicMaterial({
        color: 0xff3355, transparent: true, opacity: 0.25, depthWrite: false, depthTest: false,
      }),
    );
    halo.renderOrder = 9;
    g.add(halo);
    g.userData.halo = halo;
    return g;
  }

  /** Point the instrument so its handle lies along `dir` (from tip outward). */
  setApproach(dir) {
    this.approach.copy(dir).normalize();
    this.group.quaternion.setFromUnitVectors(UP, this.approach);
  }

  get tip() {
    return this.group.position;
  }

  pulse(t) {
    const s = 1 + (0.25 * Math.sin(t * 4));
    this.tipMarker.userData.halo.scale.set(s, s, s);
  }
}

export default Scalpel;
