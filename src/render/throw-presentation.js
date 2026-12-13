import { SYS } from '../data/system.js';
import { throwArtProfile, throwCell } from './throw-art-profiles.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const ease = value => value * value * (3 - 2 * value);

/**
 * A paired visual grip, never a second simulation. Coordinates are world feet:
 * x is horizontal; y is height above the ground. Rotation is applied in world
 * orientation around pivotY before the fighter's own facing mirror.
 *
 * Backward throws reach their real release position on the LAST held tick.
 * The next tick can use the authoritative air_hit/KO position without a snap.
 * No fighter, buffer, hitbox, damage counter or simulation clock is written.
 */
export function throwPresentation(st) {
  const result = new Map();
  if (!st?.f) return result;
  for (const attacker of st.f) {
    const victim = st.f[1 - attacker.side];
    // The rule may place a backward release beyond a wall for its first tick;
    // bodies() clamps it on the following tick. Keep that one visual position
    // within the same stage limits instead of briefly clipping the body.
    if (attacker.state === 'throwEnd' && victim && ['air_hit', 'ko'].includes(victim.state) && victim.juggleLock) {
      result.set(victim, { x: clamp(victim.x, SYS.WALL_PAD, SYS.STAGE_W - SYS.WALL_PAD), y: victim.y,
        rotation: 0, scaleX: 1, scaleY: 1, pivotY: -250, gripped: false });
      const p=throwArtProfile(attacker);
      if(attacker.throwDir<0&&p.back==null){
        const face=-attacker.face, art=throwArtProfile(attacker,'golpe-throw',face);
        const recovery=Math.min(art.frames-1,art.release+Math.floor(Math.max(0,attacker.sf-5)/8));
        result.set(attacker,{x:attacker.x,y:attacker.y,rotation:0,scaleX:1,scaleY:1,pivotY:-250,phase:'recovery',sprite:throwCell(art,recovery,face)});
      }
    }
    if (attacker.state !== 'throwing' || victim?.state !== 'thrown') continue;
    const sf=Math.max(0,attacker.sf||0), art=throwArtProfile(attacker);
    const caught=ease(clamp(sf/3,0,1));
    const grip=105+(art.clinchDistance-105)*caught;
    // Nine escape ticks remain grounded in the exact clinch drawing. The
    // victim only leaves the grip after that window, never floating at SF6.
    const releaseStart=SYS.THROW.tech+1;
    const release=clamp((sf-releaseStart)/Math.max(1,SYS.THROW.hold-1-releaseStart),0,1);
    const back = attacker.throwDir < 0;
    const travel=ease(release), start=attacker.x+attacker.face*grip;
    const finish=attacker.x+attacker.face*(back?-90:105);
    const arc=Math.sin(Math.PI*release), airborne=release>0;
    const victimAction=airborne?'dano-no-ar':art.victimAction||'dano-baixo';
    const victimArt=throwArtProfile(victim,victimAction);
    const victimIndex=airborne?Math.floor(victimArt.frames*7/48):Math.floor(victimArt.frames*.38);
    result.set(victim, {
      x: clamp(start + (finish - start) * travel, SYS.WALL_PAD, SYS.STAGE_W - SYS.WALL_PAD),
      y: (back ? 145 : 25) * arc,
      rotation: attacker.face * (back ? -.35 : -.1) * arc,
      scaleX: 1,
      scaleY: 1,
      pivotY: -250,
      gripped: !airborne,
      phase: airborne?'release':'clinch',
      sprite: throwCell(victimArt,victimIndex,victim.face,victimAction),
    });
    let face=attacker.face, index=art.hold, selected=art;
    if(airborne){
      if(release<.5)index=art.pull;
      else if(back&&art.back!=null)index=art.back;
      else if(back){face=-face;selected=throwArtProfile(attacker,'golpe-throw',face);index=selected.release;}
      else index=art.release;
    }
    result.set(attacker, {
      x: attacker.x, y: attacker.y,
      rotation: 0,
      scaleX: 1, scaleY: 1, pivotY: -250,
      gripped: false,
      phase:airborne?'release':'clinch',
      sprite:throwCell(selected,index,face),
    });
  }
  return result;
}
