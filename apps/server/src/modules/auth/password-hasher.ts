// Băm mật khẩu argon2id (DATABASE.md mục 12.1; ARCHITECTURE.md mục 14). `@node-rs/argon2` mặc định Argon2id;
// kết quả là chuỗi PHC `$argon2id$v=19$m=19456,t=2,p=1$...`. Độ dài 8–128 phải được kiểm TRƯỚC khi gọi hash.
import { hash, verify } from '@node-rs/argon2';

export const ARGON2_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (plain: string): Promise<string> => hash(plain, ARGON2_OPTIONS);

/** false khi sai mật khẩu hoặc hash hỏng (không throw). */
export async function verifyPassword(phcHash: string, plain: string): Promise<boolean> {
  try {
    return await verify(phcHash, plain, ARGON2_OPTIONS);
  } catch {
    return false;
  }
}
