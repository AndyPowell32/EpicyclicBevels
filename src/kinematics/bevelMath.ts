export type GearPlacement = 'inside' | 'outside';
export type OutputPlacement = 'top' | 'bottom';
export type FixedLink = 'sun' | 'carrier' | 'planet';

export interface BevelGearParams {
  teeth1: number; // Sun gear tooth count (N1)
  teeth2: number; // Rolling pinion gear tooth count (N2)
  outerRadius: number; // Primary outer cone distance R_outer
  innerRadius: number; // Primary inner cone distance R_inner
  teeth3: number; // Secondary driver gear tooth count (N3, keyed to Gear 2 shaft)
  teeth4: number; // Planet gear tooth count (N4, 90° bevel pair at carrier end)
  rollingPosition: GearPlacement; // Gear 2 inside (O2-side) vs outside (far side) of O1
  driverPosition: GearPlacement; // Gear 3 inside (O1-side) vs outside (far side) of O2
  outputPosition: OutputPlacement; // Planet Gear 4 top (+Y) vs bottom (-Y) of carrier end shaft
  fixedLink: FixedLink; // Which coaxial/end link is held stationary in world space
}

export interface BevelKinematics {
  teeth1: number;
  teeth2: number;
  rollingPosition: GearPlacement;
  driverPosition: GearPlacement;
  outputPosition: OutputPlacement;
  fixedLink: FixedLink;
  shaftAngleRad: number; // Fixed 90° (PI / 2)
  shaftAngleDeg: number; // Fixed 90
  delta1: number; // Pitch cone half-angle of Gear 1 (radians)
  delta2: number; // Pitch cone half-angle of Gear 2 (radians)
  delta1Deg: number;
  delta2Deg: number;
  gearRatio: number; // N1 / N2
  linearModule: number; // Shared outer transverse module across all 4 gears
  toothPitch: number; // Shared outer circular tooth pitch (PI * linearModule) across all 4 gears
  sphericalModule: number;
  addendumAngle: number;
  dedendumAngle: number;
  outerRadius: number;
  innerRadius: number;
  pitchRadius1: number;
  pitchRadius2: number;
  pitchHeight1: number;

  // Secondary bevel pair (90° orthogonal bevel pair at apex O2, matched tooth pitch)
  teeth3: number;
  teeth4: number;
  delta3: number;
  delta4: number;
  delta3Deg: number;
  delta4Deg: number;
  secondaryRatio: number; // N3 / N4
  compoundRatio: number; // (N1 / N2) * (N3 / N4)
  sphericalModule2: number;
  addendumAngle2: number;
  dedendumAngle2: number;
  outerRadius2: number;
  innerRadius2: number;
  pitchRadius3: number;
  pitchRadius4: number;
  apex2Distance: number; // Distance D2 from O1 to O2 along radial carrier axis (+X_orbit)

