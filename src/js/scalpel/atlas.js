/**
 * Schematic anatomical atlas for the BrainUVs.obj model.
 *
 * Model space (derived from the mesh's own labelled groups):
 *   +X = anterior (frontal pole ≈ +134, occipital pole ≈ -148)
 *   +Y = superior (vertex ≈ +124, medulla ≈ -123)
 *   +Z = RIGHT hemisphere. This follows from a right-handed frame with +X anterior
 *        and +Y superior. (The original model names its +Z groups "*_left", but those
 *        are labels from the AI-memory demo, not anatomical sides.)
 *
 * Deep structures are defined in approximate MNI coordinates (mm, x = +right,
 * y = +anterior, z = +superior) and mapped into model space with a linear
 * fit of the model's extents to the MNI152 brain. Brainstem structures are
 * fitted directly to the mesh, which sits slightly anterior of MNI.
 *
 * This is a teaching approximation, not a stereotactic atlas.
 */
import * as THREE from 'three';

export const MM = { ap: 1.62, si: 1.62, lr: 1.68 };
const OFFSET = { x: 20.5, y: -2.4, z: -2.0 };

/** MNI (mm) -> model units */
export function mniToModel(x, y, z) {
  return new THREE.Vector3(MM.ap * y + OFFSET.x, MM.si * z + OFFSET.y, MM.lr * x + OFFSET.z);
}

/** model units -> approximate MNI (mm) */
export function modelToMni(v) {
  return {
    x: (v.z - OFFSET.z) / MM.lr,
    y: (v.x - OFFSET.x) / MM.ap,
    z: (v.y - OFFSET.y) / MM.si,
  };
}

export const MIDLINE_Z = OFFSET.z;
export const UNITS_PER_MM = (MM.ap + MM.si + MM.lr) / 3;

export const CATEGORIES = {
  cortex: { label: 'Cerebral cortex', color: '#7cc4ff' },
  white: { label: 'White matter', color: '#d7dee8' },
  basal: { label: 'Basal ganglia', color: '#ffb84d' },
  limbic: { label: 'Limbic system', color: '#ff6f91' },
  dien: { label: 'Diencephalon', color: '#b892ff' },
  stem: { label: 'Brainstem', color: '#4dd6a8' },
  cereb: { label: 'Cerebellum', color: '#9be15d' },
  csf: { label: 'Ventricular system', color: '#5ec8e5' },
  outside: { label: 'Outside the brain', color: '#8b97a8' },
};

/**
 * Deep structures. `mni` parts are [x, y, z] centre + [rx, ry, rz] radii in mm
 * (x is given for the RIGHT side; bilateral structures are mirrored).
 * `model` parts are given directly in model units.
 */
