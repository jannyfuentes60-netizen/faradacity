// Faradacity DSP bridge — first WebAssembly compilation target.
// This is a small integration seam, not yet the upstream Audacity engine.
// Upstream Audacity components will be ported behind this stable C ABI.
#include <algorithm>
#include <cmath>
#include <cstddef>

#if defined(__EMSCRIPTEN__)
#define FD_EXPORT extern "C" __attribute__((used))
#else
#define FD_EXPORT extern "C"
#endif

FD_EXPORT void fd_gain(float* samples, int count, float gain) {
    if (!samples || count <= 0) return;
    for (int i = 0; i < count; ++i) samples[i] *= gain;
}

FD_EXPORT float fd_peak(const float* samples, int count) {
    if (!samples || count <= 0) return 0.0f;
    float peak = 0.0f;
    for (int i = 0; i < count; ++i) peak = std::max(peak, std::fabs(samples[i]));
    return peak;
}

FD_EXPORT float fd_normalize(float* samples, int count, float target) {
    if (!samples || count <= 0) return 0.0f;
    const float peak = fd_peak(samples, count);
    if (peak <= 0.0f) return 1.0f;
    const float gain = std::max(0.0f, std::min(1.0f, target)) / peak;
    fd_gain(samples, count, gain);
    return gain;
}

FD_EXPORT void fd_fade(float* samples, int count, int fade_in) {
    if (!samples || count <= 0) return;
    const float denominator = count > 1 ? static_cast<float>(count - 1) : 1.0f;
    for (int i = 0; i < count; ++i) {
        const float position = static_cast<float>(i) / denominator;
        const float envelope = fade_in ? position : 1.0f - position;
        samples[i] *= envelope;
    }
}
