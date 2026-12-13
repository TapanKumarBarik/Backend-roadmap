// A small line drawing for each area of the library, shown at the top of its card on the front door. They are drawn in the area's own
// colour (--area, styles/areas.css) over its tint, so they follow every theme, and they are decoration: aria-hidden, the card's title says
// what it is. Each one is a picture of what the area is about (a request travelling, a load balancer fanning out, a scatter with a fit line).

const SVG_PROPS = {
  viewBox: '0 0 280 150', fill: 'none', stroke: 'var(--area)', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round',
  'aria-hidden': 'true', focusable: 'false'
};
const PAPER = 'var(--bg-raised)';

function Backend() {
  return (
    <svg {...SVG_PROPS}>
      <rect x="14" y="52" width="64" height="46" rx="8" fill={PAPER} />
      <rect x="108" y="40" width="64" height="70" rx="8" fill={PAPER} />
      <path d="M200 56c0-6 18-6 18-6s18 0 18 6v38c0 6-18 6-18 6s-18 0-18-6z" fill={PAPER} />
      <path d="M200 56c0 6 18 6 18 6s18 0 18-6M200 75c0 6 18 6 18 6s18 0 18-6" />
      <path d="M78 75h30M172 75h28M98 70l10 5-10 5M190 70l10 5-10 5" />
    </svg>
  );
}

function SystemDesign() {
  return (
    <svg {...SVG_PROPS}>
      <rect x="16" y="56" width="56" height="38" rx="8" fill={PAPER} />
      <rect x="104" y="56" width="56" height="38" rx="8" fill={PAPER} />
      <rect x="208" y="14" width="56" height="30" rx="7" fill={PAPER} />
      <rect x="208" y="60" width="56" height="30" rx="7" fill={PAPER} />
      <rect x="208" y="106" width="56" height="30" rx="7" fill={PAPER} />
      <path d="M72 75h32M160 75h20M180 29v92M180 29h28M180 75h28M180 121h28" />
    </svg>
  );
}

function MachineLearning() {
  const dots = [[56, 104], [84, 92], [104, 98], [132, 74], [158, 70], [186, 48], [214, 52]];
  return (
    <svg {...SVG_PROPS}>
      <path d="M28 18v112h226" />
      {dots.map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="var(--area)" />)}
      <path d="M44 112L232 36" strokeDasharray="6 6" />
    </svg>
  );
}

function NeuralNetworks() {
  const left = [40, 80, 120];
  const mid = [25, 65, 105];
  const right = [55, 95];
  return (
    <svg {...SVG_PROPS} strokeWidth="2">
      <g strokeOpacity=".45">
        {left.flatMap((a) => mid.map((b) => <path key={`l${a}-${b}`} d={`M50 ${a}L140 ${b}`} />))}
        {mid.flatMap((a) => right.map((b) => <path key={`m${a}-${b}`} d={`M140 ${a}L230 ${b}`} />))}
      </g>
      {left.map((y) => <circle key={`a${y}`} cx="50" cy={y} r="11" fill={PAPER} />)}
      {mid.map((y) => <circle key={`b${y}`} cx="140" cy={y} r="11" fill={PAPER} />)}
      {right.map((y) => <circle key={`c${y}`} cx="230" cy={y} r="11" fill="var(--area)" />)}
    </svg>
  );
}

function GenAI() {
  return (
    <svg {...SVG_PROPS}>
      <rect x="16" y="30" width="44" height="26" rx="6" fill={PAPER} />
      <rect x="66" y="30" width="60" height="26" rx="6" fill={PAPER} />
      <rect x="16" y="64" width="62" height="26" rx="6" fill={PAPER} />
      <rect x="84" y="64" width="42" height="26" rx="6" fill={PAPER} />
      <rect x="16" y="98" width="50" height="26" rx="6" fill={PAPER} />
      <path d="M142 77h34M168 69l8 8-8 8" />
      <rect x="188" y="34" width="76" height="86" rx="12" fill={PAPER} />
      <path d="M204 62h44M204 78h44M204 94h26" />
    </svg>
  );
}

function LinuxToCloud() {
  return (
    <svg {...SVG_PROPS}>
      <rect x="24" y="20" width="232" height="110" rx="10" fill={PAPER} />
      <path d="M24 44h232" />
      <circle cx="42" cy="32" r="3.5" fill="var(--area)" />
      <circle cx="56" cy="32" r="3.5" fill="var(--area)" />
      <path d="M44 66l12 8-12 8M70 84h40M44 106h80" />
      <path d="M150 74h70M150 106h46" strokeOpacity=".45" />
    </svg>
  );
}

function LowLevelDesign() {
  return (
    <svg {...SVG_PROPS}>
      <rect x="20" y="22" width="104" height="104" rx="8" fill={PAPER} />
      <path d="M20 52h104M20 88h104" />
      <path d="M36 38h40M36 70h60M36 106h50" strokeOpacity=".5" />
      <rect x="176" y="22" width="84" height="48" rx="8" fill={PAPER} />
      <path d="M176 42h84" />
      <rect x="176" y="86" width="84" height="40" rx="8" fill={PAPER} />
      <path d="M124 74h26v-28h26M124 74h26v34h26" />
    </svg>
  );
}

function KnowledgeGraphs() {
  return (
    <svg {...SVG_PROPS}>
      <path d="M60 45L140 80L222 40M140 80L100 124M140 80L206 114M60 45L100 124" strokeOpacity=".7" />
      <circle cx="60" cy="45" r="15" fill={PAPER} />
      <circle cx="140" cy="80" r="19" fill="var(--area)" />
      <circle cx="222" cy="40" r="15" fill={PAPER} />
      <circle cx="100" cy="124" r="13" fill={PAPER} />
      <circle cx="206" cy="114" r="13" fill={PAPER} />
    </svg>
  );
}

function SdeProgram() {
  // a calendar of lectures, eight to a row: the first few are filled (written), the rest are outlined, and a bar under them is how far through the program it is
  const squares = Array.from({ length: 24 }, (_, i) => ({ x: 24 + (i % 8) * 30, y: 22 + Math.floor(i / 8) * 30, done: i < 7 }));
  return (
    <svg {...SVG_PROPS}>
      {squares.map(({ x, y, done }) => <rect key={`${x}-${y}`} x={x} y={y} width="22" height="22" rx="5" fill={done ? 'var(--area)' : PAPER} />)}
      <path d="M24 122h232" strokeOpacity=".3" />
      <path d="M24 122h58" strokeWidth="4" />
    </svg>
  );
}

function CsCore() {
  // a chip with its pins: the machine an operating system shares between programs
  return (
    <svg {...SVG_PROPS}>
      <rect x="92" y="32" width="96" height="86" rx="10" fill={PAPER} />
      <rect x="116" y="54" width="48" height="42" rx="6" fill="var(--area)" />
      <path d="M112 32v-14M140 32v-14M168 32v-14M112 118v14M140 118v14M168 118v14M92 56H76M92 75H76M92 94H76M188 56h16M188 75h16M188 94h16" />
    </svg>
  );
}

const ART = {
  backend: Backend,
  'system-design': SystemDesign,
  ml: MachineLearning,
  'neural-networks': NeuralNetworks,
  genai: GenAI,
  learn: LinuxToCloud,
  lld: LowLevelDesign,
  'knowledge-graphs': KnowledgeGraphs,
  'sde-program': SdeProgram,
  'cs-core': CsCore
};

export default function AreaArt({ id }) {
  const Art = ART[id];
  return Art ? <Art /> : null;
}
