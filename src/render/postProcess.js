import * as THREE from 'three';

// 06 / 06 · Ultimate Studio Ghibli Post-Processing Pipeline (Depth-Aware Ink + Distance Kuwahara + Painter Curve):
//   Stage 1 · 分距离 Kuwahara 水粉笔触:
//             Strictly gated by Alpha ID >= 0.60 (Grass & Terrain ONLY!), skipping hero (< 0.23) AND
//             distant mountains / village / trees / clouds (0.25..0.59). Fades in smoothly across mid-ground
//             meadow (8.5m..22m) while keeping foreground 5cm grass blades crisp and rejecting non-grass taps!
//   Stage 2 · 深度感知暖墨线稿 (Depth-Aware Warm Ink Pass):
//             Detects adjacent Alpha ID jumps where alpha < 0.23 (hero parts: cape 0.03, hat 0.06, pants 0.15...).
//             Compares linearized depth buffer: whenever grass or foreground props are CLOSER than the hero
//             (dN < dC - eps), immediately SKIPS drawing ink ("草叶挡腿自动停笔不描黑边")!
//             Warm sepia-brown ink strictly derived from underlying color: baseCol * vec3(0.20, 0.14, 0.15).
//   Stage 3 · 画家保色曲线 + 暖纸蓝墨底色 (Zero industrial ACES!):
//             Hue-preserving painter luminance shoulder + warm watercolor paper highlights + cool blue-ink shadows
//             + final linear -> sRGB encoding.

export const WARM_INK_MULTIPLIER = [0.20, 0.14, 0.15];
export const HERO_ALPHA_THRESHOLD = 0.23;
export const KUWAHARA_ALPHA_THRESHOLD = 0.60;

