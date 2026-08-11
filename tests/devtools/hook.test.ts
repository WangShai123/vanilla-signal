import { describe, expect, it } from 'vitest';

import { emit } from '../../src/devtools/hook';

describe('devtools hook module', () => {
  it('is safe when no devtools hook is installed', () => {
    expect(() => emit('test:event', { ok: true })).not.toThrow();
  });
});
