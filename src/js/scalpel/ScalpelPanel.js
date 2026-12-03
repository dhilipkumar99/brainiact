/* eslint no-param-reassign: ["error", { "props": false }] */
import { CATEGORIES } from './atlas';

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

const AXES = [
  // model axis, label, low-end label, high-end label, slider range (model units), MNI axis
  {
    axis: 'z', label: 'Left–right', lo: 'Left', hi: 'Right', min: -170, max: 170, mni: 'x',
  },
  {
    axis: 'x', label: 'Anterior–posterior', lo: 'Posterior', hi: 'Anterior', min: -200, max: 200, mni: 'y',
  },
  {
    axis: 'y', label: 'Vertical', lo: 'Inferior', hi: 'Superior', min: -180, max: 190, mni: 'z',
  },
];

const fmt = (v, d = 0) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d);

/** DOM control panel for the virtual scalpel. */
class ScalpelPanel {
  constructor(controller) {
    this.c = controller;
    this.root = el('aside', 'bx-panel');
    this.root.innerHTML = `
      <header class="bx-head">
        <div>
          <div class="bx-title">Brainiact</div>
          <div class="bx-sub">Virtual scalpel · neuroanatomy explorer</div>
        </div>
        <button class="bx-icon" data-act="collapse" title="Hide panel (P)">⟩</button>
      </header>
      <section class="bx-readout">
        <div class="bx-chip"></div>
        <div class="bx-region"></div>
        <div class="bx-meta"></div>
        <p class="bx-info"></p>
        <div class="bx-near"></div>
      </section>
      <section class="bx-sec">
        <h3>Go to structure</h3>
        <select class="bx-select"></select>
        <div class="bx-hint">The scalpel withdraws, then advances to the target along its current approach angle.</div>
      </section>
      <section class="bx-sec bx-pos">
        <h3>Tip position <span class="bx-hint">(arrows · PgUp/PgDn or R/F)</span></h3>
      </section>
      <section class="bx-sec">
        <h3>Approach angle &amp; depth <span class="bx-hint">(W insert · S withdraw)</span></h3>
        <label class="bx-slider"><span>Azimuth</span><input type="range" min="-180" max="180" step="1" data-ang="az"><output></output></label>
        <label class="bx-slider"><span>Elevation</span><input type="range" min="-60" max="90" step="1" data-ang="el"><output></output></label>
        <div class="bx-row">
          <button class="bx-btn" data-hold="-1">◀ Withdraw</button>
          <button class="bx-btn bx-primary" data-hold="1">Insert ▶</button>
        </div>
        <div class="bx-row bx-presets">
          <span class="bx-hint">Approach from:</span>
          <button class="bx-mini" data-appr="0,90">Top</button>
          <button class="bx-mini" data-appr="0,15">Front</button>
          <button class="bx-mini" data-appr="180,15">Back</button>
          <button class="bx-mini" data-appr="-90,10">Left</button>
          <button class="bx-mini" data-appr="90,10">Right</button>
        </div>
      </section>
      <section class="bx-sec">
        <h3>Camera view <span class="bx-hint">(drag to orbit · scroll to zoom · right-drag to pan)</span></h3>
        <div class="bx-row bx-views">
          <button class="bx-mini" data-view="left">Left</button>
          <button class="bx-mini" data-view="right">Right</button>
          <button class="bx-mini" data-view="front">Front</button>
          <button class="bx-mini" data-view="back">Back</button>
          <button class="bx-mini" data-view="top">Top</button>
          <button class="bx-mini" data-view="bottom">Bottom</button>
        </div>
      </section>
      <section class="bx-sec bx-toggles">
        <label><input type="checkbox" data-opt="showStructures"> Show all deep structures <kbd>T</kbd></label>
        <label><input type="checkbox" data-opt="showGizmo"> Drag handles (3-axis gizmo) <kbd>G</kbd></label>
        <label><input type="checkbox" data-opt="showTrajectory"> Show insertion path</label>
        <label><input type="checkbox" data-opt="showLabels"> On-screen labels</label>
        <label><input type="checkbox" data-opt="autoRotate"> Auto-rotate brain</label>
      </section>
      <footer class="bx-foot">
        Shift + key = fine steps. Atlas positions are schematic approximations for teaching, not for clinical use.
      </footer>`;
    document.body.appendChild(this.root);

    this.reopen = el('button', 'bx-reopen', '⟨ Scalpel panel');
    this.reopen.title = 'Show panel (P)';
    this.reopen.addEventListener('click', () => this.toggleCollapsed());
    document.body.appendChild(this.reopen);

    this.q = s => this.root.querySelector(s);
    this.buildPositionSliders();
    this.buildSelect();
    this.bind();
  }

  buildPositionSliders() {
    const sec = this.q('.bx-pos');
    this.posInputs = AXES.map((a) => {
      const row = el('label', 'bx-slider bx-axis');
      row.innerHTML = `<span>${a.label}</span>
        <input type="range" min="${a.min}" max="${a.max}" step="0.5">
        <output></output>
        <small class="bx-ends"><i>${a.lo}</i><i>${a.hi}</i></small>`;
      sec.appendChild(row);
      const input = row.querySelector('input');
      input.addEventListener('input', () => {
        const p = this.c.scalpel.tip;
        const v = { x: p.x, y: p.y, z: p.z };
        v[a.axis] = parseFloat(input.value);
        this.c.cancelTween();
        this.c.setTip(v.x, v.y, v.z);
      });
      return { a, input, out: row.querySelector('output') };
    });
  }

