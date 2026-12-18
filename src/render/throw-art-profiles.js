import { HERO_ART_ACTIONS } from '../data/hero-art-actions.js';

/** Native atlas indices, inspected in the grip-pose catalogs. A grip is held;
 * pull/release drawings must not cycle through a clinch. Distances align the
 * forward hand with the victim's upper torso; native left art has its own fit.
 */
export const THROW_ART_PROFILES = {
  cica: {frames:6,hold:1,pull:2,release:4,clinch:{right:147}},
  franco: {frames:12,hold:3,pull:5,back:6,release:7,clinch:{right:135,left:136}},
  belga: {frames:6,hold:2,pull:3,release:4,clinch:{right:114}},
  majis: {frames:4,hold:1,pull:2,release:3,clinch:{right:117}},
  trunks: {frames:6,hold:2,pull:3,back:3,release:4,clinch:{right:90}},
  ryuchi: {frames:6,hold:3,pull:3,release:4,clinch:{right:121,left:151}},
  mdep: {frames:10,hold:3,pull:6,release:7,clinch:{right:185}},
  chapuh: {frames:4,hold:1,pull:2,release:3,clinch:{right:121}},
  dney: {frames:4,hold:1,pull:2,release:3,clinch:{right:90}},
  zanata: {frames:6,hold:1,pull:2,release:4,clinch:{right:134,left:127}},
  chupetinha: {frames:6,hold:2,pull:1,release:3,clinch:{right:187}},
  pavanassi: {frames:6,hold:1,pull:2,release:4,clinch:{right:146,left:157}},
  fujao: {frames:6,hold:1,pull:2,release:4,clinch:{right:143,left:154}},
  'pai-fujao': {victimAction:'dano-alto',frames:6,hold:1,pull:4,release:3,clinch:{right:164}},
  laranjao: {victimAction:'dano-alto',frames:6,hold:1,pull:2,release:3,clinch:{right:172}},
  'djabo-politico': {victimAction:'dano-alto',frames:12,hold:4,pull:5,release:8,clinch:{right:90,left:126}},
  'djabo-demonio': {victimAction:'dano-alto',frames:12,hold:4,pull:6,release:8,clinch:{right:136,left:144}},
  'majis-hd12': {frames:12,hold:4,pull:5,release:8,clinch:{right:194,left:173}},
  'chapuh-hd12': {frames:12,hold:4,pull:5,back:6,release:7,clinch:{right:210,left:109}},
  'dney-hd12': {frames:12,hold:4,pull:5,release:8,clinch:{right:183,left:90}},
};

/** Resolve the same independently drawn pack that the real sprite reader uses. */
export function throwArtProfile(f, action = 'golpe-throw', face = f.face) {
  const direction = face < 0 ? 'left' : 'right';
  const authored = HERO_ART_ACTIONS[f.ch?.id]?.[action]?.[direction];
  const pack = authored?.pack || f.ch?.spriteFacingPacks?.[direction] || f.ch?.id;
  const key = (pack || '').replace(/-esquerda$/, '');
  const p = THROW_ART_PROFILES[key] || {frames:4,hold:1,pull:2,release:3,clinch:{right:105}};
  return {...p,pack,key,clinchDistance:p.clinch[direction] ?? p.clinch.right};
}

export const throwCell = (p, index, face, name = 'golpe-throw') => ({name,index,frames:p.frames,face,forwardArt:true});
