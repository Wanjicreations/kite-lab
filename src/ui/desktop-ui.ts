// Windows app only: the Display section in Settings (fullscreen), the Quit
// button and version on the menu, and the update notice. All stay hidden in a
// normal browser.

import type { DesktopBridge, UpdateStatus } from '../desktop';
import { byId, setVisible } from './dom';

/** Text and button for the menu's update notice, or null to hide it. */
export function updateNotice(s: UpdateStatus): { text: string; button: string | null } | null {
  switch (s.state) {
    case 'idle':
      return null;
    case 'available':
      return { text: `Version ${s.version} is available.`, button: 'Download' };
    case 'downloading':
      return { text: `Downloading version ${s.version}…`, button: null };
    case 'ready':
      return {
        text: `Version ${s.version} is ready and installs when you quit.`,
        button: 'Restart now',
      };
  }
}

function setupUpdates(d: DesktopBridge): void {
  const box = byId('updateNotice');
  const text = byId('updateText');
  const button = byId('updateBtn', HTMLButtonElement);
  let status: UpdateStatus = { state: 'idle' };
  const show = (s: UpdateStatus): void => {
    status = s;
    const n = updateNotice(s);
    setVisible(box, n !== null);
    text.textContent = n?.text ?? '';
    button.textContent = n?.button ?? '';
    setVisible(button, Boolean(n?.button));
  };
  button.addEventListener('click', () => {
    if (status.state === 'ready') d.restartToUpdate();
    else if (status.state === 'available') d.downloadUpdate();
  });
  d.onUpdate(show);
  void d.getUpdate().then(show);
  void d.getVersion().then((v) => {
    const el = byId('appVersion');
    el.textContent = `v${v}`;
    setVisible(el, true);
  });
}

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

  setupUpdates(d);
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
