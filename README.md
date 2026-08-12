# Interactive Hilbert Curve Explorer

A dependency-free WebGL2 visualization of the exact discrete correspondence between a one-dimensional raster sequence and a two-dimensional Hilbert ordering.

## Live demo

[Open the interactive visualization](https://yin-renlong.github.io/interactive-hilbert/)

## What the project demonstrates

The visualization contains a `256 × 256` grid:

    N = 256 = 2⁸
    N² = 65,536 pixels

The same source pixels are displayed in two ways:

1. In ordinary raster order.
2. Reordered according to a finite Hilbert mapping.

Hovering either display reveals the exact forward or inverse correspondence between one raster index and one Hilbert position.

## Mathematical scope

For the finite grid, define:

    D = {0, 1, …, N² − 1}
    G = {0, 1, …, N − 1}²

The discrete mapping used by this program is:

    H_N : D → G

For this finite grid, `H_N` is bijective: every raster index corresponds to exactly one grid coordinate, and every grid coordinate corresponds to exactly one raster index.

This finite bijection should not be confused with the continuous Hilbert space-filling curve obtained as a mathematical limit. The continuous curve is a different object and is not a bijection between an interval and a square.

## Raster indexing

For a raster index `d`:

    x = d mod N
    y_top = floor(d / N)
    y_bottom = N − 1 − y_top

A source pixel is white when:

    y_bottom < h

where `h` is the current block height between `0` and `256`.

## Display orientation

The program applies a horizontal reflection to the standard discrete Hilbert orientation:

    x_display = N − 1 − H_x(d)
    y_display_from_bottom = H_y(d)

The reflection affects only the visual orientation. It does not change the bijective relationship.

## Automatic animation

The block height is animated with:

    h(t) = round(128 · (1 + sin(2π(t − t₀) / T)))

where:

    T = 4200 ms

When automatic animation resumes after manual interaction, the program selects the inverse-sine branch that matches the previous direction. This prevents a visible position jump and avoids unexpectedly reversing the motion.

## Rendering architecture

### Hilbert lookup texture

The discrete Hilbert mapping is calculated once on the CPU during initialization.

The raster source coordinates are stored in an unsigned-integer `RGBA8UI` lookup texture. The Hilbert fragment shader retrieves the source coordinate with `texelFetch`, giving constant-time lookup for every displayed pixel.

### Shared framebuffer source

The white-and-black raster source is rendered into an off-screen framebuffer.

Both visible displays sample that same source texture:

- the Raster display reads it directly;
- the Hilbert display reads it through the lookup texture.

This guarantees that both views represent the same source data.

### One WebGL2 context

The page uses one WebGL2 canvas rather than creating separate contexts for the two displays.

`gl.viewport` positions the WebGL output underneath the corresponding DOM interaction areas.

### HUD updates

The Math HUD uses conditional text updates. DOM text is changed only when its displayed value differs from the previous value, reducing unnecessary layout work.

The animation targets the browser refresh cycle through `requestAnimationFrame`. It does not claim a universally fixed frame rate because actual performance depends on the browser, device, display, and current workload.

## Controls

| Input | Action |
|---|---|
| Drag vertically over the Raster display | Set the block height |
| Drag over the Hilbert display | Select a Hilbert position and set the corresponding Raster threshold |
| Hover either display | Inspect one exact pixel mapping |
| Double-click either display | Resume automatic animation |
| `Space` | Pause or resume automatic animation |
| `A` | Resume automatic animation |
| Arrow keys on the focused Raster display | Adjust height by one pixel |
| Page Up or Page Down on the focused Raster display | Adjust height by sixteen pixels |
| Home or End on the focused Raster display | Set the minimum or maximum height |

If the operating system requests reduced motion, the visualization initially opens in manual paused mode. Automatic movement can still be started explicitly.

## Project structure

    interactive-hilbert/
    ├── index.html
    ├── README.md
    ├── .gitignore
    ├── .nojekyll
    └── assets/
        ├── css/
        │   └── styles.css
        └── js/
            └── main.js

## Local preview

No build step or package installation is required.

Run:

    cd /path/to/interactive-hilbert
    python3 -m http.server 8000

Then open:

    http://localhost:8000

## Browser requirements

A current browser with WebGL2 support is required.

The interface supports mouse, touch, and keyboard input.

## Acknowledgements

- David Hilbert’s 1891 construction provides the mathematical foundation.
- Shader and rendering practices were informed by the educational work of Inigo Quilez.