  buildSelect() {
    const sel = this.q('.bx-select');
    sel.appendChild(new Option('— choose a target —', ''));
    const order = ['cortex', 'basal', 'limbic', 'dien', 'stem', 'cereb', 'white', 'csf'];
    order.forEach((cat) => {
      const items = this.c.targets.filter(t => t.category === cat).sort((a, b) => a.label.localeCompare(b.label));
      if (!items.length) return;
      const og = document.createElement('optgroup');
      og.label = CATEGORIES[cat].label;
      items.forEach(t => og.appendChild(new Option(t.label, t.key)));
      sel.appendChild(og);
    });
    sel.addEventListener('change', () => {
      if (sel.value) this.c.goTo(sel.value);
      sel.blur();
    });
  }

  bind() {
    this.q('[data-act="collapse"]').addEventListener('click', () => this.toggleCollapsed());

    this.angInputs = {};
    this.root.querySelectorAll('[data-ang]').forEach((input) => {
      this.angInputs[input.dataset.ang] = input;
      input.addEventListener('input', () => {
        this.c.setApproach(parseFloat(this.angInputs.az.value), parseFloat(this.angInputs.el.value));
      });
    });

    this.root.querySelectorAll('[data-appr]').forEach((b) => {
      b.addEventListener('click', () => {
        const [az, elv] = b.dataset.appr.split(',').map(Number);
        this.c.setApproach(az, elv);
      });
    });

    this.root.querySelectorAll('[data-view]').forEach((b) => {
      b.addEventListener('click', () => this.c.setView(b.dataset.view));
    });

    // Press-and-hold insert / withdraw.
    this.root.querySelectorAll('[data-hold]').forEach((b) => {
      let timer = null;
      const dir = Number(b.dataset.hold);
      const stop = () => { clearInterval(timer); timer = null; };
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.c.insert(dir * 2.5);
        stop();
        timer = setInterval(() => this.c.insert(dir * 1.2), 30);
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, stop));
    });

    this.optInputs = {};
    this.root.querySelectorAll('[data-opt]').forEach((input) => {
      const name = input.dataset.opt;
      this.optInputs[name] = input;
      input.checked = name === 'autoRotate' ? this.c.orbit.autoRotate : !!this.c.options[name];
      input.addEventListener('change', () => {
        if (name === 'autoRotate') {
          this.c.orbit.autoRotate = input.checked;
        } else {
          this.c.setOption(name, input.checked);
        }
      });
    });
  }

  toggleOption(name) {
    const input = this.optInputs[name];
    input.checked = !input.checked;
    input.dispatchEvent(new Event('change'));
  }

  toggleCollapsed() {
    document.body.classList.toggle('bx-collapsed');
  }

  update(res, tip) {
    const cat = CATEGORIES[res.region.category] || CATEGORIES.white;
    const chip = this.q('.bx-chip');
    chip.textContent = cat.label;
    chip.style.color = cat.color;
    chip.style.borderColor = cat.color;
    this.q('.bx-region').textContent = res.region.name;
    this.q('.bx-region').style.color = res.region.color;
    const meta = [];
    if (res.inside && res.side) {
      const cerebral = ['cortex', 'white', 'basal', 'limbic'].indexOf(res.region.category) >= 0;
      meta.push(res.side === 'Midline' ? 'Midline' : `${res.side} ${cerebral ? 'hemisphere' : 'side'}`);
    }
    if (res.tissue) meta.push(res.tissue);
    if (res.inside) meta.push(`${res.depthMm.toFixed(0)} mm below brain surface`);
    if (!res.inside) meta.push(`${res.outsideMm.toFixed(0)} mm from brain surface`);
    meta.push(`MNI ≈ (${fmt(res.mni.x)}, ${fmt(res.mni.y)}, ${fmt(res.mni.z)}) mm`);
    this.q('.bx-meta').innerHTML = meta.map(m => `<span>${m}</span>`).join('');
    this.q('.bx-info').textContent = res.region.info;
    this.q('.bx-near').innerHTML = res.nearby.length
      ? `<span class="bx-hint">Nearby:</span> ${res.nearby
        .map(n => `${n.name}${n.side && n.side !== 'Midline' ? ` (${n.side[0]})` : ''} <b>${n.mm.toFixed(0)} mm</b>`).join(' · ')}`
      : '';

    this.posInputs.forEach(({ a, input, out }) => {
      if (document.activeElement !== input) input.value = tip[a.axis];
      const mm = res.mni[a.mni];
      let dirLabel;
      if (a.axis === 'z') dirLabel = mm >= 0 ? 'R' : 'L';
      else if (a.axis === 'x') dirLabel = mm >= 0 ? 'A' : 'P';
      else dirLabel = mm >= 0 ? 'S' : 'I';
      // eslint-disable-next-line no-param-reassign
      out.textContent = `${Math.abs(mm).toFixed(0)} mm ${dirLabel}`;
    });

    const { az, el: elv } = this.angInputs;
    if (document.activeElement !== az) az.value = this.c.azimuth;
    if (document.activeElement !== elv) elv.value = this.c.elevation;
    az.nextElementSibling.textContent = `${Math.round(this.c.azimuth)}°`;
    elv.nextElementSibling.textContent = `${Math.round(this.c.elevation)}°`;
  }
}

export default ScalpelPanel;
