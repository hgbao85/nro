// Đăng ký và tạo nhân vật QUA GIAO DIỆN như người chơi mới (full-flow, P1-52): cùng thao tác với auth.spec.ts (đăng ký
// qua modal điều khoản) và characters.spec.ts (chọn tộc, giới tính, tóc, màu rồi đặt tên), kèm phép kiểm phía mạng:
// đăng ký 201 và tự đăng nhập, `POST /api/characters` 201 với body chỉ gồm ý định `{ name, race, appearance }` (không
// chỉ số, không vị trí; server authoritative). Spec khác chuẩn bị dữ liệu qua API (support/api.ts), không qua đây.
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import type { Appearance, Race } from '../../packages/shared/src/protocol/payloads';
import { getTerms } from './api';
import { readRecord, readString } from './json';
import { hairColorButton, hairStyleButton, outfitColorButton, raceButton, TID, type RaceTestKey } from './test-ids';
import { apiErrorCode, APP_READY_TIMEOUT_MS, expectCharacterList, gotoLogin, waitForApi } from './ui';
import { newAccount, type TestAccount } from './unique';

const RACE_OF: Readonly<Record<RaceTestKey, Race>> = { human: 'HUMAN', spirit: 'SPIRIT', blood: 'BLOOD' };

export interface UiRegistration {
  account: TestAccount;
  /** Access token trong phản hồi đăng ký (Bearer cho lần đọc lại qua REST, hạn ACCESS_TOKEN_TTL_SEC). */
  accessToken: string;
}

/**
 * Tài khoản mới đăng ký qua màn Đăng ký: điền form, mở modal điều khoản, "Tôi đồng ý", gửi. Phải nhận 201 với đúng
 * phiên bản điều khoản đang hiệu lực, rồi client chuyển thẳng sang màn tạo nhân vật (tài khoản chưa có nhân vật).
 */
export async function registerViaUi(page: Page, request: APIRequestContext): Promise<UiRegistration> {
  const account = newAccount();
  const terms = await getTerms(request);
  await gotoLogin(page);
  await page.getByTestId(TID.loginToRegister).click();
  await page.getByTestId(TID.registerUsername).fill(account.username);
  await page.getByTestId(TID.registerEmail).fill(account.email);
  await page.getByTestId(TID.registerPassword).fill(account.password);
  await page.getByTestId(TID.registerViewTerms).click();
  const modal = page.getByTestId(TID.termsModal);
  await expect(modal).toBeVisible();
  await modal.getByTestId(TID.termsAccept).click();
  await expect(modal).toBeHidden();
  await expect(page.getByTestId(TID.registerTerms)).toBeChecked();

  const pending = waitForApi(page, 'POST', '/api/auth/register');
  await page.getByTestId(TID.registerSubmit).click();
  const response = await pending;
  expect(response.status(), `đăng ký: ${await apiErrorCode(response)}`).toBe(201);
  const sent: unknown = response.request().postDataJSON();
  expect(sent).toMatchObject({
    username: account.username,
    email: account.email,
    acceptTerms: true,
    termsVersion: terms.version,
  });
  const body: unknown = await response.json();
  const accessToken = readString(body, 'accessToken');
  await expect(page.getByTestId(TID.charCreateName)).toBeVisible({ timeout: APP_READY_TIMEOUT_MS });
  return { account, accessToken };
}

export interface UiCharacterPlan {
  race: RaceTestKey;
  appearance: Appearance;
  /** Tên nhân vật, sinh bằng `characterName()` (support/unique.ts). */
  label: string;
}

export interface UiCreatedCharacter {
  id: string;
  /** Map khởi đầu server chọn (`CharacterSummary.mapId`, PROTOCOL.md mục 10.5). */
  mapId: string;
}

/**
 * Đang ở màn tạo nhân vật: chọn tộc, giới tính, kiểu tóc, màu tóc, màu trang phục, đặt tên rồi gửi. Kiểm 201, body
 * gửi đi đúng bằng `{ name, race, appearance }`, rồi màn chọn nhân vật hiện đúng `expectedCount` nhân vật, có nhân vật
 * vừa tạo.
 */
export async function createCharacterViaUi(
  page: Page,
  plan: UiCharacterPlan,
  expectedCount = 1,
): Promise<UiCreatedCharacter> {
  const a = plan.appearance;
  await page.getByTestId(raceButton(plan.race)).click();
  await page.getByTestId(a.gender === 'MALE' ? TID.charCreateGenderMale : TID.charCreateGenderFemale).click();
  await page.getByTestId(hairStyleButton(a.hairStyle)).click();
  await page.getByTestId(hairColorButton(a.hairColor)).click();
  await page.getByTestId(outfitColorButton(a.outfitColor)).click();
  await page.getByTestId(TID.charCreateName).fill(plan.label);

  const pending = waitForApi(page, 'POST', '/api/characters');
  await page.getByTestId(TID.charCreateSubmit).click();
  const response = await pending;
  expect(response.status(), `tạo nhân vật: ${await apiErrorCode(response)}`).toBe(201);
  // Client chỉ gửi ý định: không chỉ số, không vị trí (server authoritative, TC-P1-CHAR-06).
  const sent: unknown = response.request().postDataJSON();
  expect(sent).toEqual({ name: plan.label, race: RACE_OF[plan.race], appearance: a });
  const body: unknown = await response.json();
  const character = readRecord(body, 'character');

  await expectCharacterList(page, expectedCount);
  await expect(page.getByTestId(TID.charListItem).filter({ hasText: plan.label })).toHaveCount(1);
  return { id: readString(character, 'id'), mapId: readString(character, 'mapId') };
}
