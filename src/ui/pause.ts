import { byId, setVisible } from './dom';

export class PauseOverlay {
  private readonly root = byId('pause');

  constructor(onResume: () => void, onSettings: () => void, onQuit: () => void) {
    byId('resumeBtn', HTMLButtonElement).addEventListener('click', onResume);
    byId('pauseSettingsBtn', HTMLButtonElement).addEventListener('click', onSettings);
    byId('quitBtn', HTMLButtonElement).addEventListener('click', onQuit);
  }

  setVisible(visible: boolean): void {
    setVisible(this.root, visible);
  }
}
