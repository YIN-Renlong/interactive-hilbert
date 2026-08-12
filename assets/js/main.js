(() => {
      "use strict";

      const N = 256;
      const PIXELS = N * N;

      const stage = document.getElementById("stage");
      const canvas = document.getElementById("gl");
      const topSlot = document.getElementById("topSlot");
      const bottomSlot = document.getElementById("bottomSlot");
      const topMarker = document.getElementById("topMarker");
      const bottomMarker = document.getElementById("bottomMarker");
      const motionButton = document.getElementById("motionButton");
      const halfButton = document.getElementById("halfButton");

      const hud = {
        mode: document.getElementById("hudMode"),
        height: document.getElementById("hudHeight"),
        bar: document.getElementById("hudBar"),
        white: document.getElementById("hudWhite"),
        anim: document.getElementById("hudAnim"),
        pick: document.getElementById("hudPick"),
        selectedColor: document.getElementById("hudSelectedColor"),
        swatch: document.getElementById("hudSwatch")
      };

      const gl = canvas.getContext("webgl2", {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        preserveDrawingBuffer: false
      });

      if (!gl) {
        stage.innerHTML = "<div style='color:white;text-align:center'>WebGL2 is required.</div>";
        return;
      }

      function fitCanvasToStage() {
        const w = Math.round(stage.clientWidth);
        const h = Math.round(stage.clientHeight);

        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
      }

      fitCanvasToStage();
      window.addEventListener("resize", fitCanvasToStage);

      const VS = `#version 300 es
        const vec2 P[3] = vec2[3](
          vec2(-1.0, -1.0),
          vec2( 3.0, -1.0),
          vec2(-1.0,  3.0)
        );

        void main() {
          gl_Position = vec4(P[gl_VertexID], 0.0, 1.0);
        }
      `;

      const SOURCE_FS = `#version 300 es
        precision highp float;
        precision highp int;

        uniform int uHeight;
        out vec4 outColor;

        void main() {
          int yFromBottom = int(gl_FragCoord.y);

          outColor = yFromBottom < uHeight
            ? vec4(1.0, 1.0, 1.0, 1.0)
            : vec4(0.0, 0.0, 0.0, 1.0);
        }
      `;

      const RASTER_FS = `#version 300 es
        precision highp float;
        precision highp int;
        precision highp sampler2D;

        uniform sampler2D uSource;
        uniform ivec2 uViewportOrigin;

        out vec4 outColor;

        void main() {
          ivec2 p = ivec2(gl_FragCoord.xy) - uViewportOrigin;
          outColor = texelFetch(uSource, p, 0);
        }
      `;

      const HILBERT_FS = `#version 300 es
        precision highp float;
        precision highp int;
        precision highp sampler2D;
        precision highp usampler2D;

        uniform sampler2D uSource;
        uniform usampler2D uHilbertMap;
        uniform ivec2 uViewportOrigin;

        out vec4 outColor;

        void main() {
          ivec2 p = ivec2(gl_FragCoord.xy) - uViewportOrigin;

          highp uvec4 m = texelFetch(uHilbertMap, p, 0);

          outColor = texelFetch(
            uSource,
            ivec2(int(m.r), int(m.g)),
            0
          );
        }
      `;

      function compileShader(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);

        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          throw new Error(gl.getShaderInfoLog(shader));
        }

        return shader;
      }

      function createProgram(vsSource, fsSource) {
        const program = gl.createProgram();
        gl.attachShader(program, compileShader(gl.VERTEX_SHADER, vsSource));
        gl.attachShader(program, compileShader(gl.FRAGMENT_SHADER, fsSource));
        gl.linkProgram(program);

        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(program));
        }

        return program;
      }

      const sourceProgram = createProgram(VS, SOURCE_FS);
      const rasterProgram = createProgram(VS, RASTER_FS);
      const hilbertProgram = createProgram(VS, HILBERT_FS);

      const sourceHeightLoc = gl.getUniformLocation(sourceProgram, "uHeight");

      const rasterSourceLoc = gl.getUniformLocation(rasterProgram, "uSource");
      const rasterOriginLoc = gl.getUniformLocation(rasterProgram, "uViewportOrigin");

      const hilbertSourceLoc = gl.getUniformLocation(hilbertProgram, "uSource");
      const hilbertMapLoc = gl.getUniformLocation(hilbertProgram, "uHilbertMap");
      const hilbertOriginLoc = gl.getUniformLocation(hilbertProgram, "uViewportOrigin");

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);

      function setTextureParams() {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }

      const sourceTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, sourceTex);
      setTextureParams();
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        N,
        N,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null
      );

      const sourceFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, sourceFbo);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        sourceTex,
        0
      );
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);

      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error("Source framebuffer is incomplete.");
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      function hilbertD2XY(d) {
        let x = 0;
        let y = 0;
        let t = d;

        for (let s = 1; s < N; s <<= 1) {
          const rx = (t >> 1) & 1;
          const ry = (t ^ rx) & 1;

          if (ry === 0) {
            if (rx === 1) {
              x = s - 1 - x;
              y = s - 1 - y;
            }

            const tmp = x;
            x = y;
            y = tmp;
          }

          x += s * rx;
          y += s * ry;
          t >>= 2;
        }

        return [x, y];
      }

      function buildHilbertMapTextureData() {
        const data = new Uint8Array(PIXELS * 4);

        const topToD = new Uint32Array(PIXELS);
        const dToTopX = new Uint8Array(PIXELS);
        const dToTopYFromBottom = new Uint8Array(PIXELS);

        const seen = new Uint8Array(PIXELS);

        for (let d = 0; d < PIXELS; d++) {
          const [hx, hy] = hilbertD2XY(d);

          // Reflect X so the final raster suffix begins in visual bottom-left.
          const topX = N - 1 - hx;
          const topYFromBottom = hy;

          const dst = topYFromBottom * N + topX;

          if (seen[dst]) {
            throw new Error("Hilbert mapping collision.");
          }

          seen[dst] = 1;
          topToD[dst] = d;
          dToTopX[d] = topX;
          dToTopYFromBottom[d] = topYFromBottom;

          const sourceX = d & 255;
          const sourceYTop = d >> 8;
          const sourceYFromBottom = N - 1 - sourceYTop;

          const i = dst * 4;
          data[i + 0] = sourceX;
          data[i + 1] = sourceYFromBottom;
          data[i + 2] = 0;
          data[i + 3] = 255;
        }

        return { data, topToD, dToTopX, dToTopYFromBottom };
      }

      const builtMap = buildHilbertMapTextureData();

      const hilbertMapData = builtMap.data;
      const topToD = builtMap.topToD;
      const dToTopX = builtMap.dToTopX;
      const dToTopYFromBottom = builtMap.dToTopYFromBottom;

      const hilbertMapTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, hilbertMapTex);
      setTextureParams();
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8UI,
        N,
        N,
        0,
        gl.RGBA_INTEGER,
        gl.UNSIGNED_BYTE,
        hilbertMapData
      );

      gl.useProgram(rasterProgram);
      gl.uniform1i(rasterSourceLoc, 0);

      gl.useProgram(hilbertProgram);
      gl.uniform1i(hilbertSourceLoc, 0);
      gl.uniform1i(hilbertMapLoc, 1);

      function viewportFor(slot) {
        const x = Math.round(slot.offsetLeft);
        const y = canvas.height - Math.round(slot.offsetTop) - N;
        return { x, y };
      }

      function clamp(v, lo, hi) {
        return Math.max(lo, Math.min(hi, v));
      }

      function setText(el, text) {
        if (el.textContent !== text) {
          el.textContent = text;
        }
      }

      const reducedMotionQuery = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      );

      let currentHeight = Math.round(N / 2);
      let manual = reducedMotionQuery.matches;
      let dragMode = null;

      let hover = {
        active: false,
        box: null,
        x: 0,
        yTop: 0
      };

      const TAU = Math.PI * 2;
      const PERIOD_MS = 4200;
      let autoStart = performance.now();
      let autoDirection = 1;

      function autoPhase(now) {
        return ((now - autoStart) / PERIOD_MS) * TAU;
      }

      function autoHeight(now) {
        const phase = autoPhase(now);
        const wave = 0.5 + 0.5 * Math.sin(phase);
        return Math.round(wave * N);
      }

      function setManualHeight(h) {
        manual = true;
        currentHeight = clamp(Math.round(h), 0, N);
      }

      function pointerToPixel(slot, e) {
        const r = slot.getBoundingClientRect();

        const x = clamp(
          Math.floor(((e.clientX - r.left) / r.width) * N),
          0,
          N - 1
        );

        const yTop = clamp(
          Math.floor(((e.clientY - r.top) / r.height) * N),
          0,
          N - 1
        );

        return { x, yTop };
      }

      function setHoverFromEvent(box, slot, e) {
        const p = pointerToPixel(slot, e);
        hover.active = true;
        hover.box = box;
        hover.x = p.x;
        hover.yTop = p.yTop;
      }

      function setHeightFromBottomPointer(e) {
        const r = bottomSlot.getBoundingClientRect();
        const t = clamp((r.bottom - e.clientY) / r.height, 0, 1);
        setManualHeight(t * N);
      }

      function setHeightFromTopPointer(e) {
        const p = pointerToPixel(topSlot, e);

        const yFromBottom = N - 1 - p.yTop;
        const d = topToD[yFromBottom * N + p.x];

        const sourceYTop = d >> 8;
        const height = N - sourceYTop;

        setManualHeight(height);
      }

      function beginDrag(mode, e) {
        e.preventDefault();

        dragMode = mode;

        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch (_) {}

        if (mode === "bottom") {
          setHoverFromEvent("bottom", bottomSlot, e);
          setHeightFromBottomPointer(e);
        } else {
          setHoverFromEvent("top", topSlot, e);
          setHeightFromTopPointer(e);
        }
      }

      bottomSlot.addEventListener("pointerdown", e => beginDrag("bottom", e));
      topSlot.addEventListener("pointerdown", e => beginDrag("top", e));

      bottomSlot.addEventListener("pointermove", e => {
        if (!dragMode) setHoverFromEvent("bottom", bottomSlot, e);
      });

      topSlot.addEventListener("pointermove", e => {
        if (!dragMode) setHoverFromEvent("top", topSlot, e);
      });

      bottomSlot.addEventListener("pointerleave", () => {
        if (!dragMode) hover.active = false;
      });

      topSlot.addEventListener("pointerleave", () => {
        if (!dragMode) hover.active = false;
      });

      window.addEventListener(
        "pointermove",
        e => {
          if (!dragMode) return;

          e.preventDefault();

          if (dragMode === "bottom") {
            setHoverFromEvent("bottom", bottomSlot, e);
            setHeightFromBottomPointer(e);
          } else {
            setHoverFromEvent("top", topSlot, e);
            setHeightFromTopPointer(e);
          }
        },
        { passive: false }
      );

      window.addEventListener("pointerup", () => {
        dragMode = null;
      });

      window.addEventListener("pointercancel", () => {
        dragMode = null;
      });

      bottomSlot.addEventListener("keydown", e => {
        const keyboardHeights = {
          ArrowUp: currentHeight + 1,
          ArrowRight: currentHeight + 1,
          ArrowDown: currentHeight - 1,
          ArrowLeft: currentHeight - 1,
          PageUp: currentHeight + 16,
          PageDown: currentHeight - 16,
          Home: 0,
          End: N
        };

        if (!(e.key in keyboardHeights)) {
          return;
        }

        e.preventDefault();
        setManualHeight(keyboardHeights[e.key]);
      });

      function resumeAuto(e) {
        if (e) e.preventDefault();

        const now = performance.now();
        const a = clamp(currentHeight / N, 0, 1);

        // Choose the inverse-sine branch matching the previous direction.
        // This preserves both position and direction when animation resumes.
        const principalPhase = Math.asin(2 * a - 1);
        const phase = autoDirection >= 0
          ? principalPhase
          : Math.PI - principalPhase;

        autoStart = now - (phase / TAU) * PERIOD_MS;
        manual = false;
      }

      function pauseAuto(e) {
        if (e) e.preventDefault();

        const now = performance.now();
        const phase = autoPhase(now);
        const velocity = Math.cos(phase);

        currentHeight = autoHeight(now);

        if (Math.abs(velocity) > 0.0001) {
          autoDirection = velocity >= 0 ? 1 : -1;
        }

        manual = true;
      }

      function toggleAuto(e) {
        if (manual) {
          resumeAuto(e);
        } else {
          pauseAuto(e);
        }
      }

      topSlot.addEventListener("dblclick", resumeAuto);
      bottomSlot.addEventListener("dblclick", resumeAuto);

      motionButton.addEventListener("click", toggleAuto);

      halfButton.addEventListener("click", () => {
        setManualHeight(N / 2);
      });

      if (typeof reducedMotionQuery.addEventListener === "function") {
        reducedMotionQuery.addEventListener("change", event => {
          if (event.matches && !manual) {
            pauseAuto();
          }
        });
      }

      window.addEventListener("keydown", e => {
        const target = e.target instanceof Element ? e.target : null;

        if (
          target &&
          target.closest("button, a, input, textarea, select, summary")
        ) {
          return;
        }

        if (e.code === "Space") {
          toggleAuto(e);
        } else if (e.key && e.key.toLowerCase() === "a") {
          resumeAuto(e);
        }
      });

      function showMarker(marker, x, yTop) {
        marker.style.display = "block";
        marker.style.left = (x + 0.5) + "px";
        marker.style.top = (yTop + 0.5) + "px";
      }

      function hideMarkers() {
        topMarker.style.display = "none";
        bottomMarker.style.display = "none";
      }

      function selectedIsWhiteFromSourceYBottom(sourceYBottom) {
        return sourceYBottom < currentHeight;
      }

      function updateMarkersAndPickHUD() {
        if (!hover.active) {
          hideMarkers();
          setText(
            hud.pick,
            "Move over either 256×256 box to inspect one exact pixel mapping."
          );
          setText(hud.selectedColor, "—");
          hud.swatch.style.background = "transparent";
          return;
        }

        let pickText = "";
        let isWhite = false;

        if (hover.box === "bottom") {
          const sourceX = hover.x;
          const sourceYTop = hover.yTop;
          const sourceYBottom = N - 1 - sourceYTop;
          const d = sourceYTop * N + sourceX;

          const topX = dToTopX[d];
          const topYBottom = dToTopYFromBottom[d];
          const topYTop = N - 1 - topYBottom;

          const rawHx = N - 1 - topX;
          const rawHy = topYBottom;

          isWhite = selectedIsWhiteFromSourceYBottom(sourceYBottom);

          showMarker(bottomMarker, sourceX, sourceYTop);
          showMarker(topMarker, topX, topYTop);

          pickText =
`Selected box: Raster/source

source x       = ${sourceX}
source y_top   = ${sourceYTop}
source y_bottom= 255 − ${sourceYTop} = ${sourceYBottom}

d = y_top·256 + x
  = ${sourceYTop}·256 + ${sourceX}
  = ${d}

H(d) raw       = (${rawHx}, ${rawHy})
oriented top   = (${topX}, ${topYTop} from top)

color = ${isWhite ? "WHITE" : "BLACK"}
because y_bottom ${sourceYBottom} ${isWhite ? "<" : "≥"} h ${currentHeight}`;
        } else {
          const topX = hover.x;
          const topYTop = hover.yTop;
          const topYBottom = N - 1 - topYTop;

          const d = topToD[topYBottom * N + topX];

          const sourceX = d & 255;
          const sourceYTop = d >> 8;
          const sourceYBottom = N - 1 - sourceYTop;

          const rawHx = N - 1 - topX;
          const rawHy = topYBottom;

          isWhite = selectedIsWhiteFromSourceYBottom(sourceYBottom);

          showMarker(topMarker, topX, topYTop);
          showMarker(bottomMarker, sourceX, sourceYTop);

          pickText =
`Selected box: Hilbert display

top x          = ${topX}
top y_top      = ${topYTop}
top y_bottom   = 255 − ${topYTop} = ${topYBottom}

raw Hilbert xy = (${rawHx}, ${rawHy})
d = H⁻¹(raw xy)
  = ${d}

source x       = d mod 256 = ${sourceX}
source y_top   = floor(d/256) = ${sourceYTop}
source y_bottom= 255 − ${sourceYTop} = ${sourceYBottom}

color = ${isWhite ? "WHITE" : "BLACK"}
because y_bottom ${sourceYBottom} ${isWhite ? "<" : "≥"} h ${currentHeight}`;
        }

        setText(hud.pick, pickText);
        setText(hud.selectedColor, isWhite ? "WHITE" : "BLACK");
        hud.swatch.style.background = isWhite ? "#fff" : "#000";
      }

      function updateHUD(now) {
        const percent = (currentHeight / N) * 100;
        const whitePixels = currentHeight * N;

        let modeText = "Auto sine";
        if (dragMode === "bottom") modeText = "Manual: dragging Raster";
        else if (dragMode === "top") modeText = "Manual: scrubbing Hilbert";
        else if (manual) modeText = "Manual paused";

        setText(hud.mode, modeText);

        setText(
          motionButton,
          manual ? "Resume animation" : "Pause animation"
        );

        motionButton.setAttribute(
          "aria-pressed",
          String(!manual)
        );

        bottomSlot.setAttribute(
          "aria-valuenow",
          String(currentHeight)
        );

        bottomSlot.setAttribute(
          "aria-valuetext",
          `${currentHeight} of ${N} pixels, ${percent.toFixed(1)} percent`
        );

        setText(
          hud.height,
          `${currentHeight} / ${N} px (${percent.toFixed(1)}%)`
        );
        setText(
          hud.white,
          `${currentHeight} · 256 = ${whitePixels} px`
        );

        const barWidth = percent.toFixed(2) + "%";
        if (hud.bar.style.width !== barWidth) {
          hud.bar.style.width = barWidth;
        }

        if (manual) {
          setText(
            hud.anim,
`Manual control:

h = round(clamp(pointer, 0, 256))
  = ${currentHeight} px`
          );
        } else {
          const phase = ((autoPhase(now) % TAU) + TAU) % TAU;
          const sinValue = Math.sin(phase);

          setText(
            hud.anim,
`Automatic sine wave:

h(t) = round(128 + 128·sin(θ))

θ = 2π·(t − t₀) / 4200ms
θ = ${phase.toFixed(3)} rad
sin(θ) = ${sinValue.toFixed(3)}

h(t) = ${currentHeight} px`
          );
        }

        updateMarkersAndPickHUD();
      }

      function frame(now) {
        fitCanvasToStage();

        if (!manual) {
          currentHeight = autoHeight(now);
        }

        const blockHeight = currentHeight;

        // 1. Render exact 256×256 raster source into a texture.
        gl.bindFramebuffer(gl.FRAMEBUFFER, sourceFbo);
        gl.viewport(0, 0, N, N);
        gl.useProgram(sourceProgram);
        gl.uniform1i(sourceHeightLoc, blockHeight);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        // 2. Draw both visible views from that same source texture.
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, sourceTex);

        // Bottom: original raster order.
        const bottomVp = viewportFor(bottomSlot);
        gl.viewport(bottomVp.x, bottomVp.y, N, N);
        gl.useProgram(rasterProgram);
        gl.uniform2i(rasterOriginLoc, bottomVp.x, bottomVp.y);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        // Top: same pixels reordered through the Hilbert lookup texture.
        const topVp = viewportFor(topSlot);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, hilbertMapTex);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, sourceTex);

        gl.viewport(topVp.x, topVp.y, N, N);
        gl.useProgram(hilbertProgram);
        gl.uniform2i(hilbertOriginLoc, topVp.x, topVp.y);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        // HUD updates are DOM-only and do not affect the pixel pipeline.
        updateHUD(now);

        requestAnimationFrame(frame);
      }

      requestAnimationFrame(frame);
    })();
