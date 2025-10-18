import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';
import CarController from './carController.js';

// --- SCENE ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111111);

// --- CAMERA (start higher & farther) ---
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 6, 12);
camera.lookAt(0, 0, 0);

// --- RENDERER ---
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.outputEncoding = THREE.sRGBEncoding;
document.body.appendChild(renderer.domElement);

// --- LIGHTING ---
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 1.0);
hemiLight.position.set(0, 20, 0);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1);
dirLight.position.set(5, 10, 7.5);
dirLight.castShadow = true;
scene.add(dirLight);

// --- GROUND ---
const groundGeo = new THREE.PlaneGeometry(200, 200);
const groundMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// --- FALLBACK CUBE ---
const cubeGeo = new THREE.BoxGeometry(1, 1, 1);
const cubeMat = new THREE.MeshStandardMaterial({ color: 0xff0000 });
const cube = new THREE.Mesh(cubeGeo, cubeMat);
cube.position.set(0, 0.5, 0);
cube.castShadow = true;
scene.add(cube);

// --- CAR CONTROLLER ---
// Do NOT give controller the camera; we'll implement custom follow here so camera stays predictable.
const carController = new CarController(scene);

// load model (controller currently makes a blue rectangle + front triangle)
carController.loadModel(
  'Models/Car/car_v_1.1.1.mtl',
  'Models/Car/car_v_1.1.1.obj',
  { scale: 1, position: new THREE.Vector3(0, 0, 0) }
).then((car) => {
  scene.remove(cube);
  console.log('Car ready (rectangle):', car);
}).catch((err) => {
  console.error('Car load failed:', err);
});

// --- CAMERA FOLLOW SETTINGS ---
// base offset behind the car in car-local coordinates (x = right, y = up, z = back)
const baseOffset = new THREE.Vector3(0, 5.0, 10.0); // higher & a little farther
const followLerp = 0.08;        // how quickly camera follows (0..1)
const recenterThreshold = 0.45; // NDC threshold before nudging camera
const minDistance = 4.0;        // if camera gets too close to car, push back
const maxDistance = 16.0;       // clamp how far camera can go back

// helper vectors to avoid allocs
const _desiredPos = new THREE.Vector3();
const _behind = new THREE.Vector3();
const _tmpV = new THREE.Vector3();
const _proj = new THREE.Vector3();

// --- RESIZE HANDLER ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
});

// --- ANIMATION LOOP ---
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();

  // update car logic
  carController.update(delta);

  // camera follow logic (only when car exists)
  const car = carController.getObject();
  if (car) {
    // desired camera position = car.position + (baseOffset rotated by car yaw)
    _behind.copy(baseOffset).applyEuler(car.rotation); // rotate by car orientation so "behind" moves with car
    _desiredPos.copy(car.position).add(_behind);

    // ensure camera stays at least minDistance from car
    const distToCar = _desiredPos.distanceTo(car.position);
    if (distToCar < minDistance) {
      // push desired pos further back along the vector from car to desiredPos
      _tmpV.copy(_desiredPos).sub(car.position).normalize();
      _desiredPos.copy(car.position).addScaledVector(_tmpV, minDistance);
    }
    // clamp max distance
    if (distToCar > maxDistance) {
      _tmpV.copy(_desiredPos).sub(car.position).normalize();
      _desiredPos.copy(car.position).addScaledVector(_tmpV, maxDistance);
    }

    // Softly lerp camera towards desired position
    camera.position.lerp(_desiredPos, Math.min(1, followLerp * (1 + delta * 60)));

    // Make camera look at car
    camera.lookAt(car.position);

    // Project car position to NDC to verify it's within view; nudge camera sideways/vertical if needed
    _proj.copy(car.position).project(camera);
    // If car is outside central box, nudge camera sideways/back/up a bit
    const outX = Math.abs(_proj.x) - recenterThreshold;
    const outY = Math.abs(_proj.y) - recenterThreshold;
    if (outX > 0 || outY > 0) {
      // compute a small nudge vector in world space to re-center car
      // move camera perpendicular to view direction based on projected offsets
      const viewDir = new THREE.Vector3();
      camera.getWorldDirection(viewDir); // points from camera toward scene
      // right vector
      const right = new THREE.Vector3().crossVectors(viewDir, camera.up).normalize();
      const up = new THREE.Vector3().copy(camera.up).normalize();

      // nudge amount proportional to how far out of center the car is
      const nudgeStrength = 0.35; // tweak to taste
      const nudgeX = -Math.sign(_proj.x) * Math.max(0, outX) * nudgeStrength * distToCar;
      const nudgeY = -Math.sign(_proj.y) * Math.max(0, outY) * nudgeStrength * distToCar;

      camera.position.addScaledVector(right, nudgeX * delta * 10);
      camera.position.addScaledVector(up, nudgeY * delta * 10);

      // after nudging reposition lookAt
      camera.lookAt(car.position);
    }
  }

  renderer.render(scene, camera);
}
animate();