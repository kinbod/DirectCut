// DirectCut Declarative FX Package: directcut.film-halation-pro
// Uniform slot contract: p0.x = threshold, p0.y = spread, p0.z = red_warmth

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

fn sample_halo_energy(uv : vec2<f32>, threshold : f32) -> f32 {
    let c = textureSampleLevel(src_tex, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
    // Film base reflection is driven strongest by luminance & red channel energy
    let energy = max(luma709(c), c.r * 0.92);
    let knee = 0.12;
    let soft = clamp((energy - threshold + knee) / max(2.0 * knee, 1e-4), 0.0, 1.0);
    return max(energy - threshold, 0.0) + soft * soft * knee * 0.45;
}

@fragment
fn fs_main(@location(0) uv : vec2<f32>) -> @location(0) vec4<f32> {
    let orig = textureSampleLevel(src_tex, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
    let k = clamp(u.intensity, 0.0, 1.0);
    if (k <= 0.0001) {
        return orig;
    }

    let threshold = clamp(u.p0.x, 0.15, 0.95);
    let spread_px = clamp(u.p0.y, 4.0, 64.0);
    let red_warmth = clamp(u.p0.z, 0.0, 1.0);

    let res = max(u.resolution, vec2<f32>(64.0, 64.0));
    let r_tight = vec2<f32>(spread_px * 0.42, spread_px * 0.42) / res;
    let r_wide = vec2<f32>(spread_px, spread_px) / res;
    let r_diag = r_wide * 0.70710678;

    // Dual-scale 13-tap halation scatter kernel
    var h = sample_halo_energy(uv, threshold) * 0.20;
    h += sample_halo_energy(uv + vec2<f32>( r_tight.x, 0.0), threshold) * 0.10;
    h += sample_halo_energy(uv + vec2<f32>(-r_tight.x, 0.0), threshold) * 0.10;
    h += sample_halo_energy(uv + vec2<f32>(0.0,  r_tight.y), threshold) * 0.10;
    h += sample_halo_energy(uv + vec2<f32>(0.0, -r_tight.y), threshold) * 0.10;
    h += sample_halo_energy(uv + vec2<f32>( r_wide.x, 0.0), threshold) * 0.05;
    h += sample_halo_energy(uv + vec2<f32>(-r_wide.x, 0.0), threshold) * 0.05;
    h += sample_halo_energy(uv + vec2<f32>(0.0,  r_wide.y), threshold) * 0.05;
    h += sample_halo_energy(uv + vec2<f32>(0.0, -r_wide.y), threshold) * 0.05;
    h += sample_halo_energy(uv + vec2<f32>( r_diag.x,  r_diag.y), threshold) * 0.05;
    h += sample_halo_energy(uv + vec2<f32>(-r_diag.x,  r_diag.y), threshold) * 0.05;
    h += sample_halo_energy(uv + vec2<f32>( r_diag.x, -r_diag.y), threshold) * 0.05;
    h += sample_halo_energy(uv + vec2<f32>(-r_diag.x, -r_diag.y), threshold) * 0.05;

    // Spectral scatter tint: warm amber-orange -> deep crimson red
    let amber = vec3<f32>(1.00, 0.44, 0.12);
    let crimson = vec3<f32>(1.00, 0.18, 0.05);
    let scatter_col = mix(amber, crimson, red_warmth);
    let halo = scatter_col * (h * 2.15);

    // Organic 35mm film toe warmth lift
    let toe = vec3<f32>(0.032, 0.016, 0.008) * (0.4 + 0.6 * red_warmth);
    let combined = orig.rgb * (1.0 - 0.03 * k) + toe + halo;
    // Soft filmic highlight rolloff above 0.92
    let rolled = combined / (vec3<f32>(1.0) + max(combined - vec3<f32>(0.92), vec3<f32>(0.0)) * 0.65);

    let out_rgb = mix(orig.rgb, clamp(rolled, vec3<f32>(0.0), vec3<f32>(1.0)), k);
    return vec4<f32>(clamp(out_rgb, vec3<f32>(0.0), vec3<f32>(1.0)), orig.a);
}
