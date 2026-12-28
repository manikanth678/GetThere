import { useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { CLASSES, GAME_SUBTITLE, REGION_NAME, xpToNext } from '../game/content';
import { audio } from '../systems/audio';
import Icon, { FirstLightSigil, Ornament } from './Icon';
import SettingsFields from './SettingsFields';

interface Props {
  hasSave: boolean;
  onContinue: () => void;
  onNewJourney: () => void;
}

function formatPlay(sec: number) {
  const m = Math.floor(sec / 60);
  if (m < 1) return 'just begun';
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export default function TitleScreen({ hasSave, onContinue, onNewJourney }: Props) {
  const [modal, setModal] = useState<'none' | 'settings' | 'confirm'>('none');
  const character = useGameStore((s) => s.character);
  const stats = useGameStore((s) => s.stats);
  const quests = useGameStore((s) => s.quests);
  const cls = CLASSES[character.classId];
  const quest = quests['first-ember'];
  const questLabel = quest?.status === 'completed' ? 'The First Ember — completed' : quest?.status === 'active' ? 'The First Ember — in progress' : 'A cold shrine waits in the chapel';

  const openSettings = () => {
    audio.init(useGameStore.getState().settings);
    audio.sfx('ui');
    setModal('settings');
  };

  return (
    <div className="fixed inset-0 z-20 anim-fade-in" data-testid="title-screen">
      {/* legibility gradients over the live 3D vista */}
      <div className="absolute inset-0 title-vignette pointer-events-none" />
      <div className="grain" />

      <div className="relative h-full w-full flex flex-col justify-between px-[5vw] py-[4.2vh] pointer-events-none">
        {/* top bar */}
        <header className="flex items-center justify-between anim-fade-up" style={{ animationDelay: '0.15s' }}>
          <div className="flex items-center gap-3">
            <span className="diamond" />
            <span className="eyebrow !text-[0.6rem] text-[#d7bd8d]/90">Aetherion · {REGION_NAME}</span>
          </div>
          <div className="hidden md:flex items-center gap-4 text-[#c9b68f]/70">
            <span className="eyebrow !text-[0.56rem]">Chapter I</span>
            <span className="h-px w-8 bg-[#d6ab60]/40" />
            <span className="eyebrow !text-[0.56rem]">Phase 1 · Vertical Slice</span>
          </div>
        </header>

        {/* main title block */}
        <main className="max-w-[760px] -mt-[2vh]">
          <div className="flex items-center gap-4 anim-fade-up" style={{ animationDelay: '0.35s' }}>
            <FirstLightSigil size={64} className="title-sigil anim-float" />
            <div>
              <div className="eyebrow">A browser-native dark fantasy RPG</div>
              <div className="h-px w-44 mt-2 bg-gradient-to-r from-[#d6ab60]/70 to-transparent" />
            </div>
          </div>

          <h1 className="title-logo gold-text anim-title mt-5 select-none" style={{ animationDelay: '0.5s' }} data-testid="game-title">
            GetThere
          </h1>
          <div className="flex items-center gap-4 mt-3 anim-fade-up" style={{ animationDelay: '0.95s' }}>
            <span className="diamond" />
            <p className="font-body italic text-[clamp(1.35rem,2.2vw,2rem)] tracking-[0.06em] text-[#f0e2c5] ink-shadow">{GAME_SUBTITLE}</p>
          </div>

          <p className="mt-6 max-w-[540px] text-[clamp(1.02rem,1.3vw,1.24rem)] leading-relaxed text-[#cfc7b6] ink-shadow anim-fade-up" style={{ animationDelay: '1.15s' }}>
            The realm of Aetherion has fallen silent. Walk its ruined cliffside district, rekindle the three warding flames of a forsaken chapel, and confirm your first deed at the Shrine of First Light.
          </p>

          {/* actions */}
          <div className="mt-8 flex flex-wrap items-center gap-3.5 pointer-events-auto anim-fade-up" style={{ animationDelay: '1.35s' }}>
            {hasSave ? (
              <>
                <button type="button" data-testid="btn-continue" className="btn-gold min-w-[260px] flex-col !items-start !gap-0.5 !py-3.5" onClick={onContinue}>
                  <span className="flex items-center gap-2.5 w-full">
                    <Icon name="play" size={15} filled />
                    Continue Journey
                    <span className="ml-auto opacity-60"><Icon name="arrow" size={16} /></span>
                  </span>
                  <span className="font-body normal-case tracking-normal text-[0.9rem] font-normal text-[#3a2a12]">
                    {character.name} · Level {character.level} {cls.name} · {formatPlay(stats.playSeconds)}
                  </span>
                </button>
                <button type="button" data-testid="btn-new" className="btn-ghost" onClick={() => setModal('confirm')}>
                  New Journey
                </button>
                <button type="button" data-testid="btn-settings" className="btn-ghost !px-4" onClick={openSettings} aria-label="Settings">
                  <Icon name="settings" size={17} />
                  Settings
                </button>
              </>
            ) : (
              <>
                <button type="button" data-testid="btn-start" className="btn-gold min-w-[270px] !py-4" onClick={onNewJourney}>
                  <span className="sweep" />
                  <Icon name="play" size={15} filled />
                  Begin New Journey
                  <Icon name="arrow" size={16} />
                </button>
                <button type="button" data-testid="btn-settings" className="btn-ghost" onClick={openSettings}>
                  <Icon name="settings" size={16} />
                  Settings
                </button>
              </>
            )}
          </div>

          {hasSave && (
            <div className="mt-4 flex items-center gap-5 text-[0.95rem] text-[#b7ad9b] ink-shadow anim-fade-up" style={{ animationDelay: '1.5s' }}>
              <span className="flex items-center gap-2">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#e2b669] shadow-[0_0_8px_rgba(226,182,105,0.8)]" />
                Progress saved locally · autosave on
              </span>
              <span className="hidden sm:inline text-[#8d8679]">·</span>
              <span className="hidden sm:inline">{questLabel}</span>
            </div>
          )}
        </main>

        {/* bottom bar */}
        <footer className="flex items-end justify-between gap-6 anim-fade-up" style={{ animationDelay: '1.6s' }}>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.92rem] text-[#c2b9a8] ink-shadow">
            {[
              ['WASD', 'Move'],
              ['Mouse', 'Look'],
              ['Shift', 'Sprint'],
              ['Space', 'Jump'],
              ['E', 'Interact'],
              ['Esc', 'Pause'],
            ].map(([k, v]) => (
              <span key={k} className="flex items-center gap-2">
                <kbd className="font-display text-[0.58rem] tracking-[0.12em] px-2 py-1 border border-[#d6ab60]/35 bg-[#0b0d11]/60 text-[#e6cfa2]">{k}</kbd>
                <span className="opacity-85">{v}</span>
              </span>
            ))}
          </div>
          <div className="hidden lg:flex flex-col items-end gap-1 text-right">
            <span className="eyebrow !text-[0.55rem] text-[#c8a76a]/80">Official GetThere · Phase 1</span>
            <span className="text-[0.86rem] text-[#8e8a81]">v0.1.0 · built for Cloudflare Pages</span>
          </div>
        </footer>
      </div>

      {/* right-side chapter card */}
      <div className="hidden xl:block absolute right-[5vw] top-1/2 -translate-y-1/2 w-[300px] panel corner-ornament p-5 pointer-events-auto anim-fade-up" style={{ animationDelay: '1.9s' }}>
        <div className="flex items-center justify-between">
          <span className="eyebrow !text-[0.56rem]">The Awakening District</span>
          <Icon name="compass" size={16} className="text-[#c8a76a]" />
        </div>
        <div className="hairline my-3.5" />
        <p className="font-body italic text-[1.05rem] leading-snug text-[#ddd2bd]">
          “Where the fallen first remember the light.”
        </p>
        <div className="mt-4 space-y-2.5 text-[0.92rem] text-[#bdb6a8]">
          <div className="flex items-center justify-between">
            <span>Shrine of First Light</span>
            <span className={quest?.status === 'completed' ? 'text-[#f0cd8b]' : 'text-[#8a8f99]'}>{quest?.status === 'completed' ? 'Restored' : quest?.status === 'active' ? 'Awaiting you' : 'Dormant'}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Warding braziers</span>
            <span className="text-[#8a8f99]">{stats.braziersLit} / 3</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Current calling</span>
            <span className="text-[#8a8f99]">{cls.name}</span>
          </div>
          {hasSave && (
            <div className="pt-2">
              <div className="flex items-center justify-between text-[0.84rem] text-[#9f978a] mb-1.5">
                <span>Level {character.level}</span>
                <span>{character.xp} / {xpToNext(character.level)} XP</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill bar-xp" style={{ width: `${Math.min(100, (character.xp / xpToNext(character.level)) * 100)}%` }} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* settings modal */}
      {modal === 'settings' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#04050899] backdrop-blur-sm pointer-events-auto p-4 anim-fade-in" onMouseDown={(e) => { if (e.target === e.currentTarget) setModal('none'); }}>
          <div className="panel corner-ornament w-full max-w-[560px] max-h-[88vh] overflow-y-auto thin-scroll p-7">
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-display text-xl tracking-[0.16em] uppercase gold-text">Settings</h2>
              <button type="button" className="text-[#b8ad98] hover:text-white p-1" onClick={() => setModal('none')} aria-label="Close settings">
                <Icon name="close" size={20} />
              </button>
            </div>
            <p className="text-[#9d9b93] text-[0.98rem] mb-5">Changes apply immediately and are saved with your journey.</p>
            <Ornament className="mb-6" />
            <SettingsFields />
            <div className="mt-7 flex justify-end">
              <button type="button" className="btn-gold" onClick={() => setModal('none')}>Done</button>
            </div>
          </div>
        </div>
      )}

      {/* confirm new journey modal */}
      {modal === 'confirm' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#04050899] backdrop-blur-sm pointer-events-auto p-4 anim-fade-in" onMouseDown={(e) => { if (e.target === e.currentTarget) setModal('none'); }}>
          <div className="panel corner-ornament w-full max-w-[500px] p-7">
            <div className="eyebrow mb-2">Begin anew</div>
            <h2 className="font-display text-2xl gold-text mb-3">Abandon your current journey?</h2>
            <p className="text-[#c9c0af] text-[1.05rem] leading-relaxed">
              A new journey begins at the Pilgrims’ Approach with nothing but worn steel and an unproven name. Your existing level {character.level} {cls.name} and saved progress will be overwritten once the new journey autosaves.
            </p>
            <div className="mt-4 p-3 border border-[#d6ab60]/20 bg-[#d6ab60]/5 text-[0.92rem] text-[#a9a293]">
              Tip: export your current save first from Pause → Save &amp; Exit if you wish to keep it.
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button type="button" className="btn-ghost" onClick={() => setModal('none')}>Keep my journey</button>
              <button
                type="button"
                data-testid="btn-confirm-new"
                className="btn-gold"
                onClick={() => {
                  setModal('none');
                  onNewJourney();
                }}
              >
                Begin again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
