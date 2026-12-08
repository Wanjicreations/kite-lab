import { describe, expect, it } from 'vitest';

// Placeholder so `npm run test` has something to run until the sim tests land in step 2.
describe('toolchain', () => {
  it('runs TypeScript tests', () => {
    const sum: number = [1, 2, 3].reduce((a, b) => a + b, 0);
    expect(sum).toBe(6);
  });
});
