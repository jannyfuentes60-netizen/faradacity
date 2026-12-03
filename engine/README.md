# Faradacity Audio Engine

Faradacity is being built as a browser editor with a separately versioned audio engine.

## Current foundation

- `audio-engine.js`: working browser-side multitrack foundation using Web Audio API. It decodes local audio, creates tracks, generates waveform peaks, plays/mixes tracks, supports selections, cut/copy/paste, trim, gain, normalize, fades, undo and WAV export.
- `wasm/dsp.cpp`: first C++ DSP bridge target. It is deliberately small so the browser/WASM boundary can be tested before bringing in larger upstream libraries.
- `wasm/build.sh`: Emscripten build command. Run it in an environment with the Emscripten SDK installed.

## Audacity port plan

The browser engine is not yet the upstream Audacity engine. The next porting stages are:

1. Pin a specific Audacity source revision and preserve its license and third-party notices.
2. Isolate portable audio-processing components from desktop-only UI and OS integration.
3. Evaluate and port the compatible processing libraries (for example Nyquist effects, resampling and codec components) to WebAssembly.
4. Replace desktop audio-device I/O with a browser audio adapter based on Web Audio / AudioWorklet.
5. Route the editor's operations through the WASM modules, retaining a JavaScript fallback for unsupported browsers.

Audacity's current repository describes the application as primarily C++ and documents a substantial dependency/build setup. Its source is GPL-licensed; derivative distributions must preserve the applicable license obligations. See the upstream [Audacity repository](https://github.com/audacity/audacity), [build instructions](https://github.com/audacity/audacity/blob/master/BUILDING.md) and [license notes](https://manual.audacityteam.org/man/license.html).

## Important

Do not label this foundation as a completed Audacity port. The current JS engine is the browser runtime foundation; the C++ bridge is the first WASM seam. Upstream Audacity code has not been compiled into the site yet.
