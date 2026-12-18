// DirectCut Declarative FX Package: directcut.cyber-bloom
// Uniform slot contract: p0.x = threshold, p0.y = radius, p0.z = tint_mix

struct FxPkgUniforms {
    resolution : vec2<f32>,
    time : f32,
    intensity : f32,
    p0 : vec4<f32>,
    p1 : vec4<f32>,
    p2 : vec4<f32>,
    p3 : vec4<f32>,
};

@group(0) @binding(0) var src_tex : texture_2d<f32>;
@group(0) @binding(1) var src_samp : sampler;
@group(0) @binding(2) var<uniform> u : FxPkgUniforms;

struct VsOut {
    @builtin(position) pos : vec4<f32>,
    @location(0) uv : vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid : u32) -> VsOut {
    var positions = array<vec2<f32>, 3>(
        vec2<f32>(-1.0, -1.0),
        vec2<f32>( 3.0, -1.0),
        vec2<f32>(-1.0,  3.0),
    );
    let p = positions[vid];
    var vout : VsOut;
    vout.pos = vec4<f32>(p, 0.0, 1.0);
    vout.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
    return vout;
}

fn luma709(c : vec3<f32>) -> f32 {
    return dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
}

fn sample_bright(uv : vec2<f32>, threshold : f32) -> vec3<f32> {
    let c = textureSampleLevel(src_tex, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
    let l = luma709(c);
    let knee = 0.14;
    let soft = clamp((l - threshold + knee) / max(2.0 * knee, 1e-4), 0.0, 1.0);
    let contrib = max(l - threshold, 0.0) + soft * soft * knee * 0.5;
    return c * (contrib / max(l, 1e-4));
}

@fragment
fn fs_main(@location(0) uv : vec2<f32>) -> @location(0) vec4<f32> {
    let orig = textureSampleLevel(src_tex, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
    let k = clamp(u.intensity, 0.0, 1.0);
    if (k <= 0.0001) {
        return orig;
    }

    let threshold = clamp(u.p0.x, 0.1, 0.95);
    let radius_px = clamp(u.p0.y, 2.0, 48.0);
    let tint_mix = clamp(u.p0.z, 0.0, 1.0);

    let res = max(u.resolution, vec2<f32>(64.0, 64.0));
    let step_uv = vec2<f32>(radius_px, radius_px) / res;
    let diag = step_uv * 0.70710678;

    // 13-tap dual-ring bloom filter
    var bloom = sample_bright(uv, threshold) * 0.22;
    bloom += sample_bright(uv + vec2<f32>(step_uv.x * 0.5, 0.0), threshold) * 0.10;
    bloom += sample_bright(uv - vec2<f32>(step_uv.x * 0.5, 0.0), threshold) * 0.10;
    bloom += sample_bright(uv + vec2<f32>(0.0, step_uv.y * 0.5), threshold) * 0.10;
    bloom += sample_bright(uv - vec2<f32>(0.0, step_uv.y * 0.5), threshold) * 0.10;
    bloom += sample_bright(uv + vec2<f32>(step_uv.x, 0.0), threshold) * 0.05;
    bloom += sample_bright(uv - vec2<f32>(step_uv.x, 0.0), threshold) * 0.05;
    bloom += sample_bright(uv + vec2<f32>(0.0, step_uv.y), threshold) * 0.05;
    bloom += sample_bright(uv - vec2<f32>(0.0, step_uv.y), threshold) * 0.05;
    bloom += sample_bright(uv + vec2<f32>( diag.x,  diag.y), threshold) * 0.045;
    bloom += sample_bright(uv + vec2<f32>(-diag.x,  diag.y), threshold) * 0.045;
    bloom += sample_bright(uv + vec2<f32>( diag.x, -diag.y), threshold) * 0.045;
    bloom += sample_bright(uv + vec2<f32>(-diag.x, -diag.y), threshold) * 0.045;

    // Dual-tone cyberpunk neon palette (cyan shadows/left -> magenta highlights/right)
    let pulse = 0.5 + 0.5 * sin(u.time * 1.6 + uv.x * 3.14159265);
    let neon_tint = mix(vec3<f32>(0.10, 0.92, 1.00), vec3<f32>(1.00, 0.16, 0.72), pulse);
    let tinted_bloom = mix(bloom, bloom * neon_tint * 1.45, tint_mix);

    // Subtle cyberpunk grade lift on base image so midtones also respond crisply
    let l = luma709(orig.rgb);
    let shadow_cool = vec3<f32>(0.03, 0.08, 0.14) * (1.0 - l) * tint_mix;
    let hi_mag = vec3<f32>(0.12, 0.02, 0.10) * l * tint_mix;
    let base_graded = clamp(orig.rgb * (1.0 + 0.08 * tint_mix) + shadow_cool + hi_mag, vec3<f32>(0.0), vec3<f32>(1.0));

    // Screen-style highlight blend to prevent harsh clipping
    let bloom_gain = clamp(tinted_bloom * 1.85, vec3<f32>(0.0), vec3<f32>(1.0));
    let screened = vec3<f32>(1.0) - (vec3<f32>(1.0) - base_graded) * (vec3<f32>(1.0) - bloom_gain);
    let out_rgb = mix(orig.rgb, screened, k);
    return vec4<f32>(clamp(out_rgb, vec3<f32>(0.0), vec3<f32>(1.0)), orig.a);
}
