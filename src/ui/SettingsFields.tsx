import { useGameStore } from '../store/gameStore';
import { audio } from '../systems/audio';

function SliderRow({ label, hint, value, onChange }: { label: string; hint?: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between mb-2">
        <span className="font-display text-[0.68rem] tracking-[0.18em] uppercase text-[#d9cdb7]">{label}</span>
        <span className="font-display text-[0.66rem] text-[#c8a76a]">{Math.round(value * 100)}%</span>
      </div>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="range-gold"
        aria-label={label}
      />
      {hint && <p className="mt-1.5 text-[0.88rem] leading-snug text-[#8f918b]">{hint}</p>}
    </label>
  );
}

function ToggleRow({ label, hint, on, onToggle }: { label: string; hint?: string; on: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-start justify-between gap-6">
      <div>
        <div className="font-display text-[0.68rem] tracking-[0.18em] uppercase text-[#d9cdb7]">{label}</div>
        {hint && <p className="mt-1 text-[0.9rem] leading-snug text-[#8f918b]">{hint}</p>}
      </div>
      <button type="button" className={`toggle ${on ? 'on' : ''}`} onClick={onToggle} aria-pressed={on} aria-label={label} />
    </div>
  );
}

/** Shared settings controls used on the title screen and in the pause menu. */
export default function SettingsFields({ compact = false }: { compact?: boolean }) {
  const settings = useGameStore((s) => s.settings);
  const update = useGameStore((s) => s.updateSettings);
  const set = (patch: Parameters<typeof update>[0]) => {
    update(patch);
    audio.applyVolumes({ ...useGameStore.getState().settings, ...patch });
  };
  return (
    <div className={compact ? 'space-y-5' : 'space-y-7'}>
      <div>
        <div className="eyebrow mb-2.5">Render Quality</div>
        <div className="grid grid-cols-2 gap-2.5">
          {(['high', 'low'] as const).map((q) => (
            <button
              key={q}
              type="button"
              data-testid={`quality-${q}`}
              onClick={() => set({ quality: q })}
              className={`btn-ghost !py-2.5 !px-3 flex-col !items-start !gap-0.5 text-left ${settings.quality === q ? 'active' : ''}`}
            >
              <span className="flex items-center gap-2">
                <span className={`inline-block h-1.5 w-1.5 rounded-full ${settings.quality === q ? 'bg-[#f3d89e]' : 'bg-[#5a5c58]'}`} />
                {q === 'high' ? 'High' : 'Low'}
              </span>
              <span className="font-body normal-case tracking-normal text-[0.82rem] text-[#9d9b93]">
                {q === 'high' ? 'N8AO · bloom · shadows · full grass' : 'Faster · 0.66× res · no bloom/AA/shadows'}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="hairline" />

      <div className="space-y-5">
        <div className="eyebrow">Sound · synthesised at runtime</div>
        <ToggleRow label="Mute all audio" on={settings.muted} onToggle={() => set({ muted: !settings.muted })} />
        <SliderRow label="Master volume" value={settings.master} onChange={(v) => set({ master: v })} />
        <SliderRow label="Ambience — wind, choir drone, distant bells" value={settings.ambience} onChange={(v) => set({ ambience: v })} />
        <SliderRow label="Effects — footsteps, fire, chimes" value={settings.sfx} onChange={(v) => set({ sfx: v })} />
      </div>

      <div className="hairline" />

      <div className="space-y-5">
        <div className="eyebrow">Controls</div>
        <SliderRow label="Camera sensitivity" value={(settings.sensitivity - 0.3) / 1.7} onChange={(v) => set({ sensitivity: +(0.3 + v * 1.7).toFixed(2) })} hint="Mouse look speed while the pointer is captured." />
        <ToggleRow label="Invert vertical look" on={settings.invertY} onToggle={() => set({ invertY: !settings.invertY })} />
        <ToggleRow label="Show HUD overlay" hint="Hide the HUD for clean screenshots and cinematic wandering." on={settings.showHud} onToggle={() => set({ showHud: !settings.showHud })} />
      </div>
    </div>
  );
}
