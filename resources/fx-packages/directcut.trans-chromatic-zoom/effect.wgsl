// DirectCut Declarative Dual-Texture Transition Package: directcut.trans-chromatic-zoom
// Uniform slot contract: p0.x = zoom_strength, p0.y = chroma_shift, p0.z = vignette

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

fn sample_radial_a(base_uv : vec2<f32>, dir : vec2<f32>, blur_amt : f32, chroma_amt : f32) -> vec4<f32> {
    var acc = vec4<f32>(0.0);
    for (var i : i32 = 0; i < 6; i = i + 1) {
        let f = (f32(i) / 5.0 - 0.5) * blur_amt;
        let p = base_uv - dir * f;
        let uv_r = clamp(p - dir * chroma_amt, vec2<f32>(0.0), vec2<f32>(1.0));
        let uv_g = clamp(p, vec2<f32>(0.0), vec2<f32>(1.0));
        let uv_b = clamp(p + dir * chroma_amt, vec2<f32>(0.0), vec2<f32>(1.0));
        let r = textureSampleLevel(tex_a, src_samp, uv_r, 0.0).r;
        let g_full = textureSampleLevel(tex_a, src_samp, uv_g, 0.0);
        let b = textureSampleLevel(tex_a, src_samp, uv_b, 0.0).b;
        acc = acc + vec4<f32>(r, g_full.g, b, g_full.a);
    }
    return acc / 6.0;
}

fn sample_radial_b(base_uv : vec2<f32>, dir : vec2<f32>, blur_amt : f32, chroma_amt : f32) -> vec4<f32> {
    var acc = vec4<f32>(0.0);
    for (var i : i32 = 0; i < 6; i = i + 1) {
        let f = (f32(i) / 5.0 - 0.5) * blur_amt;
        let p = base_uv + dir * f;
        let uv_r = clamp(p - dir * chroma_amt, vec2<f32>(0.0), vec2<f32>(1.0));
        let uv_g = clamp(p, vec2<f32>(0.0), vec2<f32>(1.0));
        let uv_b = clamp(p + dir * chroma_amt, vec2<f32>(0.0), vec2<f32>(1.0));
        let r = textureSampleLevel(tex_b, src_samp, uv_r, 0.0).r;
        let g_full = textureSampleLevel(tex_b, src_samp, uv_g, 0.0);
        let b = textureSampleLevel(tex_b, src_samp, uv_b, 0.0).b;
        acc = acc + vec4<f32>(r, g_full.g, b, g_full.a);
    }
    return acc / 6.0;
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
    let zoom_strength = clamp(u.p0.x, 0.05, 0.8);
    let chroma_shift = clamp(u.p0.y, 0.0, 1.0);
    let vignette = clamp(u.p0.z, 0.0, 1.0);

    // Smooth velocity bell: 0 at start/end, peak at midpoint
    let env = sin(t * 3.14159265);
    let vel = pow(env, 0.9);
    let dir = uv - vec2<f32>(0.5, 0.5);
    let dist2 = dot(dir, dir);

    // Outgoing A punches in smoothly; incoming B lands from a wider zoom-in settle
    let scale_a = 1.0 / (1.0 + zoom_strength * t * vel * 1.15);
    let scale_b = 1.0 + zoom_strength * (1.0 - t) * vel * 0.85;
    let uv_a = vec2<f32>(0.5, 0.5) + dir * scale_a;
    let uv_b = vec2<f32>(0.5, 0.5) + dir * scale_b;

    let blur_amt = zoom_strength * 0.28 * vel;
    let chroma_amt = chroma_shift * 0.045 * vel;

    let col_a = sample_radial_a(uv_a, dir, blur_amt, chroma_amt);
    let col_b = sample_radial_b(uv_b, dir, blur_amt, chroma_amt);

    // Smooth S-curve handoff centered around t = 0.5
    let mix_k = smoothstep(0.18, 0.82, t);
    var col = mix(col_a, col_b, mix_k);

    // Subtle optical highlight lift at peak velocity + dynamic speed vignette
    let vig = 1.0 - vignette * vel * clamp(dist2 * 2.4, 0.0, 0.85);
    let punch_lift = 1.0 + 0.08 * vel * vel;
    let out_rgb = clamp(col.rgb * vig * punch_lift, vec3<f32>(0.0), vec3<f32>(1.0));
    return vec4<f32>(out_rgb, clamp(col.a, 0.0, 1.0));
}
