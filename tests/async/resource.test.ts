import { describe, expect, it } from 'vitest';

import { createResource } from '../../src/index';

describe('async resource module', () => {
  it('loads, exposes latest data and reloads fetcher-only resources', async () => {
    const [user, controls] = createResource(
      (name: string | undefined) => ({ name: name || 'ada' }),
      {
        initialValue: { name: 'initial' },
      }
    );

    expect(user()).toEqual({ name: 'initial' });

    await Promise.race([
      controls.reload(),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('resource reload timeout')), 1000);
      }),
    ]);

    expect(user()).toEqual({ name: 'ada' });
    expect(user.latest()).toEqual({ name: 'ada' });
    expect(user.error()).toBeNull();
  });
});
