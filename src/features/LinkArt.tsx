import { feedback } from '../cinna/feedback';

type Traffic = { down: number; up: number };

export function LinkArt({
  wifi,
  quality,
  connected,
  speed,
  traffic,
  upload,
  switchDirection,
  refresh,
  refreshing,
}: {
  wifi: boolean;
  quality: number | null;
  connected: boolean;
  speed: number | null;
  traffic?: Traffic;
  upload: boolean;
  switchDirection: () => void;
  refresh: () => void;
  refreshing: boolean;
}) {
  const level = quality == null ? null : quality < 20 ? 1 : quality < 50 ? 2 : quality < 80 ? 3 : 4;
  const rate = connected ? (upload ? traffic?.up : traffic?.down) : undefined;
  const flow =
    rate && rate > 0 ? (rate >= 1000000 ? 'fast' : rate >= 16000 ? 'active' : 'light') : 'idle';
  const action = connected ? (upload ? '切换到下载速度' : '切换到上传速度') : '重新读取连接';
  return (
    <div
      className="radio-art"
      data-live={connected}
      data-upload={upload}
      data-flow={flow}
      data-refresh={refreshing}
    >
      <div className="radio-glow" />
      <svg
        className="air"
        viewBox="0 0 442 390"
        aria-hidden="true"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <defs>
          <linearGradient id="wave" x1="0" y1="0" x2="1" y2=".3">
            <stop stopColor="var(--wave-lo)" />
            <stop offset=".5" stopColor="var(--wave-hi)" />
            <stop offset="1" stopColor="var(--wave-lo)" />
          </linearGradient>
          <linearGradient id="rim" x1="0" y1="0" x2=".2" y2="1">
            <stop stopColor="white" stopOpacity=".84" />
            <stop offset="1" stopColor="white" stopOpacity=".16" />
          </linearGradient>
        </defs>
        {wifi ? (
          ['M51 136 Q221 -29 391 136', 'M105 196Q221 79 337 196', 'M159 253Q221 192 283 253'].map(
            (d, i) => (
              <g
                key={d}
                className="signal-band"
                data-level={i}
                opacity={level === null || level >= 4 - i ? 1 : 0.24}
              >
                <path
                  d={d}
                  stroke="var(--wave-depth)"
                  transform="translate(0 6)"
                  strokeWidth="46"
                />
                <path d={d} stroke="url(#wave)" strokeWidth="46" />
                {level !== null && level >= 4 - i && (
                  <path className="signal-light" d={d} stroke="white" strokeWidth="40" />
                )}
                <path
                  d={d}
                  stroke="url(#rim)"
                  transform="translate(0 -9)"
                  strokeWidth="24"
                  opacity=".44"
                />
              </g>
            ),
          )
        ) : (
          <g>
            <path
              d="M221 100V208H99V260M221 208H343V260"
              stroke="var(--wave-depth)"
              transform="translate(0 7)"
              strokeWidth="27"
            />
            <path d="M221 100V208H99V260M221 208H343V260" stroke="url(#wave)" strokeWidth="27" />
            <path
              className="data-path"
              d="M221 106V208H99V256M221 106V208H343V256"
              pathLength="200"
              stroke="#f4efff"
              strokeWidth="7"
            />
            {[
              [221, 105],
              [99, 258],
              [343, 258],
            ].map(([x, y]) => (
              <g key={x} transform={'translate(' + x + ' ' + y + ')'}>
                <rect x="-50" y="-48" width="100" height="89" rx="22" fill="var(--wave-depth)" />
                <rect
                  x="-50"
                  y="-54"
                  width="100"
                  height="89"
                  rx="22"
                  fill="url(#wave)"
                  stroke="url(#rim)"
                  strokeWidth="2"
                />
                <path d="M-24 5V-19H-11V-29H11V-19H24V5Z" fill="var(--cn-paper)" />
              </g>
            ))}
          </g>
        )}
        {wifi && <circle cx="221" cy="298" r="24" fill="url(#wave)" />}
      </svg>
      <div className="radio-base">
        <div>
          <i />
          <i data-active={Boolean(traffic?.down && traffic.down > 0)} />
          <i data-active={Boolean(traffic?.up && traffic.up > 0)} />
          <span className="radio-rocker" />
        </div>
      </div>
      <div className="radio-stat" id="link-reading">
        {!connected ? (
          '未连接'
        ) : wifi ? (
          quality == null ? (
            '暂无信号读数'
          ) : (
            <>
              信号质量 <strong>{Math.round(quality)}%</strong>
            </>
          )
        ) : speed == null || speed <= 0 ? (
          '有线连接'
        ) : (
          <>
            链路速率 <strong>{speed.toLocaleString('zh-CN')}</strong> Mbps
          </>
        )}
      </div>
      <button
        type="button"
        className="radio-control"
        title={action}
        aria-label={action}
        aria-describedby="link-reading"
        disabled={!connected && refreshing}
        onClick={() => {
          feedback('switch');
          if (connected) switchDirection();
          else refresh();
        }}
      />
    </div>
  );
}
