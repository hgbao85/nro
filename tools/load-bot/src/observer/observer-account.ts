// Tài khoản của trình duyệt quan sát (NT1-37, NT1-38): tài khoản riêng tạo qua REST công khai, mật khẩu là
// SEED_BOT_PASSWORD (không in). Chuẩn bị trước khi mở trình duyệt:
// - đăng nhập; chưa có tài khoản (401 INVALID_CREDENTIALS) thì đăng ký với phiên bản điều khoản hiện hành;
// - chưa có nhân vật thì tạo `QuanSat` (trùng tên thì thêm chữ số); nhân vật đang ở map khác `--map` thì xoá mềm và
//   tạo lại, để vào thế giới ngay ở spawn `default` (tâm dải) và đứng yên suốt lượt đo.
import { DEFAULT_MAP_ID } from '@dw/shared';
import { loginFailureHint } from '../bot-login';
import { type Appearance, type CharacterBrief, RestError, type RestClient } from '../rest-client';
import { SetupError } from '../setup-error';

export const OBSERVER_USERNAME = 'loadobserver';
export const OBSERVER_EMAIL = 'loadobserver@load.dragonworld.local';
export const OBSERVER_CHARACTER = 'QuanSat';
const NAME_SUFFIXES = ['', '2', '3', '4', '5', '6', '7', '8', '9'];
const APPEARANCE: Appearance = { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 };

export interface ObserverAccount {
  username: string;
  characterId: string;
  characterName: string;
}

async function loginOrRegister(rest: RestClient, password: string): Promise<string> {
  try {
    return (await rest.login(OBSERVER_USERNAME, password)).accessToken;
  } catch (error) {
    if (!(error instanceof RestError)) throw error;
    if (error.status !== 401) throw new SetupError(loginFailureHint(OBSERVER_USERNAME, error, 0));
  }
  try {
    const terms = await rest.termsVersion();
    return (await rest.register(OBSERVER_USERNAME, OBSERVER_EMAIL, password, terms)).accessToken;
  } catch (error) {
    if (error instanceof RestError && (error.code === 'USERNAME_TAKEN' || error.code === 'EMAIL_TAKEN')) {
      throw new SetupError(
        `Tài khoản quan sát ${OBSERVER_USERNAME} đã có nhưng không đăng nhập được bằng SEED_BOT_PASSWORD hiện tại ` +
          '(mật khẩu bot đã đổi). Đặt lại mật khẩu tài khoản đó qua "Quên mật khẩu" (Mailpit) về đúng SEED_BOT_PASSWORD, ' +
          'hoặc chạy với --observer none.',
      );
    }
    if (error instanceof RestError) throw new SetupError(`Không tạo được tài khoản quan sát: ${error.message}.`);
    throw error;
  }
}

async function createObserverCharacter(rest: RestClient, token: string): Promise<CharacterBrief> {
  for (const suffix of NAME_SUFFIXES) {
    try {
      return await rest.createCharacter(token, `${OBSERVER_CHARACTER}${suffix}`, APPEARANCE);
    } catch (error) {
      if (error instanceof RestError && error.code === 'NAME_TAKEN') continue;
      if (error instanceof RestError) throw new SetupError(`Không tạo được nhân vật quan sát: ${error.message}.`);
      throw error;
    }
  }
  throw new SetupError(`Mọi tên ${OBSERVER_CHARACTER}… đều đã có người dùng; xoá bớt nhân vật thử rồi chạy lại.`);
}

/** Bảo đảm tài khoản quan sát có đúng một nhân vật đang ở `mapId`. Chỉ hỗ trợ map mặc định. */
export async function prepareObserverAccount(
  rest: RestClient,
  password: string,
  mapId: string,
): Promise<ObserverAccount> {
  if (mapId !== DEFAULT_MAP_ID) {
    throw new SetupError(`Trình quan sát chỉ hỗ trợ --map ${DEFAULT_MAP_ID}; map khác thì chạy với --observer none.`);
  }
  const token = await loginOrRegister(rest, password);
  // Giữ nhân vật đầu tiên đang ở đúng map; các nhân vật khác (map khác, hoặc thừa) bị xoá mềm để màn Chọn nhân vật
  // chỉ có một lựa chọn.
  let character: CharacterBrief | undefined;
  for (const c of await rest.listCharacters(token)) {
    if (character === undefined && c.mapId === mapId) character = c;
    else await rest.deleteCharacter(token, c.id, c.name);
  }
  character ??= await createObserverCharacter(rest, token);
  return { username: OBSERVER_USERNAME, characterId: character.id, characterName: character.name };
}
