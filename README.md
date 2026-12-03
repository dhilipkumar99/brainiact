# Brainiact: virtual scalpel neuroanatomy explorer

**Live site:** https://dhilipkumar99.github.io/brainiact/

An interactive 3D brain for the classroom. You can rotate and zoom the brain, then move a
virtual scalpel along all three axes, including deep **into** the brain, to point at cortical
and deep structures. The panel shows the structure under the blade tip, its function, its depth
below the brain surface, and approximate MNI coordinates.

Built on [victors1681/3dbrain](https://github.com/victors1681/3dbrain) (three.js particle brain, MIT).

## Using it in class

| Action | Mouse / UI | Keyboard |
| --- | --- | --- |
| Rotate / zoom / pan the brain | drag · scroll · right-drag | n/a |
| Move the scalpel tip | drag the coloured gizmo arrows, or the **Tip position** sliders | arrows = left/right and anterior/posterior · PgUp/PgDn or R/F = superior/inferior |
| Insert / withdraw along the blade | hold **Insert** / **Withdraw** | W / S |
| Change the approach angle | Azimuth / Elevation sliders, or the *Approach from* presets | n/a |
| Jump to a structure | **Go to structure** list (the blade withdraws, then advances along its axis) | n/a |
| Show all deep structures | checkbox | T |
| Toggle drag gizmo | checkbox | G |
| Hide the panel (for projection) | ⟩ button | P |

Hold **Shift** with any movement key for fine steps.

### What it can identify

* **Cerebral cortex and white matter:** frontal, parietal, temporal and occipital lobes (gray matter vs. subcortical white matter vs. deep white matter), insula
* **Basal ganglia:** caudate, putamen, globus pallidus, nucleus accumbens, subthalamic nucleus
* **Limbic system:** hippocampus, amygdala
* **Diencephalon:** thalamus, hypothalamus, pineal gland
* **Brainstem:** midbrain, substantia nigra, red nucleus, pons, medulla oblongata
* **Cerebellum**, **corpus callosum**, internal/external capsule region
* **Ventricles:** lateral, third and fourth

Left and right are anatomical (the patient's left and right). The orientation markers
(A/P, S/I, L/R) follow the view.

> Deep-structure positions come from a schematic atlas: approximate MNI-space ellipsoids,
> calibrated to this mesh. They are meant for teaching, not for clinical or stereotactic use.

## How it works

`src/js/scalpel/` contains everything added on top of the original project:

* `atlas.js` maps the model to approximate MNI space, holds deep-structure definitions and region descriptions, and maps the mesh's labelled groups to lobes.
* `RegionLocator.js` answers "what is at this point?". It uses a spatial hash over the mesh surface for nearest-surface and lobe queries, a radial outer-hull envelope for inside/outside and depth, and ellipsoid tests for deep nuclei (the smallest containing structure wins). One query takes about 0.4 ms.
* `Scalpel.js` builds the procedural #11-blade scalpel. Its origin is the blade tip.
* `ScalpelController.js` handles state, keyboard input, the drag gizmo (`THREE.TransformControls`), guided insertion, highlighting and on-screen labels.
* `ScalpelPanel.js` is the control panel UI.

The original developer GUI and stats panel are still there: press <kbd>`</kbd> to show them.

## Development

The original toolchain is webpack 3 / Babel 6, which needs **Node 16** (see `.nvmrc`).

```bash
nvm use          # Node 16
npm ci
npm run dev      # http://localhost:8080
npm run build    # outputs dist/
```

Every push to `main` builds and deploys to GitHub Pages through `.github/workflows/deploy.yml`.
