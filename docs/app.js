// Scroll-Scrubbed Obsidian Noir Boy Portrait + Dynamic Black & Crimson Studio Lighting Rig
(() => {
  const params = new URLSearchParams(window.location.search);
  const isWallpaperMode = params.get("wallpaper") === "1";
  if (isWallpaperMode) {
    document.body.setAttribute("data-wallpaper", "1");
  }

  const canvas = document.getElementById("studio-canvas");
  const statusEl = document.getElementById("hud-coords");
  const fillEl = document.getElementById("scroll-progress-fill");
  const typingEl = document.getElementById("typing-text");

  const reduceMotion =
    !isWallpaperMode &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const scrollState = { raw: 0, current: 0 };

  function computeScrollProgress() {
    if (isWallpaperMode) return scrollState.raw;
    const maxScroll = Math.max(360, document.documentElement.scrollHeight - window.innerHeight);
    const scrubWindow = Math.min(maxScroll, 580);
    return Math.max(0, Math.min(1, window.scrollY / scrubWindow));
  }

  window.addEventListener("pointermove", (e) => {
    if (isWallpaperMode) return;
    pointer.tx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2.0;
    pointer.ty = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2.0;
  });

  window.addEventListener(
    "scroll",
    () => {
      scrollState.raw = computeScrollProgress();
      if (reduceMotion) {
        scrollState.current = scrollState.raw;
        updatePoseUI(scrollState.current);
      }
    },
    { passive: true }
  );

  function updatePoseUI(p) {
    if (fillEl) {
      fillEl.style.width = `${(p * 100).toFixed(1)}%`;
    }
    if (statusEl) {
      if (p < 0.16) {
        statusEl.textContent = "RESTING · GLASSES ON · SCROLL TO LOOK UP";
      } else if (p < 0.52) {
        statusEl.textContent = "UNMASKING · LOWERING GLASSES";
      } else if (p < 0.85) {
        statusEl.textContent = "LOOKING UP · EYES REVEALED";
      } else {
        statusEl.textContent = "UNMASKED · FULL UPWARD GAZE";
      }
    }
  }

  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: isWallpaperMode,
  });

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
    uniform float u_progress;
    uniform float u_wallpaper;
    uniform float u_hasAtlas;
    uniform sampler2D u_atlas;
    varying vec2 v_uv;

    float hash(vec2 p) {
      p = fract(p * vec2(127.1, 311.7));
      p += dot(p, p + 34.23);
      return fract(p.x * p.y);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    vec3 sampleAtlasFrame(float idx, vec2 localUv) {
      float col = mod(idx, 4.0);
      float row = floor(idx / 4.0);
      vec2 uv = vec2(
        (col + clamp(localUv.x, 0.004, 0.996)) * 0.25,
        (row + clamp(localUv.y, 0.004, 0.996)) * 0.5
      );
      return texture2D(u_atlas, uv).rgb;
    }

    vec3 sampleBoySequence(vec2 localUv, float progress) {
      float t = clamp(progress, 0.0, 1.0) * 6.0;
      float i0 = floor(t);
      float i1 = min(6.0, i0 + 1.0);
      float blend = smoothstep(0.0, 1.0, t - i0);
      vec3 c0 = sampleAtlasFrame(i0, localUv);
      vec3 c1 = sampleAtlasFrame(i1, localUv);
      return mix(c0, c1, blend);
    }

    void main() {
      vec2 aspect = vec2(u_res.x / max(1.0, u_res.y), 1.0);
      vec2 p = (v_uv - 0.5) * aspect;

      float deskMix = smoothstep(0.75, 1.08, aspect.x);
      float lookShift = clamp(u_progress, 0.0, 1.0);

      // Desktop places the bust cleanly on the right; mobile frames it below hero buttons cleanly; wallpaper keeps hair clear of top badge
      float targetX = mix(0.0, 0.23, deskMix);
      float targetY = mix(-0.195, -0.02, deskMix) + lookShift * mix(0.015, 0.022, deskMix);
      if (u_wallpaper > 0.5) {
        targetX = 0.22;
        targetY = -0.065 + lookShift * 0.016;
      }

      vec2 center = vec2(aspect.x * targetX, targetY) + vec2(u_ptr.x * 0.018, -u_ptr.y * 0.014);
      vec2 dp = p - center;

      // 1. Pitch-Black & Crimson Red Studio Cyclorama Backdrop
      vec3 studioCol = vec3(0.014, 0.012, 0.018);

      // Backlight crimson dome anchored cleanly behind the figure's head & shoulders
      vec2 lightCenter = center + vec2(u_ptr.x * 0.075, 0.06 - u_ptr.y * 0.055 + lookShift * 0.06);
      float distDome = length((p - lightCenter) * vec2(0.88, 1.05));
      float haloStrength = 0.55 + 0.30 * lookShift + 0.06 * sin(u_phase);
      float crimsonDome = exp(-distDome * 2.55) * haloStrength;
      float outerMist = exp(-distDome * 1.15) * 0.24;

      // Soft overhead volumetric crimson studio spotlight cone
      vec2 rayDelta = p - vec2(lightCenter.x + 0.05, 0.62);
      float coneAngle = atan(rayDelta.x, -rayDelta.y);
      float coneMask = exp(-abs(coneAngle + 0.06) * 3.1) * smoothstep(1.35, 0.05, length(rayDelta));
      float rayRipple = 0.85 + 0.15 * noise(vec2(coneAngle * 5.0 + u_phase * 0.25, u_phase * 0.3));

      studioCol += vec3(0.58, 0.04, 0.06) * crimsonDome;
      studioCol += vec3(0.95, 0.12, 0.15) * pow(crimsonDome, 2.2) * 0.72;
      studioCol += vec3(0.32, 0.02, 0.03) * outerMist;
      studioCol += vec3(0.45, 0.04, 0.05) * coneMask * rayRipple * (0.28 + 0.14 * lookShift);

      // Crisp circular studio embers drifting softly upward (no grid-square cells)
      if (u_wallpaper < 0.5) {
        vec2 gridPos = p * 26.0 - vec2(0.0, u_phase * 0.55);
        vec2 cellId = floor(gridPos);
        vec2 cellUv = fract(gridPos);
        float rnd = hash(cellId);
        float trigger = step(0.985, rnd);
        vec2 speckCenter = vec2(0.25 + 0.5 * hash(cellId + 3.1), 0.25 + 0.5 * hash(cellId + 7.7));
        float speck = smoothstep(0.16, 0.02, length(cellUv - speckCenter)) * trigger * outerMist;
        studioCol += vec3(0.96, 0.28, 0.28) * speck * 0.55;
      }

      // 2. Sculpted Full-Black Boy Sequence (7 poses mapped to scroll & parallax)
      vec3 finalCol = studioCol;
      if (u_hasAtlas > 0.5) {
        float scale = mix(0.68, 0.96, deskMix) * (1.0 + lookShift * 0.045);
        if (u_wallpaper > 0.5) {
          scale = 0.90 * (1.0 + lookShift * 0.032);
        }

        vec2 d = dp / scale;
        // Subtle 3D head parallax shift on pointer + look-up
        vec2 localUv = vec2(d.x + 0.5, 0.5 - d.y);
        localUv.x += u_ptr.x * 0.008 * (1.0 - smoothstep(0.0, 1.0, localUv.y));
        localUv.y += u_ptr.y * 0.006 * (1.0 - smoothstep(0.0, 1.0, localUv.y));

        if (abs(d.x) < 0.5 && abs(d.y) < 0.5) {
          vec3 boyTex = sampleBoySequence(localUv, lookShift);
          float luma = dot(boyTex, vec3(0.299, 0.587, 0.114));

          // Soft border feather so black portrait edges dissolve cleanly into pitch-black studio ground
          float rectFeather =
            smoothstep(0.50, 0.36, abs(d.x)) *
            smoothstep(0.50, 0.36, abs(d.y));

          // Lock deep obsidian shadow interior over head, jaw, neck, and jacket chest
          float headMask = smoothstep(0.25, 0.15, length((d - vec2(0.01, 0.14)) * vec2(1.18, 0.86)));
          float torsoMask = smoothstep(0.42, 0.23, length((d - vec2(0.02, -0.24)) * vec2(0.95, 1.15)));
          float bodyInterior = clamp(max(headMask, torsoMask), 0.0, 1.0);

          float rimSignal = max(0.0, boyTex.r - max(boyTex.g, boyTex.b));
          vec3 litBoy = boyTex + vec3(0.65, 0.05, 0.07) * rimSignal * (0.24 + 0.34 * lookShift + abs(u_ptr.x) * 0.22);

          vec3 backdropUnderRim = studioCol * (1.0 - bodyInterior);
          vec3 compositedBoy = max(litBoy, backdropUnderRim * smoothstep(0.14, 0.015, luma));
          finalCol = mix(studioCol, compositedBoy, rectFeather);
        }
      }

      // Clean radial cinema vignette
      float vig = smoothstep(1.65, 0.28, length(p));
      finalCol *= mix(0.55, 1.03, vig);

      gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
    }
  `;

  function compileShader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  }

  let prog, uRes, uPhase, uPtr, uProgress, uWallpaper, uHasAtlas, uAtlas;
  let atlasReady = false;

  if (gl) {
    prog = gl.createProgram();
    gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, vertSrc));
    gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, fragSrc));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const loc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    uRes = gl.getUniformLocation(prog, "u_res");
    uPhase = gl.getUniformLocation(prog, "u_phase");
    uPtr = gl.getUniformLocation(prog, "u_ptr");
    uProgress = gl.getUniformLocation(prog, "u_progress");
    uWallpaper = gl.getUniformLocation(prog, "u_wallpaper");
    uHasAtlas = gl.getUniformLocation(prog, "u_hasAtlas");
    uAtlas = gl.getUniformLocation(prog, "u_atlas");

    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const img = new Image();
    img.onload = () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      atlasReady = true;
      window.__atlasLoaded = true;
      if (isWallpaperMode) renderFrame(0);
    };
    img.src = "./assets/boy-atlas.jpg";
  }

  function resize() {
    const dpr = isWallpaperMode ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    canvas.width = w;
    canvas.height = h;
    if (gl) gl.viewport(0, 0, w, h);
  }

  function renderFrame(phase) {
    pointer.x += (pointer.tx - pointer.x) * 0.08;
    pointer.y += (pointer.ty - pointer.y) * 0.08;
    if (!isWallpaperMode) {
      scrollState.raw = computeScrollProgress();
      scrollState.current += (scrollState.raw - scrollState.current) * 0.14;
      updatePoseUI(scrollState.current);
    }

    if (gl) {
      gl.useProgram(prog);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uPhase, phase);
      gl.uniform2f(uPtr, pointer.x, pointer.y);
      gl.uniform1f(uProgress, scrollState.current);
      gl.uniform1f(uWallpaper, isWallpaperMode ? 1.0 : 0.0);
      gl.uniform1f(uHasAtlas, atlasReady ? 1.0 : 0.0);
      gl.uniform1i(uAtlas, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  function smoothstep01(x) {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t);
  }

  // Used during headless GIF capture: seamless periodic cycle (hold resting -> lookup & remove glasses -> hold up -> ease back)
  window.__renderCaptureFrame = (tNorm) => {
    const phase = tNorm * Math.PI * 2.0;
    let p = 0;
    if (tNorm < 0.14) {
      p = 0.0;
    } else if (tNorm < 0.50) {
      p = smoothstep01((tNorm - 0.14) / 0.36);
    } else if (tNorm < 0.72) {
      p = 1.0;
    } else {
      p = 1.0 - smoothstep01((tNorm - 0.72) / 0.28);
    }
    scrollState.raw = p;
    scrollState.current = p;
    pointer.x = Math.sin(phase) * 0.16;
    pointer.y = Math.cos(phase) * 0.08;
    renderFrame(phase);
  };

  resize();
  window.addEventListener("resize", resize);

  if (isWallpaperMode) {
    renderFrame(0);
  } else {
    const start = performance.now();
    const tick = (now) => {
      const phase = ((now - start) * 0.00055) % (Math.PI * 2);
      renderFrame(phase);
      if (!reduceMotion) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  if (!isWallpaperMode && !reduceMotion) {
    document.querySelectorAll(".holo-card").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width;
        const ny = (e.clientY - r.top) / r.height;
        const rx = ((0.5 - ny) * 6).toFixed(2);
        const ry = ((nx - 0.5) * 6).toFixed(2);
        card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-2px)`;
      });
      card.addEventListener("pointerleave", () => {
        card.style.transform = "";
      });
    });
  }

  if (typingEl && !isWallpaperMode) {
    const lines = [
      "Rust WASM + WebGL2 Graphics & Native Systems",
      "AniPlay 120Hz C++ JSI Android Client (72★)",
      "WALL-E Embodied Pi 5 + Gemini Live Agent",
    ];
    let li = 0;
    let ci = 0;
    let deleting = false;
    const stepTyping = () => {
      const target = lines[li];
      if (!deleting) {
        ci++;
        typingEl.textContent = target.slice(0, ci);
        if (ci >= target.length) {
          deleting = true;
          setTimeout(stepTyping, 1900);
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
