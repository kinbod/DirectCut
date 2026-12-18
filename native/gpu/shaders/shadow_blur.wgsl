// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

// DirectCut 1/4-Resolution Two-Pass Separable True Gaussian DropShadow Shader (WGSL)
// Pass 0: Extract offset layer alpha (respecting transform, chroma key, rounded mask & inward erosion) at 1/4 resolution.
// Pass 1: Horizontal 1D true Gaussian blur (17-tap dynamic sigma).
// Pass 2: Vertical 1D true Gaussian blur (17-tap dynamic sigma) -> ghost-free smooth shadow alpha texture.

struct ShadowBlurUniforms {
    scale_x : f32,
    scale_y : f32,
    offset_x : f32,
    offset_y : f32,

    ds_offset_x : f32,
    ds_offset_y : f32,
    sigma_px : f32,     // blur sigma in 1/4-res texels
    step_scale : f32,   // >= 1.0 for ultra-large radii (>32px full-res)

    is_solid : u32,
    solid_a : f32,
    key_mode : u32,
    key_low : f32,

    key_width : f32,
    mask_on : u32,
    mask_x : f32,
    mask_y : f32,

    mask_w : f32,
    mask_h : f32,
    mask_corners : f32,
    mask_feather : f32,

    mask_rot_cos : f32,
    mask_rot_sin : f32,
    mask_keep_outside : u32,
    mask_erode : f32,

    pass_mode : u32,    // 0 = extract alpha, 1 = horiz blur, 2 = vert blur
    canvas_aspect : f32,
    flags : u32,        // bit5=flip_h (32u), bit6=flip_v (64u)
    _pad1 : u32,

    // Wave 5 Phase A1: Layer rotation, stabilization & ChromaKey V2 alpha parity (offset 112..175 -> 176 bytes)
    layer_rot_cos : f32,
    layer_rot_sin : f32,
    stab_dx : f32,
    stab_dy : f32,

    stab_rot_cos : f32,
    stab_rot_sin : f32,
    stab_zoom : f32,
    key_r : f32,

    key_g : f32,
    key_b : f32,
    key_clip_black : f32,
    key_clip_white : f32,

    key_shadows : f32,
    _pad2 : u32,
    _pad3 : u32,
    _pad4 : u32,
};

struct MaskItemUniform {
    rect : vec4<f32>,
    style : vec4<f32>,
    erode_shadow : vec2<f32>,
    shape_flags : vec2<u32>,
};

struct MaskStackUniform {
    header : vec4<u32>,
    items : array<MaskItemUniform, 8>,
};

@group(0) @binding(0) var src_tex : texture_2d<f32>;
@group(0) @binding(1) var lin_sampler : sampler;
@group(0) @binding(2) var dst_tex : texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(3) var<uniform> u : ShadowBlurUniforms;
@group(0) @binding(4) var<uniform> mask_stack : MaskStackUniform;

fn rec709_to_linear_ch(v : f32) -> f32 {
    let x = max(v, 0.0);
    if (x > 1.0) { return x; }
    return select(pow((x + 0.099) / 1.099, 1.0 / 0.45), x / 4.5, x < 0.081);
}

fn rec709_to_linear(c : vec3<f32>) -> vec3<f32> {
    return vec3<f32>(rec709_to_linear_ch(c.r), rec709_to_linear_ch(c.g), rec709_to_linear_ch(c.b));
}

fn sd_rounded_box(p : vec2<f32>, half_size : vec2<f32>, radius : f32) -> f32 {
    let q = abs(p) - half_size + vec2<f32>(radius);
    return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - radius;
}

