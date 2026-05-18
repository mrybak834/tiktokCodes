import './styles/style.css';

const canvas = document.querySelector('#game-canvas');

if (!canvas) {
  throw new Error('Canvas element with id "game-canvas" was not found.');
}

const context = canvas.getContext('2d');

const randomBetween = (min, max) => Math.random() * (max - min) + min;
const createCrater = () => ({
  x: randomBetween(-0.4, 0.4),
  y: randomBetween(-0.2, 0.35),
  radius: randomBetween(18, 48),
  depth: randomBetween(0.4, 0.85),
});

const gameState = {
  pixelRatio: window.devicePixelRatio || 1,
  viewportWidth: canvas.clientWidth,
  viewportHeight: canvas.clientHeight,
  keys: {
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false,
  },
  autopilot: {
    enabled: false,
    elapsed: 0,
    index: 0,
    sequence: [
      { keys: ['ArrowRight'], duration: 1.2 },
      { keys: ['ArrowDown'], duration: 1.2 },
      { keys: ['ArrowLeft'], duration: 1.2 },
      { keys: ['ArrowUp'], duration: 1.2 },
    ],
  },
  sprite: {
    size: 80,
    x: 0,
    y: 0,
    color: '#f8fafc',
    outline: '#94a3b8',
    maxSpeed: 360, // top travel speed in pixels per second
    accelResponse: 9,
    driftResponse: 2.4,
    turnResponsiveness: 10,
    pulse: 0,
    heading: 0,
    throttle: 0.35,
    lastMovement: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
  },
  camera: {
    x: 0,
    y: 0,
    zoom: 0.42,
    targetZoom: 0.42,
    minZoom: 0.28,
    maxZoom: 0.85,
    baseZoom: 0.42,
    speedZoomStrength: 0.18,
    followSpeed: 6,
    zoomResponse: 2.6,
  },
  starfield: {
    density: 16000,
    minStars: 96,
    maxStars: 360,
    minRadius: 0.8,
    maxRadius: 2.8,
    minTwinkleSpeed: 0.5,
    maxTwinkleSpeed: 1.6,
    parallaxStrength: 0.55,
    scrollMargin: 120,
  },
  stars: [],
  lastTimestamp: performance.now(),
  bootstrapped: false,
  garagePlatform: {
    x: 0,
    y: 0,
    width: 420,
    platformDepth: 220,
    thickness: 110,
    floatAmplitude: 26,
    floatSpeed: 0.65,
    tiltRange: 0.08,
    tilt: 0,
    bobOffset: 0,
    pulse: Math.random() * Math.PI * 2,
    neonAccent: ['#22d3ee', '#a855f7'],
    energyCores: [
      { offsetX: -150, phase: Math.random() * Math.PI * 2, intensity: 0 },
      { offsetX: 0, phase: Math.random() * Math.PI * 2, intensity: 0 },
      { offsetX: 150, phase: Math.random() * Math.PI * 2, intensity: 0 },
    ],
    craters: Array.from({ length: 6 }, createCrater),
  },
  docking: {
    active: false,
    transition: 0,
    triggerDistance: 360,
    releaseDistance: 460,
    selection: 0,
    selectionTimer: 0,
    selectionInterval: 4,
    menuItems: [
      {
        name: 'Retrofit Thrusters',
        detail: 'Twin ceramic nozzles for smoother strafes.',
        cost: 1800,
      },
      {
        name: 'Meteorproof Plating',
        detail: 'Layered hull wax repels grit and glare.',
        cost: 1450,
      },
      {
        name: 'Comet-Tuned Suspension',
        detail: 'Borrowed from ’68 hover wagons for tighter turns.',
        cost: 2100,
      },
      {
        name: 'Nebula Detail Kit',
        detail: 'Retro paint + chrome polish for ship shows.',
        cost: 980,
      },
    ],
  },
};

if (typeof window !== 'undefined') {
  window.__CANVAS_RUNNER_DEBUG__ = {
    getState: () => gameState,
  };
}
const keyElements = Object.fromEntries(
  Object.keys(gameState.keys).map((key) => [key, document.querySelector(`[data-key="${key}"]`)]),
);

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (start, end, t) => start + (end - start) * t;
const lerpAngle = (current, target, t) => {
  const twoPi = Math.PI * 2;
  const delta = ((((target - current) % twoPi) + twoPi) % twoPi);
  const shortest = delta > Math.PI ? delta - twoPi : delta;
  return current + shortest * t;
};

const drawRoundedRect = (ctx, x, y, width, height, radius) => {
  const r = Math.max(0, Math.min(radius, Math.min(width, height) / 2));
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
};

const getCoverageDimensions = () => {
  const { viewportWidth, viewportHeight, camera } = gameState;
  const zoom = camera.minZoom || 0.25;
  return {
    width: viewportWidth / zoom,
    height: viewportHeight / zoom,
  };
};

const createStar = () => {
  const { camera, starfield } = gameState;
  const { width, height } = getCoverageDimensions();
  const margin = starfield.scrollMargin / camera.minZoom;
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const depth = randomBetween(0.25, 1);
  return {
    x: Math.random() * (width + margin * 2) - margin + (camera.x - halfWidth),
    y: Math.random() * (height + margin * 2) - margin + (camera.y - halfHeight),
    baseRadius: randomBetween(starfield.minRadius, starfield.maxRadius) * (0.7 + depth * 0.6),
    phase: Math.random() * Math.PI * 2,
    twinkleSpeed: randomBetween(starfield.minTwinkleSpeed, starfield.maxTwinkleSpeed),
    hue: 195 + Math.random() * 70,
    depth,
  };
};

const rebuildStars = () => {
  const { viewportWidth, viewportHeight, starfield } = gameState;
  if (!viewportWidth || !viewportHeight) {
    gameState.stars = [];
    return;
  }

  const { width, height } = getCoverageDimensions();
  const margin = starfield.scrollMargin / gameState.camera.minZoom;
  const area = (width + margin * 2) * (height + margin * 2);
  const targetCount = Math.max(
    starfield.minStars,
    Math.min(starfield.maxStars, Math.round(area / starfield.density)),
  );

  gameState.stars = Array.from({ length: targetCount }, createStar);
};

const placeGarageNearSprite = () => {
  const { sprite, garagePlatform, docking } = gameState;
  const lateralOffset = 520;
  const verticalOffset = 160;
  garagePlatform.x = sprite.x + lateralOffset;
  garagePlatform.y = sprite.y + verticalOffset;
  docking.active = false;
  docking.transition = 0;
  docking.selection = 0;
  docking.selectionTimer = 0;
};

const handleResize = () => {
  gameState.pixelRatio = window.devicePixelRatio || 1;
  gameState.viewportWidth = canvas.clientWidth;
  gameState.viewportHeight = canvas.clientHeight;

  canvas.width = Math.round(gameState.viewportWidth * gameState.pixelRatio);
  canvas.height = Math.round(gameState.viewportHeight * gameState.pixelRatio);

  if (!gameState.bootstrapped) {
    gameState.sprite.x = gameState.viewportWidth / 2;
    gameState.sprite.y = gameState.viewportHeight / 2;
    gameState.camera.x = gameState.sprite.x;
    gameState.camera.y = gameState.sprite.y;
    gameState.camera.zoom = gameState.camera.baseZoom;
    gameState.camera.targetZoom = gameState.camera.baseZoom;
    placeGarageNearSprite();
  }

  rebuildStars();
};