export const POST_PROCESS_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const POST_PROCESS_FRAGMENT_SHADER = `
  precision highp float;

  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec2 uTexelSize;
  uniform float uNear;
  uniform float uFar;
  uniform vec3 uPaperTint;
  uniform vec3 uInkShadowBias;

  varying vec2 vUv;

  float linearizeDepth(float rawDepth) {
    float zNdc = rawDepth * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - zNdc * (uFar - uNear)));
  }

  // Exact sRGB transfer curve
  vec3 linearToSrgb(vec3 c) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  // 4-Quadrant Edge-Preserving Kuwahara Gouache Filter (strictly blends same surface-family taps!)
  vec3 applyGrassKuwahara(vec2 uv, vec3 centerCol, float centerAlpha) {
    vec3 m0 = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), m3 = vec3(0.0);
    vec3 s0 = vec3(0.0), s1 = vec3(0.0), s2 = vec3(0.0), s3 = vec3(0.0);

    // Quadrant 0: [-2..0, -2..0]
    for (int y = -2; y <= 0; y++) {
      for (int x = -2; x <= 0; x++) {
        vec4 tap = texture2D(tColor, uv + vec2(float(x), float(y)) * uTexelSize);
        vec3 c = (abs(tap.a - centerAlpha) < 0.14) ? tap.rgb : centerCol;
        m0 += c;
        s0 += c * c;
      }
    }
    // Quadrant 1: [0..+2, -2..0]
    for (int y = -2; y <= 0; y++) {
      for (int x = 0; x <= 2; x++) {
        vec4 tap = texture2D(tColor, uv + vec2(float(x), float(y)) * uTexelSize);
        vec3 c = (abs(tap.a - centerAlpha) < 0.14) ? tap.rgb : centerCol;
        m1 += c;
        s1 += c * c;
      }
    }
    // Quadrant 2: [-2..0, 0..+2]
    for (int y = 0; y <= 2; y++) {
      for (int x = -2; x <= 0; x++) {
        vec4 tap = texture2D(tColor, uv + vec2(float(x), float(y)) * uTexelSize);
        vec3 c = (abs(tap.a - centerAlpha) < 0.14) ? tap.rgb : centerCol;
        m2 += c;
        s2 += c * c;
      }
    }
    // Quadrant 3: [0..+2, 0..+2]
    for (int y = 0; y <= 2; y++) {
      for (int x = 0; x <= 2; x++) {
        vec4 tap = texture2D(tColor, uv + vec2(float(x), float(y)) * uTexelSize);
        vec3 c = (abs(tap.a - centerAlpha) < 0.14) ? tap.rgb : centerCol;
        m3 += c;
        s3 += c * c;
      }
    }

    const float invN = 1.0 / 9.0;
    m0 *= invN; m1 *= invN; m2 *= invN; m3 *= invN;
    vec3 v0 = max(vec3(0.0), s0 * invN - m0 * m0);
    vec3 v1 = max(vec3(0.0), s1 * invN - m1 * m1);
    vec3 v2 = max(vec3(0.0), s2 * invN - m2 * m2);
    vec3 v3 = max(vec3(0.0), s3 * invN - m3 * m3);

    float sig0 = v0.r + v0.g + v0.b;
    float sig1 = v1.r + v1.g + v1.b;
    float sig2 = v2.r + v2.g + v2.b;
    float sig3 = v3.r + v3.g + v3.b;

    vec3 bestMean = m0;
    float bestVar = sig0;
    if (sig1 < bestVar) { bestVar = sig1; bestMean = m1; }
    if (sig2 < bestVar) { bestVar = sig2; bestMean = m2; }
    if (sig3 < bestVar) { bestMean = m3; }
    return bestMean;
  }

  // Subtle low-frequency watercolor paper tooth (pure gentle warmth, zero digital grit)
  float softPaperTooth(vec2 uv) {
    float p1 = sin(uv.x * 190.0 + sin(uv.y * 65.0) * 1.4) * cos(uv.y * 165.0 - sin(uv.x * 55.0) * 1.2);
    float p2 = sin((uv.x + uv.y) * 110.0) * cos((uv.x - uv.y) * 95.0);
    return (p1 * 0.6 + p2 * 0.4);
  }

  // Painter's Hue/Chroma-Preserving Tone Curve (replaces industrial ACES!)
  // Preserves pure gouache greens, warm coral roofs & cobalt cape without ACES yellow/grey shift!
  vec3 painterToneMap(vec3 col) {
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float safeLuma = max(luma, 0.0001);
    // Gentle painterly S-curve shoulder with vibrant midtone clarity
    float mappedLuma = (safeLuma * (1.0 + safeLuma * 0.10)) / (1.0 + safeLuma * 0.86);
    vec3 preserved = col * (mappedLuma / safeLuma);
    // Soft highlight roll-off only for extreme sun/snow peaks (> 0.96)
    float hiRoll = smoothstep(0.95, 1.55, mappedLuma) * 0.32;
    return mix(preserved, vec3(mappedLuma), hiRoll);
  }

  void main() {
    vec4 centerSample = texture2D(tColor, vUv);
    vec3 col = centerSample.rgb;
    float alphaC = centerSample.a;
    float rawDepthC = texture2D(tDepth, vUv).r;
    float linDepthC = linearizeDepth(rawDepthC);

    // =========================================================================
    // STAGE 1 · 分距离 Kuwahara 水粉笔触:
    //   - alpha >= 0.85 (草地地形 1.00): 完整中景水粉笔触 (0.72 权重)
    //   - 0.60 <= alpha < 0.85 (中景开阔海面 0.72): 轻微手绘海面笔触感 (0.34 权重)
    //   - alpha < 0.60 (主角 <0.23, 远景灯塔 0.38, 远山 0.42, 岸边白沫/波光 0.45): 跳过模糊保锐利!
    // =========================================================================
    if (alphaC >= 0.60) {
      bool isGrass = alphaC >= 0.85;
      float kDist = isGrass
        ? (smoothstep(9.0, 22.0, linDepthC) * (1.0 - smoothstep(88.0, 128.0, linDepthC)))
        : (smoothstep(18.0, 42.0, linDepthC) * (1.0 - smoothstep(115.0, 185.0, linDepthC)));
      if (kDist > 0.01) {
        vec3 kCol = applyGrassKuwahara(vUv, col, alphaC);
        col = mix(col, kCol, kDist * (isGrass ? 0.72 : 0.34));
      }
    }

    // =========================================================================
    // STAGE 2 · ① 深度感知暖墨线稿 (Depth-Aware Warm Ink Pass for Hero < 0.23!)
    //           "草叶挡腿自动停笔不描黑边": compares depth buffer so closer grass
    //           blades occluding the hero's boots/legs NEVER get outlined!
    // =========================================================================
    if (alphaC < 0.23) {
      vec2 offsets[4];
      offsets[0] = vec2( uTexelSize.x, 0.0);
      offsets[1] = vec2(-uTexelSize.x, 0.0);
      offsets[2] = vec2(0.0,  uTexelSize.y);
      offsets[3] = vec2(0.0, -uTexelSize.y);

      float inkEdge = 0.0;
      float depthEps = 0.05 + linDepthC * 0.004;

      for (int i = 0; i < 4; i++) {
        vec2 nUv = vUv + offsets[i];
        float aN = texture2D(tColor, nUv).a;
        float dN = linearizeDepth(texture2D(tDepth, nUv).r);

        if (aN >= 0.23) {
          // Non-hero neighbor (grass / road / sky / tree):
          // CRITICAL DEPTH CHECK -> If neighbor is CLOSER (e.g. foreground grass blade blocking hero leg),
          // SKIP immediately so we NEVER draw an ugly black outline along grass blades!
          if (dN < linDepthC - depthEps) {
            continue;
          }
          // Otherwise neighbor is BEHIND the hero -> crisp outer silhouette warm ink line!
          inkEdge = max(inkEdge, 0.92);
        } else {
          // Both pixels are hero parts (< 0.23): check unique Alpha ID jump (cape 0.03 vs hat 0.06 vs pants 0.15...)
          float idDiff = abs(alphaC - aN);
          if (idDiff > 0.016) {
            // Draw crisp 1px seam only on the closer side of the part boundary (keeps lines razor thin!)
            if (linDepthC <= dN + 0.05) {
              inkEdge = max(inkEdge, 0.88);
            }
          } else if (dN - linDepthC > 0.18) {
            // Internal cloth/hat fold silhouette jump
            inkEdge = max(inkEdge, 0.65);
          }
        }
      }

      if (inkEdge > 0.01) {
        // Gentle distance fade only when camera is very far away (> 26m)
        float distFade = 1.0 - smoothstep(24.0, 48.0, linDepthC);
        // 06 / 06 EXACT Warm Brown-Ink Color Formula: baseColor * vec3(0.20, 0.14, 0.15)
        vec3 warmInk = col * vec3(0.20, 0.14, 0.15);
        col = mix(col, warmInk, inkEdge * distFade * 0.86);
      }
    }

    // =========================================================================
    // STAGE 3 · 画家保色曲线 + 暖纸蓝墨底色 (Zero ACES!)
    // =========================================================================
    col = painterToneMap(max(col, vec3(0.0)));

    // Split-tone watercolor paper warmth in highlights + cool blue-ink depth in shadows
    float outLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float shadowW = 1.0 - smoothstep(0.04, 0.44, outLuma);
    float hiW = smoothstep(0.42, 0.94, outLuma);
    col = col * mix(vec3(1.0), uPaperTint, hiW) + uInkShadowBias * shadowW;

    // Ultra-delicate warm paper sheen + gentle cinematic lens framing
    col *= 1.0 + softPaperTooth(vUv) * 0.0065;
    vec2 vigP = vUv * 2.0 - 1.0;
    col *= 1.0 - dot(vigP, vigP) * 0.032;

    gl_FragColor = vec4(linearToSrgb(clamp(col, 0.0, 1.0)), 1.0);
  }
`;

