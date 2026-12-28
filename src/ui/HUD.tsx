import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { useUiStore } from '../store/uiStore';
import { CLASSES, FIRST_EMBER_QUEST, ITEMS, QUESTS, REGION_NAME, REGION_SUBTITLE, xpToNext } from '../game/content';
import { BRAZIERS, CHECKPOINT, GRAVEYARD, MINIMAP_BOUNDS, SHRINE, describeLocation, pathX } from '../config/layout';
import { runtime, type InteractionPrompt } from '../character/runtime';
import Icon from './Icon';

const MAP_W = 190;
const MAP_H = 190;
const COMPASS_PX_PER_DEG = 3.2;

function norm360(deg: number) {
  return ((deg % 360) + 360) % 360;
}

function bearingTo(px: number, pz: number, tx: number, tz: number) {
  return norm360((Math.atan2(tx - px, -(tz - pz)) * 180) / Math.PI);
}

/** Draws the district minimap on a 2D canvas at ~10 Hz. */
function drawMinimap(canvas: HTMLCanvasElement, px: number, pz: number, yaw: number, showPlayer: boolean, lit: Record<string, boolean>, questDone: boolean, shrineActive: boolean) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = MAP_W * dpr;
  const h = MAP_H * dpr;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, MAP_W, MAP_H);

  const sx = MAP_W / (MINIMAP_BOUNDS.maxX - MINIMAP_BOUNDS.minX);
  const sz = MAP_H / (MINIMAP_BOUNDS.maxZ - MINIMAP_BOUNDS.minZ);
  const X = (x: number) => (x - MINIMAP_BOUNDS.minX) * sx;
  const Z = (z: number) => (z - MINIMAP_BOUNDS.minZ) * sz;

  // base
  const bg = ctx.createRadialGradient(MAP_W * 0.5, MAP_H * 0.45, 8, MAP_W * 0.5, MAP_H * 0.5, MAP_W * 0.72);
  bg.addColorStop(0, 'rgba(34, 38, 44, 0.94)');
  bg.addColorStop(1, 'rgba(11, 13, 17, 0.96)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, MAP_W, MAP_H);

  // faint grid
  ctx.strokeStyle = 'rgba(214, 171, 96, 0.055)';
  ctx.lineWidth = 1;
  for (let gx = -60; gx <= 60; gx += 20) {
    ctx.beginPath();
    ctx.moveTo(X(gx), 0);
    ctx.lineTo(X(gx), MAP_H);
    ctx.stroke();
  }
  for (let gz = -50; gz <= 50; gz += 20) {
    ctx.beginPath();
    ctx.moveTo(0, Z(gz));
    ctx.lineTo(MAP_W, Z(gz));
    ctx.stroke();
  }

  // plateau edge (ellipse, clipped)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, MAP_W, MAP_H);
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(X(0), Z(-6), 58 * sx, 54 * sz, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(58, 56, 44, 0.42)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(214, 171, 96, 0.3)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // graveyard
  ctx.beginPath();
  ctx.ellipse(X(GRAVEYARD.x), Z(GRAVEYARD.z), GRAVEYARD.radius * sx, GRAVEYARD.radius * sz, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(74, 82, 92, 0.25)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(150, 160, 172, 0.35)';
  ctx.setLineDash([2, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  // pilgrim path
  ctx.beginPath();
  for (let z = 49; z >= -8; z -= 1.5) {
    const x = pathX(z);
    if (z === 49) ctx.moveTo(X(x), Z(z));
    else ctx.lineTo(X(x), Z(z));
  }
  ctx.strokeStyle = 'rgba(196, 166, 112, 0.5)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232, 205, 154, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([2, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // chapel footprint
  ctx.fillStyle = 'rgba(122, 124, 128, 0.6)';
  ctx.strokeStyle = 'rgba(232, 205, 154, 0.75)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(X(-7.8), Z(-8));
  ctx.lineTo(X(7.8), Z(-8));
  ctx.lineTo(X(7.8), Z(-37));
  ctx.arc(X(0), Z(-37), 7.8 * sx, 0, Math.PI, false);
  ctx.lineTo(X(-7.8), Z(-8));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // nave inner glow if active
  ctx.fillStyle = shrineActive ? 'rgba(226, 178, 96, 0.2)' : 'rgba(10, 12, 16, 0.55)';
  ctx.fillRect(X(-4.6), Z(-31), 9.2 * sx, 23 * sz);

  // braziers
  for (const b of BRAZIERS) {
    const x = X(b.x);
    const z = Z(b.z);
    const isLit = !!lit[b.id];
    if (isLit) {
      const gr = ctx.createRadialGradient(x, z, 0, x, z, 11);
      gr.addColorStop(0, 'rgba(255, 170, 70, 0.75)');
      gr.addColorStop(1, 'rgba(255, 140, 40, 0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x, z, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(x, z, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = isLit ? '#ffbe6a' : 'rgba(160, 164, 170, 0.75)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 9, 12, 0.9)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // shrine
  {
    const x = X(SHRINE.x);
    const z = Z(SHRINE.z);
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(Math.PI / 4);
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 420);
    ctx.fillStyle = questDone ? '#ffe8b8' : `rgba(244, 206, 130, ${0.55 + pulse * 0.45})`;
    ctx.shadowColor = 'rgba(255, 196, 100, 0.9)';
    ctx.shadowBlur = 10;
    ctx.fillRect(-4.6, -4.6, 9.2, 9.2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255, 232, 190, 0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, z, 9, 0, Math.PI * 2);
    ctx.stroke();
  }

  // rest site
  {
    const x = X(CHECKPOINT.x);
    const z = Z(CHECKPOINT.z);
    ctx.beginPath();
    ctx.arc(x, z, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(120, 150, 190, 0.25)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(160, 190, 225, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, z, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd08a';
    ctx.fill();
  }

  // player arrow
  if (showPlayer) {
    const x = X(Math.max(MINIMAP_BOUNDS.minX, Math.min(MINIMAP_BOUNDS.maxX, px)));
    const z = Z(Math.max(MINIMAP_BOUNDS.minZ, Math.min(MINIMAP_BOUNDS.maxZ, pz)));
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(-yaw + Math.PI);
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(5.2, 6);
    ctx.lineTo(0, 3.2);
    ctx.lineTo(-5.2, 6);
    ctx.closePath();
    ctx.fillStyle = '#fff3d6';
    ctx.shadowColor = 'rgba(255, 214, 140, 0.95)';
    ctx.shadowBlur = 9;
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 46, 12, 0.9)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // frame ticks & N
  ctx.strokeStyle = 'rgba(214, 171, 96, 0.35)';
  ctx.lineWidth = 1;
  const c = 8;
  const corners: [number, number, number, number][] = [
    [0, 0, 1, 1],
    [MAP_W, 0, -1, 1],
    [0, MAP_H, 1, -1],
    [MAP_W, MAP_H, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * c, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * c);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(232, 205, 154, 0.8)';
  ctx.font = '600 9px Cinzel, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', MAP_W / 2, 12);
}

export default function HUD() {
  const character = useGameStore((s) => s.character);
  const quests = useGameStore((s) => s.quests);
  const inventory = useGameStore((s) => s.inventory);
  const showHud = useGameStore((s) => s.settings.showHud);
  const flags = useGameStore((s) => s.flags);
  const screen = useUiStore((s) => s.screen);
  const toasts = useUiStore((s) => s.toasts);
  const dismissToast = useUiStore((s) => s.dismissToast);
  const saveIndicator = useUiStore((s) => s.saveIndicator);
  const cinematic = useUiStore((s) => s.cinematic);

  const [prompt, setPrompt] = useState<InteractionPrompt | null>(null);
  const [stamina, setStamina] = useState(100);
  const [location, setLocation] = useState('Awakening District');
  const [banner, setBanner] = useState(false);
  const [showHelp, setShowHelp] = useState(true);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const compassRef = useRef<HTMLDivElement>(null);
  const lastMap = useRef(0);
  const lastUi = useRef(0);

  const cls = CLASSES[character.classId];
  const qs = quests[FIRST_EMBER_QUEST.id];
  const def = QUESTS[FIRST_EMBER_QUEST.id];
  const xpMax = xpToNext(character.level);
  const titleItem = Object.values(ITEMS).find((i) => i.slot === 'title' && inventory[i.id]?.equipped);
  const litMap: Record<string, boolean> = {
    court: !!qs?.objectives['brazier-court'],
    west: !!qs?.objectives['brazier-west'],
    east: !!qs?.objectives['brazier-east'],
  };
  const litCount = Object.values(litMap).filter(Boolean).length;
  const allLit = litCount === 3;
  const questDone = qs?.status === 'completed';

  // poll runtime state at ~12 Hz (prompt, stamina, location, compass, minimap)
  useEffect(() => {
    let raf = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (t - lastUi.current > 70) {
        lastUi.current = t;
        const p = runtime.player;
        setPrompt(runtime.prompt);
        setStamina(p.stamina);
        setLocation(describeLocation(p.pos.x, p.pos.z));
        const yaw = runtime.camera.yaw;
        // heading of camera in world space (0° = north = -Z)
        const heading = norm360((Math.atan2(Math.sin(yaw), -Math.cos(yaw)) * 180) / Math.PI);
        if (compassRef.current) {
          const half = compassRef.current.parentElement ? compassRef.current.parentElement.clientWidth / 2 : 200;
          compassRef.current.style.transform = `translateX(${half - (heading / 360) * 360 * COMPASS_PX_PER_DEG}px)`;
        }
      }
      if (t - lastMap.current > 110) {
        lastMap.current = t;
        if (minimapRef.current) {
          const p = runtime.player;
          drawMinimap(minimapRef.current, p.pos.x, p.pos.z, p.yaw, screen === 'playing', litMap, questDone, qs?.status === 'active' || questDone);
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [screen, litMap.court, litMap.west, litMap.east, questDone, qs?.status]);

  // region banner when first entering the district
  useEffect(() => {
    if (screen === 'playing' && !flags.regionBannerSeen) {
      setBanner(true);
      useGameStore.setState((s) => ({ flags: { ...s.flags, regionBannerSeen: true } }));
      const tm = setTimeout(() => setBanner(false), 5600);
      return () => clearTimeout(tm);
    }
    return undefined;
  }, [screen, flags.regionBannerSeen]);

  useEffect(() => {
    if (screen !== 'playing') return undefined;
    const tm = setTimeout(() => setShowHelp(false), 14000);
    return () => clearTimeout(tm);
  }, [screen]);

  if (screen !== 'playing') return null;

  const questMarkerBearing = bearingTo(runtime.player.pos.x, runtime.player.pos.z, SHRINE.x, SHRINE.z);
  const activeMarkers: { bearing: number; tone: string; glyph: string }[] = [];
  if (qs?.status === 'active' && !questDone) {
    if (allLit) activeMarkers.push({ bearing: questMarkerBearing, tone: '#f5d38f', glyph: '◆' });
    else {
      activeMarkers.push({ bearing: questMarkerBearing, tone: '#cfc4ae', glyph: '◇' });
      for (const b of BRAZIERS) {
        if (!litMap[b.id]) activeMarkers.push({ bearing: bearingTo(runtime.player.pos.x, runtime.player.pos.z, b.x, b.z), tone: '#f0a95c', glyph: '✦' });
      }
    }
  }

  return (
    <div className="hud-root fixed inset-0 z-10 pointer-events-none select-none" data-testid="hud">
      {/* soft screen edge shade to keep HUD legible */}
      <div className="absolute inset-0 vignette-ui" />

      {/* ---------------- top-left: character card ---------------- */}
      <div className="absolute left-5 top-5 flex items-start gap-3 anim-fade-up" style={{ animationDelay: '0.25s' }}>
        <div className="relative w-[62px] h-[62px] shrink-0 flex items-center justify-center">
          <div className="absolute inset-0 rotate-45 border border-[#d6ab60]/60 bg-[#0d1015]/80 shadow-[0_0_22px_rgba(0,0,0,0.6)]" />
          <div className="absolute inset-[5px] rotate-45 border border-[#d6ab60]/25" />
          <span className="relative font-display text-[1.55rem] font-bold gold-text leading-none">{character.level}</span>
        </div>
        <div className="min-w-[230px]">
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-[0.98rem] font-bold tracking-[0.14em] text-[#f6ead2] ink-shadow uppercase">{character.name}</span>
            <span className="eyebrow !text-[0.52rem] !tracking-[0.2em] text-[#c8a76a]">{cls.name}</span>
          </div>
          <div className="text-[0.92rem] text-[#c6baa4] ink-shadow leading-tight -mt-0.5">
            {titleItem ? titleItem.name : cls.title}
          </div>
          <div className="mt-2 w-[250px] space-y-1.5">
            <div className="flex items-center gap-2">
              <Icon name="heart" size={13} className="text-[#d9776a] shrink-0" />
              <div className="bar-track flex-1 !h-[7px]">
                <div className="bar-fill bar-health" style={{ width: `${Math.max(0, Math.min(100, (character.health / Math.max(1, character.maxHealth)) * 100))}%` }} />
              </div>
              <span className="w-11 text-right font-display text-[0.58rem] tracking-wider text-[#d9c7ab] ink-shadow">{Math.round(character.health)}/{character.maxHealth}</span>
            </div>
            <div className="flex items-center gap-2">
              <Icon name="sparkle" size={13} className="text-[#d2c07c] shrink-0" />
              <div className="bar-track flex-1 !h-[5px]">
                <div className="bar-fill bar-stamina" style={{ width: `${Math.max(0, Math.min(100, stamina))}%` }} />
              </div>
              <span className="w-11 text-right font-display text-[0.58rem] tracking-wider text-[#cdbf9f] ink-shadow">{runtime.player.exhausted ? 'Winded' : 'Stamina'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------- top-center: compass ---------------- */}
      <div className="absolute left-1/2 -translate-x-1/2 top-5 w-[380px] hidden sm:block anim-fade-up" style={{ animationDelay: '0.35s' }}>
        <div className="relative h-[34px] overflow-hidden border-y border-[#d6ab60]/25 bg-gradient-to-b from-[#0a0c10]/70 to-[#0a0c10]/25"
          style={{ maskImage: 'linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent)', WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent)' }}>
          <div ref={compassRef} className="absolute top-0 left-0 h-full will-change-transform">
            {Array.from({ length: 24 }).map((_, i) => {
              const deg = i * 15;
              const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : null;
              return (
                <div key={i} className="absolute top-0 h-full flex flex-col items-center justify-center" style={{ left: deg * COMPASS_PX_PER_DEG, width: 30, marginLeft: -15 }}>
                  {label ? (
                    <span className={`font-display text-[0.72rem] font-bold tracking-[0.1em] ${label === 'N' ? 'text-[#f3d089]' : 'text-[#d6cec0]'}`}>{label}</span>
                  ) : (
                    <span className={`block w-px ${deg % 45 === 0 ? 'h-2.5 bg-[#d6ab60]/70' : 'h-1.5 bg-[#d6ab60]/35'}`} />
                  )}
                </div>
              );
            })}
            {/* wrap so the strip is continuous across 360° */}
            {Array.from({ length: 24 }).map((_, i) => {
              const deg = i * 15 + 360;
              const label = deg === 360 ? 'N' : deg === 450 ? 'E' : deg === 540 ? 'S' : deg === 630 ? 'W' : null;
              return (
                <div key={`b${i}`} className="absolute top-0 h-full flex flex-col items-center justify-center" style={{ left: deg * COMPASS_PX_PER_DEG, width: 30, marginLeft: -15 }}>
                  {label ? (
                    <span className={`font-display text-[0.72rem] font-bold tracking-[0.1em] ${label === 'N' ? 'text-[#f3d089]' : 'text-[#d6cec0]'}`}>{label}</span>
                  ) : (
                    <span className={`block w-px ${deg % 45 === 0 ? 'h-2.5 bg-[#d6ab60]/70' : 'h-1.5 bg-[#d6ab60]/35'}`} />
                  )}
                </div>
              );
            })}
          </div>
          {/* fixed centre caret */}
          <div className="absolute left-1/2 top-0 -translate-x-1/2 w-px h-full bg-gradient-to-b from-[#f5d38f] to-transparent opacity-80" />
          <div className="absolute left-1/2 top-0 -translate-x-1/2 w-0 h-0 border-x-[4px] border-x-transparent border-t-[5px] border-t-[#f5d38f]" />
          {/* quest markers, wrapped onto the strip */}
          {activeMarkers.map((m, i) => {
            const pos = ((m.bearing % 360) + 360) % 360;
            return [0, 360].map((off) => (
              <div key={`${i}-${off}`} className="absolute bottom-[-2px] -translate-x-1/2 text-[0.62rem] leading-none" style={{ left: (pos + off) * COMPASS_PX_PER_DEG, color: m.tone, textShadow: '0 0 6px rgba(0,0,0,0.9)' }}>
                {m.glyph}
              </div>
            ));
          })}
        </div>
        <div className="mt-1.5 flex items-center justify-center gap-2 text-[0.86rem] text-[#cfc6b5] ink-shadow">
          <span className="w-1 h-1 rounded-full bg-[#e2b669]" />
          <span className="font-body italic tracking-wide">{location}</span>
          <span className="w-1 h-1 rounded-full bg-[#e2b669]" />
        </div>
      </div>

      {/* ---------------- region banner ---------------- */}
      {banner && (
        <div className="absolute left-1/2 top-[21%] -translate-x-1/2 text-center region-banner">
          <div className="eyebrow !text-[0.62rem] !tracking-[0.42em] text-[#d8b878] ink-shadow mb-2">Aetherion · Chapter I</div>
          <div className="font-display text-[clamp(2rem,4.4vw,3.6rem)] font-bold uppercase gold-text leading-none whitespace-nowrap" style={{ letterSpacing: '0.28em' }}>
            {REGION_NAME}
          </div>
          <div className="mt-3 flex items-center justify-center gap-4">
            <span className="h-px w-16 bg-gradient-to-r from-transparent to-[#d6ab60]/70" />
            <span className="font-body italic text-[1.12rem] text-[#e3d8c4] ink-shadow">{REGION_SUBTITLE}</span>
            <span className="h-px w-16 bg-gradient-to-l from-transparent to-[#d6ab60]/70" />
          </div>
        </div>
      )}

      {/* ---------------- top-right: save indicator ---------------- */}
      <div className="absolute right-5 top-5 flex items-center gap-3 anim-fade-up" style={{ animationDelay: '0.3s' }}>
        <div className={`flex items-center gap-2 px-3 py-1.5 panel-soft text-[0.78rem] transition-opacity duration-500 ${saveIndicator === 'idle' ? 'opacity-55' : 'opacity-100'}`} data-testid="save-indicator">
          {saveIndicator === 'saving' ? (
            <>
              <span className="inline-block w-2 h-2 rounded-full bg-[#e2b669] animate-pulse" />
              <span className="font-display text-[0.56rem] tracking-[0.2em] uppercase text-[#e7d4b0]">Saving…</span>
            </>
          ) : (
            <>
              <Icon name="save" size={13} className={saveIndicator === 'saved' ? 'text-[#f3d089]' : 'text-[#a8a293]'} />
              <span className="font-display text-[0.56rem] tracking-[0.2em] uppercase text-[#cfc2a9]">{saveIndicator === 'saved' ? 'Progress Saved' : 'Autosave On'}</span>
            </>
          )}
        </div>
      </div>

      {/* ---------------- right column: quest tracker + minimap ---------------- */}
      <div className="absolute right-5 top-[66px] w-[270px] space-y-3 anim-fade-up" style={{ animationDelay: '0.45s' }}>
        <div className="panel-soft corner-ornament p-4">
          <div className="flex items-center justify-between">
            <span className="eyebrow !text-[0.54rem] !tracking-[0.26em]">{qs?.status === 'completed' ? 'Deed Confirmed' : qs?.status === 'active' ? 'Quest · In Progress' : 'Calling · Available'}</span>
            <Icon name={qs?.status === 'completed' ? 'laurel' : 'flame'} size={15} className="text-[#e2b669]" />
          </div>
          <div className="mt-1.5 font-display text-[0.98rem] font-bold tracking-[0.08em] text-[#f5e7ca] text-shadow-strong">{def.title}</div>
          <div className="hairline my-2.5" />
          {qs?.status === 'available' && (
            <div className="text-[0.98rem] leading-snug text-[#cbc2b0]">
              A cold shrine waits within the ruined chapel at the end of the pilgrim path. <span className="text-[#ecd4a2]">Seek the Shrine of First Light.</span>
            </div>
          )}
          {qs?.status === 'active' && (
            <ul className="space-y-1.5">
              {def.objectives.map((o) => {
                const done = !!qs.objectives[o.id];
                return (
                  <li key={o.id} className="flex items-start gap-2.5 py-0.5">
                    <span className={`quest-check mt-[3px] ${done ? 'done' : 'active'}`}>{done && <span>✓</span>}</span>
                    <span className={`text-[0.95rem] leading-[1.2] ${done ? 'text-[#8e8b81] line-through decoration-[#8e8b81]/60' : 'text-[#e5dccb]'}`}>{o.text}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {questDone && (
            <div>
              <div className="text-[0.98rem] leading-snug text-[#e8dcc4]">
                The three wards burn and the shrine remembers your name. <span className="text-[#f0cd8b]">Reward granted: +500 XP.</span>
              </div>
              <div className="mt-2.5 flex items-center gap-2 text-[0.86rem] text-[#a9a293]">
                <Icon name="check" size={13} className="text-[#e9c47f]" /> Confirmed at the Shrine of First Light
              </div>
            </div>
          )}
          {qs?.status === 'active' && (
            <div className="mt-3 pt-2.5 border-t border-[#d6ab60]/15 flex items-center gap-2 text-[0.86rem] text-[#b7ae9d]">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#f0a95c]" />
              {allLit ? 'All wards burn — return to the shrine' : `Warding braziers ${litCount} / 3`}
            </div>
          )}
        </div>

        <div className="panel-soft p-2 relative overflow-hidden corner-ornament">
          <canvas ref={minimapRef} style={{ width: MAP_W, height: MAP_H }} className="block" data-testid="minimap" />
          <div className="absolute left-2.5 bottom-2.5 px-1.5 py-0.5 bg-[#080a0d]/70 text-[0.62rem] font-display tracking-[0.18em] uppercase text-[#cdbb98]">Awakening District</div>
          <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5 text-[0.62rem] font-display tracking-[0.12em] uppercase text-[#b8ad96]">
            <span className="inline-block w-2 h-2 rotate-45 bg-[#f5d38f]" /> Shrine
          </div>
        </div>
      </div>

      {/* ---------------- toasts ---------------- */}
      <div className="absolute right-5 bottom-[252px] w-[286px] space-y-2 flex flex-col items-end">
        {toasts.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => dismissToast(t.id)}
            className={`toast pointer-events-auto text-left w-full panel-soft !bg-[#0b0d11]/90 px-4 py-3 border-l-2 ${t.tone === 'gold' ? 'border-l-[#e2b669]' : t.tone === 'xp' ? 'border-l-[#9fb07a]' : 'border-l-[#8a919c]'}`}
            data-testid="toast"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className={`font-display text-[0.72rem] font-bold tracking-[0.12em] uppercase ${t.tone === 'gold' ? 'text-[#f3d698]' : t.tone === 'xp' ? 'text-[#c4d79c]' : 'text-[#e4dccd]'}`}>{t.title}</div>
                {t.detail && <div className="mt-0.5 text-[0.92rem] leading-snug text-[#bdb6a7]">{t.detail}</div>}
              </div>
              <Icon name="close" size={12} className="mt-1 text-[#8f8a7e] shrink-0" />
            </div>
          </button>
        ))}
      </div>

      {/* ---------------- cinematic reward banner (quest accept/complete/level up) ---------------- */}
      {cinematic && cinematic.kind !== 'rest' && cinematic.kind !== 'opening' && (
        <div key={cinematic.id} className="absolute left-1/2 top-[18%] -translate-x-1/2 text-center region-banner w-[min(640px,86vw)]">
          {cinematic.kind === 'quest-accept' && (
            <>
              <div className="eyebrow !text-[0.6rem] !tracking-[0.4em] text-[#d8b878] ink-shadow">New Calling Accepted</div>
              <div className="mt-1.5 font-display text-[clamp(2rem,4vw,3.1rem)] font-bold uppercase gold-text leading-tight">{cinematic.title ?? 'The First Ember'}</div>
              <div className="mt-2 font-body italic text-[1.15rem] text-[#e8decc] ink-shadow">{cinematic.subtitle ?? 'The Shrine of First Light has heard you.'}</div>
            </>
          )}
          {cinematic.kind === 'quest-complete' && (
            <>
              <div className="eyebrow !text-[0.6rem] !tracking-[0.4em] text-[#d8b878] ink-shadow">Deed Confirmed</div>
              <div className="mt-1.5 font-display text-[clamp(2rem,4vw,3.1rem)] font-bold uppercase gold-text leading-tight">{cinematic.title ?? 'The First Ember'}</div>
              <div className="mt-2 font-body italic text-[1.15rem] text-[#f0e5d0] ink-shadow">{cinematic.subtitle}</div>
              {cinematic.lines && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  {cinematic.lines.map((l) => (
                    <span key={l} className="chip !text-[0.62rem] !py-1 !px-3">{l}</span>
                  ))}
                </div>
              )}
            </>
          )}
          {cinematic.kind === 'level-up' && (
            <>
              <div className="eyebrow !text-[0.6rem] !tracking-[0.4em] text-[#d8b878] ink-shadow">Ascendant</div>
              <div className="mt-1.5 font-display text-[clamp(2rem,4vw,3.1rem)] font-bold uppercase gold-text leading-tight">{cinematic.title ?? 'Level Up'}</div>
              <div className="mt-2 font-body italic text-[1.15rem] text-[#e8decc] ink-shadow">{cinematic.subtitle}</div>
            </>
          )}
        </div>
      )}

      {/* rest cinematic: small quiet notice under the compass */}
      {cinematic && cinematic.kind === 'rest' && (
        <div key={cinematic.id} className="absolute left-1/2 top-[16%] -translate-x-1/2 text-center anim-fade-in w-[min(520px,84vw)]">
          <div className="panel-soft corner-ornament px-7 py-4 inline-block">
            <div className="eyebrow !text-[0.55rem] mb-1">{cinematic.title ?? 'Warden’s Rest'}</div>
            <div className="font-body italic text-[1.12rem] text-[#eadfca]">{cinematic.subtitle ?? 'Strength returns to weary bones.'}</div>
          </div>
        </div>
      )}

      {/* ---------------- interaction prompt ---------------- */}
      {prompt && !cinematic && (
        <div className="absolute left-1/2 bottom-[104px] -translate-x-1/2 anim-fade-in" data-testid="prompt">
          <div className={`panel-soft flex items-center gap-3 pl-3 pr-5 py-2.5 ${prompt.enabled ? '' : 'opacity-70'}`}>
            {prompt.enabled && prompt.hint ? (
              <span className="prompt-key">{prompt.hint}</span>
            ) : (
              <span className="w-[34px] h-[34px] flex items-center justify-center border border-[#d6ab60]/30 text-[#b9a883]">
                <Icon name={prompt.kind === 'brazier' ? 'flame' : prompt.kind === 'shrine' ? 'arch' : 'moon'} size={16} />
              </span>
            )}
            <span className="font-display text-[0.8rem] tracking-[0.1em] text-[#f3e7cf] text-shadow-strong">{prompt.label}</span>
          </div>
        </div>
      )}

      {/* ---------------- bottom-left: control hints ---------------- */}
      <div className={`absolute left-5 bottom-5 transition-opacity duration-1000 ${showHelp ? 'opacity-100' : 'opacity-45'}`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.9rem] text-[#cfc6b4] ink-shadow">
          {[
            ['WASD', 'Move'],
            ['Shift', 'Sprint'],
            ['Space', 'Jump'],
            ['E', 'Interact'],
            ['Esc', 'Pause'],
          ].map(([k, v]) => (
            <span key={k} className="flex items-center gap-1.5">
              <kbd className="font-display text-[0.56rem] tracking-[0.12em] px-1.5 py-0.5 border border-[#d6ab60]/35 bg-[#0b0d11]/70 text-[#e6cfa2]">{k}</kbd>
              <span className="opacity-85">{v}</span>
            </span>
          ))}
        </div>
      </div>

      {/* ---------------- bottom-center: XP bar ---------------- */}
      <div className="absolute left-1/2 -translate-x-1/2 bottom-5 w-[min(440px,44vw)] hidden md:block">
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-display text-[0.6rem] font-bold tracking-[0.2em] uppercase text-[#ecd8b0] ink-shadow">Level {character.level} · {cls.name}</span>
          <span className="font-display text-[0.6rem] tracking-[0.14em] text-[#cfc0a3] ink-shadow">{character.xp} / {xpMax} XP</span>
        </div>
        <div className="bar-track !h-[6px] !bg-[#07090c]/85 !border-[#d6ab60]/30">
          <div className="bar-fill bar-xp" style={{ width: `${Math.max(2, Math.min(100, (character.xp / xpMax) * 100))}%` }} />
        </div>
      </div>

      {!showHud && null}
    </div>
  );
}
