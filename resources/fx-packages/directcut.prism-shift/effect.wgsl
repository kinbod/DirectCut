// DirectCut Declarative FX Package: directcut.prism-shift
// Uniform slot contract: p0.x = dispersion, p0.y = falloff, p0.z = angle_deg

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

    let dispersion = clamp(u.p0.x, 0.0, 0.06);
    let falloff = clamp(u.p0.y, 0.2, 3.0);
    let angle_rad = u.p0.z * 0.01745329252;

    let res = max(u.resolution, vec2<f32>(64.0, 64.0));
    let aspect = res.x / res.y;

    let delta = uv - vec2<f32>(0.5, 0.5);
    let dist = clamp(length(delta * vec2<f32>(aspect, 1.0)) * 1.15, 0.0, 1.5);
    let rad_w = pow(max(dist, 0.0001), falloff);

    // Combine radial lens vector with directional glass prism axis
    let axis = vec2<f32>(cos(angle_rad) / max(aspect, 0.25), sin(angle_rad));
    let radial_dir = delta / max(length(delta), 0.001);
    let disp_dir = normalize(mix(radial_dir, axis, 0.55));
    let shift = disp_dir * (dispersion * (0.35 + 0.85 * rad_w) * k);

    // 5-band spectral sampling for smooth optical prism fringe
    let s_r  = sample_clamped(uv + shift * 1.15).rgb;
    let s_y  = sample_clamped(uv + shift * 0.55).rgb;
    let s_g  = sample_clamped(uv).rgb;
    let s_c  = sample_clamped(uv - shift * 0.55).rgb;
    let s_b  = sample_clamped(uv - shift * 1.15).rgb;

    let r = s_r.r * 0.65 + s_y.r * 0.35;
    let g = s_y.g * 0.20 + s_g.g * 0.60 + s_c.g * 0.20;
    let b = s_c.b * 0.35 + s_b.b * 0.65;

    // Subtle prism glass sheen & optical edge falloff
    let prism_sheen = vec3<f32>(0.04, 0.02, 0.06) * clamp(rad_w, 0.0, 1.2) * (dispersion * 28.0);
    let lens_vig = 1.0 - clamp(dist * dist * 0.12, 0.0, 0.22);
    let dispersed = clamp(vec3<f32>(r, g, b) * lens_vig + prism_sheen, vec3<f32>(0.0), vec3<f32>(1.0));

    let out_rgb = mix(orig.rgb, dispersed, k);
    return vec4<f32>(clamp(out_rgb, vec3<f32>(0.0), vec3<f32>(1.0)), orig.a);
}
