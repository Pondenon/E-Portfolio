import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';
import { Car } from './car.js';

// --- SCENE ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);

// --- CAMERA ---
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 50, 80); // higher + back
camera.lookAt(0, 0, 0);

// --- RENDERER ---
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

// --- LIGHTS ---
const ambient = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(30, 80, 50);
sun.castShadow = true;
scene.add(sun);

// --- GROUND ---
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(500, 500),
  new THREE.MeshStandardMaterial({ color: 0x55aa55 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// --- TREES + ZONES ---
function createTree(x, z) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2), new THREE.MeshStandardMaterial({ color: 0x8b4513 }));
  trunk.position.set(x, 1, z);
  const leaves = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.MeshStandardMaterial({ color: 0x228b22 }));
  leaves.position.set(x, 2.5, z);
  scene.add(trunk, leaves);
}
for (let i = 0; i < 25; i++) createTree((Math.random() - 0.5) * 400, (Math.random() - 0.5) * 400);

// --- CAR ---
const car = new Car();
scene.add(car.car);

// --- CAMERA FOLLOW ---
function updateCamera() {
  const targetX = car.car.position.x;
  const targetZ = car.car.position.z + 80; // camera behind
  const targetY = 50;
  camera.position.x += (targetX - camera.position.x) * 0.05;
  camera.position.z += (targetZ - camera.position.z) * 0.05;
  camera.position.y += (targetY - camera.position.y) * 0.05;
  camera.lookAt(car.car.position.x, 0, car.car.position.z);
}

// --- INPUT HANDLING ---
const keys = {};
window.addEventListener('keydown', e => keys[e.key] = true);
window.addEventListener('keyup', e => keys[e.key] = false);

// --- ANIMATION LOOP ---
function animate() {
  requestAnimationFrame(animate);
  car.update(keys);
  updateCamera();
  renderer.render(scene, camera);
}
animate();

// --- RESIZE ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});