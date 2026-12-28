import type { CSSProperties } from 'react';

const PATHS: Record<string, string[]> = {
  helm: ['M5 13a7 7 0 0 1 14 0v6H5z', 'M5 13h14', 'M9 13v6', 'M15 13v6', 'M3 9c1-4 4-6 9-6s8 2 9 6'],
  cuirass: ['M8 3l4 2 4-2 4 3-2 4-2-1v11H8V9L6 10 4 6z', 'M12 5v15', 'M8 12h8'],
  cloak: ['M12 3c-5 0-8 4-8 9l1 9 3-3 4 3 4-3 3 3 1-9c0-5-3-9-8-9z', 'M12 3v8', 'M9 6l3 2 3-2'],
  gauntlet: ['M7 21V11l-2-3 2-1 2 2V4a1.5 1.5 0 0 1 3 0v5-2a1.5 1.5 0 0 1 3 0v2-1a1.5 1.5 0 0 1 3 0v8l-2 5z', 'M8 14h8'],
  boot: ['M7 3h5v9l5 3c2 1 3 2 3 4v2H5v-7c0-2 1-3 2-4z', 'M5 18h15', 'M7 8h5'],
  sword: ['M19 3l2 2-9 11-3-3z', 'M4 17l3 3', 'M6 14l4 4', 'M3 21l3-3', 'M9 13l-5 5'],
  ring: ['M12 8a5 5 0 1 0 0 10 5 5 0 0 0 0-10z', 'M9 8l3-5 3 5', 'M8 9l-2 2 2 1'],
  ember: ['M12 2c2 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-9z'],
  laurel: ['M12 21V8', 'M12 17c-4 0-6-3-6-6 3 0 5 2 6 6z', 'M12 13c4 0 6-3 6-6-3 0-5 2-6 6z', 'M12 9c-3 0-4-2-4-4 2 0 4 1 4 4z', 'M12 9c3 0 4-2 4-4-2 0-4 1-4 4z'],
  sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M12 2v3', 'M12 19v3', 'M2 12h3', 'M19 12h3', 'M4.9 4.9L7 7', 'M17 17l2.1 2.1', 'M19.1 4.9L17 7', 'M7 17l-2.1 2.1'],
  arch: ['M5 21V10a7 7 0 0 1 14 0v11', 'M8 21V11a4 4 0 0 1 8 0v10', 'M3 21h18'],
  flame: ['M12 2c1 4 4 6 4 11a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4 0-7 0-10z', 'M6 19c2 2 4 3 6 3s5-1 6-3'],
  moon: ['M20 14A8 8 0 0 1 10 4a8.5 8.5 0 1 0 10 10z'],
  shield: ['M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', 'M12 7v9'],
  scroll: ['M6 4h11a2 2 0 0 1 2 2v1H8a2 2 0 0 0-2 2z', 'M6 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7', 'M8 11h9', 'M8 14h7'],
  bag: ['M6 8h12l1 12H5z', 'M9 8V6a3 3 0 0 1 6 0v2', 'M9 12h6'],
  star: ['M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6L12 17l-5.4 2.7 1.1-6L3.2 9.4l6.1-.8z'],
  map: ['M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z', 'M9 4v14', 'M15 6v14'],
  trophy: ['M8 4h8v5a4 4 0 0 1-8 0z', 'M8 6H4c0 3 2 4 4 4', 'M16 6h4c0 3-2 4-4 4', 'M12 13v4', 'M8 21h8', 'M10 17h4v4h-4z'],
  settings: ['M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M19 12l2-1-2-4-2 1-2-1V4h-4v3l-2 1-2-1-2 4 2 1v2l-2 1 2 4 2-1 2 1v3h4v-3l2-1 2 1 2-4-2-1z'],
  save: ['M4 4h13l3 3v13H4z', 'M8 4v5h7V4', 'M8 20v-6h8v6'],
  close: ['M5 5l14 14', 'M19 5L5 19'],
  check: ['M4 12l5 5L20 6'],
  compass: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M15.5 8.5l-2 5-5 2 2-5z'],
  sparkle: ['M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z', 'M19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z'],
  crown: ['M4 18L3 7l5 4 4-7 4 7 5-4-1 11z', 'M4 21h16'],
  drop: ['M12 3c4 5 6 7 6 11a6 6 0 0 1-12 0c0-4 2-6 6-11z'],
  play: ['M7 4l12 8-12 8z'],
  heart: ['M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z'],
  lock: ['M6 11h12v9H6z', 'M8 11V8a4 4 0 0 1 8 0v3'],
  info: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 11v6', 'M12 7.5v.5'],
  arrow: ['M5 12h14', 'M13 6l6 6-6 6'],
};

export type IconName = keyof typeof PATHS;

export default function Icon({ name, size = 20, className = '', style, filled = false }: { name: string; size?: number; className?: string; style?: CSSProperties; filled?: boolean }) {
  const paths = PATHS[name] ?? PATHS.star;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.45}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      {paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

/** Original sigil of the First Light: a stylised aurelian flame within an astral ring. */
export function FirstLightSigil({ size = 120, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
      <circle cx="60" cy="60" r="52" stroke="url(#gtg1)" strokeWidth="1.2" />
      <circle cx="60" cy="60" r="45" stroke="url(#gtg1)" strokeWidth="0.6" strokeDasharray="2 5" />
      <circle cx="60" cy="60" r="34" stroke="url(#gtg1)" strokeWidth="0.9" />
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const x1 = 60 + Math.cos(a) * 46;
        const y1 = 60 + Math.sin(a) * 46;
        const x2 = 60 + Math.cos(a) * 52;
        const y2 = 60 + Math.sin(a) * 52;
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="url(#gtg1)" strokeWidth="1.4" />;
      })}
      {/* crown arc */}
      <path d="M38 46 L44 34 L52 42 L60 26 L68 42 L76 34 L82 46" stroke="url(#gtg1)" strokeWidth="1.6" strokeLinejoin="round" />
      {/* flame */}
      <path d="M60 44 C68 54 71 62 68 72 C66 80 60 85 60 91 C60 85 54 80 52 72 C49 62 54 56 60 44 Z" fill="url(#gtg1)" fillOpacity="0.85" />
      <path d="M60 62 C63 68 64 73 62 78 C61 82 60 84 60 86 C60 84 59 82 58 78 C56 73 57 68 60 62 Z" fill="#1b1409" fillOpacity="0.7" />
      <defs>
        <linearGradient id="gtg1" x1="60" y1="8" x2="60" y2="112" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff1cd" />
          <stop offset="0.45" stopColor="#e3ba70" />
          <stop offset="1" stopColor="#8f6329" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function Ornament({ className = '' }: { className?: string }) {
  return (
    <div className={`ornament-line ${className}`}>
      <span className="diamond" />
    </div>
  );
}
