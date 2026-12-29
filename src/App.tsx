/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Apple,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Flag,
  Heart,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GraphicsDock } from './components/GraphicsDock';
import { MountainGameEngine } from './game/engine';
import {
  DEFAULT_GRAPHICS_SETTINGS,
  GraphicsSettings,
  HudState,
  SUMMIT_ALTITUDE,
} from './game/types';

const INITIAL_HUD: HudState = {
  phase: 'menu',
  health: 100,
  maxHealth: 100,
  food: 100,
  maxFood: 100,
  grip: 100,
  maxGrip: 100,
  altitude: 0,
  summitAltitude: SUMMIT_ALTITUDE,
  score: 0,
  bestAltitude: 0,
  bestScore: 0,
  foodsCollected: 0,
  chestsOpened: 0,
  holdsGrabbed: 0,
  falls: 0,
  checkpointReached: 0,
  zoneName: 'سفح الجدار الصخري',
  muted: false,
  endless: false,
  isClimbingWall: false,
  inGreenHoldRange: false,
  interactPrompt: null,
  deathReason: null,
  toast: null,
  webglError: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MountainGameEngine | null>(null);

  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [graphics, setGraphics] = useState<GraphicsSettings>(DEFAULT_GRAPHICS_SETTINGS);
  const [dockOpen, setDockOpen] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const engine = new MountainGameEngine(mount, (state) => {
      setHud(state);
    });
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleGraphicsChange = (next: GraphicsSettings) => {
    setGraphics(next);
    engineRef.current?.applyGraphicsSettings(next);
  };

  const progressPct = Math.min(100, Math.round((hud.altitude / hud.summitAltitude) * 100));
  const healthLow = hud.health <= 30;
  const foodLow = hud.food <= 28;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#1b1512] text-[#faf3ea]" dir="rtl">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle WebGL Fallback Banner */}
      {hud.webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#1b1512]/95">
          <div className="max-w-md w-full rounded-2xl border border-amber-200/20 bg-[#261d18] p-6 text-center">
            <Mountain className="w-10 h-10 text-amber-400 mx-auto mb-3" />
            <h2 className="font-display text-xl font-bold text-amber-50 mb-2">
              تعذر تهيئة العرض ثلاثي الأبعاد
            </h2>
            <p className="text-sm text-amber-100/75">{hud.webglError}</p>
          </div>
        </div>
      )}

      {/* Minimal Top HUD (Active Gameplay / Paused) */}
      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <header
          className="fixed top-0 inset-x-0 z-20 px-4 py-3 flex items-center justify-between gap-4 pointer-events-none"
          style={{
            background:
              'linear-gradient(to bottom, rgba(22, 16, 13, 0.78) 0%, rgba(22, 16, 13, 0) 100%)',
          }}
        >
          {/* Right Zone: Brand & Controls */}
          <div className="flex items-center gap-3 pointer-events-auto shrink-0">
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-amber-50 whitespace-nowrap">
              قمة الذهب
            </span>
            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              className="p-2 rounded-lg border border-amber-200/20 text-amber-100 hover:text-white cursor-pointer transition-colors"
              style={{ background: 'rgba(28, 20, 16, 0.72)' }}
              aria-label="إيقاف مؤقت"
            >
              {hud.phase === 'paused' ? (
                <Play className="w-4 h-4" />
              ) : (
                <Pause className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              className="p-2 rounded-lg border border-amber-200/20 text-amber-100 hover:text-white cursor-pointer transition-colors"
              style={{ background: 'rgba(28, 20, 16, 0.72)' }}
              aria-label="كتم أو تشغيل الصوت"
            >
              {hud.muted ? (
                <VolumeX className="w-4 h-4 text-amber-200/60" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Center Zone: Altitude, Checkpoint & Summit Progress */}
          <div className="hidden md:flex flex-col items-center gap-1 min-w-[240px] max-w-[340px] flex-1">
            <div className="w-full flex items-center justify-between text-xs text-amber-100/90">
              <span>{hud.zoneName} · حفظ: {hud.checkpointReached} م</span>
              <span className="font-mono-num text-amber-200">
                {hud.altitude} م / {hud.summitAltitude} م
              </span>
            </div>
            <div className="relative w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-l from-emerald-300 via-amber-400 to-orange-500 transition-[width] duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Left Zone: Health, Food & Score */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            {/* Health Gauge */}
            <div className="flex items-center gap-1.5">
              <Heart
                className={`w-4 h-4 shrink-0 ${healthLow ? 'text-rose-400' : 'text-rose-300'}`}
                fill={healthLow ? 'currentColor' : 'none'}
              />
              <div className="w-16 sm:w-20 h-2 rounded-full bg-black/45 border border-white/15 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-150 ${
                    healthLow ? 'bg-rose-500' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${hud.health}%` }}
                />
              </div>
              <span className="font-mono-num text-xs text-amber-50 w-7 text-left">
                {hud.health}
              </span>
            </div>

            {/* Food / Energy Gauge */}
            <div className="flex items-center gap-1.5">
              <Apple
                className={`w-4 h-4 shrink-0 ${foodLow ? 'text-orange-400' : 'text-amber-300'}`}
              />
              <div className="w-16 sm:w-20 h-2 rounded-full bg-black/45 border border-white/15 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-150 ${
                    foodLow ? 'bg-orange-500' : 'bg-amber-400'
                  }`}
                  style={{ width: `${hud.food}%` }}
                />
              </div>
              <span className="font-mono-num text-xs text-amber-50 w-7 text-left">
                {hud.food}
              </span>
            </div>

            {/* Score */}
            <div className="hidden sm:flex items-baseline gap-1 text-xs text-amber-200/85 border-r border-amber-100/20 pr-3">
              <span className="font-mono-num text-sm font-semibold text-amber-100">
                {hud.score}
              </span>
              <span>نقطة</span>
            </div>
          </div>
        </header>
      )}

      {/* Compact Pickup / Damage Feedback Toast */}
      {hud.phase === 'playing' && hud.toast && (
        <div
          key={hud.toast.id}
          className="fixed top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full border text-xs font-medium whitespace-nowrap shadow-lg"
          style={{
            background:
              hud.toast.kind === 'damage'
                ? 'rgba(130, 32, 26, 0.9)'
                : hud.toast.kind === 'checkpoint'
                  ? 'rgba(138, 88, 18, 0.92)'
                  : 'rgba(30, 22, 18, 0.88)',
            borderColor:
              hud.toast.kind === 'damage'
                ? 'rgba(255, 130, 110, 0.5)'
                : 'rgba(255, 212, 135, 0.4)',
          }}
        >
          {hud.toast.label}
        </div>
      )}

      {/* Grip Stamina Bar when clinging onto a green hold on the cliff wall */}
      {hud.phase === 'playing' && hud.isClimbingWall && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-emerald-300/35 bg-black/60">
          <span className="text-[11px] font-medium text-emerald-200">الثبات</span>
          <div className="w-28 h-2 rounded-full bg-white/15 overflow-hidden">
            <div
              className={`h-full rounded-full transition-[width] duration-75 ${
                hud.grip < 30 ? 'bg-rose-500' : 'bg-emerald-400'
              }`}
              style={{ width: `${hud.grip}%` }}
            />
          </div>
          <span className="font-mono-num text-[11px] text-amber-50 w-7 text-left">{hud.grip}</span>
        </div>
      )}

      {/* Context-Sensitive Interactive Prompt (Grab Green Hold / Open Supply Chest / Mantle Ledge) */}
      {hud.phase === 'playing' && hud.interactPrompt && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => engineRef.current?.triggerInteract()}
            className="flex items-center gap-2.5 px-5 py-2 rounded-xl border text-sm font-display font-bold shadow-xl transition-transform active:scale-95 cursor-pointer"
            style={{
              background:
                hud.interactPrompt.kind === 'chest'
                  ? 'rgba(180, 110, 24, 0.94)'
                  : hud.interactPrompt.kind === 'grab'
                    ? 'rgba(18, 128, 62, 0.92)'
                    : hud.interactPrompt.kind === 'warning'
                      ? 'rgba(135, 36, 28, 0.9)'
                      : 'rgba(34, 82, 56, 0.92)',
              borderColor:
                hud.interactPrompt.kind === 'chest'
                  ? 'rgba(255, 224, 130, 0.78)'
                  : hud.interactPrompt.kind === 'grab'
                    ? 'rgba(105, 255, 160, 0.75)'
                    : 'rgba(255, 212, 145, 0.45)',
              color: '#fff8ec',
            }}
          >
            <span className="inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-md bg-black/40 border border-white/30 font-mono-num text-xs text-amber-100">
              {hud.interactPrompt.key}
            </span>
            <span>{hud.interactPrompt.label}</span>
          </button>
        </div>
      )}

      {/* Subtle Bottom Controls Hint during desktop play */}
      {hud.phase === 'playing' && !dockOpen && (
        <div className="hidden md:flex fixed bottom-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none items-center gap-3 text-[11px] text-amber-100/80">
          <span>W / A / S / D للتوجيه نحو المقابض الخضراء</span>
          <span aria-hidden="true">·</span>
          <span>Space لمسك المقبض</span>
          <span aria-hidden="true">·</span>
          <span>E لفتح الصناديق</span>
          <span aria-hidden="true">·</span>
          <span>H للإعدادات</span>
        </div>
      )}

      {/* Touch / Mobile Controls */}
      {hud.phase === 'playing' && (
        <div className="md:hidden fixed bottom-16 inset-x-4 z-20 flex items-end justify-between pointer-events-none">
          <div className="flex flex-col items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setTouchForward(1)}
              onPointerUp={() => engineRef.current?.setTouchForward(0)}
              onPointerLeave={() => engineRef.current?.setTouchForward(0)}
              onPointerCancel={() => engineRef.current?.setTouchForward(0)}
              className="w-13 h-13 rounded-full border border-amber-300/50 flex items-center justify-center text-amber-50 active:scale-95"
              style={{ background: 'rgba(26, 19, 15, 0.78)' }}
              aria-label="تسلق للأمام"
            >
              <ArrowUp className="w-6 h-6" />
            </button>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onPointerDown={() => engineRef.current?.setTouchMove(1)}
                onPointerUp={() => engineRef.current?.setTouchMove(0)}
                onPointerLeave={() => engineRef.current?.setTouchMove(0)}
                onPointerCancel={() => engineRef.current?.setTouchMove(0)}
                className="w-12 h-12 rounded-full border border-amber-200/30 flex items-center justify-center text-amber-50 active:scale-95"
                style={{ background: 'rgba(26, 19, 15, 0.72)' }}
                aria-label="تحرك يميناً"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
              <button
                type="button"
                onPointerDown={() => engineRef.current?.setTouchForward(-1)}
                onPointerUp={() => engineRef.current?.setTouchForward(0)}
                onPointerLeave={() => engineRef.current?.setTouchForward(0)}
                onPointerCancel={() => engineRef.current?.setTouchForward(0)}
                className="w-12 h-12 rounded-full border border-amber-200/30 flex items-center justify-center text-amber-50 active:scale-95"
                style={{ background: 'rgba(26, 19, 15, 0.72)' }}
                aria-label="تراجع للخلف"
              >
                <ArrowDown className="w-5 h-5" />
              </button>
              <button
                type="button"
                onPointerDown={() => engineRef.current?.setTouchMove(-1)}
                onPointerUp={() => engineRef.current?.setTouchMove(0)}
                onPointerLeave={() => engineRef.current?.setTouchMove(0)}
                onPointerCancel={() => engineRef.current?.setTouchMove(0)}
                className="w-12 h-12 rounded-full border border-amber-200/30 flex items-center justify-center text-amber-50 active:scale-95"
                style={{ background: 'rgba(26, 19, 15, 0.72)' }}
                aria-label="تحرك يساراً"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            </div>
          </div>
          <button
            type="button"
            onPointerDown={() => engineRef.current?.triggerInteract()}
            className={`pointer-events-auto w-16 h-16 rounded-full border flex items-center justify-center font-bold text-xs active:scale-95 shadow-lg ${
              hud.interactPrompt?.kind === 'chest'
                ? 'border-amber-200/80 text-amber-950'
                : 'border-emerald-200/80 text-emerald-950'
            }`}
            style={{
              background:
                hud.interactPrompt?.kind === 'chest'
                  ? 'rgba(245, 178, 72, 0.94)'
                  : 'rgba(52, 224, 120, 0.92)',
            }}
            aria-label="مسك أو فتح"
          >
            {hud.interactPrompt?.kind === 'chest' ? 'افتح' : 'أمسك'}
          </button>
        </div>
      )}

      {/* Live 3D Start Screen Overlay (clean, lets the Golden Hour mountain shine!) */}
      {hud.phase === 'menu' && (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-between py-12 px-6 pointer-events-none">
          <div className="text-center max-w-xl">
            <p className="text-xs text-amber-200/85 mb-2">
              تسلق جبل الغروب · {SUMMIT_ALTITUDE} متر إلى القمة الذهبية
            </p>
            <h1
              className="font-display text-5xl sm:text-6xl font-extrabold text-amber-50 tracking-tight drop-shadow-lg"
              style={{ textWrap: 'balance' }}
            >
              قمة الذهب
            </h1>
            <p className="mt-3 text-sm sm:text-base text-amber-100/85 leading-relaxed max-w-md mx-auto">
              تسلّق الجدار الصخري الشاهق بالإمساك بالمقابض الخضراء فقط؛ إن أخطأت سقطت إلى آخر نقطة
              تشيك بوينت محفوظة. افتح صناديق المؤن على الحواف لتجد الطعام والشوربة الدافئة.
            </p>
          </div>

          <div className="flex flex-col items-center gap-4 mb-10 pointer-events-auto">
            <button
              type="button"
              onClick={() => engineRef.current?.startGame()}
              className="flex items-center gap-3 px-9 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0d1f14] font-display font-bold text-lg shadow-xl transition-transform active:scale-95 cursor-pointer"
            >
              <Play className="w-5 h-5" fill="currentColor" />
              <span>ابدأ تسلق الجدار</span>
            </button>

            <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-amber-100/80">
              <span>التوجيه: W / A / S / D</span>
              <span aria-hidden="true">·</span>
              <span>مسك المقبض الأخضر: Space</span>
              <span aria-hidden="true">·</span>
              <span>فتح الصناديق: E</span>
              {hud.bestAltitude > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    أعلى ارتفاع: {hud.bestAltitude} م
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-6 bg-black/45">
          <div
            className="max-w-sm w-full rounded-2xl border border-amber-200/20 p-6 text-center shadow-2xl"
            style={{ background: 'rgba(26, 19, 15, 0.94)' }}
          >
            <h2 className="font-display text-2xl font-bold text-amber-50 mb-1">
              استراحة مؤقتة
            </h2>
            <p className="text-xs text-amber-100/70 mb-5 font-mono-num">
              {hud.altitude} م · {hud.score} نقطة
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1b120b] font-display font-bold cursor-pointer transition-colors"
              >
                متابعة التسلق
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="w-full py-2.5 rounded-xl border border-amber-200/25 text-amber-100 hover:bg-white/10 font-medium cursor-pointer transition-colors"
              >
                البدء من سفح الجبل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Summit Victory Overlay */}
      {hud.phase === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-6 bg-black/35">
          <div
            className="max-w-md w-full rounded-2xl border border-amber-300/35 p-7 text-center shadow-2xl"
            style={{ background: 'rgba(28, 20, 14, 0.94)' }}
          >
            <Flag className="w-10 h-10 text-amber-400 mx-auto mb-3" />
            <h2 className="font-display text-3xl font-extrabold text-amber-50 mb-1">
              وصلت إلى قمة الذهب
            </h2>
            <p className="text-sm text-amber-100/80 mb-5">
              أنهيت الصعود البالغ {hud.summitAltitude} متر بنجاح عند لحظة الغروب.
            </p>

            <div className="grid grid-cols-3 gap-3 py-3.5 mb-5 border-y border-amber-100/15 text-xs">
              <div>
                <div className="font-mono-num text-lg font-bold text-amber-300">{hud.score}</div>
                <div className="text-amber-100/65">النقاط</div>
              </div>
              <div>
                <div className="font-mono-num text-lg font-bold text-emerald-300">
                  {hud.holdsGrabbed}
                </div>
                <div className="text-amber-100/65">مقابض خضراء</div>
              </div>
              <div>
                <div className="font-mono-num text-lg font-bold text-amber-200">
                  {hud.chestsOpened}
                </div>
                <div className="text-amber-100/65">صناديق مفتوحة</div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0d1f14] font-display font-bold cursor-pointer transition-colors"
              >
                تسلق جديد
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {hud.phase === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-6 bg-black/50">
          <div
            className="max-w-md w-full rounded-2xl border border-rose-300/25 p-7 text-center shadow-2xl"
            style={{ background: 'rgba(26, 18, 16, 0.94)' }}
          >
            <h2 className="font-display text-2xl font-extrabold text-amber-50 mb-1">
              {hud.deathReason === 'hunger'
                ? 'نفدت طاقتك على الجدار'
                : 'سقطت من أعلى الجدار'}
            </h2>
            <p className="text-sm text-amber-100/75 mb-5">
              {hud.deathReason === 'hunger'
                ? 'افتح صناديق المؤن على حواف التشيك بوينت لتستعيد الطعام والصحة.'
                : 'وجّه نحو المقابض الخضراء وتجنّب الحمراء المكسورة، وحافظ على ثبات يديك.'}
            </p>

            <div className="grid grid-cols-3 gap-3 py-3.5 mb-5 border-y border-amber-100/15 text-xs">
              <div>
                <div className="font-mono-num text-lg font-bold text-amber-300">
                  {hud.altitude} م
                </div>
                <div className="text-amber-100/65">الارتفاع</div>
              </div>
              <div>
                <div className="font-mono-num text-lg font-bold text-amber-100">{hud.score}</div>
                <div className="text-amber-100/65">النقاط</div>
              </div>
              <div>
                <div className="font-mono-num text-lg font-bold text-emerald-300">
                  {hud.bestAltitude} م
                </div>
                <div className="text-amber-100/65">الأعلى</div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              {hud.checkpointReached > 0 && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.continueFromCheckpoint()}
                  className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1b120b] font-display font-bold cursor-pointer transition-colors"
                >
                  متابعة من {hud.checkpointReached} م
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl font-display font-bold cursor-pointer transition-colors ${
                  hud.checkpointReached > 0
                    ? 'border border-amber-200/25 text-amber-100 hover:bg-white/10'
                    : 'bg-amber-500 hover:bg-amber-400 text-[#1b120b]'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>إعادة المحاولة</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Dock for Live Inspection of all 10 Graphics Technologies */}
      <GraphicsDock
        open={dockOpen}
        onToggleOpen={() => setDockOpen((v) => !v)}
        settings={graphics}
        onChange={handleGraphicsChange}
      />
    </div>
  );
}