const autopilotButton = document.querySelector('.hud__autopilot');
const autopilotStatus = autopilotButton?.querySelector('.hud__autopilot-status');

const resetDirectionalKeys = () => {
  Object.keys(gameState.keys).forEach((key) => {
    gameState.keys[key] = false;
  });
};

const applyAutopilotStep = () => {
  const { autopilot } = gameState;
  const step = autopilot.sequence[autopilot.index];
  resetDirectionalKeys();

  if (!step) {
    return;
  }

  step.keys.forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(gameState.keys, key)) {
      gameState.keys[key] = true;
    }
  });
};

const updateAutopilotButtonUI = () => {
  if (!autopilotButton) return;

  const { enabled } = gameState.autopilot;
  autopilotButton.setAttribute('aria-pressed', String(enabled));
  autopilotButton.setAttribute(
    'aria-label',
    enabled ? 'Disable autopilot' : 'Enable autopilot',
  );
  autopilotButton.classList.toggle('is-active', enabled);

  if (autopilotStatus) {
    autopilotStatus.textContent = enabled ? 'On' : 'Off';
  }
};

const setAutopilotEnabled = (enabled) => {
  const { autopilot } = gameState;
  if (autopilot.enabled === enabled) {
    return;
  }

  autopilot.enabled = enabled;
  autopilot.elapsed = 0;
  autopilot.index = 0;

  if (enabled) {
    applyAutopilotStep();
  } else {
    resetDirectionalKeys();
  }

  updateAutopilotButtonUI();
};

const updateAutopilot = (delta) => {
  const { autopilot } = gameState;

  if (!autopilot.enabled) {
    return;
  }

  if (!autopilot.sequence.length) {
    resetDirectionalKeys();
    return;
  }

  autopilot.elapsed += delta;

  let currentStep = autopilot.sequence[autopilot.index];

  while (currentStep && autopilot.elapsed >= currentStep.duration) {
    autopilot.elapsed -= currentStep.duration;
    autopilot.index = (autopilot.index + 1) % autopilot.sequence.length;
    currentStep = autopilot.sequence[autopilot.index];
  }

  applyAutopilotStep();
};

const updateKeyDisplay = () => {
  Object.entries(gameState.keys).forEach(([key, isActive]) => {
    const element = keyElements[key];
    if (!element) return;
    element.classList.toggle('is-active', isActive);
    element.setAttribute('aria-checked', String(isActive));
  });
};

const handleKeyChange = (event, isActive) => {
  if (!Object.prototype.hasOwnProperty.call(gameState.keys, event.key)) {
    return;
  }

  if (gameState.autopilot.enabled) {
    setAutopilotEnabled(false);
  }

  gameState.keys[event.key] = isActive;
  updateKeyDisplay();
  event.preventDefault();
};

const updateSprite = (delta) => {
  const { sprite, keys } = gameState;

  let horizontal = 0;
  let vertical = 0;

  if (keys.ArrowLeft) horizontal -= 1;
  if (keys.ArrowRight) horizontal += 1;
  if (keys.ArrowUp) vertical -= 1;
  if (keys.ArrowDown) vertical += 1;

  if (horizontal !== 0 || vertical !== 0) {
    const length = Math.hypot(horizontal, vertical) || 1;
    horizontal /= length;
    vertical /= length;
  }

  const hasInput = horizontal !== 0 || vertical !== 0;
  const targetSpeed = hasInput ? sprite.maxSpeed : 0;
  const targetVelocityX = horizontal * targetSpeed;
  const targetVelocityY = vertical * targetSpeed;
  // Frame-rate-independent easing keeps acceleration smooth on both slow and fast machines.
  const response = hasInput ? sprite.accelResponse : sprite.driftResponse;
  const smoothing = 1 - Math.exp(-response * delta);
  sprite.velocity.x = lerp(sprite.velocity.x, targetVelocityX, smoothing);
  sprite.velocity.y = lerp(sprite.velocity.y, targetVelocityY, smoothing);

  const currentSpeed = Math.hypot(sprite.velocity.x, sprite.velocity.y);
  if (currentSpeed > sprite.maxSpeed && currentSpeed > 0) {
    const scale = sprite.maxSpeed / currentSpeed;
    sprite.velocity.x *= scale;
    sprite.velocity.y *= scale;
  }

  const dx = sprite.velocity.x * delta;
  const dy = sprite.velocity.y * delta;

  sprite.x += dx;
  sprite.y += dy;

  sprite.lastMovement.x = dx;
  sprite.lastMovement.y = dy;

  const targetHeading = currentSpeed > 2
    ? Math.atan2(sprite.velocity.y, sprite.velocity.x)
    : hasInput
      ? Math.atan2(vertical, horizontal)
      : sprite.heading;
  const turnT = Math.min(1, delta * sprite.turnResponsiveness);
  sprite.heading = lerpAngle(sprite.heading, targetHeading, turnT);

  const speedRatio = clamp(currentSpeed / sprite.maxSpeed, 0, 1);
  const throttleResponse = hasInput ? 6 : 2.5;
  sprite.throttle = lerp(sprite.throttle, speedRatio, Math.min(1, delta * throttleResponse));

  sprite.pulse += delta * (3 + speedRatio * 2);
};

const updateCamera = (delta) => {
  const { camera, sprite } = gameState;
  const followT = Math.min(1, delta * camera.followSpeed);
  camera.x = lerp(camera.x, sprite.x, followT);
  camera.y = lerp(camera.y, sprite.y, followT);

  const distance = Math.hypot(sprite.lastMovement.x, sprite.lastMovement.y);
  const maxStep = sprite.maxSpeed * Math.max(delta, 1 / 120);
  const speedRatio = clamp(maxStep ? distance / maxStep : 0, 0, 1);
  const targetZoom = clamp(
    camera.baseZoom - speedRatio * camera.speedZoomStrength,
    camera.minZoom,
    camera.maxZoom,
  );
  let desiredZoom = targetZoom;
  const { docking } = gameState;
  if (docking.transition > 0.01) {
    const closeZoom = clamp(camera.baseZoom + 0.2, camera.minZoom, camera.maxZoom);
    desiredZoom = lerp(desiredZoom, closeZoom, docking.transition);
  }
  camera.targetZoom = desiredZoom;
  const zoomT = Math.min(1, delta * camera.zoomResponse);
  camera.zoom = lerp(camera.zoom, camera.targetZoom, zoomT);
};

const updateStars = (delta) => {
  const { sprite, starfield, camera } = gameState;
  const { width, height } = getCoverageDimensions();
  const margin = starfield.scrollMargin / camera.minZoom;
  const widthWithMargin = width + margin * 2;
  const heightWithMargin = height + margin * 2;
  const left = camera.x - width / 2 - margin;
  const right = camera.x + width / 2 + margin;
  const top = camera.y - height / 2 - margin;
  const bottom = camera.y + height / 2 + margin;

  gameState.stars.forEach((star) => {
    star.phase += star.twinkleSpeed * delta;
    const parallax = starfield.parallaxStrength * (0.4 + star.depth * 0.6);
    star.x -= sprite.lastMovement.x * parallax;
    star.y -= sprite.lastMovement.y * parallax;

    if (star.x < left) star.x += widthWithMargin;
    if (star.x > right) star.x -= widthWithMargin;
    if (star.y < top) star.y += heightWithMargin;
    if (star.y > bottom) star.y -= heightWithMargin;
  });
};

