import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { Vehicle, SeekBehavior, Vector3 as YukaVec3, Time } from 'yuka';
import { Howl } from 'howler';

// === GAME STATES ===
let gameState = 'menu'; // 'menu', 'playing', 'caught'
let gameStarted = false;

// === SCENE SETUP ===
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(0x000000, 10, 50);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 1.6, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// === LIGHTING ===
const ambientLight = new THREE.AmbientLight(0x404040, 0.3);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 0.5);
directionalLight.position.set(0, 20, 0);
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.width = 2048;
directionalLight.shadow.mapSize.height = 2048;
scene.add(directionalLight);

// Flashlight for spooky effect
const flashlight = new THREE.SpotLight(0xffffff, 1, 30, Math.PI / 6, 0.3);
flashlight.position.copy(camera.position);
flashlight.target.position.set(0, 0, -1);
scene.add(flashlight);
scene.add(flashlight.target);

// === CONTROLS ===
const controls = new PointerLockControls(camera, renderer.domElement);

// === PLAYER MOVEMENT ===
const player = {
  velocity: new THREE.Vector3(),
  direction: new THREE.Vector3(),
  canJump: false,
  speed: 5,
  runSpeed: 8,
  jumpVelocity: 5
};

const keys = {
  w: false,
  a: false,
  s: false,
  d: false,
  shift: false,
  space: false
};

// === TUNNEL SYSTEM ===
const tunnels = [];
const tunnelLength = 20;
const tunnelWidth = 8;
const tunnelHeight = 4;
let lastTunnelZ = 0;

function createTunnelSegment(z) {
  const group = new THREE.Group();
  
  // Generate vibrant random colors for this tunnel segment
  const colors = [0xFF6B6B, 0x4ECDC4, 0x45B7D1, 0x96CEB4, 0xFFEAA7, 0xDDA0DD, 0xFF7F50, 0x98D8C8, 0xF7DC6F, 0xBB8FCE, 0xFF69B4, 0x00FFFF, 0x32CD32, 0xFF4500, 0x9370DB];
  const segmentColor = colors[Math.floor(Math.random() * colors.length)];
  
  // Floor with vibrant color
  const floorGeometry = new THREE.PlaneGeometry(tunnelWidth, tunnelLength);
  const floorMaterial = new THREE.MeshLambertMaterial({ color: segmentColor });
  const floor = new THREE.Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, z);
  floor.receiveShadow = true;
  group.add(floor);
  
  // Walls with complementary bright colors
  const wallColor = colors[(Math.floor(Math.random() * colors.length) + 5) % colors.length];
  const wallMaterial = new THREE.MeshLambertMaterial({ color: wallColor });
  
  // Left wall
  const leftWall = new THREE.Mesh(
    new THREE.PlaneGeometry(tunnelLength, tunnelHeight),
    wallMaterial
  );
  leftWall.position.set(-tunnelWidth/2, tunnelHeight/2, z);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.castShadow = true;
  group.add(leftWall);
  
  // Right wall
  const rightWall = new THREE.Mesh(
    new THREE.PlaneGeometry(tunnelLength, tunnelHeight),
    wallMaterial
  );
  rightWall.position.set(tunnelWidth/2, tunnelHeight/2, z);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.castShadow = true;
  group.add(rightWall);
  
  // Ceiling with another vibrant color
  const ceilingColor = colors[(Math.floor(Math.random() * colors.length) + 10) % colors.length];
  const ceilingMaterial = new THREE.MeshLambertMaterial({ color: ceilingColor });
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(tunnelWidth, tunnelLength),
    ceilingMaterial
  );
  ceiling.position.set(0, tunnelHeight, z);
  ceiling.rotation.x = Math.PI / 2;
  group.add(ceiling);
  
  // Add some random obstacles/turns with bright colors
  if (Math.random() < 0.3) {
    const obstacleGeometry = new THREE.BoxGeometry(1, 2, 1);
    const obstacleColor = colors[Math.floor(Math.random() * colors.length)];
    const obstacleMaterial = new THREE.MeshLambertMaterial({ color: obstacleColor });
    const obstacle = new THREE.Mesh(obstacleGeometry, obstacleMaterial);
    obstacle.position.set(
      (Math.random() - 0.5) * (tunnelWidth - 2),
      1,
      z + (Math.random() - 0.5) * tunnelLength
    );
    obstacle.castShadow = true;
    group.add(obstacle);
  }
  
  return group;
}

function createCheckerboardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  
  const size = 64;
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      context.fillStyle = (i + j) % 2 === 0 ? '#1a1a1a' : '#2a2a2a';
      context.fillRect(i * size, j * size, size, size);
    }
  }
  
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  return texture;
}

// Generate initial tunnels
for (let i = 0; i < 10; i++) {
  const tunnel = createTunnelSegment(lastTunnelZ);
  tunnels.push({ group: tunnel, z: lastTunnelZ });
  scene.add(tunnel);
  lastTunnelZ -= tunnelLength;
}

