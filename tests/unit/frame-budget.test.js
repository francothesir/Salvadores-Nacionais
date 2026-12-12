import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrameBudget } from '../../src/ui/frame-budget.js';
test('mobile quality adapts to sustained misses, ignores background gaps, and restores slowly',()=>{
 const b=createFrameBudget();
 for(let i=0;i<600;i++)b.observe(33.3,true);
 assert.equal(b.status().scale,.625);
 for(let i=0;i<600;i++)b.observe(16.6,true);
 assert.equal(b.status().scale,.75);
 const old=b.status().scale;
 for(let i=0;i<100;i++)b.observe(1000,true);
 assert.equal(b.status().scale,old);
 for(let i=0;i<100;i++)b.observe(50,false);
 assert.equal(b.status().scale,old);
});
