export const AUDIO_CHANNELS = [['music', 'TRILHA'], ['ambience', 'AMBIÊNCIA'], ['effects', 'EFEITOS']];
const AUDIO_KEY = 'sn-volume';

export function readAudioVolumes(storage) {
  let saved;
  try { saved = JSON.parse(storage?.getItem(AUDIO_KEY)); } catch { /* first run or blocked storage */ }
  return Object.fromEntries(AUDIO_CHANNELS.map(([id]) => {
    const value = saved?.[id];
    return [id, Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 100];
  }));
}

export function storeAudioVolumes(storage, levels) {
  try { storage?.setItem(AUDIO_KEY, JSON.stringify(levels)); } catch { /* private browsing */ }
}
