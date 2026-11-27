import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password-hasher';

describe('password-hasher (DATABASE.md mục 12.1)', () => {
  it('argon2id m=19456, t=2, p=1; verify đúng/sai', async () => {
    const phc = await hashPassword('mat-khau-dev-123');
    expect(phc.startsWith('$argon2id$v=19$m=19456,t=2,p=1$')).toBe(true);
    expect(await verifyPassword(phc, 'mat-khau-dev-123')).toBe(true);
    expect(await verifyPassword(phc, 'sai-mat-khau')).toBe(false);
    expect(await verifyPassword('not-a-phc-string', 'x')).toBe(false);
  });
});
