// Trending 2025/2026 Iridescent Liquid-Chrome Morphing Metaball + Aurora Fluid Shader
(() => {
  const params = new URLSearchParams(window.location.search);
  const isWallpaperMode = params.get("wallpaper") === "1";
  if (isWallpaperMode) {
    document.body.setAttribute("data-wallpaper", "1");
  }

  const plasmaCanvas = document.getElementById("laser-canvas");
  const hudCanvas = document.getElementById("hud-ring-canvas");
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
      coordsEl.textContent = `FLUX ${px}° / ${py}°`;
    }
  });

  const gl = plasmaCanvas.getContext("webgl", { alpha: false, antialias: false, preserveDrawingBuffer: isWallpaperMode });

  const vertSrc = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const fragSrc = `
    precision highp float;
    uniform vec2 u_res;
    uniform float u_phase;
    uniform vec2 u_ptr;
    uniform float u_wallpaper;
    varying vec2 v_uv;

    // Cosine thin-film iridescence palette (Cyan -> Violet -> Magenta -> Solar Gold -> Emerald)
    vec3 iridescence(float t) {
      vec3 a = vec3(0.52, 0.52, 0.58);
      vec3 b = vec3(0.48, 0.44, 0.48);
      vec3 c = vec3(1.00, 1.00, 1.00);
      vec3 d = vec3(0.05, 0.34, 0.67);
      return clamp(a + b * cos(6.28318 * (c * t + d)), 0.0, 1.0);
    }

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise2(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm2(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        v += a * noise2(p);
        p = rot * p * 2.02;
        a *= 0.5;
      }
      return v;
    }

    float smin(float a, float b, float k) {
      float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
      return mix(b, a, h) - k * h * (1.0 - h);
    }

    // Morphing 3D Liquid-Chrome Metaball Cluster
    float mapOrb(vec3 p) {
      float ph = u_phase;

      // Primary fluid core sculpted by periodic spherical harmonics (exact 2*PI seamless loop)
      float warp = 0.145 * sin(p.x * 3.1 + ph) * cos(p.y * 2.9 - ph)
                 + 0.105 * sin(p.z * 3.4 + ph * 2.0) * cos(p.x * 2.3 + ph)
                 + 0.055 * cos((p.y + p.z) * 4.8 - ph * 2.0);
      float dCore = length(p) - 1.02 + warp;

      // 3 Orbiting metaball liquid droplets merging into & separating from core
      vec3 o1 = vec3(cos(ph) * 1.18, sin(ph * 2.0) * 0.42, sin(ph) * 0.95);
      vec3 o2 = vec3(sin(ph + 2.1) * 1.12, cos(ph) * 0.72, cos(ph + 1.0) * 0.92);
      vec3 o3 = vec3(cos(ph + 4.2) * 0.95, sin(ph - 1.4) * 0.88, sin(ph * 2.0 + 1.2) * 0.72);

      float d1 = length(p - o1) - 0.34;
      float d2 = length(p - o2) - 0.28;
      float d3 = length(p - o3) - 0.24;

      float d = smin(dCore, d1, 0.44);
      d = smin(d, d2, 0.38);
      d = smin(d, d3, 0.34);

      // 4th Cursor-reactive liquid satellite pulled softly toward live mouse pointer
      if (u_wallpaper < 0.5) {
        vec3 curOrb = vec3(u_ptr.x * 0.82, -u_ptr.y * 0.62, 0.55);
        float dCur = length(p - curOrb) - 0.26;
        d = smin(d, dCur, 0.48);
      }

      return d;
    }

    vec3 calcNormal(vec3 p) {
      const float e = 0.0025;
      vec2 h = vec2(e, -e);
      return normalize(
        h.xyy * mapOrb(p + h.xyy) +
        h.yyx * mapOrb(p + h.yyx) +
        h.yxy * mapOrb(p + h.yxy) +
        h.xxx * mapOrb(p + h.xxx)
      );
    }

    void main() {
      vec2 aspect = vec2(u_res.x / max(1.0, u_res.y), 1.0);
      vec2 uv = (v_uv - 0.5) * aspect;

      // Center orb cleanly on right field in desktop/wallpaper, lower-center below text on mobile
      float deskMix = smoothstep(0.65, 1.05, aspect.x);
      float targetX = mix(0.0, 0.235, deskMix);
      float targetY = mix(-0.18, 0.08, deskMix);
      if (u_wallpaper > 0.5) {
        targetX = 0.24;
        targetY = 0.0;
      }
      vec2 orbUv = uv - vec2(aspect.x * targetX + u_ptr.x * 0.045, targetY - u_ptr.y * 0.035);

      // 1. Vibrant Domain-Warped Iridescent Aurora Plasma Backdrop
      vec2 flow = vec2(cos(u_phase) * 0.35, sin(u_phase) * 0.35);
      float q1 = fbm2(uv * 1.45 + flow);
      float q2 = fbm2(uv * 1.95 - flow * 1.2 + vec2(q1 * 1.35, -q1 * 0.95));
      float auroraMask = smoothstep(0.22, 0.88, q2);

      // Interactive pointer ripple wave
      float ptrDist = length(uv - vec2(u_ptr.x * 0.45 * aspect.x, -u_ptr.y * 0.45));
      float ptrGlow = exp(-ptrDist * 2.2) * (u_wallpaper < 0.5 ? 0.24 : 0.0);

      vec3 colBg = vec3(0.024, 0.026, 0.058);
      vec3 specAura = iridescence(q2 * 0.85 + q1 * 0.45 + u_phase * 0.15915);
      colBg += specAura * auroraMask * 0.26;
      colBg += iridescence(q1 * 0.9 + 0.55) * exp(-length(orbUv) * 1.35) * 0.34;
      colBg += vec3(0.18, 0.82, 1.0) * ptrGlow;

      // 2. Raymarched 3D Liquid-Chrome Morphing Orb (with fast sphere bounding skip)
      float camDist = u_wallpaper > 0.5 ? 4.35 : mix(5.85, 4.75, deskMix);
      float fovZoom = u_wallpaper > 0.5 ? 1.18 : mix(1.36, 1.26, deskMix);
      vec3 ro = vec3(0.0, 0.0, camDist);
      vec3 rd = normalize(vec3(orbUv * fovZoom, -1.65));

      // Closest approach distance to origin skips outer pixels with 0 raymarch overhead
      float b = dot(ro, rd);
      float c = dot(ro, ro) - 1.95 * 1.95;
      float disc = b * b - c;

      vec3 finalCol = colBg;
      if (disc > 0.0) {
        float t = max(0.0, -b - sqrt(disc));
        float tMax = -b + sqrt(disc);
        bool hit = false;
        float minDist = 1e6;

        for (int i = 0; i < 42; i++) {
          vec3 p = ro + rd * t;
          float d = mapOrb(p);
          minDist = min(minDist, d);
          if (d < 0.0022) {
            hit = true;
            break;
          }
          t += d * 0.82;
          if (t > tMax) break;
        }

        if (hit) {
          vec3 p = ro + rd * t;
          vec3 n = calcNormal(p);
          vec3 vDir = -rd;
          vec3 refl = reflect(rd, n);

          float fresnel = pow(1.0 - clamp(dot(n, vDir), 0.0, 1.0), 2.4);
          float spec1 = pow(max(dot(refl, normalize(vec3(-0.55, 0.72, 0.65))), 0.0), 34.0);
          float spec2 = pow(max(dot(refl, normalize(vec3(0.75, -0.45, 0.55))), 0.0), 24.0);

          // Thin-film iridescent reflection + fluid obsidian liquid chrome interior
          float filmShift = dot(n, vec3(0.45, 0.65, 0.35)) * 0.48 + fresnel * 0.95 + length(p.xy) * 0.22 + u_phase * 0.15915;
          vec3 irid = iridescence(filmShift);
          vec3 innerFilm = iridescence(filmShift + 0.42);

          vec3 orbCol = mix(vec3(0.04, 0.05, 0.12), innerFilm * 0.62, 0.45);
          orbCol = mix(orbCol, irid * 1.18, clamp(fresnel * 1.15 + 0.18, 0.0, 1.0));
          orbCol += vec3(0.92, 0.97, 1.0) * spec1 * 0.95;
          orbCol += iridescence(filmShift + 0.20) * spec2 * 0.68;

          // Subtle edge anti-aliasing blend into glowing plasma halo
          float rimAlpha = smoothstep(0.0, 0.16, dot(n, vDir));
          finalCol = mix(colBg + irid * 0.45, orbCol, rimAlpha);
        } else {
          // Volumetric rainbow plasma aura hugging the morphing silhouette
          float halo = exp(-max(0.0, minDist) * 4.2);
          vec3 haloTint = iridescence(atan(orbUv.y, orbUv.x) * 0.15915 + u_phase * 0.15915 + 0.25);
          finalCol += haloTint * halo * 0.58;
        }
      }

      // Soft studio radial vignette keeping center bright and edges saturated
      float vig = smoothstep(1.75, 0.25, length(uv));
      finalCol *= mix(0.65, 1.05, vig);

      // Clean subtle grain in live portal; keep wallpaper frames noise-free for smooth GIF compression
      if (u_wallpaper < 0.5) {
        float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        finalCol += grain * 0.008;
      }

      gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
    }
  `;

  function compileShader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  }

  let prog, uRes, uPhase, uPtr, uWallpaper;
  if (gl) {
    prog = gl.createProgram();
    gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, vertSrc));
    gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, fragSrc));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    uRes = gl.getUniformLocation(prog, "u_res");
    uPhase = gl.getUniformLocation(prog, "u_phase");
    uPtr = gl.getUniformLocation(prog, "u_ptr");
    uWallpaper = gl.getUniformLocation(prog, "u_wallpaper");
  }

  const hudCtx = hudCanvas.getContext("2d");

  function drawSpectralOrbitHud(phase, ptrX, ptrY) {
    if (!hudCtx) return;
    const w = hudCanvas.width;
    const h = hudCanvas.height;
    const dpr = isWallpaperMode ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5);
    hudCtx.clearRect(0, 0, w, h);

    const aspect = w / Math.max(1, h);
    const k = Math.min(1, Math.max(0, (aspect - 0.65) / 0.40));
    const sk = k * k * (3 - 2 * k);
    let targetX = 0.0 + (0.235 - 0.0) * sk;
    let targetY = -0.18 + (0.08 - (-0.18)) * sk;
    if (isWallpaperMode) {
      targetX = 0.24;
      targetY = 0.0;
    }

    const cx = w * (0.5 + targetX) + ptrX * 12 * dpr;
    const cy = h * (0.5 - targetY) + ptrY * 10 * dpr;
    const baseRadiusFactor = isWallpaperMode ? 0.34 : 0.28 * (1 - sk) + 0.24 * sk;
    const r = Math.min(w, h) * baseRadiusFactor;

    hudCtx.save();
    hudCtx.translate(cx, cy);

    // Dual counter-rotating rainbow prism arcs framing the morphing metaball core
    const grad = hudCtx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, "rgba(34, 211, 238, 0.72)");
    grad.addColorStop(0.35, "rgba(168, 85, 247, 0.70)");
    grad.addColorStop(0.7, "rgba(236, 72, 153, 0.70)");
    grad.addColorStop(1, "rgba(245, 158, 11, 0.68)");

    hudCtx.rotate(phase);
    hudCtx.strokeStyle = grad;
    hudCtx.lineWidth = 1.5 * dpr;
    hudCtx.beginPath();
    hudCtx.arc(0, 0, r * 1.04, 0.15, Math.PI * 0.58);
    hudCtx.stroke();
    hudCtx.beginPath();
    hudCtx.arc(0, 0, r * 1.04, Math.PI + 0.15, Math.PI * 1.58);
    hudCtx.stroke();

    // Subtle calibration hairlines
    hudCtx.rotate(-phase * 2.0);
    hudCtx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    hudCtx.lineWidth = 0.9 * dpr;
    hudCtx.setLineDash([2 * dpr, 9 * dpr]);
    hudCtx.beginPath();
    hudCtx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
    hudCtx.stroke();
    hudCtx.restore();
  }

  function resize() {
    const dpr = isWallpaperMode ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.35);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    plasmaCanvas.width = w;
    plasmaCanvas.height = h;
    hudCanvas.width = w;
    hudCanvas.height = h;
    if (gl) gl.viewport(0, 0, w, h);
  }

  function renderFrame(phase) {
    pointer.x += (pointer.tx - pointer.x) * 0.08;
    pointer.y += (pointer.ty - pointer.y) * 0.08;

    if (gl) {
      gl.useProgram(prog);
      gl.uniform2f(uRes, plasmaCanvas.width, plasmaCanvas.height);
      gl.uniform1f(uPhase, phase);
      gl.uniform2f(uPtr, pointer.x, pointer.y);
      gl.uniform1f(uWallpaper, isWallpaperMode ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    drawSpectralOrbitHud(phase, pointer.x, pointer.y);
  }

  window.__renderCaptureFrame = (tNorm) => {
    const phase = tNorm * Math.PI * 2.0;
    pointer.x = Math.sin(phase) * 0.08;
    pointer.y = Math.cos(phase) * 0.06;
    renderFrame(phase);
  };

  resize();
  window.addEventListener("resize", resize);

  if (isWallpaperMode) {
    renderFrame(0);
  } else {
    let start = performance.now();
    const tick = (now) => {
      const phase = ((now - start) * 0.00055) % (Math.PI * 2);
      renderFrame(phase);
      if (!reduceMotion) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // Iridescent Holographic Card Pointer Tilt & Spectrum Tracking
  if (!isWallpaperMode && !reduceMotion) {
    document.querySelectorAll(".holo-card").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width;
        const ny = (e.clientY - r.top) / r.height;
        card.style.setProperty("--mx", `${(nx * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(ny * 100).toFixed(1)}%`);
        const rx = ((0.5 - ny) * 9).toFixed(2);
        const ry = ((nx - 0.5) * 9).toFixed(2);
        card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-3px)`;
      });
      card.addEventListener("pointerleave", () => {
        card.style.transform = "";
      });
    });
  }

  if (typingEl && !isWallpaperMode) {
    const lines = [
      "Morphing WebGL2 Iridescent Shaders & Rust WASM...",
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
        setTimeout(stepTyping, 34);
      } else {
        ci--;
        typingEl.textContent = target.slice(0, ci);
        if (ci <= 0) {
          deleting = false;
          li = (li + 1) % lines.length;
          setTimeout(stepTyping, 340);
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
