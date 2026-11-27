// Ảnh chụp env (tên + giá trị) TRƯỚC khi `@prisma/client` được require lần đầu (dùng bởi prisma-dotenv-guard.ts).
// Cố ý không import gì: thân module phải chạy trước khi Prisma kịp nạp `.env`.
export const ENV_BEFORE_PRISMA: ReadonlyMap<string, string | undefined> = new Map(Object.entries(process.env));
