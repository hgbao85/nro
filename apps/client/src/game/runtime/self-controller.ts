// Nhân vật của mình (C5.4): danh tính từ `session:welcome`, texture đã phối màu (giữ một tham chiếu, đổi texture chỉ
// khi tộc/ngoại hình đổi), nhãn nameplate (chuỗi do app/ dịch qua GameText), tiếng nhảy khi dự đoán bắt đầu nhảy.
import type { EntityUpdatePayload, SessionWelcomeYou } from '@dw/shared';
import { characterTextureKey, type CharacterTextureKey } from '../assets/texture-keys';
import type { SfxKey } from '../assets/procedural/audio/audio-keys';
import type { GameText } from '../game-types';

export interface CharacterTextures {
  acquire(race: SessionWelcomeYou['race'], appearance: SessionWelcomeYou['appearance']): CharacterTextureKey;
  release(key: CharacterTextureKey): void;
}

export interface SelfControllerDeps {
  readonly textures: CharacterTextures;
  readonly text: GameText;
  readonly sfx: { playSfx(key: SfxKey): void };
  readonly showNames: boolean;
}

export class SelfController {
  private you: SessionWelcomeYou | null = null;
  private key: CharacterTextureKey | null = null;
  private labelText = '';
  private namesShown: boolean;

  constructor(private readonly deps: SelfControllerDeps) {
    this.namesShown = deps.showNames;
  }

  get eid(): number | null {
    return this.you?.eid ?? null;
  }

  get textureKey(): CharacterTextureKey | null {
    return this.key;
  }

  /** Nhãn nameplate hiện tại ("tên · Cấp n", chuỗi do app/ dịch qua GameText); cùng mẫu với người chơi khác. */
  get nameplate(): string {
    return this.labelText;
  }

  get showNames(): boolean {
    return this.namesShown;
  }

  get name(): string {
    return this.you?.name ?? '';
  }

  /** Mỗi `session:welcome` (kể cả nối lại): giữ texture mới trước rồi mới thả texture cũ (không gỡ rồi sinh lại). */
  onWelcome(you: SessionWelcomeYou): void {
    this.you = { ...you, appearance: { ...you.appearance } };
    const next = characterTextureKey(you.race, you.appearance);
    if (next !== this.key) {
      const acquired = this.deps.textures.acquire(you.race, you.appearance);
      if (this.key !== null) this.deps.textures.release(this.key);
      this.key = acquired;
    }
    this.refreshLabel();
  }

  /** `entity:update` của chính mình (đổi cấp/tên); trả true nếu đúng eid của mình. */
  onUpdate(p: EntityUpdatePayload): boolean {
    const you = this.you;
    if (you === null || p.eid !== you.eid) return false;
    if (p.level !== undefined) you.level = p.level;
    if (p.name !== undefined) you.name = p.name;
    this.refreshLabel();
    return true;
  }

  setShowNames(show: boolean): void {
    this.namesShown = show;
  }

  /** PredictionSystem báo nhân vật mình vừa bắt đầu nhảy (không gọi khi replay, A-225). */
  onLocalJump(): void {
    this.deps.sfx.playSfx('sfx_jump');
  }

  dispose(): void {
    if (this.key !== null) this.deps.textures.release(this.key);
    this.key = null;
    this.you = null;
  }

  private refreshLabel(): void {
    const you = this.you;
    this.labelText = you === null ? '' : this.deps.text.nameplate(you.name, you.level);
  }
}
