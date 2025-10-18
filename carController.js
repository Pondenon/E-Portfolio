// ...existing code...
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';

function normalizeAngle(a) {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

export default class CarController {
  constructor(scene, camera = null) {
    this.scene = scene;
    this.camera = camera;

    this.car = null;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    // Movement state
    this.velocity = 0;
    this.keys = {};

    // Directional target handling
    this.targetAngle = 0; // world yaw we should face
    this.aligned = false;
    this.moveCommandActive = false;

    // Tunables
    this.maxSpeed = 8;
    this.acceleration = 10;
    this.brakeDeceleration = 20;
    this.friction = 4;
    this.angularSpeed = Math.PI * 2.0;
    this.angleThreshold = 0.04;

    // Bind handlers
    this._onKeyDown = (e) => { this.keys[e.code] = true; };
    this._onKeyUp = (e) => { this.keys[e.code] = false; };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    if (this.car) {
      this.car.traverse((c) => {
        if (c.isMesh) {
          c.geometry?.dispose();
          if (Array.isArray(c.material)) c.material.forEach(m => m.dispose());
          else c.material?.dispose();
        }
      });
    }
    this.scene.remove(this.root);
  }

  // Creates a simple blue rectangular car (box) with a front triangle indicator
  loadModel(/*mtlPath, objPath,*/ mtlPath, objPath, options = {}) {
    const scale = options.scale ?? 1;
    const position = options.position ?? new THREE.Vector3(0, 0, 0);
    const rotation = options.rotation ?? new THREE.Euler(0, 0, 0);

    return new Promise((resolve) => {
      const w = options.width ?? 2.0;
      const h = options.height ?? 0.6;
      const d = options.depth ?? 1.0;
      const geo = new THREE.BoxGeometry(w, h, d);
      const mat = new THREE.MeshStandardMaterial({ color: 0x2266ff, metalness: 0.2, roughness: 0.4 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      this._setupCarObject(mesh, scale, position, rotation, { width: w, height: h, depth: d });
      resolve(this.car);
    });
  }

  _setupCarObject(object, scale, position, rotation, dims = {}) {
    if (this.car) this.root.remove(this.car);

    const bbox = new THREE.Box3().setFromObject(object);
    const size = bbox.getSize(new THREE.Vector3());
    const center = bbox.getCenter(new THREE.Vector3());

    // Re-center so pivot is at the bottom center
    object.position.sub(center);
    object.position.y += size.y / 2;

    this.car = new THREE.Group();
    this.car.add(object);
    this.car.scale.setScalar(scale);
    this.car.position.copy(position);
    this.car.rotation.copy(rotation);

    // Add a triangular marker at the front (points in local -Z)
    const markerHeight = Math.max(0.25, (dims.depth ?? size.z) * 0.4);
    const markerRadius = Math.max(0.12, (dims.width ?? size.x) * 0.15);
    const coneGeo = new THREE.ConeGeometry(markerRadius, markerHeight, 3);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xffff00, metalness: 0.1, roughness: 0.6 });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.castShadow = true;
    cone.receiveShadow = true;
    cone.rotation.x = -Math.PI / 2;
    const frontZ = - (dims.depth ?? size.z) / 2;
    cone.position.set(0, (dims.height ?? size.y) * 0.55, frontZ - markerHeight / 2 - 0.02);
    this.car.add(cone);

    this.root.add(this.car);
    this.targetAngle = normalizeAngle(this.car.rotation.y);
  }

  setPosition(x, y, z) {
    if (this.car) this.car.position.set(x, y, z);
  }

  setRotationY(rad) {
    if (this.car) {
      this.car.rotation.y = rad;
      this.targetAngle = normalizeAngle(rad);
    }
  }

  getObject() {
    return this.car;
  }

  update(delta) {
    if (!this.car) return;

    // Combine pressed arrows into a single world direction vector.
    // World axes: +X right, -X left, -Z forward, +Z back.
    let dx = 0;
    let dz = 0;
    if (this.keys['ArrowLeft'] || this.keys['KeyA']) dx -= 1;
    if (this.keys['ArrowRight'] || this.keys['KeyD']) dx += 1;
    if (this.keys['ArrowUp'] || this.keys['KeyW']) dz -= 1;
    if (this.keys['ArrowDown'] || this.keys['KeyS']) dz += 1;

    // If both components zero => no directional command
    if (dx === 0 && dz === 0) {
      this.moveCommandActive = false;
    } else {
      // build normalized direction (so diagonal is true diagonal)
      const len = Math.hypot(dx, dz);
      const nx = dx / len;
      const nz = dz / len;
      // compute targetAngle so that car's local forward (-Z) points to (nx, nz)
      // solve theta: (-sin(theta), -cos(theta)) = (nx, nz) -> theta = atan2(-nx, -nz)
      this.targetAngle = normalizeAngle(Math.atan2(-nx, -nz));
      this.moveCommandActive = true;
    }

    // Rotate towards targetAngle using shortest path
    const current = normalizeAngle(this.car.rotation.y);
    let deltaAngle = normalizeAngle(this.targetAngle - current);
    const absDelta = Math.abs(deltaAngle);

    if (absDelta <= this.angleThreshold) {
      this.car.rotation.y = this.targetAngle;
      this.aligned = true;
    } else {
      this.aligned = false;
      const maxStep = this.angularSpeed * delta;
      const step = Math.sign(deltaAngle) * Math.min(maxStep, absDelta);
      this.car.rotation.y = normalizeAngle(current + step);
    }

    // Movement: brake while turning, accelerate when aligned, friction otherwise
    if (this.moveCommandActive && !this.aligned) {
      const brakeFactor = this.brakeDeceleration * delta;
      if (Math.abs(this.velocity) > 0) {
        const sign = Math.sign(this.velocity);
        this.velocity -= sign * Math.min(Math.abs(this.velocity), brakeFactor);
      }
    } else if (this.moveCommandActive && this.aligned) {
      this.velocity += this.acceleration * delta;
    } else {
      if (Math.abs(this.velocity) > 0) {
        const sign = Math.sign(this.velocity);
        const dec = Math.min(Math.abs(this.velocity), this.friction * delta);
        this.velocity -= sign * dec;
      }
    }

    this.velocity = Math.max(-this.maxSpeed * 0.5, Math.min(this.maxSpeed, this.velocity));

    // Move along local forward (-Z)
    const forwardVec = new THREE.Vector3(0, 0, -1).applyEuler(this.car.rotation);
    this.car.position.addScaledVector(forwardVec, this.velocity * delta);

    // Camera remains fixed unless provided
    if (this.camera) {
      const behind = new THREE.Vector3(0, 2.5, 6).applyEuler(this.car.rotation);
      const desiredPos = new THREE.Vector3().copy(this.car.position).add(behind);
      this.camera.position.lerp(desiredPos, Math.min(1, 5 * delta));
      this.camera.lookAt(this.car.position);
    }
  }
}
// ...existing code...