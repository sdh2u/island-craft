import * as THREE from 'three';
import { getItemDef } from '../data/items.js';
import { getTileUV } from './textureAtlas.js';

// Third-person blocky tropical explorer avatar (straw sunhat, tunic, animated limbs,
// right-hand held tool/block/rod with swing animation, fishing line & buoyant bobber,
// block target highlight wireframe & progressive crack overlay).

export class PlayerVisual {
  constructor(scene, atlasTexture) {
    this.scene = scene;
    this.atlasTexture = atlasTexture;

    this.root = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    const skinMat = new THREE.MeshLambertMaterial({ color: 0xe9b789 });
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0x2b9db8 }); // turquoise tropical tunic
    const stripeMat = new THREE.MeshLambertMaterial({ color: 0xf4f0e1 });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x9b7247 });
    const hatMat = new THREE.MeshLambertMaterial({ color: 0xe8c76d });
    const bandMat = new THREE.MeshLambertMaterial({ color: 0xd94f43 });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0x4b3322 });
    const shoeMat = new THREE.MeshLambertMaterial({ color: 0x5c3e26 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1d1d22 });

    // Legs (pivoted at hip y = 0.68)
    this.leftLegPivot = new THREE.Group();
    this.leftLegPivot.position.set(-0.13, 0.68, 0);
    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.24), pantsMat);
    leftLeg.position.y = -0.28;
    const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.14, 0.28), shoeMat);
    leftShoe.position.set(0, -0.61, 0.02);
    this.leftLegPivot.add(leftLeg, leftShoe);
    this.bodyPivot.add(this.leftLegPivot);

    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.position.set(0.13, 0.68, 0);
    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.24), pantsMat);
    rightLeg.position.y = -0.28;
    const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.14, 0.28), shoeMat);
    rightShoe.position.set(0, -0.61, 0.02);
    this.rightLegPivot.add(rightLeg, rightShoe);
    this.bodyPivot.add(this.rightLegPivot);

    // Torso (y = 0.68 .. 1.28)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.60, 0.28), shirtMat);
    torso.position.y = 0.98;
    this.bodyPivot.add(torso);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.09, 0.29), stripeMat);
    stripe.position.y = 0.88;
    this.bodyPivot.add(stripe);

    // Small woven backpack on back (-Z when model faces +Z, model faces -Z forward)
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.16), new THREE.MeshLambertMaterial({ color: 0xb07c45 }));
    pack.position.set(0, 0.98, 0.20);
    this.bodyPivot.add(pack);

    // Head (faces -Z so yaw=0 looks North along -Z)
    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 1.28, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), skinMat);
    head.position.y = 0.22;
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.46), hairMat);
    hair.position.set(0, 0.37, 0.02);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.04), eyeMat);
    eyeL.position.set(-0.1, 0.22, -0.22);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.04), eyeMat);
    eyeR.position.set(0.1, 0.22, -0.22);
    // Tropical Straw Sunhat
    const hatBrim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.76), hatMat);
    hatBrim.position.y = 0.44;
    const hatBand = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.48), bandMat);
    hatBand.position.y = 0.49;
    const hatTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.46), hatMat);
    hatTop.position.y = 0.58;
    this.headPivot.add(head, hair, eyeL, eyeR, hatBrim, hatBand, hatTop);
    this.bodyPivot.add(this.headPivot);

    // Left Arm (pivoted at shoulder y = 1.24)
    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(-0.34, 1.22, 0);
    const lSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.22, 0.20), shirtMat);
    lSleeve.position.y = -0.11;
    const lForearm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.36, 0.18), skinMat);
    lForearm.position.y = -0.40;
    this.leftArmPivot.add(lSleeve, lForearm);
    this.bodyPivot.add(this.leftArmPivot);

    // Right Arm (holds items/tools/fishing rod)
    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(0.34, 1.22, 0);
    const rSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.22, 0.20), shirtMat);
    rSleeve.position.y = -0.11;
    const rForearm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.36, 0.18), skinMat);
    rForearm.position.y = -0.40;
    this.heldAnchor = new THREE.Group();
    this.heldAnchor.position.set(0, -0.52, -0.16);
    this.rightArmPivot.add(rSleeve, rForearm, this.heldAnchor);
    this.bodyPivot.add(this.rightArmPivot);

    this.heldItemId = null;
    this.heldMesh = null;
    this.rodTipLocal = new THREE.Vector3(0, 0.12, -1.15);

    this.walkPhase = 0;
    this.swingTimer = 0;
    this.scene.add(this.root);

    // Block Selection Wireframe Box
    const selGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.018, 1.018, 1.018));
    this.selectionBox = new THREE.LineSegments(
      selGeo,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 })
    );
    this.selectionBox.visible = false;
    this.scene.add(this.selectionBox);

    // Block-Break Crack Overlay
    this.crackMat = new THREE.MeshBasicMaterial({
      map: this.atlasTexture,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this.crackGeo = new THREE.BoxGeometry(1.012, 1.012, 1.012);
    this.crackMesh = new THREE.Mesh(this.crackGeo, this.crackMat);
    this.crackMesh.visible = false;
    this.scene.add(this.crackMesh);
    this.currentCrackStage = 0;

    // 3D Fishing Bobber & Curved Line
    this.bobber = new THREE.Group();
    const bobTop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), new THREE.MeshBasicMaterial({ color: 0xf0483e }));
    bobTop.position.y = 0.08;
    const bobBot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.18), new THREE.MeshBasicMaterial({ color: 0xf7f5ed }));
    bobBot.position.y = -0.05;
    this.bobber.add(bobTop, bobBot);
    this.bobber.visible = false;
    this.scene.add(this.bobber);

    const linePositions = new Float32Array(12 * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    this.fishingLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0xf0f6fa, transparent: true, opacity: 0.85 })
    );
    this.fishingLine.visible = false;
    this.scene.add(this.fishingLine);
  }

  triggerSwing() {
    this.swingTimer = 0.24;
  }

  setHeldItem(itemId) {
    if (this.heldItemId === itemId) return;
    this.heldItemId = itemId;
    if (this.heldMesh) {
      this.heldAnchor.remove(this.heldMesh);
      this.heldMesh = null;
    }
    if (!itemId) return;
    const def = getItemDef(itemId);
    if (!def) return;

    const g = new THREE.Group();
    if (def.toolType === 'rod') {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.25), new THREE.MeshLambertMaterial({ color: 0xa67442 }));
      handle.position.set(0, 0.08, -0.52);
      handle.rotation.x = 0.22;
      g.add(handle);
      this.rodTipLocal.set(0, 0.21, -1.12);
    } else if (def.toolType === 'axe' || def.toolType === 'pickaxe' || def.toolType === 'shovel' || def.toolType === 'hoe') {
      const stick = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.06), new THREE.MeshLambertMaterial({ color: 0x8d5f32 }));
      stick.position.set(0, 0.16, -0.1);
      stick.rotation.x = -0.9;
      const headCol = def.icon?.color || '#b8c0c8';
      const headW = def.toolType === 'pickaxe' ? 0.42 : def.toolType === 'axe' ? 0.28 : 0.22;
      const headH = def.toolType === 'shovel' ? 0.22 : 0.14;
      const head = new THREE.Mesh(new THREE.BoxGeometry(headW, headH, 0.08), new THREE.MeshLambertMaterial({ color: headCol }));
      head.position.set(0, 0.34, -0.32);
      head.rotation.x = -0.9;
      g.add(stick, head);
    } else if (typeof def.placeBlock === 'number') {
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), new THREE.MeshLambertMaterial({ color: def.icon?.color || 0xc69255 }));
      cube.position.set(0, 0.02, -0.1);
      g.add(cube);
    } else {
      const itemBox = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.08), new THREE.MeshLambertMaterial({ color: def.icon?.color || 0xffffff }));
      itemBox.position.set(0, 0.02, -0.1);
      g.add(itemBox);
    }
    this.heldMesh = g;
    this.heldAnchor.add(g);
  }

  update(dt, state) {
    // Position & facing (player faces yaw direction; avatar front is -Z)
    this.root.position.set(state.x, state.y, state.z);
    this.root.rotation.y = state.facingYaw;

    // Slight pitch on head matching look pitch
    this.headPivot.rotation.x = THREE.MathUtils.clamp(state.lookPitch * 0.45, -0.5, 0.5);

    const speed = Math.hypot(state.vx, state.vz);
    if (state.aboardRaft) {
      // Seated rowing posture
      this.bodyPivot.position.y = -0.22;
      this.bodyPivot.rotation.x = 0.06;
      this.leftLegPivot.rotation.x = 1.35;
      this.rightLegPivot.rotation.x = 1.35;
      this.leftArmPivot.rotation.x = 0.5 + Math.sin(this.walkPhase) * (speed > 0.2 ? 0.35 : 0.05);
      this.rightArmPivot.rotation.x = 0.5 + Math.sin(this.walkPhase + 0.4) * (speed > 0.2 ? 0.35 : 0.05);
      this.walkPhase += dt * (speed > 0.2 ? 5.5 : 1.5);
    } else if (state.inWater && !state.onGround) {
      // Swimming horizontal posture
      this.bodyPivot.position.y = 0.15;
      this.bodyPivot.rotation.x = -0.55;
      this.walkPhase += dt * (speed > 0.2 ? 7.5 : 2.5);
      this.leftLegPivot.rotation.x = Math.sin(this.walkPhase) * 0.6;
      this.rightLegPivot.rotation.x = -Math.sin(this.walkPhase) * 0.6;
      this.leftArmPivot.rotation.x = -1.2 + Math.cos(this.walkPhase) * 0.5;
      this.rightArmPivot.rotation.x = -1.2 - Math.cos(this.walkPhase) * 0.5;
    } else {
      // Standing / Walking / Sprinting / Sneaking
      this.bodyPivot.position.y = state.sneaking ? -0.14 : 0;
      this.bodyPivot.rotation.x = state.sneaking ? 0.22 : (state.sprinting && speed > 1 ? -0.1 : 0);
      if (speed > 0.25) {
        this.walkPhase += dt * (state.sprinting ? 13 : state.sneaking ? 5 : 9);
        const amp = state.sprinting ? 0.85 : state.sneaking ? 0.35 : 0.6;
        this.leftLegPivot.rotation.x = Math.sin(this.walkPhase) * amp;
        this.rightLegPivot.rotation.x = -Math.sin(this.walkPhase) * amp;
        this.leftArmPivot.rotation.x = -Math.sin(this.walkPhase) * amp * 0.8;
        this.rightArmPivot.rotation.x = Math.sin(this.walkPhase) * amp * 0.65;
      } else {
        this.leftLegPivot.rotation.x *= 0.8;
        this.rightLegPivot.rotation.x *= 0.8;
        this.leftArmPivot.rotation.x *= 0.8;
        this.rightArmPivot.rotation.x *= 0.8;
      }
    }

    // Aim raise posture when holding Right-Click
    if (state.aiming && !state.aboardRaft) {
      this.rightArmPivot.rotation.x = -0.65 + state.lookPitch * 0.5;
    }

    // Swing animation on Left-Click chop/mine/place
    if (this.swingTimer > 0) {
      this.swingTimer = Math.max(0, this.swingTimer - dt);
      const t = 1 - this.swingTimer / 0.24;
      this.rightArmPivot.rotation.x = -1.45 + Math.sin(t * Math.PI) * 1.3;
      this.rightArmPivot.rotation.z = -0.22 * Math.sin(t * Math.PI);
    } else {
      this.rightArmPivot.rotation.z = 0;
    }

    // Target block highlight & mining crack overlay
    if (state.targetBlock && !state.targetBlock.isLiquid) {
      const tb = state.targetBlock;
      this.selectionBox.visible = true;
      this.selectionBox.position.set(tb.x + 0.5, tb.y + 0.5, tb.z + 0.5);
      this.selectionBox.material.color.setHex(state.aiming ? 0xffdf6b : 0xffffff);

      if (state.breakProgress > 0.05) {
        const stage = Math.min(4, Math.max(1, Math.ceil(state.breakProgress * 4)));
        if (stage !== this.currentCrackStage) {
          this.currentCrackStage = stage;
          const uv = getTileUV(`crack_${stage}`);
          const attr = this.crackGeo.attributes.uv;
          for (let f = 0; f < 6; f++) {
            const b = f * 4;
            attr.setXY(b + 0, uv.u0, uv.v1);
            attr.setXY(b + 1, uv.u1, uv.v1);
            attr.setXY(b + 2, uv.u0, uv.v0);
            attr.setXY(b + 3, uv.u1, uv.v0);
          }
          attr.needsUpdate = true;
        }
        this.crackMesh.visible = true;
        this.crackMesh.position.set(tb.x + 0.5, tb.y + 0.5, tb.z + 0.5);
      } else {
        this.crackMesh.visible = false;
      }
    } else {
      this.selectionBox.visible = false;
      this.crackMesh.visible = false;
    }

    // Fishing bobber & curved line
    const fState = state.fishingState;
    if (fState && fState.active && fState.bobber) {
      this.bobber.visible = true;
      this.fishingLine.visible = true;
      const dip = fState.biting ? Math.sin(performance.now() * 0.025) * 0.14 - 0.16 : Math.sin(performance.now() * 0.004) * 0.04;
      this.bobber.position.set(fState.bobber.x, fState.bobber.y + dip, fState.bobber.z);

      this.root.updateMatrixWorld(true);
      const tipWorld = this.rodTipLocal.clone();
      this.heldAnchor.localToWorld(tipWorld);
      const arr = this.fishingLine.geometry.attributes.position.array;
      for (let i = 0; i < 12; i++) {
        const t = i / 11;
        const x = THREE.MathUtils.lerp(tipWorld.x, fState.bobber.x, t);
        const z = THREE.MathUtils.lerp(tipWorld.z, fState.bobber.z, t);
        const sag = fState.biting ? 0.05 : Math.sin(t * Math.PI) * 0.55;
        const y = THREE.MathUtils.lerp(tipWorld.y, fState.bobber.y + dip, t) - sag;
        arr[i * 3 + 0] = x;
        arr[i * 3 + 1] = y;
        arr[i * 3 + 2] = z;
      }
      this.fishingLine.geometry.attributes.position.needsUpdate = true;
    } else {
      this.bobber.visible = false;
      this.fishingLine.visible = false;
    }
  }
}
