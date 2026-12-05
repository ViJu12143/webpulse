function getStrokeColor(state) {
  if (state === 'degraded') {
    return '#ba1a1a';
  }
  if (state === 'warning') {
    return '#712ae2';
  }
  return '#2563EB';
}

export function LatencyChart({ history, avgLatency, state, isOnline }) {
  const validLatencies = history
    .filter((entry) => entry.ok && typeof entry.latency === 'number')
    .map((entry) => entry.latency);

  const rawMax = Math.max(200, ...validLatencies, avgLatency ?? 0);
  const yMax = Math.ceil(rawMax / 100) * 100;

  const width = 700;
  const height = 200;
  const padX = 16;
  const padTop = 18;
  const padBottom = 18;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const points = history.map((entry, index) => {
    const x =
      history.length <= 1
        ? padX + plotW / 2
        : padX + (index / (history.length - 1)) * plotW;

    if (!entry.ok || typeof entry.latency !== 'number') {
      return { x, y: padTop, ok: false, entry };
    }

    const ratio = Math.min(Math.max(entry.latency / yMax, 0), 1);
    const y = padTop + plotH - ratio * plotH;
    return { x, y, ok: true, entry };
  });

  const validPoints = points.filter((p) => p.ok);
  const polylinePoints = validPoints.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPoints =
    validPoints.length >= 2
      ? `${validPoints[0].x},${padTop + plotH} ${polylinePoints} ${validPoints[validPoints.length - 1].x},${padTop + plotH}`
      : '';

  const avgY =
    avgLatency !== null
      ? padTop + plotH - Math.min(Math.max(avgLatency / yMax, 0), 1) * plotH
      : null;

  const failedCount = history.filter((entry) => !entry.ok).length;
  const strokeColor = getStrokeColor(state);

  const firstTs =
    history.length > 0
      ? new Date(history[0].timestamp).toLocaleTimeString()
      : '—';
  const midTs =
    history.length > 2
      ? new Date(
          history[Math.floor(history.length / 2)].timestamp,
        ).toLocaleTimeString()
      : '—';
  const lastTs =
    history.length > 0
      ? new Date(history[history.length - 1].timestamp).toLocaleTimeString()
      : '—';

  const gridLevels = [1, 0.75, 0.5, 0.25, 0];

  return (
    <div className="lg:col-span-8 bg-surface-container-lowest rounded-xl p-space-lg shadow-sm border border-outline-variant/40 flex flex-col justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm mb-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-headline-sm text-headline-sm text-on-surface">
              Monitor Latency History
            </h2>
            <span className="bg-primary-fixed text-on-primary-fixed px-2.5 py-0.5 rounded font-body-sm text-body-sm font-semibold">
              <span className="font-label-code">{history.length}/20</span> readings
            </span>
          </div>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">
            Real-time observed ping latency and failures measured every 2s via netFetch.
          </p>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 bg-surface-container-low rounded-lg self-start sm:self-auto">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              isOnline ? 'bg-tertiary animate-pulse' : 'bg-error animate-ping'
            }`}
          />
          <span className="font-body-sm text-body-sm font-semibold text-on-surface">
            {isOnline ? 'Polling Live' : 'Link Down'}
          </span>
        </div>
      </div>

      <div className="relative w-full bg-surface-container-lowest rounded-lg overflow-hidden flex flex-col justify-end pt-2">
        <div className="flex">
          <div className="flex flex-col justify-between pr-3 py-2 font-label-code text-label-code text-on-surface-variant select-none shrink-0">
            {gridLevels.map((ratio) => (
              <span key={ratio}>{Math.round(yMax * ratio)} ms</span>
            ))}
          </div>

          <div className="relative flex-1 h-64">
            <div className="absolute inset-0 flex flex-col justify-between py-2 pointer-events-none">
              {gridLevels.map((ratio) => (
                <div
                  key={ratio}
                  className="border-b border-outline-variant/30 w-full"
                />
              ))}
            </div>

            {history.length === 0 ? (
              <div className="absolute inset-0 flex items-center justify-center font-body-md text-body-md text-on-surface-variant">
                Waiting for monitor readings...
              </div>
            ) : (
              <svg
                className="w-full h-full relative z-10 overflow-visible"
                preserveAspectRatio="none"
                viewBox={`0 0 ${width} ${height}`}
              >
                <defs>
                  <linearGradient
                    id="latencyAreaGrad"
                    x1="0%"
                    x2="0%"
                    y1="0%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
                    <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {areaPoints ? (
                  <polygon fill="url(#latencyAreaGrad)" points={areaPoints} />
                ) : null}

                {avgY !== null ? (
                  <line
                    opacity="0.7"
                    stroke="#712ae2"
                    strokeDasharray="5 5"
                    strokeWidth="2"
                    x1={padX}
                    x2={width - padX}
                    y1={avgY}
                    y2={avgY}
                  />
                ) : null}

                {validPoints.length >= 2 ? (
                  <polyline
                    fill="none"
                    points={polylinePoints}
                    stroke={strokeColor}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="3"
                  />
                ) : null}

                {points.map((point, index) => {
                  const isLast = index === points.length - 1;
                  if (!point.ok) {
                    return (
                      <g key={point.entry.timestamp + '-' + index}>
                        <line
                          stroke="#ba1a1a"
                          strokeDasharray="3 3"
                          strokeWidth="1.5"
                          x1={point.x}
                          x2={point.x}
                          y1={padTop}
                          y2={padTop + plotH}
                        />
                        <circle cx={point.x} cy={padTop} fill="#ba1a1a" r="5" />
                      </g>
                    );
                  }

                  return (
                    <g key={point.entry.timestamp + '-' + index}>
                      <circle cx={point.x} cy={point.y} fill={strokeColor} r="4.5" />
                      {isLast ? (
                        <circle
                          className="animate-ping"
                          cx={point.x}
                          cy={point.y}
                          fill="none"
                          opacity="0.6"
                          r="8"
                          stroke={strokeColor}
                          strokeWidth="1.5"
                        />
                      ) : null}
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>

        <div className="flex justify-between items-center pl-20 pr-2 pt-2 border-t border-outline-variant/30 font-label-code text-label-code text-on-surface-variant">
          <span>{firstTs}</span>
          <span>{midTs}</span>
          <span className="font-semibold text-on-surface">{lastTs}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-space-sm mt-4 pt-3 border-t border-outline-variant/20">
        <div className="flex items-center gap-5 flex-wrap">
          <div className="flex items-center gap-2">
            <span
              className="w-3.5 h-1.5 rounded-full"
              style={{ backgroundColor: strokeColor }}
            />
            <span className="font-body-md text-body-md text-on-surface">
              Observed Latency (ms)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-4 border-t-2 border-dashed border-secondary" />
            <span className="font-body-md text-body-md text-on-surface-variant">
              Rolling Avg:{' '}
              {avgLatency !== null ? `${avgLatency.toFixed(1)} ms` : 'N/A'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-error" />
            <span className="font-body-md text-body-md text-on-surface-variant">
              Failed Pings ({failedCount})
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
