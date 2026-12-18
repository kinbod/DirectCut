// DirectCut Declarative Dual-Texture Transition Package: directcut.trans-ink-bleed
// Uniform slot contract: p0.x = scale, p0.y = edge_darkness, p0.z = softness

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

fn hash21(p : vec2<f32>) -> f32 {
    let h = dot(p, vec2<f32>(127.1, 311.7));
    return fract(sin(h) * 43758.5453123);
}

fn value_noise(p : vec2<f32>) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let s = f * f * (3.0 - 2.0 * f);
    let a = hash21(i + vec2<f32>(0.0, 0.0));
    let b = hash21(i + vec2<f32>(1.0, 0.0));
    let c = hash21(i + vec2<f32>(0.0, 1.0));
    let d = hash21(i + vec2<f32>(1.0, 1.0));
    return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}

fn fbm4(p : vec2<f32>) -> f32 {
    var v = 0.0;
    var amp = 0.5;
    var pos = p;
    for (var i : i32 = 0; i < 4; i = i + 1) {
        v = v + amp * value_noise(pos);
        // Mild rotation + lacunarity to prevent axis-aligned grid artifacts
        pos = vec2<f32>(pos.x * 1.62 - pos.y * 1.18, pos.x * 1.18 + pos.y * 1.62) + vec2<f32>(17.3, 9.2);
        amp = amp * 0.5;
    }
    return clamp(v / 0.9375, 0.0, 1.0);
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
    let scale = clamp(u.p0.x, 2.0, 16.0);
    let edge_darkness = clamp(u.p0.y, 0.0, 1.0);
    let softness = clamp(u.p0.z, 0.02, 0.3);

    let res = max(u.resolution, vec2<f32>(64.0, 64.0));
    let aspect = res.x / res.y;
    let p = (uv - vec2<f32>(0.5, 0.5)) * vec2<f32>(aspect, 1.0) * scale;

    // Domain-warped organic sumi-e capillary bleed field
    let qx = fbm4(p + vec2<f32>(1.7, 3.1));
    let qy = fbm4(p + vec2<f32>(5.2, 1.3));
    let warp_vec = vec2<f32>(qx - 0.5, qy - 0.5);
    let organic = fbm4(p + warp_vec * 2.15 + vec2<f32>(u.time * 0.08, -u.time * 0.06));

    // Gentle radial spread bias combined with multi-octave fiber noise
    let dist = clamp(length((uv - vec2<f32>(0.5, 0.5)) * vec2<f32>(aspect, 1.0)) / max(aspect * 0.65, 0.72), 0.0, 1.0);
    let field = clamp(organic * 0.76 + dist * 0.24, 0.0, 1.0);

    let threshold = mix(-softness, 1.0 + softness, t);
    let mask = 1.0 - smoothstep(threshold - softness, threshold + softness, field);

    let env = sin(t * 3.14159265);
    let rim = 4.0 * mask * (1.0 - mask);

    // Subtle fluid refraction at the wet ink boundary
    let refract_off = warp_vec * (0.018 * rim * env);
    let uv_a = clamp(uv + refract_off * t, vec2<f32>(0.0), vec2<f32>(1.0));
    let uv_b = clamp(uv - refract_off * (1.0 - t), vec2<f32>(0.0), vec2<f32>(1.0));

    let col_a = textureSampleLevel(tex_a, src_samp, uv_a, 0.0);
    let col_b = textureSampleLevel(tex_b, src_samp, uv_b, 0.0);
    var col = mix(col_a, col_b, mask);

    // Rich dark sumi ink bleed rim along the active dissolution front
    let ink_rgb = vec3<f32>(0.04, 0.045, 0.055);
    let ink_strength = clamp(edge_darkness * rim * 0.85 * env, 0.0, 0.92);
    let blended_rgb = mix(col.rgb, ink_rgb, ink_strength);

    return vec4<f32>(clamp(blended_rgb, vec3<f32>(0.0), vec3<f32>(1.0)), clamp(col.a, 0.0, 1.0));
}
