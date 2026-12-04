import React from 'react';
import { X } from 'lucide-react';
import { BevelKinematics } from '../kinematics/bevelMath';
import { DrawingTheme } from '../three/BevelSceneManager';

interface RatioDerivationCardProps {
  kin: BevelKinematics;
  theme: DrawingTheme;
  onClose: () => void;
}

function fmtSigned(n: number): string {
  return n < 0 ? `−${Math.abs(n)}` : `+${n}`;
}

function fmtFrac(num: number, den: number): string {
  return num < 0 ? `−${Math.abs(num)}/${den}` : `${num}/${den}`;
}

export const RatioDerivationCard: React.FC<RatioDerivationCardProps> = ({
  kin,
  theme,
  onClose,
}) => {
  const isDark = theme === 'dark';
  const cardClass = isDark
    ? 'bg-slate-900/95 border-slate-800 text-slate-100'
    : 'bg-white/95 border-slate-200 text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const blockBg = isDark ? 'bg-slate-800/70 border-slate-700/80' : 'bg-slate-50 border-slate-200/80';
  const accentText = isDark ? 'text-sky-400' : 'text-sky-600';

  const rollSign = kin.rollingPosition === 'inside' ? 1 : -1;
  const drvSign = kin.driverPosition === 'inside' ? 1 : -1;
  const outSign = kin.outputPosition === 'top' ? 1 : -1;

  const kFrac = fmtFrac(kin.signedTrainNumerator, kin.signedTrainDenominator);
  const kAbsFrac = `${Math.abs(kin.signedTrainNumerator)}/${kin.signedTrainDenominator}`;
  const kInvAbsFrac = `${kin.signedTrainDenominator}/${Math.abs(kin.signedTrainNumerator)}`;
  const activeFrac = fmtFrac(kin.activeRatioNumerator, kin.activeRatioDenominator);

  return (
    <section
      aria-label="Ratio formula derivation"
      className={`fixed top-4 right-4 z-10 w-[min(360px,calc(100vw-2rem))] max-h-[calc(100vh-20rem)] overflow-y-auto rounded-xl border px-4 py-3 shadow-sm pointer-events-auto ${cardClass}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold tracking-tight">
          Ratio Formula Derivation
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Hide derivation"
          className={`inline-flex items-center justify-center w-6 h-6 rounded-md transition-colors ${
            isDark
              ? 'text-slate-400 hover:text-white hover:bg-slate-800'
              : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-2.5 space-y-2.5 text-xs">
        {/* Step 1: Willis equation */}
        <div className={`rounded-lg border px-3 py-2 ${blockBg}`}>
          <div className={`text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
            1. Carrier-Frame Train Equation
          </div>
          <div className="mt-1 font-mono tabular-nums leading-relaxed">
            <div>(ω_planet − ω_carrier) / (ω_sun − ω_carrier) = K</div>
            <div className={mutedText}>
              K = s · (N₁×N₃) / (N₂×N₄)
            </div>
          </div>
        </div>

        {/* Step 2: Direction sign and numeric K */}
        <div className={`rounded-lg border px-3 py-2 ${blockBg}`}>
          <div className={`text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
            2. Mesh Sign &amp; Train Value (K)
          </div>
          <div className="mt-1 font-mono tabular-nums leading-relaxed">
            <div>
              s = ({fmtSigned(rollSign)})·({fmtSigned(drvSign)})·({fmtSigned(outSign)}) ={' '}
              <span className="font-semibold">{fmtSigned(kin.trainSign)}</span>
            </div>
            <div className={mutedText}>
              {kin.rollingPosition} · {kin.driverPosition} · {kin.outputPosition}
            </div>
            <div className="mt-0.5">
              K = {kin.trainSign === 1 ? '' : '−'}({kin.teeth1}×{kin.teeth3})/({kin.teeth2}×
              {kin.teeth4}) = <span className="font-semibold">{kFrac}</span>
            </div>
          </div>
        </div>

        {/* Step 3: Active inversion boundary condition */}
        <div className={`rounded-lg border px-3 py-2 ${blockBg}`}>
          <div className={`text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
            3.{' '}
            {kin.fixedLink === 'sun'
              ? 'Apply Fixed Sun (ω_sun = 0)'
              : kin.fixedLink === 'carrier'
                ? 'Apply Fixed Carrier (ω_carrier = 0)'
                : 'Apply Fixed Planet (ω_planet = 0)'}
          </div>

          {kin.fixedLink === 'sun' && (
            <div className="mt-1 font-mono tabular-nums leading-relaxed space-y-0.5">
              <div>(ω_planet − ω_carrier) / (−ω_carrier) = K</div>
              <div>ω_planet − ω_carrier = −K·ω_carrier</div>
              <div>
                ω_planet / ω_carrier = 1 − K = 1 {kin.trainSign === 1 ? '−' : '+'} (N₁×N₃)/(N₂×N₄)
              </div>
              <div className={`font-semibold ${accentText}`}>
                = 1 {kin.trainSign === 1 ? '−' : '+'} {kAbsFrac} = {activeFrac}
              </div>
            </div>
          )}

          {kin.fixedLink === 'carrier' && (
            <div className="mt-1 font-mono tabular-nums leading-relaxed space-y-0.5">
              <div>(ω_planet − 0) / (ω_sun − 0) = K</div>
              <div>
                ω_planet / ω_sun = K = {kin.trainSign === 1 ? '' : '−'}(N₁×N₃)/(N₂×N₄)
              </div>
              <div className={`font-semibold ${accentText}`}>= {activeFrac}</div>
            </div>
          )}

          {kin.fixedLink === 'planet' && (
            <div className="mt-1 font-mono tabular-nums leading-relaxed space-y-0.5">
              <div>(0 − ω_carrier) / (ω_sun − ω_carrier) = K</div>
              <div>−ω_carrier = K·ω_sun − K·ω_carrier</div>
              <div>K·ω_sun = (K − 1)·ω_carrier</div>
              <div>
                ω_sun / ω_carrier = 1 − 1/K = 1 {kin.trainSign === 1 ? '−' : '+'} (N₂×N₄)/(N₁×N₃)
              </div>
              <div className={`font-semibold ${accentText}`}>
                = 1 {kin.trainSign === 1 ? '−' : '+'} {kInvAbsFrac} = {activeFrac}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
