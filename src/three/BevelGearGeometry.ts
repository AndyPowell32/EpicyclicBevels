import * as THREE from 'three';
import { BevelKinematics } from '../kinematics/bevelMath';

export interface BevelStageSpec {
  innerRadius: number;
  outerRadius: number;
  sphericalModule: number;
  addendumAngle: number;
  dedendumAngle: number;
  boreRadius: number;
  rimThickness: number;
}

export function getPrimaryStageSpec(kin: BevelKinematics, isGear1: boolean): BevelStageSpec {
  return {
    innerRadius: kin.innerRadius,
    outerRadius: kin.outerRadius,
    sphericalModule: kin.sphericalModule,
    addendumAngle: kin.addendumAngle,
    dedendumAngle: kin.dedendumAngle,
    boreRadius: isGear1 ? 0.22 : 0.14,
    rimThickness: isGear1 ? 0.06 : 0.05,
  };
}

export function getSecondaryStageSpec(kin: BevelKinematics): BevelStageSpec {
  return {
    innerRadius: kin.innerRadius2,
    outerRadius: kin.outerRadius2,
    sphericalModule: kin.sphericalModule2,
    addendumAngle: kin.addendumAngle2,
    dedendumAngle: kin.dedendumAngle2,
    boreRadius: Math.min(0.14, Math.max(0.06, kin.outerRadius2 * 0.055)),
    rimThickness: Math.min(0.06, Math.max(0.032, kin.outerRadius2 * 0.022)),
  };
}

/**
 * Generates a thin-rimmed, watertight procedural 3D straight bevel gear
 * whose pitch cone apex lies at (0, 0, 0) and whose body opens along +Y_local.
 * Supports both external (internal = false) and internal ring (internal = true) gears.
 */
