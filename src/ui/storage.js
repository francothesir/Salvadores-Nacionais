// The browser may reject the property getter as well as individual operations.
// Keep a session copy per backend; failed writes must beat stale disk values.
const sessions = new WeakMap();
const unavailable = {};
export function browserStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}
function session(storage) {
  const key = storage && typeof storage === 'object' ? storage : unavailable;
  if (!sessions.has(key)) sessions.set(key, { values: new Map(), dirty: new Set(), edits: new Map(), readFailed: !storage, writeFailed: false });
  return sessions.get(key);
}
export function readStored(key, storage = browserStorage()) {
  const s = session(storage);
  if (s.dirty.has(key)) return s.values.get(key) ?? null;
  try {
    const value = storage.getItem(key);
    s.values.set(key, value); s.readFailed = false;
    return value;
  } catch { s.readFailed = true; return s.values.get(key) ?? null; }
}
// A session write may coexist with newer saves from another tab.
export function readPersisted(key, storage = browserStorage()) {
  try { return storage.getItem(key); } catch { return null; }
}
const parseRecord = raw => {
  try { const value=JSON.parse(raw);return value&&typeof value==='object'&&!Array.isArray(value)?value:{}; } catch { return {}; }
};
export function readStoredRecord(key, storage = browserStorage()) {
  const s=session(storage);let raw;
  try { raw=storage.getItem(key); } catch { raw=s.values.get(key); }
  const record=parseRecord(raw);
  for(const [entry,value] of s.edits.get(key)||[]){if(value===null)delete record[entry];else record[entry]=value;}
  return record;
}
export function editStoredRecord(key, entry, value, storage = browserStorage()) {
  const s=session(storage);
  if(!s.edits.has(key))s.edits.set(key,new Map());
  s.edits.get(key).set(entry,value);
  const record=readStoredRecord(key,storage);
  if(writeStored(key,JSON.stringify(record),storage))s.edits.delete(key);
}
export function writeStored(key, value, storage = browserStorage()) {
  const s = session(storage);
  s.values.set(key, value);
  try {
    storage.setItem(key, value); s.dirty.delete(key); s.writeFailed = s.dirty.size > 0;
    return true;
  } catch { s.dirty.add(key); s.writeFailed = true; return false; }
}
export function storageStatus(storage = browserStorage()) {
  const s = session(storage);
  return { persistent: !!storage && !s.readFailed && !s.writeFailed, pendingWrites: s.dirty.size };
}
