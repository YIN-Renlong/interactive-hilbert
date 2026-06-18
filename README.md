# Interactive Hilbert Curve Visualization

A hardware-accelerated interactive visualization demonstrating the bijective mapping between a 1D sequence (raster order) and a 2D space-filling Hilbert curve.

## 🔗 Live Demo
[View the interactive visualization](https://YIN-Renlong.github.io/interactive-hilbert/)

## 🧮 Mathematical Foundations

The core of this project relies on a space-filling curve formulated by David Hilbert in 1891. It provides a continuous fractal mapping that preserves local spatial locality.

Given a 2D grid of size $N \times N$ where $N = 2^k$ (in this project, $N = 256, k = 8$), the total number of pixels is $N^2 = 65,536$.

**Forward Mapping:** 
The function $H$ maps a 1D index $d$ to a 2D coordinate $(x, y)$:
```math
H: [0, N^2 - 1] \rightarrow [0, N - 1] \times [0, N - 1]
```
```math
H(d) = (x, y)
```

**Inverse Mapping:**
The visualization also computes the inverse function in real-time based on pointer coordinates, determining the original 1D index from a 2D position:
```math
H^{-1}(x, y) = d
```

**Phase Synchronization:**
During autonomous animation, the height $h$ of the raster block is governed by a sinusoidal function of time $t$:
```math
h(t) = \lfloor 128 + 128 \cdot \sin\left(\frac{2\pi(t - t_0)}{T}\right) \rfloor
```
When transitioning from manual manipulation back to autonomous animation, the phase $t_0$ is recalculated using the arcsine of the current normalized height. This ensures $\mathcal{C}^0$ continuity (no positional jumping) upon resumption.

## ⚙️ Technical Architecture

This project is built using raw WebGL2, bypassing the standard HTML5 Canvas 2D API to ensure strict 60 FPS performance and zero CPU-to-GPU data transfer during the render loop.

- **Texture Lookup Table (LUT):** GPUs are inefficient at executing recursive fractal loops per-pixel. To resolve this, the $H(d)$ mapping is pre-calculated once on the CPU during initialization. The resulting coordinates are packed into an `RGBA8UI` (unsigned integer) 2D texture. The fragment shader utilizes `texelFetch` to execute $O(1)$ coordinate routing entirely in VRAM.
- **Framebuffer Objects (FBO):** The base geometry (the rising raster block) is rendered into an off-screen FBO. The Hilbert viewport then samples this FBO via the LUT, guaranteeing that both viewports display mathematically identical source data without redundant calculations.
- **Single Viewport Multiplexing:** Instead of instantiating multiple WebGL contexts (which incurs severe browser overhead), a single full-screen WebGL canvas is utilized. `gl.viewport` and `gl.scissor` boundaries are updated dynamically based on the bounding boxes of invisible DOM placeholder elements.
- **DOM Diffing:** The Heads-Up Display (HUD) updates at 60Hz during interaction. To prevent layout thrashing, text updates are gated behind a conditional strict-equality check against `element.textContent`, mimicking the behavior of a virtual DOM.

## 🛠️ Usage

No build step or dependencies are required.
- **Autonomous Mode:** Press `Spacebar` or double-click the canvas to resume the procedural sine-wave animation.
- **Manual Mode:** Click and drag vertically on the Raster viewport to adjust the boundary constraint. Hover or scrub over the Hilbert viewport to trigger the $H^{-1}$ inverse mapping inspector.

## 📜 Acknowledgements

- Foundational knowledge, shader architecture techniques, and rendering paradigms inspired by the work of **Inigo Quilez**.