export function createBevelToothRingGeometry(
  teeth: number,
  delta: number,
  spec: BevelStageSpec,
  internal = false
): THREE.BufferGeometry {
  const rIn = spec.innerRadius;
  const rOut = spec.outerRadius;
  const mu = spec.sphericalModule;
  const thetaA = spec.addendumAngle;
  const thetaD = spec.dedendumAngle;

  const pitchArc = (2 * Math.PI * Math.sin(delta)) / teeth;
  const halfPitchArc = 0.238 * pitchArc;
  const minTipHalfArc = 0.065 * pitchArc;
  const pressureAngle = (20 * Math.PI) / 180;
  const tanAlpha = Math.tan(pressureAngle);

  const webPsi = internal
    ? Math.min(Math.PI - 0.06, delta + thetaD + 0.55 * mu)
    : Math.max(0.06, delta - thetaD - 0.52 * mu);

  const psiRoot = internal
    ? Math.min(Math.PI - 0.1, delta + thetaD)
    : Math.max(0.08, delta - thetaD);
  const psiTip = internal
    ? Math.max(0.08, delta - thetaA)
    : Math.min(Math.PI - 0.08, delta + thetaA);

  interface ProfilePt {
    psi: number;
    beta: number;
  }

  const toothWidthAt = (psi: number): number => {
    const u = internal ? delta - psi : psi - delta;
    const arc =
      halfPitchArc -
      u * tanAlpha -
      0.06 * mu * (u / Math.max(mu, 1e-4)) * (u / Math.max(mu, 1e-4));
    const clampedArc = Math.max(minTipHalfArc, arc);
    return Math.min(0.46 * ((2 * Math.PI) / teeth), clampedArc / Math.max(Math.sin(psi), 0.08));
  };

  const halfPitchBeta = Math.PI / teeth;
  const psiFillet = psiRoot + 0.18 * (delta - psiRoot);
  const psiPitch = delta;
  const psiUpper = delta + 0.55 * (psiTip - delta);
  const psiChamfer = psiTip - 0.08 * (psiTip - delta);

  const bFillet = Math.min(halfPitchBeta * 0.88, toothWidthAt(psiFillet) * 1.12);
  const bRootCorner = Math.min(halfPitchBeta * 0.94, bFillet * 1.07);
  const bPitch = toothWidthAt(psiPitch);
  const bUpper = toothWidthAt(psiUpper);
  const bChamfer = toothWidthAt(psiChamfer);
  const bTip = Math.max((minTipHalfArc / Math.sin(psiTip)) * 0.82, bChamfer * 0.84);

  const singleTooth: ProfilePt[] = [
    { psi: psiRoot, beta: -halfPitchBeta },
    { psi: psiRoot, beta: -bRootCorner },
    { psi: psiFillet, beta: -bFillet },
    { psi: psiPitch, beta: -bPitch },
    { psi: psiUpper, beta: -bUpper },
    { psi: psiChamfer, beta: -bChamfer },
    { psi: psiTip, beta: -bTip },
    { psi: psiTip, beta: +bTip },
    { psi: psiChamfer, beta: +bChamfer },
    { psi: psiUpper, beta: +bUpper },
    { psi: psiPitch, beta: +bPitch },
    { psi: psiFillet, beta: +bFillet },
    { psi: psiRoot, beta: +bRootCorner },
  ];

  const ringProfile: ProfilePt[] = [];
  const stepBeta = (2 * Math.PI) / teeth;
  for (let k = 0; k < teeth; k++) {
    const centerBeta = k * stepBeta;
    for (let j = 0; j < singleTooth.length; j++) {
      ringProfile.push({
        psi: singleTooth[j].psi,
        beta: centerBeta + singleTooth[j].beta,
      });
    }
  }

  const nPts = ringProfile.length;
  const positions: number[] = [];
  const pushVertex = (r: number, psi: number, beta: number): number => {
    const sinP = Math.sin(psi);
    const cosP = Math.cos(psi);
    const x = r * sinP * Math.cos(beta);
    const y = r * cosP;
    const z = -r * sinP * Math.sin(beta);
    positions.push(x, y, z);
    return positions.length / 3 - 1;
  };

  const toeIdx: number[] = [];
  const heelIdx: number[] = [];
  const webInIdx: number[] = [];
  const webOutIdx: number[] = [];

  for (let i = 0; i < nPts; i++) {
    const { psi, beta } = ringProfile[i];
    const u = internal ? delta - psi : psi - delta;
    const heelR = rOut * (1 - 0.14 * Math.tan(Math.min(delta, 1.35)) * u);
    const toeR = rIn * (1 - 0.08 * Math.tan(Math.min(delta, 1.35)) * u);

    toeIdx.push(pushVertex(toeR, psi, beta));
    heelIdx.push(pushVertex(heelR, psi, beta));
    webInIdx.push(pushVertex(rIn, webPsi, beta));
    webOutIdx.push(pushVertex(rOut * 0.992, webPsi, beta));
  }

  const indices: number[] = [];
  const addQuad = (a: number, b: number, c: number, d: number) => {
    if (internal) {
      indices.push(a, d, c, a, c, b);
    } else {
      indices.push(a, b, c, a, c, d);
    }
  };

  for (let i = 0; i < nPts; i++) {
    const next = (i + 1) % nPts;
    addQuad(toeIdx[i], toeIdx[next], heelIdx[next], heelIdx[i]);
    addQuad(webOutIdx[i], heelIdx[i], heelIdx[next], webOutIdx[next]);
    addQuad(webInIdx[i], webInIdx[next], toeIdx[next], toeIdx[i]);
    addQuad(webInIdx[i], webOutIdx[i], webOutIdx[next], webInIdx[next]);
  }

  const rawGeo = new THREE.BufferGeometry();
  rawGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  rawGeo.setIndex(indices);

  const crispGeo = rawGeo.toNonIndexed();
  rawGeo.dispose();
  crispGeo.computeVertexNormals();
  return crispGeo;
}

/**
 * Creates a slim conical web (external) or open outer ring collar (internal).
 */
