import { useCallback, useEffect, useRef, useState } from 'react';
import { FirstLightSigil, Ornament } from './Icon';

const CARDS: { eyebrow: string; title: string; line: string }[] = [
  {
    eyebrow: 'Aetherion · Before the Silence',
    title: 'The realm forgot',
    line: 'Long ago, the people of Aetherion forsook knowledge, discipline and creation — and the light they had been given began to fail.',
  },
  {
    eyebrow: 'The Chapel of First Light',
    title: 'The ward-fires went out',
    line: 'Three braziers that once guarded the Awakening District turned cold. The shrine in the apse fell silent, waiting for a hand that keeps its word.',
  },
  {
    eyebrow: 'High above the fallen city',
    title: 'A crown remains',
    line: 'Far beyond the cliff’s edge, the golden Aurelian Crown still burns in the sky — a promise no one has come to claim.',
  },
  {
    eyebrow: 'Chapter I · The Awakening District',
    title: 'Your Destiny Awaits',
    line: 'You wake on the Pilgrims’ Approach with worn steel and an unproven name. Walk north to the ruin. Kindle what has gone cold.',
  },
];

const CARD_MS = 3000;

export default function OpeningOverlay({ onDone }: { onDone: () => void }) {
  const [idx, setIdx] = useState(0);
  const doneRef = useRef(false);
  const card = CARDS[idx];

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone();
  }, [onDone]);

  useEffect(() => {
    const tm = setTimeout(() => {
      if (idx >= CARDS.length - 1) finish();
      else setIdx((i) => i + 1);
    }, CARD_MS);
    return () => clearTimeout(tm);
  }, [idx, finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish]);

  return (
    <div
      className="fixed inset-0 z-40 cursor-pointer select-none overflow-hidden"
      onClick={finish}
      data-testid="opening-cinematic"
      role="button"
      aria-label="Skip opening cinematic"
      tabIndex={0}
    >
      {/* darkening gradients */}
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse at 50% 46%, rgba(4,6,9,0.28) 0%, rgba(4,6,9,0.66) 62%, rgba(3,4,6,0.9) 100%)' }} />
      <div className="cine-bar-top" />
      <div className="cine-bar-bottom" />
      <div className="grain" />

      {/* card */}
      <div key={idx} className="absolute inset-0 flex flex-col items-center justify-center px-[8vw] text-center pb-[6vh]">
        <div className="opening-title flex flex-col items-center">
          <FirstLightSigil size={70} className="title-sigil anim-float mb-5 opacity-90" />
          <div className="eyebrow !text-[0.62rem] !tracking-[0.42em] text-[#d8b878] ink-shadow">{card.eyebrow}</div>
          <h2 className="mt-3 font-display text-[clamp(2.3rem,5.6vw,4.8rem)] font-bold uppercase gold-text leading-[1.02] tracking-[0.1em]" data-testid="opening-title">
            {card.title}
          </h2>
          <Ornament className="w-[min(440px,70vw)] my-5" />
          <p className="opening-line max-w-[760px] font-body italic text-[clamp(1.2rem,2.1vw,1.7rem)] leading-[1.45] text-[#e7ddca] ink-shadow" style={{ animationDelay: '0.35s' }}>
            {card.line}
          </p>
        </div>
      </div>

      {/* progress + skip */}
      <div className="absolute left-0 right-0 bottom-[13.5vh] flex flex-col items-center gap-3 pointer-events-none">
        <div className="flex items-center gap-2">
          {CARDS.map((_, i) => (
            <span key={i} className={`h-[2px] transition-all duration-500 ${i === idx ? 'w-9 bg-[#f0cd8b]' : i < idx ? 'w-5 bg-[#b8965a]' : 'w-5 bg-white/20'}`} />
          ))}
        </div>
        <div className="font-display text-[0.56rem] tracking-[0.28em] uppercase text-[#a39a88]">Click or press Space to skip</div>
      </div>
    </div>
  );
}