const updateGarage = (delta) => {
  const { garagePlatform, sprite } = gameState;
  const platform = garagePlatform;
  platform.pulse += delta * platform.floatSpeed * Math.PI * 2;
  platform.bobOffset = Math.sin(platform.pulse) * platform.floatAmplitude;

  const movementScale = sprite.maxSpeed ? sprite.lastMovement.x / sprite.maxSpeed : 0;
  const tiltFromMovement = clamp(movementScale, -1, 1) * 0.035;
  const tiltTarget = Math.sin(platform.pulse * 0.8) * platform.tiltRange + tiltFromMovement;
  platform.tilt = lerp(platform.tilt, tiltTarget, Math.min(1, delta * 2.2));

  platform.energyCores.forEach((core, index) => {
    const flickerSpeed = 1.8 + index * 0.25;
    core.phase += delta * flickerSpeed;
    core.intensity = 0.5 + Math.sin(core.phase) * 0.35;
  });
};

const updateDocking = (delta) => {
  const { docking, garagePlatform, sprite } = gameState;
  const dx = sprite.x - garagePlatform.x;
  const dy = sprite.y - (garagePlatform.y - garagePlatform.platformDepth * 0.2);
  const distance = Math.hypot(dx, dy);
  const threshold = (docking.active ? docking.releaseDistance : docking.triggerDistance)
    + Math.sin(garagePlatform.pulse * 0.5) * 8;
  const shouldActivate = distance <= threshold;
  docking.active = shouldActivate;
  const target = shouldActivate ? 1 : 0;
  const response = shouldActivate ? 5 : 6;
  const smoothing = 1 - Math.exp(-response * delta);
  docking.transition = lerp(docking.transition, target, smoothing);
  docking.distance = distance;

  if (docking.transition > 0.6) {
    docking.selectionTimer += delta;
    if (docking.selectionTimer >= docking.selectionInterval) {
      docking.selectionTimer = 0;
      docking.selection = (docking.selection + 1) % docking.menuItems.length;
    }
  } else {
    docking.selectionTimer = 0;
  }
};

const drawBackground = () => {
  const { viewportWidth, viewportHeight } = gameState;
  context.save();
  context.setTransform(gameState.pixelRatio, 0, 0, gameState.pixelRatio, 0, 0);

  const gradient = context.createRadialGradient(
    viewportWidth * 0.5,
    viewportHeight * 0.4,
    0,
    viewportWidth * 0.5,
    viewportHeight * 0.5,
    Math.max(viewportWidth, viewportHeight),
  );
  gradient.addColorStop(0, '#030711');
  gradient.addColorStop(0.6, '#050c1d');
  gradient.addColorStop(1, '#02040a');
  context.fillStyle = gradient;
  context.fillRect(0, 0, viewportWidth, viewportHeight);

  const horizon = context.createLinearGradient(0, viewportHeight * 0.35, 0, viewportHeight);
  horizon.addColorStop(0, 'rgba(14, 165, 233, 0.1)');
  horizon.addColorStop(1, 'rgba(15, 23, 42, 0)');
  context.fillStyle = horizon;
  context.fillRect(0, 0, viewportWidth, viewportHeight);
  context.restore();
};

const applyWorldTransform = () => {
  const { pixelRatio, viewportWidth, viewportHeight, camera } = gameState;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.translate(viewportWidth / 2, viewportHeight / 2);
  context.scale(camera.zoom, camera.zoom);
  context.translate(-camera.x, -camera.y);
};

const drawStars = () => {
  context.save();
  applyWorldTransform();
  context.globalCompositeOperation = 'lighter';

  gameState.stars.forEach((star) => {
    const pulse = (Math.sin(star.phase) + 1) * 0.5;
    const zoomRatio = clamp(gameState.camera.zoom / gameState.camera.baseZoom, 0.35, 1.65);
    const radius = star.baseRadius * (0.8 + pulse * 0.6) * zoomRatio;
    const alpha = 0.25 + star.depth * 0.45 + pulse * 0.2;
    const innerLightness = 75 + star.depth * 20 + pulse * 8;
    const outerLightness = 45 + star.depth * 20;
    const gradient = context.createRadialGradient(
      star.x,
      star.y,
      0,
      star.x,
      star.y,
      radius * 3.6,
    );

    gradient.addColorStop(0, `hsla(${star.hue}, 90%, ${innerLightness}%, ${Math.min(1, alpha + 0.2)})`);
    gradient.addColorStop(0.4, `hsla(${star.hue}, 90%, ${innerLightness}%, ${alpha})`);
    gradient.addColorStop(1, `hsla(${star.hue}, 90%, ${outerLightness}%, 0)`);

    context.fillStyle = gradient;
    context.shadowBlur = (12 + pulse * 20) * star.depth;
    context.shadowColor = `hsla(${star.hue}, 90%, ${innerLightness}%, ${alpha})`;

    context.beginPath();
    context.arc(star.x, star.y, radius * 1.2, 0, Math.PI * 2);
    context.fill();
  });

  context.restore();
};

