import { useEffect, useMemo, useRef, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { useUiStore } from '../store/uiStore';
import {
  ACHIEVEMENTS,
  ATTRIBUTE_META,
  CLASSES,
  EQUIP_SLOTS,
  FIRST_EMBER_QUEST,
  ITEMS,
  ITEM_RARITY_COLOR,
  QUESTS,
  xpToNext,
} from '../game/content';
import type { AttributeKey, PauseTab } from '../game/types';
import { BRAZIERS, CHECKPOINT, GRAVEYARD, MINIMAP_BOUNDS, SHRINE, pathX } from '../config/layout';
import { audio } from '../systems/audio';
import { downloadSave, parseImportedSave, saveNow, wipeSave } from '../systems/save';
import { runtime } from '../character/runtime';
import Icon, { Ornament } from './Icon';
import SettingsFields from './SettingsFields';

const TABS: { id: PauseTab; label: string; glyph: string }[] = [
  { id: 'character', label: 'Character', glyph: 'helm' },
  { id: 'journal', label: 'Journal', glyph: 'scroll' },
  { id: 'inventory', label: 'Inventory', glyph: 'bag' },
  { id: 'skills', label: 'Calling', glyph: 'sparkle' },
  { id: 'map', label: 'Map', glyph: 'map' },
  { id: 'achievements', label: 'Achievements', glyph: 'trophy' },
  { id: 'settings', label: 'Settings', glyph: 'settings' },
  { id: 'save', label: 'Save & Exit', glyph: 'save' },
];

function fmtPlay(sec: number) {
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

function fmtDate(ts: number) {
  try {
    return new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '—';
  }
}

function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-[#e2b669]" aria-label={`Difficulty ${n} of 5`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Icon key={i} name="star" size={12} filled={i < n} className={i < n ? 'text-[#e2b669]' : 'text-[#5c5e5a]'} />
      ))}
    </span>
  );
}