fn sd_ellipse(p_in : vec2<f32>, ab_in : vec2<f32>) -> f32 {
    var ab = max(ab_in, vec2<f32>(1e-4));
    if (abs(ab.x - ab.y) < 1e-4) {
        return length(p_in) - ab.x;
    }
    var p = abs(p_in);
    let inside = dot(p / ab, p / ab) < 1.0;
    if (p.x > p.y) { p = p.yx; ab = ab.yx; }
    let l = ab.y * ab.y - ab.x * ab.x;
    let m = ab.x * p.x / l; let m2 = m * m;
    let n = ab.y * p.y / l; let n2 = n * n;
    let c = (m2 + n2 - 1.0) / 3.0; let c3 = c * c * c;
    let q = c3 + m2 * n2 * 2.0;
    let d = c3 + m2 * n2;
    let g = m + m * n2;
    var co : f32;
    if (d < 0.0) {
        let h = acos(clamp(q / min(c3, -1e-7), -1.0, 1.0)) / 3.0;
        let s = cos(h);
        let t = sin(h) * sqrt(3.0);
        let rx = sqrt(max(-c * (s + t + 2.0) + m2, 0.0));
        let ry = sqrt(max(-c * (s - t + 2.0) + m2, 0.0));
        co = (ry + sign(l) * rx + abs(g) / max(rx * ry, 1e-6) - m) / 2.0;
    } else {
        let h = 2.0 * m * n * sqrt(max(d, 0.0));
        let s = sign(q + h) * pow(abs(q + h), 1.0 / 3.0);
        let u_val = sign(q - h) * pow(abs(q - h), 1.0 / 3.0);
        let rx = -s - u_val - c * 4.0 + 2.0 * m2;
        let ry = (s - u_val) * sqrt(3.0);
        let rm = sqrt(rx * rx + ry * ry);
        co = (ry / sqrt(max(rm - rx, 1e-6)) + 2.0 * g / max(rm, 1e-6) - m) / 2.0;
    }
    let r = ab * vec2<f32>(co, sqrt(max(1.0 - co * co, 0.0)));
    return length(r - p) * select(1.0, -1.0, inside);
}

fn sd_heart_unit(p_in : vec2<f32>) -> f32 {
    var p = p_in;
    p.x = abs(p.x);
    if (p.y + p.x > 1.0) {
        let d = p - vec2<f32>(0.25, 0.75);
        return sqrt(dot(d, d)) - 0.35355339;
    }
    let d1 = p - vec2<f32>(0.0, 1.0);
    let d2 = p - vec2<f32>(0.5 * max(p.x + p.y, 0.0));
    return sqrt(min(dot(d1, d1), dot(d2, d2))) * sign(p.x - p.y);
}

fn sd_heart(p_in : vec2<f32>, half_size : vec2<f32>) -> f32 {
    let sx = max(half_size.x, 1e-4) / 0.60355339;
    let sy = max(half_size.y, 1e-4) / 0.55177670;
    let q = vec2<f32>(p_in.x / sx, -p_in.y / sy + 0.55177670);
    return sd_heart_unit(q) * min(sx, sy);
}

fn sd_star5(p_in : vec2<f32>, half_size : vec2<f32>) -> f32 {
    let k1 = vec2<f32>(0.809016994375, -0.587785252292);
    let k2 = vec2<f32>(-k1.x, k1.y);
    let hw = max(half_size.x, 1e-4);
    let hh = max(half_size.y, 1e-4);
    var p = vec2<f32>(abs(p_in.x / hw), -p_in.y / hh);
    p -= 2.0 * max(dot(k1, p), 0.0) * k1;
    p -= 2.0 * max(dot(k2, p), 0.0) * k2;
    p.x = abs(p.x);
    p.y -= 1.0;
    let rf = 0.38196601;
    let ba = rf * vec2<f32>(-k1.y, k1.x) - vec2<f32>(0.0, 1.0);
    let h = clamp(dot(p, ba) / dot(ba, ba), 0.0, 1.0);
    let d_unit = length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
    return d_unit * min(hw, hh);
}

fn eval_shape_sdf(p : vec2<f32>, half_size : vec2<f32>, shape : u32, corners : f32) -> f32 {
    let max_r = min(half_size.x, half_size.y);
    if (shape == 1u) { return sd_ellipse(p, half_size); }
    if (shape == 2u) { return p.y; }
    if (shape == 3u) { return abs(p.y) - half_size.y; }
    if (shape == 4u) { return sd_heart(p, half_size); }
    if (shape == 5u) { return sd_star5(p, half_size); }
    let rad = max_r * clamp(corners / 100.0, 0.0, 1.0);
    return sd_rounded_box(p, half_size, rad);
}

