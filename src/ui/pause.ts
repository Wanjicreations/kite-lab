import { byId, setVisible } from './dom';

export class PauseOverlay {
  private readonly root = byId('pause');

  constructor(onResume: () => void, onQuit: () => void) {
    byId('resumeBtn', HTMLButtonElement).addEventListener('click', onResume);
    byId('quitBtn', HTMLButtonElement).addEventListener('click', onQuit);
  }

  setVisible(visible: boolean): void {
    setVisible(this.root, visible);
  }
}