  // Speed ratios (Output / Carrier and active inversion ratio)
  trainSign: 1 | -1; // +1 when Rolling & End Driver match (both inside or both outside), -1 when opposite
  signedTrainRatio: number; // K = trainSign * (N1 * N3) / (N2 * N4)
  signedTrainNumerator: number;
  signedTrainDenominator: number;
  outputToCarrierNumerator: number; // Simplified signed numerator of omega_4_world / omega_carrier (Fixed Sun)
  outputToCarrierDenominator: number; // Simplified positive denominator of omega_4_world / omega_carrier (Fixed Sun)
  carrierToOutputNumerator: number;
  carrierToOutputDenominator: number;
  carrierToOutputSpeedRatio: number | null;
  worldOutputToCarrierRatio: number;
  activeRatioTitle: string;
  activeRatioNumerator: number;
  activeRatioDenominator: number;
  activeRatioDecimal: number;
  activeRatioFormulaSymbolic: string;
  activeRatioFormulaNumeric: string;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

/**
 * Computes exact 90° spherical bevel gear pitch cone angles and meshing proportions
 * ensuring all four gears share the exact same outer circular tooth pitch.
 */
export function computeBevelKinematics(params: BevelGearParams): BevelKinematics {
  const teeth1 = Math.max(12, Math.round(params.teeth1));
  const teeth2 = Math.max(8, Math.round(params.teeth2));
  const rollingPosition = params.rollingPosition;
  const driverPosition = params.driverPosition;
  const outputPosition = params.outputPosition;
  const fixedLink = params.fixedLink;

  const sigma = Math.PI / 2;
  const delta1 = Math.atan2(teeth1, teeth2);
  const delta2 = sigma - delta1;

  const outerRadius = params.outerRadius;
  const innerRadius = params.innerRadius;

  // Shared outer transverse module and circular tooth pitch across all 4 gears
  const linearModule = (2 * outerRadius * Math.sin(delta1)) / teeth1;
  const toothPitch = Math.PI * linearModule;

  const sphericalModule = linearModule / outerRadius;
  const addendumAngle = 0.84 * sphericalModule;
  const dedendumAngle = 1.04 * sphericalModule;

  // Secondary orthogonal (90°) bevel pair sized to match the exact same linearModule & toothPitch
  const teeth3 = Math.max(8, Math.round(params.teeth3));
  const teeth4 = Math.max(8, Math.round(params.teeth4));
  const delta3 = Math.atan2(teeth3, teeth4);
  const delta4 = sigma - delta3;

  const outerRadius2 = 0.5 * linearModule * Math.hypot(teeth3, teeth4);
  const faceWidth1 = outerRadius - innerRadius;
  const faceWidth2 = Math.min(faceWidth1, outerRadius2 * 0.26);
  const innerRadius2 = outerRadius2 - faceWidth2;

  const sphericalModule2 = linearModule / outerRadius2;
  const addendumAngle2 = 0.84 * sphericalModule2;
  const dedendumAngle2 = 1.04 * sphericalModule2;

  // Note: because delta1 + delta2 = 90 deg, outerRadius * cos(delta2) == outerRadius * sin(delta1).
  const apex2Distance =
    driverPosition === 'inside'
      ? outerRadius * Math.cos(delta2) + outerRadius2 * Math.cos(delta3) + 1.05
      : outerRadius * Math.cos(delta2) + outerRadius2 * Math.sin(delta4) + 0.95;

  const rollSign: 1 | -1 = rollingPosition === 'inside' ? 1 : -1;
  const drvSign: 1 | -1 = driverPosition === 'inside' ? 1 : -1;
  const outSign: 1 | -1 = outputPosition === 'top' ? 1 : -1;
  const trainSign: 1 | -1 = (rollSign * drvSign * outSign) as 1 | -1;

  const compoundRatio = (teeth1 / teeth2) * (teeth3 / teeth4);
  const signedTrainRatio = trainSign * compoundRatio;
  const worldOutputToCarrierRatio = 1 - signedTrainRatio;

  const rawTrainNum = trainSign * teeth1 * teeth3;
  const rawTrainDen = teeth2 * teeth4;
  const trainGcd = gcd(rawTrainNum, rawTrainDen);
  const signedTrainNumerator = rawTrainNum / trainGcd;
  const signedTrainDenominator = rawTrainDen / trainGcd;

  const rawCarrierNum = teeth2 * teeth4;
  const rawOutputDen = teeth2 * teeth4 - trainSign * teeth1 * teeth3;
  const divisor = rawOutputDen === 0 ? rawCarrierNum : gcd(rawCarrierNum, rawOutputDen);
  const carrierToOutputNumerator = rawCarrierNum / divisor;
  const carrierToOutputDenominator = rawOutputDen / divisor;
  const carrierToOutputSpeedRatio =
    rawOutputDen === 0 ? null : rawCarrierNum / rawOutputDen;

  let activeRatioTitle = 'Planet / Carrier Speed Ratio';
  let activeRatioNumerator = carrierToOutputDenominator;
  let activeRatioDenominator = carrierToOutputNumerator;
  let activeRatioDecimal = worldOutputToCarrierRatio;
  let activeRatioFormulaSymbolic = `1 ${trainSign === 1 ? '−' : '+'} (N₁×N₃)/(N₂×N₄)`;
  let activeRatioFormulaNumeric = `= 1 ${trainSign === 1 ? '−' : '+'} (${teeth1}×${teeth3})/(${teeth2}×${teeth4})`;

  if (fixedLink === 'carrier') {
    const rawNum = trainSign * teeth1 * teeth3;
    const rawDen = teeth2 * teeth4;
    const d = gcd(rawNum, rawDen);
    activeRatioTitle = 'Planet / Sun Speed Ratio';
    activeRatioNumerator = rawNum / d;
    activeRatioDenominator = rawDen / d;
    activeRatioDecimal = signedTrainRatio;
    activeRatioFormulaSymbolic = `${trainSign === 1 ? '' : '−'}(N₁×N₃)/(N₂×N₄)`;
    activeRatioFormulaNumeric = `= ${trainSign === 1 ? '' : '−'}(${teeth1}×${teeth3})/(${teeth2}×${teeth4})`;
  } else if (fixedLink === 'planet') {
    const rawNum = teeth1 * teeth3 - trainSign * teeth2 * teeth4;
    const rawDen = teeth1 * teeth3;
    const d = rawNum === 0 ? rawDen : gcd(rawNum, rawDen);
    activeRatioTitle = 'Sun / Carrier Speed Ratio';
    activeRatioNumerator = rawNum / d;
    activeRatioDenominator = rawDen / d;
    activeRatioDecimal = 1 - 1 / signedTrainRatio;
    activeRatioFormulaSymbolic = `1 ${trainSign === 1 ? '−' : '+'} (N₂×N₄)/(N₁×N₃)`;
    activeRatioFormulaNumeric = `= 1 ${trainSign === 1 ? '−' : '+'} (${teeth2}×${teeth4})/(${teeth1}×${teeth3})`;
  }

  return {
    teeth1,
    teeth2,
    rollingPosition,
    driverPosition,
    outputPosition,
    fixedLink,
    shaftAngleRad: sigma,
    shaftAngleDeg: 90,
    delta1,
    delta2,
    delta1Deg: (delta1 * 180) / Math.PI,
    delta2Deg: (delta2 * 180) / Math.PI,
    gearRatio: teeth1 / teeth2,
    linearModule,
    toothPitch,
    sphericalModule,
    addendumAngle,
    dedendumAngle,
    outerRadius,
    innerRadius,
    pitchRadius1: outerRadius * Math.sin(delta1),
    pitchRadius2: outerRadius * Math.sin(delta2),
    pitchHeight1: outerRadius * Math.cos(delta1),

    teeth3,
    teeth4,
    delta3,
    delta4,
    delta3Deg: (delta3 * 180) / Math.PI,
    delta4Deg: (delta4 * 180) / Math.PI,
    secondaryRatio: teeth3 / teeth4,
    compoundRatio,
    sphericalModule2,
    addendumAngle2,
    dedendumAngle2,
    outerRadius2,
    innerRadius2,
    pitchRadius3: outerRadius2 * Math.sin(delta3),
    pitchRadius4: outerRadius2 * Math.sin(delta4),
    apex2Distance,

    trainSign,
    signedTrainRatio,
    signedTrainNumerator,
    signedTrainDenominator,
    outputToCarrierNumerator: carrierToOutputDenominator,
    outputToCarrierDenominator: carrierToOutputNumerator,
    carrierToOutputNumerator,
    carrierToOutputDenominator,
    carrierToOutputSpeedRatio,
    worldOutputToCarrierRatio,
    activeRatioTitle,
    activeRatioNumerator,
    activeRatioDenominator,
    activeRatioDecimal,
    activeRatioFormulaSymbolic,
    activeRatioFormulaNumeric,
  };
}

/**
 * Pure-rolling local spin angle theta2 (rad) of Gear 2 around its own +Y_g2 axis.
 */
export function computeRollingSpinAngle(phi: number, kin: BevelKinematics): number {
  return -phi * kin.gearRatio + Math.PI / kin.teeth2;
}

/**
 * Connecting shaft rotation angle (rad) around the outward radial axis (+Y_tilt = +X_orbit).
 * Moving Gear 2 from inside (+X_orbit) to outside (-X_orbit) of O1 reverses the shaft spin.
 */
export function computeShaftSpinAngle(phi: number, kin: BevelKinematics): number {
  const theta2 = computeRollingSpinAngle(phi, kin);
  return kin.rollingPosition === 'inside' ? theta2 : -theta2;
}

/**
 * Exact meshing spin angle theta4 (rad) of secondary output Gear 4 around its local +Y_g4 axis (+Y_world).
 * Reverses direction when the end driver Gear 3 sits on the outside (+Y_tilt) vs inside (-Y_tilt) of O2.
 */
export function computeSecondarySpinAngle(phi: number, kin: BevelKinematics): number {
  const thetaShaft = computeShaftSpinAngle(phi, kin);
  const sign = kin.driverPosition === 'inside' ? 1 : -1;
  return sign * thetaShaft * kin.secondaryRatio + Math.PI / kin.teeth4;
}

/**
 * Transforms a point in gear2TiltGroup coordinates (rotZ = -PI/2) into world space at orbit angle phi.
 */
function tiltLocalToWorld(
  lx: number,
  ly: number,
  lz: number,
  phi: number,
  out: { x: number; y: number; z: number }
): void {
  const ox = ly;
  const oy = -lx;
  const oz = lz;

  const cp = Math.cos(phi);
  const sp = Math.sin(phi);
  out.x = ox * cp + oz * sp;
  out.y = oy;
  out.z = -ox * sp + oz * cp;
}

/**
 * Transforms a point from rootGroup (Fixed Sun) space into world space for the active fixedLink.
 */
function rootLocalToWorld(
  rx: number,
  ry: number,
  rz: number,
  alpha: number,
  kin: BevelKinematics,
  out: { x: number; y: number; z: number }
): void {
  if (kin.fixedLink === 'sun') {
    out.x = rx;
    out.y = ry;
    out.z = rz;
    return;
  }

  if (kin.fixedLink === 'carrier') {
    const c = Math.cos(-alpha);
    const s = Math.sin(-alpha);
    out.x = rx * c + rz * s;
    out.y = ry;
    out.z = -rx * s + rz * c;
    return;
  }

  // fixedLink === 'planet': Sun remains centered at origin and rootGroup rotates by -(1 - K) * alpha
  const k = kin.signedTrainRatio;
  const rotY = -(1 - k) * alpha;
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);