fn eval_mask_item_alpha(suv : vec2<f32>, aspect : f32, item : MaskItemUniform) -> f32 {
    let half_w = max(0.01, item.rect.z * 0.5) * aspect;
    let half_h = max(0.01, item.rect.w * 0.5);
    let dx = (suv.x - item.rect.x) * aspect;
    let dy = suv.y - item.rect.y;
    let p = vec2<f32>(dx * item.style.x + dy * item.style.y,
                      -dx * item.style.y + dy * item.style.x);
    let max_r = min(half_w, half_h);
    let erode_dist = clamp(item.erode_shadow.x / 100.0, 0.0, 0.95) * max_r * 0.5;
    let dist = eval_shape_sdf(p, vec2<f32>(half_w, half_h), item.shape_flags.x, item.style.w) + erode_dist;
    let feather = max(0.001, item.style.z);
    let inside_a = 1.0 - smoothstep(-feather, 0.001, dist);
    let keep_out = (item.shape_flags.y & 8u) != 0u;
    return select(inside_a, 1.0 - inside_a, keep_out);
}

fn eval_mask_alpha(suv : vec2<f32>, aspect : f32) -> f32 {
    let cnt = min(mask_stack.header.x, 8u);
    if (cnt > 0u) {
        var has_any = false;
        var acc = 1.0;
        for (var i : u32 = 0u; i < cnt; i = i + 1u) {
            let item = mask_stack.items[i];
            let mf = item.shape_flags.y;
            if ((mf & 4u) == 0u) { continue; }
            let m = eval_mask_item_alpha(suv, aspect, item);
            let mode = mf & 3u;
            if (!has_any) {
                acc = select(m, 1.0 - m, mode == 1u);
                has_any = true;
            } else if (mode == 0u) {
                acc = max(acc, m);
            } else if (mode == 1u) {
                acc = acc * (1.0 - m);
            } else {
                acc = min(acc, m);
            }
        }
        return select(1.0, acc, has_any);
    }
    if (u.mask_on == 0u) { return 1.0; }
    let half_w = max(0.01, u.mask_w * 0.5) * aspect;
    let half_h = max(0.01, u.mask_h * 0.5);
    let dx = (suv.x - u.mask_x) * aspect;
    let dy = suv.y - u.mask_y;
    let p = vec2<f32>(dx * u.mask_rot_cos + dy * u.mask_rot_sin,
                      -dx * u.mask_rot_sin + dy * u.mask_rot_cos);
    let max_r = min(half_w, half_h);
    let rad = max_r * clamp(u.mask_corners / 100.0, 0.0, 1.0);
    let erode_dist = clamp(u.mask_erode / 100.0, 0.0, 0.95) * max_r * 0.5;
    let dist = sd_rounded_box(p, vec2<f32>(half_w, half_h), rad) + erode_dist;
    let feather = max(0.001, u.mask_feather);
    let inside_a = 1.0 - smoothstep(-feather, 0.001, dist);
    return select(inside_a, 1.0 - inside_a, u.mask_keep_outside != 0u);
}

