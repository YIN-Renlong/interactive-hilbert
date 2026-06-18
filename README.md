# Interactive Hilbert Curve & Math HUD

A museum-quality, fully GPU-accelerated interactive visualization of space-filling curves, built with raw WebGL2.

## 🌟 Live Demo
[Click here to view the interactive demo](https://YIN-Renlong.github.io/interactive-hilbert/)

## 🧮 The Mathematics
This project visualizes the exact 1-to-1 mapping of a 1D pixel sequence (Raster order) onto a 2D space-filling fractal (Hilbert Curve). 

Instead of a static animation, this engine features a **two-way mathematical binding**:
1. **Forward Mapping:** A 1D sequence of pixels is mapped into a 2D Hilbert space.
2. **Inverse Mapping ($H^{-1}$):** Dragging your cursor across the 2D fractal mathematically decodes the fractal coordinates back into the exact 1D distance index ($d$) in real-time.

## 🚀 Technical Masterclass
- **Raw WebGL2 Architecture:** Drops HTML Canvas 2D entirely. Operations are executed natively on the GPU.
- **Lookup Texture (LUT) Routing:** GPU fragment shaders use a pre-calculated Hilbert Texture Map to route pixels flawlessly without expensive `for` loops.
- **DOM-Thrashing Prevention:** The React-style `setText()` virtual-diffing algorithm ensures the HTML Math HUD updates at 60 FPS without bottlenecking the WebGL render loop.
- **Inverse Trigonometry Resumption:** When interrupting the auto-animation, the engine calculates the ArcSine (`Math.asin`) of the current height to mathematically rewind the internal clock, ensuring seamless physics resumption.

## 🛠️ Usage
No build step is required. 
- **Auto Mode:** Press `Spacebar` or double-click to watch the sine-wave animation.
- **Manual Mode:** Click and drag either the Raster box or the Hilbert box to scrub the mathematical timeline in real-time.

## 📚 Credits
Built using pure WebGL2 and JavaScript.
