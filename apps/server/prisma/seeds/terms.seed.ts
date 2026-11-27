// Seed `server_settings` key `terms` = { version, content } (DATABASE.md mục 11.1; D-14, D-31).
// `update: {}`: không ghi đè điều khoản đã sửa; đổi điều khoản = tăng version qua Admin (GĐ8).
import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import type { PrismaClient } from '@prisma/client';

export const TERMS_VERSION = '1.0';
export const TERMS_SETTING_KEY = 'terms';
export const TERMS_FILE = path.join(__dirname, '..', 'seed-data', 'terms.vi.md'); // package server là CommonJS

export async function readTermsContent(file: string = TERMS_FILE): Promise<string> {
  return readFile(file, 'utf8');
}

export async function seedTerms(prisma: Pick<PrismaClient, 'serverSetting'>): Promise<void> {
  const content = await readTermsContent();
  await prisma.serverSetting.upsert({
    where: { key: TERMS_SETTING_KEY },
    create: { key: TERMS_SETTING_KEY, value: { version: TERMS_VERSION, content } },
    update: {},
  });
}
