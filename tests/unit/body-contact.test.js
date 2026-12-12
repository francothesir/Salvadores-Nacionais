import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL } from '../../src/data/characters/index.js';
import { createMatch } from '../../src/core/match.js';
import { createFighter, hurtbox, overlap, worldBox } from '../../src/core/fighter.js';
import { bodyContact, strikeBox } from '../../src/core/contact.js';
import { resolveCombat } from '../../src/core/combat.js';

test('a visible arm or shoe is vulnerable and air between the legs is open', () => {
  for(const face of [1,-1]) {
    const f = createFighter(ALL.majis,face===1?0:1,1000);
    const arm = worldBox(f,{x:78,y:250,w:6,h:7});
    const shoe = worldBox(f,{x:70,y:20,w:5,h:5});
    assert.equal(overlap(arm,worldBox(f,hurtbox(f))),false);
    assert.ok(bodyContact(arm,f),'arm outside the old rectangle');
    assert.ok(bodyContact(shoe,f),'shoe outside the old rectangle');
    assert.equal(bodyContact(worldBox(f,{x:-4,y:20,w:8,h:6}),f),null);
    assert.equal(bodyContact(worldBox(f,{x:73,y:412,w:3,h:4}),f),null);
  }
});

test('an authored kick changes reach when its drawing withdraws and resolves only one contact', () => {
  const st=createMatch({chars:[ALL.majis,ALL.dney],training:false,seed:73});
  const [a,b]=st.f;
  a.x=1000;b.x=1316;
  a.state='attack';a.moveKey='2L';a.move=a.ch.moves['2L'];
  const [hit]=a.move.hits;
  a.sf=7;const extended=strikeBox(a,hit);
  a.sf=9;const retracting=strikeBox(a,hit);
  assert.ok(extended.w>retracting.w);
  const target=worldBox(a,extended);
  assert.ok(bodyContact(target,b));
  assert.equal(bodyContact(worldBox(a,retracting),b),null);
  a.sf=7;const previous=b.hp;
  resolveCombat(st);
  assert.ok(b.hp<previous);
  const events=st.events.filter(e=>e.t==='hit');
  assert.equal(events.length,1);
  assert.ok(events[0].contact.x>=target.l&&events[0].contact.x<=target.r);
  assert.ok(events[0].contact.y>=target.b&&events[0].contact.y<=target.t);
  resolveCombat(st);
  assert.equal(st.events.filter(e=>e.t==='hit').length,1);
  assert.deepEqual(strikeBox({...a,moveKey:'5M'},hit),hit.box);
});
