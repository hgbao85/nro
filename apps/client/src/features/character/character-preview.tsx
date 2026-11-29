// Xem trước nhân vật bằng CHÍNH bộ sinh texture của game (MASTER_SPEC.md Phần 4.5, contract C4): đổi tộc/giới
// tính/tóc/màu thì vẽ lại ngay trong cùng frame React (≤ 100 ms, NT1-15). `data-texture-key` = key texture mà sprite
// trong game dùng (ASSETS.md mục 4.5, hậu tố _g0/_g1 theo D-40) để e2e so preview với game.
import type { Appearance, Race } from '@dw/shared';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { characterTextureKey, drawCharacterPreview, previewAnimInfo } from '../../game/assets/procedural';

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface CharacterPreviewProps {
  race: Race;
  appearance: Appearance;
  scale: number;
  testId: string;
  label: string;
  animate?: boolean;
}

export function CharacterPreview({ race, appearance, scale, testId, label, animate = true }: CharacterPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState(0);
  const { gender, hairStyle, hairColor, outfitColor } = appearance;

  useEffect(() => {
    if (!animate || prefersReducedMotion()) return undefined;
    const idle = previewAnimInfo('IDLE'); // số frame và FPS của hàng `idle` (ASSETS.md mục 4.3)
    const timer = setInterval(() => setFrame((f) => (f + 1) % idle.frames), 1000 / idle.fps);
    return () => clearInterval(timer);
  }, [animate]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    try {
      drawCharacterPreview(canvas, race, { gender, hairStyle, hairColor, outfitColor }, { anim: 'IDLE', frame, scale });
    } catch (err) {
      if (import.meta.env.DEV) console.error(err); // preview lỗi không được làm hỏng cả màn hình
    }
  }, [race, gender, hairStyle, hairColor, outfitColor, frame, scale]);

  return (
    <canvas
      ref={canvasRef}
      className="dw-char-preview"
      data-testid={testId}
      data-texture-key={characterTextureKey(race, { gender, hairStyle, hairColor, outfitColor })}
      role="img"
      aria-label={label}
    />
  );
}
