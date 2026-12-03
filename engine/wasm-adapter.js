/**
 * Optional Emscripten bridge. The JS engine remains fully usable if the
 * generated WASM bundle has not been built or is unavailable.
 */
export async function loadDspWasm() {
  const { default: createModule } = await import("../studio/engine/faradacity-dsp.js");
  const module = await createModule();
  function withSamples(samples, callback) {
    const pointer = module._malloc(samples.length * Float32Array.BYTES_PER_ELEMENT);
    if (!pointer) throw new Error("No se pudo reservar memoria para DSP.");
    const start = pointer >>> 2;
    try {
      module.HEAPF32.set(samples, start);
      const result = callback(pointer, samples.length);
      samples.set(module.HEAPF32.subarray(start, start + samples.length));
      return result;
    } finally {
      module._free(pointer);
    }
  }
  return {
    gain: (samples, amount) => withSamples(samples, (ptr, length) => module._fd_gain(ptr, length, amount)),
    peak: samples => withSamples(samples, (ptr, length) => module._fd_peak(ptr, length)),
    normalize: (samples, target = .95) => withSamples(samples, (ptr, length) => module._fd_normalize(ptr, length, target)),
    fade: (samples, fadeIn) => withSamples(samples, (ptr, length) => module._fd_fade(ptr, length, fadeIn ? 1 : 0))
  };
}
