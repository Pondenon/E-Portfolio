import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';
import { OBJLoader } from 'https://cdn.jsdelivr.net/npm/three@0.161.0/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'https://cdn.jsdelivr.net/npm/three@0.161.0/examples/jsm/loaders/MTLLoader.js';

export default class CarController {
  constructor(scene, camera = null) {
    this.scene = scene;
    this.camera = camera;

    this.car = null;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    // Movement state
    this.velocity = 0;
    this.direction = 0; // yaw in radians
    this.steering = 0; // -1..1
    this.keys = {};

    // Tunables
    this.maxSpeed = 8; // units per second
    this.acceleration = 10; // units per second^2
    this.brakeDeceleration = 18;
    this.friction = 4;
    this.turnSpeed = 2.5; // steering responsiveness
    this.maxSteeringAngle = 0.6; // radians used to compute rotation

    // Bind handlers
    this._onKeyDown = (e) => { this.keys[e.code] = true; };
    this._onKeyUp = (e) => { this.keys[e.code] = false; };

    window.addEventListener('keydown', this._onKeyDown, { passive: true });
    window.addEventListener('keyup', this._onKeyUp, { passive: true });
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    if (this.car) {
      this.root.remove(this.car);
    }
    this.scene.remove(this.root);
  }

  loadModel(mtlPath, objPath, options = {}) {
    const scale = options.scale ?? 1;
    const position = options.position ?? new THREE.Vector3(0, 0, 0);
    const rotation = options.rotation ?? new THREE.Euler(0, 0, 0);

    return new Promise((resolve, reject) => {
      const mtlLoader = new MTLLoader();
      mtlLoader.load(
        mtlPath,
        (materials) => {
          materials.preload();
          const objLoader = new OBJLoader();
          objLoader.setMaterials(materials);
          objLoader.load(
            objPath,
            (object) => {
              this._setupCarObject(object, scale, position, rotation);
              resolve(this.car);
            },
            undefined,
            (err) => {
              console.warn('OBJ load error:', err);
              reject(err);
            }
          );
        },
        undefined,
        () => {
          // MTL not found -> attempt OBJ alone
          const objLoader = new OBJLoader();
          objLoader.load(
            objPath,
            (object) => {
              // apply basic material if none present
              object.traverse((child) => {
                if (child.isMesh && !child.material) {
                  child.material = new THREE.MeshStandardMaterial({ color: 0xdddddd });
                }
              });
              this._setupCarObject(object, scale, position, rotation);
              resolve(this.car);
            },
            undefined,
            (err) => {
              console.warn('OBJ load error:', err);
              reject(err);
            }
          );
        }
      );
    });
  }

  _setupCarObject(object, scale, position, rotation) {
    // Clear previous
    if (this.car) this.root.remove(this.car);

    object.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        // Ensure standard material where needed
        if (!child.material || !(child.material.isMaterial)) {
          child.material = new THREE.MeshStandardMaterial({ color: 0x999999 });
        }
      }
    });

    // normalize pivot to base center if possible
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

    this.root.add(this.car);
  }

  setPosition(x, y, z) {
    if (this.car) this.car.position.set(x, y, z);
  }

  setRotationY(rad) {
    if (this.car) this.car.rotation.y = rad;
  }

  getObject() {
    return this.car;
  }

  update(delta) {
    if (!this.car) return;

    // Input mapping (W/S or ArrowUp/ArrowDown)
    const forward = this.keys['KeyW'] || this.keys['ArrowUp'];
    const backward = this.keys['KeyS'] || this.keys['ArrowDown'];
    const left = this.keys['KeyA'] || this.keys['ArrowLeft'];
    const right = this.keys['KeyD'] || this.keys['ArrowRight'];
    const brake = this.keys['Space'];

    // Steering target
    const steeringTarget = (left ? 1 : 0) - (right ? 1 : 0); // left positive
    // Smooth steering
    this.steering += (steeringTarget - this.steering) * Math.min(1, this.turnSpeed * delta);

    // Acceleration / brake
    if (forward) {
      this.velocity += this.acceleration * delta;
    } else if (backward) {
      this.velocity -= this.acceleration * delta;
    } else if (brake) {
      // quick deceleration
      if (this.velocity > 0) this.velocity -= this.brakeDeceleration * delta;
      else this.velocity += this.brakeDeceleration * delta;
    } else {
      // natural friction
      if (this.velocity > 0) {
        this.velocity = Math.max(0, this.velocity - this.friction * delta);
      } else {
        this.velocity = Math.min(0, this.velocity + this.friction * delta);
      }
    }

    // Clamp speed
    this.velocity = Math.max(-this.maxSpeed * 0.5, Math.min(this.maxSpeed, this.velocity));

    // Compute turn angle based on speed and steering input
    const turnAngle = this.steering * this.maxSteeringAngle * (Math.abs(this.velocity) / this.maxSpeed);
    // Apply rotation around Y
    this.car.rotation.y += turnAngle * (this.velocity !== 0 ? Math.sign(this.velocity) * delta : 0);

    // Move forward in local -Z direction
    const forwardVec = new THREE.Vector3(0, 0, -1).applyQuaternion(this.car.quaternion);
    const displacement = forwardVec.multiplyScalar(this.velocity * delta);
    this.car.position.add(displacement);

    // Optional: keep camera following car if provided
    if (this.camera) {
      const desired = new THREE.Vector3(0, 2.5, 6).applyQuaternion(this.car.quaternion).add(this.car.position);
      this.camera.position.lerp(desired, Math.min(1, 4 * delta));
      const lookAt = this.car.position.clone();
      this.camera.lookAt(lookAt);
    }
  }
}