const drawGarage = () => {
  const {
    garagePlatform: {
      x,
      y,
      width,
      platformDepth,
      thickness,
      bobOffset,
      tilt,
      neonAccent,
      energyCores,
      craters,
    },
  } = gameState;

  const halfWidth = width / 2;

  context.save();
  applyWorldTransform();
  context.translate(x, y + bobOffset);
  context.rotate(tilt);

  // Floating shadow
  context.save();
  context.scale(1, 0.55);
  context.fillStyle = 'rgba(2, 8, 23, 0.55)';
  context.beginPath();
  context.ellipse(0, (thickness + platformDepth * 0.4) * 1.8, halfWidth * 0.65, platformDepth * 0.35, 0, 0, Math.PI * 2);
  context.fill();
  context.restore();

  // Stone underside
  const stoneGradient = context.createLinearGradient(0, 0, 0, thickness * 2.1);
  stoneGradient.addColorStop(0, '#1e293b');
  stoneGradient.addColorStop(0.4, '#111827');
  stoneGradient.addColorStop(1, '#020617');

  context.fillStyle = stoneGradient;
  context.strokeStyle = 'rgba(15, 23, 42, 0.6)';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-halfWidth, 0);
  context.quadraticCurveTo(-halfWidth * 0.92, thickness * 0.25, -halfWidth * 0.55, thickness * 0.9);
  context.lineTo(-halfWidth * 0.35, thickness * 1.7);
  context.quadraticCurveTo(-halfWidth * 0.1, thickness * 2.15, 0, thickness * 2.3);
  context.quadraticCurveTo(halfWidth * 0.1, thickness * 2.15, halfWidth * 0.35, thickness * 1.7);
  context.lineTo(halfWidth * 0.55, thickness * 0.9);
  context.quadraticCurveTo(halfWidth * 0.92, thickness * 0.25, halfWidth, 0);
  context.quadraticCurveTo(halfWidth * 0.38, platformDepth * 0.38, 0, platformDepth * 0.5);
  context.quadraticCurveTo(-halfWidth * 0.38, platformDepth * 0.38, -halfWidth, 0);
  context.closePath();
  context.fill();
  context.stroke();

  // Top turf / pad
  const padGradient = context.createLinearGradient(-halfWidth, -platformDepth * 0.35, halfWidth, platformDepth * 0.4);
  padGradient.addColorStop(0, '#0b1733');
  padGradient.addColorStop(0.4, '#102950');
  padGradient.addColorStop(1, '#0f1c3f');

  context.fillStyle = padGradient;
  context.strokeStyle = 'rgba(148, 163, 184, 0.4)';
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(-halfWidth * 0.95, -platformDepth * 0.05);
  context.quadraticCurveTo(0, -platformDepth * 0.5, halfWidth * 0.95, -platformDepth * 0.05);
  context.quadraticCurveTo(halfWidth * 0.85, platformDepth * 0.3, 0, platformDepth * 0.36);
  context.quadraticCurveTo(-halfWidth * 0.85, platformDepth * 0.3, -halfWidth * 0.95, -platformDepth * 0.05);
  context.closePath();
  context.fill();
  context.stroke();

  // Crater impressions on the top soil
  craters.forEach((crater) => {
    const craterX = crater.x * halfWidth * 0.95;
    const craterY = crater.y * platformDepth;
    const craterRadius = crater.radius * 0.8;
    const craterGradient = context.createRadialGradient(
      craterX,
      craterY,
      craterRadius * 0.25,
      craterX,
      craterY,
      craterRadius,
    );
    craterGradient.addColorStop(0, `rgba(9, 13, 25, ${0.4 + crater.depth * 0.25})`);
    craterGradient.addColorStop(0.8, `rgba(15, 23, 42, ${0.08 + crater.depth * 0.15})`);
    craterGradient.addColorStop(1, 'rgba(15, 23, 42, 0)');
    context.fillStyle = craterGradient;
    context.beginPath();
    context.ellipse(craterX, craterY, craterRadius, craterRadius * 0.65, 0, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = 'rgba(248, 250, 252, 0.08)';
    context.lineWidth = 1;
    context.beginPath();
    context.ellipse(craterX, craterY, craterRadius * 0.85, craterRadius * 0.55, 0, 0, Math.PI * 2);
    context.stroke();
  });

  // Landing stripes
  context.strokeStyle = 'rgba(148, 197, 255, 0.25)';
  context.lineWidth = 2;
  [-0.35, 0, 0.35].forEach((offset) => {
    context.beginPath();
    context.moveTo(-halfWidth * 0.6, platformDepth * (0.05 + offset * 0.05));
    context.lineTo(halfWidth * 0.6, platformDepth * (0.05 + offset * 0.05));
    context.stroke();
  });

  // Forward deck
  const deckHeight = platformDepth * 0.3;
  const deckGradient = context.createLinearGradient(0, platformDepth * 0.05, 0, platformDepth * 0.05 + deckHeight);
  deckGradient.addColorStop(0, '#17284b');
  deckGradient.addColorStop(1, '#0e172f');
  context.fillStyle = deckGradient;
  context.beginPath();
  context.moveTo(-halfWidth * 0.65, platformDepth * 0.1);
  context.lineTo(halfWidth * 0.65, platformDepth * 0.1);
  context.quadraticCurveTo(halfWidth * 0.4, platformDepth * 0.1 + deckHeight, 0, platformDepth * 0.1 + deckHeight * 1.15);
  context.quadraticCurveTo(-halfWidth * 0.4, platformDepth * 0.1 + deckHeight, -halfWidth * 0.65, platformDepth * 0.1);
  context.closePath();
  context.fill();

  // Garage bay
  const bayWidth = width * 0.62;
  const bayHeight = platformDepth * 0.75;
  const bayBaseY = -platformDepth * 0.05;
  const bayTopY = bayBaseY - bayHeight;
  const bayGradient = context.createLinearGradient(0, bayTopY, 0, bayBaseY);
  bayGradient.addColorStop(0, '#0f1c3a');
  bayGradient.addColorStop(0.45, '#172f5c');
  bayGradient.addColorStop(1, '#0a1226');
  context.fillStyle = bayGradient;
  context.strokeStyle = 'rgba(14, 165, 233, 0.3)';
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(-bayWidth / 2, bayTopY);
  context.lineTo(bayWidth / 2, bayTopY);
  context.lineTo(bayWidth / 2, bayBaseY);
  context.lineTo(-bayWidth / 2, bayBaseY);
  context.closePath();
  context.fill();
  context.stroke();

  // Garage door
  const doorWidth = bayWidth * 0.68;
  const doorHeight = bayHeight * 0.55;
  const doorY = bayBaseY - doorHeight + 6;
  const doorGradient = context.createLinearGradient(0, doorY, 0, doorY + doorHeight);
  doorGradient.addColorStop(0, 'rgba(14, 165, 233, 0.2)');
  doorGradient.addColorStop(1, 'rgba(37, 99, 235, 0.85)');
  context.fillStyle = doorGradient;
  context.strokeStyle = 'rgba(56, 189, 248, 0.6)';
  context.lineWidth = 2;
  context.beginPath();
  drawRoundedRect(
    context,
    -doorWidth / 2,
    doorY,
    doorWidth,
    doorHeight,
    12,
  );
  context.fill();
  context.stroke();

  // Door louver lines
  context.strokeStyle = 'rgba(248, 250, 252, 0.15)';
  context.lineWidth = 1;
  for (let i = 1; i < 4; i += 1) {
    const yLine = doorY + (doorHeight / 4) * i;
    context.beginPath();
    context.moveTo(-doorWidth / 2 + 12, yLine);
    context.lineTo(doorWidth / 2 - 12, yLine);
    context.stroke();
  }

  // Neon crest
  const crestHeight = 24;
  context.strokeStyle = neonAccent[0];
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(-doorWidth / 2, doorY - crestHeight);
  context.lineTo(doorWidth / 2, doorY - crestHeight);
  context.stroke();
  context.strokeStyle = neonAccent[1];
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-doorWidth / 2 + 12, doorY - crestHeight - 8);
  context.lineTo(doorWidth / 2 - 12, doorY - crestHeight - 8);
  context.stroke();

  // Retro marquee text
  context.save();
  context.shadowColor = 'rgba(251, 191, 36, 0.45)';
  context.shadowBlur = 16;
  context.fillStyle = '#fde68a';
  context.font = '700 34px "Inter", "Helvetica Neue", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'bottom';
  context.fillText('RETRO GARAGE', 0, doorY - crestHeight - 12);
  context.restore();

  // Beacon posts
  const postHeight = platformDepth * 0.45;
  [-1, 1].forEach((direction) => {
    context.strokeStyle = 'rgba(59, 130, 246, 0.45)';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(direction * halfWidth * 0.55, platformDepth * 0.12);
    context.lineTo(direction * halfWidth * 0.55, platformDepth * 0.12 - postHeight);
    context.stroke();
    context.fillStyle = neonAccent[direction === -1 ? 0 : 1];
    context.shadowColor = neonAccent[direction === -1 ? 0 : 1];
    context.shadowBlur = 18;
    context.beginPath();
    context.arc(direction * halfWidth * 0.55, platformDepth * 0.12 - postHeight - 6, 8, 0, Math.PI * 2);
    context.fill();
  });
  context.shadowBlur = 0;

  // Reactor cores on the deck edge
  energyCores.forEach((core) => {
    context.save();
    context.translate(core.offsetX, platformDepth * 0.25);
    const glowSize = 18;
    const coreGradient = context.createRadialGradient(0, 0, 0, 0, 0, glowSize * 1.9);
    const alpha = clamp(core.intensity, 0, 1);
    coreGradient.addColorStop(0, `rgba(248, 250, 252, ${0.5 + alpha * 0.4})`);
    coreGradient.addColorStop(0.4, `rgba(59, 130, 246, ${0.4 + alpha * 0.3})`);
    coreGradient.addColorStop(1, 'rgba(14, 23, 42, 0)');
    context.fillStyle = coreGradient;
    context.beginPath();
    context.arc(0, 0, glowSize, 0, Math.PI * 2);
    context.fill();
    context.restore();
  });

  context.restore();
};

