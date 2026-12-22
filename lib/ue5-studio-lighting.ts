import * as THREE from 'three';

/**
 * Creates a pitch-black negative-fill Unreal Engine 5 studio light-stage IBL
 * via PMREMGenerator with 5 precision HDR softbox panels.
 *
 * Unlike default RoomEnvironment (which floods dark leather with grey ambient),
 * negative-fill studio softboxes keep deep emerald, crimson burgundy, and
 * midnight sapphire bindings rich & velvety while making hot-stamped 24K gold
 * foil and beveled edges glint like real studio photography.
 */
export function createUnrealStudioEnvironment(
  renderer: THREE.WebGLRenderer
): { texture: THREE.Texture; dispose: () => void } {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const studioScene = new THREE.Scene();
  studioScene.background = new THREE.Color(0x040710);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const addSoftbox = (
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    r: number,
    g: number,
    b: number
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(r, g, b),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    studioScene.add(mesh);
    disposableGeos.push(geo);
    disposableMats.push(mat);
  };

  // 1. Overhead Warm Champagne Silk Strip Softbox (catches top bevel & upper embossed gold)
  addSoftbox(14, 3.2, [0.5, 9.5, 3.5], [0, 0, 0], 4.2, 3.45, 2.15);

  // 2. Front-Right 40° Hero Key Softbox (ignites 24K gold foil normal-map bevels)
  addSoftbox(6.0, 9.2, [6.8, 3.6, 8.0], [0, 0, 0], 5.4, 4.55, 2.9);

  // 3. Left Grazing Sapphire-Emerald Rim Strip (crisp obsidian studio contour along spine & hubs)
  addSoftbox(3.4, 12.0, [-8.6, 1.4, 2.2], [0, 0, 0], 1.15, 2.45, 3.25);

  // 4. Right-Back Hot Golden Amber Kicker Strip (ignites beveled board overhang & gilded page leaves)
  addSoftbox(3.6, 11.5, [8.2, 1.8, -4.2], [0, 0, 0], 6.0, 4.15, 1.55);

  // 5. Warm Front-Center Champagne Specular Fill Softbox (makes flat 24K gold filigree gleam luminous gold)
  addSoftbox(13.5, 9.0, [0.8, 1.8, 11.8], [0, 0, 0], 2.05, 1.68, 1.12);

  // 6. Subtle Lower Front Fill Bounce (reveals bottom gold filigree & emerald ribbon)
  addSoftbox(9.5, 3.4, [0, -7.6, 5.2], [0, 0, 0], 0.58, 0.56, 0.68);

  const envRT = pmrem.fromScene(studioScene, 0.032);

  for (const g of disposableGeos) g.dispose();
  for (const m of disposableMats) m.dispose();
  pmrem.dispose();

  return {
    texture: envRT.texture,
    dispose: () => {
      envRT.dispose();
    },
  };
}

export interface VolumetricSanctuaryFX {
  group: THREE.Group;
  update: (timeSec: number) => void;
  dispose: () => void;
}

/**
 * Builds subtle UE5-style volumetric diagonal golden cathedral light shafts,
 * an obsidian sanctuary floor reflection pool, and a soft physical contact
 * shadow directly beneath the floating Hero Book.
 */
export function createVolumetricSanctuaryFX(): VolumetricSanctuaryFX {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.ShaderMaterial[] = [];

  const rayVertexShader = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  // 1. Radiant Warm Ambre & Or Sunburst Halo directly behind the central focus book
  const sunburstGeo = new THREE.PlaneGeometry(6.4, 5.6);
  const sunburstMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: rayVertexShader,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        p.x *= 0.92;
        float r = length(p);
        float angle = atan(p.y, p.x);

        // Soft warm amber-gold core glow + delicate radial light rays
        float core = exp(-r * r * 3.1);
        float midHalo = exp(-r * r * 1.35) * 0.46;
        float rays = 0.72
          + 0.16 * sin(angle * 12.0 + uTime * 0.18)
          + 0.12 * cos(angle * 7.0 - uTime * 0.12);
        float rayMask = exp(-r * 1.45) * smoothstep(0.08, 0.34, r) * rays * 0.42;

        float breathe = 0.94 + 0.06 * sin(uTime * 0.95);
        float edgeFade = smoothstep(1.0, 0.52, r);
        vec3 goldInner = vec3(1.0, 0.84, 0.44);
        vec3 amberOuter = vec3(0.86, 0.54, 0.16);
        vec3 col = mix(amberOuter, goldInner, clamp(core * 1.3, 0.0, 1.0));
        float alpha = (core * 0.68 + midHalo * 0.48 + rayMask) * breathe * edgeFade;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  const sunburstMesh = new THREE.Mesh(sunburstGeo, sunburstMat);
  sunburstMesh.position.set(0, 0.08, 1.35);
  group.add(sunburstMesh);
  geos.push(sunburstGeo);
  mats.push(sunburstMat);

  // 2. Soft physical dark contact shadow disc directly below the floating Hero Book
  const shadowGeo = new THREE.PlaneGeometry(2.6, 2.2);
  const shadowMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: rayVertexShader,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        p.x *= 1.15;
        float r = length(p);
        float breathe = 0.94 + 0.06 * sin(uTime * 1.25);
        float alpha = exp(-r * r * 3.6) * 0.56 * breathe * smoothstep(1.0, 0.55, r);
        gl_FragColor = vec4(0.01, 0.02, 0.04, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI * 0.46;
  shadowMesh.position.set(0, -1.48, 2.55);
  group.add(shadowMesh);
  geos.push(shadowGeo);
  mats.push(shadowMat);

  // 3. Warm golden caustic floor pool directly beneath the central focus book
  const haloGeo = new THREE.PlaneGeometry(4.4, 4.4);
  const haloMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: rayVertexShader,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float core = exp(-r * r * 3.2);
        float pulse = 0.92 + 0.08 * sin(uTime * 1.15);
        vec3 col = mix(vec3(0.75, 0.46, 0.14), vec3(1.0, 0.85, 0.45), core);
        float alpha = core * 0.24 * pulse * smoothstep(1.0, 0.65, r);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.rotation.x = -Math.PI * 0.46;
  haloMesh.position.set(0, -1.54, 2.45);
  group.add(haloMesh);
  geos.push(haloGeo);
  mats.push(haloMat);

  return {
    group,
    update: (timeSec: number) => {
      for (const m of mats) {
        m.uniforms.uTime.value = timeSec;
      }
    },
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
