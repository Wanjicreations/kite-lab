// Windows app only: the Display section in Settings (fullscreen) and the Quit
// button on the menu. Both stay hidden in a normal browser.

import type { DesktopBridge } from '../desktop';
import { byId, setVisible } from './dom';

export function setupDesktopUi(d: DesktopBridge): void {
  const fullscreen = byId('setFullscreen', HTMLInputElement);
  const quit = byId('quitAppBtn', HTMLButtonElement);
  setVisible(byId('displaySection'), true);
  setVisible(quit, true);

  // The shell reports every change (checkbox, keys, Windows itself); the
  // checkbox mirrors that rather than its own clicks.
  let isFullscreen = true;
  const sync = (on: boolean): void => {
    isFullscreen = on;
    fullscreen.checked = on;
  };
  d.onFullscreenChange(sync);
  void d.getFullscreen().then(sync);

  quit.addEventListener('click', () => d.quit());
  fullscreen.addEventListener('change', () => d.setFullscreen(fullscreen.checked));

  // F11 and Alt+Enter toggle fullscreen, like most PC games.
  window.addEventListener('keydown', (e) => {
    const f11 = e.key === 'F11';
    const altEnter = e.key === 'Enter' && e.altKey;
    if (!f11 && !altEnter) return;
    e.preventDefault();
    if (!e.repeat) d.setFullscreen(!isFullscreen);
  });
}
