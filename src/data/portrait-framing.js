// Manual facial landmarks reviewed against the heroes; fractions of each approved UI source.
// See docs/portrait-framing.md. Sources remain intact; framing happens before pixel reduction.
export const PORTRAIT_FRAMING = {
  // The ponytail reaches the very top of the source, with most of its volume on the left.
  "portrait-cica": { "bust": true, "center": .535, "margin": .075 },
  "icon-cica": { "source": "portrait-cica", "bust": true, "center": .535, "margin": .075 },
  "portrait-franco": { "faceX": .55, "eye": .28, "chin": .50 },
  "icon-franco": { "top": .025, "faceX": .56, "eye": .422, "chin": .72 },
  "portrait-zanata": {
    "top": 0.0712890625,
    "faceX": 0.545,
    "eye": 0.235,
    "chin": 0.36
  },
  "icon-zanata": {
    "faceX": 0.55,
    "eye": 0.293,
    "chin": 0.461
  },
  "portrait-chupetinha": {
    "faceX": 0.545,
    "eye": 0.26,
    "chin": 0.5
  },
  "icon-chupetinha": {
    "faceX": 0.55,
    "eye": 0.406,
    "chin": 0.824
  },
  "portrait-pavanassi": {
    "faceX": 0.52,
    "eye": 0.1,
    "chin": 0.18
  },
  "icon-pavanassi": {
    "faceX": 0.52,
    "eye": 0.293,
    "chin": 0.496
  },
  "portrait-fujao": {
    "faceX": 0.535,
    "eye": 0.145,
    "chin": 0.265
  },
  "icon-fujao": {
    "faceX": 0.57,
    "eye": 0.469,
    "chin": 0.816
  },
  "portrait-pai-fujao": {
    "faceX": 0.594,
    "eye": 0.27,
    "chin": 0.52
  },
  "icon-pai-fujao": {
    "faceX": 0.594,
    "eye": 0.27,
    "chin": 0.52,
    "source": "portrait-pai-fujao"
  },
  "portrait-laranjao": {
    "top": 0.0673828125,
    "faceX": 0.573,
    "eye": 0.35,
    "chin": 0.56
  },
  "icon-laranjao": {
    "faceX": 0.57,
    "eye": 0.527,
    "chin": 0.906
  },
  "portrait-djabo": {
    "top": 0.005859375,
    "faceX": 0.54,
    "eye": 0.25,
    "chin": 0.453
  },
  "icon-djabo": {
    "faceX": 0.507156,
    "eye": 0.402222,
    "chin": 0.728827
  },
  "portrait-djabo-demonio": {
    "top": 0.0126953125,
    "faceX": 0.54,
    "eye": 0.25,
    "chin": 0.453
  },
  "icon-djabo-demonio": {
    "faceX": 0.507156,
    "eye": 0.402222,
    "chin": 0.728827
  }
};

// Boss avatars use the full-resolution approved portrait, avoiding a second crop
// of the old 256px thumbnail (which clipped hair and enlarged some faces).
for (const id of ['zanata', 'chupetinha', 'pavanassi', 'fujao', 'pai-fujao', 'laranjao', 'djabo', 'djabo-demonio']) {
  PORTRAIT_FRAMING['icon-' + id] = { ...PORTRAIT_FRAMING['portrait-' + id], source: 'portrait-' + id };
}

export const PORTRAIT_TARGETS = {
  portrait: { eye: .28, chin: .50 },
  icon: { eye: .42, chin: .73 },
};
