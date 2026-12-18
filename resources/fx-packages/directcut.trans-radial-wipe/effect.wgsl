// DirectCut Declarative Dual-Texture Transition Package: directcut.trans-radial-wipe
// Uniform slot contract: p0.x = softness, p0.y = angle_offset, p0.z = clockwise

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

@fragment
fn fs_main(@location(0) uv : vec2<f32>) -> @location(0) vec4<f32> {
    if (u.progress <= 0.0001) {
        return textureSampleLevel(tex_a, src_samp, uv, 0.0);
    }
    if (u.progress >= 0.9999) {
        return textureSampleLevel(tex_b, src_samp, uv, 0.0);
    }

    let t = clamp(u.progress, 0.0, 1.0);
    let softness = clamp(u.p0.x, 0.01, 0.4);
    let angle_offset = clamp(u.p0.y, 0.0, 360.0);
    let clockwise = clamp(u.p0.z, 0.0, 1.0);

    let res = max(u.resolution, vec2<f32>(64.0, 64.0));
    let aspect = res.x / res.y;
    let d = (uv - vec2<f32>(0.5, 0.5)) * vec2<f32>(aspect, 1.0);
    let radius = length(d);

    // 12 o'clock (0, -1) = 0.0; clockwise increases in [0, 1)
    let two_pi = 6.2831853;
    var theta = atan2(d.x, -d.y);
    if (clockwise < 0.5) {
        theta = -theta;
    }
    let offset_rad = angle_offset * (3.14159265 / 180.0);
    let norm_angle = fract((theta - offset_rad) / two_pi);

    // Sweep travels from -softness to 1+softness so mask is cleanly 0 at t=0 and 1 at t=1
    let edge = mix(-softness, 1.0 + softness, t);
    let mask = 1.0 - smoothstep(edge - softness, edge + softness, norm_angle);

    let col_a = textureSampleLevel(tex_a, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
    let col_b = textureSampleLevel(tex_b, src_samp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
    var col = mix(col_a, col_b, mask);

    // Luminous cinematic optical beam along the active radial sweep front
    let env = sin(t * 3.14159265);
    let seam_dist = abs(norm_angle - edge) / max(softness * 1.15, 0.015);
    let radial_fade = smoothstep(0.01, 0.14, radius);
    let beam = exp(-seam_dist * seam_dist * 3.5) * env * radial_fade;
    let beam_tint = vec3<f32>(1.0, 0.94, 0.80) * (0.42 * beam);

    col = vec4<f32>(clamp(col.rgb + beam_tint, vec3<f32>(0.0), vec3<f32>(1.0)), clamp(col.a, 0.0, 1.0));
    return col;
}
