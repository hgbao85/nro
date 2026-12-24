// Ghép đường ống entity khác (C3.6, ARCHITECTURE.md mục 6.4 bước 2): kho mẫu → roster (texture, nhãn) + nội suy
// (chuyển động) → `OtherFrame[]` cho WorldScene. Chỉ entity đã có texture mới được vẽ; mini-map nhận vị trí đã nội suy
// của MỌI entity (kể cả chờ texture). Entity LINKDEAD vẽ mờ (A-306). Mảng và object kết quả dùng lại giữa các frame.
import type { AnimId } from '@dw/shared';
import type { ClockReadout } from '../../net/clock-sync';
import type { CharacterTextureKey } from '../assets/texture-keys';
import type { Vec2 } from '../bridge/game-events';
import { RemoteEntityStore, type RemoteEntity, type RemoteEntityListener } from '../entities/remote-entity-store';
import { LINKDEAD_ALPHA } from '../game-constants';
import type { GameText } from '../game-types';
import { InterpolationSystem, type RemoteRender } from '../systems/interpolation-system';
import { RemoteRoster, type RosterTextures } from './remote-roster';

export interface OtherFrame {
  readonly eid: number;
  readonly textureKey: CharacterTextureKey;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly anim: AnimId;
  readonly facingLeft: boolean;
  readonly alpha: number;
}

export interface RemotePresenterDeps {
  readonly clock: Pick<ClockReadout, 'renderTick' | 'renderJumps'>;
  readonly textures: RosterTextures;
  readonly text: GameText;
  readonly buildsPerFrame?: number;
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** Trần số OtherFrame rảnh giữ lại. */
const FRAME_POOL_MAX = 64;

export class RemotePresenter {
  /** Đích `remote` của WorldFeed. */
  readonly store: RemoteEntityStore;
  readonly interpolation: InterpolationSystem;
  readonly roster: RemoteRoster;
  private readonly frames = new Map<number, Mutable<OtherFrame>>();
  private readonly free: Mutable<OtherFrame>[] = [];
  private readonly out: OtherFrame[] = [];
  private points: Vec2[] = [];
  private pointCount = 0;
  private readonly collect = (r: Readonly<RemoteRender>): void => this.collectOne(r);
  private readonly collectPoint = (r: Readonly<RemoteRender>): void => this.pushPoint(r);

  constructor(deps: RemotePresenterDeps) {
    this.roster = new RemoteRoster({
      textures: deps.textures,
      text: deps.text,
      ...(deps.buildsPerFrame === undefined ? {} : { buildsPerFrame: deps.buildsPerFrame }),
    });
    this.interpolation = new InterpolationSystem(deps.clock);
    const listener: RemoteEntityListener = {
      onSpawned: (e: Readonly<RemoteEntity>) => this.roster.onSpawned(e),
      onDespawned: (eid: number) => {
        this.roster.onDespawned(eid);
        this.interpolation.forget(eid);
        this.releaseFrame(eid);
      },
      onUpdated: (e: Readonly<RemoteEntity>) => this.roster.onUpdated(e),
      onCleared: () => {
        this.roster.onCleared();
        this.interpolation.reset();
        for (const eid of this.frames.keys()) this.releaseFrame(eid);
      },
    };
    this.store = new RemoteEntityStore(listener);
  }

  /** roster.pump() + interpolation.update(); mảng dùng lại, chỉ entity đã có texture. */
  update(nowMs: number): readonly OtherFrame[] {
    this.roster.pump();
    this.interpolation.update(nowMs, this.store, this.store.latestSnapshotTick);
    this.out.length = 0;
    this.interpolation.forEach(this.collect);
    return this.out;
  }

  /** Vị trí vẽ của MỌI entity (kể cả chờ texture) cho mini-map; ghi vào mảng truyền vào (dùng lại object có sẵn). */
  minimapPoints(out: Vec2[]): void {
    this.points = out;
    this.pointCount = 0;
    this.interpolation.forEach(this.collectPoint);
    out.length = this.pointCount;
  }

  dispose(): void {
    this.store.clear();
    this.roster.dispose();
  }

  private collectOne(r: Readonly<RemoteRender>): void {
    const entry = this.roster.get(r.eid);
    const key = entry?.textureKey ?? null;
    if (entry === undefined || key === null) return;
    let f = this.frames.get(r.eid);
    if (f === undefined) {
      f = this.free.pop() ?? {
        eid: r.eid,
        textureKey: key,
        label: '',
        x: 0,
        y: 0,
        anim: r.anim,
        facingLeft: false,
        alpha: 1,
      };
      this.frames.set(r.eid, f);
    }
    f.eid = r.eid;
    f.textureKey = key;
    f.label = entry.displayLabel;
    f.x = r.x;
    f.y = r.y;
    f.anim = r.anim;
    f.facingLeft = r.facingLeft;
    f.alpha = r.linkdead ? LINKDEAD_ALPHA : 1;
    this.out.push(f);
  }

  private pushPoint(r: Readonly<RemoteRender>): void {
    const i = this.pointCount++;
    const p = this.points[i];
    if (p === undefined) this.points.push({ x: r.x, y: r.y });
    else {
      p.x = r.x;
      p.y = r.y;
    }
  }

  private releaseFrame(eid: number): void {
    const f = this.frames.get(eid);
    if (f === undefined) return;
    this.frames.delete(eid);
    if (this.free.length < FRAME_POOL_MAX) this.free.push(f);
  }
}
