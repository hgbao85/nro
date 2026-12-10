// EntityRegistry (C3.7, A-306): cấp sẵn 32 view, dùng lại view từ pool, giữ tối đa MAP_INSTANCE_CAPACITY view rảnh
// (thừa thì huỷ), bind chỉ khi key đổi, nameplate chỉ vẽ lại khi chữ đổi, ẩn/hiện nameplate theo tuỳ chọn, độ mờ.
import { AnimId, MAP_INSTANCE_CAPACITY } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import type { CharacterTextureKey } from '../assets/texture-keys';
import { ENTITY_VIEW_POOL_MAX, ENTITY_VIEW_PREALLOC } from '../game-constants';
import type { OtherFrame } from '../runtime/remote-presenter';
import { EntityRegistry } from './entity-registry';
import type { EntityView } from './entity-view';

class FakeView implements EntityView {
  static created = 0;
  readonly id = FakeView.created++;
  textureKey: CharacterTextureKey | null = null;
  readonly calls: string[] = [];
  visible = true;
  labelVisible = true;
  alpha = 1;
  label = '';
  destroyed = false;
  pos: [number, number] = [0, 0];

  bind(key: CharacterTextureKey, label: string): void {
    this.textureKey = key;
    this.label = label;
    this.calls.push(`bind:${key}`);
  }
  setLabel(label: string): void {
    this.label = label;
    this.calls.push(`label:${label}`);
  }
  setLabelVisible(v: boolean): void {
    this.labelVisible = v;
    this.calls.push(`labelVisible:${v}`);
  }
  setAlpha(a: number): void {
    this.alpha = a;
    this.calls.push(`alpha:${a}`);
  }
  render(x: number, y: number): void {
    this.pos = [x, y];
  }
  setVisible(v: boolean): void {
    this.visible = v;
    this.calls.push(`visible:${v}`);
  }
  destroy(): void {
    this.destroyed = true;
  }
}

const KEY_A: CharacterTextureKey = 'char_human_h0_c0_o0_g0';
const KEY_B: CharacterTextureKey = 'char_blood_h1_c1_o1_g1';

const other = (eid: number, over: Partial<OtherFrame> = {}): OtherFrame => ({
  eid,
  textureKey: KEY_A,
  label: `P${eid} · Cấp 1`,
  x: eid * 10,
  y: 500,
  anim: AnimId.IDLE,
  facingLeft: false,
  alpha: 1,
  ...over,
});

function setup(opts?: { prealloc?: number; poolMax?: number }) {
  const views: FakeView[] = [];
  const registry = new EntityRegistry(() => {
    const v = new FakeView();
    views.push(v);
    return v;
  }, opts);
  return { views, registry };
}

describe('EntityRegistry', () => {
  it('mặc định cấp sẵn ENTITY_VIEW_PREALLOC = 32 view, pool tối đa MAP_INSTANCE_CAPACITY', () => {
    expect(ENTITY_VIEW_PREALLOC).toBe(32);
    expect(ENTITY_VIEW_POOL_MAX).toBe(MAP_INSTANCE_CAPACITY);
    const { views, registry } = setup();
    expect(views).toHaveLength(32);
    expect(registry.pooledCount).toBe(32);
    expect(registry.activeCount).toBe(0);
  });

  it('lấy view từ pool (không tạo mới), bind + hiện; eid biến mất thì ẩn và trả pool, lần sau dùng lại', () => {
    const { views, registry } = setup({ prealloc: 2 });
    registry.sync([other(1), other(2)], true, 1);
    expect(views).toHaveLength(2);
    expect(registry.activeCount).toBe(2);
    expect(registry.pooledCount).toBe(0);
    const v1 = views.find((v) => v.label === 'P1 · Cấp 1');
    expect(v1?.calls.slice(0, 2)).toEqual([`bind:${KEY_A}`, 'visible:true']);
    expect(v1?.pos).toEqual([10, 500]);
    registry.sync([other(2)], true, 1);
    expect(v1?.visible).toBe(false);
    expect(registry.pooledCount).toBe(1);
    registry.sync([other(2), other(3)], true, 1);
    expect(views).toHaveLength(2); // eid 3 dùng lại view của eid 1
    expect(v1?.visible).toBe(true);
    expect(v1?.label).toBe('P3 · Cấp 1');
  });

  it('bind chỉ khi key đổi; nameplate chỉ vẽ lại khi chữ đổi; độ mờ và hiện tên chỉ đặt khi đổi', () => {
    const { views, registry } = setup({ prealloc: 1 });
    for (let i = 0; i < 5; i++) registry.sync([other(1)], true, 1);
    const v = views[0];
    expect(v?.calls).toEqual([`bind:${KEY_A}`, 'visible:true', 'alpha:1', 'labelVisible:true']);
    registry.sync([other(1, { label: 'P1 · Cấp 2' })], true, 1);
    registry.sync([other(1, { label: 'P1 · Cấp 2' })], true, 1);
    registry.sync([other(1, { label: 'P1 · Cấp 2', textureKey: KEY_B })], true, 1);
    registry.sync([other(1, { label: 'P1 · Cấp 2', textureKey: KEY_B, alpha: 0.5 })], false, 1);
    registry.sync([other(1, { label: 'P1 · Cấp 2', textureKey: KEY_B, alpha: 0.5 })], false, 1);
    expect(v?.calls.slice(4)).toEqual(['label:P1 · Cấp 2', `bind:${KEY_B}`, 'alpha:0.5', 'labelVisible:false']);
  });

  it(`pool đầy (${MAP_INSTANCE_CAPACITY}) thì view thừa bị huỷ`, () => {
    const { views, registry } = setup({ prealloc: 0 });
    const many = Array.from({ length: MAP_INSTANCE_CAPACITY + 5 }, (_, i) => other(i + 1));
    registry.sync(many, true, 1);
    expect(registry.activeCount).toBe(MAP_INSTANCE_CAPACITY + 5);
    registry.sync([], true, 1);
    expect(registry.activeCount).toBe(0);
    expect(registry.pooledCount).toBe(MAP_INSTANCE_CAPACITY);
    expect(views.filter((v) => v.destroyed)).toHaveLength(5);
  });

  it('view lấy lại từ pool luôn bind lại kể cả cùng key (texture có thể đã bị gỡ rồi sinh lại)', () => {
    const { views, registry } = setup({ prealloc: 1 });
    registry.sync([other(1)], true, 1);
    registry.sync([], true, 1);
    registry.sync([other(2)], true, 1);
    expect(views[0]?.calls.filter((c) => c.startsWith('bind:'))).toEqual([`bind:${KEY_A}`, `bind:${KEY_A}`]);
  });

  it('destroy huỷ mọi view (đang dùng và trong pool)', () => {
    const { views, registry } = setup({ prealloc: 3 });
    registry.sync([other(1)], true, 1);
    registry.destroy();
    expect(views.every((v) => v.destroyed)).toBe(true);
    expect(registry.activeCount + registry.pooledCount).toBe(0);
  });
});
