import * as THREE from 'three';

// Renders blocky wildlife entities (fish schools, crabs, pigs, chickens, seagulls),
// rideable wooden rafts, and lightweight hit/break voxel particles.

export class EntityRenderer {
  constructor(scene) {
    this.scene = scene;
    this.wildlifeMeshes = new Map();
    this.raftMeshes = new Map();
    this.particles = [];
    this.particleGroup = new THREE.Group();
    this.scene.add(this.particleGroup);
    this.particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  }

  createWildlifeMesh(entity) {
    const g = new THREE.Group();
    if (entity.type === 'fish') {
      const col = entity.variant === 1 ? 0xf59231 : entity.variant === 2 ? 0xffe04a : 0x52a8e8;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.24, 0.44), new THREE.MeshLambertMaterial({ color: col }));
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.18), new THREE.MeshLambertMaterial({ color: col }));
      tail.position.z = 0.28;
      g.add(body, tail);
    } else if (entity.type === 'crab') {
      const red = new THREE.MeshLambertMaterial({ color: 0xe3523a });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.34), red);
      body.position.y = 0.16;
      const clawL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.18), red);
      clawL.position.set(-0.28, 0.18, -0.22);
      const clawR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.18), red);
      clawR.position.set(0.28, 0.18, -0.22);
      g.add(body, clawL, clawR);
    } else if (entity.type === 'pig') {
      const pink = new THREE.MeshLambertMaterial({ color: 0xf2a8ae });
      const dark = new THREE.MeshLambertMaterial({ color: 0xcf7c85 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.82), pink);
      body.position.y = 0.48;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.38), pink);
      head.position.set(0, 0.62, -0.46);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.12), dark);
      snout.position.set(0, 0.56, -0.68);
      for (const [lx, lz] of [[-0.18, -0.28], [0.18, -0.28], [-0.18, 0.28], [0.18, 0.28]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.16), dark);
        leg.position.set(lx, 0.14, lz);
        g.add(leg);
      }
      g.add(body, head, snout);
    } else if (entity.type === 'chicken') {
      const white = new THREE.MeshLambertMaterial({ color: 0xf7f6f0 });
      const beak = new THREE.MeshLambertMaterial({ color: 0xf2b035 });
      const comb = new THREE.MeshLambertMaterial({ color: 0xde453b });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.30, 0.40), white);
      body.position.y = 0.32;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), white);
      head.position.set(0, 0.52, -0.2);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.12), beak);
      b.position.set(0, 0.50, -0.34);
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.14), comb);
      c.position.set(0, 0.65, -0.2);
      g.add(body, head, b, c);
    } else if (entity.type === 'seagull') {
      const white = new THREE.MeshLambertMaterial({ color: 0xfbfbfb });
      const tip = new THREE.MeshLambertMaterial({ color: 0x5c6670 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.52), white);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.24), white);
      wingL.position.set(-0.42, 0.04, 0);
      wingL.name = 'wingL';
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.24), white);
      wingR.position.set(0.42, 0.04, 0);
      wingR.name = 'wingR';
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.06, 0.18), tip);
      tail.position.set(0, 0.02, 0.32);
      g.add(body, wingL, wingR, tail);
    }
    g.userData.entityId = entity.id;
    return g;
  }

  createRaftMesh() {
    const g = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: 0xb57e42 });
    const dark = new THREE.MeshLambertMaterial({ color: 0x7d5329 });
    const sailMat = new THREE.MeshLambertMaterial({ color: 0xf8f3e6, side: THREE.DoubleSide });

    // Lash 5 wooden logs together
    for (let i = -2; i <= 2; i++) {
      const log = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 2.35), i % 2 === 0 ? wood : dark);
      log.position.set(i * 0.34, 0.0, 0);
      g.add(log);
    }
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 0.22), dark);
    bar1.position.set(0, 0.14, -0.65);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 0.22), dark);
    bar2.position.set(0, 0.14, 0.65);
    // Short tropical mast & billowing cream sail at front edge (kept slightly off-center so player sees clearly)
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.12), dark);
    mast.position.set(-0.55, 0.85, -0.82);
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.06), sailMat);
    sail.position.set(-0.1, 1.15, -0.82);
    // Bench seat
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.4), wood);
    seat.position.set(0, 0.22, 0.12);
    g.add(bar1, bar2, mast, sail, seat);
    return g;
  }

  spawnBurst(x, y, z, colorHex = 0xc69255, count = 8) {
    const mat = new THREE.MeshLambertMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.set(x + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.5, z + (Math.random() - 0.5) * 0.5);
      const scale = 0.5 + Math.random() * 0.8;
      m.scale.setScalar(scale);
      this.particleGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 3.8,
        vy: 1.5 + Math.random() * 3.2,
        vz: (Math.random() - 0.5) * 3.8,
        life: 0.45 + Math.random() * 0.25
      });
    }
  }

  update(dt, wildlifeList, rafts, timeSec) {
    // Sync wildlife
    const seen = new Set();
    for (const e of wildlifeList) {
      seen.add(e.id);
      let mesh = this.wildlifeMeshes.get(e.id);
      if (!mesh) {
        mesh = this.createWildlifeMesh(e);
        this.wildlifeMeshes.set(e.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(e.x, e.y, e.z);
      mesh.rotation.y = e.yaw;
      if (e.type === 'seagull') {
        const flap = Math.sin(timeSec * 6.5 + e.id) * 0.35;
        const wl = mesh.getObjectByName('wingL');
        const wr = mesh.getObjectByName('wingR');
        if (wl) wl.rotation.z = flap;
        if (wr) wr.rotation.z = -flap;
      } else if (e.type === 'fish') {
        mesh.rotation.y = e.yaw + Math.sin(timeSec * 7 + e.id) * 0.12;
      }
    }
    for (const [id, mesh] of this.wildlifeMeshes.entries()) {
      if (!seen.has(id)) {
        this.scene.remove(mesh);
        this.wildlifeMeshes.delete(id);
      }
    }

    // Sync rafts
    const seenRafts = new Set();
    for (const r of rafts) {
      seenRafts.add(r.id);
      let mesh = this.raftMeshes.get(r.id);
      if (!mesh) {
        mesh = this.createRaftMesh();
        this.raftMeshes.set(r.id, mesh);
        this.scene.add(mesh);
      }
      const bob = Math.sin(timeSec * 1.9 + r.x * 0.4) * 0.06;
      mesh.position.set(r.x, r.y + bob, r.z);
      mesh.rotation.y = r.yaw;
      mesh.rotation.z = Math.sin(timeSec * 1.4 + r.z * 0.3) * 0.035;
    }
    for (const [id, mesh] of this.raftMeshes.entries()) {
      if (!seenRafts.has(id)) {
        this.scene.remove(mesh);
        this.raftMeshes.delete(id);
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particleGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 11 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 4;
      p.mesh.rotation.y += dt * 3;
      p.mesh.scale.setScalar(Math.max(0.05, p.life * 1.4));
    }
  }
}