const DEEP = [
  {
    id: 'thalamus',
    name: 'Thalamus',
    category: 'dien',
    bilateral: true,
    color: '#b892ff',
    info: 'Relay hub between the cortex and the rest of the nervous system: routes sensory (except smell) and motor signals, and regulates consciousness, sleep and alertness.',
    mni: [[[11, -18, 7], [7, 14, 9]]],
  },
  {
    id: 'hypothalamus',
    name: 'Hypothalamus',
    category: 'dien',
    color: '#d49bff',
    info: 'Homeostatic control centre: body temperature, hunger, thirst, circadian rhythms and hormone release via the pituitary gland.',
    mni: [[[0, -4, -9], [6, 6, 5]]],
  },
  {
    id: 'third-ventricle',
    name: 'Third ventricle',
    category: 'csf',
    color: '#5ec8e5',
    info: 'Narrow midline CSF cavity between the two thalami; connects the lateral ventricles to the fourth ventricle via the cerebral aqueduct.',
    mni: [[[0, -12, 3], [2.5, 13, 8]]],
  },
  {
    id: 'pineal',
    name: 'Pineal gland',
    category: 'dien',
    color: '#e0b3ff',
    info: 'Small endocrine gland of the epithalamus that secretes melatonin and helps regulate sleep–wake (circadian) cycles.',
    mni: [[[0, -33, 2], [3, 3.5, 3]]],
  },
  {
    id: 'caudate',
    name: 'Caudate nucleus',
    category: 'basal',
    bilateral: true,
    color: '#ffb84d',
    info: 'C-shaped part of the striatum: goal-directed behaviour, learning and memory, eye movements. Degenerates early in Huntington’s disease.',
    mni: [[[13, 13, 9], [5, 8, 8]], [[19, -6, 21], [3.5, 11, 4]]],
  },
  {
    id: 'putamen',
    name: 'Putamen',
    category: 'basal',
    bilateral: true,
    color: '#ffa53d',
    info: 'Part of the striatum (with the caudate). Regulates movement and motor learning; dopamine loss here underlies Parkinsonian symptoms.',
    mni: [[[25, 2, 1], [5, 14, 9]]],
  },
  {
    id: 'pallidus',
    name: 'Globus pallidus',
    category: 'basal',
    bilateral: true,
    color: '#ffd27d',
    info: 'Main output nucleus of the basal ganglia; inhibits the thalamus to fine-tune voluntary movement. The internal segment (GPi) is a deep-brain-stimulation target.',
    mni: [[[19, -3, -1], [3.5, 7, 5]]],
  },
  {
    id: 'accumbens',
    name: 'Nucleus accumbens',
    category: 'basal',
    bilateral: true,
    color: '#ffcf33',
    info: 'Ventral striatum: reward, motivation and reinforcement learning. Central to addiction.',
    mni: [[[10, 11, -8], [4, 4.5, 4]]],
  },
  {
    id: 'stn',
    name: 'Subthalamic nucleus',
    category: 'basal',
    bilateral: true,
    color: '#ffe08a',
    info: 'Small lens-shaped nucleus of the basal-ganglia indirect pathway; the most common deep-brain-stimulation target for Parkinson’s disease.',
    mni: [[[12, -13, -5], [3, 4, 2.5]]],
  },
  {
    id: 'amygdala',
    name: 'Amygdala',
    category: 'limbic',
    bilateral: true,
    color: '#ff6f91',
    info: 'Almond-shaped nucleus in the medial temporal lobe: emotional processing, fear and threat detection, and emotional memory.',
    mni: [[[23, -4, -19], [6, 6, 6]]],
  },
  {
    id: 'hippocampus',
    name: 'Hippocampus',
    category: 'limbic',
    bilateral: true,
    color: '#ff8fa8',
    info: 'Forms new declarative (episodic) memories and supports spatial navigation. One of the first regions affected in Alzheimer’s disease.',
    mni: [[[27, -15, -16], [6, 9, 5.5]], [[29, -31, -7], [5, 10, 5]]],
  },
  {
    id: 'insula',
    name: 'Insula',
    category: 'cortex',
    bilateral: true,
    color: '#7cc4ff',
    info: 'Cortex folded deep inside the lateral (Sylvian) sulcus: interoception, taste, pain, and emotional/bodily self-awareness.',
    mni: [[[38, 2, 4], [4, 18, 13]]],
  },
  // ---- Fitted to the mesh in model units (bilateral ones are mirrored about the midline) ----
  {
    id: 'lateral-ventricle',
    name: 'Lateral ventricle',
    category: 'csf',
    bilateral: true,
    color: '#5ec8e5',
    info: 'Largest CSF-filled cavities of the brain; the choroid plexus inside them produces cerebrospinal fluid.',
    model: [[[-5, 34, -16], [36, 8, 8]]],
  },
  {
    id: 'corpus-callosum',
    name: 'Corpus callosum',
    category: 'white',
    color: '#e6edf5',
    info: 'Largest white-matter tract of the brain (~200 million axons), connecting the left and right cerebral hemispheres.',
    model: [[[-5, 54, -2], [42, 9, 15]], [[48, 36, -2], [16, 16, 11]], [[-55, 30, -2], [16, 20, 14]]],
  },
  // ---- Brainstem: fitted to the mesh in model units ----
  {
    id: 'midbrain',
    name: 'Midbrain (mesencephalon)',
    category: 'stem',
    color: '#4dd6a8',
    info: 'Top of the brainstem: eye-movement control, visual and auditory reflexes (superior/inferior colliculi). Contains the substantia nigra and red nucleus.',
    model: [[[-6, -30, -3], [15, 13, 19]]],
  },
  {
    id: 'substantia-nigra',
    name: 'Substantia nigra',
    category: 'stem',
    bilateral: true,
    color: '#2fb58a',
    info: 'Dopamine-producing neurons projecting to the striatum. Their loss causes Parkinson’s disease.',
    model: [[[3, -34, -14], [4, 6, 4]]],
  },
  {
    id: 'red-nucleus',
    name: 'Red nucleus',
    category: 'stem',
    bilateral: true,
    color: '#e05a5a',
    info: 'Midbrain motor nucleus involved in coordinating limb (especially arm) movements; relays cerebellar output.',
    model: [[[-5, -28, -8.5], [4.5, 4.5, 4.5]]],
  },
  {
    id: 'pons',
    name: 'Pons',
    category: 'stem',
    color: '#3fc79c',
    info: 'Relays signals between the cerebrum and cerebellum; helps regulate breathing and REM sleep. Houses cranial nerve nuclei V–VIII.',
    model: [[[-13, -62, -3], [18, 17, 24]]],
  },
  {
    id: 'fourth-ventricle',
    name: 'Fourth ventricle',
    category: 'csf',
    color: '#5ec8e5',
    info: 'CSF cavity between the pons/medulla and the cerebellum; drains into the subarachnoid space and central canal.',
    model: [[[-34, -60, -3], [5, 10, 8]]],
  },
  {
    id: 'medulla',
    name: 'Medulla oblongata',
    category: 'stem',
    color: '#35b98f',
    info: 'Lowest part of the brainstem: vital autonomic control of breathing, heart rate and blood pressure; reflexes such as swallowing, coughing and vomiting.',
    model: [[[-32, -102, -3], [11, 24, 14]]],
  },
];