// === KANYE SETUP ===
let kanyeSprite;
const kanyeTexture = new THREE.TextureLoader().load('/kanye.jpg', () => {
  console.log('Kanye texture loaded');
});
const kanyeMaterial = new THREE.SpriteMaterial({ 
  map: kanyeTexture, 
  transparent: true,
  alphaTest: 0.1
});
kanyeSprite = new THREE.Sprite(kanyeMaterial);
kanyeSprite.scale.set(2, 2.5, 1);
kanyeSprite.position.set(0, 1.25, -15);
scene.add(kanyeSprite);

// === AI SYSTEM ===
const time = new Time();
const kanyeVehicle = new Vehicle();
kanyeVehicle.maxSpeed = 3;
kanyeVehicle.position.set(0, 0, -15);

// === AUDIO ===
let intenseMusic, flashingMusic;

// Load audio when game starts
function initAudio() {
  if (!intenseMusic) {
    intenseMusic = new Howl({ 
      src: ['/intense.mp3'], 
      loop: true, 
      volume: 0.4,
      onloaderror: () => console.log('Intense music not found - will be silent')
    });
  }
  
  if (!flashingMusic) {
    flashingMusic = new Howl({ 
      src: ['/flashing.mp3'], 
      loop: true, 
      volume: 0.7,
      onload: () => console.log('Flashing music loaded')
    });
  }
}

let flashingActive = false;
let caughtTime = 0;

// === UI ELEMENTS ===
const menu = document.getElementById('menu');
const startBtn = document.getElementById('startBtn');
const gameUI = document.getElementById('gameUI');
const instructions = document.getElementById('instructions');
const bloodOverlay = document.getElementById('blood');
const distanceDisplay = document.getElementById('distance');
const speedDisplay = document.getElementById('speed');

// === EVENT LISTENERS ===
startBtn.addEventListener('click', startGame);

document.addEventListener('keydown', (event) => {
  if (gameState !== 'playing') return;
  
  switch (event.code) {
    case 'KeyW': keys.w = true; break;
    case 'KeyA': keys.a = true; break;
    case 'KeyS': keys.s = true; break;
    case 'KeyD': keys.d = true; break;
    case 'ShiftLeft': 
    case 'ShiftRight': 
      keys.shift = true; 
      break;
    case 'Space': 
      keys.space = true; 
      event.preventDefault();
      break;
  }
});

document.addEventListener('keyup', (event) => {
  switch (event.code) {
    case 'KeyW': keys.w = false; break;
    case 'KeyA': keys.a = false; break;
    case 'KeyS': keys.s = false; break;
    case 'KeyD': keys.d = false; break;
    case 'ShiftLeft': 
    case 'ShiftRight': 
      keys.shift = false; 
      break;
    case 'Space': 
      keys.space = false; 
      break;
  }
});

// === GAME FUNCTIONS ===
function startGame() {
  gameState = 'playing';
  gameStarted = true;
  menu.classList.add('hidden');
  gameUI.style.display = 'block';
  instructions.style.display = 'block';
  
  initAudio();
  
  // Start intense music
  if (intenseMusic) {
    intenseMusic.play();
  }
  
  // Lock pointer after a short delay
  setTimeout(() => {
    controls.lock();
  }, 100);
}

function showBlood() {
  bloodOverlay.style.opacity = 1;
  setTimeout(() => {
    bloodOverlay.style.opacity = 0;
  }, 2000);
}

function gameOver() {
  gameState = 'caught';
  flashingActive = true;
  caughtTime = Date.now();
  
  if (intenseMusic) intenseMusic.stop();
  if (flashingMusic) flashingMusic.play();
  
  showBlood();
  
  // EPIC EPILEPSY MODE ACTIVATED!!!
  startEpilepsyMode();
  
  // Show game over message
  setTimeout(() => {
    alert('KANYE CAUGHT YOU! Click OK to restart...');
    restartGame();
  }, 3000);
}

// EPILEPSY WARNING: This function creates intense flashing colors
function startEpilepsyMode() {
  const epilepsyColors = [
    0xFF0000, 0x00FF00, 0x0000FF, 0xFFFF00, 0xFF00FF, 0x00FFFF,
    0xFFFFFF, 0x000000, 0xFF8000, 0x8000FF, 0x80FF00, 0xFF0080
  ];
  
  let colorIndex = 0;
  const epilepsyInterval = setInterval(() => {
    if (gameState !== 'caught') {
      clearInterval(epilepsyInterval);
      // Reset to normal background
      scene.background = new THREE.Color(0x000000);
      renderer.domElement.style.filter = 'none';
      return;
    }
    
    // Flash the entire scene background
    scene.background = new THREE.Color(epilepsyColors[colorIndex % epilepsyColors.length]);
    
    // Add screen filter effects
    const effects = [
      'hue-rotate(0deg) saturate(3) brightness(2)',
      'hue-rotate(120deg) saturate(5) brightness(3)',
      'hue-rotate(240deg) saturate(4) brightness(2.5)',
      'invert(1) hue-rotate(180deg) saturate(3)',
      'contrast(2) brightness(3) saturate(5)',
      'sepia(1) hue-rotate(300deg) saturate(5) brightness(2)'
    ];
    
    renderer.domElement.style.filter = effects[colorIndex % effects.length];
    
    colorIndex++;
  }, 50); // Super fast flashing - 20 times per second!
  
  // Also flash all tunnel colors rapidly
  const tunnelFlashInterval = setInterval(() => {
    if (gameState !== 'caught') {
      clearInterval(tunnelFlashInterval);
      return;
    }
    
    tunnels.forEach(tunnel => {
      tunnel.children.forEach(child => {
        if (child.material) {
          child.material.color.setHex(epilepsyColors[Math.floor(Math.random() * epilepsyColors.length)]);
        }
      });
    });
  }, 30); // Even faster for tunnel colors!
}

