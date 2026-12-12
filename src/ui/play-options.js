// Browser capabilities stay outside the deterministic combat core.
export function createPlayOptions(app, touch) {
  const menu = document.getElementById('accessible-menu');
  const bar = document.createElement('nav');
  bar.id = 'play-options'; bar.setAttribute('aria-label', 'Jogar como aplicativo');
  bar.innerHTML = '<button type="button" id="fullscreen" aria-label="Tela cheia" title="Tela cheia">⛶</button><button type="button" id="install-game" aria-label="Adicionar à tela inicial">＋ Instalar</button>';
  menu.append(bar);
  bar.addEventListener('keydown', e => e.stopPropagation());
  const full = bar.querySelector('#fullscreen'), install = bar.querySelector('#install-game');
  const dialog = document.createElement('dialog'); dialog.id = 'install-guide';
  dialog.setAttribute('aria-labelledby', 'install-title');
  dialog.innerHTML = '<h2 id="install-title">SEU ARCADE NO CELULAR</h2><p id="install-message" role="status"></p><ol></ol><p class="install-note">Depois, abra pelo ícone para jogar sem a barra do navegador. É preciso estar conectado à internet.</p><button type="button" id="close-install">Entendi</button>';
  document.body.append(dialog);
  const display = matchMedia('(display-mode: standalone)'), fullscreen = matchMedia('(display-mode: fullscreen)');
  let pending = null, installed = false, prompting = false, lastFocus = null;
  const standalone = () => installed || navigator.standalone === true || display.matches || fullscreen.matches;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mobile = ios || /Android/.test(navigator.userAgent);
  bar.dataset.mobile = String(mobile);
  const clearInputs = () => { touch.reset(); app.interrupt('browser-ui'); };
  function update() {
    const active = !!document.fullscreenElement;
    const label = active ? 'Sair da tela cheia' : 'Tela cheia';
    full.setAttribute('aria-label', label);
    full.title = label;
    full.setAttribute('aria-pressed', String(active));
    full.hidden = !active && (standalone() || !document.documentElement.requestFullscreen || document.fullscreenEnabled === false);
    install.hidden = !mobile || standalone();
    install.disabled = prompting;
  }
  function guide(message = '') {
    if (dialog.open) return;
    lastFocus = document.activeElement;
    clearInputs(); app.uiBlocked = true;
    dialog.querySelector('#install-message').textContent = message || (ios ? 'No iPhone ou iPad, adicione pelo Safari:' : 'Adicione o jogo pelo menu do navegador:');
    const steps = ios ? ['Abra este jogo no Safari e toque em Compartilhar (quadrado com seta para cima).', 'Escolha “Adicionar à Tela de Início”. Se aparecer “Abrir como App da Web”, deixe ativado.', 'Toque em “Adicionar” e abra Salvadores Nacionais pelo novo ícone.'] : /Android/.test(navigator.userAgent) ? ['No Chrome, toque no menu ⋮.', 'Escolha “Adicionar à tela inicial” ou “Instalar app” e confirme.', 'Abra Salvadores Nacionais pelo novo ícone.'] : ['Abra o menu do navegador.', 'Procure “Instalar Salvadores Nacionais” ou “Adicionar à tela inicial”. Se não aparecer, tente pelo Chrome no Android ou Safari no iPhone.', 'Abra o jogo pelo ícone criado.'];
    dialog.querySelector('ol').replaceChildren(...steps.map(text => { const li = document.createElement('li'); li.textContent = text; return li; }));
    dialog.showModal();
  }
  // Keep keyboard/gamepad navigation from activating the menu behind the guide.
  dialog.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); dialog.close(); } });
  dialog.querySelector('#close-install').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { app.uiBlocked = false; touch.reset(); lastFocus?.focus(); });
  full.onclick = async () => {
    clearInputs();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen && document.fullscreenEnabled !== false) await document.documentElement.requestFullscreen();
      else if (mobile) guide('Este navegador não liberou a tela cheia. Abra o jogo pela Tela de Início:');
    } catch {
      if (mobile) guide('O navegador não permitiu a tela cheia. Você também pode abrir o jogo pela Tela de Início:');
      else full.title = 'O navegador não permitiu a tela cheia';
      return;
    }
    update();
  };
  install.onclick = async () => {
    if (!mobile || prompting || standalone()) return;
    if (!pending) { guide(); return; }
    const event = pending; pending = null; prompting = true; clearInputs(); app.uiBlocked = true; update();
    try {
      // Must run directly in the tap handler, before yielding user activation.
      await event.prompt();
      await event.userChoice;
    } catch { guide('A instalação não foi concluída. Você pode adicionar pelo menu do navegador:'); }
    finally { prompting = false; app.uiBlocked = dialog.open; update(); }
  };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); if (mobile) { pending = e; update(); } });
  addEventListener('appinstalled', () => { installed = true; pending = null; update(); });
  document.addEventListener('fullscreenchange', update);
  display.addEventListener('change', update); fullscreen.addEventListener('change', update);
  update();
  return { sync() {
    const paused = app.screen === 'fight' && app.paused && !app.sub;
    const visible = (['title', 'settings', 'controls'].includes(app.screen) || paused) && (!full.hidden || !install.hidden);
    bar.hidden = !visible;
    menu.classList.toggle('has-play-options', visible && mobile);
  } };
}
