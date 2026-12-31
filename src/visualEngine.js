const PARTICLE_VERTEX = `
attribute vec3 aPosition;
attribute float aSeed;
attribute float aSize;
uniform float uTime;
uniform vec2 uPointer;
uniform float uPointerActive;
uniform float uAudio;
uniform float uPixelRatio;
varying float vAlpha;
varying float vSeed;
void main() {
  vec3 p = aPosition;
  float t = uTime * (0.22 + aSeed * 0.18);
  p.y += sin(p.x * 5.4 + t + aSeed * 6.283) * (0.026 + uAudio * 0.065);
  p.x += cos(p.y * 4.8 - t * 0.7 + aSeed * 8.0) * 0.018;
  p.z += sin(p.x * 3.0 + p.y * 4.0 + t) * 0.075;
  vec2 delta = p.xy - uPointer;
  float d = length(delta);
  float influence = (1.0 - smoothstep(0.0, 0.43, d)) * uPointerActive;
  vec2 direction = normalize(delta + vec2(0.0001));
  p.xy += direction * influence * (0.14 + uAudio * 0.075);
  float vanish = smoothstep(0.02, 0.42, d);
  gl_Position = vec4(p.xy, p.z * 0.18, 1.0);
  gl_PointSize = max(0.0, aSize * uPixelRatio * (0.72 + uAudio * 0.8) * mix(0.08, 1.0, vanish));
  vAlpha = (0.25 + 0.62 * (0.5 + 0.5 * sin(t * 2.15 + aSeed * 20.0))) * (1.0 - influence * 0.65);
  vSeed = aSeed;
}`;

const PARTICLE_FRAGMENT = `
precision mediump float;
varying float vAlpha;
varying float vSeed;
uniform vec3 uAccent;
uniform vec3 uAccent2;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  float core = 1.0 - smoothstep(0.02, 0.18, d);
  float halo = 1.0 - smoothstep(0.12, 0.5, d);
  vec3 themeColor = mix(uAccent, uAccent2, vSeed);
  gl_FragColor = vec4(themeColor * (0.55 + core * 1.8), halo * vAlpha * 0.82 + core * 0.18);
}`;

const LINE_VERTEX = `
attribute vec3 aPosition;
uniform float uTime;
uniform float uAudio;
uniform vec2 uPointer;
uniform float uPointerActive;
varying float vGlow;
void main(){
  vec3 p=aPosition;
  float t=uTime*0.28;
  p.y += sin(p.x*4.2+t+p.z*5.0)*(0.025+uAudio*0.05);
  p.x += (uPointer.x*0.035)*uPointerActive*(0.5+0.5*p.z);
  gl_Position=vec4(p.xy,p.z*0.15,1.0);
  vGlow=0.35+0.35*sin(p.x*5.0+t*1.8+p.z*3.0)+uAudio*0.25;
}`;

const LINE_FRAGMENT = `
precision mediump float;
varying float vGlow;
uniform vec3 uAccent;
void main(){ gl_FragColor=vec4(uAccent,0.10+vGlow*0.20); }`;

function shader(gl, type, source) {
  const item = gl.createShader(type);
  gl.shaderSource(item, source);
  gl.compileShader(item);

  if (!gl.getShaderParameter(item, gl.COMPILE_STATUS)) {
    const error = gl.getShaderInfoLog(item);
    gl.deleteShader(item);
    throw new Error(error || 'Shader compilation failed');
  }

  return item;
}

function program(gl, vertexSource, fragmentSource) {
  const vertex = shader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = shader(gl, gl.FRAGMENT_SHADER, fragmentSource);

  const result = gl.createProgram();

  gl.attachShader(result, vertex);
  gl.attachShader(result, fragment);
  gl.linkProgram(result);

  gl.deleteShader(vertex);
  gl.deleteShader(fragment);

  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) {
    const error = gl.getProgramInfoLog(result);
    gl.deleteProgram(result);
    throw new Error(error || 'Program link failed');
  }

  return result;
}

