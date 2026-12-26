import * as THREE from 'three';

// Tropical day/night sky dome, sun & moon, voxel clouds, dynamic lighting,
// shimmering translucent turquoise water material, and tropical rain particles.

export class TropicalEnvironment {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;

    // 0.0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset
    // Start at bright scenic tropical morning (~09:10 AM -> 0.38)
    this.timeOfDay = 0.38;
    this.dayCount = 1;
    this.dayDurationSec = 720; // 12 minutes per full cycle

    // Weather: gentle sunny-first tropical showers
    this.isRaining = false;
    this.weatherTimer = 180;
    this.rainIntensity = 0;

    // Fog
    this.fog = new THREE.FogExp2(0x88dcf2, 0.0052);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x88dcf2);

    // Directional Sunlight & Hemisphere Fill
    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 2.0);
    this.sunLight.position.set(80, 120, 60);
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0x9be6ff, 0x628050, 0.95);
    this.scene.add(this.hemiLight);

    // Sky Dome Shader
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2d9be8) },
        horizonColor: { value: new THREE.Color(0x9be5f5) },
        sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
        sunColor: { value: new THREE.Color(0xfff0b0) },
        nightFactor: { value: 0.0 }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float nightFactor;
        varying vec3 vWorldPos;
        void main() {
          vec3 d = normalize(vWorldPos);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
          float sunDot = max(dot(d, sunDir), 0.0);
          col += sunColor * pow(sunDot, 48.0) * 0.65 * (1.0 - nightFactor * 0.9);
          col += sunColor * pow(sunDot, 4.0) * 0.14 * (1.0 - nightFactor);
          // Crisp tiny stars at night
          if (nightFactor > 0.25 && d.y > 0.08) {
            float sx = floor(d.x * 160.0);
            float sy = floor(d.y * 160.0);
            float sz = floor(d.z * 160.0);
            float star = fract(sin(dot(vec3(sx, sy, sz), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            if (star > 0.9965) {
              col += vec3(0.95, 0.97, 1.0) * nightFactor * 0.9;
            }
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(260, 24, 16), this.skyMat);
    this.scene.add(this.skyDome);

    // Blocky Sun & Moon
    this.sunMesh = new THREE.Mesh(
      new THREE.BoxGeometry(16, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff3a8, fog: false })
    );
    this.scene.add(this.sunMesh);

    this.moonMesh = new THREE.Mesh(
      new THREE.BoxGeometry(11, 11, 11),
      new THREE.MeshBasicMaterial({ color: 0xdbeeff, fog: false })
    );
    this.scene.add(this.moonMesh);

    // Drifting Voxel Clouds
    this.clouds = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      fog: true
    });
    for (let i = 0; i < 22; i++) {
      const cw = 10 + (i % 4) * 5;
      const cd = 8 + ((i * 3) % 4) * 4;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(cw, 2.2, cd), cloudMat);
      mesh.position.set(
        (i * 47) % 340 - 10,
        54 + (i % 3) * 3,
        (i * 71) % 340 - 10
      );
      this.clouds.add(mesh);
    }
    this.cloudMat = cloudMat;
    this.scene.add(this.clouds);

    // Custom Animated Turquoise Water Shader Material (shared by all chunk water meshes)
    this.waterTime = 0;
    this.waterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexColors: true,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
        uFogColor: { value: new THREE.Color(0x88dcf2) },
        uFogDensity: { value: 0.0052 },
        uDayBright: { value: 1.0 }
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vWave;
        void main() {
          vColor = color;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w = sin(wp.x * 0.65 + uTime * 1.9) * 0.065 + cos(wp.z * 0.55 + uTime * 1.45) * 0.055;
          wp.y += w;
          vWave = w;
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uDayBright;
        uniform float uTime;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying float vWave;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 norm = normalize(vec3(
            cos(vWorldPos.x * 0.65 + uTime * 1.9) * 0.14,
            1.0,
            -sin(vWorldPos.z * 0.55 + uTime * 1.45) * 0.14
          ));
          float fresnel = pow(1.0 - max(dot(viewDir, norm), 0.0), 3.0);
          vec3 baseCol = mix(vec3(0.06, 0.56, 0.66), vec3(0.16, 0.80, 0.82), clamp(vWave * 4.5 + 0.5, 0.0, 1.0));
          baseCol = mix(baseCol, vColor * vec3(0.32, 0.86, 0.92), 0.35);
          // Specular sunlight sparkle on waves
          vec3 h = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(norm, h), 0.0), 64.0) * 0.65;
          vec3 col = (baseCol + vec3(1.0, 0.95, 0.8) * spec) * (0.35 + 0.65 * uDayBright);
          col = mix(col, uFogColor, clamp(fresnel * 0.45, 0.0, 0.45));

          // Exponential squared fog matching scene
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, mix(0.68, 0.88, fresnel));
        }
      `
    });

    // Vast ocean skirt surrounding world boundary so horizon always looks endless
    const skirtGeo = new THREE.PlaneGeometry(1400, 1400);
    skirtGeo.rotateX(-Math.PI / 2);
    this.oceanSkirt = new THREE.Mesh(skirtGeo, this.waterMat);
    this.oceanSkirt.position.set(160, world.seaLevel + 0.84, 160);
    // Punch center hole via shader? Simpler: place 4 edge strips outside 0..320!
    this.scene.remove(this.oceanSkirt);
    this.oceanBorder = new THREE.Group();
    const borderMat = new THREE.MeshBasicMaterial({
      color: 0x1a9ab0,
      transparent: true,
      opacity: 0.86
    });
    const ySurf = world.seaLevel + 0.84;
    const strips = [
      [160, ySurf, -240, 1280, 480],
      [160, ySurf, 560, 1280, 480],
      [-240, ySurf, 160, 480, 320],
      [560, ySurf, 160, 480, 320]
    ];
    for (const [sx, sy, sz, sw, sd] of strips) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, sd), borderMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(sx, sy, sz);
      this.oceanBorder.add(m);
    }
    this.borderMat = borderMat;
    this.scene.add(this.oceanBorder);

    // Tropical Rain Particles
    this.rainCount = 550;
    const rainPos = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 44;
      const ry = Math.random() * 26;
      const rz = (Math.random() - 0.5) * 44;
      rainPos[i * 6 + 0] = rx;
      rainPos[i * 6 + 1] = ry;
      rainPos[i * 6 + 2] = rz;
      rainPos[i * 6 + 3] = rx - 0.08;
      rainPos[i * 6 + 4] = ry - 1.25;
      rainPos[i * 6 + 5] = rz - 0.05;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0xcbeeff, transparent: true, opacity: 0.0 })
    );
    this.scene.add(this.rainLines);
  }

  getTimeString() {
    const totalHours = this.timeOfDay * 24;
    const hh = Math.floor(totalHours) % 24;
    const mm = Math.floor((totalHours - Math.floor(totalHours)) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  isNight() {
    return this.timeOfDay < 0.22 || this.timeOfDay > 0.78;
  }

  skipToMorning() {
    this.timeOfDay = 0.29;
    this.dayCount += 1;
    this.isRaining = false;
    this.weatherTimer = 150 + Math.random() * 140;
  }

  update(dt, focusPos) {
    this.waterTime += dt;
    this.timeOfDay += dt / this.dayDurationSec;
    if (this.timeOfDay >= 1.0) {
      this.timeOfDay -= 1.0;
      this.dayCount += 1;
    }

    // Weather transitions (predominantly sunny tropical days, occasional refreshing rain)
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.isRaining = !this.isRaining;
      this.weatherTimer = this.isRaining
        ? 45 + Math.random() * 45
        : 150 + Math.random() * 180;
    }
    const targetRain = this.isRaining ? 1 : 0;
    this.rainIntensity += (targetRain - this.rainIntensity) * Math.min(1, dt * 0.6);

    // Sun angle around X-axis
    const theta = (this.timeOfDay - 0.25) * Math.PI * 2;
    const sunDir = new THREE.Vector3(Math.cos(theta), Math.sin(theta), 0.34).normalize();
    const elev = sunDir.y;

    const dayBright = THREE.MathUtils.clamp((elev + 0.14) / 0.55, 0.0, 1.0);
    const duskFactor = THREE.MathUtils.clamp(1.0 - Math.abs(elev - 0.06) / 0.26, 0.0, 1.0);
    const nightFactor = 1.0 - dayBright;

    // Sky colors: vibrant tropical blue -> golden coral sunset -> deep starry teal-indigo night
    const topDay = new THREE.Color(0x2895e8);
    const topDusk = new THREE.Color(0x4b589c);
    const topNight = new THREE.Color(0x0b1a2e);
    const topCol = topNight.clone().lerp(topDay, dayBright).lerp(topDusk, duskFactor * 0.55);

    const horDay = new THREE.Color(0x9be5f5);
    const horDusk = new THREE.Color(0xf7a26a);
    const horNight = new THREE.Color(0x142c47);
    const horCol = horNight.clone().lerp(horDay, dayBright).lerp(horDusk, duskFactor * 0.72);

    if (this.rainIntensity > 0.02) {
      const stormTop = new THREE.Color(0x52697a);
      const stormHor = new THREE.Color(0x88a1b0);
      topCol.lerp(stormTop, this.rainIntensity * 0.55 * dayBright);
      horCol.lerp(stormHor, this.rainIntensity * 0.55 * dayBright);
    }

    this.skyMat.uniforms.topColor.value.copy(topCol);
    this.skyMat.uniforms.horizonColor.value.copy(horCol);
    this.skyMat.uniforms.sunDir.value.copy(sunDir);
    this.skyMat.uniforms.nightFactor.value = nightFactor;

    this.scene.background.copy(horCol);
    this.fog.color.copy(horCol);
    this.fog.density = 0.0044 + this.rainIntensity * 0.0045 + nightFactor * 0.0022;

    // Dynamic lights
    this.sunLight.position.set(
      focusPos.x + sunDir.x * 95,
      focusPos.y + Math.max(12, Math.abs(sunDir.y) * 95),
      focusPos.z + sunDir.z * 95
    );
    const sunCol = new THREE.Color(0xfff5d8).lerp(new THREE.Color(0xff9c54), duskFactor * 0.7);
    this.sunLight.color.copy(sunCol);
    this.sunLight.intensity = (0.18 + dayBright * 1.95) * (1 - this.rainIntensity * 0.42);
    this.hemiLight.intensity = (0.28 + dayBright * 0.72) * (1 - this.rainIntensity * 0.25);

    // Keep sky dome, sun, moon centered around player
    this.skyDome.position.copy(focusPos);
    this.sunMesh.position.copy(focusPos).addScaledVector(sunDir, 200);
    this.sunMesh.visible = elev > -0.15;
    this.moonMesh.position.copy(focusPos).addScaledVector(sunDir, -200);
    this.moonMesh.visible = elev < 0.22;

    // Drift voxel clouds
    this.cloudMat.opacity = 0.42 + dayBright * 0.36;
    this.cloudMat.color.copy(new THREE.Color(0xffffff).lerp(new THREE.Color(0xb6c7d4), this.rainIntensity * 0.65).lerp(new THREE.Color(0x2a405a), nightFactor * 0.7));
    for (const c of this.clouds.children) {
      c.position.x += dt * (2.1 + this.rainIntensity * 2.5);
      if (c.position.x > 340) c.position.x = -20;
    }

    // Update animated turquoise water shader
    this.waterMat.uniforms.uTime.value = this.waterTime;
    this.waterMat.uniforms.uSunDir.value.copy(sunDir);
    this.waterMat.uniforms.uFogColor.value.copy(horCol);
    this.waterMat.uniforms.uFogDensity.value = this.fog.density;
    this.waterMat.uniforms.uDayBright.value = Math.max(0.18, dayBright * (1 - this.rainIntensity * 0.22));
    this.borderMat.color.copy(new THREE.Color(0x1388a1).multiplyScalar(0.32 + dayBright * 0.68));

    // Update rain sheet around player
    this.rainLines.material.opacity = this.rainIntensity * 0.45;
    if (this.rainIntensity > 0.03) {
      this.rainLines.visible = true;
      const arr = this.rainLines.geometry.attributes.position.array;
      for (let i = 0; i < this.rainCount; i++) {
        const bi = i * 6;
        arr[bi + 1] -= dt * 26;
        arr[bi + 4] -= dt * 26;
        if (arr[bi + 1] < -6) {
          arr[bi + 0] = (Math.random() - 0.5) * 44;
          arr[bi + 1] = 20 + Math.random() * 8;
          arr[bi + 2] = (Math.random() - 0.5) * 44;
          arr[bi + 3] = arr[bi + 0] - 0.08;
          arr[bi + 4] = arr[bi + 1] - 1.25;
          arr[bi + 5] = arr[bi + 2] - 0.05;
        }
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
      this.rainLines.position.set(focusPos.x, focusPos.y, focusPos.z);
    } else {
      this.rainLines.visible = false;
    }

    return { dayBright, duskFactor, nightFactor };
  }
}
