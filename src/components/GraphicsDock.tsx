import { ChevronDown, ChevronUp, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { DEFAULT_GRAPHICS_SETTINGS, GraphicsSettings } from '../game/types';

interface GraphicsDockProps {
  open: boolean;
  onToggleOpen: () => void;
  settings: GraphicsSettings;
  onChange: (next: GraphicsSettings) => void;
}

export function GraphicsDock({
  open,
  onToggleOpen,
  settings,
  onChange,
}: GraphicsDockProps) {
  const [tab, setTab] = useState<'core' | 'advanced'>('advanced');

  const update = <K extends keyof GraphicsSettings>(
    key: K,
    value: GraphicsSettings[K],
  ) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center pointer-events-none"
      style={{ maxWidth: 'min(980px, 96vw)', width: open ? 'min(980px, 96vw)' : 'auto' }}
    >
      {/* Toggle Handle */}
      <button
        type="button"
        onClick={onToggleOpen}
        className="pointer-events-auto flex items-center gap-2 px-4 py-1.5 rounded-t-xl border border-b-0 border-amber-200/30 text-xs font-medium text-amber-100 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        style={{
          background: 'rgba(28, 20, 16, 0.92)',
          borderBottomLeftRadius: open ? 0 : '0.75rem',
          borderBottomRightRadius: open ? 0 : '0.75rem',
          borderBottomWidth: open ? 0 : '1px',
        }}
        title="اختصار لوحة المفاتيح: H"
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
        <span>لوحة التقنيات والرسومات</span>
        {open ? (
          <ChevronDown className="w-3.5 h-3.5 text-amber-300" />
        ) : (
          <ChevronUp className="w-3.5 h-3.5 text-amber-300" />
        )}
      </button>

      {/* Compact Tabbed Collapsible Dock */}
      {open && (
        <div
          className="pointer-events-auto w-full rounded-2xl rounded-t-xl border border-amber-200/25 px-4 py-3 text-amber-50 shadow-2xl"
          style={{ background: 'rgba(22, 16, 13, 0.95)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 mb-3 border-b border-amber-100/15">
            {/* Segmented Tab Switcher */}
            <div className="flex items-center gap-1 p-1 rounded-lg bg-white/5 border border-white/10">
              <button
                type="button"
                onClick={() => setTab('core')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'core'
                    ? 'bg-amber-500 text-[#1b120b] font-bold'
                    : 'text-amber-100/75 hover:text-white'
                }`}
              >
                الإضاءة والخامات (1–10)
              </button>
              <button
                type="button"
                onClick={() => setTab('advanced')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'advanced'
                    ? 'bg-amber-500 text-[#1b120b] font-bold'
                    : 'text-amber-100/75 hover:text-white'
                }`}
              >
                البيئة والمياه والتوهج (1–12)
              </button>
            </div>

            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_GRAPHICS_SETTINGS })}
              className="flex items-center gap-1.5 text-xs text-amber-200/80 hover:text-amber-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة الافتراضي</span>
            </button>
          </div>

          {tab === 'core' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-3 text-[11px]">
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-2 text-amber-100/95">
                  <span className="truncate">1. Golden Hour</span>
                  <span className="font-mono-num text-amber-300">{settings.sunElevation}°</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={40}
                  step={1}
                  value={settings.sunElevation}
                  onChange={(e) => update('sunElevation', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <div className="flex flex-col justify-between gap-1.5">
                <span className="text-amber-100/95 truncate">2. Soft Shadows</span>
                <button
                  type="button"
                  onClick={() => update('softShadows', !settings.softShadows)}
                  className={`w-full py-1 px-2 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    settings.softShadows
                      ? 'bg-amber-500/25 border-amber-400/65 text-amber-100'
                      : 'bg-white/5 border-white/15 text-amber-100/55'
                  }`}
                >
                  {settings.softShadows ? 'مفعّل' : 'متوقف'}
                </button>
              </div>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-2 text-amber-100/95">
                  <span className="truncate">3. Displacement Map</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.displacementScale.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.4}
                  step={0.05}
                  value={settings.displacementScale}
                  onChange={(e) => update('displacementScale', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-2 text-amber-100/95">
                  <span className="truncate">4. Normal Map</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.normalStrength.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.1}
                  value={settings.normalStrength}
                  onChange={(e) => update('normalStrength', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-2 text-amber-100/95">
                  <span className="truncate">5. PBR Materials</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.pbrEnvIntensity.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.6}
                  step={0.05}
                  value={settings.pbrEnvIntensity}
                  onChange={(e) => update('pbrEnvIntensity', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-2 text-amber-100/95">
                  <span className="truncate">6. Cloth Simulation</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.clothWind.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.1}
                  value={settings.clothWind}
                  onChange={(e) => update('clothWind', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-2 text-amber-100/95">
                  <span className="truncate">7. Subsurface (SSS)</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.sssIntensity.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.8}
                  step={0.05}
                  value={settings.sssIntensity}
                  onChange={(e) => update('sssIntensity', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <div className="flex flex-col justify-between gap-1.5">
                <span className="text-amber-100/95 truncate">8. Particle System</span>
                <button
                  type="button"
                  onClick={() => update('particles', !settings.particles)}
                  className={`w-full py-1 px-2 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    settings.particles
                      ? 'bg-amber-500/25 border-amber-400/65 text-amber-100'
                      : 'bg-white/5 border-white/15 text-amber-100/55'
                  }`}
                >
                  {settings.particles ? 'مفعّل' : 'متوقف'}
                </button>
              </div>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-2 text-amber-100/95">
                  <span className="truncate">9. Volumetric Fog</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.volumetricFog.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.6}
                  step={0.05}
                  value={settings.volumetricFog}
                  onChange={(e) => update('volumetricFog', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-amber-100/95 truncate">10. ACES</span>
                  <button
                    type="button"
                    onClick={() => update('acesToneMapping', !settings.acesToneMapping)}
                    className={`px-2 py-0.5 rounded border text-[10px] font-medium cursor-pointer transition-colors ${
                      settings.acesToneMapping
                        ? 'bg-amber-500/25 border-amber-400/65 text-amber-100'
                        : 'bg-white/5 border-white/15 text-amber-100/55'
                    }`}
                  >
                    {settings.acesToneMapping ? 'ON' : 'OFF'}
                  </button>
                </div>
                <input
                  type="range"
                  min={0.65}
                  max={1.55}
                  step={0.03}
                  value={settings.exposure}
                  onChange={(e) => update('exposure', Number(e.target.value))}
                  className="alpine-slider"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-3 text-[11px]">
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-1 text-amber-100/95">
                  <span className="truncate">1. Procedural Noise</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.proceduralNoise.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.1}
                  value={settings.proceduralNoise}
                  onChange={(e) => update('proceduralNoise', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-1 text-amber-100/95">
                  <span className="truncate">2. Normal Mapping</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.normalStrength.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.1}
                  value={settings.normalStrength}
                  onChange={(e) => update('normalStrength', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-1 text-amber-100/95">
                  <span className="truncate">3. Displacement</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.displacementScale.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.4}
                  step={0.05}
                  value={settings.displacementScale}
                  onChange={(e) => update('displacementScale', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-1 text-amber-100/95">
                  <span className="truncate">4. Texture Splatting</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.textureSplatting.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.0}
                  step={0.05}
                  value={settings.textureSplatting}
                  onChange={(e) => update('textureSplatting', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-1 text-amber-100/95">
                  <span className="truncate">5. Roughness Map</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.roughnessStrength.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={1.6}
                  step={0.05}
                  value={settings.roughnessStrength}
                  onChange={(e) => update('roughnessStrength', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-1 text-amber-100/95">
                  <span className="truncate">6. Ambient Occlusion</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.aoIntensity.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={settings.aoIntensity}
                  onChange={(e) => update('aoIntensity', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <div className="flex flex-col justify-between gap-1.5">
                <span className="text-amber-100/95 truncate">7. Soft Shadows</span>
                <button
                  type="button"
                  onClick={() => update('softShadows', !settings.softShadows)}
                  className={`w-full py-1 px-2 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    settings.softShadows
                      ? 'bg-amber-500/25 border-amber-400/65 text-amber-100'
                      : 'bg-white/5 border-white/15 text-amber-100/55'
                  }`}
                >
                  {settings.softShadows ? 'مفعّل' : 'متوقف'}
                </button>
              </div>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-1 text-amber-100/95">
                  <span className="truncate">8. Water Caustics</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.waterCaustics.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={settings.waterCaustics}
                  onChange={(e) => update('waterCaustics', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <div className="flex flex-col justify-between gap-1.5">
                <span className="text-amber-100/95 truncate">9. Planar Reflection</span>
                <button
                  type="button"
                  onClick={() => update('planarReflection', !settings.planarReflection)}
                  className={`w-full py-1 px-2 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    settings.planarReflection
                      ? 'bg-amber-500/25 border-amber-400/65 text-amber-100'
                      : 'bg-white/5 border-white/15 text-amber-100/55'
                  }`}
                >
                  {settings.planarReflection ? 'مفعّل' : 'متوقف'}
                </button>
              </div>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-1 text-amber-100/95">
                  <span className="truncate">10. Golden Hour Sky</span>
                  <span className="font-mono-num text-amber-300">{settings.sunElevation}°</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={40}
                  step={1}
                  value={settings.sunElevation}
                  onChange={(e) => update('sunElevation', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-1 text-amber-100/95">
                  <span className="truncate">11. Emissive + Bloom</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.bloomStrength.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.4}
                  step={0.05}
                  value={settings.bloomStrength}
                  onChange={(e) => update('bloomStrength', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-1 text-amber-100/95">
                  <span className="truncate">12. Bioluminescence</span>
                  <span className="font-mono-num text-amber-300">
                    {settings.bioluminescence.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={settings.bioluminescence}
                  onChange={(e) => update('bioluminescence', Number(e.target.value))}
                  className="alpine-slider"
                />
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
