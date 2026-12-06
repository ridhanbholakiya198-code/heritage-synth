import type { PresetArtId } from '../types';

const GOLD = '#D4AF37';
const IVORY = '#F3EAD7';

function Defs({ p }: { p: string }) {
  return (
    <defs>
      <radialGradient id={`${p}-bg`} cx="50%" cy="45%" r="75%">
        <stop offset="0%" stopColor="#2B241C" />
        <stop offset="100%" stopColor="#0F0D0B" />
      </radialGradient>
      <linearGradient id={`${p}-gold`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#F1D98A" />
        <stop offset="50%" stopColor={GOLD} />
        <stop offset="100%" stopColor="#7C6420" />
      </linearGradient>
      <linearGradient id={`${p}-wood`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#6E4527" />
        <stop offset="100%" stopColor="#331E10" />
      </linearGradient>
      <linearGradient id={`${p}-copper`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#D9925B" />
        <stop offset="100%" stopColor="#7A3F1D" />
      </linearGradient>
      <linearGradient id={`${p}-bamboo`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#EBCB84" />
        <stop offset="100%" stopColor="#B07F2F" />
      </linearGradient>
    </defs>
  );
}

function Backdrop({ p }: { p: string }) {
  return (
    <>
      <rect width="100" height="100" fill={`url(#${p}-bg)`} />
      {[46, 38, 30].map((r) => (
        <circle key={r} cx="50" cy="50" r={r} fill="none" stroke={GOLD} strokeOpacity="0.07" strokeWidth="0.4" />
      ))}
    </>
  );
}

function Veena({ p }: { p: string }) {
  const frets = Array.from({ length: 10 }, (_, i) => 30 + i * (60 / 9));
  return (
    <>
      <Backdrop p={p} />
      <ellipse cx="17" cy="56" rx="15" ry="14" fill={`url(#${p}-wood)`} stroke={GOLD} strokeWidth="0.5" />
      <ellipse cx="17" cy="56" rx="9" ry="8" fill="none" stroke={GOLD} strokeOpacity="0.4" strokeWidth="0.4" />
      <ellipse cx="17" cy="56" rx="3" ry="2.6" fill="#0D0B0A" stroke={GOLD} strokeOpacity="0.6" strokeWidth="0.3" />
      <ellipse cx="74" cy="72" rx="8" ry="7" fill={`url(#${p}-wood)`} stroke={GOLD} strokeWidth="0.5" />
      <rect x="72" y="58" width="4" height="8" fill="#3A2314" />
      <rect x="26" y="40" width="68" height="18" rx="3" fill={`url(#${p}-wood)`} stroke={GOLD} strokeOpacity="0.7" strokeWidth="0.5" />
      {frets.map((x) => (
        <line key={x} x1={x} y1="40" x2={x} y2="58" stroke={`url(#${p}-gold)`} strokeWidth="0.7" />
      ))}
      {[43, 47, 51, 55].map((y) => (
        <line key={y} x1="26" y1={y} x2="94" y2={y} stroke={IVORY} strokeOpacity="0.75" strokeWidth="0.3" />
      ))}
      <path d="M94 41 q6 -9 2 -19 q-9 5 -9 17z" fill={`url(#${p}-gold)`} opacity="0.9" />
      {[63, 66, 69].map((y) => (
        <g key={y}>
          <line x1="30" y1={y} x2="66" y2={y} stroke={IVORY} strokeOpacity="0.6" strokeWidth="0.3" />
          <circle cx="30" cy={y} r="1" fill={GOLD} />
        </g>
      ))}
    </>
  );
}

function Tabla({ p }: { p: string }) {
  return (
    <>
      <Backdrop p={p} />
      <ellipse cx="30" cy="84" rx="22" ry="6" fill="#000" opacity="0.4" />
      <ellipse cx="70" cy="76" rx="18" ry="5" fill="#000" opacity="0.4" />
      {/* bayan */}
      <circle cx="30" cy="58" r="25" fill={`url(#${p}-copper)`} stroke={GOLD} strokeWidth="0.6" />
      <circle cx="30" cy="58" r="22" fill="none" stroke="#3A2314" strokeWidth="1.2" strokeDasharray="1.6 1.2" />
      <circle cx="30" cy="58" r="19.5" fill={IVORY} fillOpacity="0.92" />
      <circle cx="33" cy="60" r="8" fill="#141110" />
      <circle cx="33" cy="60" r="8" fill="none" stroke={GOLD} strokeOpacity="0.4" strokeWidth="0.4" />
      {/* dayan */}
      <circle cx="70" cy="52" r="20.5" fill={`url(#${p}-wood)`} stroke={GOLD} strokeWidth="0.6" />
      <circle cx="70" cy="52" r="18.5" fill="none" stroke={GOLD} strokeOpacity="0.8" strokeWidth="1" strokeDasharray="1.4 1.1" />
      <circle cx="70" cy="52" r="16.5" fill={IVORY} fillOpacity="0.92" />
      <circle cx="70" cy="52" r="7" fill="#141110" />
      <circle cx="70" cy="52" r="7" fill="none" stroke={GOLD} strokeOpacity="0.45" strokeWidth="0.4" />
    </>
  );
}

function Bansuri({ p }: { p: string }) {
  const centers = Array.from({ length: 8 }, (_, i) => 12 + 5.25 + i * 10.5);
  return (
    <>
      <Backdrop p={p} />
      <ellipse cx="50" cy="58" rx="46" ry="3" fill="#000" opacity="0.35" />
      <rect x="4" y="44" width="92" height="12" rx="6" fill={`url(#${p}-bamboo)`} stroke="#7A5A1A" strokeWidth="0.5" />
      {[19, 62, 88].map((x) => (
        <rect key={x} x={x} y="44" width="1.4" height="12" fill="#5B3F12" opacity="0.7" />
      ))}
      <ellipse cx="7.5" cy="50" rx="2.2" ry="1.8" fill="#2A1A08" />
      {centers.slice(0, 7).map((x) => (
        <g key={x}>
          <circle cx={x} cy="50" r="2.3" fill="#2A1A08" />
          <circle cx={x} cy="50" r="2.3" fill="none" stroke={GOLD} strokeOpacity="0.7" strokeWidth="0.4" />
        </g>
      ))}
      <circle cx={centers[7]} cy="50" r="3.2" fill="none" stroke={GOLD} strokeOpacity="0.8" strokeWidth="0.6" strokeDasharray="1 1" />
    </>
  );
}

function Sarangi({ p }: { p: string }) {
  return (
    <>
      <Backdrop p={p} />
      <path
        d="M30 64 Q28 74 32 80 Q24 88 34 96 L66 96 Q76 88 68 80 Q72 74 70 64 Z"
        fill={`url(#${p}-wood)`}
        stroke={GOLD}
        strokeWidth="0.6"
      />
      <ellipse cx="50" cy="80" rx="14" ry="12" fill={IVORY} fillOpacity="0.9" />
      <rect x="40" y="72" width="20" height="1.8" rx="0.8" fill={`url(#${p}-gold)`} />
      <rect x="40" y="8" width="20" height="58" rx="2" fill="#2A190C" stroke={GOLD} strokeOpacity="0.6" strokeWidth="0.5" />
      {[45, 50, 55].map((x) => (
        <line key={x} x1={x} y1="8" x2={x} y2="74" stroke={IVORY} strokeOpacity="0.75" strokeWidth="0.35" />
      ))}
      {[10, 15, 20].map((y) => (
        <g key={y}>
          <rect x="34" y={y} width="6" height="1.8" rx="0.9" fill={`url(#${p}-gold)`} />
          <rect x="60" y={y + 2} width="6" height="1.8" rx="0.9" fill={`url(#${p}-gold)`} />
        </g>
      ))}
    </>
  );
}

/** Hand-drawn SVG art for the offline demo instruments. Drawn on a 100×100 canvas that matches zone percentages. */
export function PresetArt({ id, uid = 'a' }: { id: PresetArtId; uid?: string }) {
  const p = `${id}-${uid}`;
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" preserveAspectRatio="none" aria-hidden="true">
      <Defs p={p} />
      {id === 'veena' && <Veena p={p} />}
      {id === 'tabla' && <Tabla p={p} />}
      {id === 'bansuri' && <Bansuri p={p} />}
      {id === 'sarangi' && <Sarangi p={p} />}
    </svg>
  );
}
