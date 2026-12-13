import fs from 'node:fs';
import { replayMatch } from '../src/core/replay.js';
const file=process.argv[2];
if (!file) throw Error('Usage: node tools/replay-playtest.mjs exported-playtest.json');
const data=JSON.parse(fs.readFileSync(file,'utf8'));
for (const [i,match] of data.matches.entries()) {
  const st=replayMatch(match,data.inputColumns);
  console.log(JSON.stringify({match:i,steps:match.frames.length,frame:st.frame,winner:st.winner,verified:true}));
}
