// DirectCut Declarative FX Package: directcut.crt-phosphor
// Uniform slot contract: p0.x = scanlines, p0.y = curvature, p0.z = glow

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

fn sample_clamped(uv : vec2<f32>) -> vec4<f32> {
    return textureSampleLevel(src_tex, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
}

@fragment
fn fs_main(@location(0) uv : vec2<f32>) -> @location(0) vec4<f32> {
    let orig = sample_clamped(uv);
    let k = clamp(u.intensity, 0.0, 1.0);
    if (k <= 0.0001) {
        return orig;
    }

    let scanlines = clamp(u.p0.x, 80.0, 720.0);
    let curvature = clamp(u.p0.y, 0.0, 0.6);
    let glow_amt = clamp(u.p0.z, 0.0, 1.0);

    let res = max(u.resolution, vec2<f32>(64.0, 64.0));
    let texel = vec2<f32>(1.0, 1.0) / res;

    // Subtle CRT barrel warp
    let centered = uv * 2.0 - vec2<f32>(1.0, 1.0);
    let r2 = dot(centered, centered);
    let warp_k = curvature * k;
    let warped = centered * (1.0 + warp_k * r2 * 0.45) / (1.0 + warp_k * 0.22) * 0.5 + vec2<f32>(0.5, 0.5);

    if (warped.x < 0.0 || warped.x > 1.0 || warped.y < 0.0 || warped.y > 1.0) {
        return vec4<f32>(mix(orig.rgb, vec3<f32>(0.01, 0.015, 0.02), k), orig.a);
    }

    // Subtle RGB phosphor convergence shift
    let conv = texel.x * (1.2 + 2.0 * k);
    let c_r = sample_clamped(warped + vec2<f32>(conv, 0.0)).r;
    let c_g = sample_clamped(warped).g;
    let c_b = sample_clamped(warped - vec2<f32>(conv, 0.0)).b;
    var rgb = vec3<f32>(c_r, c_g, c_b);

    // Phosphor bloom / halation tap
    if (glow_amt > 0.001) {
        let g_off = texel * (2.5 + 3.5 * glow_amt);
        let blur = (
            sample_clamped(warped + vec2<f32>(g_off.x, 0.0)).rgb +
            sample_clamped(warped - vec2<f32>(g_off.x, 0.0)).rgb +
            sample_clamped(warped + vec2<f32>(0.0, g_off.y)).rgb +
            sample_clamped(warped - vec2<f32>(0.0, g_off.y)).rgb
        ) * 0.25;
        rgb = rgb + blur * (glow_amt * 0.42);
    }

    // Horizontal scanlines with subtle temporal flicker
    let flicker = 1.0 + 0.018 * sin(u.time * 58.0);
    let scan_phase = warped.y * scanlines * 6.2831853;
    let scan_wave = 0.5 + 0.5 * sin(scan_phase);
    let scan_mask = mix(0.58, 1.08, scan_wave);

    // RGB aperture grille phosphor triad mask
    let sub_col = floor(warped.x * res.x) - 3.0 * floor(floor(warped.x * res.x) / 3.0);
    var triad = vec3<f32>(0.88, 0.88, 1.18);
    if (sub_col < 0.5) {
        triad = vec3<f32>(1.18, 0.88, 0.88);
    } else if (sub_col < 1.5) {
        triad = vec3<f32>(0.88, 1.18, 0.88);
    }
    let grille = mix(vec3<f32>(1.0), triad, 0.38);

    // CRT edge vignette
    let vig = clamp(1.0 - r2 * (0.22 + 0.18 * curvature), 0.35, 1.0);
    let crt_rgb = clamp(rgb * grille * scan_mask * vig * flicker, vec3<f32>(0.0), vec3<f32>(1.0));
    let out_rgb = mix(orig.rgb, crt_rgb, k);
    return vec4<f32>(clamp(out_rgb, vec3<f32>(0.0), vec3<f32>(1.0)), orig.a);
}
