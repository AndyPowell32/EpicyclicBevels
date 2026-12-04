import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  BevelGearParams,
  BevelKinematics,
  computeBevelKinematics,
  computeRollingSpinAngle,
  computeSecondarySpinAngle,
  computeSecondaryTracerWorldPoint,
  computeShaftSpinAngle,
  computeTracerWorldPoint,
} from '../kinematics/bevelMath';
import {
  createBevelToothRingGeometry,
  createThinGearWebGeometry,
  getPrimaryStageSpec,
  getSecondaryStageSpec,
} from './BevelGearGeometry';

export type DrawingTheme = 'light' | 'dark';
export type CameraPreset = 'plan' | 'iso' | 'side' | 'mesh' | 'endPair';

export interface DrawingLayers {
  locusTrace: boolean;
  inkEdges: boolean;
}

export interface SimulationSnapshot {
  phiDeg: number;
  theta2Deg: number;
  theta4Deg: number;
  kinematics: BevelKinematics;
}

interface ThemePalette {
  gear1Color: number;
  gear1WebColor: number;
  gear2Color: number;
  gear2WebColor: number;
  gear3Color: number;
  gear4Color: number;
  gear4WebColor: number;
  shaftColor: number;
  carrierColor: number;
  carrierEdgeColor: number;
  edge1Color: number;
  edge2Color: number;
  edge4Color: number;
  cone1Color: number;
  cone2Color: number;
  contactColor: number;
  traceColor: number;
  trace2Color: number;
  axisColor: number;
}

const THEME_PALETTES: Record<DrawingTheme, ThemePalette> = {
  light: {
    gear1Color: 0xbae6fd,
    gear1WebColor: 0xe0f2fe,
    gear2Color: 0xfde68a,
    gear2WebColor: 0xfef3c7,
    gear3Color: 0xfde68a,
    gear4Color: 0x99f6e4,
    gear4WebColor: 0xccfbf1,
    shaftColor: 0x64748b,
    carrierColor: 0xe2e8f0,
    carrierEdgeColor: 0x475569,
    edge1Color: 0x0369a1,
    edge2Color: 0xb45309,
    edge4Color: 0x0f766e,
    cone1Color: 0x0284c7,
    cone2Color: 0x0d9488,
    contactColor: 0xdc2626,
    traceColor: 0xdc2626,
    trace2Color: 0x0d9488,
    axisColor: 0x64748b,
  },
  dark: {
    gear1Color: 0x0369a1,
    gear1WebColor: 0x0c4a6e,
    gear2Color: 0xd97706,
    gear2WebColor: 0x92400e,
    gear3Color: 0xd97706,
    gear4Color: 0x0d9488,
    gear4WebColor: 0x115e59,
    shaftColor: 0x94a3b8,
    carrierColor: 0x334155,
    carrierEdgeColor: 0x94a3b8,
    edge1Color: 0x7dd3fc,
    edge2Color: 0xfde68a,
    edge4Color: 0x5eead4,
    cone1Color: 0x38bdf8,
    cone2Color: 0x2dd4bf,
    contactColor: 0xf87171,
    traceColor: 0xf87171,
    trace2Color: 0x2dd4bf,
    axisColor: 0x94a3b8,
  },
};

const MAX_TRACE_POINTS = 3200;