export function createGhibliPostProcessor(renderer, camera, skyPreset) {
  const supportsHalfFloat =
    renderer.capabilities.isWebGL2 &&
    (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));

  const dpr = renderer.getPixelRatio();
  const w = Math.max(1, Math.floor(window.innerWidth * dpr));
  const h = Math.max(1, Math.floor(window.innerHeight * dpr));

  const depthTexture = new THREE.DepthTexture(w, h);
  depthTexture.format = THREE.DepthFormat;
  depthTexture.type = THREE.UnsignedIntType;
  depthTexture.minFilter = THREE.NearestFilter;
  depthTexture.magFilter = THREE.NearestFilter;

  const renderTarget = new THREE.WebGLRenderTarget(w, h, {
    type: supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    // NearestFilter preserves crisp un-interpolated Alpha Material IDs across every pixel boundary!
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: true,
    depthTexture,
    generateMipmaps: false
  });

  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const postMaterial = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tColor: { value: renderTarget.texture },
      tDepth: { value: depthTexture },
      uTexelSize: { value: new THREE.Vector2(1 / w, 1 / h) },
      uNear: { value: camera.near },
      uFar: { value: camera.far },
      uPaperTint: { value: skyPreset.paperTint.clone() },
      uInkShadowBias: { value: skyPreset.inkShadowBias.clone() }
    },
    vertexShader: POST_PROCESS_VERTEX_SHADER,
    fragmentShader: POST_PROCESS_FRAGMENT_SHADER
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMaterial);
  quad.frustumCulled = false;
  postScene.add(quad);

  return {
    renderTarget,
    postMaterial,
    supportsHalfFloat,
    resize(cssWidth, cssHeight) {
      const pr = renderer.getPixelRatio();
      const rw = Math.max(1, Math.floor(cssWidth * pr));
      const rh = Math.max(1, Math.floor(cssHeight * pr));
      renderTarget.setSize(rw, rh);
      postMaterial.uniforms.uTexelSize.value.set(1 / rw, 1 / rh);
    },
    applySkyPreset(p) {
      postMaterial.uniforms.uPaperTint.value.copy(p.paperTint);
      postMaterial.uniforms.uInkShadowBias.value.copy(p.inkShadowBias);
    },
    render(scene, cam) {
      postMaterial.uniforms.uNear.value = cam.near;
      postMaterial.uniforms.uFar.value = cam.far;

      renderer.setRenderTarget(renderTarget);
      renderer.clear();
      renderer.render(scene, cam);

      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    }
  };
}