/* ------------------------------- Character ------------------------------- */
function CharacterTab() {
  const character = useGameStore((s) => s.character);
  const inventory = useGameStore((s) => s.inventory);
  const stats = useGameStore((s) => s.stats);
  const cls = CLASSES[character.classId];
  const xpMax = xpToNext(character.level);
  const title = Object.values(ITEMS).find((i) => i.slot === 'title' && inventory[i.id]?.equipped);
  const equipped = EQUIP_SLOTS.map((s) => ({
    slot: s.label,
    item: Object.values(ITEMS).find((i) => i.slot === s.slot && inventory[i.id]?.equipped),
  }));

  return (
    <div className="anim-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow !text-[0.56rem]">The Wanderer</div>
          <h2 className="font-display text-[2rem] font-bold tracking-[0.1em] uppercase gold-text leading-tight mt-0.5">{character.name}</h2>
          <div className="text-[1.08rem] text-[#d3c9b8]">{cls.name} · <span className="italic">{title ? title.name : cls.title}</span></div>
        </div>
        <div className="text-right">
          <div className="font-display text-[0.56rem] tracking-[0.24em] uppercase text-[#c8a76a]">Level</div>
          <div className="font-display text-[2.6rem] font-bold gold-text leading-none">{character.level}</div>
        </div>
      </div>

      <div className="mt-5">
        <div className="flex justify-between text-[0.86rem] text-[#b9b1a2] mb-1.5">
          <span className="font-display text-[0.6rem] tracking-[0.18em] uppercase">Experience</span>
          <span>{character.xp} / {xpMax} XP to Level {character.level + 1}</span>
        </div>
        <div className="bar-track !h-[8px]"><div className="bar-fill bar-xp" style={{ width: `${Math.min(100, (character.xp / xpMax) * 100)}%` }} /></div>
      </div>

      <div className="hairline my-6" />

      <div className="grid lg:grid-cols-[1.15fr_0.85fr] gap-7">
        <div>
          <div className="eyebrow !text-[0.56rem] mb-3">Attributes</div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {(Object.keys(ATTRIBUTE_META) as AttributeKey[]).map((k) => {
              const favored = cls.attribute === k;
              return (
                <div key={k} className={`flex items-center gap-3 px-3.5 py-2.5 border ${favored ? 'border-[#d6ab60]/50 bg-[#d6ab60]/[0.07]' : 'border-white/[0.07] bg-white/[0.02]'}`}>
                  <div className="w-9 h-9 flex items-center justify-center border border-[#d6ab60]/30 bg-[#0c0e12] text-[#e8c987] shrink-0">
                    {k === 'strength' && <Icon name="sword" size={18} />}
                    {k === 'intelligence' && <Icon name="scroll" size={18} />}
                    {k === 'dexterity' && <Icon name="sparkle" size={18} />}
                    {k === 'endurance' && <Icon name="shield" size={18} />}
                    {k === 'wisdom' && <Icon name="moon" size={18} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between">
                      <span className="font-display text-[0.68rem] font-bold tracking-[0.14em] uppercase text-[#e6d7bb]">{ATTRIBUTE_META[k].label}</span>
                      <span className="font-display text-[1.05rem] font-bold text-[#f5e4c2]">{character.attributes[k]}</span>
                    </div>
                    <div className="text-[0.86rem] text-[#999587] leading-tight">{ATTRIBUTE_META[k].blurb}{favored ? ' · Calling bonus' : ''}</div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="eyebrow !text-[0.56rem] mt-6 mb-3">Vitals</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              ['Health', `${Math.round(character.health)} / ${character.maxHealth}`],
              ['Stamina', '100'],
              ['Distance', `${Math.round(stats.distanceWalked)} m`],
              ['Play time', fmtPlay(stats.playSeconds)],
            ].map(([l, v]) => (
              <div key={l} className="px-3.5 py-3 border border-white/[0.07] bg-white/[0.02]">
                <div className="font-display text-[0.52rem] tracking-[0.2em] uppercase text-[#a9a08d]">{l}</div>
                <div className="font-display text-[1.02rem] font-bold text-[#f0e2c6] mt-1">{v}</div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="eyebrow !text-[0.56rem] mb-3">Calling</div>
          <div className="p-4 border border-[#d6ab60]/25 bg-gradient-to-b from-[#d6ab60]/[0.08] to-transparent">
            <div className="font-display text-[0.92rem] font-bold tracking-[0.1em] uppercase text-[#f3e3c3]">{cls.name}</div>
            <div className="font-body italic text-[1.02rem] text-[#cdb98f] mt-0.5">{cls.title}</div>
            <p className="mt-2.5 text-[0.99rem] leading-relaxed text-[#c5bdae]">{cls.blurb}</p>
            <p className="mt-2.5 font-body italic text-[1rem] text-[#b3a992]">{cls.creed}</p>
          </div>

          <div className="eyebrow !text-[0.56rem] mt-5 mb-3">Raiment</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[0.94rem]">
            {equipped.map((e) => (
              <div key={e.slot} className="flex items-center justify-between gap-2 border-b border-white/[0.05] py-1">
                <span className="font-display text-[0.54rem] tracking-[0.18em] uppercase text-[#938e83]">{e.slot}</span>
                <span className={`truncate text-right ${e.item ? 'text-[#e0d5c0]' : 'text-[#6f6e69]'}`}>{e.item ? e.item.name : '—'}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------- Journal -------------------------------- */
function JournalTab() {
  const quests = useGameStore((s) => s.quests);
  const def = QUESTS[FIRST_EMBER_QUEST.id];
  const qs = quests[FIRST_EMBER_QUEST.id];
  const status = qs?.status ?? 'available';
  const statusLabel = status === 'completed' ? 'Completed' : status === 'active' ? 'In Progress' : 'Available at the Shrine of First Light';

  return (
    <div className="anim-fade-up">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow !text-[0.56rem]">{def.category}</div>
          <h2 className="font-display text-[1.85rem] font-bold tracking-[0.08em] uppercase gold-text leading-tight mt-0.5">{def.title}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[0.9rem] text-[#b3aa98]">
            <span className="chip !text-[#f3d698] !border-[#d6ab60]/45">{def.kind === 'main' ? 'Main Journey' : def.kind}</span>
            <Stars n={def.difficulty} />
            <span>{def.giver}</span>
            <span className="text-[#6f6c64]">·</span>
            <span>{def.location}</span>
          </div>
        </div>
        <div className={`px-4 py-2 border text-center ${status === 'completed' ? 'border-[#9fb07a]/50 bg-[#9fb07a]/10' : status === 'active' ? 'border-[#d6ab60]/50 bg-[#d6ab60]/10' : 'border-white/15 bg-white/[0.03]'}`} data-testid="journal-status">
          <div className="font-display text-[0.5rem] tracking-[0.22em] uppercase text-[#a9a08d]">Status</div>
          <div className={`font-display text-[0.72rem] font-bold tracking-[0.08em] uppercase mt-0.5 ${status === 'completed' ? 'text-[#d6e5b3]' : status === 'active' ? 'text-[#f5dfae]' : 'text-[#d6cdbd]'}`}>{statusLabel}</div>
        </div>
      </div>

      <div className="hairline my-5" />

      <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-7">
        <div>
          <p className="text-[1.05rem] leading-relaxed text-[#d2c9b9]">{def.description}</p>
          <div className="mt-4 flex gap-3 p-3.5 border-l-2 border-[#d6ab60]/55 bg-[#d6ab60]/[0.05]">
            <Icon name="scroll" size={17} className="text-[#d9b574] shrink-0 mt-0.5" />
            <p className="font-body italic text-[1.03rem] leading-snug text-[#c7bdab]">{def.lore}</p>
          </div>

          <div className="eyebrow !text-[0.56rem] mt-6 mb-3">Objectives</div>
          {status === 'available' ? (
            <div className="p-4 border border-dashed border-[#d6ab60]/30 text-[1rem] text-[#b7ae9e]">
              This calling has not been accepted yet. Walk the pilgrim path north to the ruined chapel, enter through its great doors, and approach the <span className="text-[#ecd4a2]">Shrine of First Light</span> in the apse.
            </div>
          ) : (
            <ul className="space-y-2.5">
              {def.objectives.map((o) => {
                const done = !!qs?.objectives[o.id];
                return (
                  <li key={o.id} className="flex items-start gap-3">
                    <span className={`quest-check mt-[3px] ${done ? 'done' : 'active'}`}>{done && <span>✓</span>}</span>
                    <span className={`text-[1.02rem] leading-tight ${done ? 'text-[#8f8c82] line-through decoration-[#8f8c82]/60' : 'text-[#e4dbca]'}`}>{o.text}</span>
                  </li>
                );
              })}
            </ul>
          )}

          {status !== 'available' && (
            <>
              <div className="eyebrow !text-[0.56rem] mt-6 mb-3">Optional</div>
              {def.optionalObjectives.map((o) => {
                const done = !!qs?.optional[o.id];
                return (
                  <div key={o.id} className="flex items-start gap-3">
                    <span className={`quest-check mt-[3px] ${done ? 'done' : ''}`}>{done && <span>✓</span>}</span>
                    <span className={`text-[1rem] leading-tight ${done ? 'text-[#8f8c82] line-through' : 'text-[#c9c1b2]'}`}>{o.text}</span>
                  </div>
                );
              })}
            </>
          )}
        </div>

        <div>
          <div className="eyebrow !text-[0.56rem] mb-3">Rewards</div>
          <div className="space-y-2.5">
            <div className="flex items-center gap-3 px-3.5 py-2.5 border border-white/[0.07] bg-white/[0.02]">
              <span className="w-8 h-8 flex items-center justify-center border border-[#d6ab60]/40 text-[#f0cd8b] bg-[#0c0e12]"><Icon name="star" size={16} /></span>
              <div>
                <div className="font-display text-[0.82rem] font-bold text-[#f3d698]">+{def.reward.xp} XP</div>
                <div className="text-[0.86rem] text-[#999587]">Awarded once, on confirmation at the shrine</div>
              </div>
            </div>
            {def.reward.items.map((id) => {
              const item = ITEMS[id];
              return (
                <div key={id} className="flex items-center gap-3 px-3.5 py-2.5 border border-white/[0.07] bg-white/[0.02]">
                  <span className="w-8 h-8 flex items-center justify-center border bg-[#0c0e12]" style={{ borderColor: `${ITEM_RARITY_COLOR[item.rarity]}55`, color: ITEM_RARITY_COLOR[item.rarity] }}><Icon name={item.icon} size={16} /></span>
                  <div className="min-w-0">
                    <div className="font-display text-[0.78rem] font-bold tracking-[0.04em]" style={{ color: ITEM_RARITY_COLOR[item.rarity] }}>{item.name}</div>
                    <div className="text-[0.86rem] text-[#999587] capitalize">{item.rarity} · {item.slot}</div>
                  </div>
                </div>
              );
            })}
            {def.reward.attribute && (
              <div className="flex items-center gap-3 px-3.5 py-2.5 border border-white/[0.07] bg-white/[0.02]">
                <span className="w-8 h-8 flex items-center justify-center border border-[#d6ab60]/40 text-[#f0cd8b] bg-[#0c0e12]"><Icon name="crown" size={16} /></span>
                <div>
                  <div className="font-display text-[0.82rem] font-bold text-[#f3d698]">+{def.reward.attributeAmount ?? 1} {ATTRIBUTE_META[def.reward.attribute].label}</div>
                  <div className="text-[0.86rem] text-[#999587]">Permanent attribute gain</div>
                </div>
              </div>
            )}
          </div>

          {status === 'completed' && qs?.completedAt && (
            <div className="mt-4 p-3.5 border border-[#9fb07a]/35 bg-[#9fb07a]/[0.07] text-[0.95rem] text-[#c9d2b6]">
              Confirmed at the Shrine of First Light on {fmtDate(qs.completedAt)}. Rewards were granted exactly once.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------- Inventory ------------------------------- */
function InventoryTab() {
  const inventory = useGameStore((s) => s.inventory);
  const equipItem = useGameStore((s) => s.equipItem);
  const unequipSlot = useGameStore((s) => s.unequipSlot);
  const owned = useMemo(() => Object.values(ITEMS).filter((i) => inventory[i.id]?.owned && !i.hiddenInInventory), [inventory]);
  const [selectedId, setSelectedId] = useState<string>(owned[0]?.id ?? 'great-helm');
  const selected = ITEMS[selectedId] ?? owned[0];
  const inv = inventory[selected.id];

  return (
    <div className="anim-fade-up">
      <div className="eyebrow !text-[0.56rem]">Pack of the Wanderer</div>
      <h2 className="font-display text-[1.75rem] font-bold tracking-[0.08em] uppercase gold-text leading-tight mt-0.5">Inventory</h2>
      <p className="text-[0.98rem] text-[#a9a295] mt-1">Equipment you carry is worn on the character model — toggle any piece to see it appear or vanish.</p>
      <div className="hairline my-5" />

      <div className="grid lg:grid-cols-[1.05fr_0.95fr] gap-6">
        <div className="grid sm:grid-cols-2 gap-2.5 content-start">
          {owned.map((item) => {
            const st = inventory[item.id];
            const sel = selected.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`inv-item-${item.id}`}
                onClick={() => setSelectedId(item.id)}
                className={`item-card text-left p-3 border flex items-center gap-3 ${st?.equipped ? 'equipped' : ''} ${sel ? 'ring-1 ring-[#e9c47f]/70' : 'border-white/[0.08] bg-white/[0.02]'}`}
              >
                <span className="w-10 h-10 shrink-0 flex items-center justify-center border bg-[#0b0d11]" style={{ borderColor: `${ITEM_RARITY_COLOR[item.rarity]}66`, color: ITEM_RARITY_COLOR[item.rarity] }}>
                  <Icon name={item.icon} size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[0.72rem] font-bold tracking-[0.04em] leading-tight truncate" style={{ color: ITEM_RARITY_COLOR[item.rarity] }}>{item.name}</span>
                  <span className="block text-[0.82rem] text-[#999587] capitalize">{item.rarity} · {item.slot}</span>
                </span>
                {st?.equipped && <span className="chip !text-[0.5rem] !px-1.5 !py-0.5 !border-[#e9c47f]/60 !text-[#f3d698]">On</span>}
              </button>
            );
          })}
        </div>

        <div className="p-5 border border-[#d6ab60]/25 bg-gradient-to-b from-[#d6ab60]/[0.07] to-transparent self-start" data-testid="inv-detail">
          <div className="flex items-start gap-4">
            <span className="w-14 h-14 shrink-0 flex items-center justify-center border bg-[#0b0d11]" style={{ borderColor: `${ITEM_RARITY_COLOR[selected.rarity]}88`, color: ITEM_RARITY_COLOR[selected.rarity] }}>
              <Icon name={selected.icon} size={28} />
            </span>
            <div className="min-w-0">
              <div className="font-display text-[1.05rem] font-bold tracking-[0.05em] leading-tight" style={{ color: ITEM_RARITY_COLOR[selected.rarity] }}>{selected.name}</div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.84rem] text-[#a29b8d]">
                <span className="chip !text-[0.5rem] !py-0.5 capitalize" style={{ color: ITEM_RARITY_COLOR[selected.rarity], borderColor: `${ITEM_RARITY_COLOR[selected.rarity]}55` }}>{selected.rarity}</span>
                <span className="capitalize">{selected.slot}</span>
                {inv?.equipped && <span className="text-[#e9c47f]">· Equipped</span>}
              </div>
            </div>
          </div>
          <p className="mt-4 text-[1.02rem] leading-relaxed text-[#d0c7b7]">{selected.description}</p>
          {selected.lore && <p className="mt-3 font-body italic text-[1rem] leading-snug text-[#a9a08f]">{selected.lore}</p>}

          <div className="mt-5 pt-4 border-t border-[#d6ab60]/15 flex items-center justify-between gap-3">
            {selected.slot === 'relic' ? (
              <span className="text-[0.9rem] text-[#9f988b]">A keepsake of Aetherion — kept safe in your pack.</span>
            ) : inv?.equipped ? (
              <button type="button" data-testid="btn-unequip" className="btn-ghost" onClick={() => { unequipSlot(selected.slot); audio.sfx('ui'); }}>
                Unequip {selected.slot === 'title' ? 'Title' : 'Item'}
              </button>
            ) : (
              <button type="button" data-testid="btn-equip" className="btn-gold" onClick={() => { equipItem(selected.id); audio.sfx('ui'); }}>
                Equip
              </button>
            )}
            {selected.slot === 'weapon' && <span className="text-[0.84rem] text-[#98917f]">Shown slung across the back</span>}
            {selected.slot === 'ring' && <span className="text-[0.84rem] text-[#98917f]">A living ember glows on the hand</span>}
            {selected.slot === 'title' && <span className="text-[0.84rem] text-[#98917f]">Shown beneath your name</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- Calling -------------------------------- */
function SkillsTab() {
  const character = useGameStore((s) => s.character);
  const cls = CLASSES[character.classId];
  const attr = ATTRIBUTE_META[cls.attribute];
  const passives: Record<ClassIdKey, { name: string; text: string }[]> = {
    warrior: [
      { name: 'Iron Vow', text: 'Strength is your favoured attribute; deeds of endurance temper it further.' },
      { name: 'Warden’s Stride', text: 'You recover stamina a little sooner after a long sprint.' },
    ],
    scholar: [
      { name: 'Embered Archive', text: 'Intelligence is your favoured attribute; the shrine’s lore reads clearly to you.' },
      { name: 'Patient Study', text: 'You notice what others overlook in ruined inscriptions.' },
    ],
    ranger: [
      { name: 'Grey March', text: 'Dexterity is your favoured attribute; the pilgrim path feels shorter than it looks.' },
      { name: 'Light Step', text: 'Your step falls quietly on grass and stone alike.' },
    ],
    guardian: [
      { name: 'Broken Gate', text: 'Endurance is your favoured attribute; every level grants a little more health.' },
      { name: 'Stand Again', text: 'Rest at a warden’s fire restores you completely.' },
    ],
    seeker: [
      { name: 'Unseen Flame', text: 'Wisdom is your favoured attribute; the first ember burns brighter for you.' },
      { name: 'Better Questions', text: 'The shrine’s silence is still an answer you can read.' },
    ],
  };
  const list = passives[cls.attribute === 'strength' ? 'warrior' : cls.attribute === 'intelligence' ? 'scholar' : cls.attribute === 'dexterity' ? 'ranger' : cls.attribute === 'endurance' ? 'guardian' : 'seeker'];
  const locked = [
    { name: 'Weapon Arts', text: 'Blade forms and timed strikes.' },
    { name: 'Ember Invocations', text: 'Ward-flame and light-bending prayers.' },
    { name: 'Covenant Paths', text: 'Specialisations sworn to Aetherion’s fallen orders.' },
  ];

  return (
    <div className="anim-fade-up">
      <div className="eyebrow !text-[0.56rem]">Calling &amp; Disciplines</div>
      <h2 className="font-display text-[1.75rem] font-bold tracking-[0.08em] uppercase gold-text leading-tight mt-0.5">{cls.name}</h2>
      <div className="font-body italic text-[1.08rem] text-[#cdb98f]">{cls.title}</div>
      <div className="hairline my-5" />

      <div className="grid lg:grid-cols-2 gap-6">
        <div>
          <p className="text-[1.04rem] leading-relaxed text-[#d0c7b7]">{cls.blurb}</p>
          <div className="mt-3 p-3.5 border-l-2 border-[#d6ab60]/55 bg-[#d6ab60]/[0.05] font-body italic text-[1.05rem] text-[#cfc3ac]">{cls.creed}</div>
          <div className="mt-4 flex items-center gap-3 p-3.5 border border-white/[0.07] bg-white/[0.02]">
            <span className="w-9 h-9 flex items-center justify-center border border-[#d6ab60]/40 text-[#f0cd8b] bg-[#0c0e12]"><Icon name="star" size={17} /></span>
            <div>
              <div className="font-display text-[0.62rem] tracking-[0.18em] uppercase text-[#a9a08d]">Favoured Attribute</div>
              <div className="font-display text-[0.9rem] font-bold text-[#f3e2c1]">{attr.label} · {character.attributes[cls.attribute]}</div>
              <div className="text-[0.88rem] text-[#999587]">{attr.blurb}</div>
            </div>
          </div>
        </div>

        <div>
          <div className="eyebrow !text-[0.56rem] mb-3">Passive Gifts</div>
          <div className="space-y-2.5">
            {list.map((p) => (
              <div key={p.name} className="p-3.5 border border-[#d6ab60]/25 bg-white/[0.02]">
                <div className="font-display text-[0.74rem] font-bold tracking-[0.1em] uppercase text-[#f0dcb6]">{p.name}</div>
                <div className="text-[0.96rem] leading-snug text-[#bdb5a6] mt-1">{p.text}</div>
              </div>
            ))}
          </div>
          <div className="eyebrow !text-[0.56rem] mt-5 mb-3">Beyond Phase 1</div>
          <div className="space-y-2">
            {locked.map((l) => (
              <div key={l.name} className="flex items-center gap-3 p-3 border border-dashed border-white/10 opacity-65">
                <Icon name="lock" size={15} className="text-[#8f8a7e] shrink-0" />
                <div>
                  <div className="font-display text-[0.66rem] font-bold tracking-[0.12em] uppercase text-[#b7af9f]">{l.name}</div>
                  <div className="text-[0.9rem] text-[#8f8b81]">{l.text}</div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[0.9rem] text-[#8a867c]">Phase 1 focuses on the Awakening District, The First Ember and the character foundation. Combat arts, skill trees and covenants belong to later phases.</p>
        </div>
      </div>
    </div>
  );
}
type ClassIdKey = 'warrior' | 'scholar' | 'ranger' | 'guardian' | 'seeker';

/* ----------------------------------- Map ---------------------------------- */
function WorldMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const quests = useGameStore((s) => s.quests);
  const qs = quests[FIRST_EMBER_QUEST.id];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const W = 560;
    const H = 420;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    let raf = 0;
    const X = (x: number) => ((x - MINIMAP_BOUNDS.minX) / (MINIMAP_BOUNDS.maxX - MINIMAP_BOUNDS.minX)) * W;
    const Z = (z: number) => ((z - MINIMAP_BOUNDS.minZ) / (MINIMAP_BOUNDS.maxZ - MINIMAP_BOUNDS.minZ)) * H;
    const sx = W / (MINIMAP_BOUNDS.maxX - MINIMAP_BOUNDS.minX);
    const sz = H / (MINIMAP_BOUNDS.maxZ - MINIMAP_BOUNDS.minZ);

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bg = ctx.createRadialGradient(W / 2, H * 0.45, 20, W / 2, H / 2, W * 0.7);
      bg.addColorStop(0, '#1d2128');
      bg.addColorStop(1, '#0a0c10');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // grid
      ctx.strokeStyle = 'rgba(214, 171, 96, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = -60; gx <= 60; gx += 10) {
        ctx.beginPath(); ctx.moveTo(X(gx), 0); ctx.lineTo(X(gx), H); ctx.stroke();
      }
      for (let gz = -50; gz <= 50; gz += 10) {
        ctx.beginPath(); ctx.moveTo(0, Z(gz)); ctx.lineTo(W, Z(gz)); ctx.stroke();
      }

      // plateau
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      ctx.beginPath();
      ctx.ellipse(X(0), Z(-6), 58 * sx, 54 * sz, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(78, 72, 52, 0.45)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(214, 171, 96, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      // contours
      for (let r = 1; r <= 2; r++) {
        ctx.beginPath();
        ctx.ellipse(X(0), Z(-6), 58 * sx * (1 - r * 0.2), 54 * sz * (1 - r * 0.2), 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(214, 171, 96, 0.09)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();

      // graveyard
      ctx.beginPath();
      ctx.ellipse(X(GRAVEYARD.x), Z(GRAVEYARD.z), GRAVEYARD.radius * sx, GRAVEYARD.radius * sz, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(88, 100, 116, 0.28)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(160, 178, 198, 0.5)';
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // path
      ctx.beginPath();
      for (let z = 49; z >= -8; z -= 1.2) {
        const x = pathX(z);
        if (z === 49) ctx.moveTo(X(x), Z(z)); else ctx.lineTo(X(x), Z(z));
      }
      ctx.strokeStyle = 'rgba(214, 178, 112, 0.55)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 236, 196, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 7]);
      ctx.stroke();
      ctx.setLineDash([]);

      // chapel
      ctx.beginPath();
      ctx.moveTo(X(-7.8), Z(-8)); ctx.lineTo(X(7.8), Z(-8)); ctx.lineTo(X(7.8), Z(-37));
      ctx.arc(X(0), Z(-37), 7.8 * sx, 0, Math.PI, false);
      ctx.closePath();
      ctx.fillStyle = 'rgba(128, 130, 136, 0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(240, 214, 164, 0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // markers
      const mark = (x: number, z: number, label: string, sub: string, color: string, align: CanvasTextAlign = 'left', dx = 12, dy = -8) => {
        ctx.font = '600 11px Cinzel, serif';
        ctx.textAlign = align;
        ctx.fillStyle = color;
        ctx.shadowColor = 'rgba(0,0,0,0.95)';
        ctx.shadowBlur = 6;
        ctx.fillText(label.toUpperCase(), X(x) + dx, Z(z) + dy);
        ctx.font = 'italic 12px "Cormorant Garamond", serif';
        ctx.fillStyle = 'rgba(214, 208, 194, 0.8)';
        ctx.fillText(sub, X(x) + dx, Z(z) + dy + 14);
        ctx.shadowBlur = 0;
      };
      mark(SHRINE.x, SHRINE.z, 'Shrine of First Light', 'Chapel apse · quest giver', '#f5d38f', 'left', 14, -10);

      for (const b of BRAZIERS) {
        const lit = !!qs?.objectives[`brazier-${b.id}`];
        ctx.beginPath();
        ctx.arc(X(b.x), Z(b.z), 5, 0, Math.PI * 2);
        ctx.fillStyle = lit ? '#ffc06e' : '#9a9da2';
        ctx.fill();
        ctx.strokeStyle = '#08090c';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // labels
      const label = (x: number, y: number, text: string, color: string, size = 11, italic = false) => {
        ctx.font = `${italic ? 'italic ' : '600 '}${size}px ${italic ? '"Cormorant Garamond", serif' : 'Cinzel, serif'}`;
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(0,0,0,0.95)';
        ctx.shadowBlur = 5;
        ctx.fillText(text, x, y);
        ctx.shadowBlur = 0;
      };
      label(X(-18), Z(26), 'Pilgrims’ Approach', 'rgba(226, 214, 190, 0.85)', 11);
      label(X(0), Z(20), 'Spawn', 'rgba(190, 182, 164, 0.65)', 9);
      label(X(0), Z(-21), 'Chapel of First Light', 'rgba(240, 224, 192, 0.9)', 11);
      label(X(GRAVEYARD.x), Z(GRAVEYARD.z + 13), 'Ashen Graveyard', 'rgba(170, 188, 208, 0.85)', 10);
      label(X(-36), Z(2), 'Weeping Sentinel', 'rgba(210, 202, 186, 0.75)', 9);
      label(X(0), Z(-43), 'Cliff edge → Aetherion valley & the Aurelian Crown', 'rgba(226, 190, 120, 0.75)', 11, true);
      label(X(CHECKPOINT.x + 4), Z(CHECKPOINT.z - 2), 'Warden’s Rest', 'rgba(190, 208, 230, 0.9)', 9);
      label(X(26), Z(-34), 'Distant ruin', 'rgba(180, 176, 166, 0.55)', 9);

      // player
      const p = runtime.player;
      const x = X(Math.max(MINIMAP_BOUNDS.minX, Math.min(MINIMAP_BOUNDS.maxX, p.pos.x)));
      const z = Z(Math.max(MINIMAP_BOUNDS.minZ, Math.min(MINIMAP_BOUNDS.maxZ, p.pos.z)));
      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(-p.yaw + Math.PI);
      ctx.beginPath();
      ctx.moveTo(0, -11); ctx.lineTo(7.5, 8.5); ctx.lineTo(0, 4.5); ctx.lineTo(-7.5, 8.5); ctx.closePath();
      ctx.fillStyle = '#fff3d6';
      ctx.shadowColor = 'rgba(255, 214, 140, 0.95)';
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.strokeStyle = 'rgba(70, 46, 12, 0.9)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
      // player pulse ring
      const pulse = (performance.now() / 1000) % 1.6;
      ctx.beginPath();
      ctx.arc(x, z, 6 + pulse * 14, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 226, 170, ${0.5 * (1 - pulse / 1.6)})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // frame
      ctx.strokeStyle = 'rgba(214, 171, 96, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [qs?.objectives]);

  return <canvas ref={canvasRef} style={{ width: '100%', maxWidth: 560, aspectRatio: '560 / 420' }} className="block mx-auto" data-testid="world-map" />;
}

function MapTab() {
  return (
    <div className="anim-fade-up">
      <div className="eyebrow !text-[0.56rem]">Awakening District · Plateau Map</div>
      <h2 className="font-display text-[1.75rem] font-bold tracking-[0.08em] uppercase gold-text leading-tight mt-0.5">Map</h2>
      <div className="hairline my-4" />
      <WorldMap />
      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[0.9rem] text-[#b7ae9d]">
        <span className="flex items-center gap-2"><span className="inline-block w-2.5 h-2.5 rounded-full bg-[#fff3d6]" /> You</span>
        <span className="flex items-center gap-2"><span className="inline-block w-2.5 h-2.5 rounded-full bg-[#ffc06e]" /> Lit brazier</span>
        <span className="flex items-center gap-2"><span className="inline-block w-2.5 h-2.5 rounded-full bg-[#9a9da2]" /> Cold brazier</span>
        <span className="flex items-center gap-2"><span className="inline-block w-2.5 h-2.5 rotate-45 bg-[#f5d38f]" /> Shrine of First Light</span>
      </div>
    </div>
  );
}

/* ------------------------------ Achievements ------------------------------ */
function AchievementsTab() {
  const achievements = useGameStore((s) => s.achievements);
  const count = ACHIEVEMENTS.filter((a) => achievements[a.id]).length;
  return (
    <div className="anim-fade-up">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="eyebrow !text-[0.56rem]">Deeds Remembered</div>
          <h2 className="font-display text-[1.75rem] font-bold tracking-[0.08em] uppercase gold-text leading-tight mt-0.5">Achievements</h2>
        </div>
        <div className="text-right text-[0.95rem] text-[#c2b8a5]"><span className="font-display text-[1.5rem] font-bold gold-text">{count}</span> / {ACHIEVEMENTS.length} unlocked</div>
      </div>
      <div className="hairline my-5" />
      <div className="grid sm:grid-cols-2 gap-2.5">
        {ACHIEVEMENTS.map((a) => {
          const at = achievements[a.id];
          return (
            <div key={a.id} className={`flex items-start gap-3.5 p-3.5 border ${at ? 'border-[#d6ab60]/45 bg-gradient-to-r from-[#d6ab60]/[0.1] to-transparent' : 'border-white/[0.06] bg-white/[0.015]'}`}>
              <span className={`w-11 h-11 shrink-0 flex items-center justify-center border ${at ? 'border-[#e2b669]/60 text-[#f3d18b] bg-[#0c0e12]' : 'border-white/10 text-[#66686a] bg-[#0c0e12]'}`}>
                <Icon name={at ? a.icon : 'lock'} size={21} />
              </span>
              <div className="min-w-0">
                <div className={`font-display text-[0.78rem] font-bold tracking-[0.08em] uppercase ${at ? 'text-[#f5e4c2]' : 'text-[#8f8c84]'}`}>{a.title}</div>
                <div className="mt-0.5 text-[0.96rem] leading-snug text-[#aaa394]">{a.description}</div>
                {at && <div className="mt-1 text-[0.82rem] text-[#b99e6c] font-display tracking-[0.08em] uppercase">Unlocked · {fmtDate(at)}</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------------------------- Save ---------------------------------- */
function SaveTab({ onExitTitle }: { onExitTitle: () => void }) {
  const lastSavedAt = useGameStore((s) => s.lastSavedAt);
  const stats = useGameStore((s) => s.stats);
  const character = useGameStore((s) => s.character);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSave = async () => {
    setBusy(true);
    const t = await saveNow('manual');
    setBusy(false);
    setMsg(t ? { tone: 'ok', text: 'Journey saved to this browser (IndexedDB, with a localStorage safety copy).' } : { tone: 'err', text: 'Saving failed or the game is not ready yet.' });
  };

  const handleFile = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const res = parseImportedSave(text);
    if (!res.ok) {
      setMsg({ tone: 'err', text: `Import rejected: ${res.error}` });
      return;
    }
    useGameStore.getState().replacePersisted(res.data);
    audio.applyVolumes(res.data.settings);
    const t = await saveNow('manual');
    setMsg({
      tone: 'ok',
      text: t
        ? `Save imported — ${res.data.character.name}, Level ${res.data.character.level}.${res.warnings.length ? ' ' + res.warnings.join(' ') : ''}`
        : 'Save imported, but writing it to storage failed.',
    });
  };

  return (
    <div className="anim-fade-up">
      <div className="eyebrow !text-[0.56rem]">Persistence</div>
      <h2 className="font-display text-[1.75rem] font-bold tracking-[0.08em] uppercase gold-text leading-tight mt-0.5">Save &amp; Exit</h2>
      <div className="hairline my-5" />

      <div className="grid sm:grid-cols-3 gap-2.5 mb-5">
        <div className="p-3.5 border border-white/[0.07] bg-white/[0.02]">
          <div className="font-display text-[0.52rem] tracking-[0.2em] uppercase text-[#a9a08d]">Last Saved</div>
          <div className="font-display text-[0.86rem] font-bold text-[#f0e2c6] mt-1">{lastSavedAt ? fmtDate(lastSavedAt) : 'Not saved yet'}</div>
        </div>
        <div className="p-3.5 border border-white/[0.07] bg-white/[0.02]">
          <div className="font-display text-[0.52rem] tracking-[0.2em] uppercase text-[#a9a08d]">Wanderer</div>
          <div className="font-display text-[0.86rem] font-bold text-[#f0e2c6] mt-1">{character.name} · Level {character.level}</div>
        </div>
        <div className="p-3.5 border border-white/[0.07] bg-white/[0.02]">
          <div className="font-display text-[0.52rem] tracking-[0.2em] uppercase text-[#a9a08d]">Play Time</div>
          <div className="font-display text-[0.86rem] font-bold text-[#f0e2c6] mt-1">{fmtPlay(stats.playSeconds)} · {stats.savesMade} saves</div>
        </div>
      </div>

      <p className="text-[1rem] leading-relaxed text-[#c3bbab]">
        Your journey is stored locally in this browser through IndexedDB, with a localStorage safety copy. Progress autosaves after quest steps, rests,
        setting changes and every few seconds of play. Export a JSON file to back it up or move it to another browser.
      </p>

      {msg && (
        <div className={`mt-4 p-3.5 border text-[0.98rem] ${msg.tone === 'ok' ? 'border-[#9fb07a]/45 bg-[#9fb07a]/[0.08] text-[#d2dcbc]' : 'border-[#a83a34]/50 bg-[#a83a34]/[0.1] text-[#f0c5bb]'}`} data-testid="save-msg">
          {msg.text}
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" data-testid="btn-save-now" className="btn-gold" onClick={handleSave} disabled={busy}>
          <Icon name="save" size={15} /> {busy ? 'Saving…' : 'Save Now'}
        </button>
        <button type="button" data-testid="btn-export" className="btn-ghost" onClick={() => { downloadSave(); audio.sfx('ui'); setMsg({ tone: 'ok', text: 'Save file exported as JSON.' }); }}>
          Export Save
        </button>
        <button type="button" data-testid="btn-import" className="btn-ghost" onClick={() => fileRef.current?.click()}>
          Import Save
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          data-testid="import-file"
          onChange={(e) => {
            void handleFile(e.target.files?.[0] ?? null);
            e.target.value = '';
          }}
        />
      </div>

      <div className="hairline my-6" />

      <div className="grid sm:grid-cols-2 gap-3">
        <button type="button" data-testid="btn-exit-title" className="btn-ghost" onClick={onExitTitle}>
          Save &amp; Return to Title
        </button>
        <button
          type="button"
          className="btn-ghost danger"
          onClick={() => {
            void wipeSave();
            setMsg({ tone: 'err', text: 'Local save erased. Use “Return to Title” to begin a new journey.' });
          }}
        >
          Delete Local Save
        </button>
      </div>
      <p className="mt-2.5 text-[0.88rem] text-[#8a867c]">Deleting the local save does not change the character currently in memory; it removes what will be loaded next time.</p>
    </div>
  );
}

/* ------------------------------- Pause menu ------------------------------- */
export default function PauseMenu() {
  const paused = useUiStore((s) => s.paused);
  const pauseTab = useUiStore((s) => s.pauseTab);
  const setPauseTab = useUiStore((s) => s.setPauseTab);
  const closePause = useUiStore((s) => s.closePause);
  const setScreen = useUiStore((s) => s.setScreen);

  if (!paused) return null;

  const resume = () => {
    closePause();
    audio.sfx('close');
    runtime.requestPointerLock?.();
  };

  const exitToTitle = async () => {
    await saveNow('manual');
    audio.sfx('close');
    closePause();
    runtime.camera.mode = 'follow';
    setScreen('title');
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04050899] backdrop-blur-[3px] p-3 sm:p-6 anim-fade-in" data-testid="pause-menu">
      <div className="panel corner-ornament w-full max-w-[1180px] h-[min(800px,93vh)] flex flex-col overflow-hidden">
        {/* header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#d6ab60]/20 bg-gradient-to-r from-[#d6ab60]/[0.08] via-transparent to-transparent">
          <div className="flex items-center gap-3.5">
            <span className="diamond" />
            <div>
              <div className="eyebrow !text-[0.52rem]">GetThere · Journey Paused</div>
              <div className="font-display text-[1.05rem] font-bold tracking-[0.16em] uppercase gold-text leading-tight">The Wanderer’s Ledger</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden md:inline text-[0.86rem] text-[#938e83]">Press <kbd className="font-display text-[0.56rem] px-1.5 py-0.5 border border-[#d6ab60]/35 text-[#e6cfa2]">Esc</kbd> to resume</span>
            <button type="button" data-testid="btn-resume" className="btn-gold !py-2.5 !px-6" onClick={resume}>
              <Icon name="play" size={13} filled /> Resume
            </button>
          </div>
        </div>

        {/* body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* tabs */}
          <nav className="md:w-[218px] shrink-0 border-b md:border-b-0 md:border-r border-[#d6ab60]/15 bg-[#090b0f]/50 py-3 flex md:flex-col overflow-x-auto md:overflow-visible">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`pause-tab-${t.id}`}
                className={`pause-tab shrink-0 ${pauseTab === t.id ? 'active' : ''}`}
                onClick={() => { setPauseTab(t.id); audio.sfx('ui'); }}
              >
                <span className="tab-glyph"><Icon name={t.glyph} size={16} /></span>
                {t.label}
              </button>
            ))}
          </nav>

          {/* content */}
          <div className="flex-1 min-h-0 overflow-y-auto thin-scroll px-5 py-6 sm:px-8">
            {pauseTab === 'character' && <CharacterTab />}
            {pauseTab === 'journal' && <JournalTab />}
            {pauseTab === 'inventory' && <InventoryTab />}
            {pauseTab === 'skills' && <SkillsTab />}
            {pauseTab === 'map' && <MapTab />}
            {pauseTab === 'achievements' && <AchievementsTab />}
            {pauseTab === 'settings' && (
              <div className="anim-fade-up max-w-[640px]">
                <div className="eyebrow !text-[0.56rem]">Options</div>
                <h2 className="font-display text-[1.75rem] font-bold tracking-[0.08em] uppercase gold-text leading-tight mt-0.5">Settings</h2>
                <div className="hairline my-5" />
                <SettingsFields />
              </div>
            )}
            {pauseTab === 'save' && <SaveTab onExitTitle={() => { void exitToTitle(); }} />}
          </div>
        </div>
      </div>
    </div>
  );
}