export function createThinGearWebGeometry(
  delta: number,
  spec: BevelStageSpec,
  internal = false
): THREE.BufferGeometry {
  const rIn = spec.innerRadius;
  const rOut = spec.outerRadius;

  if (internal) {
    const webPsi = Math.min(Math.PI - 0.06, delta + spec.dedendumAngle + 0.55 * spec.sphericalModule);
    const outerPsi = Math.min(Math.PI - 0.04, webPsi + 0.05);
    const webInR = rIn * Math.sin(webPsi) * 0.995;
    const webInY = rIn * Math.cos(webPsi);
    const webOutR = rOut * 0.992 * Math.sin(webPsi) * 0.995;
    const webOutY = rOut * 0.992 * Math.cos(webPsi);

    const extInR = rIn * Math.sin(outerPsi) * 1.03;
    const extInY = rIn * Math.cos(outerPsi) - 0.04;
    const extOutR = rOut * Math.sin(outerPsi) * 1.03;
    const extOutY = rOut * Math.cos(outerPsi) - 0.04;

    const pts: THREE.Vector2[] = [
      new THREE.Vector2(webInR, webInY),
      new THREE.Vector2(webOutR, webOutY),
      new THREE.Vector2(extOutR, extOutY),
      new THREE.Vector2(extInR, extInY),
      new THREE.Vector2(webInR, webInY),
    ];
    const geo = new THREE.LatheGeometry(pts, 56);
    geo.computeVertexNormals();
    return geo;
  }

  const webPsi = Math.max(0.06, delta - spec.dedendumAngle - 0.52 * spec.sphericalModule);

  const webInR = rIn * Math.sin(webPsi) * 1.008;
  const webInY = rIn * Math.cos(webPsi);
  const webOutR = rOut * 0.992 * Math.sin(webPsi) * 1.008;
  const webOutY = rOut * 0.992 * Math.cos(webPsi);

  const boreR = Math.min(webInR * 0.45, spec.boreRadius);
  const t = spec.rimThickness;
  const midY = (webInY + webOutY) * 0.5;

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(boreR, midY - t),
    new THREE.Vector2(webInR, webInY),
    new THREE.Vector2(webOutR, webOutY),
    new THREE.Vector2(webOutR * 0.94, webOutY + t * 0.65),
    new THREE.Vector2(boreR * 1.65, midY + t),
    new THREE.Vector2(boreR, midY + t),
    new THREE.Vector2(boreR, midY - t),
  ];

  const geo = new THREE.LatheGeometry(pts, 48);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a clean wireframe pitch cone visualization converging to apex (0,0,0).
 */
export function createPitchConeLines(
  delta: number,
  maxRadius: number,
  radialDivisions = 16
): THREE.BufferGeometry {
  const positions: number[] = [];
  const sinD = Math.sin(delta);
  const cosD = Math.cos(delta);

  for (let i = 0; i < radialDivisions; i++) {
    const beta = (i / radialDivisions) * Math.PI * 2;
    const x = maxRadius * sinD * Math.cos(beta);
    const y = maxRadius * cosD;
    const z = -maxRadius * sinD * Math.sin(beta);
    positions.push(0, 0, 0, x, y, z);
  }

  const ringFractions = [0.6, 1.0];
  const circleSegs = 64;
  for (const frac of ringFractions) {
    const r = maxRadius * frac;
    for (let i = 0; i < circleSegs; i++) {
      const b0 = (i / circleSegs) * Math.PI * 2;
      const b1 = ((i + 1) / circleSegs) * Math.PI * 2;
      positions.push(
        r * sinD * Math.cos(b0),
        r * cosD,
        -r * sinD * Math.sin(b0),
        r * sinD * Math.cos(b1),
        r * cosD,
        -r * sinD * Math.sin(b1)
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

export function createPitchConeSurface(delta: number, maxRadius: number): THREE.BufferGeometry {
  const r = maxRadius * Math.sin(delta);
  const h = maxRadius * Math.cos(delta);
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(r, h)];
  const geo = new THREE.LatheGeometry(pts, 64);
  geo.computeVertexNormals();
  return geo;
}