const drawSprite = () => {
  const { sprite } = gameState;
  const { x, y, size, pulse, heading, throttle } = sprite;
  const wobble = Math.sin(pulse * 1.5) * 1.5;

  context.save();
  applyWorldTransform();
  context.translate(x, y + wobble);
  context.rotate(heading);

  const bodyLength = size * 1.6;
  const bodyWidth = size * 0.55;
  const noseLength = bodyLength * 0.3;

  context.save();
  context.rotate(Math.PI / 2);
  context.fillStyle = 'rgba(15, 23, 42, 0.35)';
  context.beginPath();
  context.ellipse(0, bodyWidth * 0.55, bodyLength * 0.28, bodyWidth * 0.4, 0, 0, Math.PI * 2);
  context.fill();
  context.restore();

  const flameLength = bodyLength * (0.35 + throttle * 0.9);
  const flameWidth = bodyWidth * (0.45 + Math.sin(pulse * 4) * 0.05);
  const flameGradient = context.createLinearGradient(-bodyLength / 2 - flameLength, 0, -bodyLength / 2, 0);
  flameGradient.addColorStop(0, `rgba(59, 130, 246, ${0.2 + throttle * 0.2})`);
  flameGradient.addColorStop(0.4, `rgba(14, 165, 233, ${0.35 + throttle * 0.25})`);
  flameGradient.addColorStop(1, 'rgba(248, 250, 252, 0.9)');
  context.fillStyle = flameGradient;
  context.shadowColor = 'rgba(56, 189, 248, 0.8)';
  context.shadowBlur = 20 + throttle * 20;
  context.beginPath();
  context.moveTo(-bodyLength / 2, -flameWidth);
  context.quadraticCurveTo(
    -bodyLength / 2 - flameLength * 0.35,
    -flameWidth * 1.35,
    -bodyLength / 2 - flameLength,
    0,
  );
  context.quadraticCurveTo(
    -bodyLength / 2 - flameLength * 0.35,
    flameWidth * 1.35,
    -bodyLength / 2,
    flameWidth,
  );
  context.closePath();
  context.fill();

  context.shadowBlur = 0;

  const bodyGradient = context.createLinearGradient(bodyLength / 2, 0, -bodyLength / 2, 0);
  bodyGradient.addColorStop(0, '#f8fafc');
  bodyGradient.addColorStop(0.45, '#cbd5f5');
  bodyGradient.addColorStop(1, '#94a3f3');

  context.fillStyle = bodyGradient;
  context.strokeStyle = sprite.outline;
  context.lineWidth = 2.2;
  context.beginPath();
  context.moveTo(bodyLength / 2, 0);
  context.quadraticCurveTo(
    bodyLength / 2 - noseLength,
    bodyWidth / 2,
    -bodyLength / 2,
    bodyWidth * 0.4,
  );
  context.lineTo(-bodyLength / 2, -bodyWidth * 0.4);
  context.quadraticCurveTo(
    bodyLength / 2 - noseLength,
    -bodyWidth / 2,
    bodyLength / 2,
    0,
  );
  context.closePath();
  context.fill();
  context.stroke();

  context.fillStyle = '#1d4ed8';
  context.beginPath();
  context.moveTo(-bodyLength * 0.1, bodyWidth * 0.55);
  context.lineTo(-bodyLength * 0.4, bodyWidth * 1.1);
  context.lineTo(-bodyLength * 0.25, bodyWidth * 0.28);
  context.closePath();
  context.fill();

  context.beginPath();
  context.moveTo(-bodyLength * 0.1, -bodyWidth * 0.55);
  context.lineTo(-bodyLength * 0.4, -bodyWidth * 1.1);
  context.lineTo(-bodyLength * 0.25, -bodyWidth * 0.28);
  context.closePath();
  context.fill();

  const windowGradient = context.createRadialGradient(bodyLength * 0.1, 0, 4, bodyLength * 0.1, 0, bodyWidth * 0.45);
  windowGradient.addColorStop(0, '#e0f2fe');
  windowGradient.addColorStop(1, '#38bdf8');
  context.fillStyle = windowGradient;
  context.strokeStyle = 'rgba(15, 23, 42, 0.4)';
  context.lineWidth = 2;
  context.beginPath();
  context.ellipse(bodyLength * 0.1, 0, bodyWidth * 0.32, bodyWidth * 0.36, 0, 0, Math.PI * 2);
  context.fill();
  context.stroke();

  context.restore();
};

const drawTopDownShip = (cx, cy, scale, pulse = 0) => {
  context.save();
  context.translate(cx, cy);
  context.scale(scale, scale);

  const hullLength = 160;
  const hullWidth = 88;
  const pulseWave = (Math.sin(pulse * 1.4) + 1) * 0.5;

  // Glow halo
  const haloGradient = context.createRadialGradient(0, 0, hullLength * 0.15, 0, 0, hullLength * 0.75);
  haloGradient.addColorStop(0, `rgba(56, 189, 248, ${0.35 + pulseWave * 0.25})`);
  haloGradient.addColorStop(1, 'rgba(15, 23, 42, 0)');
  context.fillStyle = haloGradient;
  context.beginPath();
  context.ellipse(0, 0, hullLength * 0.9, hullWidth * 0.95, 0, 0, Math.PI * 2);
  context.fill();

  // Main hull
  const hullGradient = context.createLinearGradient(hullLength * 0.4, 0, -hullLength * 0.4, 0);
  hullGradient.addColorStop(0, '#f8fafc');
  hullGradient.addColorStop(0.45, '#cbd5f5');
  hullGradient.addColorStop(1, '#93c5fd');
  context.fillStyle = hullGradient;
  context.strokeStyle = '#0f172a';
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(hullLength * 0.35, 0);
  context.quadraticCurveTo(hullLength * 0.2, hullWidth * 0.55, -hullLength * 0.45, hullWidth * 0.22);
  context.quadraticCurveTo(-hullLength * 0.6, 0, -hullLength * 0.45, -hullWidth * 0.22);
  context.quadraticCurveTo(hullLength * 0.2, -hullWidth * 0.55, hullLength * 0.35, 0);
  context.closePath();
  context.fill();
  context.stroke();

  // Cockpit bubble
  const canopyGradient = context.createRadialGradient(-hullLength * 0.05, -8, 4, -hullLength * 0.05, -8, hullWidth * 0.45);
  canopyGradient.addColorStop(0, '#e0f2fe');
  canopyGradient.addColorStop(1, '#1e40af');
  context.fillStyle = canopyGradient;
  context.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  context.lineWidth = 3;
  context.beginPath();
  context.ellipse(-hullLength * 0.05, -8, hullLength * 0.28, hullWidth * 0.38, 0, 0, Math.PI * 2);
  context.fill();
  context.stroke();

  // Wings
  const wingGradient = context.createLinearGradient(-hullLength * 0.2, 0, -hullLength * 0.8, 0);
  wingGradient.addColorStop(0, '#e2e8f0');
  wingGradient.addColorStop(1, '#c4b5fd');
  context.fillStyle = wingGradient;
  ['upper', 'lower'].forEach((wing, index) => {
    const direction = index === 0 ? 1 : -1;
    context.beginPath();
    context.moveTo(-hullLength * 0.1, direction * hullWidth * 0.25);
    context.lineTo(-hullLength * 0.65, direction * hullWidth * 0.92);
    context.lineTo(-hullLength * 0.35, direction * hullWidth * 0.22);
    context.closePath();
    context.fill();
  });

  // Tail fins
  context.fillStyle = '#38bdf8';
  context.beginPath();
  context.moveTo(hullLength * 0.2, 0);
  context.lineTo(hullLength * 0.45, hullWidth * 0.45);
  context.lineTo(hullLength * 0.25, hullWidth * 0.15);
  context.lineTo(hullLength * 0.45, 0);
  context.lineTo(hullLength * 0.25, -hullWidth * 0.15);
  context.lineTo(hullLength * 0.45, -hullWidth * 0.45);
  context.closePath();
  context.fill();

  // Thruster nozzles
  const thrusterOffsets = [-hullWidth * 0.2, hullWidth * 0.2];
  thrusterOffsets.forEach((offsetY) => {
    const thrusterGradient = context.createLinearGradient(-hullLength * 0.45, offsetY, -hullLength * 0.65, offsetY);
    thrusterGradient.addColorStop(0, '#bae6fd');
    thrusterGradient.addColorStop(1, '#0ea5e9');
    context.fillStyle = thrusterGradient;
    context.beginPath();
    context.ellipse(-hullLength * 0.55, offsetY, 14, 10, 0, 0, Math.PI * 2);
    context.fill();

    const flameGradient = context.createLinearGradient(-hullLength * 0.55, offsetY, -hullLength * 0.85, offsetY);
    flameGradient.addColorStop(0, `rgba(250, 249, 246, ${0.7 + pulseWave * 0.2})`);
    flameGradient.addColorStop(0.6, 'rgba(248, 113, 113, 0.7)');
    flameGradient.addColorStop(1, 'rgba(239, 68, 68, 0)');
    context.fillStyle = flameGradient;
    context.beginPath();
    context.moveTo(-hullLength * 0.55, offsetY - 5);
    context.lineTo(-hullLength * 0.85, offsetY);
    context.lineTo(-hullLength * 0.55, offsetY + 5);
    context.closePath();
    context.fill();
  });

  context.restore();
};