const _tracerPt = { x: 0, y: 0, z: 0 };
const _basisMat = new THREE.Matrix4();
const _offsetVec = new THREE.Vector3();
const _endSph = new THREE.Spherical();

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class BevelSceneManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private orthoHalfHeight = 9.4;

  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();

  private params: BevelGearParams;
  private kinematics: BevelKinematics;
  private phi = -0.42;
  private speed = (7 * 2 * Math.PI) / 60;
  private playing = true;
  private direction: 1 | -1 = -1;
  private theme: DrawingTheme = 'light';
  private layers: DrawingLayers = {
    locusTrace: true,
    inkEdges: true,
  };

  private cameraTransitionActive = false;
  private currentCameraPreset: CameraPreset = 'plan';
  private desiredCamPos = new THREE.Vector3(-0.01, 22, 0);
  private desiredCamTarget = new THREE.Vector3(0, -0.35, 0);
  private desiredZoom = 1;
  private transStartSph = new THREE.Spherical();
  private transEndSph = new THREE.Spherical();
  private transStartTarget = new THREE.Vector3();
  private transStartZoom = 1;
  private transDeltaTheta = 0;
  private transElapsed = 0;
  private readonly transDuration = 0.55;

  private rootGroup = new THREE.Group();
  private gear1Group = new THREE.Group();
  private orbitGroup = new THREE.Group();
  private gear2TiltGroup = new THREE.Group();
  private gear2Holder = new THREE.Group();
  private gear2SpinGroup = new THREE.Group();
  private shaftSpinGroup = new THREE.Group();
  private pair2Group = new THREE.Group();
  private gear3Holder = new THREE.Group();
  private gear3SpinGroup = new THREE.Group();
  private gear4Holder = new THREE.Group();
  private gear4SpinGroup = new THREE.Group();
  private carrierGroup = new THREE.Group();
  private constructionGroup = new THREE.Group();

  private matGear1!: THREE.MeshLambertMaterial;
  private matGear1Web!: THREE.MeshLambertMaterial;
  private matGear2!: THREE.MeshLambertMaterial;
  private matGear2Web!: THREE.MeshLambertMaterial;
  private matGear3!: THREE.MeshLambertMaterial;
  private matGear4!: THREE.MeshLambertMaterial;
  private matGear4Web!: THREE.MeshLambertMaterial;
  private matShaft!: THREE.MeshLambertMaterial;
  private matCarrier!: THREE.MeshLambertMaterial;
  private matCarrierEdge!: THREE.LineBasicMaterial;
  private matEdge1!: THREE.LineBasicMaterial;
  private matEdge2!: THREE.LineBasicMaterial;
  private matEdge4!: THREE.LineBasicMaterial;
  private matCone1Surf!: THREE.MeshBasicMaterial;
  private matCone2Surf!: THREE.MeshBasicMaterial;
  private matCone1Line!: THREE.LineBasicMaterial;
  private matCone2Line!: THREE.LineBasicMaterial;
  private matContact!: THREE.LineBasicMaterial;
  private matContactDot!: THREE.MeshBasicMaterial;
  private matTrace!: THREE.LineBasicMaterial;
  private matTrace2!: THREE.LineBasicMaterial;
  private matTrace2Dot!: THREE.MeshBasicMaterial;
  private matAxis!: THREE.LineBasicMaterial;

  private tracePositions = new Float32Array(MAX_TRACE_POINTS * 3);
  private traceGeo = new THREE.BufferGeometry();
  private traceLine!: THREE.Line;

  private trace2Positions = new Float32Array(MAX_TRACE_POINTS * 3);
  private trace2Geo = new THREE.BufferGeometry();
  private trace2Line!: THREE.Line;

  private traceCount = 0;
  private lastTracedPhi = Number.NaN;

  private gearGeometries: THREE.BufferGeometry[] = [];
  private onSnapshot?: (snap: SimulationSnapshot) => void;
  private onContextLostCb?: (lost: boolean) => void;
  private onCameraPresetChange?: (preset: CameraPreset) => void;
  private lastSnapshotEmit = 0;

  constructor(
    container: HTMLElement,
    initialParams: BevelGearParams,
    onSnapshot?: (snap: SimulationSnapshot) => void,
    onContextLost?: (lost: boolean) => void,
    onCameraPresetChange?: (preset: CameraPreset) => void
  ) {
    this.container = container;
    this.params = { ...initialParams };
    this.kinematics = computeBevelKinematics(this.params);
    this.onSnapshot = onSnapshot;
    this.onContextLostCb = onContextLost;
    this.onCameraPresetChange = onCameraPresetChange;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 800);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();

    const w = container.clientWidth || 1280;
    const h = container.clientHeight || 800;
    const aspect = w / h;
    this.orthoHalfHeight = this.computeTopHalfHeight(aspect);
    this.camera = new THREE.OrthographicCamera(
      -this.orthoHalfHeight * aspect,
      this.orthoHalfHeight * aspect,
      this.orthoHalfHeight,
      -this.orthoHalfHeight,
      -80,
      120
    );

    this.desiredCamPos.set(-0.01, 22, 0);
    this.desiredZoom = 1;
    this.camera.position.copy(this.desiredCamPos);
    this.camera.zoom = this.desiredZoom;
    this.camera.updateProjectionMatrix();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.desiredCamTarget);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minPolarAngle = 0;
    this.controls.maxPolarAngle = Math.PI * 0.85;
    this.controls.minZoom = 0.25;
    this.controls.maxZoom = 8;
    this.controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
      this.controls.enableDamping = !this.isSoftwareGl;
    });
    this.controls.addEventListener('change', () => {
      if (!this.cameraTransitionActive && this.currentCameraPreset === 'plan') {
        const polar = this.controls.getPolarAngle();
        const azimuth = this.controls.getAzimuthalAngle();
        const dAzimuth = Math.abs(
          Math.atan2(Math.sin(azimuth + Math.PI / 2), Math.cos(azimuth + Math.PI / 2))
        );
        if (polar > 0.008 || dAzimuth > 0.02) {
          this.currentCameraPreset = 'iso';
          this.onCameraPresetChange?.('iso');
        }
      }
    });
    this.controls.update();

    const ambient = new THREE.AmbientLight(0xffffff, 1.85);
    this.scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 0.85);
    keyLight.position.set(6, 12, 5);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.35);
    fillLight.position.set(-6, -4, -6);
    this.scene.add(fillLight);

    this.initMaterials();
    this.setupHierarchy();
    this.rebuildMechanism();
    this.applyTheme(this.theme);
    this.updateKinematicsPose();
    this.seedInitialTrace();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.emitSnapshot(true);
    this.startLoop();
  }

  private getViewportAspect(): number {
    const w = this.container.clientWidth || window.innerWidth || 1280;
    const h = this.container.clientHeight || window.innerHeight || 800;
    return w / Math.max(h, 1);
  }

  private computeTopHalfHeight(aspect: number): number {
    const k = this.kinematics;
    const farPlus = k.apex2Distance + k.outerRadius2 * Math.sin(k.delta4) + 0.55;
    const farMinus =
      k.rollingPosition === 'outside'
        ? k.outerRadius * Math.cos(k.delta2) + 0.75
        : k.outerRadius * Math.sin(k.delta1) + 0.4;
    const boundRadius = Math.max(7.2, Math.max(farPlus, farMinus) + 1.0);
    const fitY = boundRadius * 1.12;
    const fitX = (boundRadius * 1.12) / Math.max(aspect, 0.6);
    return Math.max(fitY, fitX);
  }

  private initMaterials(): void {
    const p = THEME_PALETTES[this.theme];
    const poly = {
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    };

    this.matGear1 = new THREE.MeshLambertMaterial({ color: p.gear1Color, ...poly });
    this.matGear1Web = new THREE.MeshLambertMaterial({ color: p.gear1WebColor, ...poly });
    this.matGear2 = new THREE.MeshLambertMaterial({ color: p.gear2Color, ...poly });
    this.matGear2Web = new THREE.MeshLambertMaterial({ color: p.gear2WebColor, ...poly });
    this.matGear3 = new THREE.MeshLambertMaterial({ color: p.gear3Color, ...poly });
    this.matGear4 = new THREE.MeshLambertMaterial({ color: p.gear4Color, ...poly });
    this.matGear4Web = new THREE.MeshLambertMaterial({ color: p.gear4WebColor, ...poly });
    this.matShaft = new THREE.MeshLambertMaterial({ color: p.shaftColor, ...poly });
    this.matCarrier = new THREE.MeshLambertMaterial({
      color: p.carrierColor,
      transparent: true,
      opacity: 0.92,
      ...poly,
    });

    this.matCarrierEdge = new THREE.LineBasicMaterial({ color: p.carrierEdgeColor });
    this.matEdge1 = new THREE.LineBasicMaterial({ color: p.edge1Color });
    this.matEdge2 = new THREE.LineBasicMaterial({ color: p.edge2Color });
    this.matEdge4 = new THREE.LineBasicMaterial({ color: p.edge4Color });

    this.matCone1Surf = new THREE.MeshBasicMaterial({
      color: p.cone1Color,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.matCone2Surf = new THREE.MeshBasicMaterial({
      color: p.cone2Color,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.matCone1Line = new THREE.LineBasicMaterial({
      color: p.cone1Color,
      transparent: true,
      opacity: 0.42,
    });
    this.matCone2Line = new THREE.LineBasicMaterial({
      color: p.cone2Color,
      transparent: true,
      opacity: 0.45,
    });

    this.matContact = new THREE.LineBasicMaterial({ color: p.contactColor });
    this.matContactDot = new THREE.MeshBasicMaterial({ color: p.contactColor });
    this.matTrace = new THREE.LineBasicMaterial({
      color: p.traceColor,
      transparent: true,
      opacity: 0.85,
    });
    this.matTrace2 = new THREE.LineBasicMaterial({
      color: p.trace2Color,
      transparent: true,
      opacity: 0.85,
    });
    this.matTrace2Dot = new THREE.MeshBasicMaterial({ color: p.trace2Color });
    this.matAxis = new THREE.LineBasicMaterial({
      color: p.axisColor,
      transparent: true,
      opacity: 0.48,
    });
  }

  private setupHierarchy(): void {
    this.scene.add(this.rootGroup);
    this.rootGroup.add(this.gear1Group);
    this.rootGroup.add(this.orbitGroup);
    this.rootGroup.add(this.constructionGroup);

    this.orbitGroup.add(this.gear2TiltGroup);
    this.orbitGroup.add(this.carrierGroup);
    this.gear2TiltGroup.add(this.gear2Holder);
    this.gear2Holder.add(this.gear2SpinGroup);
    this.gear2TiltGroup.add(this.shaftSpinGroup);

    this.gear2TiltGroup.add(this.pair2Group);
    this.pair2Group.add(this.gear3Holder);
    this.gear3Holder.add(this.gear3SpinGroup);

    this.pair2Group.add(this.gear4Holder);
    this.gear4Holder.add(this.gear4SpinGroup);

    this.traceGeo.setAttribute('position', new THREE.BufferAttribute(this.tracePositions, 3));
    this.traceGeo.setDrawRange(0, 0);
    this.traceLine = new THREE.Line(this.traceGeo, this.matTrace);
    this.traceLine.frustumCulled = false;
    this.scene.add(this.traceLine);

    this.trace2Geo.setAttribute('position', new THREE.BufferAttribute(this.trace2Positions, 3));
    this.trace2Geo.setDrawRange(0, 0);
    this.trace2Line = new THREE.Line(this.trace2Geo, this.matTrace2);
    this.trace2Line.frustumCulled = false;
    this.scene.add(this.trace2Line);
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
  }

  private disposeTrackedGeometries(): void {
    for (const g of this.gearGeometries) {
      g.dispose();
    }
    this.gearGeometries = [];
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.gearGeometries.push(geo);
    return geo;
  }

  private addGearParts(
    parent: THREE.Group,
    teeth: number,
    delta: number,
    spec: ReturnType<typeof getPrimaryStageSpec>,
    toothMat: THREE.Material,
    webMat: THREE.Material,
    edgeMat: THREE.LineBasicMaterial,
    internal = false
  ): void {
    const teethGeo = this.trackGeo(createBevelToothRingGeometry(teeth, delta, spec, internal));
    const teethMesh = new THREE.Mesh(teethGeo, toothMat);
    parent.add(teethMesh);

    const teethEdges = new THREE.LineSegments(
      this.trackGeo(new THREE.EdgesGeometry(teethGeo, 24)),
      edgeMat
    );
    teethEdges.visible = this.layers.inkEdges;
    teethEdges.name = 'inkEdge';
    parent.add(teethEdges);

    const webGeo = this.trackGeo(createThinGearWebGeometry(delta, spec, internal));
    const webMesh = new THREE.Mesh(webGeo, webMat);
    parent.add(webMesh);

    const webEdges = new THREE.LineSegments(
      this.trackGeo(new THREE.EdgesGeometry(webGeo, 32)),
      edgeMat
    );
    webEdges.visible = this.layers.inkEdges;
    webEdges.name = 'inkEdge';
    parent.add(webEdges);
  }

  private createArrowGeometry(arrowLen: number): THREE.ExtrudeGeometry {
    const tailX = -arrowLen * 0.24;
    const shoulderX = arrowLen * 0.36;
    const tipX = arrowLen * 0.76;
    const stemHalf = Math.max(0.032, arrowLen * 0.055);
    const headHalf = Math.max(0.11, arrowLen * 0.19);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(tailX, -stemHalf);
    arrowShape.lineTo(shoulderX, -stemHalf);
    arrowShape.lineTo(shoulderX, -headHalf);
    arrowShape.lineTo(tipX, 0);
    arrowShape.lineTo(shoulderX, headHalf);
    arrowShape.lineTo(shoulderX, stemHalf);
    arrowShape.lineTo(tailX, stemHalf);
    arrowShape.closePath();

    const arrowGeo = new THREE.ExtrudeGeometry(arrowShape, {
      depth: 0.05,
      bevelEnabled: false,
      curveSegments: 1,
    });
    arrowGeo.rotateX(-Math.PI / 2);
    arrowGeo.translate(0, -0.025, 0);
    return this.trackGeo(arrowGeo);
  }

  private rebuildMechanism(): void {
    this.kinematics = computeBevelKinematics(this.params);
    const kin = this.kinematics;
    const isRollingOutside = kin.rollingPosition === 'outside';
    const isDriverOutside = kin.driverPosition === 'outside';
    const isOutputBottom = kin.outputPosition === 'bottom';

    this.disposeTrackedGeometries();
    this.clearGroup(this.gear1Group);
    this.clearGroup(this.gear2SpinGroup);
    this.clearGroup(this.shaftSpinGroup);
    this.clearGroup(this.gear3SpinGroup);
    this.clearGroup(this.gear4SpinGroup);
    this.cleanupDynamicOverlays();

    // Orient Gear 1 downward (-Y_world), rotating 180 deg around Y_local when rolling gear is outside
    // so tooth 0 (beta1 = 0) aligns on -X_orbit for both even and odd tooth counts.
    if (isRollingOutside) {
      this.gear1Group.rotation.set(Math.PI, Math.PI, 0);
    } else {
      this.gear1Group.rotation.set(Math.PI, 0, 0);
    }

    // Horizontal radial shaft frame: +Y_tilt -> +X_orbit, +X_tilt -> -Y_world, +Z_tilt -> +Z_orbit
    this.gear2TiltGroup.rotation.set(0, 0, -Math.PI / 2);

    // Place Rolling Gear 2 on +X_orbit (inside, toward O2) or -X_orbit (outside, far side of O1)
    if (isRollingOutside) {
      this.gear2Holder.rotation.set(Math.PI, 0, 0);
    } else {
      this.gear2Holder.rotation.set(0, 0, 0);
    }

    this.pair2Group.position.set(0, kin.apex2Distance, 0);

    // Orient Gear 3 & Gear 4 holders inside pair2Group based on driverPosition and outputPosition
    const outSign = isOutputBottom ? -1 : 1;
    const drvSign = isDriverOutside ? -1 : 1;

    _basisMat.makeBasis(
      new THREE.Vector3(-outSign, 0, 0),
      new THREE.Vector3(0, -drvSign, 0),
      new THREE.Vector3(0, 0, outSign * drvSign)
    );
    this.gear3Holder.quaternion.setFromRotationMatrix(_basisMat);

    _basisMat.makeBasis(
      new THREE.Vector3(0, -drvSign, 0),
      new THREE.Vector3(-outSign, 0, 0),
      new THREE.Vector3(0, 0, -outSign * drvSign)
    );
    this.gear4Holder.quaternion.setFromRotationMatrix(_basisMat);

    const spec1 = getPrimaryStageSpec(kin, true);
    const spec2 = getPrimaryStageSpec(kin, false);
    const spec3 = getSecondaryStageSpec(kin);

    // --- 1. Stationary Base Gear 1 ---
    this.addGearParts(
      this.gear1Group,
      kin.teeth1,
      kin.delta1,
      spec1,
      this.matGear1,
      this.matGear1Web,
      this.matEdge1,
      false
    );

    const centerPinY = ((kin.innerRadius + kin.outerRadius) * 0.5) * Math.cos(kin.delta1);
    const pin1 = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 24)),
      this.matShaft
    );
    pin1.position.y = centerPinY;
    this.gear1Group.add(pin1);

    const g1WebPsi = Math.max(
      0.06,
      kin.delta1 - spec1.dedendumAngle - 0.52 * spec1.sphericalModule
    );
    const g1WebInR = spec1.innerRadius * Math.sin(g1WebPsi) * 1.008;
    const g1WebInY = spec1.innerRadius * Math.cos(g1WebPsi);
    const g1WebOutY = spec1.outerRadius * 0.992 * Math.cos(g1WebPsi);
    const g1MidY = (g1WebInY + g1WebOutY) * 0.5;
    const g1FaceY = Math.min(g1MidY - spec1.rimThickness, g1WebInY) - 0.03;

    const sunArrowLen = Math.max(0.55, Math.min(1.45, g1WebInR * 0.78));
    const sunArrowGeo = this.createArrowGeometry(sunArrowLen);
    const sunArrowMesh = new THREE.Mesh(sunArrowGeo, this.matGear1);
    sunArrowMesh.position.set(0, g1FaceY, 0);
    sunArrowMesh.rotation.y = isRollingOutside ? Math.PI : 0;
    const sunArrowEdge = new THREE.LineSegments(
      this.trackGeo(new THREE.EdgesGeometry(sunArrowGeo, 24)),
      this.matEdge1
    );
    sunArrowEdge.visible = this.layers.inkEdges;
    sunArrowEdge.name = 'inkEdge';
    sunArrowMesh.add(sunArrowEdge);
    this.gear1Group.add(sunArrowMesh);

    // --- 2. Rolling Gear 2 + Connecting Shaft along +Y_tilt (+X_orbit) ---
    this.addGearParts(
      this.gear2SpinGroup,
      kin.teeth2,
      kin.delta2,
      spec2,
      this.matGear2,
      this.matGear2Web,
      this.matEdge2,
      false
    );

    const g2ShaftStart = isRollingOutside
      ? -(kin.outerRadius * Math.cos(kin.delta2) + 0.56)
      : ((kin.innerRadius + kin.outerRadius) * 0.5) * Math.cos(kin.delta2) - 0.06;
    const g2ShaftEnd = isDriverOutside
      ? kin.apex2Distance + kin.outerRadius2 * Math.cos(kin.delta3) * 0.96
      : kin.apex2Distance - kin.innerRadius2 * Math.cos(kin.delta3) * 0.92;
    const g2ShaftLen = Math.max(0.8, g2ShaftEnd - g2ShaftStart);
    const g2Shaft = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.082, 0.082, g2ShaftLen, 20)),
      this.matShaft
    );
    g2Shaft.position.y = g2ShaftStart + g2ShaftLen / 2;
    this.shaftSpinGroup.add(g2Shaft);

    const splineMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.04, g2ShaftLen * 0.78, 0.04)),
      this.matContactDot
    );
    splineMesh.position.set(0.085, g2ShaftStart + g2ShaftLen * 0.5, 0);
    this.shaftSpinGroup.add(splineMesh);

    const tracerPsi = kin.delta2 + kin.addendumAngle * 0.5;
    const tracerR = kin.outerRadius * 1.015;
    const tracerMesh = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.062, 16, 16)),
      this.matContactDot
    );
    tracerMesh.position.set(tracerR * Math.sin(tracerPsi), tracerR * Math.cos(tracerPsi), 0);
    this.gear2SpinGroup.add(tracerMesh);

    // --- 3. Secondary Driver Gear 3 ---
    this.addGearParts(
      this.gear3SpinGroup,
      kin.teeth3,
      kin.delta3,
      spec3,
      this.matGear3,
      this.matGear2Web,
      this.matEdge2,
      false
    );

    // --- 4. Secondary Output Gear 4 ---
    this.addGearParts(
      this.gear4SpinGroup,
      kin.teeth4,
      kin.delta4,
      spec3,
      this.matGear4,
      this.matGear4Web,
      this.matEdge4,
      false
    );

    const g4WebPsi = Math.max(
      0.06,
      kin.delta4 - spec3.dedendumAngle - 0.52 * spec3.sphericalModule
    );
    const g4WebInR = spec3.innerRadius * Math.sin(g4WebPsi) * 1.008;
    const g4WebInY = spec3.innerRadius * Math.cos(g4WebPsi);
    const g4WebOutR = spec3.outerRadius * 0.992 * Math.sin(g4WebPsi) * 1.008;
    const g4WebOutY = spec3.outerRadius * 0.992 * Math.cos(g4WebPsi);
    const g4MidY = (g4WebInY + g4WebOutY) * 0.5;
    const g4RimTopY = g4WebOutY + spec3.rimThickness * 0.65;
    const g4HubTopY = g4MidY + spec3.rimThickness;
    const g4BoreR = Math.min(g4WebInR * 0.45, spec3.boreRadius);

    const arrowLen = isOutputBottom
      ? Math.max(0.42, Math.min(1.05, g4WebInR * 1.15))
      : Math.max(0.45, Math.min(1.05, g4WebOutR * 0.95));
    const arrowTipR = arrowLen * 0.76;
    const topConeFrac = THREE.MathUtils.clamp(
      (arrowTipR - g4BoreR * 1.65) / Math.max(0.01, g4WebOutR * 0.94 - g4BoreR * 1.65),
      0,
      1
    );
    const g4TopSurfAtTip = THREE.MathUtils.lerp(g4HubTopY, g4RimTopY, topConeFrac);
    const g4FaceY = isOutputBottom
      ? Math.min(g4MidY - spec3.rimThickness, g4WebInY) - 0.03
      : Math.max(g4HubTopY, g4TopSurfAtTip) + 0.03;

    const arrowGeo = this.createArrowGeometry(arrowLen);
    const arrowMesh = new THREE.Mesh(arrowGeo, this.matGear4);
    arrowMesh.position.set(0, g4FaceY, 0);
    const theta4AtZero = computeSecondarySpinAngle(0, kin);
    const targetPsiAtZero = isDriverOutside ? 0 : Math.PI;
    arrowMesh.rotation.y = targetPsiAtZero - theta4AtZero;
    const arrowEdge = new THREE.LineSegments(
      this.trackGeo(new THREE.EdgesGeometry(arrowGeo, 24)),
      this.matEdge4
    );
    arrowEdge.visible = this.layers.inkEdges;
    arrowEdge.name = 'inkEdge';
    arrowMesh.add(arrowEdge);
    this.gear4SpinGroup.add(arrowMesh);

    const tracer4Psi = kin.delta4 + kin.addendumAngle2 * 0.5;
    const tracer4R = kin.outerRadius2 * 1.02;
    const tracer4Mesh = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.055, 16, 16)),
      this.matTrace2Dot
    );
    tracer4Mesh.position.set(tracer4R * Math.sin(tracer4Psi), tracer4R * Math.cos(tracer4Psi), 0);
    this.gear4SpinGroup.add(tracer4Mesh);

    this.resetTrace();
  }

  private cleanupDynamicOverlays(): void {
    this.clearGroup(this.carrierGroup);
    this.clearGroup(this.constructionGroup);
    this.carrierGroup.visible = false;

    const keepInOrbit = new Set<THREE.Object3D>([this.gear2TiltGroup, this.carrierGroup]);
    for (let i = this.orbitGroup.children.length - 1; i >= 0; i--) {
      const child = this.orbitGroup.children[i];
      if (!keepInOrbit.has(child)) this.orbitGroup.remove(child);
    }

    const keepInTilt = new Set<THREE.Object3D>([
      this.gear2Holder,
      this.shaftSpinGroup,
      this.pair2Group,
    ]);
    for (let i = this.gear2TiltGroup.children.length - 1; i >= 0; i--) {
      const child = this.gear2TiltGroup.children[i];
      if (!keepInTilt.has(child)) this.gear2TiltGroup.remove(child);
    }

    const keepInHolder2 = new Set<THREE.Object3D>([this.gear2SpinGroup]);
    for (let i = this.gear2Holder.children.length - 1; i >= 0; i--) {
      const child = this.gear2Holder.children[i];
      if (!keepInHolder2.has(child)) this.gear2Holder.remove(child);
    }

    const keepInPair2 = new Set<THREE.Object3D>([this.gear3Holder, this.gear4Holder]);
    for (let i = this.pair2Group.children.length - 1; i >= 0; i--) {
      const child = this.pair2Group.children[i];
      if (!keepInPair2.has(child)) this.pair2Group.remove(child);
    }
  }

  /**
   * Returns d(alpha) / d(inputAngle) signed so positive input speed rotates the active input link CW.
   */
  private getAlphaRate(): number {
    if (this.kinematics.fixedLink === 'carrier') {
      return -this.direction;
    }
    if (this.kinematics.fixedLink === 'planet') {
      return this.direction / this.kinematics.signedTrainRatio;
    }
    return this.direction;
  }

  private seedInitialTrace(): void {
    const rate = this.getAlphaRate();
    const startPhi = this.phi - 0.85 * rate;
    const steps = 64;
    this.traceCount = 0;
    for (let i = 0; i <= steps; i++) {
      const p = startPhi + (i / steps) * (this.phi - startPhi);
      this.appendTraceSample(p);
    }
    this.lastTracedPhi = this.phi;
    this.syncTraceBuffer();
  }

  private resetTrace(): void {
    this.traceCount = 0;
    this.lastTracedPhi = Number.NaN;
    this.seedInitialTrace();
  }

  private appendTraceSample(phiVal: number): void {
    const idx =
      this.traceCount < MAX_TRACE_POINTS
        ? this.traceCount * 3
        : (MAX_TRACE_POINTS - 1) * 3;

    if (this.traceCount >= MAX_TRACE_POINTS) {
      this.tracePositions.copyWithin(0, 3);
      this.trace2Positions.copyWithin(0, 3);
    } else {
      this.traceCount++;
    }

    computeTracerWorldPoint(phiVal, this.kinematics, _tracerPt);
    this.tracePositions[idx] = _tracerPt.x;
    this.tracePositions[idx + 1] = _tracerPt.y;
    this.tracePositions[idx + 2] = _tracerPt.z;

    computeSecondaryTracerWorldPoint(phiVal, this.kinematics, _tracerPt);
    this.trace2Positions[idx] = _tracerPt.x;
    this.trace2Positions[idx + 1] = _tracerPt.y;
    this.trace2Positions[idx + 2] = _tracerPt.z;
  }

  private syncTraceBuffer(): void {
    (this.traceGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.traceGeo.setDrawRange(0, this.traceCount);
    this.traceLine.visible = this.layers.locusTrace;

    (this.trace2Geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.trace2Geo.setDrawRange(0, this.traceCount);
    this.trace2Line.visible = this.layers.locusTrace;
  }

  private updateKinematicsPose(): void {
    const kin = this.kinematics;
    this.rootGroup.position.set(0, 0, 0);
    if (kin.fixedLink === 'sun') {
      this.rootGroup.rotation.y = 0;
    } else if (kin.fixedLink === 'carrier') {
      this.rootGroup.rotation.y = -this.phi;
    } else {
      this.rootGroup.rotation.y = -(1 - kin.signedTrainRatio) * this.phi;
    }

    this.orbitGroup.rotation.y = this.phi;
    const theta2 = computeRollingSpinAngle(this.phi, kin);
    const thetaShaft = computeShaftSpinAngle(this.phi, kin);
    this.gear2SpinGroup.rotation.y = theta2;
    this.shaftSpinGroup.rotation.y = thetaShaft;
    this.gear3SpinGroup.rotation.y =
      kin.driverPosition === 'outside' ? thetaShaft : -thetaShaft;
    this.gear4SpinGroup.rotation.y = computeSecondarySpinAngle(this.phi, kin);
  }

  private getInputAngleRad(): number {
    if (this.kinematics.fixedLink === 'carrier') {
      return this.phi;
    }
    if (this.kinematics.fixedLink === 'planet') {
      return -this.phi * this.kinematics.signedTrainRatio;
    }
    return -this.phi;
  }

  private emitSnapshot(force = false): void {
    if (!this.onSnapshot) return;
    const now = performance.now();
    if (!force && now - this.lastSnapshotEmit < 55) return;
    this.lastSnapshotEmit = now;

    const theta2 = computeRollingSpinAngle(this.phi, this.kinematics);
    const theta4 = computeSecondarySpinAngle(this.phi, this.kinematics);
    const inputAngle = this.getInputAngleRad();
    const normPhi = (((inputAngle * 180) / Math.PI) % 360 + 360) % 360;
    this.onSnapshot({
      phiDeg: normPhi,
      theta2Deg: (theta2 * 180) / Math.PI,
      theta4Deg: (theta4 * 180) / Math.PI,
      kinematics: this.kinematics,
    });
  }

  public setGearParams(next: BevelGearParams): void {
    const changed =
      next.teeth1 !== this.params.teeth1 ||
      next.teeth2 !== this.params.teeth2 ||
      next.teeth3 !== this.params.teeth3 ||
      next.teeth4 !== this.params.teeth4 ||
      next.rollingPosition !== this.params.rollingPosition ||
      next.driverPosition !== this.params.driverPosition ||
      next.outputPosition !== this.params.outputPosition ||
      next.fixedLink !== this.params.fixedLink;
    if (!changed) return;
    this.params = { ...next };
    this.rebuildMechanism();
    this.updateKinematicsPose();
    this.emitSnapshot(true);
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  public setDirection(dir: 1 | -1): void {
    this.direction = dir;
  }

  public setSpeedRpm(rpm: number): void {
    this.speed = (rpm * 2 * Math.PI) / 60;
  }

  public setPhiDegrees(deg: number): void {
    const cwRad = (deg * Math.PI) / 180;
    if (this.kinematics.fixedLink === 'carrier') {
      this.phi = cwRad;
    } else if (this.kinematics.fixedLink === 'planet') {
      this.phi = -cwRad / this.kinematics.signedTrainRatio;
    } else {
      this.phi = -cwRad;
    }
    this.updateKinematicsPose();
    this.appendTraceSample(this.phi);
    this.lastTracedPhi = this.phi;
    this.syncTraceBuffer();
    this.emitSnapshot(true);
  }

  public stepAngle(deltaDeg: number): void {
    const steps = 8;
    const targetPhi = this.phi + (deltaDeg * Math.PI) / 180;
    for (let i = 1; i <= steps; i++) {
      this.appendTraceSample(this.phi + ((targetPhi - this.phi) * i) / steps);
    }
    this.phi = targetPhi;
    this.lastTracedPhi = this.phi;
    this.updateKinematicsPose();
    this.syncTraceBuffer();
    this.emitSnapshot(true);
  }

  public clearTrace(): void {
    this.traceCount = 0;
    this.appendTraceSample(this.phi);
    this.lastTracedPhi = this.phi;
    this.syncTraceBuffer();
  }

  public resetMechanism(): void {
    this.phi = 0;
    this.updateKinematicsPose();
    this.clearTrace();
    this.emitSnapshot(true);
  }

  public setLayers(next: DrawingLayers): void {
    this.layers = { ...next };
    this.traceLine.visible = next.locusTrace;
    this.trace2Line.visible = next.locusTrace;

    this.scene.traverse((obj) => {
      if (obj.name === 'inkEdge') obj.visible = next.inkEdges;
    });
  }

  public applyTheme(theme: DrawingTheme): void {
    this.theme = theme;
    const p = THEME_PALETTES[theme];

    this.matGear1.color.setHex(p.gear1Color);
    this.matGear1Web.color.setHex(p.gear1WebColor);
    this.matGear2.color.setHex(p.gear2Color);
    this.matGear2Web.color.setHex(p.gear2WebColor);
    this.matGear3.color.setHex(p.gear3Color);
    this.matGear4.color.setHex(p.gear4Color);
    this.matGear4Web.color.setHex(p.gear4WebColor);
    this.matShaft.color.setHex(p.shaftColor);
    this.matCarrier.color.setHex(p.carrierColor);
    this.matCarrierEdge.color.setHex(p.carrierEdgeColor);

    this.matEdge1.color.setHex(p.edge1Color);
    this.matEdge2.color.setHex(p.edge2Color);
    this.matEdge4.color.setHex(p.edge4Color);

    this.matCone1Surf.color.setHex(p.cone1Color);
    this.matCone2Surf.color.setHex(p.cone2Color);
    this.matCone1Line.color.setHex(p.cone1Color);
    this.matCone2Line.color.setHex(p.cone2Color);

    this.matContact.color.setHex(p.contactColor);
    this.matContactDot.color.setHex(p.contactColor);
    this.matTrace.color.setHex(p.traceColor);
    this.matTrace2.color.setHex(p.trace2Color);
    this.matTrace2Dot.color.setHex(p.trace2Color);
    this.matAxis.color.setHex(p.axisColor);
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.currentCameraPreset = preset;
    const kin = this.kinematics;
    const isRollingOutside = kin.rollingPosition === 'outside';
    const aspect = this.getViewportAspect();
    const fitHalfH = this.computeTopHalfHeight(aspect);

    if (preset === 'plan') {
      this.desiredCamPos.set(-0.01, 22, 0);
      this.desiredCamTarget.set(0, -0.35, 0);
      this.desiredZoom = this.orthoHalfHeight / fitHalfH;
    } else if (preset === 'iso') {
      this.desiredCamPos.set(-16.5, 11.5, 4.5);
      this.desiredCamTarget.set(0, -0.45, 0);
      this.desiredZoom = (this.orthoHalfHeight / fitHalfH) * 1.05;
    } else if (preset === 'side') {
      const perpAngle = this.phi + Math.PI / 2;
      const dist = 20;
      this.desiredCamPos.set(
        dist * Math.cos(perpAngle),
        0.5,
        -dist * Math.sin(perpAngle)
      );
      this.desiredCamTarget.set(
        1.1 * Math.cos(this.phi),
        -0.4,
        -1.1 * Math.sin(this.phi)
      );
      this.desiredZoom = (this.orthoHalfHeight / fitHalfH) * 1.15;
    } else if (preset === 'mesh') {
      const contactAngle = isRollingOutside ? this.phi + Math.PI : this.phi;
      const r = kin.outerRadius * 0.9;
      const cx = r * Math.sin(kin.delta1) * Math.cos(contactAngle);
      const cy = -r * Math.cos(kin.delta1);
      const cz = -r * Math.sin(kin.delta1) * Math.sin(contactAngle);
      const camAng = contactAngle + 0.72;
      this.desiredCamPos.set(
        cx + 12 * Math.cos(camAng),
        cy + 8.5,
        cz - 12 * Math.sin(camAng)
      );
      this.desiredCamTarget.set(cx, cy, cz);
      this.desiredZoom = this.orthoHalfHeight / 2.2;
    } else if (preset === 'endPair') {
      const d = kin.apex2Distance;
      const o2x = d * Math.cos(this.phi);
      const o2y = 0;
      const o2z = -d * Math.sin(this.phi);
      const camAng = this.phi + 0.85;
      const endDist = 14;
      const elev = kin.outputPosition === 'bottom' ? -endDist * 0.35 : endDist * 0.62;
      this.desiredCamPos.set(
        o2x + endDist * Math.cos(camAng),
        o2y + elev,
        o2z - endDist * Math.sin(camAng)
      );
      this.desiredCamTarget.set(o2x, o2y + (kin.outputPosition === 'bottom' ? -0.15 : 0.15), o2z);
      this.desiredZoom = this.orthoHalfHeight / Math.max(2.6, kin.outerRadius2 * 1.35);
    }
    // Capture current pose and target pose in spherical coordinates for exact reversible transitions
    this.controls.enableDamping = false;
    this.controls.update();

    _offsetVec.copy(this.camera.position).sub(this.controls.target);
    this.transStartSph.setFromVector3(_offsetVec);
    this.transStartTarget.copy(this.controls.target);
    this.transStartZoom = this.camera.zoom;

    _offsetVec.copy(this.desiredCamPos).sub(this.desiredCamTarget);
    _endSph.setFromVector3(_offsetVec);
    this.transEndSph.copy(_endSph);
    this.transDeltaTheta = Math.atan2(
      Math.sin(this.transEndSph.theta - this.transStartSph.theta),
      Math.cos(this.transEndSph.theta - this.transStartSph.theta)
    );
    this.transElapsed = 0;
    this.cameraTransitionActive = true;
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.08);

      if (this.playing) {
        const dPhi = dt * this.speed * this.getAlphaRate();
        const subSteps = Math.max(1, Math.ceil(Math.abs(dPhi) / 0.035));
        for (let i = 1; i <= subSteps; i++) {
          this.appendTraceSample(this.phi + (dPhi * i) / subSteps);
        }
        this.phi += dPhi;
        this.lastTracedPhi = this.phi;
        this.updateKinematicsPose();
        this.syncTraceBuffer();
        this.emitSnapshot(false);
      } else if (Number.isNaN(this.lastTracedPhi)) {
        this.lastTracedPhi = this.phi;
      }

      let finishedTransition = false;
      if (this.cameraTransitionActive) {
        this.transElapsed += dt;
        const rawT = Math.min(1, this.transElapsed / this.transDuration);
        const e = easeInOutCubic(rawT);

        this.controls.target.lerpVectors(this.transStartTarget, this.desiredCamTarget, e);
        const r = THREE.MathUtils.lerp(this.transStartSph.radius, this.transEndSph.radius, e);
        const phi = THREE.MathUtils.lerp(this.transStartSph.phi, this.transEndSph.phi, e);
        const theta = this.transStartSph.theta + this.transDeltaTheta * e;
        _offsetVec.setFromSphericalCoords(r, phi, theta);
        this.camera.position.copy(this.controls.target).add(_offsetVec);

        this.camera.zoom = THREE.MathUtils.lerp(this.transStartZoom, this.desiredZoom, e);
        this.camera.updateProjectionMatrix();

        if (rawT >= 1) {
          this.camera.position.copy(this.desiredCamPos);
          this.controls.target.copy(this.desiredCamTarget);
          this.camera.zoom = this.desiredZoom;
          this.camera.updateProjectionMatrix();
          finishedTransition = true;
        }
      }

      this.controls.update();
      if (finishedTransition) {
        this.cameraTransitionActive = false;
        this.controls.enableDamping = !this.isSoftwareGl;
      }
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.renderer.render(this.scene, this.camera);
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / Math.max(h, 1);
    this.camera.left = -this.orthoHalfHeight * aspect;
    this.camera.right = this.orthoHalfHeight * aspect;
    this.camera.top = this.orthoHalfHeight;
    this.camera.bottom = -this.orthoHalfHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.onContextLostCb?.(true);
  };

  private handleContextRestored = (): void => {
    this.onContextLostCb?.(false);
    this.lastTime = performance.now();
    this.startLoop();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.disposeTrackedGeometries();
    this.traceGeo.dispose();
    this.trace2Geo.dispose();
    this.controls.dispose();

    this.matGear1.dispose();
    this.matGear1Web.dispose();
    this.matGear2.dispose();
    this.matGear2Web.dispose();
    this.matGear3.dispose();
    this.matGear4.dispose();
    this.matGear4Web.dispose();
    this.matShaft.dispose();
    this.matCarrier.dispose();
    this.matCarrierEdge.dispose();
    this.matEdge1.dispose();
    this.matEdge2.dispose();
    this.matEdge4.dispose();
    this.matCone1Surf.dispose();
    this.matCone2Surf.dispose();
    this.matCone1Line.dispose();
    this.matCone2Line.dispose();
    this.matContact.dispose();
    this.matContactDot.dispose();
    this.matTrace.dispose();
    this.matTrace2.dispose();
    this.matTrace2Dot.dispose();
    this.matAxis.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
