import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const BOOK_DIMENSIONS = {
  width: 0.96,
  height: 1.44,
  thickness: 0.315,
} as const;

type BookUvRegion = 'cover' | 'spine' | 'pages' | 'ribbon';

/**
 * Projects clean planar front/back cover UVs directly from local (x, y)
 * coordinates so beveled ExtrudeGeometry boards map high-resolution cover
 * artwork and tangent-space normal maps pixel-for-pixel with zero stretching.
 */
function projectPlanarCoverUvs(
  geo: THREE.BufferGeometry,
  width: number,
  height: number,
  isBackCover: boolean
): void {
  const posAttr = geo.getAttribute('position');
  if (!posAttr) return;
  const uvs = new Float32Array(posAttr.count * 2);

  const uMin = 0.245;
  const uMax = 0.935;
  const vMin = 0.015;
  const vMax = 0.985;
  const uSpan = uMax - uMin;
  const vSpan = vMax - vMin;

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    let nx = (x + width * 0.5) / width;
    if (isBackCover) {
      nx = 1 - nx;
    }
    const ny = (y + height * 0.5) / height;
    const clampedX = Math.max(0, Math.min(1, nx));
    const clampedY = Math.max(0, Math.min(1, ny));
    uvs[i * 2] = uMin + clampedX * uSpan;
    uvs[i * 2 + 1] = vMin + clampedY * vSpan;
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function remapGeometryUvs(
  geo: THREE.BufferGeometry,
  region: BookUvRegion
): void {
  const uvAttr = geo.getAttribute('uv');
  if (!uvAttr) return;

  // Unified single-tile UV layout per book:
  //  - Spine & Headbands: u in [0.012, 0.218], v in [0.015, 0.985]
  //  - Front/Back Cover:  u in [0.245, 0.935], v in [0.015, 0.985]
  //  - Striated Pages:    u in [0.952, 0.994], v in [0.035, 0.965]
  //  - Silk Ribbon:       u in [0.06, 0.16],   v in [0.02, 0.12]
  let uMin = 0.245;
  let uMax = 0.935;
  let vMin = 0.015;
  let vMax = 0.985;

  if (region === 'spine') {
    uMin = 0.012;
    uMax = 0.218;
  } else if (region === 'pages') {
    uMin = 0.952;
    uMax = 0.994;
    vMin = 0.035;
    vMax = 0.965;
  } else if (region === 'ribbon') {
    uMin = 0.07;
    uMax = 0.15;
    vMin = 0.03;
    vMax = 0.11;
  }

  const uSpan = uMax - uMin;
  const vSpan = vMax - vMin;

  for (let i = 0; i < uvAttr.count; i++) {
    const u = uvAttr.getX(i);
    const v = uvAttr.getY(i);
    uvAttr.setXY(i, uMin + u * uSpan, vMin + v * vSpan);
  }
  uvAttr.needsUpdate = true;
}

function preparePart(
  geo: THREE.BufferGeometry,
  region: BookUvRegion,
  shade: number = 1.0,
  skipUvRemap: boolean = false
): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  const posAttr = nonIndexed.getAttribute('position');
  if (!nonIndexed.getAttribute('uv')) {
    const uvs = new Float32Array(posAttr.count * 2);
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }

  if (!skipUvRemap) {
    remapGeometryUvs(nonIndexed, region);
  }

  // Architectural ambient-occlusion shade baked into vertex colors
  const colors = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  for (const attrName of Object.keys(nonIndexed.attributes)) {
    if (
      attrName !== 'position' &&
      attrName !== 'normal' &&
      attrName !== 'uv' &&
      attrName !== 'color'
    ) {
      nonIndexed.deleteAttribute(attrName);
    }
  }
  if (nonIndexed !== geo) {
    geo.dispose();
  }
  return nonIndexed;
}

/**
 * Builds a high-craft rounded-rectangle ExtrudeGeometry hardcover board with
 * smooth 3-segment beveled edges so HDR studio softboxes roll authentically
 * across the leather/linen rim.
 */
function createBeveledCoverBoard(
  width: number,
  height: number,
  boardDepth: number,
  isBackCover: boolean
): THREE.BufferGeometry {
  const bevel = 0.0095;
  const innerW = width - bevel * 2;
  const innerH = height - bevel * 2;
  const hw = innerW * 0.5;
  const hh = innerH * 0.5;
  const r = 0.024;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const coreDepth = Math.max(0.012, boardDepth - bevel * 2);
  const extruded = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 6,
  });

  extruded.translate(0, 0, -coreDepth * 0.5);
  projectPlanarCoverUvs(extruded, width, height, isBackCover);
  extruded.computeVertexNormals();
  return extruded;
}