const drawDockingOverlay = () => {
  const {
    docking,
    viewportWidth,
    viewportHeight,
    pixelRatio,
    garagePlatform,
    sprite,
  } = gameState;
  if (docking.transition <= 0.01) return;

  const t = docking.transition;
  const time = gameState.lastTimestamp / 1000;

  context.save();
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

  context.fillStyle = `rgba(2, 6, 16, ${0.84 * t})`;
  context.fillRect(0, 0, viewportWidth, viewportHeight);

  const padding = clamp(viewportWidth * 0.03, 18, 48);
  const gap = clamp(viewportWidth * 0.018, 12, 36);
  const leftShare = lerp(0.52, 0.64, t);
  const minLeft = 260;
  const minRight = 240;
  const usableWidth = Math.max(minLeft + minRight, viewportWidth - padding * 2 - gap);
  const leftWidth = clamp(usableWidth * leftShare, minLeft, usableWidth - minRight);
  const rightWidth = Math.max(minRight, usableWidth - leftWidth);

  const leftRect = {
    x: padding,
    y: padding,
    width: leftWidth,
    height: viewportHeight - padding * 2,
  };
  const rightRect = {
    x: leftRect.x + leftRect.width + gap,
    y: padding,
    width: rightWidth,
    height: viewportHeight - padding * 2,
  };

  const renderPanelBackground = (rect, topColor, bottomColor, borderOpacity) => {
    const grad = context.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.height);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);
    context.fillStyle = grad;
    context.beginPath();
    drawRoundedRect(context, rect.x, rect.y, rect.width, rect.height, 32);
    context.fill();
    context.strokeStyle = `rgba(59, 130, 246, ${borderOpacity})`;
    context.lineWidth = 2;
    context.beginPath();
    drawRoundedRect(context, rect.x, rect.y, rect.width, rect.height, 32);
    context.stroke();
  };

  renderPanelBackground(leftRect, '#030915', '#071731', 0.35 * t);
  renderPanelBackground(rightRect, '#07101f', '#0e1526', 0.32 * t);

  const clipPanel = (rect) => {
    context.beginPath();
    drawRoundedRect(context, rect.x, rect.y, rect.width, rect.height, 32);
    context.clip();
  };

  const drawLeftScene = () => {
    context.save();
    clipPanel(leftRect);

    const bgGrad = context.createLinearGradient(leftRect.x, leftRect.y, leftRect.x, leftRect.y + leftRect.height);
    bgGrad.addColorStop(0, '#040d1f');
    bgGrad.addColorStop(1, '#020813');
    context.fillStyle = bgGrad;
    context.fillRect(leftRect.x, leftRect.y, leftRect.width, leftRect.height);

    // holographic grid
    context.save();
    const gridSpacing = clamp(leftRect.width * 0.08, 28, 48);
    context.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    context.lineWidth = 1;
    for (let x = leftRect.x - gridSpacing; x <= leftRect.x + leftRect.width + gridSpacing; x += gridSpacing) {
      context.beginPath();
      context.moveTo(x, leftRect.y);
      context.lineTo(x, leftRect.y + leftRect.height);
      context.stroke();
    }
    for (let y = leftRect.y - gridSpacing; y <= leftRect.y + leftRect.height + gridSpacing; y += gridSpacing) {
      context.beginPath();
      context.moveTo(leftRect.x, y);
      context.lineTo(leftRect.x + leftRect.width, y);
      context.stroke();
    }
    context.restore();

    // floating dust motes
    const moteCount = 16;
    for (let i = 0; i < moteCount; i += 1) {
      const seed = i * 13.37;
      const rx = (Math.sin(seed) + 1) * 0.5;
      const ry = (Math.cos(seed * 1.3) + 1) * 0.5;
      const px = leftRect.x + rx * leftRect.width;
      const py = leftRect.y + ry * leftRect.height;
      const size = 1 + ((i % 5) + 1) * 0.6;
      const flicker = 0.35 + (Math.sin(time * 2 + seed) + 1) * 0.15;
      context.fillStyle = `rgba(96, 165, 250, ${flicker * 0.4})`;
      context.beginPath();
      context.arc(px, py, size, 0, Math.PI * 2);
      context.fill();
    }

    const islandCenterX = leftRect.x + leftRect.width * 0.58;
    const islandCenterY = leftRect.y + leftRect.height * 0.58;
    const islandWidth = leftRect.width * 0.82;
    const islandHeight = leftRect.height * 0.72;

    // bedrock silhouette
    const bedrockGradient = context.createLinearGradient(
      islandCenterX,
      islandCenterY + islandHeight * 0.2,
      islandCenterX,
      islandCenterY + islandHeight * 0.55,
    );
    bedrockGradient.addColorStop(0, '#0f172a');
    bedrockGradient.addColorStop(1, '#020617');
    context.fillStyle = bedrockGradient;
    context.beginPath();
    context.ellipse(
      islandCenterX,
      islandCenterY + islandHeight * 0.22,
      islandWidth * 0.48,
      islandHeight * 0.36,
      0,
      0,
      Math.PI * 2,
    );
    context.fill();

    // soil deck
    const soilGradient = context.createLinearGradient(islandCenterX, islandCenterY - islandHeight * 0.2, islandCenterX, islandCenterY);
    soilGradient.addColorStop(0, '#1f2937');
    soilGradient.addColorStop(1, '#0f172a');
    context.fillStyle = soilGradient;
    context.beginPath();
    context.ellipse(islandCenterX, islandCenterY, islandWidth * 0.55, islandHeight * 0.4, 0, 0, Math.PI * 2);
    context.fill();

    // crater network
    garagePlatform.craters.forEach((crater, idx) => {
      const cx = islandCenterX + crater.x * islandWidth * 0.42;
      const cy = islandCenterY + crater.y * islandHeight * 0.5;
      const radius = crater.radius * 0.9;
      const craterGrad = context.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius);
      craterGrad.addColorStop(0, `rgba(3, 5, 12, ${0.2 + crater.depth * 0.35})`);
      craterGrad.addColorStop(0.6, `rgba(9, 16, 32, ${0.08 + crater.depth * 0.3})`);
      craterGrad.addColorStop(1, 'rgba(9, 16, 32, 0)');
      context.fillStyle = craterGrad;
      context.beginPath();
      context.ellipse(cx, cy, radius, radius * 0.68, 0, 0, Math.PI * 2);
      context.fill();

      // crater highlight rim
      context.strokeStyle = `rgba(148, 197, 255, ${0.12 + (idx % 2) * 0.08})`;
      context.lineWidth = 1.2;
      context.beginPath();
      context.ellipse(cx, cy, radius * 0.85, radius * 0.55, 0, 0, Math.PI * 2);
      context.stroke();
    });

    // landing ring
    context.strokeStyle = 'rgba(59, 130, 246, 0.35)';
    context.lineWidth = 4;
    context.beginPath();
    context.ellipse(islandCenterX, islandCenterY, islandWidth * 0.58, islandHeight * 0.48, 0, 0, Math.PI * 2);
    context.stroke();

    // walkway + pads
    context.fillStyle = 'rgba(15, 23, 42, 0.75)';
    context.beginPath();
    context.moveTo(islandCenterX - islandWidth * 0.6, islandCenterY - islandHeight * 0.08);
    context.lineTo(islandCenterX - islandWidth * 0.18, islandCenterY - islandHeight * 0.08);
    context.lineTo(islandCenterX - islandWidth * 0.12, islandCenterY + islandHeight * 0.08);
    context.lineTo(islandCenterX - islandWidth * 0.64, islandCenterY + islandHeight * 0.08);
    context.closePath();
    context.fill();

    const bayWidth = islandWidth * 0.44;
    const bayHeight = islandHeight * 0.22;
    const bayX = islandCenterX - bayWidth * 0.1;
    const bayY = islandCenterY - islandHeight * 0.58;
    const bayGradient = context.createLinearGradient(bayX, bayY, bayX, bayY + bayHeight);
    bayGradient.addColorStop(0, '#1f3b7a');
    bayGradient.addColorStop(1, '#0b1226');
    context.fillStyle = bayGradient;
    context.beginPath();
    drawRoundedRect(context, bayX - bayWidth / 2, bayY, bayWidth, bayHeight, 24);
    context.fill();
    context.strokeStyle = 'rgba(248, 250, 252, 0.18)';
    context.lineWidth = 2;
    context.beginPath();
    drawRoundedRect(context, bayX - bayWidth / 2, bayY, bayWidth, bayHeight, 24);
    context.stroke();
    context.fillStyle = '#fde68a';
    context.font = '600 26px "Space Grotesk", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('RETRO GARAGE', bayX, bayY + bayHeight / 2);

    // Neon roof fins
    const finOffset = bayWidth * 0.55;
    ['#22d3ee', '#a855f7'].forEach((color, index) => {
      const direction = index === 0 ? -1 : 1;
      context.strokeStyle = color;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(bayX + direction * finOffset, bayY - 12);
      context.lineTo(bayX + direction * finOffset, bayY + bayHeight + 6);
      context.stroke();
    });

    // Ship
    const shipX = leftRect.x + leftRect.width * lerp(0.28, 0.34, t);
    const shipY = islandCenterY + Math.sin(time * 1.3) * 8;
    const shipScale = Math.min(leftRect.width, leftRect.height) / 320;
    drawTopDownShip(shipX, shipY, shipScale * lerp(1.18, 1.4, t), sprite.pulse);

    // Dock clamps
    context.strokeStyle = 'rgba(148, 197, 255, 0.4)';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(shipX + 40, shipY - 50);
    context.quadraticCurveTo(shipX + 120, shipY - 60, islandCenterX - 20, islandCenterY - 30);
    context.stroke();
    context.beginPath();
    context.moveTo(shipX + 40, shipY + 50);
    context.quadraticCurveTo(shipX + 120, shipY + 60, islandCenterX - 20, islandCenterY + 30);
    context.stroke();

    // Status badge
    const badgeWidth = leftRect.width * 0.42;
    const badgeHeight = 44;
    const badgeX = leftRect.x + leftRect.width * 0.5 - badgeWidth / 2;
    const badgeY = leftRect.y + leftRect.height - badgeHeight - clamp(leftRect.height * 0.05, 18, 32);
    const badgeGradient = context.createLinearGradient(badgeX, badgeY, badgeX + badgeWidth, badgeY + badgeHeight);
    badgeGradient.addColorStop(0, '#22d3ee');
    badgeGradient.addColorStop(1, '#6366f1');
    context.fillStyle = badgeGradient;
    context.beginPath();
    drawRoundedRect(context, badgeX, badgeY, badgeWidth, badgeHeight, 24);
    context.fill();
    context.fillStyle = '#020617';
    context.font = '700 18px "Inter", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('Docked · Retro Bay 07', badgeX + badgeWidth / 2, badgeY + badgeHeight / 2);

    context.restore();
  };

  const drawRightMenu = () => {
    context.save();
    clipPanel(rightRect);

    const bgFill = context.createLinearGradient(rightRect.x, rightRect.y, rightRect.x, rightRect.y + rightRect.height);
    bgFill.addColorStop(0, 'rgba(8, 13, 24, 0.7)');
    bgFill.addColorStop(1, 'rgba(6, 11, 19, 0.95)');
    context.fillStyle = bgFill;
    context.fillRect(rightRect.x, rightRect.y, rightRect.width, rightRect.height);

    const headingPadding = clamp(rightRect.width * 0.08, 22, 38);
    const headingX = rightRect.x + headingPadding;
    const headingY = rightRect.y + headingPadding;

    // heading
    context.fillStyle = '#f8fafc';
    context.font = '700 30px "Inter", sans-serif';
    context.textAlign = 'left';
    context.textBaseline = 'top';
    context.fillText('Upgrade Bay', headingX, headingY);

    context.fillStyle = 'rgba(148, 197, 255, 0.7)';
    context.font = '400 16px "Inter", sans-serif';
    context.fillText('Retro refit catalog · auto-scroll highlight', headingX, headingY + 34);

    // status chips
    const chipHeight = 26;
    const chipPaddingX = 14;
    const chipSpacing = 10;
    const chips = [
      {
        label: docking.active ? 'Dock Link: Stable' : 'Approach Required',
        colorA: '#22d3ee',
        colorB: '#0ea5e9',
      },
      {
        label: `Range ${Math.round(docking.distance || 0)} px`,
        colorA: '#f97316',
        colorB: '#fb923c',
      },
    ];
    let chipX = headingX;
    const chipY = headingY + 64;
    chips.forEach((chip) => {
      const chipWidth = context.measureText(chip.label).width + chipPaddingX * 2;
      const chipGrad = context.createLinearGradient(chipX, chipY, chipX + chipWidth, chipY + chipHeight);
      chipGrad.addColorStop(0, chip.colorA);
      chipGrad.addColorStop(1, chip.colorB);
      context.fillStyle = chipGrad;
      context.beginPath();
      drawRoundedRect(context, chipX, chipY, chipWidth, chipHeight, 16);
      context.fill();
      context.fillStyle = '#020617';
      context.font = '600 14px "Inter", sans-serif';
      context.textBaseline = 'middle';
      context.fillText(chip.label, chipX + chipPaddingX, chipY + chipHeight / 2 + 1);
      chipX += chipWidth + chipSpacing;
    });

    const listTop = chipY + chipHeight + clamp(rightRect.height * 0.04, 18, 28);
    const itemHeight = 80;
    const itemGap = 16;
    const itemPadding = 18;
    context.textAlign = 'left';
    const { menuItems, selection } = docking;

    menuItems.forEach((item, index) => {
      const y = listTop + index * (itemHeight + itemGap);
      if (y + itemHeight > rightRect.y + rightRect.height - 80) return;
      const itemRect = {
        x: headingX,
        y,
        width: rightRect.width - headingPadding * 2,
        height: itemHeight,
      };
      const isSelected = docking.transition > 0.55 && selection === index;
      const baseFill = context.createLinearGradient(itemRect.x, itemRect.y, itemRect.x, itemRect.y + itemRect.height);
      baseFill.addColorStop(0, 'rgba(15, 23, 42, 0.92)');
      baseFill.addColorStop(1, 'rgba(8, 14, 26, 0.85)');
      context.fillStyle = baseFill;
      context.beginPath();
      drawRoundedRect(context, itemRect.x, itemRect.y, itemRect.width, itemRect.height, 20);
      context.fill();

      if (isSelected) {
        const glow = context.createLinearGradient(
          itemRect.x,
          itemRect.y,
          itemRect.x + itemRect.width,
          itemRect.y + itemRect.height,
        );
        glow.addColorStop(0, 'rgba(34, 211, 238, 0.35)');
        glow.addColorStop(1, 'rgba(129, 140, 248, 0.35)');
        context.strokeStyle = 'rgba(59, 130, 246, 0.8)';
        context.lineWidth = 2;
        context.beginPath();
        drawRoundedRect(context, itemRect.x, itemRect.y, itemRect.width, itemRect.height, 20);
        context.stroke();
        context.fillStyle = glow;
        context.globalAlpha = 0.35;
        context.beginPath();
        drawRoundedRect(context, itemRect.x + 4, itemRect.y + 4, itemRect.width - 8, itemRect.height - 8, 16);
        context.fill();
        context.globalAlpha = 1;
      }

      const iconRadius = 16;
      const iconX = itemRect.x + itemPadding;
      const iconY = itemRect.y + itemRect.height / 2;
      const iconGrad = context.createLinearGradient(iconX - iconRadius, iconY - iconRadius, iconX + iconRadius, iconY + iconRadius);
      iconGrad.addColorStop(0, '#f8fafc');
      iconGrad.addColorStop(1, '#60a5fa');
      context.fillStyle = iconGrad;
      context.beginPath();
      context.arc(iconX, iconY, iconRadius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(15, 23, 42, 0.6)';
      context.lineWidth = 2;
      context.stroke();

      context.fillStyle = '#020617';
      context.font = '700 13px "Space Mono", monospace';
      context.textBaseline = 'middle';
      context.fillText(`0${index + 1}`, iconX - 11, iconY);

      const textX = iconX + iconRadius + 16;
      context.fillStyle = '#f8fafc';
      context.font = '600 20px "Inter", sans-serif';
      context.textBaseline = 'top';
      context.fillText(item.name, textX, itemRect.y + itemPadding - 2);
      context.font = '400 15px "Inter", sans-serif';
      context.fillStyle = 'rgba(248, 250, 252, 0.78)';
      context.fillText(item.detail, textX, itemRect.y + itemPadding + 22);

      context.textAlign = 'right';
      context.font = '600 18px "Space Mono", "Fira Mono", monospace';
      context.fillStyle = '#e2e8f0';
      context.fillText(
        `${item.cost} credits`,
        itemRect.x + itemRect.width - itemPadding,
        itemRect.y + itemRect.height - itemPadding + 4,
      );
      context.textAlign = 'left';

      // progress indicator
      const progressWidth = Math.max(40, itemRect.width - (textX - itemRect.x) - itemPadding);
      const progressY = itemRect.y + itemRect.height - 18;
      const progress = isSelected ? 1 : 0.25 + (index * 0.2) % 0.4;
      context.fillStyle = 'rgba(30, 41, 59, 0.8)';
      context.fillRect(textX, progressY, progressWidth, 4);
      const progressGrad = context.createLinearGradient(textX, progressY, textX + progressWidth, progressY);
      progressGrad.addColorStop(0, '#22d3ee');
      progressGrad.addColorStop(1, '#a855f7');
      context.fillStyle = progressGrad;
      context.fillRect(textX, progressY, progressWidth * progress, 4);
    });

    context.font = '400 14px "Inter", sans-serif';
    context.fillStyle = 'rgba(248, 250, 252, 0.65)';
    context.fillText(
      docking.active ? 'Press any direction to undock.' : 'Fly closer to dock for service.',
      headingX,
      rightRect.y + rightRect.height - headingPadding - 12,
    );

    context.restore();
  };

  drawLeftScene();
  drawRightMenu();
  context.restore();
};

