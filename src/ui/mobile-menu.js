import { ptext, ptextWidth, pwrap, pixelPortrait, pixelIcon, drawLockedPortrait, fighterPhoto, goldLogo, drawWorldMap } from '../render/retro-ui.js';
import { comicAssetId, comicImageEl } from '../render/comic-ui.js';
import { portraitId, portraitSourceAsset } from '../render/portrait-framing.js';
import { faceFlip } from './retro-screens.js';
import { drawStagePreview, stagePreviewKey } from './stage-select.js';
import { drawHeroEnding } from './story-screens.js';

// The touch menu uses the same pixel lettering, portraits and logo as the PC.
// Canvases are decorative: the native headings/buttons remain the accessible UI.
export function pixelLabel(canvas, label, style = 'cream', maxWidth = 260) {
  const key = `${label}|${style}|${maxWidth}`;
  if (canvas.dataset.paint === key) return;
  const lines = pwrap(label, maxWidth - 12, 2);
  canvas.width = Math.min(maxWidth, Math.max(24, ...lines.map(line => ptextWidth(line, 2) + 12)));
  canvas.height = Math.max(28, lines.length * 24 + 4);
  const c = canvas.getContext('2d');
  lines.forEach((line, i) => ptext(c, line, canvas.width / 2, 14 + i * 24, 2, style, 'center', maxWidth - 12));
  canvas.dataset.paint = key;
}

export function menuRole(id) {
  if (id.startsWith('pick-')) return 'fighter';
  if (['back', 'previous'].includes(id)) return 'back';
  if (['confirm-selection', 'confirm-stage', 'next', 'fight'].includes(id)) return 'primary';
  return 'option';
}

