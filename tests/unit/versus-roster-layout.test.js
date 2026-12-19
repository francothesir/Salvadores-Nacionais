import test from 'node:test';
import assert from 'node:assert/strict';
import { HEROES, BOSSES } from '../../src/data/characters/index.js';
import { foeCards, heroCards, moveHero, FOE_GRID } from '../../src/ui/retro-screens.js';
import { availableRivals, rivalRoster, isRivalLocked, rivalUnlockChapter } from '../../src/ui/rivals.js';
import { PORTRAIT_FRAMING } from '../../src/data/portrait-framing.js';
import { portraitSourceAsset, portraitGeometry } from '../../src/render/portrait-framing.js';

test('the complete roster on a fresh save and random choice fit together below the fighter previews', () => {
  const roster = rivalRoster();
  assert.equal(roster.length, HEROES.length + BOSSES.length + 1);
  assert.equal(roster.at(-1), null);
  const boxes = foeCards(roster.length);
  assert.equal(FOE_GRID, 9, 'keyboard/controller navigation uses nine columns');
  for (const [i, box] of boxes.entries()) {
    assert.ok(box.x >= 0 && box.x + box.w <= 1920);
    assert.ok(box.y >= 470 && box.y + box.h < 920, `card ${i} avoids previews and footer`);
    for (const other of boxes.slice(i + 1)) {
      assert.ok(box.x + box.w < other.x || other.x + other.w < box.x || box.y + box.h < other.y || other.y + other.h < box.y, 'cards never overlap');
    }
  }
});

test('every boss avatar uses the detailed source and a centered, uniform face crop', () => {
  for (const id of [...BOSSES.map(ch => ch.id), 'djabo-demonio']) {
    const asset = `icon-${id}`, face = PORTRAIT_FRAMING[asset];
    assert.equal(portraitSourceAsset(asset), `portrait-${id}`, 'never enlarge a thumbnail that already clipped the face');
    const box = portraitGeometry(768, 1024, 160, 141, face, 'icon');
    assert.ok(Math.abs(box.width / 768 - box.height / 1024) < 1e-10);
    const eye = box.y + face.eye * box.height;
    const chin = box.y + face.chin * box.height;
    assert.ok(eye > 0 && chin < 141, `${id} eyes and chin remain within the card`);
    assert.ok(Math.abs(box.x + face.faceX * box.width - 80) < 1e-8, `${id} stays horizontally centered`);
  }
});


test('locked slots remain visible but cannot be confirmed or sampled, then unlock chapter by chapter', () => {
  for (let done = 0; done <= 7; done++) {
    const progress = { franco: done }, slots = rivalRoster(), allowed = availableRivals(progress);
    assert.equal(slots.length, 17);
    assert.equal(allowed.filter(ch => ch?.boss).length, done);
    for (const [index, boss] of BOSSES.entries()) {
      assert.equal(rivalUnlockChapter(boss), index + 1);
      assert.equal(isRivalLocked(boss, progress), index >= done);
      assert.equal(allowed.includes(boss), index < done);
    }
  }
});


test('protagonist and rival steps share card metrics with five/nine-column navigation', () => {
  const heroes = heroCards(false), rivals = foeCards(17), story = heroCards(true);
  assert.equal(heroes.length, 9);
  for (const b of heroes) {
    assert.equal(b.w, rivals[0].w); assert.equal(b.h, rivals[0].h);
    assert.ok(b.y >= 490 && b.y + b.h < 920);
  }
  assert.equal(heroes[1].x - heroes[0].x, rivals[1].x - rivals[0].x);
  assert.equal(heroes[5].y - heroes[0].y, rivals[9].y - rivals[0].y);
  for (const row of [heroes, story]) {
    assert.equal(row[5].x + row[8].x, row[0].x + row[4].x);
    assert.equal(row[5].x, (row[0].x + row[1].x) / 2);
    for (const [i, a] of row.entries()) {
      const j = moveHero(i, { down: true });
      assert.notEqual(row[j].y, a.y);
      assert.ok(Math.abs(a.x - row[j].x) <= (row[1].x - row[0].x) / 2);
    }
  }
  assert.equal((heroes[0].x + heroes[4].x + heroes[4].w) / 2, 960);
  assert.equal(story[0].x, 560); assert.equal(story[0].y, 505); assert.equal(story[0].w, 155);
});
