// E2E nhân vật (P1-38; NT1-13..NT1-15): tạo mỗi tộc một nhân vật kèm giới tính (D-40), xem trước trực tiếp đổi theo
// tộc/giới tính/tóc/màu, tối đa 3 nhân vật (CHARACTER_LIMIT), trùng tên (NAME_TAKEN), xoá phải gõ lại tên (D-15).
import { expect, test } from '@playwright/test';
import type { Appearance, Gender, Race } from '../packages/shared/src/protocol/payloads';
import { createCharacterViaApi, listCharactersViaApi, loginViaApi, registerViaApi } from './support/api';
import {
  hairColorButton,
  hairStyleButton,
  outfitColorButton,
  raceButton,
  TID,
  type RaceTestKey,
} from './support/test-ids';
import {
  apiErrorCode,
  expectCharacterList,
  expectPreviewChangesAfter,
  expectSelected,
  previewHasPixels,
  reloadApp,
  signInWithCharacters,
  waitForApi,
} from './support/ui';
import { characterName, newAccount } from './support/unique';
import { viPatternForCode } from './support/vi-text';

interface RacePlan {
  key: RaceTestKey;
  race: Race;
  gender: Gender;
  prefix: string;
}

// Có cả "Nam" và "Nữ" (ROADMAP mục 5.6, D-40)
const RACE_PLANS: readonly RacePlan[] = [
  { key: 'human', race: 'HUMAN', gender: 'MALE', prefix: 'Hu' },
  { key: 'spirit', race: 'SPIRIT', gender: 'FEMALE', prefix: 'Sp' },
  { key: 'blood', race: 'BLOOD', gender: 'MALE', prefix: 'Bl' },
];

const TEXTURE_KEY_ATTR = 'data-texture-key';

function genderButton(gender: Gender): string {
  return gender === 'MALE' ? TID.charCreateGenderMale : TID.charCreateGenderFemale;
}

/** Key texture nhân vật đã phối màu (ASSETS.md mục 4.5, hậu tố `_g0` nam / `_g1` nữ theo D-40). */
function textureKey(race: RaceTestKey, a: Appearance): string {
  const g = a.gender === 'MALE' ? 0 : 1;
  return `char_${race}_h${a.hairStyle}_c${a.hairColor}_o${a.outfitColor}_g${g}`;
}