/** Mesh groups of BrainUVs.obj -> anatomical lobes. */
export const MESH_LOBES = {
  episodic: {
    id: 'frontal',
    name: 'Frontal lobe',
    category: 'cortex',
    color: '#6fb7ff',
    info: 'Executive function, planning, decision-making and personality. Contains the primary motor cortex (precentral gyrus) and Broca’s speech area (usually left).',
  },
  process: {
    id: 'parietal',
    name: 'Parietal lobe',
    category: 'cortex',
    color: '#8ad0ff',
    info: 'Somatosensory processing (postcentral gyrus), spatial awareness, attention and integration of sensory information.',
  },
  semantic: {
    id: 'temporal',
    name: 'Temporal lobe',
    category: 'cortex',
    color: '#7ce0ff',
    info: 'Hearing (primary auditory cortex), language comprehension (Wernicke’s area, usually left), object recognition and memory.',
  },
  affective: {
    id: 'occipital',
    name: 'Occipital lobe',
    category: 'cortex',
    color: '#9fb4ff',
    info: 'Visual processing. Contains the primary visual cortex (V1) around the calcarine sulcus.',
  },
  analytic: {
    id: 'occipital',
    name: 'Occipital lobe',
    category: 'cortex',
    color: '#9fb4ff',
    info: 'Visual processing. Contains the primary visual cortex (V1) around the calcarine sulcus.',
  },
  cerebellum: {
    id: 'cerebellum',
    name: 'Cerebellum',
    category: 'cereb',
    color: '#9be15d',
    info: 'Coordinates movement, balance and posture; motor learning and timing. Also contributes to cognition and language.',
  },
  bridge: {
    id: 'corpus-callosum',
    name: 'Corpus callosum',
    category: 'white',
    color: '#e6edf5',
    info: 'Largest white-matter tract of the brain (~200 million axons), connecting the left and right cerebral hemispheres.',
  },
};

export const WHITE_MATTER = {
  id: 'white-matter',
  name: 'Cerebral white matter',
  category: 'white',
  color: '#d7dee8',
  info: 'Myelinated axon bundles connecting cortical areas to each other and to deep structures (association, commissural and projection fibres such as the internal capsule).',
};

export const INTERNAL_CAPSULE = {
  id: 'internal-capsule',
  name: 'Internal capsule region',
  category: 'white',
  color: '#e6edf5',
  info: 'Compact band of projection fibres between the thalamus/caudate and the lentiform nucleus, carrying motor (corticospinal) '
    + 'and sensory (thalamocortical) pathways. Small strokes here cause major deficits.',
};

export const EXTERNAL_CAPSULE = {
  id: 'external-capsule',
  name: 'External capsule region',
  category: 'white',
  color: '#e6edf5',
  info: 'Thin sheet of white matter between the putamen and the claustrum/insula, carrying association and corticostriatal fibres.',
};

export const OUTSIDE = {
  id: 'outside',
  name: 'Outside the brain',
  category: 'outside',
  color: '#8b97a8',
  info: 'Move the scalpel tip into the brain to identify a structure.',
};

function ellipsoidFromParts(parts, toModel, mirror) {
  return parts.map(([c, r]) => {
    if (toModel) {
      const x = mirror ? -c[0] : c[0];
      return {
        center: mniToModel(x, c[1], c[2]),
        radii: new THREE.Vector3(MM.ap * r[1], MM.si * r[2], MM.lr * r[0]),
      };
    }
    const z = mirror ? 2 * MIDLINE_Z - c[2] : c[2];
    return {
      center: new THREE.Vector3(c[0], c[1], z),
      radii: new THREE.Vector3(r[0], r[1], r[2]),
    };
  });
}

/**
 * Expanded list of deep structures; bilateral structures produce one entry
 * per hemisphere, labelled by which side of the midline they fall on.
 */
export function buildDeepStructures() {
  const out = [];
  DEEP.forEach((s) => {
    const toModel = !!s.mni;
    const parts = s.mni || s.model;
    if (s.bilateral) {
      [false, true].forEach((mirror) => {
        const built = ellipsoidFromParts(parts, toModel, mirror);
        const side = built[0].center.z > MIDLINE_Z ? 'Right' : 'Left';
        out.push({
          ...s, side, key: `${s.id}-${side[0]}`, parts: built,
        });
      });
    } else {
      out.push({
        ...s, side: 'Midline', key: s.id, parts: ellipsoidFromParts(parts, toModel, false),
      });
    }
  });
  out.forEach((s) => {
    // eslint-disable-next-line no-param-reassign
    s.volume = s.parts.reduce((acc, p) => acc + (p.radii.x * p.radii.y * p.radii.z), 0);
  });
  return out;
}