fn eval_chroma_key_alpha_sb(px_rgb : vec3<f32>) -> f32 {
    if (u.key_mode == 1u || u.key_mode == 2u) {
        let screen = select(px_rgb.g, px_rgb.b, u.key_mode == 2u);
        let others = select(max(px_rgb.r, px_rgb.b), max(px_rgb.r, px_rgb.g), u.key_mode == 2u);
        return 1.0 - smoothstep(u.key_low, u.key_low + u.key_width, screen - others);
    }
    if (u.key_mode == 3u) {
        let c_lin = rec709_to_linear(max(px_rgb, vec3<f32>(0.0)));
        var k_lin = rec709_to_linear(clamp(vec3<f32>(u.key_r, u.key_g, u.key_b), vec3<f32>(0.0), vec3<f32>(1.0)));
        if (length(k_lin) < 1e-4) { k_lin = vec3<f32>(0.0, 1.0, 0.0); }
        let k_unit = normalize(k_lin);
        let proj = dot(c_lin, k_unit);
        let perp = length(c_lin - proj * k_unit);
        let raw_amount = proj - 1.2 * perp;
        let sh_norm = mix(1.0, clamp(proj, 0.12, 1.0), clamp(u.key_shadows, 0.0, 1.0) * 0.85);
        let luma_gate = smoothstep(0.005, 0.04, proj);
        let amount = (raw_amount / sh_norm) * mix(1.0, luma_gate, clamp(u.key_shadows, 0.0, 1.0));
        var matte = 1.0 - smoothstep(u.key_low, u.key_low + u.key_width, amount);
        let cb = clamp(u.key_clip_black, 0.0, 0.98);
        let cw = clamp(u.key_clip_white, cb + 0.01, 1.0);
        return clamp((matte - cb) / (cw - cb), 0.0, 1.0);
    }
    return 1.0;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
    let dst_dims = textureDimensions(dst_tex);
    if (gid.x >= dst_dims.x || gid.y >= dst_dims.y) {
        return;
    }

    let uv = (vec2<f32>(gid.xy) + vec2<f32>(0.5)) / vec2<f32>(dst_dims);

    if (u.pass_mode == 0u) {
        // Extract offset layer alpha into 1/4-res texture.
        let canvas_uv = uv - vec2<f32>(u.ds_offset_x, u.ds_offset_y);
        let centered = canvas_uv - vec2<f32>(0.5 + u.offset_x, 0.5 + u.offset_y);
        let ax = centered.x * u.canvas_aspect;
        let ay = centered.y;
        let rx = (ax * u.layer_rot_cos + ay * u.layer_rot_sin) / max(u.canvas_aspect, 0.01);
        let ry = -ax * u.layer_rot_sin + ay * u.layer_rot_cos;
        var luv = vec2<f32>(rx / max(u.scale_x, 1e-5), ry / max(u.scale_y, 1e-5)) + vec2<f32>(0.5);
        if ((u.flags & 32u) != 0u) { luv.x = 1.0 - luv.x; }
        if ((u.flags & 64u) != 0u) { luv.y = 1.0 - luv.y; }
        let sz = max(u.stab_zoom, 1e-5);
        let sdx = (luv.x - 0.5 - u.stab_dx) * u.canvas_aspect;
        let sdy = luv.y - 0.5 - u.stab_dy;
        let srx = (sdx * u.stab_rot_cos + sdy * u.stab_rot_sin) / (sz * max(u.canvas_aspect, 0.01));
        let sry = (-sdx * u.stab_rot_sin + sdy * u.stab_rot_cos) / sz;
        let suv = vec2<f32>(srx + 0.5, sry + 0.5);
        var a = 0.0;
        if (luv.x >= 0.0 && luv.x <= 1.0 && luv.y >= 0.0 && luv.y <= 1.0 &&
            suv.x >= 0.0 && suv.x <= 1.0 && suv.y >= 0.0 && suv.y <= 1.0) {
            var lpx : vec4<f32>;
            if (u.is_solid == 1u) {
                lpx = vec4<f32>(0.0, 0.0, 0.0, u.solid_a);
            } else {
                lpx = textureSampleLevel(src_tex, lin_sampler, suv, 0.0);
            }
            let ka = eval_chroma_key_alpha_sb(lpx.rgb);
            let ma = eval_mask_alpha(luv, u.canvas_aspect);
            a = clamp(lpx.a * ka * ma, 0.0, 1.0);
        }
        textureStore(dst_tex, vec2<i32>(gid.xy), vec4<f32>(a, a, a, 1.0));
        return;
    }

    // Separable 17-tap true Gaussian blur (pass_mode 1 = horizontal, 2 = vertical)
    let sigma = max(0.35, u.sigma_px);
    let inv_2s2 = 0.5 / (sigma * sigma);
    let texel = vec2<f32>(1.0 / f32(dst_dims.x), 1.0 / f32(dst_dims.y));
    let axis = select(vec2<f32>(0.0, texel.y), vec2<f32>(texel.x, 0.0), u.pass_mode == 1u) * max(1.0, u.step_scale);

    var acc = 0.0;
    var wsum = 0.0;
    for (var k : i32 = -8; k <= 8; k = k + 1) {
        let dk = f32(k) * max(1.0, u.step_scale);
        let w = exp(-(dk * dk) * inv_2s2);
        let suv = clamp(uv + axis * f32(k), vec2<f32>(0.0), vec2<f32>(1.0));
        acc += textureSampleLevel(src_tex, lin_sampler, suv, 0.0).r * w;
        wsum += w;
    }
    let blurred = clamp(acc / max(wsum, 1e-6), 0.0, 1.0);
    textureStore(dst_tex, vec2<i32>(gid.xy), vec4<f32>(blurred, blurred, blurred, 1.0));
}
