// DirectCut Declarative Dual-Texture Transition Package: directcut.trans-glitch-slice
// Uniform slot contract: p0.x = slices, p0.y = jitter, p0.z = rgb_split

struct TransitionPkgUniforms {
    resolution : vec2<f32>,
    progress   : f32,
    time       : f32,
    p0         : vec4<f32>,
    p1         : vec4<f32>,
    p2         : vec4<f32>,
    p3         : vec4<f32>,
};

@group(0) @binding(0) var tex_a : texture_2d<f32>;
@group(0) @binding(1) var tex_b : texture_2d<f32>;
@group(0) @binding(2) var src_samp : sampler;
@group(0) @binding(3) var<uniform> u : TransitionPkgUniforms;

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

fn hash11(p : f32) -> f32 {
    let x = fract(p * 0.1031);
    let y = x * (x + 33.33);
    return fract(y * (y + x));
}

fn sample_a(uv : vec2<f32>) -> vec4<f32> {
    return textureSampleLevel(tex_a, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
}

fn sample_b(uv : vec2<f32>) -> vec4<f32> {
    return textureSampleLevel(tex_b, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
}

@fragment
fn fs_main(@location(0) uv : vec2<f32>) -> @location(0) vec4<f32> {
    if (u.progress <= 0.0001) {
        return textureSampleLevel(tex_a, src_samp, uv, 0.0);
    }
    if (u.progress >= 0.9999) {
        return textureSampleLevel(tex_b, src_samp, uv, 0.0);
    }

    let t = clamp(u.progress, 0.0, 1.0);
    let slices = clamp(u.p0.x, 4.0, 32.0);
    let jitter = clamp(u.p0.y, 0.0, 1.0);
    let rgb_split = clamp(u.p0.z, 0.0, 1.0);

    // Smooth bell envelope: 0 at t=0 and t=1, peak 1 at t=0.5
    let env = sin(t * 3.14159265);
    let peak = pow(env, 0.85);

    // Quantized temporal tick for crisp digital glitch stepping
    let tick = floor(u.time * 18.0 + t * 12.0);
    let band_idx = floor(uv.y * slices);
    let fine_idx = floor(uv.y * (slices * 3.0));

    let h_dir = hash11(band_idx * 17.31 + tick * 3.73) * 2.0 - 1.0;
    let h_order = hash11(band_idx * 41.17 + 5.13);
    let h_fine = hash11(fine_idx * 29.71 + tick * 7.19) * 2.0 - 1.0;
    let h_burst = step(0.45, hash11(band_idx * 13.37 + tick * 5.41));

    // Staggered per-slice A -> B cutover guaranteed 0 at t=0 and 1 at t=1
    let spread = 0.44 * env;
    let band_edge = clamp((t - (h_order - 0.5) * spread), 0.0, 1.0);
    let band_mix = smoothstep(0.18, 0.82, band_edge);

    // Opposing directional slide on outgoing A and incoming B
    let macro_disp = h_dir * jitter * 0.14 * peak * (0.45 + 0.55 * h_burst);
    let micro_disp = h_fine * jitter * 0.025 * peak * peak;
    let disp_a = vec2<f32>((macro_disp + micro_disp) * (0.35 + 0.65 * t), 0.0);
    let disp_b = vec2<f32>(-(macro_disp + micro_disp) * (0.35 + 0.65 * (1.0 - t)), 0.0);

    let uv_a = uv + disp_a;
    let uv_b = uv + disp_b;

    // Chromatic RGB split proportional to envelope and slice displacement
    let chroma_dx = rgb_split * 0.026 * peak * (0.5 + 0.5 * abs(h_dir));
    let chroma_off = vec2<f32>(chroma_dx, 0.0);

    let a_r = sample_a(uv_a + chroma_off).r;
    let a_g_full = sample_a(uv_a);
    let a_b = sample_a(uv_a - chroma_off).b;
    let col_a = vec4<f32>(a_r, a_g_full.g, a_b, a_g_full.a);

    let b_r = sample_b(uv_b + chroma_off).r;
    let b_g_full = sample_b(uv_b);
    let b_b = sample_b(uv_b - chroma_off).b;
    let col_b = vec4<f32>(b_r, b_g_full.g, b_b, b_g_full.a);

    var col = mix(col_a, col_b, band_mix);

    // Subtle scanline digital flash accent along active transition seams
    let seam = 4.0 * band_mix * (1.0 - band_mix);
    let scan = 0.5 + 0.5 * sin(uv.y * max(u.resolution.y, 64.0) * 1.5707963);
    let accent = vec3<f32>(0.10, 0.24, 0.30) * seam * peak * rgb_split * (0.6 + 0.4 * scan) * h_burst;
    col = vec4<f32>(clamp(col.rgb + accent, vec3<f32>(0.0), vec3<f32>(1.0)), clamp(col.a, 0.0, 1.0));
    return col;
}
