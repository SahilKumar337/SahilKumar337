// 1. Real-Time GLSL Laser + Fog + Dither Wallpaper Shader + 3D Orbital Particle Core
(() => {
  const params = new URLSearchParams(window.location.search);
  const isWallpaperMode = params.get("wallpaper") === "1";
  if (isWallpaperMode) {
    document.body.setAttribute("data-wallpaper", "1");
  }

  const laserCanvas = document.getElementById("laser-canvas");
  const globeCanvas = document.getElementById("globe-canvas");
  const ringCanvas = document.getElementById("hud-ring-canvas");
  const coordsEl = document.getElementById("hud-coords");
  const typingEl = document.getElementById("typing-text");

  const reduceMotion = !isWallpaperMode && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener("pointermove", (e) => {
    if (isWallpaperMode) return;
    pointer.tx = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * 2.0;
    pointer.ty = ((e.clientY / Math.max(1, window.innerHeight)) - 0.5) * 2.0;
    if (coordsEl) {
      const px = (pointer.tx * 180).toFixed(1);
      const py = (-pointer.ty * 90).toFixed(1);
      coordsEl.textContent = `VECTOR ${px}° / ${py}°`;
    }
  });

  // --- Laser WebGL Background ---
  const laserGl = laserCanvas.getContext("webgl", { alpha: false, antialias: false });
  const laserVert = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;
  const laserFrag = `
    precision highp float;
    uniform vec2 u_res;
    uniform float u_phase;
    uniform vec2 u_ptr;
    varying vec2 v_uv;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p *= 2.02;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 aspect = vec2(u_res.x / max(1.0, u_res.y), 1.0);
      vec2 p = (v_uv - 0.5) * aspect;
      float targetX = mix(0.32, 0.21, smoothstep(0.65, 1.05, aspect.x));
      float beamX = aspect.x * targetX + u_ptr.x * 0.08;
      float d = abs(p.x - beamX);

      float core = exp(-pow(d / 0.0042, 2.0));
      float glow = exp(-pow(d / 0.036, 1.45));
      float scatter = exp(-pow(d / 0.22, 1.25));
      float pulse = 0.90 + 0.10 * sin(u_phase * 2.0);

      // Periodic circular loop drift so wallpaper wraps seamlessly at u_phase = 2*PI
      vec2 drift = vec2(cos(u_phase) * 0.28, sin(u_phase) * 0.28);
      vec2 fogUv = p * 2.8 + drift;
      float fog = smoothstep(0.28, 0.88, fbm(fogUv) * 0.72 + fbm(p * 6.5 - drift * 1.4) * 0.28);

      // Ambient holographic radial bloom centered around globe center axis
      float coreGlobe = exp(-length(p - vec2(beamX, u_ptr.y * 0.05)) * 2.2);
      float leftBloom = exp(-length(p - vec2(-0.55, 0.08)) * 1.65);

      vec3 brand = vec3(0.22, 0.74, 0.98);
      vec3 cobalt = vec3(0.18, 0.42, 0.96);
      vec3 color = vec3(0.018, 0.028, 0.055);
      color += cobalt * leftBloom * 0.18;
      color += brand * coreGlobe * 0.22;
      color += mix(brand, vec3(0.55), 0.25) * 0.48 * fog * scatter;
      color += mix(brand, vec3(1.0), 0.22) * glow * 0.56 * pulse;
      color += vec3(0.96, 0.99, 1.0) * core * 1.30;

      // Subtle ordered dither grain for metallic dark depth
      float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      color += dither * 0.012;

      float vig = smoothstep(1.65, 0.22, length(p));
      color *= vig;
      gl_FragColor = vec4(color, 1.0);
    }
  `;

  function mkShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  }

  function mkProg(gl, vsrc, fsrc) {
    const p = gl.createProgram();
    gl.attachShader(p, mkShader(gl, gl.VERTEX_SHADER, vsrc));
    gl.attachShader(p, mkShader(gl, gl.FRAGMENT_SHADER, fsrc));
    gl.linkProgram(p);
    return p;
  }

  let lProg, lResU, lPhaseU, lPtrU;
  if (laserGl) {
    lProg = mkProg(laserGl, laserVert, laserFrag);
    const buf = laserGl.createBuffer();
    laserGl.bindBuffer(laserGl.ARRAY_BUFFER, buf);
    laserGl.bufferData(laserGl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), laserGl.STATIC_DRAW);
    laserGl.useProgram(lProg);
    const loc = laserGl.getAttribLocation(lProg, "a_pos");
    laserGl.enableVertexAttribArray(loc);
    laserGl.vertexAttribPointer(loc, 2, laserGl.FLOAT, false, 0, 0);
    lResU = laserGl.getUniformLocation(lProg, "u_res");
    lPhaseU = laserGl.getUniformLocation(lProg, "u_phase");
    lPtrU = laserGl.getUniformLocation(lProg, "u_ptr");
  }

  // --- 3D Orbital Particle Sphere & Tilted Data Ring (Pure WebGL) ---
  const globeGl = globeCanvas.getContext("webgl", { alpha: true, antialias: true });
  const SPHERE_COUNT = 2400;
  const RING_COUNT = 1400;
  const TOTAL_PTS = SPHERE_COUNT + RING_COUNT;
  const posArr = new Float32Array(TOTAL_PTS * 3);
  const sizeArr = new Float32Array(TOTAL_PTS);
  const layerArr = new Float32Array(TOTAL_PTS);

  // Deterministic pseudo-random for reproducible crystal geometry
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < SPHERE_COUNT; i++) {
    const z = rand() * 2 - 1;
    const th = rand() * Math.PI * 2;
    const r = 1.28 * (0.62 + Math.pow(rand(), 0.42) * 0.38);
    const root = Math.sqrt(Math.max(0, 1 - z * z));
    posArr[i * 3] = Math.cos(th) * root * r;
    posArr[i * 3 + 1] = Math.sin(th) * root * r;
    posArr[i * 3 + 2] = z * r;
    sizeArr[i] = 0.72 + rand() * 0.78;
    layerArr[i] = rand() * 0.28;
  }

  for (let i = 0; i < RING_COUNT; i++) {
    const k = SPHERE_COUNT + i;
    const a = rand() * Math.PI * 2;
    const band = i < RING_COUNT * 0.72 ? 2.02 : 2.52;
    const r = band + (rand() - 0.5) * 0.14;
    const y = (rand() - 0.5) * 0.08;
    posArr[k * 3] = Math.cos(a) * r;
    posArr[k * 3 + 1] = y;
    posArr[k * 3 + 2] = Math.sin(a) * r;
    sizeArr[k] = 0.60 + rand() * 0.65;
    layerArr[k] = 0.68 + rand() * 0.32;
  }

  const gVert = `
    attribute vec3 a_pos;
    attribute float a_size;
    attribute float a_layer;
    uniform mat4 u_mvp;
    uniform float u_phase;
    uniform float u_ptSize;
    varying float v_layer;
    varying float v_depth;
    void main() {
      vec3 p = a_pos * (1.0 + 0.015 * sin(u_phase + a_layer * 4.0));
      vec4 clip = u_mvp * vec4(p, 1.0);
      gl_Position = clip;
      gl_PointSize = u_ptSize * a_size * (1.0 / max(0.45, clip.w));
      v_layer = a_layer;
      v_depth = clamp(1.0 - clip.z / max(0.1, clip.w), 0.0, 1.0);
    }
  `;
  const gFrag = `
    precision highp float;
    varying float v_layer;
    varying float v_depth;
    void main() {
      vec2 uv = gl_PointCoord - 0.5;
      float d = length(uv);
      float a = smoothstep(0.5, 0.0, d);
      a *= a;
      vec3 core = vec3(0.95, 0.98, 1.0);
      vec3 accent = vec3(0.22, 0.74, 0.98);
      vec3 col = mix(core, accent, smoothstep(0.25, 0.95, v_layer));
      col *= (0.55 + 0.65 * v_depth);
      gl_FragColor = vec4(col * a, a * 0.92);
    }
  `;

  let gProg, gMvpU, gPhaseU, gPtU;
  if (globeGl) {
    gProg = mkProg(globeGl, gVert, gFrag);
    globeGl.useProgram(gProg);

    const bindBuf = (data, attr, size) => {
      const b = globeGl.createBuffer();
      globeGl.bindBuffer(globeGl.ARRAY_BUFFER, b);
      globeGl.bufferData(globeGl.ARRAY_BUFFER, data, globeGl.STATIC_DRAW);
      const loc = globeGl.getAttribLocation(gProg, attr);
      globeGl.enableVertexAttribArray(loc);
      globeGl.vertexAttribPointer(loc, size, globeGl.FLOAT, false, 0, 0);
    };
    bindBuf(posArr, "a_pos", 3);
    bindBuf(sizeArr, "a_size", 1);
    bindBuf(layerArr, "a_layer", 1);

    gMvpU = globeGl.getUniformLocation(gProg, "u_mvp");
    gPhaseU = globeGl.getUniformLocation(gProg, "u_phase");
    gPtU = globeGl.getUniformLocation(gProg, "u_ptSize");
    globeGl.enable(globeGl.BLEND);
    globeGl.blendFunc(globeGl.SRC_ALPHA, globeGl.ONE);
  }

  function matMul(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[r] * b[c * 4] +
          a[4 + r] * b[c * 4 + 1] +
          a[8 + r] * b[c * 4 + 2] +
          a[12 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  function matPersp(fovY, aspect, near, far) {
    const f = 1.0 / Math.tan(fovY * 0.5);
    const nf = 1.0 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }

  function matTrans(x, y, z) {
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  }

  function matRotX(a) {
    const s = Math.sin(a), c = Math.cos(a);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  }

  function matRotY(a) {
    const s = Math.sin(a), c = Math.cos(a);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  }

  function matRotZ(a) {
    const s = Math.sin(a), c = Math.cos(a);
    return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }

  const ringCtx = ringCanvas.getContext("2d");

  function drawCalibrationRings(phase, ptrX, ptrY) {
    if (!ringCtx) return;
    const w = ringCanvas.width;
    const h = ringCanvas.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    ringCtx.clearRect(0, 0, w, h);

    const aspect = w / Math.max(1, h);
    const tNorm = Math.min(1, Math.max(0, (aspect - 0.65) / 0.40));
    const targetX = 0.32 + (0.21 - 0.32) * (tNorm * tNorm * (3 - 2 * tNorm));
    const cx = w * (0.5 + targetX) + ptrX * 16 * dpr;
    const cy = h * 0.5 + ptrY * 14 * dpr;
    const baseR = Math.min(w, h) * (isWallpaperMode ? 0.36 : 0.28);

    ringCtx.save();
    ringCtx.translate(cx, cy);

    // Outer segmented calibration circle (`glass-dark-mode-clock` dial)
    ringCtx.rotate(phase * 0.5);
    ringCtx.strokeStyle = "rgba(148, 197, 255, 0.20)";
    ringCtx.lineWidth = 1 * dpr;
    ringCtx.setLineDash([4 * dpr, 10 * dpr]);
    ringCtx.beginPath();
    ringCtx.arc(0, 0, baseR * 1.15, 0, Math.PI * 2);
    ringCtx.stroke();
    ringCtx.setLineDash([]);

    // Active luminous arc sweeps
    ringCtx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ringCtx.lineWidth = 1.6 * dpr;
    ringCtx.beginPath();
    ringCtx.arc(0, 0, baseR * 1.03, 0, Math.PI * 0.42);
    ringCtx.stroke();
    ringCtx.beginPath();
    ringCtx.arc(0, 0, baseR * 1.03, Math.PI, Math.PI * 1.38);
    ringCtx.stroke();

    // Counter-rotating tick ring (36 marks)
    ringCtx.rotate(-phase * 1.5);
    ringCtx.strokeStyle = "rgba(240, 246, 252, 0.24)";
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const major = i % 6 === 0;
      const r0 = baseR * (major ? 0.85 : 0.89);
      const r1 = baseR * 0.93;
      ringCtx.lineWidth = (major ? 1.4 : 0.8) * dpr;
      ringCtx.beginPath();
      ringCtx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ringCtx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ringCtx.stroke();
    }
    ringCtx.restore();
  }

  function resize() {
    const dpr = isWallpaperMode ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    [laserCanvas, globeCanvas, ringCanvas].forEach((c) => {
      c.width = w;
      c.height = h;
    });
    if (laserGl) laserGl.viewport(0, 0, w, h);
    if (globeGl) globeGl.viewport(0, 0, w, h);
  }

  function renderFrame(phase) {
    pointer.x += (pointer.tx - pointer.x) * 0.08;
    pointer.y += (pointer.ty - pointer.y) * 0.08;

    if (laserGl) {
      laserGl.useProgram(lProg);
      laserGl.uniform2f(lResU, laserCanvas.width, laserCanvas.height);
      laserGl.uniform1f(lPhaseU, phase);
      laserGl.uniform2f(lPtrU, pointer.x, pointer.y);
      laserGl.drawArrays(laserGl.TRIANGLES, 0, 6);
    }

    if (globeGl) {
      const aspect = globeCanvas.width / Math.max(1, globeCanvas.height);
      const proj = matPersp((38 * Math.PI) / 180, aspect, 0.1, 50);
      const tNorm = Math.min(1, Math.max(0, (aspect - 0.65) / 0.40));
      const targetX = 0.32 + (0.21 - 0.32) * (tNorm * tNorm * (3 - 2 * tNorm));
      const globeOffsetX = targetX * aspect * 2.0 * Math.tan((19 * Math.PI) / 180) * 5.8 + pointer.x * 0.22;
      const trans = matTrans(globeOffsetX, -pointer.y * 0.12, -5.8);
      const rot = matMul(
        matRotZ(0.24 + pointer.x * 0.14),
        matMul(matRotX(-0.36 + pointer.y * 0.12), matRotY(phase))
      );
      const mvp = matMul(proj, matMul(trans, rot));
      globeGl.useProgram(gProg);
      globeGl.clearColor(0, 0, 0, 0);
      globeGl.clear(globeGl.COLOR_BUFFER_BIT);
      globeGl.uniformMatrix4fv(gMvpU, false, mvp);
      globeGl.uniform1f(gPhaseU, phase);
      globeGl.uniform1f(gPtU, isWallpaperMode ? 16.0 : 18.0);
      globeGl.drawArrays(globeGl.POINTS, 0, TOTAL_PTS);
    }

    drawCalibrationRings(phase, pointer.x, pointer.y);
  }

  // Deterministic frame stepping API for lossless wallpaper generation
  window.__renderCaptureFrame = (tNorm) => {
    const phase = tNorm * Math.PI * 2.0;
    pointer.x = Math.sin(phase) * 0.12;
    pointer.y = Math.cos(phase) * 0.08;
    renderFrame(phase);
  };

  resize();
  window.addEventListener("resize", resize);

  if (isWallpaperMode) {
    renderFrame(0);
  } else {
    let start = performance.now();
    const tick = (now) => {
      const phase = ((now - start) * 0.00028) % (Math.PI * 2);
      renderFrame(phase);
      if (!reduceMotion) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // 2. Cursor-Hover 3D Holo-Card Tilt & Specular Rim Tracking
  if (!isWallpaperMode && !reduceMotion) {
    document.querySelectorAll(".holo-card").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width;
        const ny = (e.clientY - r.top) / r.height;
        card.style.setProperty("--mx", `${(nx * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(ny * 100).toFixed(1)}%`);
        const rx = ((0.5 - ny) * 8).toFixed(2);
        const ry = ((nx - 0.5) * 8).toFixed(2);
        card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-3px)`;
      });
      card.addEventListener("pointerleave", () => {
        card.style.transform = "";
      });
    });
  }

  // 3. Holographic Typing Command Subtitles (Live Portal)
  if (typingEl && !isWallpaperMode) {
    const lines = [
      "Initializing WebGL2 & Rust WASM Optical Rendering...",
      "Active: AniPlay Native 120Hz C++ JSI Engine (72★)",
      "Online: WALL-E Embodied Pi 5 + Gemini Live Agent",
    ];
    let li = 0, ci = 0, deleting = false;
    const stepTyping = () => {
      const target = lines[li];
      if (!deleting) {
        ci++;
        typingEl.textContent = target.slice(0, ci);
        if (ci >= target.length) {
          deleting = true;
          setTimeout(stepTyping, 1800);
          return;
        }
        setTimeout(stepTyping, 36);
      } else {
        ci--;
        typingEl.textContent = target.slice(0, ci);
        if (ci <= 0) {
          deleting = false;
          li = (li + 1) % lines.length;
          setTimeout(stepTyping, 350);
          return;
        }
        setTimeout(stepTyping, 18);
      }
    };
    if (reduceMotion) {
      typingEl.textContent = lines[0];
    } else {
      stepTyping();
    }
  }
})();
