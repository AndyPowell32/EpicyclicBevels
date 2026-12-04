import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BevelGearParams, computeBevelKinematics } from '../kinematics/bevelMath';
import {
  BevelSceneManager,
  CameraPreset,
  DrawingLayers,
  DrawingTheme,
  SimulationSnapshot,
} from '../three/BevelSceneManager';
import { ControlDock } from './ControlDock';
import { RatioDerivationCard } from './RatioDerivationCard';

const DEFAULT_PARAMS: BevelGearParams = {
  teeth1: 24,
  teeth2: 12,
  outerRadius: 3.1,
  innerRadius: 2.66,
  teeth3: 16,
  teeth4: 12,
  rollingPosition: 'inside',
  driverPosition: 'inside',
  outputPosition: 'top',
  fixedLink: 'sun',
};

const DEFAULT_CARRIER_RPM = 7;

export const BevelViewport: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const managerRef = useRef<BevelSceneManager | null>(null);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const [playing, setPlaying] = useState(!prefersReducedMotion);
  const [speedRpm, setSpeedRpm] = useState(DEFAULT_CARRIER_RPM);
  const [params, setParams] = useState<BevelGearParams>(DEFAULT_PARAMS);
  const theme = 'light' as DrawingTheme;
  const [activeCamera, setActiveCamera] = useState<CameraPreset>('plan');
  const [collapsed, setCollapsed] = useState(false);
  const [showDerivation, setShowDerivation] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [layers, setLayers] = useState<DrawingLayers>({
    locusTrace: true,
    inkEdges: true,
  });

  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(() => ({
    phiDeg: (0.42 * 180) / Math.PI,
    theta2Deg: 0,
    theta4Deg: 0,
    kinematics: computeBevelKinematics(DEFAULT_PARAMS),
  }));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const manager = new BevelSceneManager(
      container,
      DEFAULT_PARAMS,
      (snap) => setSnapshot(snap),
      (lost) => setContextLost(lost),
      (preset) => setActiveCamera(preset)
    );
    manager.setPlaying(!prefersReducedMotion);
    manager.setSpeedRpm(DEFAULT_CARRIER_RPM);
    managerRef.current = manager;

    return () => {
      manager.dispose();
      managerRef.current = null;
    };
  }, [prefersReducedMotion]);

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      managerRef.current?.setPlaying(next);
      return next;
    });
  }, []);

  const handleSpeedRpmChange = useCallback((rpm: number) => {
    setSpeedRpm(rpm);
    managerRef.current?.setSpeedRpm(rpm);
  }, []);

  const handlePhiScrub = useCallback((deg: number) => {
    setPlaying(false);
    managerRef.current?.setPlaying(false);
    managerRef.current?.setPhiDegrees(deg);
  }, []);

  const handleReset = useCallback(() => {
    managerRef.current?.resetMechanism();
  }, []);

  const handleParamsChange = useCallback((next: BevelGearParams) => {
    setParams(next);
    managerRef.current?.setGearParams(next);
  }, []);

  const handleLayersChange = useCallback((next: DrawingLayers) => {
    setLayers(next);
    managerRef.current?.setLayers(next);
  }, []);

  const handleClearTrace = useCallback(() => {
    managerRef.current?.clearTrace();
  }, []);

  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    setActiveCamera(preset);
    managerRef.current?.setCameraPreset(preset);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'h' || e.key === 'H') {
        setCollapsed((c) => !c);
      } else if (e.key === 'r' || e.key === 'R') {
        handleReset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReset, handleTogglePlay]);

  const kin = snapshot.kinematics;
  const isDark = theme === 'dark';

  const stageBgClass = isDark ? 'bg-slate-900' : 'bg-[#F6F7F9]';
  const titleCardClass = isDark
    ? 'bg-slate-900/95 border-slate-800 text-slate-100'
    : 'bg-white/95 border-slate-200 text-slate-900';
  const subTextClass = isDark ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className={`relative w-full h-full overflow-hidden transition-colors duration-200 ${stageBgClass}`}>
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive bevel gear kinematic diagram. Drag to rotate into 3D, scroll to zoom."
      />

      {contextLost && (
        <div className={`absolute inset-0 z-30 flex items-center justify-center p-6 ${stageBgClass}`}>
          <div className={`max-w-md border rounded-xl p-6 text-center ${titleCardClass}`}>
            <h2 className="font-display text-lg font-semibold mb-2">
              Diagram Viewport Paused
            </h2>
            <p className={`text-sm ${subTextClass}`}>
              Waiting for graphics context restoration.
            </p>
          </div>
        </div>
      )}

      <header
        className={`fixed top-4 left-4 z-10 max-w-xl rounded-xl border px-4 py-3 pointer-events-auto shadow-xs ${titleCardClass}`}
      >
        <h1 className="font-display text-base sm:text-lg font-semibold tracking-tight leading-snug">
          Compound Bevel Rolling
        </h1>
        <div className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs ${subTextClass}`}>
          <span className="tabular-nums">
            Pair 1 {kin.teeth1}:{kin.teeth2} ({kin.rollingPosition === 'inside' ? 'Inside' : 'Outside'})
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            Pair 2 {kin.teeth3}:{kin.teeth4} ({kin.driverPosition === 'outside' ? 'Outside' : 'Inside'} ·{' '}
            {kin.outputPosition === 'bottom' ? 'Bottom' : 'Top'})
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {kin.fixedLink === 'sun'
              ? 'Fixed Sun'
              : kin.fixedLink === 'carrier'
                ? 'Fixed Carrier'
                : 'Fixed Planet'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">90° Equal Pitch</span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
          <span>φ {snapshot.phiDeg.toFixed(1)}°</span>
          <span aria-hidden="true" className={subTextClass}>
            /
          </span>
          <span>θ₂ {snapshot.theta2Deg.toFixed(1)}°</span>
          <span aria-hidden="true" className={subTextClass}>
            /
          </span>
          <span>θ₄ {snapshot.theta4Deg.toFixed(1)}°</span>
          <span aria-hidden="true" className={subTextClass}>
            ·
          </span>
          <span className={`font-sans ${subTextClass}`}>Drag to tilt 3D · Scroll to zoom</span>
        </div>
      </header>

      {showDerivation && (
        <RatioDerivationCard
          kin={kin}
          theme={theme}
          onClose={() => setShowDerivation(false)}
        />
      )}

      <div className="fixed bottom-4 inset-x-4 z-20 flex flex-col-reverse items-start lg:flex-row lg:items-end lg:justify-between gap-3 pointer-events-none select-none">
        <aside
          aria-label={kin.activeRatioTitle}
          className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-sm shrink-0 ${titleCardClass}`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className={`text-[11px] font-semibold uppercase tracking-wider ${subTextClass}`}>
              {kin.activeRatioTitle}
            </div>
            <button
              type="button"
              aria-expanded={showDerivation}
              aria-pressed={showDerivation}
              onClick={() => setShowDerivation((v) => !v)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors ${
                showDerivation
                  ? isDark
                    ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                    : 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : isDark
                    ? 'border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800'
                    : 'border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Derivation
            </button>
          </div>
          <div className="mt-0.5 flex items-baseline gap-2.5">
            <span
              className={`font-display text-2xl sm:text-3xl font-bold tracking-tight tabular-nums ${
                isDark ? 'text-sky-400' : 'text-sky-600'
              }`}
            >
              {kin.activeRatioNumerator < 0
                ? `−${Math.abs(kin.activeRatioNumerator)} / ${kin.activeRatioDenominator}`
                : `${kin.activeRatioNumerator} / ${kin.activeRatioDenominator}`}
            </span>
            <span className={`font-mono text-xs font-medium tabular-nums ${subTextClass}`}>
              {kin.activeRatioNumerator === 0
                ? '(Locked)'
                : `(${kin.activeRatioDecimal >= 0 ? '+' : '−'}${Math.abs(
                    kin.activeRatioDecimal
                  ).toFixed(3)}×)`}
            </span>
          </div>
          <div className={`mt-1.5 space-y-0.5 text-xs font-mono tabular-nums ${subTextClass}`}>
            <div>{kin.activeRatioFormulaSymbolic}</div>
            <div>{kin.activeRatioFormulaNumeric}</div>
          </div>
        </aside>

        <ControlDock
          playing={playing}
          speedRpm={speedRpm}
          phiDeg={snapshot.phiDeg}
          params={params}
          theme={theme}
          layers={layers}
          activeCamera={activeCamera}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          onTogglePlay={handleTogglePlay}
          onSpeedRpmChange={handleSpeedRpmChange}
          onPhiScrub={handlePhiScrub}
          onReset={handleReset}
          onParamsChange={handleParamsChange}
          onLayersChange={handleLayersChange}
          onClearTrace={handleClearTrace}
          onCameraPreset={handleCameraPreset}
        />

        <div className="hidden xl:block xl:w-[236px] shrink-0" aria-hidden="true" />
      </div>
    </div>
  );
};
