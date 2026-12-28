import { useEffect, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { useUiStore } from '../store/uiStore';
import { ATTRIBUTE_META, CLASSES, FIRST_EMBER_QUEST, ITEMS, ITEM_RARITY_COLOR, QUEST_REWARDS, QUESTS } from '../game/content';
import type { RewardSummary } from '../store/gameStore';
import { audio } from '../systems/audio';
import { saveNow } from '../systems/save';
import { runtime } from '../character/runtime';
import Icon, { FirstLightSigil, Ornament } from './Icon';

type Stage = 'main' | 'reward' | 'rejected';

function closeDialog() {
  useUiStore.getState().setDialogOpen(false);
  runtime.dialogOpen = false;
  runtime.requestPointerLock?.();
}

export default function ShrineDialog() {
  const open = useUiStore((s) => s.dialogOpen);
  const quests = useGameStore((s) => s.quests);
  const lastReward = useGameStore((s) => s.lastReward);
  const [stage, setStage] = useState<Stage>('main');
  const [reward, setReward] = useState<RewardSummary | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (open) {
      setStage('main');
      setMessage('');
      setReward(null);
    }
  }, [open]);

  if (!open) return null;

  const def = QUESTS[FIRST_EMBER_QUEST.id];
  const qs = quests[FIRST_EMBER_QUEST.id];
  const status = qs?.status ?? 'available';
  const cls = CLASSES[useGameStore.getState().character.classId];
  const lit = ['court', 'west', 'east'].filter((k) => qs?.objectives[`brazier-${k}`]).length;
  const allLit = lit === 3;
  const shownReward = reward ?? lastReward;

  const handleAccept = () => {
    const store = useGameStore.getState();
    const ok = store.acceptQuest(FIRST_EMBER_QUEST.id);
    if (!ok) return;
    audio.sfx('quest-accept');
    closeDialog();
    useUiStore.getState().showCinematic(
      'quest-accept',
      { title: def.title, subtitle: 'Rekindle the three warding braziers, then return here to confirm your deed.' },
      5200,
    );
    useUiStore.getState().pushToast({ title: 'Quest accepted — The First Ember', detail: 'Enter the chapel and kindle its three warding braziers.', tone: 'gold' });
    void saveNow('quest');
  };

  const handleConfirm = () => {
    const res = useGameStore.getState().confirmAtShrine();
    if (res.ok && res.reward) {
      const r = res.reward;
      setReward(r);
      setMessage('');
      setStage('reward');
      audio.sfx('quest-complete');
      if (r.levelsGained > 0) {
        setTimeout(() => audio.sfx('level-up'), 1300);
      }
      const lines = [`+${r.xp} XP`, ...(r.levelsGained > 0 ? [`Level ${r.newLevel}`] : []), ...r.items.map((id) => ITEMS[id]?.name ?? id)];
      useUiStore.getState().showCinematic(
        'quest-complete',
        { title: def.title, subtitle: r.levelsGained > 0 ? `The First Ember is complete — you have reached Level ${r.newLevel}.` : 'The First Ember is complete. Your deed is written in the shrine’s light.', lines },
        5600,
      );
      void saveNow('quest');
    } else {
      audio.sfx('deny');
      setMessage(res.reason ?? 'The shrine is silent.');
      setStage('rejected');
    }
  };

  const handleRepeat = () => {
    const res = useGameStore.getState().confirmAtShrine();
    if (res.ok) {
      // Should be impossible thanks to the store guard; keep the UI safe regardless.
      return;
    }
    audio.sfx('deny');
    setMessage(res.reason ?? 'The shrine is silent.');
    setStage('rejected');
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center dialog-backdrop p-4 anim-fade-in" data-testid="shrine-dialog" role="dialog" aria-modal="true" aria-label="Shrine of First Light">
      <div className="panel corner-ornament w-full max-w-[820px] max-h-[92vh] overflow-y-auto thin-scroll relative">
        {/* header */}
        <div className="relative px-8 pt-7 pb-5 border-b border-[#d6ab60]/20 bg-gradient-to-b from-[#d6ab60]/[0.07] to-transparent">
          <div className="flex items-start gap-5">
            <div className="shrink-0 -mt-1">
              <FirstLightSigil size={74} className="title-sigil anim-float" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="eyebrow !text-[0.56rem]">Chapel of First Light · Sacred Site</div>
              <h2 className="font-display text-[clamp(1.5rem,2.6vw,2.1rem)] font-bold tracking-[0.1em] uppercase gold-text leading-tight mt-0.5">Shrine of First Light</h2>
              <p className="font-body italic text-[1.04rem] text-[#bfb6a4] mt-1">
                {stage === 'reward'
                  ? 'The flame upon the stele leans toward you, as if it had been waiting.'
                  : status === 'completed'
                    ? 'The stele burns steady. It has already remembered your name.'
                    : status === 'available'
                      ? '“Wanderer. The wards of this house have gone cold. Will you finish what others began?”'
                      : allLit
                        ? '“Three flames answer you. Speak the deed aloud, and let the shrine bear witness.”'
                        : '“The braziers still wait in the dark. Kindle all three, then return to me.”'}
              </p>
            </div>
            <button type="button" onClick={() => { audio.sfx('close'); closeDialog(); }} className="p-1.5 text-[#b8ad98] hover:text-white transition-colors" aria-label="Leave shrine">
              <Icon name="close" size={20} />
            </button>
          </div>
        </div>

        {/* body */}
        <div className="px-8 py-6">
          {stage === 'reward' && shownReward && (
            <div className="anim-fade-up" data-testid="reward-panel">
              <div className="text-center">
                <div className="eyebrow !text-[0.58rem]">Deed Confirmed</div>
                <h3 className="font-display text-[1.7rem] font-bold tracking-[0.08em] uppercase gold-text mt-1">The First Ember</h3>
                <p className="font-body italic text-[1.08rem] text-[#d6ccb8] mt-1.5">
                  The three wards burn anew, and the shrine grants what was promised.
                </p>
              </div>
              <Ornament className="my-5" />

              <div className="flex flex-wrap items-center justify-center gap-3 mb-6">
                <div className="px-5 py-2.5 border border-[#d6ab60]/45 bg-[#d6ab60]/10 text-center">
                  <div className="font-display text-[1.5rem] font-bold gold-text">+{shownReward.xp} XP</div>
                  <div className="font-display text-[0.52rem] tracking-[0.22em] uppercase text-[#c8b183] mt-0.5">Experience</div>
                </div>
                {shownReward.levelsGained > 0 && (
                  <div className="px-5 py-2.5 border border-[#9fb07a]/50 bg-[#9fb07a]/10 text-center">
                    <div className="font-display text-[1.5rem] font-bold text-[#d8e6b4]">Level {shownReward.newLevel}</div>
                    <div className="font-display text-[0.52rem] tracking-[0.22em] uppercase text-[#b4c092] mt-0.5">
                      {shownReward.levelsGained > 1 ? `${shownReward.levelsGained} levels gained` : 'Level gained'}
                    </div>
                  </div>
                )}
                {shownReward.attribute && (
                  <div className="px-5 py-2.5 border border-[#d6ab60]/35 bg-[#0e1014]/60 text-center">
                    <div className="font-display text-[1.5rem] font-bold text-[#f0dfbd]">+{shownReward.attributeAmount ?? 1} {ATTRIBUTE_META[shownReward.attribute].label}</div>
                    <div className="font-display text-[0.52rem] tracking-[0.22em] uppercase text-[#c8b183] mt-0.5">Attribute</div>
                  </div>
                )}
              </div>

              <div className="eyebrow !text-[0.54rem] text-center mb-3">Relics Received</div>
              <div className="grid sm:grid-cols-3 gap-3">
                {shownReward.items.map((id) => {
                  const item = ITEMS[id];
                  if (!item) return null;
                  return (
                    <div key={id} className="item-card equipped p-3.5 border flex flex-col gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-9 h-9 flex items-center justify-center border" style={{ borderColor: `${ITEM_RARITY_COLOR[item.rarity]}66`, color: ITEM_RARITY_COLOR[item.rarity], background: '#0c0e12' }}>
                          <Icon name={item.icon} size={19} />
                        </span>
                        <div className="min-w-0">
                          <div className="font-display text-[0.76rem] font-bold tracking-[0.05em] leading-tight" style={{ color: ITEM_RARITY_COLOR[item.rarity] }}>{item.name}</div>
                          <div className="text-[0.78rem] uppercase tracking-[0.12em] text-[#8f8b82] font-display">{item.rarity} · {item.slot}</div>
                        </div>
                      </div>
                      <p className="text-[0.9rem] leading-snug text-[#b9b2a5]">{item.description}</p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 p-3.5 border border-[#d6ab60]/20 bg-[#d6ab60]/[0.05] text-[0.95rem] leading-relaxed text-[#c3bbab]">
                <span className="text-[#ecd4a2]">Level {shownReward.newLevel}</span> · {shownReward.newXp} / {shownReward.xpForNext} XP toward the next level. The
                Ember-Sigil Ring can be equipped from the Inventory; the title <span className="text-[#ecd4a2]">{ITEMS['title-warden']?.name}</span> is already
                yours. Your progress has been saved automatically.
              </div>

              <div className="mt-6 flex justify-center">
                <button type="button" data-testid="btn-close-reward" className="btn-gold min-w-[240px]" onClick={() => { audio.sfx('close'); closeDialog(); }}>
                  Continue Your Journey <Icon name="arrow" size={15} />
                </button>
              </div>
            </div>
          )}

          {stage === 'rejected' && (
            <div className="anim-fade-up" data-testid="rejected-panel">
              <div className="flex items-start gap-4 p-5 border border-[#a83a34]/45 bg-[#a83a34]/[0.08]">
                <span className="w-10 h-10 shrink-0 flex items-center justify-center border border-[#d68b7f]/50 text-[#f0c0b6] bg-[#1a0e0d]">
                  <Icon name="lock" size={19} />
                </span>
                <div>
                  <div className="eyebrow !text-[0.54rem] text-[#e0a79c]">The shrine does not answer</div>
                  <div className="mt-1 font-display text-[1.05rem] font-bold tracking-[0.06em] text-[#f5dfd6]">No reward is given twice</div>
                  <p className="mt-1.5 text-[1.02rem] leading-relaxed text-[#d3c4ba]" data-testid="rejected-reason">{message}</p>
                </div>
              </div>
              <p className="mt-4 text-[0.97rem] leading-relaxed text-[#a7a092]">
                The First Ember has already been recorded in your journal. Experience, relics and the title were granted once and cannot be claimed again.
              </p>
              <div className="mt-6 flex justify-end">
                <button type="button" data-testid="btn-close-rejected" className="btn-ghost" onClick={() => { audio.sfx('close'); closeDialog(); }}>
                  Leave the shrine
                </button>
              </div>
            </div>
          )}

          {stage === 'main' && status === 'available' && (
            <div className="anim-fade-up">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className="chip !text-[#f3d698] !border-[#d6ab60]/50">Main Journey</span>
                <span className="chip">Difficulty {'I'.repeat(def.difficulty)}{'·'.repeat(5 - def.difficulty)}</span>
                <span className="chip">Giver · {def.giver}</span>
                <span className="chip">+{QUEST_REWARDS.main} XP</span>
              </div>
              <h3 className="font-display text-[1.55rem] font-bold tracking-[0.07em] uppercase text-[#f6e8cd]">The First Ember</h3>
              <p className="mt-2.5 text-[1.06rem] leading-relaxed text-[#d2c9b9]">{def.description}</p>
              <div className="mt-4 flex gap-3 p-3.5 border-l-2 border-[#d6ab60]/60 bg-[#d6ab60]/[0.05]">
                <Icon name="scroll" size={18} className="text-[#d9b574] shrink-0 mt-0.5" />
                <p className="font-body italic text-[1.04rem] text-[#c9bfae] leading-snug">{def.lore}</p>
              </div>

              <div className="mt-5 grid md:grid-cols-2 gap-5">
                <div>
                  <div className="eyebrow !text-[0.54rem] mb-2.5">Objectives</div>
                  <ul className="space-y-2">
                    {def.objectives.map((o) => (
                      <li key={o.id} className="flex items-start gap-2.5">
                        <span className="quest-check active mt-[3px]"><span /></span>
                        <span className="text-[1rem] leading-tight text-[#ddd4c4]">{o.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="eyebrow !text-[0.54rem] mb-2.5">Rewards</div>
                  <div className="space-y-2 text-[0.98rem] text-[#d4cbbb]">
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 flex items-center justify-center border border-[#d6ab60]/40 text-[#f0cd8b] bg-[#0d0f13]"><Icon name="star" size={15} /></span>
                      <span><span className="text-[#f3d698] font-semibold">+{def.reward.xp} XP</span> <span className="text-[#9c968a]">· main quest experience</span></span>
                    </div>
                    {def.reward.items.map((id) => {
                      const item = ITEMS[id];
                      return (
                        <div key={id} className="flex items-center gap-2.5">
                          <span className="w-7 h-7 flex items-center justify-center border bg-[#0d0f13]" style={{ borderColor: `${ITEM_RARITY_COLOR[item.rarity]}55`, color: ITEM_RARITY_COLOR[item.rarity] }}><Icon name={item.icon} size={15} /></span>
                          <span><span style={{ color: ITEM_RARITY_COLOR[item.rarity] }}>{item.name}</span> <span className="text-[#9c968a]">· {item.rarity}</span></span>
                        </div>
                      );
                    })}
                    {def.reward.attribute && (
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 flex items-center justify-center border border-[#d6ab60]/40 text-[#f0cd8b] bg-[#0d0f13]"><Icon name="crown" size={15} /></span>
                        <span><span className="text-[#f3d698]">+{def.reward.attributeAmount ?? 1} {ATTRIBUTE_META[def.reward.attribute].label}</span> <span className="text-[#9c968a]">· attribute</span></span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-[#d6ab60]/15">
                <div className="text-[0.92rem] text-[#9d978b]">As a <span className="text-[#d9c8a7]">{cls.name}</span>, your path is {cls.attribute === def.reward.attribute ? 'especially attuned to this deed.' : 'your own to walk.'}</div>
                <div className="flex gap-3">
                  <button type="button" className="btn-ghost" onClick={() => { audio.sfx('close'); closeDialog(); }}>Not yet</button>
                  <button type="button" data-testid="btn-accept-quest" className="btn-gold" onClick={handleAccept}>
                    Accept the Calling <Icon name="flame" size={15} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {stage === 'main' && status === 'active' && (
            <div className="anim-fade-up">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className="chip !text-[#f3d698] !border-[#d6ab60]/50">Main Journey · In Progress</span>
                <span className="chip">Warding braziers {lit} / 3</span>
              </div>
              <h3 className="font-display text-[1.45rem] font-bold tracking-[0.07em] uppercase text-[#f6e8cd]">The First Ember</h3>
              <ul className="mt-4 grid sm:grid-cols-2 gap-x-6 gap-y-2.5">
                {def.objectives.map((o) => {
                  const done = !!qs?.objectives[o.id];
                  return (
                    <li key={o.id} className="flex items-start gap-2.5">
                      <span className={`quest-check mt-[3px] ${done ? 'done' : 'active'}`}>{done && <span>✓</span>}</span>
                      <span className={`text-[1rem] leading-tight ${done ? 'text-[#8e8b81] line-through decoration-[#8e8b81]/60' : 'text-[#e3dac9]'}`}>{o.text}</span>
                    </li>
                  );
                })}
              </ul>

              {allLit ? (
                <>
                  <div className="mt-5 p-4 border border-[#d6ab60]/35 bg-gradient-to-r from-[#d6ab60]/[0.12] to-transparent flex items-start gap-3">
                    <Icon name="flame" size={20} className="text-[#f3c87c] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-display text-[0.8rem] font-bold tracking-[0.1em] uppercase text-[#f5dfae]">The wards are whole</div>
                      <p className="mt-0.5 text-[1rem] leading-snug text-[#d3c9b8]">
                        Confirm what you have done, and the Shrine of First Light will grant the reward of <span className="text-[#f3d698]">+{def.reward.xp} XP</span> — once, and only once.
                      </p>
                    </div>
                  </div>
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-[#d6ab60]/15">
                    <div className="text-[0.92rem] text-[#9d978b]">This deed can be confirmed a single time.</div>
                    <div className="flex gap-3">
                      <button type="button" className="btn-ghost" onClick={() => { audio.sfx('close'); closeDialog(); }}>Step away</button>
                      <button type="button" data-testid="btn-confirm-quest" className="btn-gold" onClick={handleConfirm}>
                        Confirm the Deed <Icon name="laurel" size={16} />
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p className="mt-4 text-[1.02rem] leading-relaxed text-[#bdb5a6]">
                    The shrine is silent until all three warding braziers burn again. One stands in the courtyard before the doors, and two flank the nave of the chapel.
                  </p>
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-[#d6ab60]/15">
                    <div className="text-[0.92rem] text-[#9d978b]">{lit} of 3 flames kindled.</div>
                    <div className="flex gap-3">
                      <button type="button" className="btn-ghost" onClick={() => { audio.sfx('close'); closeDialog(); }}>Leave</button>
                      <button type="button" data-testid="btn-confirm-quest" className="btn-gold" onClick={handleConfirm} title="The shrine will refuse until all braziers burn">
                        Confirm the Deed <Icon name="laurel" size={16} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {stage === 'main' && status === 'completed' && (
            <div className="anim-fade-up">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className="chip !text-[#f3d698] !border-[#d6ab60]/50">Main Journey · Completed</span>
                <span className="chip">Confirmed</span>
                <span className="chip">Reward granted once</span>
              </div>
              <p className="text-[1.05rem] leading-relaxed text-[#d2c9b9]">
                The First Ember is complete. The three warding braziers burn steadily around the chapel, and the Shrine of First Light keeps the record of your deed.
              </p>
              <div className="mt-4 p-3.5 border-l-2 border-[#9fb07a]/60 bg-[#9fb07a]/[0.06] text-[0.98rem] text-[#c9cfb8]">
                Experience, relics and the title were already granted. The shrine will refuse any further claim — the reward cannot be paid twice.
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-[#d6ab60]/15">
                <div className="text-[0.92rem] text-[#9d978b]">“What is finished is not owed again.”</div>
                <div className="flex gap-3">
                  <button type="button" data-testid="btn-repeat-confirm" className="btn-ghost" onClick={handleRepeat}>
                    Petition the shrine again
                  </button>
                  <button type="button" className="btn-gold" onClick={() => { audio.sfx('close'); closeDialog(); }}>
                    Leave in peace
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
