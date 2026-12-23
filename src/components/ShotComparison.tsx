import { useState } from 'react';
import { Columns2, Image } from 'lucide-react';

export function ShotComparison({ src, reference }: { src?: string; reference?: string }) {
  const [compare, setCompare] = useState(false);
  const [split, setSplit] = useState(50);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const show = !!reference && !failed;
  return (
    <section className="shot-comparison">
      <div className="shot-images">
        <img src={src} alt="拍摄结果" />
        {show && compare && (
          <>
            <img
              className="shot-reference"
              src={reference}
              alt="拍摄参考"
              onLoad={() => setLoaded(true)}
              onError={() => {
                setFailed(true);
                setCompare(false);
              }}
              style={{ clipPath: 'inset(0 ' + (100 - split) + '% 0 0)' }}
            />
            <span style={{ left: split + '%' }} />
            <input
              type="range"
              aria-label="参考图与成片分界"
              min={0}
              max={100}
              value={split}
              onChange={(e) => setSplit(Number(e.currentTarget.value))}
            />
          </>
        )}
      </div>
      {show && (
        <button type="button" aria-pressed={compare} onClick={() => setCompare(!compare)}>
          {compare ? (
            <>
              <Image size={16} />
              只看成片
            </>
          ) : (
            <>
              <Columns2 size={16} />
              对比参考图
            </>
          )}
        </button>
      )}
      {compare && (
        <small role="status">
          {loaded ? '左右拖动分界线，左边是参考图，右边是成片' : '正在读取参考图…'}
        </small>
      )}
      {failed && <small>参考图暂时不可用，成片可以正常保存。</small>}
    </section>
  );
}
