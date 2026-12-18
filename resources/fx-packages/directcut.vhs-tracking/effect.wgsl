// DirectCut Declarative FX Package: directcut.vhs-tracking
// Uniform slot contract: p0.x = tracking_jitter, p0.y = chroma_bleed, p0.z = noise_amount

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

fn hash12(p : vec2<f32>) -> f32 {
    var p3 = fract(vec3<f32>(p.x, p.y, p.x) * 0.1031);
    p3 += vec3<f32>(dot(p3, p3.yzx + vec3<f32>(33.33)));
    return fract((p3.x + p3.y) * p3.z);
}

fn sample_clamped(uv : vec2<f32>) -> vec4<f32> {
    return textureSampleLevel(src_tex, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
}

fn rgb_to_yuv(c : vec3<f32>) -> vec3<f32> {
    let y = dot(c, vec3<f32>(0.299, 0.587, 0.114));
    let u_ch = (c.b - y) * 0.492;
    let v_ch = (c.r - y) * 0.877;
    return vec3<f32>(y, u_ch, v_ch);
}

fn yuv_to_rgb(yuv : vec3<f32>) -> vec3<f32> {
    let r = yuv.x + yuv.z / 0.877;
    let b = yuv.x + yuv.y / 0.492;
    let g = (yuv.x - 0.299 * r - 0.114 * b) / 0.587;
    return vec3<f32>(r, g, b);
}

@fragment
fn fs_main(@location(0) uv : vec2<f32>) -> @location(0) vec4<f32> {
    let orig = sample_clamped(uv);
    let k = clamp(u.intensity, 0.0, 1.0);
    if (k <= 0.0001) {
        return orig;
    }

    let jitter_amt = clamp(u.p0.x, 0.0, 1.0);
    let bleed_amt = clamp(u.p0.y, 0.0, 1.0);
    let noise_amt = clamp(u.p0.z, 0.0, 1.0);

    let res = max(u.resolution, vec2<f32>(64.0, 64.0));
    let t = u.time + 0.37;
    let frame_idx = floor(t * 29.97);

    // Rolling VHS head-tracking distortion band & bottom head-switching skew
    let band_pos = fract(t * 0.23);
    let band_dist = abs(uv.y - band_pos);
    let track_band = smoothstep(0.09, 0.0, band_dist);
    let bottom_switch = smoothstep(0.92, 1.0, uv.y);

    let line_id = floor(uv.y * 240.0);
    let line_rnd = hash12(vec2<f32>(line_id, frame_idx)) - 0.5;
    let jitter_x = (line_rnd * 0.014 + sin(uv.y * 90.0 + t * 14.0) * 0.004 * track_band + bottom_switch * 0.025) * jitter_amt * k;
    let suv = vec2<f32>(clamp(uv.x + jitter_x, 0.0, 1.0), uv.y);

    // Luma keeps sharp horizontal structure while chroma smears & shifts right (low-bandwidth VHS color)
    let y_base = rgb_to_yuv(sample_clamped(suv).rgb).x;
    let bleed_dx = (0.006 + 0.018 * bleed_amt) * k;
    let c1 = rgb_to_yuv(sample_clamped(suv + vec2<f32>(bleed_dx * 0.5, 0.0)).rgb);
    let c2 = rgb_to_yuv(sample_clamped(suv + vec2<f32>(bleed_dx, 0.0)).rgb);
    let c3 = rgb_to_yuv(sample_clamped(suv - vec2<f32>(bleed_dx * 0.35, 0.0)).rgb);
    let chroma_uv = c1.yz * 0.45 + c2.yz * 0.35 + c3.yz * 0.20;

    var vhs_rgb = yuv_to_rgb(vec3<f32>(y_base, chroma_uv.x, chroma_uv.y));

    // Analog tape snow & white tracking dropout speckles
    let grain_coord = floor(uv * vec2<f32>(res.x * 0.5, 240.0));
    let snow = (hash12(grain_coord + vec2<f32>(frame_idx * 13.7, frame_idx * 5.3)) - 0.5) * 2.0;
    let speckle_raw = hash12(vec2<f32>(floor(uv.x * 96.0), line_id + frame_idx * 3.1));
    let dropout = smoothstep(0.988 - 0.04 * track_band, 1.0, speckle_raw) * (0.45 + 0.55 * track_band);

    let scan = 1.0 - 0.09 * (0.5 + 0.5 * sin(uv.y * 480.0 * 3.14159265));
    vhs_rgb = vhs_rgb * scan + vec3<f32>(snow * 0.14 * noise_amt + dropout * 0.55 * noise_amt + 0.025);

    let out_rgb = mix(orig.rgb, clamp(vhs_rgb, vec3<f32>(0.0), vec3<f32>(1.0)), k);
    return vec4<f32>(clamp(out_rgb, vec3<f32>(0.0), vec3<f32>(1.0)), orig.a);
}
