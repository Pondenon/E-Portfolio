// car.js
// Export the Car class so it can be imported in script.js
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

export class Car {
  constructor() {
    // === Create a group to hold all car parts ===
    this.car = new THREE.Group();

    // --- MAIN BODY ---
    const bodyGeometry = new THREE.BoxGeometry(4, 1, 8);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0xff0000 });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 0.5;
    this.car.add(body);

    // --- WINDSHIELD (to show front) ---
    const windshieldGeometry = new THREE.BoxGeometry(3.5, 0.5, 0.1);
    const windshieldMaterial = new THREE.MeshStandardMaterial({ color: 0x0000ff });
    const windshield = new THREE.Mesh(windshieldGeometry, windshieldMaterial);
    windshield.position.set(0, 0.8, 3.9); // Front of car
    this.car.add(windshield);

    // --- FRONT LIGHTS ---
    const headlightGeometry = new THREE.BoxGeometry(0.4, 0.4, 0.1);
    const headlightMaterial = new THREE.MeshStandardMaterial({ color: 0xffff00 });
    const headlight1 = new THREE.Mesh(headlightGeometry, headlightMaterial);
    const headlight2 = headlight1.clone();
    headlight1.position.set(-1.2, 0.3, 4);
    headlight2.position.set(1.2, 0.3, 4);
    this.car.add(headlight1, headlight2);

    // --- REAR LIGHTS ---
    const tailGeometry = new THREE.BoxGeometry(0.4, 0.4, 0.1);
    const tailMaterial = new THREE.MeshStandardMaterial({ color: 0xff0000 });
    const taillight1 = new THREE.Mesh(tailGeometry, tailMaterial);
    const taillight2 = taillight1.clone();
    taillight1.position.set(-1.2, 0.3, -4);
    taillight2.position.set(1.2, 0.3, -4);
    this.car.add(taillight1, taillight2);

    // === MOVEMENT VARIABLES ===

    // Linear movement
    this.speed = 0;            // Current forward/backward speed
    this.maxSpeed = 0.8;       // Maximum forward speed
    this.acceleration = 0.02;  // Acceleration step
    this.deceleration = 0.01;  // Slows down naturally
    this.angle = 0;            // Orientation (rotation around Y axis)

    // Circular motion
    this.turning = false;      // Whether the car is orbiting a circle
    this.turnDir = 0;          // +1 = right turn, -1 = left turn
    this.turnRadius = 10;      // Distance from orbit center
    this.turnSpeed = 0.03;     // Angular speed of circular motion
    this.circleCenter = null;  // Center of revolution circle
    this.theta = 0;            // Current angular position along the circle
  }

  // === Update function called every frame ===
  update(keys) {
    // --- HANDLE FORWARD/BACKWARD MOTION ---
    if (keys['ArrowUp']) {
      // Accelerate forward
      this.speed += this.acceleration;
      if (this.speed > this.maxSpeed) this.speed = this.maxSpeed;
    } 
    else if (keys['ArrowDown']) {
      // Accelerate backward
      this.speed -= this.acceleration;
      if (this.speed < -this.maxSpeed / 2) this.speed = -this.maxSpeed / 2;
    } 
    else {
      // Gradual deceleration (friction)
      if (this.speed > 0) this.speed -= this.deceleration;
      else if (this.speed < 0) this.speed += this.deceleration;
      if (Math.abs(this.speed) < 0.001) this.speed = 0;
    }

    // --- HANDLE TURNING INPUT ---
    if (keys['ArrowLeft']) {
      if (!this.turning) {
        // Begin circular motion to the left
        this.turning = true;
        this.turnDir = -1;
        // Compute center of rotation offset to the left of car
        this.circleCenter = {
          x: this.car.position.x - this.turnRadius * Math.cos(this.angle),
          z: this.car.position.z - this.turnRadius * Math.sin(this.angle)
        };
        // Compute initial angular position around that circle
        this.theta = Math.atan2(this.car.position.x - this.circleCenter.x,
                                this.circleCenter.z - this.car.position.z);
      }
    } 
    else if (keys['ArrowRight']) {
      if (!this.turning) {
        // Begin circular motion to the right
        this.turning = true;
        this.turnDir = 1;
        // Compute center of rotation offset to the right of car
        this.circleCenter = {
          x: this.car.position.x + this.turnRadius * Math.cos(this.angle),
          z: this.car.position.z + this.turnRadius * Math.sin(this.angle)
        };
        // Compute initial angular position around that circle
        this.theta = Math.atan2(this.car.position.x - this.circleCenter.x,
                                this.circleCenter.z - this.car.position.z);
      }
    } 
    else {
      // Stop turning if no left/right key pressed
      this.turning = false;
    }

    // --- APPLY MOVEMENT ---

    if (this.turning && this.circleCenter) {
      // Move car along circular path
      this.theta += this.turnDir * this.turnSpeed;

      // New position on the circle
      this.car.position.x = this.circleCenter.x + this.turnRadius * Math.sin(this.theta);
      this.car.position.z = this.circleCenter.z - this.turnRadius * Math.cos(this.theta);

      // Match facing direction to tangent of motion
      this.angle = this.theta;
      this.car.rotation.y = -this.angle; // FIXED: Correct rotation direction
    } 
    else {
      // Regular straight-line motion
      this.car.position.x += Math.sin(this.angle) * this.speed;
      this.car.position.z += Math.cos(this.angle) * this.speed;
    }
  }
}