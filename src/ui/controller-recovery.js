import { clearCombatInput, clearPressed } from './devices.js';

function clearRecoveryInput(devices) {
  devices.pressed = {};
  clearPressed(devices);
  clearCombatInput(devices);
}

/** Only a device assigned to this match can interrupt it. Never auto-resume. */
export function syncControllerRecovery(app, devices) {
  const lost = devices.lostPads || [];
  devices.lostPads = [];
  if (app.screen !== 'fight') {
    app.missingControllers = [];
    // Loading must not erase a same-index substitution before combat checks it.
    if (app.screen === 'vs') devices.lostPads = lost;
    return;
  }
  app.missingControllers ||= [];
  // Loss during VS/loading must also be detected on the first combat tick.
  const assigned = app.mode === 'vs2' ? app.slots : [app.p1src];
  if (devices.padPolled) for (const index of assigned) {
    if (Number.isInteger(index) && !devices.pads[index] && !lost.some(p => p.index === index))
      lost.push({index, id:devices.padIdentities?.[index]});
  }
  for (const pad of lost) {
    const slot = app.mode === 'vs2' ? app.slots.indexOf(pad.index) : app.p1src === pad.index ? 0 : -1;
    if (slot < 0 || app.missingControllers.some(p => p.slot === slot)) continue;
    app.missingControllers.push({ ...pad, slot });
    app.paused = true; app.sub = null; app.pcur = 0;
    clearRecoveryInput(devices);
  }
  if (!app.missingControllers.length) return;
  // A keyboard may explicitly replace the single-player device. Local VS never
  // steals the other player's keyboard or an already assigned controller.
  if (app.mode !== 'vs2' && devices.kbPressed.start) {
    app.p1src = 'kb'; app.missingControllers = [];
    devices.pressed = {}; devices.kbPressed = {}; clearCombatInput(devices);
    return;
  }
  for (const missing of [...app.missingControllers]) {
    const same = devices.pads[missing.index];
    if (same?.id === missing.id) {
      app.missingControllers = app.missingControllers.filter(p => p !== missing);
      clearRecoveryInput(devices);
      continue;
    }
    const occupied = app.mode === 'vs2' ? app.slots.filter((_, slot) => slot !== missing.slot) : [];
    const replacement = Object.entries(devices.pads).find(([index, pad]) =>
      !occupied.includes(+index) && (pad.pressed.ok || pad.pressed.start));
    if (!replacement) continue;
    const [index, pad] = replacement;
    if (app.mode === 'vs2') app.slots[missing.slot] = +index;
    else app.p1src = +index;
    app.missingControllers = app.missingControllers.filter(p => p !== missing);
    clearRecoveryInput(devices);
  }
}

export function controllerRecoveryMessage(app) {
  if (!app.missingControllers?.length) return '';
  const players = app.missingControllers.map(p => p.slot + 1).join(' e ');
  const label = app.missingControllers.length > 1 ? 'JOGADORES' : 'JOGADOR';
  return `CONTROLE DESCONECTADO · ${label} ${players}. Reconecte; se usar outro controle, aperte Confirmar nele.`
    + (app.mode !== 'vs2' ? ' Enter troca para teclado; depois escolha Continuar.' : ' Depois escolha Continuar.');
}