function restartGame() {
  gameState = 'menu';
  flashingActive = false;
  caughtTime = 0;
  
  // Reset visual effects from epilepsy mode
  scene.background = new THREE.Color(0x000000);
  renderer.domElement.style.filter = 'none';
  
  // Reset player position
  camera.position.set(0, 1.6, 0);
  player.velocity.set(0, 0, 0);
  
  // Reset Kanye position
  kanyeSprite.position.set(0, 1.25, -15);
  kanyeVehicle.position.set(0, 0, -15);
  
  // Stop all audio
  if (intenseMusic) intenseMusic.stop();
  if (flashingMusic) flashingMusic.stop();
  
  // Show menu
  menu.classList.remove('hidden');
  gameUI.style.display = 'none';
  instructions.style.display = 'none';
  
  controls.unlock();
}

function updatePlayer(delta) {
  if (gameState !== 'playing') return;
  
  const currentSpeed = keys.shift ? player.runSpeed : player.speed;
  
  // Get forward/right vectors
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  
  camera.getWorldDirection(forward);
  forward.y = 0;
  forward.normalize();
  
  right.crossVectors(forward, new THREE.Vector3(0, 1, 0));
  
  // Calculate movement direction
  const movement = new THREE.Vector3();
  
  if (keys.w) movement.add(forward);
  if (keys.s) movement.sub(forward);
  if (keys.a) movement.sub(right);
  if (keys.d) movement.add(right);
  
  movement.normalize();
  movement.multiplyScalar(currentSpeed);
  
  // Apply movement
  if (movement.length() > 0) {
    camera.position.add(movement.clone().multiplyScalar(delta));
  }
  
  // Update flashlight
  flashlight.position.copy(camera.position);
  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  flashlight.target.position.copy(camera.position).add(direction);
  
  // Update UI
  if (distanceDisplay && kanyeSprite) {
    const dist = camera.position.distanceTo(kanyeSprite.position);
    distanceDisplay.textContent = Math.floor(dist);
  }
  
  if (speedDisplay) {
    speedDisplay.textContent = keys.shift ? 'RUNNING' : 'WALKING';
  }
}

function updateTunnels() {
  // Generate new tunnels ahead of player
  while (lastTunnelZ > camera.position.z - 100) {
    const tunnel = createTunnelSegment(lastTunnelZ);
    tunnels.push({ group: tunnel, z: lastTunnelZ });
    scene.add(tunnel);
    lastTunnelZ -= tunnelLength;
  }
  
  // Remove old tunnels behind player
  for (let i = tunnels.length - 1; i >= 0; i--) {
    if (tunnels[i].z > camera.position.z + 50) {
      scene.remove(tunnels[i].group);
      tunnels.splice(i, 1);
    }
  }
}

function updateKanye(delta) {
  if (gameState !== 'playing' || !kanyeSprite) return;
  
  // Make Kanye follow the player
  const playerPos = new YukaVec3(camera.position.x, 0, camera.position.z);
  kanyeVehicle.position.copy(new YukaVec3(kanyeSprite.position.x, 0, kanyeSprite.position.z));
  
  // Seek behavior to chase player
  const seek = new SeekBehavior(playerPos);
  kanyeVehicle.steering.clear();
  kanyeVehicle.steering.add(seek);
  
  // Make Kanye faster if player is running
  kanyeVehicle.maxSpeed = keys.shift ? 4 : 2.5;
  
  kanyeVehicle.update(delta);
  
  // Update sprite position
  kanyeSprite.position.set(kanyeVehicle.position.x, 1.25, kanyeVehicle.position.z);
  
  // Make Kanye always face the player
  kanyeSprite.lookAt(camera.position);
  
  // Check if Kanye caught the player
  const dist = camera.position.distanceTo(kanyeSprite.position);
  if (dist < 1.8 && gameState === 'playing') {
    gameOver();
  }
}

// === MAIN GAME LOOP ===
function animate() {
  requestAnimationFrame(animate);
  
  const delta = time.update().getDelta();
  
  updatePlayer(delta);
  updateTunnels();
  updateKanye(delta);
  
  renderer.render(scene, camera);
}

// Handle window resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Start the game loop
animate();