export function createMobileMenu(root, heading, summary, list, actions) {
  const header = document.createElement('header'); header.className = 'mobile-menu-header';
  const logo = document.createElement('canvas'); logo.className = 'mobile-menu-logo'; logo.setAttribute('aria-hidden', 'true');
  const title = document.createElement('canvas'); title.className = 'mobile-menu-title'; title.setAttribute('aria-hidden', 'true');
  const hint = document.createElement('p'); hint.className = 'mobile-menu-hint';
  const body = document.createElement('div'); body.className = 'mobile-menu-body';
  const art = document.createElement('aside'); art.className = 'mobile-menu-art'; art.setAttribute('aria-hidden', 'true');
  const portrait = document.createElement('canvas'); portrait.width = 220; portrait.height = 220; art.append(portrait);
  const content = document.createElement('div'); content.className = 'mobile-menu-content';
  const details = document.createElement('dl'); details.className = 'mobile-menu-details';
  header.append(logo, heading, title, hint); content.append(summary, list, details); body.append(art, content);
  root.replaceChildren(header, body, actions);
  let screenKey = '', detailKey = '', artKey = '', logoReady = false;
  return function sync(meta, titleText, items) {
    const { screen = '', sub = '', preview, opponent, chapter, stagePreview, endingPanel, lockedChapter = 0, selectionTheme = '' } = meta;
    root.dataset.selectionTheme = selectionTheme;
    const key = `${screen}:${sub}`;
    if (key !== screenKey) { body.scrollTop = 0; artKey = ''; screenKey = key; }
    if (root.dataset.screen !== screen) root.dataset.screen = screen;
    if (root.dataset.sub !== (sub || '')) root.dataset.sub = sub || '';
    const layout = screen === 'title' ? 'title' : ['select', 'selectFoe'].includes(screen) ? 'select' : screen === 'vs' ? 'versus' : screen.startsWith('story') ? 'story' : 'list';
    if (root.dataset.layout !== layout) root.dataset.layout = layout;
    const touch = document.documentElement.classList.contains('touch');
    if (!touch) return;
    if (selectionTheme === 'retro' || screen === 'selectFoe') {
      const text = lockedChapter ? `BLOQUEADO · Conclua o capítulo ${lockedChapter} da História com qualquer Salvador.` : preview ? `${preview.name} · ${preview.style}` : 'ALEATÓRIO · UM RIVAL LIBERADO';
      if (summary.textContent !== text) summary.textContent = text;
    }
    pixelLabel(title, titleText, 'gold', screen === 'title' ? 340 : 600);
    const titleWidth = `${title.width * 1.5}px`;
    if (title.style.width !== titleWidth) title.style.width = titleWidth;
    if (!logoReady && screen === 'title') {
      const image = goldLogo();
      if (image) { logo.width = image.width; logo.height = image.height; logo.getContext('2d').drawImage(image, 0, 0); logoReady = true; }
    }
    logo.hidden = screen !== 'title' || !logoReady;
    title.hidden = screen === 'title' && logoReady;
    const hintText = screen === 'fight' ? 'JOGUE EM PÉ OU DE LADO · CONTINUAR RETOMA A PARTIDA' : screen === 'title' ? 'JOGUE EM PÉ OU DE LADO · TOQUE PARA ESCOLHER' : '';
    if (hint.textContent !== hintText) hint.textContent = hintText;
    hint.hidden = !hint.textContent;
    root.dataset.endingPanel = String(!!endingPanel);
    const showMap = screen === 'storyMap';
    art.hidden = !preview && !showMap && !stagePreview && !lockedChapter;
    const stageId = stagePreview === 'random' ? null : stagePreview;
    const nextArt = stagePreview ? stagePreviewKey(stageId) : `${screen}|locked:${lockedChapter}|${portraitId(preview)}|${portraitId(opponent)}|${chapter ?? ''}|ending:${!!endingPanel}`;
    if (!art.hidden && artKey !== nextArt) {
      const width = stagePreview || endingPanel ? 640 : 220, height = stagePreview ? 360 : endingPanel ? 300 : 220;
      if (portrait.width !== width || portrait.height !== height) { portrait.width = width; portrait.height = height; }
      const c = portrait.getContext('2d'); c.clearRect(0, 0, portrait.width, portrait.height);
      if (stagePreview) {
        drawStagePreview(c, stageId, 0, 0, width, height); artKey = nextArt;
      } else if (endingPanel && preview) {
        drawHeroEnding(c, preview, 0, 0, width, height);
        if (comicImageEl(portraitSourceAsset('portrait-' + preview.id))) artKey = nextArt;
      } else if (lockedChapter) {
        drawLockedPortrait(c, 0, 0, width, height); artKey = nextArt;
      } else if (showMap) {
        drawWorldMap(c, 10, 55, 200, 2);
        ptext(c, `CAPÍTULO ${(chapter ?? 0) + 1}`, 110, 180, 2, 'gold'); artKey = nextArt;
      } else if (preview) {
        if (opponent) {
          const a = pixelPortrait(c, portraitId(preview), 0, 25, 105, 180, faceFlip(preview.id, 1));
          const b = pixelPortrait(c, portraitId(opponent), 115, 25, 105, 180, faceFlip(opponent.id, -1));
          ptext(c, 'VS', 110, 110, 3, 'gold'); if (a && b) artKey = nextArt;
        } else if (pixelPortrait(c, portraitId(preview), 0, 0, 220, 220)) artKey = nextArt;
      }
    }
    const rows = meta.details || [], nextDetails = JSON.stringify(rows);
    if (detailKey !== nextDetails) {
      details.replaceChildren(...rows.flatMap(row => {
        const term = document.createElement('dt'), text = document.createElement('dd');
        term.textContent = row.label; text.textContent = row.value; return [term, text];
      })); detailKey = nextDetails;
    }
    details.hidden = !rows.length;
    for (const button of root.querySelectorAll('button[data-action]')) {
      const item = items.find(item => item.id === button.dataset.action);
      if (!item) continue;
      const image = button.querySelector('img'), id = comicAssetId(item.icon)?.replace(/^icon-/, '');
      if (image && id || item.locked) {
        let icon = button.querySelector('.mobile-fighter-icon');
        if (!icon) {
          icon = document.createElement('canvas'); icon.className = 'mobile-fighter-icon'; icon.width = icon.height = 64;
          icon.hidden = true;
          icon.setAttribute('aria-hidden', 'true');
          Object.assign(icon.style, { width: '52px', height: '52px', flexShrink: '0', imageRendering: 'pixelated', background: 'transparent' });
          if (image) image.after(icon); else button.prepend(icon);
        }
        const paint = item.locked ? `locked:${item.chapter}` : `${selectionTheme === 'retro' || screen === 'selectFoe' ? 'retro' : 'photo'}|${id}|${comicImageEl(portraitSourceAsset('icon-' + id)) ? 'icon' : 'portrait'}`;
        if (icon.dataset.paint !== paint && (item.locked ? drawLockedPortrait(icon.getContext('2d'), 0, 0, 64, 64) : (selectionTheme === 'retro' || screen === 'selectFoe' ? pixelIcon : fighterPhoto)(icon.getContext('2d'), id, 0, 0, 64, 64))) {
          icon.dataset.paint = paint; if (image) image.hidden = true; icon.hidden = false;
        }
      }
      const width = item.id.startsWith('pick-') ? 96 : item.id.startsWith('stage-') ? 140 : 260;
      pixelLabel(button.querySelector('.mobile-button-label'), item.label, item.selected ? 'gold' : 'cream', width);
    }
  };
}
