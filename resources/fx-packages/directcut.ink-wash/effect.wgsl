// DirectCut Declarative FX Package: directcut.ink-wash
// Uniform slot contract: p0.x = edge_strength, p0.y = paper_warmth, p0.z = wash_softness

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

fn hash12(p : vec2<f32>) -> f32 {
    var p3 = fract(vec3<f32>(p.x, p.y, p.x) * 0.1031);
    p3 += vec3<f32>(dot(p3, p3.yzx + vec3<f32>(33.33)));
    return fract((p3.x + p3.y) * p3.z);
}

fn sample_luma(uv : vec2<f32>) -> f32 {
    let c = textureSampleLevel(src_tex, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
    return luma709(c);
}

@fragment
fn fs_main(@location(0) uv : vec2<f32>) -> @location(0) vec4<f32> {
    let orig = textureSampleLevel(src_tex, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
    let k = clamp(u.intensity, 0.0, 1.0);
    if (k <= 0.0001) {
        return orig;
    }

    let edge_strength = clamp(u.p0.x, 0.0, 3.0);
    let paper_warmth = clamp(u.p0.y, 0.0, 1.0);
    let wash_softness = clamp(u.p0.z, 0.0, 1.0);

    let res = max(u.resolution, vec2<f32>(64.0, 64.0));
    let tx = (1.0 + wash_softness * 1.6) / res.x;
    let ty = (1.0 + wash_softness * 1.6) / res.y;

    // 3x3 Sobel neighborhood
    let tl = sample_luma(uv + vec2<f32>(-tx, -ty));
    let tc = sample_luma(uv + vec2<f32>(0.0, -ty));
    let tr = sample_luma(uv + vec2<f32>( tx, -ty));
    let ml = sample_luma(uv + vec2<f32>(-tx, 0.0));
    let mc = luma709(orig.rgb);
    let mr = sample_luma(uv + vec2<f32>( tx, 0.0));
    let bl = sample_luma(uv + vec2<f32>(-tx,  ty));
    let bc = sample_luma(uv + vec2<f32>(0.0,  ty));
    let br = sample_luma(uv + vec2<f32>( tx,  ty));

    let gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
    let gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
    let grad = sqrt(gx * gx + gy * gy);
    let ink_edge = clamp(smoothstep(0.08, 0.55, grad * edge_strength), 0.0, 1.0);

    // Soft ink wash diffusion average
    let avg_luma = (tl + tc + tr + ml + mc * 2.0 + mr + bl + bc + br) * 0.1;
    let wash_luma = mix(mc, avg_luma, 0.35 + 0.55 * wash_softness);
    // Expressive sumi-e tonal curve
    let tonal = smoothstep(0.06, 0.92, wash_luma);

    // Procedural rice paper grain (coarse + fine fiber)
    let coarse_grain = hash12(floor(uv * res * 0.25)) - 0.5;
    let fine_grain = hash12(floor(uv * res * 0.75) + vec2<f32>(17.3, 9.1)) - 0.5;
    let paper_tex = 1.0 + (coarse_grain * 0.06 + fine_grain * 0.04);

    let cool_paper = vec3<f32>(0.93, 0.93, 0.91);
    let warm_paper = vec3<f32>(0.94, 0.89, 0.77);
    let paper_col = mix(cool_paper, warm_paper, paper_warmth) * paper_tex;
    let ink_col = vec3<f32>(0.09, 0.10, 0.11);

    // Blend subtle mineral pigment tint with ink wash base
    let wash_base = mix(ink_col, paper_col, tonal);
    let pigment = mix(wash_base, wash_base * (0.65 + 0.35 * orig.rgb), 0.22 * (1.0 - wash_softness * 0.5));
    let with_strokes = mix(pigment, ink_col * 0.75, ink_edge * 0.88);

    let out_rgb = mix(orig.rgb, with_strokes, k);
    return vec4<f32>(clamp(out_rgb, vec3<f32>(0.0), vec3<f32>(1.0)), orig.a);
}
