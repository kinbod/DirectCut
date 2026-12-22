// DirectCut Declarative FX Package: directcut.lifelike-optical
// Uniform slot contract:
//   p0.x = desharpen (0.0..0.65, default 0.28 standard / 0.14 h3)
//   p0.y = bloom     (0.0..0.25, default 0.075 standard / 0.02 h3)
//   p0.z = toe_lift  (0.0..0.08, default 0.025 standard / 0.022 h3)
//   p0.w = grain     (0.0..0.05, default 0.014 standard / 0.011 h3)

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
    var p3 = fract(vec3<f32>(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

fn gaussian_approx(p : vec2<f32>, t : f32) -> f32 {
    // Lightweight zero-mean unit-variance-ish noise from two uniforms
    let n1 = hash12(p + vec2<f32>(t * 17.31, t * 29.17));
    let n2 = hash12(p + vec2<f32>(t * 43.73 + 11.1, t * 13.59 + 7.7));
    return (n1 + n2 - 1.0) * 1.73205;
}

fn sample_clamped(uv : vec2<f32>) -> vec3<f32> {
    return textureSampleLevel(src_tex, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
}

fn sample_bloom(uv : vec2<f32>) -> vec3<f32> {
    let c = sample_clamped(uv);
    let l = luma709(c);
    let mask = clamp((l - 0.72) / 0.28, 0.0, 1.0);
    return c * mask;
}

@fragment
fn fs_main(@location(0) uv : vec2<f32>) -> @location(0) vec4<f32> {
    let orig = textureSampleLevel(src_tex, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
    let k = clamp(u.intensity, 0.0, 1.0);
    if (k <= 0.0001) {
        return orig;
    }

    let desharpen = clamp(u.p0.x, 0.0, 0.65);
    let bloom_str = clamp(u.p0.y, 0.0, 0.25);
    let toe_lift = clamp(u.p0.z, 0.0, 0.08);
    let grain_sigma = clamp(u.p0.w, 0.0, 0.05);

    let res = max(u.resolution, vec2<f32>(64.0, 64.0));
    let px = 1.0 / res;

    // 1. Subtle micro de-sharpen (strips digital AI crispness)
    var soft = orig.rgb * 0.44;
    soft += sample_clamped(uv + vec2<f32>( px.x, 0.0)) * 0.14;
    soft += sample_clamped(uv + vec2<f32>(-px.x, 0.0)) * 0.14;
    soft += sample_clamped(uv + vec2<f32>(0.0,  px.y)) * 0.14;
    soft += sample_clamped(uv + vec2<f32>(0.0, -px.y)) * 0.14;
    var rgb = mix(orig.rgb, soft, desharpen);

    // 2. Restrained highlight bloom / optical shoulder
    if (bloom_str > 0.0001) {
        let r1 = vec2<f32>(5.0, 5.0) * px;
        let r2 = vec2<f32>(11.0, 11.0) * px;
        var b = sample_bloom(uv) * 0.20;
        b += sample_bloom(uv + vec2<f32>( r1.x, 0.0)) * 0.10;
        b += sample_bloom(uv + vec2<f32>(-r1.x, 0.0)) * 0.10;
        b += sample_bloom(uv + vec2<f32>(0.0,  r1.y)) * 0.10;
        b += sample_bloom(uv + vec2<f32>(0.0, -r1.y)) * 0.10;
        b += sample_bloom(uv + vec2<f32>( r2.x, 0.0)) * 0.05;
        b += sample_bloom(uv + vec2<f32>(-r2.x, 0.0)) * 0.05;
        b += sample_bloom(uv + vec2<f32>(0.0,  r2.y)) * 0.05;
        b += sample_bloom(uv + vec2<f32>(0.0, -r2.y)) * 0.05;
        b += sample_bloom(uv + vec2<f32>( r2.x * 0.707,  r2.y * 0.707)) * 0.05;
        b += sample_bloom(uv + vec2<f32>(-r2.x * 0.707,  r2.y * 0.707)) * 0.05;
        b += sample_bloom(uv + vec2<f32>( r2.x * 0.707, -r2.y * 0.707)) * 0.05;
        b += sample_bloom(uv + vec2<f32>(-r2.x * 0.707, -r2.y * 0.707)) * 0.05;
        rgb = clamp(rgb + b * bloom_str, vec3<f32>(0.0), vec3<f32>(1.0));
    }

    // 3. Soft black toe lift (prevents crushed AI blacks)
    let scale = 1.0 - toe_lift * 2.0;
    rgb = clamp(rgb * scale + vec3<f32>(toe_lift), vec3<f32>(0.0), vec3<f32>(1.0));

    // 4. Luminance-modulated monochrome silver-halide grain (zero chroma rainbow noise)
    if (grain_sigma > 0.0001) {
        let l2 = luma709(rgb);
        let weight = 0.55 + 0.90 * (4.0 * l2 * (1.0 - l2));
        let pix_coord = floor(uv * res);
        let frame_seed = floor(u.time * 24.0);
        let g = gaussian_approx(pix_coord, frame_seed) * grain_sigma * weight;
        rgb = clamp(rgb + vec3<f32>(g), vec3<f32>(0.0), vec3<f32>(1.0));
    }

    let out_rgb = mix(orig.rgb, rgb, k);
    return vec4<f32>(clamp(out_rgb, vec3<f32>(0.0), vec3<f32>(1.0)), orig.a);
}
