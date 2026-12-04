import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eraser,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { BevelGearParams, FixedLink, GearPlacement, OutputPlacement } from '../kinematics/bevelMath';
import { CameraPreset, DrawingLayers, DrawingTheme } from '../three/BevelSceneManager';

interface ControlDockProps {
  playing: boolean;
  speedRpm: number;
  phiDeg: number;
  params: BevelGearParams;
  theme: DrawingTheme;
  layers: DrawingLayers;
  activeCamera: CameraPreset;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onTogglePlay: () => void;
  onSpeedRpmChange: (rpm: number) => void;
  onPhiScrub: (deg: number) => void;
  onReset: () => void;
  onParamsChange: (next: BevelGearParams) => void;
  onLayersChange: (next: DrawingLayers) => void;
  onClearTrace: () => void;
  onCameraPreset: (preset: CameraPreset) => void;
}

export const ControlDock: React.FC<ControlDockProps> = ({
  playing,
  speedRpm,
  phiDeg,
  params,
  theme,
  layers,
  activeCamera,
  collapsed,
  onToggleCollapse,
  onTogglePlay,
  onSpeedRpmChange,
  onPhiScrub,
  onReset,
  onParamsChange,
  onLayersChange,
  onClearTrace,
  onCameraPreset,
}) => {
  const isDark = theme === 'dark';
  const surfaceClass = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const dividerBorder = isDark ? 'border-slate-800' : 'border-slate-200';
  const segBg = isDark ? 'bg-slate-800' : 'bg-slate-100';
  const segActive = isDark
    ? 'bg-sky-600 text-white shadow-xs'
    : 'bg-slate-900 text-white shadow-xs';
  const segIdle = isDark
    ? 'text-slate-300 hover:text-white'
    : 'text-slate-600 hover:text-slate-900';

  const accentBtn = 'bg-sky-600 text-white hover:bg-sky-700';

  const secondaryBtn = isDark
    ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700'
    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200';

  const sliderAccent = isDark ? 'text-sky-400 bg-slate-700' : 'text-sky-600 bg-slate-200';

  const toggleLocusTrace = () => {
    onLayersChange({ ...layers, locusTrace: !layers.locusTrace });
  };

  const setRollingPosition = (rollingPosition: GearPlacement) => {
    onParamsChange({ ...params, rollingPosition });
  };

  const setDriverPosition = (driverPosition: GearPlacement) => {
    onParamsChange({ ...params, driverPosition });
  };

  const setOutputPosition = (outputPosition: OutputPlacement) => {
    onParamsChange({ ...params, outputPosition });
  };

  const setFixedLink = (fixedLink: FixedLink) => {
    onParamsChange({ ...params, fixedLink });
  };

  return (
    <div className="w-full lg:w-[min(780px,100%)] lg:mx-auto pointer-events-none select-none">
      <div
        className={`flex flex-col items-center transition-transform duration-200 ease-out ${
          collapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
        }`}
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          className={`pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-t-lg border border-b-0 shadow-xs transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${surfaceClass}`}
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
        </button>

        <div
          className={`pointer-events-auto w-full rounded-xl border shadow-sm px-4 py-3 ${surfaceClass}`}
        >
          {/* Row 1: Core Actions */}
          <div className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b ${dividerBorder}`}>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onTogglePlay}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${accentBtn}`}
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{playing ? 'Pause' : 'Play'}</span>
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={activeCamera === 'plan'}
                  onClick={() => onCameraPreset('plan')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 ${
                    activeCamera === 'plan' ? segActive : secondaryBtn
                  }`}
                >
                  Top View
                </button>
                <button
                  type="button"
                  aria-pressed={activeCamera === 'iso'}
                  onClick={() => onCameraPreset('iso')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 ${
                    activeCamera === 'iso' ? segActive : secondaryBtn
                  }`}
                >
                  3D View
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={layers.locusTrace}
                onClick={toggleLocusTrace}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 ${
                  layers.locusTrace ? segActive : secondaryBtn
                }`}
              >
                Locus Trace
              </button>

              <button
                type="button"
                onClick={onClearTrace}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 ${secondaryBtn}`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Clear Trace</span>
              </button>

              <button
                type="button"
                onClick={onReset}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 ${secondaryBtn}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Fixed Link Selector */}
          <div className={`flex flex-wrap items-center justify-center gap-2 py-2 border-b ${dividerBorder}`}>
            <div className={`flex items-center gap-1 p-0.5 rounded-lg ${segBg}`}>
              {(
                [
                  { id: 'sun', label: 'Fixed Sun' },
                  { id: 'carrier', label: 'Fixed Carrier' },
                  { id: 'planet', label: 'Fixed Planet' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={params.fixedLink === item.id}
                  onClick={() => setFixedLink(item.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    params.fixedLink === item.id ? segActive : segIdle
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Row 2: Gear Positioning Selectors */}
          <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5 border-b ${dividerBorder}`}>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-medium ${mutedText}`}>Rolling Gear</span>
              <div className={`flex items-center gap-1 p-0.5 rounded-lg ${segBg}`}>
                {(['inside', 'outside'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    aria-pressed={params.rollingPosition === pos}
                    onClick={() => setRollingPosition(pos)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                      params.rollingPosition === pos ? segActive : segIdle
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className={`text-xs font-medium ${mutedText}`}>End Driver Gear</span>
              <div className={`flex items-center gap-1 p-0.5 rounded-lg ${segBg}`}>
                {(['inside', 'outside'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    aria-pressed={params.driverPosition === pos}
                    onClick={() => setDriverPosition(pos)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                      params.driverPosition === pos ? segActive : segIdle
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className={`text-xs font-medium ${mutedText}`}>Planet Gear</span>
              <div className={`flex items-center gap-1 p-0.5 rounded-lg ${segBg}`}>
                {(['top', 'bottom'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    aria-pressed={params.outputPosition === pos}
                    onClick={() => setOutputPosition(pos)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                      params.outputPosition === pos ? segActive : segIdle
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Row 3: Motion Controls (Orbital Position & Carrier Speed in RPM) */}
          <div className={`grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-2.5 py-2.5 border-b ${dividerBorder}`}>
            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${mutedText}`}>Orbital Position (φ)</span>
                <span className="font-mono tabular-nums font-medium">
                  {phiDeg.toFixed(1)}°
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={0.5}
                value={phiDeg}
                onChange={(e) => onPhiScrub(Number(e.target.value))}
                className={`draft-slider w-full ${sliderAccent}`}
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${mutedText}`}>Speed</span>
                <span className="font-mono tabular-nums font-medium">
                  {speedRpm.toFixed(1)} rpm
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={30}
                step={0.5}
                value={speedRpm}
                onChange={(e) => onSpeedRpmChange(Number(e.target.value))}
                className={`draft-slider w-full ${sliderAccent}`}
              />
            </label>
          </div>

          {/* Row 4: Gear Tooth Counts */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-2.5 pt-2.5">
            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${mutedText}`}>Sun Teeth (N₁)</span>
                <span className="font-mono tabular-nums font-medium">{params.teeth1}</span>
              </div>
              <input
                type="range"
                min={12}
                max={36}
                step={1}
                value={params.teeth1}
                onChange={(e) =>
                  onParamsChange({ ...params, teeth1: Number(e.target.value) })
                }
                className={`draft-slider w-full ${sliderAccent}`}
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${mutedText}`}>Rolling (N₂)</span>
                <span className="font-mono tabular-nums font-medium">{params.teeth2}</span>
              </div>
              <input
                type="range"
                min={8}
                max={24}
                step={1}
                value={params.teeth2}
                onChange={(e) =>
                  onParamsChange({ ...params, teeth2: Number(e.target.value) })
                }
                className={`draft-slider w-full ${sliderAccent}`}
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${mutedText}`}>End Driver (N₃)</span>
                <span className="font-mono tabular-nums font-medium">{params.teeth3}</span>
              </div>
              <input
                type="range"
                min={10}
                max={24}
                step={1}
                value={params.teeth3}
                onChange={(e) =>
                  onParamsChange({ ...params, teeth3: Number(e.target.value) })
                }
                className={`draft-slider w-full ${sliderAccent}`}
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${mutedText}`}>Planet (N₄)</span>
                <span className="font-mono tabular-nums font-medium">{params.teeth4}</span>
              </div>
              <input
                type="range"
                min={8}
                max={24}
                step={1}
                value={params.teeth4}
                onChange={(e) =>
                  onParamsChange({ ...params, teeth4: Number(e.target.value) })
                }
                className={`draft-slider w-full ${sliderAccent}`}
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