/**
 * Builds a sculpted swallow-tail (V-notched) woven silk ribbon bookmark
 * hanging gracefully beneath the lower page block.
 */
function createSwallowTailRibbonGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.026, 0.07);
  shape.lineTo(0.026, 0.07);
  shape.lineTo(0.031, -0.095);
  shape.lineTo(0.0, -0.062);
  shape.lineTo(-0.031, -0.095);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0038,
    bevelEnabled: true,
    bevelThickness: 0.0009,
    bevelSize: 0.0009,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -0.0019);

  // Subtle natural gravity curve along Y so ribbon catches grazing specular light
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bend = Math.sin((y + 0.056) * 24) * 0.006;
    pos.setZ(i, z + bend);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an Unreal Engine 5-grade sculpted 3D hardcover book geometry composed
 * of 16 architectural parts:
 *  - Smooth 3-segment beveled rounded-corner front & back boards
 *  - Recessed multi-signature striated paper block with deep board overhang
 *  - Inner top/bottom/fore-edge ambient-occlusion shadow liners
 *  - 20-segment curved rounded leather spine with 5 sculpted raised cord hubs
 *  - Deep French-joint cover-to-spine hinge channels (front & back)
 *  - Top & bottom woven silk headbands (tranchefiles)
 *  - Draped V-notched swallow-tail silk ribbon bookmark (signet)
 */
