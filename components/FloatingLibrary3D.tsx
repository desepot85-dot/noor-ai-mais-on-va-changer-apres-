'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { BookOpen } from 'lucide-react';
import {
  createMattePaperBumpTexture,
  createProceduralHardcoverBookGeometry,
} from '@/lib/procedural-book-geometry';
import {
  createUnrealStudioEnvironment,
  createVolumetricSanctuaryFX,
} from '@/lib/ue5-studio-lighting';
import { loadUe5BookPlates } from '@/lib/ue5-book-plates';
import {
  ISLAMIC_BOOKS_CATALOG,
  TOTAL_ISLAMIC_BOOKS,
  type IslamicBookEntry,
} from '@/src/data/islamicBooksCatalog';
import {
  buildCarouselSequence,
  computeCarouselSlotPose,
  getVisibleCarouselEntries,
  stepBookIndex,
  type LibraryFilterKey,
} from '@/lib/library-navigation-logic';
import CameraFocusRig, {
  HeroBookTextureCache,
} from '@/components/CameraFocusRig';
import LibraryNavigationHUD from '@/components/LibraryNavigationHUD';
import BookReaderGlassModal from '@/components/BookReaderGlassModal';

interface FloatingLibrary3DProps {
  onClose: () => void;
}

const POOL_SIZE = 7;

interface CarouselSlotMesh {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  material: THREE.MeshStandardMaterial;
  assignedBookId: number | null;
  assignedSequencePos: number;
  assignedOffset: number;
}

/**
 * Generates a soft circular golden bokeh sprite texture for floating golden
 * dust motes and distant obsidian stars.
 */
function createGoldenBokehTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(255, 248, 214, 1.0)');
    grad.addColorStop(0.28, 'rgba(246, 208, 114, 0.85)');
    grad.addColorStop(0.65, 'rgba(212, 165, 55, 0.22)');
    grad.addColorStop(1, 'rgba(212, 165, 55, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a pinpoint star sprite for distant obsidian night-sky stars.
 */
function createStarPinpointTexture(): THREE.CanvasTexture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(255, 250, 232, 1.0)');
    grad.addColorStop(0.22, 'rgba(220, 232, 255, 0.65)');
    grad.addColorStop(1, 'rgba(180, 205, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function shortestCircularDelta(fromPos: number, toPos: number, len: number): number {
  if (len <= 1) return 0;
  let d = ((toPos - fromPos) % len + len) % len;
  if (d > len / 2) d -= len;
  return d;
}

export default function FloatingLibrary3D({ onClose }: FloatingLibrary3DProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [useBackdropBlur, setUseBackdropBlur] = useState(true);
  const [activeFilter, setActiveFilter] = useState<LibraryFilterKey>('all');
  const [sequencePos, setSequencePos] = useState<number>(0);
  const [isAutoScroll, setIsAutoScroll] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [selectedBookId, setSelectedBookId] = useState<number | null>(null);
  const [hoveredSideBookId, setHoveredSideBookId] = useState<number | null>(null);
  const [hoverScreenPos, setHoverScreenPos] = useState<{ x: number; y: number } | null>(
    null
  );

  const carouselSequence = useMemo(
    () => buildCarouselSequence(ISLAMIC_BOOKS_CATALOG, activeFilter),
    [activeFilter]
  );

  const safeSeqPos =
    carouselSequence.length > 0
      ? ((sequencePos % carouselSequence.length) + carouselSequence.length) %
        carouselSequence.length
      : 0;

  const activeBook: IslamicBookEntry =
    carouselSequence[safeSeqPos] ?? ISLAMIC_BOOKS_CATALOG[0];

  const selectedBook: IslamicBookEntry | null =
    selectedBookId !== null ? ISLAMIC_BOOKS_CATALOG[selectedBookId] ?? null : null;
  const hoveredSideBook: IslamicBookEntry | null =
    hoveredSideBookId !== null ? ISLAMIC_BOOKS_CATALOG[hoveredSideBookId] ?? null : null;

  const sequenceRef = useRef<IslamicBookEntry[]>(carouselSequence);
  const sequencePosRef = useRef<number>(safeSeqPos);
  const selectedBookIdRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  const triggerSlideRef = useRef<((deltaSteps: number, snap?: boolean) => void) | null>(
    null
  );
  const resumeLoopFnRef = useRef<(() => void) | null>(null);
  const lastWheelStepMsRef = useRef<number>(0);

  useEffect(() => {
    sequenceRef.current = carouselSequence;
  }, [carouselSequence]);

  useEffect(() => {
    sequencePosRef.current = safeSeqPos;
  }, [safeSeqPos]);

  useEffect(() => {
    selectedBookIdRef.current = selectedBookId;
    if (selectedBookId === null) {
      resumeLoopFnRef.current?.();
    }
  }, [selectedBookId]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const stepSequence = useCallback((delta: number) => {
    const seq = sequenceRef.current;
    if (seq.length <= 1) return;
    const nextPos = stepBookIndex(sequencePosRef.current, delta, seq.length);
    sequencePosRef.current = nextPos;
    setSequencePos(nextPos);
    setHoveredSideBookId(null);
    setHoverScreenPos(null);
    triggerSlideRef.current?.(delta, false);
  }, []);

  const handleStepNext = useCallback(() => {
    stepSequence(1);
  }, [stepSequence]);

  const handleStepPrev = useCallback(() => {
    stepSequence(-1);
  }, [stepSequence]);

  const handleSelectFilter = useCallback((nextFilter: LibraryFilterKey) => {
    const nextSeq = buildCarouselSequence(ISLAMIC_BOOKS_CATALOG, nextFilter);
    sequenceRef.current = nextSeq;
    sequencePosRef.current = 0;
    setActiveFilter(nextFilter);
    setSequencePos(0);
    setHoveredSideBookId(null);
    setHoverScreenPos(null);
    triggerSlideRef.current?.(0, true);
  }, []);

  const handleSelectSearchBook = useCallback((bookId: number) => {
    setIsAutoScroll(false);
    setHoveredSideBookId(null);
    setHoverScreenPos(null);

    let seq = sequenceRef.current;
    let foundIdx = seq.findIndex((b) => b.id === bookId);

    if (foundIdx === -1) {
      // Switch gracefully back to all 50 books so any searched book centers cleanly
      seq = buildCarouselSequence(ISLAMIC_BOOKS_CATALOG, 'all');
      sequenceRef.current = seq;
      setActiveFilter('all');
      foundIdx = seq.findIndex((b) => b.id === bookId);
      const targetPos = foundIdx >= 0 ? foundIdx : 0;
      sequencePosRef.current = targetPos;
      setSequencePos(targetPos);
      triggerSlideRef.current?.(0, true);
      return;
    }

    const delta = shortestCircularDelta(sequencePosRef.current, foundIdx, seq.length);
    sequencePosRef.current = foundIdx;
    setSequencePos(foundIdx);
    triggerSlideRef.current?.(delta, Math.abs(delta) > 3);
  }, []);

  const handleToggleAutoScroll = useCallback(() => {
    setIsAutoScroll((prev) => !prev);
  }, []);

  const handleOpenReader = useCallback((bookId: number) => {
    selectedBookIdRef.current = bookId;
    setSelectedBookId(bookId);
    setHoveredSideBookId(null);
    setHoverScreenPos(null);
  }, []);

  // Keyboard navigation: ← / → to slide carousel, Escape to close reader or exit library
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if (e.key === 'Escape') {
        if (isTyping) return;
        if (selectedBookIdRef.current !== null) {
          setSelectedBookId(null);
        } else {
          onCloseRef.current();
        }
        return;
      }

      if (isTyping || selectedBookIdRef.current !== null) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepPrev();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStepNext, handleStepPrev]);

  // Mount Three.js 5-Book Obsidian 3D Carousel (7 pooled HD sculpted hardcover meshes)
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    let disposed = false;
    let rafId = 0;
    let syncTimerId = 0;
    let loopScheduled = false;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });

    const gl = renderer.getContext();
    const dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererString = dbgExt
      ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) || '')
      : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software|mesa|basic render/i.test(
      rendererString
    );

    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(
      mountEl.clientWidth || window.innerWidth,
      mountEl.clientHeight || window.innerHeight
    );
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'floating-library-canvas');
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070b14, 0.042);

    // Obsidian Night-Blue studio light-stage IBL with warm champagne & sapphire-emerald softboxes
    const studioEnv = createUnrealStudioEnvironment(renderer);
    scene.environment = studioEnv.texture;

    const width = mountEl.clientWidth || window.innerWidth;
    const height = mountEl.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.2, 65);
    camera.position.set(0, 0.06, 8.15);
    camera.lookAt(0, 0.03, 0);

    // Real-time selective golden UnrealBloom on hardware GPUs
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      composer.setSize(width, height);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, width / 2), Math.max(1, height / 2)),
        0.22,
        0.48,
        0.78
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    // Balanced Obsidian & Warm Ambre-Or 3-point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x88b4e6, 0x050812, 0.32);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffebc8, 0.96);
    keyLight.position.set(4.6, 5.8, 7.6);
    scene.add(keyLight);

    // Focused warm champagne spotlight highlighting strictly the central hero book
    const heroSpotLight = new THREE.SpotLight(
      0xffe09e,
      3.8,
      14,
      Math.PI / 5.2,
      0.86,
      1.35
    );
    heroSpotLight.position.set(1.2, 2.5, 6.8);
    heroSpotLight.target.position.set(0, 0.04, 2.82);
    scene.add(heroSpotLight);
    scene.add(heroSpotLight.target);

    // Dynamic sweeping specular kicker light that makes central 24K gold foil gleam
    const heroShimmerLight = new THREE.PointLight(0xffd97e, 1.5, 6.5, 1.7);
    heroShimmerLight.position.set(1.3, 0.95, 4.9);
    scene.add(heroShimmerLight);

    // Cool sapphire-emerald rim light separating dark covers cleanly from obsidian space
    const rimLight = new THREE.DirectionalLight(0x56d8c0, 0.72);
    rimLight.position.set(-7.5, 2.6, -2.5);
    scene.add(rimLight);

    let keySoftbox: THREE.RectAreaLight | null = null;
    let rimSoftbox: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      keySoftbox = new THREE.RectAreaLight(0xffe7bd, 3.2, 5.2, 3.4);
      keySoftbox.position.set(2.2, 3.5, 6.0);
      keySoftbox.lookAt(0, 0.04, 2.65);
      scene.add(keySoftbox);

      rimSoftbox = new THREE.RectAreaLight(0x63d6e8, 1.9, 3.4, 4.4);
      rimSoftbox.position.set(-4.8, 1.4, 1.8);
      rimSoftbox.lookAt(0, 0.04, 2.65);
      scene.add(rimSoftbox);
    }

    // Warm Ambre & Or sunburst halo directly behind the central focus book + soft contact shadow
    const volumetricFX = createVolumetricSanctuaryFX();
    scene.add(volumetricFX.group);

    let cleanupDynamicScene: (() => void) | null = null;

    const handleResize = () => {
      if (!mountEl || disposed) return;
      const w = mountEl.clientWidth || window.innerWidth;
      const h = mountEl.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      if (bloomPass) {
        bloomPass.resolution.set(Math.max(1, w / 2), Math.max(1, h / 2));
      }
    };
    window.addEventListener('resize', handleResize);

    const initCarouselScene = async () => {
      // Yield one frame so the click transition & loading shell paint immediately
      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => resolve());
      });
      if (disposed) return;

      try {
        await loadUe5BookPlates();
      } catch {
        // Proceed cleanly with procedural fallback if an image plate fails to decode
      }
      if (disposed) return;

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const anisotropy = isSoftwareGl ? 1 : Math.min(8, maxAniso);
      const paperBump = createMattePaperBumpTexture();
      const bookTextureCache = new HeroBookTextureCache(isSoftwareGl, anisotropy);

      // Shared sculpted 16-part hardcover geometry (rounded spine, 5 raised hubs, beveled covers, striated pages, hanging silk ribbon)
      const sharedBookGeo = createProceduralHardcoverBookGeometry();

      // Pool of 7 crisp HD 3D book meshes representing carousel offsets -3..+3
      const slotPool: CarouselSlotMesh[] = [];
      for (let i = 0; i < POOL_SIZE; i++) {
        const material: THREE.MeshStandardMaterial = isSoftwareGl
          ? new THREE.MeshStandardMaterial({
              color: new THREE.Color(0xffffff),
              roughness: 1.0,
              metalness: 1.0,
              envMapIntensity: 1.24,
              vertexColors: true,
              fog: false,
              ...(paperBump ? { bumpMap: paperBump, bumpScale: 0.004 } : {}),
            })
          : new THREE.MeshPhysicalMaterial({
              color: new THREE.Color(0xffffff),
              roughness: 1.0,
              metalness: 1.0,
              clearcoat: 0.14,
              clearcoatRoughness: 0.34,
              sheen: 0.28,
              sheenRoughness: 0.62,
              sheenColor: new THREE.Color(0xffe6b3),
              envMapIntensity: 1.28,
              vertexColors: true,
              fog: false,
              ...(paperBump ? { bumpMap: paperBump, bumpScale: 0.004 } : {}),
            });
        const mesh = new THREE.Mesh(sharedBookGeo, material);
        mesh.visible = false;
        mesh.frustumCulled = false;
        scene.add(mesh);
        slotPool.push({
          mesh,
          material,
          assignedBookId: null,
          assignedSequencePos: -1,
          assignedOffset: 0,
        });
      }

      const applyBookTextureToSlot = (
        slot: CarouselSlotMesh,
        bookId: number,
        protectedIds: readonly number[]
      ) => {
        if (slot.assignedBookId === bookId) return;
        const bundle = bookTextureCache.getOrCreate(bookId, protectedIds);
        if (!bundle) return;
        slot.assignedBookId = bookId;
        slot.material.map = bundle.albedoTexture;
        if (bundle.rmTexture) {
          slot.material.roughnessMap = bundle.rmTexture;
          slot.material.metalnessMap = bundle.rmTexture;
          slot.material.roughness = 1.0;
          slot.material.metalness = 1.0;
        } else {
          slot.material.roughness = 0.56;
          slot.material.metalness = 0.16;
        }
        if (bundle.normalTexture && !isSoftwareGl) {
          slot.material.normalMap = bundle.normalTexture;
          const nScale = bundle.isLeather ? 1.38 : 0.92;
          slot.material.normalScale.set(nScale, nScale);
        }
        if (slot.material instanceof THREE.MeshPhysicalMaterial) {
          slot.material.clearcoat = bundle.isLeather ? 0.15 : 0.05;
          slot.material.sheen = bundle.isLeather ? 0.3 : 0.1;
        }
        slot.material.needsUpdate = true;
      };

      // Smooth continuous carousel slide offset:
      // slideOffset decays exponentially from +-deltaSteps back to 0 so ALL 5 books
      // glide seamlessly horizontally in 3D space!
      let slideOffset = 0;

      const syncSlotAssignments = (includeEdgeBuffers: boolean = false) => {
        const seq = sequenceRef.current;
        const n = seq.length;
        const activePos = sequencePosRef.current;
        if (n === 0) {
          for (const slot of slotPool) slot.mesh.visible = false;
          return;
        }

        // Core visible entries (-2..+2), plus off-screen buffer slots (-3, +3) when sliding
        const baseEntries = getVisibleCarouselEntries(seq, activePos);
        const extendedEntries: Array<{
          book: IslamicBookEntry;
          sequencePos: number;
          offset: number;
        }> = [...baseEntries];

        if (includeEdgeBuffers && n >= 7) {
          const leftBufPos = (((activePos - 3) % n) + n) % n;
          const rightBufPos = (((activePos + 3) % n) + n) % n;
          extendedEntries.unshift({
            book: seq[leftBufPos],
            sequencePos: leftBufPos,
            offset: -3,
          });
          extendedEntries.push({
            book: seq[rightBufPos],
            sequencePos: rightBufPos,
            offset: 3,
          });
        }

        const protectedIds = extendedEntries.map((e) => e.book.id);

        for (let i = 0; i < POOL_SIZE; i++) {
          const slot = slotPool[i];
          const entry = extendedEntries[i];
          if (!entry) {
            slot.mesh.visible = false;
            slot.assignedOffset = 99;
            continue;
          }
          slot.mesh.visible = true;
          slot.assignedSequencePos = entry.sequencePos;
          slot.assignedOffset = entry.offset;
          applyBookTextureToSlot(slot, entry.book.id, protectedIds);
        }

        // Preload upcoming neighbors quietly off the critical frame
        const centerBook = seq[activePos];
        if (centerBook && n >= 5) {
          const next3 = seq[(((activePos + 3) % n) + n) % n]?.id;
          const prev3 = seq[(((activePos - 3) % n) + n) % n]?.id;
          const warmList = [next3, prev3].filter(
            (id): id is number => typeof id === 'number'
          );
          bookTextureCache.schedulePreloadNeighbors(centerBook.id, warmList);
        }
      };

      // Interactive 3D Hero inspection & side-book hover state
      let targetHoverTiltY = 0;
      let targetHoverTiltX = 0;
      let curHoverTiltY = 0;
      let curHoverTiltX = 0;
      let isPointerDown = false;
      let isDraggingInspect = false;
      let targetDragRotY = 0;
      let targetDragRotX = 0;
      let curDragRotY = 0;
      let curDragRotX = 0;
      let hoveredPoolIdx = -1;

      let renderImmediateRef: (() => void) | null = null;

      triggerSlideRef.current = (deltaSteps: number, snap: boolean = false) => {
        syncSlotAssignments(!snap && Math.abs(deltaSteps) > 0);
        if (snap) {
          slideOffset = 0;
        } else {
          // Carry continuous momentum from previous slide
          slideOffset = Math.max(-3, Math.min(3, slideOffset + deltaSteps));
        }
        targetDragRotY = 0;
        targetDragRotX = 0;
        if (snap) {
          renderImmediateRef?.();
        }
      };

      syncSlotAssignments(false);

      // Atmospheric Obsidian Night-Sky Stars + Tiny Golden Bokeh Particles
      const bokehTexture = createGoldenBokehTexture();
      const starTexture = createStarPinpointTexture();

      const buildParticleLayer = (
        count: number,
        size: number,
        opacity: number,
        colorHex: number,
        tex: THREE.CanvasTexture,
        zMin: number,
        zMax: number,
        spreadX: number,
        spreadY: number
      ) => {
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          const u = ((i * 67 + 13) % 997) / 997;
          const v = ((i * 193 + 41) % 991) / 991;
          const w = ((i * 311 + 7) % 983) / 983;
          positions[i * 3] = (u - 0.5) * spreadX;
          positions[i * 3 + 1] = (v - 0.5) * spreadY;
          positions[i * 3 + 2] = zMin + w * (zMax - zMin);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({
          color: colorHex,
          map: tex,
          size,
          transparent: true,
          opacity,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        });
        const pts = new THREE.Points(geo, mat);
        scene.add(pts);
        return { geo, mat, pts };
      };

      const softGoldenBokeh = buildParticleLayer(
        isSoftwareGl ? 60 : 120,
        0.24,
        0.52,
        0xffdc86,
        bokehTexture,
        -4.5,
        3.6,
        14,
        8.5
      );
      const fineGoldenSparkles = buildParticleLayer(
        isSoftwareGl ? 110 : 230,
        0.095,
        0.82,
        0xffe49c,
        bokehTexture,
        -7.5,
        4.2,
        16,
        9.5
      );
      const distantObsidianStars = buildParticleLayer(
        isSoftwareGl ? 90 : 180,
        0.055,
        0.55,
        0xdbe9ff,
        starTexture,
        -12,
        -3.5,
        22,
        12
      );

      // Raycasting & Pointer Interactions (click center -> open reader, click side book -> glide to center!)
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      const interactableMeshes = slotPool.map((s) => s.mesh);

      let targetParallaxX = 0;
      let targetParallaxY = 0;
      let curParallaxX = 0;
      let curParallaxY = 0;
      let lastRaycastMs = 0;
      let pointerDownX = 0;
      let pointerDownY = 0;
      let lastDragClientX = 0;
      let lastDragClientY = 0;
      let localHoveredSideBookId: number | null = null;

      const findHitSlot = (nx: number, ny: number): { poolIdx: number; slot: CarouselSlotMesh } | null => {
        pointerNdc.set(nx, ny);
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(interactableMeshes, false);
        for (const hit of hits) {
          const poolIdx = slotPool.findIndex(
            (s) => s.mesh === hit.object && s.mesh.visible && Math.abs(s.assignedOffset) <= 2
          );
          if (poolIdx >= 0) {
            return { poolIdx, slot: slotPool[poolIdx] };
          }
        }
        return null;
      };

      const handlePointerMove = (e: PointerEvent) => {
        if (selectedBookIdRef.current !== null) return;
        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        targetParallaxX = nx * 0.16;
        targetParallaxY = ny * 0.08;
        targetHoverTiltY = nx * 0.15;
        targetHoverTiltX = -ny * 0.07;

        if (isPointerDown) {
          const movedDist = Math.hypot(
            e.clientX - pointerDownX,
            e.clientY - pointerDownY
          );
          if (movedDist > 7) isDraggingInspect = true;
          if (isDraggingInspect) {
            const dx = e.clientX - lastDragClientX;
            const dy = e.clientY - lastDragClientY;
            lastDragClientX = e.clientX;
            lastDragClientY = e.clientY;
            targetDragRotY = Math.max(-0.85, Math.min(0.85, targetDragRotY + dx * 0.0075));
            targetDragRotX = Math.max(-0.34, Math.min(0.34, targetDragRotX + dy * 0.005));
            renderer.domElement.style.cursor = 'grabbing';
            return;
          }
        }

        const now = performance.now();
        if (now - lastRaycastMs < 40) return;
        lastRaycastMs = now;

        const hit = findHitSlot(nx, ny);
        if (!hit) {
          hoveredPoolIdx = -1;
          renderer.domElement.style.cursor = 'default';
          if (localHoveredSideBookId !== null) {
            localHoveredSideBookId = null;
            setHoveredSideBookId(null);
            setHoverScreenPos(null);
          }
          return;
        }

        hoveredPoolIdx = hit.poolIdx;
        renderer.domElement.style.cursor = 'pointer';

        if (hit.slot.assignedOffset !== 0 && hit.slot.assignedBookId !== null) {
          if (localHoveredSideBookId !== hit.slot.assignedBookId) {
            localHoveredSideBookId = hit.slot.assignedBookId;
            setHoveredSideBookId(hit.slot.assignedBookId);
          }
          setHoverScreenPos({ x: e.clientX, y: e.clientY });
        } else if (localHoveredSideBookId !== null) {
          localHoveredSideBookId = null;
          setHoveredSideBookId(null);
          setHoverScreenPos(null);
        }
      };

      const handlePointerDown = (e: PointerEvent) => {
        if (selectedBookIdRef.current !== null) return;
        isPointerDown = true;
        isDraggingInspect = false;
        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
        lastDragClientX = e.clientX;
        lastDragClientY = e.clientY;
      };

      const endPointerDrag = () => {
        isPointerDown = false;
        isDraggingInspect = false;
        targetDragRotY = 0;
        targetDragRotX = 0;
      };

      const handlePointerUp = (e: PointerEvent) => {
        const wasDragging = isDraggingInspect;
        endPointerDrag();
        renderer.domElement.style.cursor = 'default';

        if (selectedBookIdRef.current !== null) return;
        if (
          wasDragging ||
          Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 7
        ) {
          return;
        }

        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        const hit = findHitSlot(nx, ny);
        if (!hit || hit.slot.assignedBookId === null) return;

        // 1. Clicking the center book opens the reader modal (QuranSpatialReader for Book #01!)
        if (hit.slot.assignedOffset === 0) {
          handleOpenReader(hit.slot.assignedBookId);
          return;
        }

        // 2. Clicking ANY flanking side book glides it smoothly to center focus!
        setIsAutoScroll(false);
        stepSequence(hit.slot.assignedOffset);
      };

      const handlePointerLeave = () => {
        endPointerDrag();
        hoveredPoolIdx = -1;
        targetHoverTiltY = 0;
        targetHoverTiltX = 0;
        if (localHoveredSideBookId !== null) {
          localHoveredSideBookId = null;
          setHoveredSideBookId(null);
          setHoverScreenPos(null);
        }
      };

      const handleWheel = (e: WheelEvent) => {
        if (selectedBookIdRef.current !== null) return;
        if (Math.abs(e.deltaY) < 12 && Math.abs(e.deltaX) < 12) return;
        const now = performance.now();
        if (now - lastWheelStepMsRef.current < 380) return;
        lastWheelStepMsRef.current = now;
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (delta > 0) handleStepNext();
        else handleStepPrev();
      };

      renderer.domElement.addEventListener('pointermove', handlePointerMove);
      renderer.domElement.addEventListener('pointerdown', handlePointerDown);
      renderer.domElement.addEventListener('pointerup', handlePointerUp);
      renderer.domElement.addEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.addEventListener('pointercancel', handlePointerLeave);
      renderer.domElement.addEventListener('wheel', handleWheel, { passive: true });

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const gl2 = gl instanceof WebGL2RenderingContext ? gl : null;
      const scheduleNextTick = (next: () => void) => {
        if (disposed || loopScheduled) return;
        if (selectedBookIdRef.current !== null) return;
        loopScheduled = true;

        if (!isSoftwareGl) {
          rafId = window.requestAnimationFrame(() => {
            loopScheduled = false;
            next();
          });
          return;
        }

        if (gl2) {
          const fence = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl2.flush();
          const pollFence = () => {
            if (disposed) {
              if (fence) gl2.deleteSync(fence);
              loopScheduled = false;
              return;
            }
            if (!fence || gl2.clientWaitSync(fence, 0, 0) !== gl2.TIMEOUT_EXPIRED) {
              if (fence) gl2.deleteSync(fence);
              syncTimerId = window.setTimeout(() => {
                loopScheduled = false;
                next();
              }, 90);
            } else {
              syncTimerId = window.setTimeout(pollFence, 16);
            }
          };
          syncTimerId = window.setTimeout(pollFence, 16);
        } else {
          syncTimerId = window.setTimeout(() => {
            loopScheduled = false;
            next();
          }, 105);
        }
      };

      let lastTimeSec = performance.now() * 0.001;
      let firstFrameSignaled = false;
      const _tintColor = new THREE.Color();

      const tick = () => {
        if (disposed) return;
        const nowSec = performance.now() * 0.001;
        const dt = Math.min(nowSec - lastTimeSec, 0.05);
        lastTimeSec = nowSec;

        // Smooth exponential carousel glide back to 0 offset
        if (Math.abs(slideOffset) > 0.002) {
          const slideLerp = isSoftwareGl ? 0.58 : 1 - Math.exp(-8.5 * dt);
          slideOffset *= 1 - slideLerp;
          if (Math.abs(slideOffset) < 0.003) slideOffset = 0;
        }

        // Smooth hover tilt & click-drag 3D inspection damping
        const inspectLerp = isSoftwareGl ? 0.35 : 1 - Math.exp(-6.5 * dt);
        curHoverTiltY += (targetHoverTiltY - curHoverTiltY) * inspectLerp;
        curHoverTiltX += (targetHoverTiltX - curHoverTiltX) * inspectLerp;
        const dragLerp = isSoftwareGl
          ? 0.35
          : 1 - Math.exp((isDraggingInspect ? -14 : -5.5) * dt);
        curDragRotY += (targetDragRotY - curDragRotY) * dragLerp;
        curDragRotX += (targetDragRotX - curDragRotX) * dragLerp;

        // Responsive horizontal compression on narrow screens so side books stay well-framed
        const viewportAspect = camera.aspect;
        const xSpreadFactor =
          viewportAspect < 0.8
            ? 0.52
            : viewportAspect < 1.15
            ? 0.74
            : viewportAspect < 1.4
            ? 0.88
            : 1.0;

        // Position every pooled carousel book smoothly along the 5-book 3D arc
        for (let i = 0; i < POOL_SIZE; i++) {
          const slot = slotPool[i];
          if (!slot.mesh.visible) continue;

          const continuousOffset = slot.assignedOffset + slideOffset;
          if (Math.abs(continuousOffset) > 2.95) {
            slot.mesh.scale.set(0, 0, 0);
            continue;
          }

          const pose = computeCarouselSlotPose(continuousOffset);
          const isCenter = slot.assignedOffset === 0;
          const isHovered = i === hoveredPoolIdx;

          const floatAmp = isCenter ? 0.042 : 0.028;
          const floatPhase = slot.assignedOffset * 1.15;
          const floatY = Math.sin(nowSec * 1.15 + floatPhase) * floatAmp;
          const swayY = isCenter ? Math.sin(nowSec * 0.62) * 0.028 : 0;
          const hoverBoostZ = !isCenter && isHovered ? 0.24 : 0;
          const hoverBoostScale = !isCenter && isHovered ? 0.045 : 0;

          slot.mesh.position.set(
            pose.x * xSpreadFactor,
            pose.y + floatY,
            pose.z + hoverBoostZ
          );

          slot.mesh.rotation.set(
            isCenter ? curHoverTiltX + curDragRotX : 0,
            pose.rotY +
              swayY +
              (isCenter ? curHoverTiltY + curDragRotY : isHovered ? -slot.assignedOffset * 0.04 : 0),
            0
          );

          const finalScale = pose.scale + hoverBoostScale;
          slot.mesh.scale.set(finalScale, finalScale, finalScale);

          // Subtle out-of-focus atmospheric dimming on flanking books + golden/emerald lift on hover
          const b = Math.min(1.06, pose.brightness + (isHovered && !isCenter ? 0.2 : 0));
          if (isCenter) {
            _tintColor.setRGB(1.0, 1.0, 1.0);
            slot.material.envMapIntensity = 1.12;
          } else {
            // Soft obsidian atmospheric depth tint + calmer reflections on flanking side books
            _tintColor.setRGB(b * 0.94, b * 0.97, b * 1.03);
            slot.material.envMapIntensity = isHovered ? 0.78 : 0.56;
          }
          slot.material.color.copy(_tintColor);
        }

        // Gentle golden particles & distant obsidian star drift + warm Ambre-Or sunburst pulse
        softGoldenBokeh.pts.rotation.y = Math.sin(nowSec * 0.06) * 0.05;
        softGoldenBokeh.pts.position.y = Math.sin(nowSec * 0.22) * 0.12;
        fineGoldenSparkles.pts.rotation.y = -nowSec * 0.012;
        fineGoldenSparkles.pts.position.y = Math.cos(nowSec * 0.2) * 0.09;
        distantObsidianStars.pts.rotation.y = nowSec * 0.004;
        volumetricFX.update(nowSec);

        // Real-time golden shimmer sweep across central Mushaf's embossed 24K gold filigree
        heroShimmerLight.position.set(
          1.25 + Math.sin(nowSec * 0.72) * 1.15,
          0.95 + Math.cos(nowSec * 0.54) * 0.5,
          4.8 + Math.sin(nowSec * 0.38) * 0.35
        );

        // Subtle smooth camera parallax
        const pLerp = isSoftwareGl ? 0.35 : 1 - Math.exp(-4.5 * dt);
        curParallaxX += (targetParallaxX - curParallaxX) * pLerp;
        curParallaxY += (targetParallaxY - curParallaxY) * pLerp;
        camera.position.set(curParallaxX, 0.06 + curParallaxY, 8.15);
        camera.lookAt(0, 0.03, 0);

        if (composer) composer.render();
        else renderer.render(scene, camera);

        const sectionEl = mountEl.parentElement;
        if (sectionEl) {
          const seq = sequenceRef.current;
          const active = seq[sequencePosRef.current];
          sectionEl.setAttribute('data-rendered-hero-id', String(active?.id ?? 0));
          sectionEl.setAttribute(
            'data-hero-settled',
            Math.abs(slideOffset) < 0.01 ? 'true' : 'false'
          );
        }

        if (!firstFrameSignaled) {
          firstFrameSignaled = true;
          if (isSoftwareGl) setUseBackdropBlur(false);
          setIsReady(true);
        }

        scheduleNextTick(tick);
      };

      renderImmediateRef = () => {
        if (disposed || selectedBookIdRef.current !== null) return;
        const nowSec = performance.now() * 0.001;
        const viewportAspect = camera.aspect;
        const xSpreadFactor =
          viewportAspect < 0.8
            ? 0.52
            : viewportAspect < 1.15
            ? 0.74
            : viewportAspect < 1.4
            ? 0.88
            : 1.0;

        for (let i = 0; i < POOL_SIZE; i++) {
          const slot = slotPool[i];
          if (!slot.mesh.visible) continue;
          const continuousOffset = slot.assignedOffset + slideOffset;
          if (Math.abs(continuousOffset) > 2.95) {
            slot.mesh.scale.set(0, 0, 0);
            continue;
          }
          const pose = computeCarouselSlotPose(continuousOffset);
          const isCenter = slot.assignedOffset === 0;
          slot.mesh.position.set(pose.x * xSpreadFactor, pose.y, pose.z);
          slot.mesh.rotation.set(0, pose.rotY, 0);
          slot.mesh.scale.set(pose.scale, pose.scale, pose.scale);
          if (isCenter) {
            _tintColor.setRGB(1.0, 1.0, 1.0);
            slot.material.envMapIntensity = 1.12;
          } else {
            _tintColor.setRGB(
              pose.brightness * 0.94,
              pose.brightness * 0.97,
              pose.brightness * 1.03
            );
            slot.material.envMapIntensity = 0.56;
          }
          slot.material.color.copy(_tintColor);
        }

        volumetricFX.update(nowSec);
        if (composer) composer.render();
        else renderer.render(scene, camera);

        const sectionEl = mountEl.parentElement;
        if (sectionEl) {
          const seq = sequenceRef.current;
          const active = seq[sequencePosRef.current];
          sectionEl.setAttribute('data-rendered-hero-id', String(active?.id ?? 0));
          sectionEl.setAttribute('data-hero-settled', 'true');
        }
      };

      resumeLoopFnRef.current = () => {
        if (!disposed && !loopScheduled) {
          lastTimeSec = performance.now() * 0.001;
          tick();
        }
      };

      cleanupDynamicScene = () => {
        renderer.domElement.removeEventListener('pointermove', handlePointerMove);
        renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
        renderer.domElement.removeEventListener('pointerup', handlePointerUp);
        renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
        renderer.domElement.removeEventListener('pointercancel', handlePointerLeave);
        renderer.domElement.removeEventListener('wheel', handleWheel);
        sharedBookGeo.dispose();
        for (const slot of slotPool) {
          slot.material.dispose();
        }
        bookTextureCache.dispose();
        paperBump?.dispose();
        bokehTexture.dispose();
        starTexture.dispose();
        softGoldenBokeh.geo.dispose();
        softGoldenBokeh.mat.dispose();
        fineGoldenSparkles.geo.dispose();
        fineGoldenSparkles.mat.dispose();
        distantObsidianStars.geo.dispose();
        distantObsidianStars.mat.dispose();
      };

      tick();
    };

    void initCarouselScene();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(syncTimerId);
      window.removeEventListener('resize', handleResize);
      cleanupDynamicScene?.();
      keySoftbox?.dispose();
      rimSoftbox?.dispose();
      volumetricFX.dispose();
      composer?.dispose();
      studioEnv.dispose();
      renderer.dispose();
      if (mountEl.contains(renderer.domElement)) {
        mountEl.removeChild(renderer.domElement);
      }
      triggerSlideRef.current = null;
      resumeLoopFnRef.current = null;
    };
  }, [handleOpenReader, handleStepNext, handleStepPrev, stepSequence]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Bibliothèque des ${TOTAL_ISLAMIC_BOOKS} Ouvrages Islamiques`}
      data-testid="floating-library-3d"
      data-webgl-ready={isReady ? 'true' : 'false'}
      data-book-count={TOTAL_ISLAMIC_BOOKS}
      data-sequence-length={carouselSequence.length}
      data-active-index={String(activeBook.id)}
      data-active-filter={activeFilter}
      data-model-source="obsidian-carousel-5"
      data-selected-book={selectedBook?.code ?? ''}
      className="fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden select-none text-white"
      style={{
        background:
          'radial-gradient(ellipse 82% 76% at 50% 48%, #10192D 0%, #070B14 54%, #04070D 100%)',
      }}
    >
      {/* Warm Ambre & Or Atmospheric Radial Halo Directly Behind the Central Focus Book */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[48%] h-[540px] w-[580px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-90"
        style={{
          background:
            'radial-gradient(circle, rgba(246,192,86,0.34) 0%, rgba(212,145,42,0.18) 32%, rgba(90,62,24,0.06) 58%, rgba(7,11,20,0) 76%)',
        }}
      />

      {/* Dedicated WebGL 3D Book Carousel Mount */}
      <div ref={canvasMountRef} className="relative z-10 h-full w-full" />

      {/* Polished Obsidian Loading State */}
      {!isReady && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#070B14]"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/35 bg-[#0D1526]">
            <BookOpen className="h-6 w-6 text-amber-300" />
          </div>
          <p className="mt-4 text-sm font-medium tracking-[0.04em] text-amber-100">
            Préparation des {TOTAL_ISLAMIC_BOOKS} ouvrages islamiques…
          </p>
        </div>
      )}

      {/* Smooth Infinite Auto-Scroll Scheduler */}
      <CameraFocusRig
        activeIndex={safeSeqPos}
        isAutoScroll={isAutoScroll}
        isPausedByUi={
          !isReady ||
          selectedBook !== null ||
          isSearchOpen ||
          carouselSequence.length <= 1
        }
        onStepNextBook={handleStepNext}
      />

      {/* Obsidian Frosted Glass HUD: Mascot + Search + Auto-Scroll + Filters + Chevrons + Pedestal */}
      <LibraryNavigationHUD
        activeBook={activeBook}
        activeSequencePos={safeSeqPos}
        sequenceLength={carouselSequence.length}
        activeFilter={activeFilter}
        isAutoScroll={isAutoScroll}
        isReaderOpen={selectedBook !== null}
        useBackdropBlur={useBackdropBlur}
        onClose={onClose}
        onSelectFilter={handleSelectFilter}
        onSelectSearchBook={handleSelectSearchBook}
        onToggleAutoScroll={handleToggleAutoScroll}
        onPrevBook={handleStepPrev}
        onNextBook={handleStepNext}
        onOpenReader={handleOpenReader}
        onSearchOpenChange={setIsSearchOpen}
      />

      {/* Subtle Obsidian Glass Hover Tooltip on Flanking Carousel Books */}
      {hoveredSideBook && !selectedBook && (
        <div
          aria-live="polite"
          data-testid="book-hover-tooltip"
          className="pointer-events-none fixed z-30 max-w-[250px] rounded-2xl border border-amber-300/35 bg-[rgba(7,11,20,0.92)] px-3.5 py-2 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_14px_34px_rgba(0,0,0,0.68)]"
          style={
            hoverScreenPos
              ? {
                  left: Math.min(
                    hoverScreenPos.x + 16,
                    typeof window !== 'undefined' ? window.innerWidth - 270 : 900
                  ),
                  top: Math.max(16, hoverScreenPos.y - 22),
                }
              : { right: 20, top: 80 }
          }
        >
          <p className="text-[10.5px] font-semibold text-amber-300">
            {hoveredSideBook.code} · {hoveredSideBook.categoryLabel}
          </p>
          <p className="mt-0.5 truncate text-xs font-semibold text-white">
            {hoveredSideBook.title}
          </p>
          <p className="mt-0.5 text-[10px] text-emerald-200/80">
            Cliquer pour centrer cet ouvrage
          </p>
        </div>
      )}

      {/* Full-Screen 16:9 Reader Modal (Book #01 renders our verified QuranSpatialReader!) */}
      {selectedBook && (
        <BookReaderGlassModal
          book={selectedBook}
          onClose={() => setSelectedBookId(null)}
        />
      )}
    </div>
  );
}
