// Contact rectangles in root-relative world pixels, with +X facing forward.
// Each entry lists [drawing, furthest point, bottom, top] from the visible
// limb, glove or instrument. These maps intentionally exclude painted trails.
export const HERO_CONTACT = {
  majis: {
    '5L': {
      right: [[4,194,282,323],[5,184,283,324],[6,181,305,345]],
      left: [[4,215,279,322],[5,204,282,322],[6,220,274,306]],
    },
    '2L': {
      right: [[5,252,26,83],[6,211,27,91]],
      left: [[5,280,30,97],[6,203,30,99]],
    },
  },
  chapuh: {
    '5L': { right:[[4,151,309,375]], left:[[4,165,321,384]] },
    '2L': {
      right:[[4,259,29,99],[5,228,26,77]],
      left:[[4,260,21,74],[5,231,26,73]],
    },
  },
  dney: {
    '5L': { right:[[4,188,330,374]], left:[[4,175,331,374]] },
    '2L': {
      right:[[4,195,20,93],[5,202,24,72],[6,202,24,82]],
      left:[[4,202,24,80],[5,205,19,73],[6,167,23,78]],
    },
  },
};