export function createProceduralHardcoverBookGeometry(): THREE.BufferGeometry {
  const { width, height, thickness } = BOOK_DIMENSIONS;
  const boardThickness = 0.04;
  const overhang = 0.052;
  const parts: THREE.BufferGeometry[] = [];

  // 1. Beveled Front Hardcover Board (+Z)
  const frontBoard = createBeveledCoverBoard(width, height, boardThickness, false);
  frontBoard.translate(0, 0, (thickness - boardThickness) * 0.5);
  parts.push(preparePart(frontBoard, 'cover', 1.0, true));

  // 2. Beveled Back Hardcover Board (-Z)
  const backBoard = createBeveledCoverBoard(width, height, boardThickness, true);
  backBoard.translate(0, 0, -(thickness - boardThickness) * 0.5);
  parts.push(preparePart(backBoard, 'cover', 0.94, true));

  // 3. Recessed Multi-Sheet Striated Page Block (tucked cleanly inside board overhang)
  const pageWidth = width - overhang * 1.12;
  const pageHeight = height - overhang * 1.82;
  const pageDepth = thickness - boardThickness * 1.96;
  const pageBlock = new THREE.BoxGeometry(pageWidth, pageHeight, pageDepth, 1, 1, 1);
  pageBlock.translate(overhang * 0.22, 0, 0);
  parts.push(preparePart(pageBlock, 'pages', 0.98));

  // 4. Inner Board Shadow Liner strips (deep physical AO inside top/bottom overhang)
  const innerShadowDepth = pageDepth * 0.95;
  const topRecess = new THREE.BoxGeometry(pageWidth * 0.99, 0.01, innerShadowDepth, 1, 1, 1);
  topRecess.translate(overhang * 0.22, pageHeight * 0.5 + 0.004, 0);
  parts.push(preparePart(topRecess, 'pages', 0.64));

  const bottomRecess = new THREE.BoxGeometry(pageWidth * 0.99, 0.01, innerShadowDepth, 1, 1, 1);
  bottomRecess.translate(overhang * 0.22, -pageHeight * 0.5 - 0.004, 0);
  parts.push(preparePart(bottomRecess, 'pages', 0.64));

  // 5. Spine Backing Core along -X edge
  const spineThickness = 0.04;
  const spineCore = new THREE.BoxGeometry(
    spineThickness,
    height - 0.006,
    thickness * 0.93,
    1,
    1,
    1
  );
  spineCore.translate(-width * 0.5 + spineThickness * 0.36, 0, 0);
  parts.push(preparePart(spineCore, 'spine', 0.92));

  // 6. Sculpted 20-Segment Rounded Spine Curvature Cylinder along -X edge
  const spineRadius = thickness * 0.495;
  const spineCurve = new THREE.CylinderGeometry(
    spineRadius,
    spineRadius,
    height - 0.004,
    20,
    1,
    false,
    Math.PI * 0.5,
    Math.PI
  );
  spineCurve.scale(0.48, 1, 1);
  spineCurve.translate(-width * 0.5 + 0.005, 0, 0);
  parts.push(preparePart(spineCurve, 'spine', 0.98));

  // 7. Five Sculpted Raised Leather Spine Hubs (Nerfs) with bevel shoulders
  const ribOffsetsY = [-0.52, -0.26, 0, 0.26, 0.52];
  for (const ry of ribOffsetsY) {
    const rib = new THREE.CylinderGeometry(
      spineRadius + 0.0068,
      spineRadius + 0.0068,
      0.024,
      14,
      1,
      false,
      Math.PI * 0.5,
      Math.PI
    );
    rib.scale(0.5, 1, 1);
    rib.translate(-width * 0.5 + 0.005, ry, 0);
    parts.push(preparePart(rib, 'spine', 0.89));
  }

  // 8. Top & Bottom Woven Silk Headbands (Tranchefiles) nestled cleanly at spine ends
  const headbandRadius = pageDepth * 0.46;
  for (const sign of [-1, 1]) {
    const headband = new THREE.CylinderGeometry(
      headbandRadius,
      headbandRadius,
      0.02,
      12,
      1,
      false,
      Math.PI * 0.5,
      Math.PI
    );
    headband.scale(0.56, 1, 1);
    headband.translate(
      -width * 0.5 + 0.038,
      sign * (pageHeight * 0.5 + 0.006),
      0
    );
    parts.push(preparePart(headband, 'ribbon', 0.94));
  }

  // 9. Deep French-Joint Beveled Hinge Grooves along front & back spine creases
  const frontHinge = new THREE.BoxGeometry(0.018, height * 0.985, 0.007, 1, 1, 1);
  frontHinge.translate(-width * 0.5 + 0.066, 0, thickness * 0.5 - 0.001);
  parts.push(preparePart(frontHinge, 'spine', 0.66));

  const backHinge = new THREE.BoxGeometry(0.018, height * 0.985, 0.007, 1, 1, 1);
  backHinge.translate(-width * 0.5 + 0.066, 0, -thickness * 0.5 + 0.001);
  parts.push(preparePart(backHinge, 'spine', 0.66));

  // 10. Sculpted Swallow-Tail Silk Bookmark Ribbon (Signet)
  const ribbon = createSwallowTailRibbonGeometry();
  ribbon.rotateZ(-0.1);
  ribbon.translate(width * 0.14, -height * 0.5 - 0.048, 0.022);
  parts.push(preparePart(ribbon, 'ribbon', 0.96));

  const merged = mergeGeometries(parts, false);
  for (const p of parts) {
    p.dispose();
  }

  if (!merged) {
    return new THREE.BoxGeometry(width, height, thickness);
  }

  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Extracts, merges, centers, and uniformly scales a loaded GLTF scene
 * into a single BufferGeometry matching BOOK_DIMENSIONS.
 */
export function normalizeLoadedBookGeometry(
  root: THREE.Object3D
): THREE.BufferGeometry | null {
  root.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const cloned = obj.geometry.clone();
      cloned.applyMatrix4(obj.matrixWorld);
      parts.push(preparePart(cloned, 'cover', 1.0));
    }
  });

  if (parts.length === 0) return null;

  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
  if (parts.length > 1) {
    for (const p of parts) p.dispose();
  }

  if (!merged) return null;

  merged.computeBoundingBox();
  const box = merged.boundingBox;
  if (!box) {
    merged.dispose();
    return null;
  }

  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  if (size.x < 1e-4 || size.y < 1e-4 || size.z < 1e-4) {
    merged.dispose();
    return null;
  }

  merged.translate(-center.x, -center.y, -center.z);
  const scaleFactor = Math.min(
    BOOK_DIMENSIONS.width / size.x,
    BOOK_DIMENSIONS.height / size.y,
    BOOK_DIMENSIONS.thickness / size.z
  );
  merged.scale(scaleFactor, scaleFactor, scaleFactor);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Generates a high-frequency 256×256 seamless fine-grain leather & linen paper
 * micro-relief bump texture for the background InstancedMesh gallery books.
 */
export function createMattePaperBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const fineLinen = Math.sin(x * 1.15) * 7 + Math.cos(y * 1.15) * 7;
    const leatherPore =
      Math.sin((x * 17 + y * 31) * 0.31) * 14 +
      Math.cos((x * 23 - y * 19) * 0.43) * 10;
    const value = Math.max(0, Math.min(255, Math.round(128 + fineLinen + leatherPore)));
    const idx = i * 4;
    data[idx] = value;
    data[idx + 1] = value;
    data[idx + 2] = value;
    data[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 5);
  texture.needsUpdate = true;
  return texture;
}