test.describe('Nhân vật', () => {
  // Preview chạy anim idle; tắt chuyển động để ảnh chỉ đổi khi người chơi đổi lựa chọn
  test.use({ reducedMotion: 'reduce' });

  test('xem trước trực tiếp đổi theo tộc, giới tính, kiểu tóc, màu tóc và màu trang phục', async ({
    page,
    request,
  }) => {
    await signInWithCharacters(page, request, []);
    const preview = page.getByTestId(TID.charCreatePreview);
    await expect(preview).toBeVisible();
    await expect.poll(() => previewHasPixels(preview)).toBe(true);
    await expectSelected(page.getByTestId(TID.charCreateGenderMale)); // form chọn sẵn "Nam" (A-124)

    await page.getByTestId(raceButton('human')).click();
    await expectPreviewChangesAfter(preview, page.getByTestId(raceButton('spirit')));
    await expectPreviewChangesAfter(preview, page.getByTestId(raceButton('blood')));
    await expectPreviewChangesAfter(preview, page.getByTestId(hairStyleButton(2)));
    await expectPreviewChangesAfter(preview, page.getByTestId(hairColorButton(3)));
    await expectPreviewChangesAfter(preview, page.getByTestId(outfitColorButton(1)));
    await expectPreviewChangesAfter(preview, page.getByTestId(TID.charCreateGenderFemale));
    const female: Appearance = { gender: 'FEMALE', hairStyle: 2, hairColor: 3, outfitColor: 1 };
    await expect(preview).toHaveAttribute(TEXTURE_KEY_ATTR, textureKey('blood', female));

    // Đổi giới tính giữ nguyên kiểu tóc và màu đã chọn (A-124)
    await expectSelected(page.getByTestId(TID.charCreateGenderFemale));
    await expectSelected(page.getByTestId(hairStyleButton(2)));
    await expectSelected(page.getByTestId(hairColorButton(3)));
    await expectSelected(page.getByTestId(outfitColorButton(1)));
    await expectPreviewChangesAfter(preview, page.getByTestId(TID.charCreateGenderMale));
    await expect(preview).toHaveAttribute(TEXTURE_KEY_ATTR, textureKey('blood', { ...female, gender: 'MALE' }));
  });

  test('tạo mỗi tộc một nhân vật kèm giới tính và ngoại hình riêng', async ({ page, request }) => {
    const { account } = await signInWithCharacters(page, request, []);
    for (const [index, plan] of RACE_PLANS.entries()) {
      if (index > 0) await page.getByTestId(TID.charCreateOpen).click();
      const appearance: Appearance = {
        gender: plan.gender,
        hairStyle: index,
        hairColor: index + 1,
        outfitColor: index,
      };
      await page.getByTestId(raceButton(plan.key)).click();
      await page.getByTestId(genderButton(plan.gender)).click();
      await page.getByTestId(hairStyleButton(appearance.hairStyle)).click();
      await page.getByTestId(hairColorButton(appearance.hairColor)).click();
      await page.getByTestId(outfitColorButton(appearance.outfitColor)).click();
      const preview = page.getByTestId(TID.charCreatePreview);
      await expect(preview).toHaveAttribute(TEXTURE_KEY_ATTR, textureKey(plan.key, appearance));
      await expect.poll(() => previewHasPixels(preview)).toBe(true);
      const name = characterName(plan.prefix);
      await page.getByTestId(TID.charCreateName).fill(name);

      const pending = waitForApi(page, 'POST', '/api/characters');
      await page.getByTestId(TID.charCreateSubmit).click();
      const response = await pending;
      expect(response.status(), `tạo ${plan.race}: ${await apiErrorCode(response)}`).toBe(201);
      // Client chỉ gửi ý định: không chỉ số, không vị trí (server authoritative, TC-P1-CHAR-06)
      const sent: unknown = response.request().postDataJSON();
      expect(sent).toEqual({ name, race: plan.race, appearance });

      // Tạo xong → về màn chọn nhân vật (ARCHITECTURE.md mục 6.2)
      await expectCharacterList(page, index + 1);
      await expect(page.getByTestId(TID.charListItem).filter({ hasText: name })).toHaveCount(1);
    }

    // Server lưu đúng tộc và giới tính; danh sách sắp theo createdAt tăng dần (PROTOCOL.md mục 10.5)
    const token = await loginViaApi(request, account.username, account.password);
    const list = await listCharactersViaApi(request, token);
    expect(list.maxCharacters).toBe(3);
    expect(list.characters.map((c) => [c.race, c.gender])).toEqual(RACE_PLANS.map((p) => [p.race, p.gender]));
  });

  test('đã đủ 3 nhân vật thì tạo thêm báo CHARACTER_LIMIT', async ({ page, request }) => {
    const { token } = await signInWithCharacters(page, request, [characterName('Lim'), characterName('Lim')]);
    await page.getByTestId(TID.charCreateOpen).click();
    await page.getByTestId(raceButton('spirit')).click();
    await page.getByTestId(TID.charCreateName).fill(characterName('Lim'));
    // Nhân vật thứ 3 được tạo ở nơi khác trong lúc form đang mở, nên lần gửi này là nhân vật thứ 4
    await createCharacterViaApi(request, token, characterName('Lim'));

    const pending = waitForApi(page, 'POST', '/api/characters');
    await page.getByTestId(TID.charCreateSubmit).click();
    const response = await pending;
    expect(response.status()).toBe(409);
    expect(await apiErrorCode(response)).toBe('CHARACTER_LIMIT');
    await expect(page.getByTestId(TID.charCreateError)).toContainText(viPatternForCode('CHARACTER_LIMIT'));

    await reloadApp(page);
    await expectCharacterList(page, 3);
  });

  test('tên đã có người dùng (khác hoa thường, ở tài khoản khác) báo NAME_TAKEN', async ({ page, request }) => {
    const taken = characterName('Dup');
    const owner = newAccount();
    await createCharacterViaApi(request, await registerViaApi(request, owner), taken);

    await signInWithCharacters(page, request, []);
    await page.getByTestId(TID.charCreateName).fill(taken.toLowerCase());
    const pending = waitForApi(page, 'POST', '/api/characters');
    await page.getByTestId(TID.charCreateSubmit).click();
    const response = await pending;
    expect(response.status()).toBe(409);
    expect(await apiErrorCode(response)).toBe('NAME_TAKEN');
    await expect(page.getByTestId(TID.charCreateNameError)).toContainText(viPatternForCode('NAME_TAKEN'));
    await expect(page.getByTestId(TID.charCreateName)).toBeVisible(); // vẫn ở form để sửa tên
  });

  test('xoá nhân vật phải gõ lại đúng tên, tên được giải phóng ngay', async ({ page, request }) => {
    const kept = characterName('Kep');
    const removed = characterName('Del');
    const { token, characters } = await signInWithCharacters(page, request, [kept, removed]);
    const target = characters.find((c) => c.name === removed);
    if (target === undefined) throw new Error('Thiếu nhân vật cần xoá');

    await page.getByTestId(TID.charListItem).filter({ hasText: removed }).getByTestId(TID.charDelete).click();
    const dialog = page.getByTestId(TID.charDeleteDialog);
    await expect(dialog).toBeVisible();
    const confirm = dialog.getByTestId(TID.charDeleteConfirm);
    await dialog.getByTestId(TID.charDeleteInput).fill(removed.toLowerCase()); // sai hoa thường → chưa xoá được
    await expect(confirm).toBeDisabled();
    await dialog.getByTestId(TID.charDeleteInput).fill(removed);
    const pending = waitForApi(page, 'DELETE', `/api/characters/${target.id}`);
    await confirm.click();
    const response = await pending;
    expect(response.status(), `xoá: ${await apiErrorCode(response)}`).toBe(204);
    const sent: unknown = response.request().postDataJSON();
    expect(sent).toEqual({ confirmName: removed });

    await expect(dialog).toBeHidden();
    await expectCharacterList(page, 1);
    await expect(page.getByTestId(TID.charListItem)).toContainText(kept);
    // Xoá mềm giải phóng tên ngay (D-15): tạo lại cùng tên thành công
    const recreated = await createCharacterViaApi(request, token, removed);
    expect(recreated.name).toBe(removed);
  });
});
