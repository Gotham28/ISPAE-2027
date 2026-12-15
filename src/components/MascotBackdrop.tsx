import { Kasavu } from './KeralaScenes';

/**
 * A quiet, designed ground for the mascot film: a warm glow, one large fine-line kolam in faint gold
 * that turns slowly with the scroll (--p from the stage; a single composited layer, so it costs
 * nothing per frame), and kasavu borders top and bottom. No scenery to compete with the mascot.
 */

function petals(count: number, radius: number, length: number, width: number, offset = 0) {
  return Array.from({ length: count }, (_, i) => (
    <path
      key={`${radius}-${i}`}
      d={`M0 0C${width} ${-length * 0.35} ${width} ${-length * 0.75} 0 ${-length}C${-width} ${-length * 0.75} ${-width} ${-length * 0.35} 0 0Z`}
      transform={`rotate(${(360 / count) * i + offset}) translate(0 ${-radius})`}
    />
  ));
}

function dots(count: number, radius: number, r: number, offset = 0) {
  return Array.from({ length: count }, (_, i) => {
    const angle = ((360 / count) * i + offset) * (Math.PI / 180);
    return <circle key={`${radius}-${i}`} cx={Math.sin(angle) * radius} cy={-Math.cos(angle) * radius} r={r} className="mb-dot" />;
  });
}

export function MascotBackdrop() {
  return (
    <div className="mb-backdrop" aria-hidden="true">
      <div className="mb-glow" />
      <svg className="mb-kolam" viewBox="-500 -500 1000 1000" focusable="false">
        <g className="mb-line">
          <circle r="60" />
          <circle r="132" />
          <circle r="250" />
          <circle r="372" />
          <circle r="470" strokeDasharray="2 10" />
          {petals(8, 60, 66, 26)}
          {petals(16, 132, 108, 30, 11.25)}
          {petals(24, 250, 112, 22)}
          {petals(32, 372, 90, 16, 5.625)}
        </g>
        {dots(16, 100, 3.2, 11.25)}
        {dots(24, 222, 3, 7.5)}
        {dots(48, 440, 2.6)}
      </svg>
      <Kasavu className="mb-border mb-border-top" />
      <Kasavu className="mb-border mb-border-bottom" />
    </div>
  );
}