  out.x = rx * c + rz * s;
  out.y = ry;
  out.z = -rx * s + rz * c;
}

/**
 * World-space position of Gear 2's outer rim tracer pin as a function of relative carrier angle alpha.
 */
export function computeTracerWorldPoint(
  alpha: number,
  kin: BevelKinematics,
  out: { x: number; y: number; z: number }
): void {
  const theta2 = computeRollingSpinAngle(alpha, kin);
  const r = kin.outerRadius * 1.015;
  const psi = kin.delta2 + kin.addendumAngle * 0.5;

  const gx = r * Math.sin(psi) * Math.cos(theta2);
  const gy = r * Math.cos(psi);
  const gz = -r * Math.sin(psi) * Math.sin(theta2);

  const lx = gx;
  const ly = kin.rollingPosition === 'inside' ? gy : -gy;
  const lz = kin.rollingPosition === 'inside' ? gz : -gz;

  tiltLocalToWorld(lx, ly, lz, alpha, out);
  rootLocalToWorld(out.x, out.y, out.z, alpha, kin, out);
}

/**
 * World-space position of Gear 4's outer rim tracer pin (compound 3D epicyclic locus).
 */
export function computeSecondaryTracerWorldPoint(
  alpha: number,
  kin: BevelKinematics,
  out: { x: number; y: number; z: number }
): void {
  const theta4 = computeSecondarySpinAngle(alpha, kin);
  const r = kin.outerRadius2 * 1.02;
  const psi = kin.delta4 + kin.addendumAngle2 * 0.5;

  const lx = r * Math.sin(psi) * Math.cos(theta4);
  const ly = r * Math.cos(psi);
  const lz = -r * Math.sin(psi) * Math.sin(theta4);

  const outSign = kin.outputPosition === 'top' ? 1 : -1;
  const drvSign = kin.driverPosition === 'inside' ? 1 : -1;
  const p2x = -outSign * ly;
  const p2y = -drvSign * lx;
  const p2z = -outSign * drvSign * lz;

  tiltLocalToWorld(p2x, p2y + kin.apex2Distance, p2z, alpha, out);
  rootLocalToWorld(out.x, out.y, out.z, alpha, kin, out);
}