const render = () => {
  drawBackground();
  drawStars();
  drawGarage();
  drawSprite();
  drawDockingOverlay();
};

const gameLoop = (timestamp) => {
  const delta = (timestamp - gameState.lastTimestamp) / 1000;
  gameState.lastTimestamp = timestamp;

  updateAutopilot(delta);
  updateSprite(delta);
  updateCamera(delta);
  updateStars(delta);
  updateGarage(delta);
  updateDocking(delta);
  render();

  window.requestAnimationFrame(gameLoop);
};

const initialise = () => {
  gameState.sprite.x = gameState.viewportWidth / 2;
  gameState.sprite.y = gameState.viewportHeight / 2;
  gameState.camera.x = gameState.sprite.x;
  gameState.camera.y = gameState.sprite.y;
  gameState.camera.zoom = gameState.camera.baseZoom;
  gameState.camera.targetZoom = gameState.camera.baseZoom;
  placeGarageNearSprite();
  gameState.lastTimestamp = performance.now();
  gameState.bootstrapped = true;
  updateKeyDisplay();
  render();
  window.requestAnimationFrame(gameLoop);
};

handleResize();
initialise();

window.addEventListener('resize', () => {
  handleResize();
  render();
});

window.addEventListener('keydown', (event) => handleKeyChange(event, true));
window.addEventListener('keyup', (event) => handleKeyChange(event, false));

if (autopilotButton) {
  autopilotButton.addEventListener('click', () => {
    setAutopilotEnabled(!gameState.autopilot.enabled);
  });

  updateAutopilotButtonUI();
}