function makeParticles(count) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);

  let seed = 0x12345678;

  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const band = i % 5;
    const x = random() * 2.2 - 1.1;

    const wave =
      Math.sin(x * (2.2 + band * 0.23) + band * 1.37) *
      (0.12 + band * 0.025);

    const spread =
      (random() - 0.5) * (band === 4 ? 1.25 : 0.36);

    positions[i * 3] = x;
    positions[i * 3 + 1] =
      wave + spread + (band - 2) * 0.12;

    positions[i * 3 + 2] = random() * 1.5 - 0.75;

    seeds[i] = random();

    sizes[i] =
      1.0 + random() * (band === 4 ? 1.6 : 2.8);
  }

  return { positions, seeds, sizes };
}

function makeRibbons(count) {
  const points = [];

  for (let band = 0; band < count; band++) {
    const offset = (band - (count - 1) / 2) * 0.13;
    const frequency = 2.1 + band * 0.31;

    for (let i = 0; i <= 220; i++) {
      const x = -1.14 + (i / 220) * 2.28;

      const y =
        Math.sin(x * frequency + band * 1.1) *
        (0.14 + band * 0.018) +
        offset;

      points.push(x, y, -0.25 + band * 0.1);
    }
  }

  return new Float32Array(points);
}

function cssColorToRgb(value, fallback) {
  const color = String(value || '').trim();

  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);

  if (hex) {
    const expanded =
      hex[1].length === 3
        ? hex[1].split('').map((part) => part + part).join('')
        : hex[1];

    return [0, 2, 4].map(
      (offset) =>
        parseInt(expanded.slice(offset, offset + 2), 16) / 255
    );
  }

  const rgb = color.match(
    /^rgba?\(\s*([\d.]+)[, ]+\s*([\d.]+)[, ]+\s*([\d.]+)/i
  );

  if (rgb) {
    return rgb.slice(1, 4).map(
      (part) =>
        Math.max(0, Math.min(255, Number(part))) / 255
    );
  }

  return fallback;
}

