import { describe, expect, it } from 'vitest';
import { updateNotice } from '../src/ui/desktop-ui';

describe('update notice', () => {
  it('stays hidden with nothing to report', () => {
    expect(updateNotice({ state: 'idle' })).toBeNull();
  });

  it('offers a restart once the update is downloaded', () => {
    expect(updateNotice({ state: 'ready', version: '0.2.0' })).toEqual({
      text: 'Version 0.2.0 is ready and installs when you quit.',
      button: 'Restart now',
    });
  });

  it('shows progress without a button while downloading', () => {
    expect(updateNotice({ state: 'downloading', version: '0.2.0' })?.button).toBeNull();
  });

  it('offers a download for the portable exe', () => {
    expect(updateNotice({ state: 'available', version: '0.2.0' })?.button).toBe('Download');
  });
});
