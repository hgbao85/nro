// Hình nền thế giới của các màn ngoài game (MASTER_SPEC.md Phần 3, AS-003): hai lớp parallax `bg_village_far`,
// `bg_village_near` sinh bằng CHÍNH bộ sinh procedural của game theo `bgTheme` của dawn_village (ASSETS.md mục 4.9),
// lặp ngang, lớp gần neo đáy. Ảnh sinh trong Web Worker (A-188) nên không chặn Boot hay thao tác trên màn; chưa xong,
// hoặc trình duyệt không vẽ được, thì còn lại nền trời CSS theo dải cùng bảng màu.
// Trang trí thuần tuý, không bấm được (aria-hidden).
import { useEffect, useState, type CSSProperties } from 'react';
import { backdropLoader, type BackdropUrls } from './backdrop-urls';

const layerStyle = (url: string): CSSProperties => ({ backgroundImage: `url("${url}")` });

export function WorldBackdrop() {
  const [urls, setUrls] = useState<BackdropUrls | null>(() => backdropLoader.current());

  useEffect(() => {
    if (urls !== null) return undefined;
    let active = true;
    void backdropLoader.load().then((loaded) => {
      if (active) setUrls(loaded);
    });
    return () => {
      active = false;
    };
  }, [urls]);

  return (
    <div className="dw-backdrop" aria-hidden="true" data-testid="world-backdrop">
      <div className="dw-backdrop-sky" />
      {urls !== null && (
        <>
          <div className="dw-backdrop-layer dw-backdrop-layer-far" style={layerStyle(urls.far)} />
          <div className="dw-backdrop-layer dw-backdrop-layer-near" style={layerStyle(urls.near)} />
        </>
      )}
    </div>
  );
}