export function mountZayzoVisualEngine({
  root,
  level = 'very-high',
  audioActive = false,
  prefersReducedMotion = false
} = {}) {
  if (!root || prefersReducedMotion) return () => {};

  const ultra = level === 'ultra';

  const touch =
    window.matchMedia('(hover: none)').matches ||
    (navigator.maxTouchPoints || 0) > 0;

  const constrained =
    touch ||
    (navigator.hardwareConcurrency || 4) <= 4 ||
    (navigator.deviceMemory || 4) <= 4;

  const count = ultra
    ? (constrained ? 1850 : 4200)
    : (constrained ? 1200 : 2600);

  const ribbonCount = ultra
    ? (constrained ? 7 : 10)
    : (constrained ? 4 : 6);

  const canvas = document.createElement('canvas');

  canvas.className = 'zayzo-hero-webgl';
  canvas.setAttribute('aria-hidden', 'true');

  root.prepend(canvas);

  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: !constrained,
    premultipliedAlpha: false,
    powerPreference: 'high-performance'
  });

  if (!gl) {
    canvas.remove();
    return () => {};
  }

  let particleProgram,
    lineProgram,
    particleBuffer,
    seedBuffer,
    sizeBuffer,
    lineBuffer;

  try {
    particleProgram = program(
      gl,
      PARTICLE_VERTEX,
      PARTICLE_FRAGMENT
    );

    lineProgram = program(
      gl,
      LINE_VERTEX,
      LINE_FRAGMENT
    );

    const data = makeParticles(count);

    particleBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, particleBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      data.positions,
      gl.STATIC_DRAW
    );

    seedBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, seedBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      data.seeds,
      gl.STATIC_DRAW
    );

    sizeBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, sizeBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      data.sizes,
      gl.STATIC_DRAW
    );

    const ribbonData = makeRibbons(ribbonCount);

    lineBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      ribbonData,
      gl.STATIC_DRAW
    );

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.clearColor(0, 0, 0, 0);

  } catch (error) {
    console.warn(
      'Zayzo visual engine could not initialize:',
      error
    );

    [
      particleBuffer,
      seedBuffer,
      sizeBuffer,
      lineBuffer
    ].forEach((buffer) => buffer && gl.deleteBuffer(buffer));

    if (particleProgram) gl.deleteProgram(particleProgram);
    if (lineProgram) gl.deleteProgram(lineProgram);

    canvas.remove();

    return () => {};
  }

  const pLoc = {
    position: gl.getAttribLocation(
      particleProgram,
      'aPosition'
    ),

    seed: gl.getAttribLocation(
      particleProgram,
      'aSeed'
    ),

    size: gl.getAttribLocation(
      particleProgram,
      'aSize'
    ),

    time: gl.getUniformLocation(
      particleProgram,
      'uTime'
    ),

    accent: gl.getUniformLocation(
      particleProgram,
      'uAccent'
    ),

    accent2: gl.getUniformLocation(
      particleProgram,
      'uAccent2'
    ),

    pointer: gl.getUniformLocation(
      particleProgram,
      'uPointer'
    ),

    active: gl.getUniformLocation(
      particleProgram,
      'uPointerActive'
    ),

    audio: gl.getUniformLocation(
      particleProgram,
      'uAudio'
    ),

    pixel: gl.getUniformLocation(
      particleProgram,
      'uPixelRatio'
    )
  };

  const lLoc = {
    position: gl.getAttribLocation(
      lineProgram,
      'aPosition'
    ),

    time: gl.getUniformLocation(
      lineProgram,
      'uTime'
    ),

    accent: gl.getUniformLocation(
      lineProgram,
      'uAccent'
    ),

    audio: gl.getUniformLocation(
      lineProgram,
      'uAudio'
    ),

    pointer: gl.getUniformLocation(
      lineProgram,
      'uPointer'
    ),

    active: gl.getUniformLocation(
      lineProgram,
      'uPointerActive'
    )
  };

  let width = 0,
    height = 0,
    ratio = 1,
    frame = 0,
    lastFrame = 0,
    visible = !document.hidden,
    inView = true,
    disposed = false;

  let pointerX = 0,
    pointerY = 0,
    pointerTargetX = 0,
    pointerTargetY = 0,
    pointerActive = 0,
    pointerTargetActive = 0;

  let audio = audioActive ? 1 : 0;
  let audioTarget = audio;

  const syncThemePalette = () => {
    const styles = getComputedStyle(root);

    const accent = cssColorToRgb(
      styles.getPropertyValue('--accent'),
      [0.82, 0.84, 0.88]
    );

    const accent2 = cssColorToRgb(
      styles.getPropertyValue('--accent-2'),
      accent
    );

    gl.useProgram(particleProgram);

    gl.uniform3fv(pLoc.accent, accent);
    gl.uniform3fv(pLoc.accent2, accent2);

    gl.useProgram(lineProgram);

    gl.uniform3fv(lLoc.accent, accent);
  };

  syncThemePalette();

  const themeObserver =
    typeof MutationObserver !== 'undefined'
      ? new MutationObserver(syncThemePalette)
      : null;

  themeObserver?.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme']
  });

  const resize = () => {
    const rect = root.getBoundingClientRect();

    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);

    ratio = Math.min(
      window.devicePixelRatio || 1,
      ultra
        ? (constrained ? 1 : 1.6)
        : (constrained ? 0.8 : 1.25)
    );

    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);

    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    gl.viewport(
      0,
      0,
      canvas.width,
      canvas.height
    );
  };

  const onPointer = (event) => {
    const rect = root.getBoundingClientRect();

    pointerTargetX =
      ((event.clientX - rect.left) / rect.width) * 2 - 1;

    pointerTargetY =
      -(((event.clientY - rect.top) / rect.height) * 2 - 1);

    pointerTargetActive = 1;
  };

  const onLeave = () => {
    pointerTargetActive = 0;
  };

  const onVisibility = () => {
    visible = !document.hidden;

    if (visible) {
      request();
    } else if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };

  const observer =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            inView = Boolean(entries[0]?.isIntersecting);

            if (inView) {
              request();
            } else if (frame) {
              cancelAnimationFrame(frame);
              frame = 0;
            }
          },
          { threshold: 0 }
        )
      : null;

  const bindAttribute = (buffer, location, size) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);

    gl.enableVertexAttribArray(location);

    gl.vertexAttribPointer(
      location,
      size,
      gl.FLOAT,
      false,
      0,
      0
    );
  };

  const draw = (now) => {
    frame = 0;

    if (disposed || !visible || !inView) return;

    if (!ultra && now - lastFrame < 24) {
      request();
      return;
    }

    lastFrame = now;

    const time = now * 0.001;

    pointerX +=
      (pointerTargetX - pointerX) *
      (ultra ? 0.11 : 0.075);

    pointerY +=
      (pointerTargetY - pointerY) *
      (ultra ? 0.11 : 0.075);

    pointerActive +=
      (pointerTargetActive - pointerActive) *
      (ultra ? 0.14 : 0.105);

    root.style.setProperty(
      '--hero-tilt-x',
      `${pointerY * -6.0}deg`
    );

    root.style.setProperty(
      '--hero-tilt-y',
      `${pointerX * 7.2}deg`
    );

    root.style.setProperty(
      '--hero-shift-x',
      `${pointerX * (ultra ? 11 : 8)}px`
    );

    root.style.setProperty(
      '--hero-shift-y',
      `${pointerY * (ultra ? -10 : -7)}px`
    );

    audio += (audioTarget - audio) * 0.045;

    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(lineProgram);

    bindAttribute(
      lineBuffer,
      lLoc.position,
      3
    );

    gl.uniform1f(lLoc.time, time);
    gl.uniform1f(lLoc.audio, audio);

    gl.uniform2f(
      lLoc.pointer,
      pointerX,
      pointerY
    );

    gl.uniform1f(
      lLoc.active,
      pointerActive
    );

    for (let i = 0; i < ribbonCount; i++) {
      gl.drawArrays(
        gl.LINE_STRIP,
        i * 221,
        221
      );
    }

    gl.useProgram(particleProgram);

    bindAttribute(
      particleBuffer,
      pLoc.position,
      3
    );

    bindAttribute(
      seedBuffer,
      pLoc.seed,
      1
    );

    bindAttribute(
      sizeBuffer,
      pLoc.size,
      1
    );

    gl.uniform1f(pLoc.time, time);

    gl.uniform2f(
      pLoc.pointer,
      pointerX,
      pointerY
    );

    gl.uniform1f(
      pLoc.active,
      pointerActive
    );

    gl.uniform1f(
      pLoc.audio,
      audio
    );

    gl.uniform1f(
      pLoc.pixel,
      ratio
    );

    gl.drawArrays(
      gl.POINTS,
      0,
      count
    );

    request();
  };

  function request() {
    if (!frame && visible && inView && !disposed) {
      frame = requestAnimationFrame(draw);
    }
  }

  const setAudio = (active) => {
    audioTarget = active ? 1 : 0;
    request();
  };

  setAudio(audioActive);

  resize();
  observer?.observe(root);

  root.addEventListener(
    'pointermove',
    onPointer,
    { passive: true }
  );

  root.addEventListener(
    'pointerleave',
    onLeave,
    { passive: true }
  );

  window.addEventListener(
    'resize',
    resize,
    { passive: true }
  );

  document.addEventListener(
    'visibilitychange',
    onVisibility
  );

  request();

  return () => {
    disposed = true;

    if (frame) {
      cancelAnimationFrame(frame);
    }

    observer?.disconnect();
    themeObserver?.disconnect();

    root.removeEventListener(
      'pointermove',
      onPointer
    );

    root.removeEventListener(
      'pointerleave',
      onLeave
    );

    window.removeEventListener(
      'resize',
      resize
    );

    document.removeEventListener(
      'visibilitychange',
      onVisibility
    );

    [
      particleBuffer,
      seedBuffer,
      sizeBuffer,
      lineBuffer
    ].forEach(
      (buffer) => buffer && gl.deleteBuffer(buffer)
    );

    [
      particleProgram,
      lineProgram
    ].forEach(
      (item) => item && gl.deleteProgram(item)
    );

    root.style.removeProperty('--hero-tilt-x');
    root.style.removeProperty('--hero-tilt-y');
    root.style.removeProperty('--hero-shift-x');
    root.style.removeProperty('--hero-shift-y');

    canvas.remove();
  };
}
