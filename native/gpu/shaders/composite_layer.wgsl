// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

// DirectCut Multi-Track Compositor Compute Shader (WGSL) — Wave 5 Phase A1
// Single source of truth for Windows (DX12/Vulkan), macOS (Metal), Linux (Vulkan):
// aspect-fit + ClipTransform + Stabilization (dx/dy/rot/zoom) + FlexCrop (rounded)
// + BackgroundFill (blur/solid) + Chroma Key V2 (optical key_color, shadows, levels, unmix, spill, restore, view_matte)
// + 32^3 Combined LUT (36 Looks/.cube/Grade/HueSat/Levels)
// + 8-Layer Analytical SDF Mask Stack (6 shapes, Add/Subtract/Intersect) + Drop Shadow + 32 Transitions + Fade + SourceOver.

struct LayerUniforms {
    scale_x : f32,
    scale_y : f32,
    offset_x : f32,
    offset_y : f32,
    opacity : f32,
    wipe_progress : f32,
    wipe_mode : u32,     // legacy 0/1 (mirrored into trans_mode == 1)
    is_solid : u32,      // 1 = solid_rgba
    solid_r : f32,
    solid_g : f32,
    solid_b : f32,
    solid_a : f32,

    // Chroma key (0=off, 1=green V1, 2=blue V1, 3=optical V2)
    key_mode : u32,
    key_low : f32,
    key_width : f32,
    mask_on : u32,       // legacy 0/1 when mask_stack.header.x == 0

    // Legacy single rounded feather mask + drop shadow (in layer UV [0..1] space)
    mask_x : f32,
    mask_y : f32,
    mask_w : f32,
    mask_h : f32,
    mask_corners : f32,  // 0..100
    mask_feather : f32,  // normalized fraction of height
    mask_shadow : f32,   // 0..100
    flags : u32,         // bit0=clear_base, bit1=lut_bypass, bit2=shadow_pass, bit3=preblurred_shadow, bit4=bg_blur_fill, bit5=flip_h, bit6=flip_v

    // Legacy mask rotation, invert flag (keepOutside), & inward erosion (0..100)
    mask_rot_cos : f32,
    mask_rot_sin : f32,
    mask_keep_outside : u32, // 0 = keep inside, 1 = keep outside
    mask_erode : f32,        // 0..100 inward morphological erosion

    // Clip-level DropShadow (active when flags bit2 = shadow_only_pass is set)
    ds_r : f32,
    ds_g : f32,
    ds_b : f32,
    ds_opacity : f32,

    ds_offset_x : f32,       // canvas UV fraction (+right)
    ds_offset_y : f32,       // canvas UV fraction (+down)
    ds_blur : f32,           // canvas UV height fraction
    blend_mode : u32,        // 0=normal, 1=multiply, 2=screen, 3=add, 4=lighten, 5=darken, 6=overlay, 7=soft_light

    // Wave 2 (v2.0.0): Layer rotation, 32 transitions & FlexCrop (offset 144..191)
    layer_rot_cos : f32,
    layer_rot_sin : f32,
    trans_mode : u32,
    trans_progress : f32,

    crop_top : f32,          // 0..0.49
    crop_bottom : f32,       // 0..0.49
    crop_left : f32,         // 0..0.49
    crop_right : f32,        // 0..0.49

    crop_radius : f32,       // 0..0.5 normalized min-side radius
    trans_outgoing : u32,    // 0=incoming, 1=outgoing
    time_sec : f32,          // deterministic frame time
    bg_blur_dim : f32,       // blur radius encoded in ds_blur, dim in bg_blur_dim when bit4 set

    // Wave 5 Phase A1: Stabilization similarity compensation + ChromaKey V2 (offset 192..255 -> total 256 bytes)
    stab_dx : f32,
    stab_dy : f32,
    stab_rot_cos : f32,
    stab_rot_sin : f32,

    stab_zoom : f32,
    key_r : f32,
    key_g : f32,
    key_b : f32,

    key_spill : f32,         // 0..1
    key_clip_black : f32,    // 0..0.98
    key_clip_white : f32,    // 0.01..1.0
    key_shadows : f32,       // 0..1

    key_restore : f32,       // 0..1
    key_view_matte : u32,    // 0/1
    _pad_w5_0 : u32,
    _pad_w5_1 : u32,
};

struct MaskItemUniform {
    rect : vec4<f32>,         // x, y, width, height
    style : vec4<f32>,        // rot_cos, rot_sin, feather, corners
    erode_shadow : vec2<f32>, // erode, shadow
    shape_flags : vec2<u32>,  // x=shape (0=rect,1=circle,2=linear,3=mirror,4=heart,5=star), y=mode_flags (bits0..1=mode, bit2=enabled, bit3=keep_outside)
};

struct MaskStackUniform {
    header : vec4<u32>,              // x = active count (0..8)
    items : array<MaskItemUniform, 8>,
};

@group(0) @binding(0) var base_tex : texture_2d<f32>;
@group(0) @binding(1) var src_tex : texture_2d<f32>;
@group(0) @binding(2) var lut_tex : texture_3d<f32>;
@group(0) @binding(3) var lin_sampler : sampler;
@group(0) @binding(4) var dst_tex : texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(5) var<uniform> u : LayerUniforms;
@group(0) @binding(6) var<uniform> mask_stack : MaskStackUniform;

fn rec709_to_linear_ch(v : f32) -> f32 {
    let x = max(v, 0.0);
    if (x > 1.0) { return x; }
    return select(pow((x + 0.099) / 1.099, 1.0 / 0.45), x / 4.5, x < 0.081);
}

fn rec709_to_linear(c : vec3<f32>) -> vec3<f32> {
    return vec3<f32>(rec709_to_linear_ch(c.r), rec709_to_linear_ch(c.g), rec709_to_linear_ch(c.b));
}

fn linear_to_rec709_ch(v : f32) -> f32 {
    let x = clamp(v, 0.0, 1.0);
    return select(1.099 * pow(x, 0.45) - 0.099, 4.5 * x, x < 0.018);
}

fn linear_to_rec709(c : vec3<f32>) -> vec3<f32> {
    return vec3<f32>(linear_to_rec709_ch(c.r), linear_to_rec709_ch(c.g), linear_to_rec709_ch(c.b));
}

fn hash12(p : vec2<f32>) -> f32 {
    var p3 = fract(vec3<f32>(p.x, p.y, p.x) * 0.1031);
    p3 += vec3<f32>(dot(p3, p3.yzx + vec3<f32>(33.33)));
    return fract((p3.x + p3.y) * p3.z);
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
    if (shape == 1u) {
        return sd_ellipse(p, half_size);
    }
    if (shape == 2u) {
        return p.y;
    }
    if (shape == 3u) {
        return abs(p.y) - half_size.y;
    }
    if (shape == 4u) {
        return sd_heart(p, half_size);
    }
    if (shape == 5u) {
        return sd_star5(p, half_size);
    }
    let rad = max_r * clamp(corners / 100.0, 0.0, 1.0);
    return sd_rounded_box(p, half_size, rad);
}

fn eval_mask_item_dist(suv : vec2<f32>, aspect : f32, item : MaskItemUniform) -> f32 {
    let half_w = max(0.01, item.rect.z * 0.5) * aspect;
    let half_h = max(0.01, item.rect.w * 0.5);
    let dx = (suv.x - item.rect.x) * aspect;
    let dy = suv.y - item.rect.y;
    let p = vec2<f32>(dx * item.style.x + dy * item.style.y,
                      -dx * item.style.y + dy * item.style.x);
    let max_r = min(half_w, half_h);
    let erode_dist = clamp(item.erode_shadow.x / 100.0, 0.0, 0.95) * max_r * 0.5;
    return eval_shape_sdf(p, vec2<f32>(half_w, half_h), item.shape_flags.x, item.style.w) + erode_dist;
}

fn eval_mask_item_alpha(suv : vec2<f32>, aspect : f32, item : MaskItemUniform) -> f32 {
    let dist = eval_mask_item_dist(suv, aspect, item);
    let feather = max(0.001, item.style.z);
    let inside_a = 1.0 - smoothstep(-feather, 0.001, dist);
    let keep_out = (item.shape_flags.y & 8u) != 0u;
    return select(inside_a, 1.0 - inside_a, keep_out);
}

fn eval_legacy_mask_dist(suv : vec2<f32>, aspect : f32) -> f32 {
    let half_w = max(0.01, u.mask_w * 0.5) * aspect;
    let half_h = max(0.01, u.mask_h * 0.5);
    let dx = (suv.x - u.mask_x) * aspect;
    let dy = suv.y - u.mask_y;
    let p = vec2<f32>(dx * u.mask_rot_cos + dy * u.mask_rot_sin,
                      -dx * u.mask_rot_sin + dy * u.mask_rot_cos);
    let max_r = min(half_w, half_h);
    let rad = max_r * clamp(u.mask_corners / 100.0, 0.0, 1.0);
    let erode_dist = clamp(u.mask_erode / 100.0, 0.0, 0.95) * max_r * 0.5;
    return sd_rounded_box(p, vec2<f32>(half_w, half_h), rad) + erode_dist;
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
    if (u.mask_on == 0u) {
        return 1.0;
    }
    let dist = eval_legacy_mask_dist(suv, aspect);
    let feather = max(0.001, u.mask_feather);
    let inside_a = 1.0 - smoothstep(-feather, 0.001, dist);
    return select(inside_a, 1.0 - inside_a, u.mask_keep_outside != 0u);
}

fn eval_mask_shadow_alpha(sh_uv : vec2<f32>, aspect : f32) -> f32 {
    let cnt = min(mask_stack.header.x, 8u);
    if (cnt > 0u) {
        var sh_acc = 0.0;
        for (var i : u32 = 0u; i < cnt; i = i + 1u) {
            let item = mask_stack.items[i];
            let mf = item.shape_flags.y;
            let sh = item.erode_shadow.y;
            if ((mf & 4u) == 0u || (mf & 8u) != 0u || sh <= 0.5) { continue; }
            let dist = eval_mask_item_dist(sh_uv, aspect, item);
            let blur = 0.02 + (sh / 100.0) * 0.04;
            let sa = (1.0 - smoothstep(-blur * 0.3, blur, dist)) * clamp(sh / 100.0 * 0.65, 0.0, 0.75) * u.opacity;
            sh_acc = max(sh_acc, sa);
        }
        return sh_acc;
    }
    if (u.mask_on == 1u && u.mask_keep_outside == 0u && u.mask_shadow > 0.5) {
        let dist = eval_legacy_mask_dist(sh_uv, aspect);
        let blur = 0.02 + (u.mask_shadow / 100.0) * 0.04;
        return (1.0 - smoothstep(-blur * 0.3, blur, dist)) * clamp(u.mask_shadow / 100.0 * 0.65, 0.0, 0.75) * u.opacity;
    }
    return 0.0;
}

struct ChromaResult {
    rgb : vec3<f32>,
    alpha : f32,
    matte : f32,
};

fn eval_chroma_key_v2(px_rgb : vec3<f32>) -> ChromaResult {
    if (u.key_mode == 1u || u.key_mode == 2u) {
        var rgb = px_rgb;
        let screen = select(rgb.g, rgb.b, u.key_mode == 2u);
        let others = select(max(rgb.r, rgb.b), max(rgb.r, rgb.g), u.key_mode == 2u);
        let amount = screen - others;
        let gone = smoothstep(u.key_low, u.key_low + u.key_width, amount);
        let ka = 1.0 - gone;
        let spill = select(0.0, smoothstep(0.0, u.key_low + u.key_width, amount), amount > 0.0);
        let cleaned = screen - (screen - others) * spill;
        if (u.key_mode == 2u) { rgb.b = cleaned; } else { rgb.g = cleaned; }
        return ChromaResult(rgb, ka, ka);
    }
    if (u.key_mode == 3u) {
        let c_lin = rec709_to_linear(max(px_rgb, vec3<f32>(0.0)));
        var k_lin = rec709_to_linear(clamp(vec3<f32>(u.key_r, u.key_g, u.key_b), vec3<f32>(0.0), vec3<f32>(1.0)));
        if (length(k_lin) < 1e-4) {
            k_lin = vec3<f32>(0.0, 1.0, 0.0);
        }
        let k_unit = normalize(k_lin);
        let proj = dot(c_lin, k_unit);
        let perp = length(c_lin - proj * k_unit);
        let raw_amount = proj - 1.2 * perp;
        let sh_norm = mix(1.0, clamp(proj, 0.12, 1.0), clamp(u.key_shadows, 0.0, 1.0) * 0.85);
        let luma_gate = smoothstep(0.005, 0.04, proj);
        let amount = (raw_amount / sh_norm) * mix(1.0, luma_gate, clamp(u.key_shadows, 0.0, 1.0));
        let raw_gone = smoothstep(u.key_low, u.key_low + u.key_width, amount);
        var matte = 1.0 - raw_gone;
        let cb = clamp(u.key_clip_black, 0.0, 0.98);
        let cw = clamp(u.key_clip_white, cb + 0.01, 1.0);
        matte = clamp((matte - cb) / (cw - cb), 0.0, 1.0);

        if (u.key_view_matte != 0u) {
            return ChromaResult(vec3<f32>(matte), 1.0, matte);
        }

        // Edge screen unmix + spill suppression + luminance restore in linear optical domain
        let screen_est = k_unit * max(proj, 0.0);
        let unmix_amt = clamp((1.0 - matte) * 0.85, 0.0, 0.85);
        var fg_lin = max(c_lin - screen_est * unmix_amt, vec3<f32>(0.0));
        if (matte > 0.02 && matte < 0.99) {
            fg_lin = fg_lin / mix(1.0, max(matte, 0.15), 0.35);
        }

        let luma_before = dot(fg_lin, vec3<f32>(0.2126, 0.7152, 0.0722));
        let fg_proj = dot(fg_lin, k_unit);
        let fg_perp_len = length(fg_lin - fg_proj * k_unit);
        let spill_w = smoothstep(0.0, u.key_low + u.key_width, raw_amount) * clamp(u.key_spill, 0.0, 1.0);
        let excess = max(fg_proj - fg_perp_len * 0.95, 0.0);
        fg_lin = max(fg_lin - k_unit * (excess * spill_w), vec3<f32>(0.0));

        let luma_after = dot(fg_lin, vec3<f32>(0.2126, 0.7152, 0.0722));
        let luma_loss = max(luma_before - luma_after, 0.0);
        fg_lin = fg_lin + vec3<f32>(luma_loss * clamp(u.key_restore, 0.0, 1.0));

        let out_rgb = linear_to_rec709(clamp(fg_lin, vec3<f32>(0.0), vec3<f32>(1.0)));
        return ChromaResult(out_rgb, matte, matte);
    }
    return ChromaResult(px_rgb, 1.0, 1.0);
}

fn eval_flex_crop_alpha(suv : vec2<f32>, aspect : f32) -> f32 {
    if (u.crop_top <= 0.0001 && u.crop_bottom <= 0.0001 &&
        u.crop_left <= 0.0001 && u.crop_right <= 0.0001 &&
        u.crop_radius <= 0.0001) {
        return 1.0;
    }
    let x0 = u.crop_left;
    let x1 = 1.0 - u.crop_right;
    let y0 = u.crop_top;
    let y1 = 1.0 - u.crop_bottom;
    if (x1 <= x0 + 0.001 || y1 <= y0 + 0.001) {
        return 0.0;
    }
    let cx = 0.5 * (x0 + x1);
    let cy = 0.5 * (y0 + y1);
    let eff_aspect = max(0.05, aspect * (max(u.scale_x, 1e-5) / max(u.scale_y, 1e-5)));
    let hw = 0.5 * (x1 - x0) * eff_aspect;
    let hh = 0.5 * (y1 - y0);
    let p = vec2<f32>((suv.x - cx) * eff_aspect, suv.y - cy);
    let rad = min(hw, hh) * clamp(u.crop_radius * 2.0, 0.0, 1.0);
    let d = sd_rounded_box(p, vec2<f32>(hw, hh), rad);
    return 1.0 - smoothstep(-0.0025, 0.0015, d);
}

fn canvas_to_layer_uv(canvas_uv : vec2<f32>, aspect : f32) -> vec2<f32> {
    let centered = canvas_uv - vec2<f32>(0.5 + u.offset_x, 0.5 + u.offset_y);
    let ax = centered.x * aspect;
    let ay = centered.y;
    let rx = (ax * u.layer_rot_cos + ay * u.layer_rot_sin) / max(aspect, 0.01);
    let ry = -ax * u.layer_rot_sin + ay * u.layer_rot_cos;
    var suv = vec2<f32>(rx / max(u.scale_x, 1e-5), ry / max(u.scale_y, 1e-5)) + vec2<f32>(0.5);
    if ((u.flags & 32u) != 0u) { suv.x = 1.0 - suv.x; }
    if ((u.flags & 64u) != 0u) { suv.y = 1.0 - suv.y; }
    return suv;
}

fn apply_stabilize_inv(layer_uv : vec2<f32>, aspect : f32) -> vec2<f32> {
    let sz = max(u.stab_zoom, 1e-5);
    let sdx = (layer_uv.x - 0.5 - u.stab_dx) * aspect;
    let sdy = layer_uv.y - 0.5 - u.stab_dy;
    let srx = (sdx * u.stab_rot_cos + sdy * u.stab_rot_sin) / (sz * max(aspect, 0.01));
    let sry = (-sdx * u.stab_rot_sin + sdy * u.stab_rot_cos) / sz;
    return vec2<f32>(srx + 0.5, sry + 0.5);
}

fn canvas_to_src_uv(canvas_uv : vec2<f32>, aspect : f32) -> vec2<f32> {
    return apply_stabilize_inv(canvas_to_layer_uv(canvas_uv, aspect), aspect);
}

fn soft_light_ch(b : f32, s : f32) -> f32 {
    if (s <= 0.5) {
        return b - (1.0 - 2.0 * s) * b * (1.0 - b);
    }
    let d = select(sqrt(max(b, 0.0)), ((16.0 * b - 12.0) * b + 4.0) * b, b <= 0.25);
    return b + (2.0 * s - 1.0) * (d - b);
}

fn apply_blend_mode(base : vec3<f32>, src : vec3<f32>, mode : u32) -> vec3<f32> {
    if (mode == 0u) { return src; }
    let b = clamp(base, vec3<f32>(0.0), vec3<f32>(1.0));
    let s = clamp(src, vec3<f32>(0.0), vec3<f32>(1.0));
    if (mode == 1u) { return b * s; }
    if (mode == 2u) { return vec3<f32>(1.0) - (vec3<f32>(1.0) - b) * (vec3<f32>(1.0) - s); }
    if (mode == 3u) { return min(b + s, vec3<f32>(1.0)); }
    if (mode == 4u) { return max(b, s); }
    if (mode == 5u) { return min(b, s); }
    if (mode == 6u) {
        let low = 2.0 * b * s;
        let high = vec3<f32>(1.0) - 2.0 * (vec3<f32>(1.0) - b) * (vec3<f32>(1.0) - s);
        return vec3<f32>(
            select(high.r, low.r, b.r <= 0.5),
            select(high.g, low.g, b.g <= 0.5),
            select(high.b, low.b, b.b <= 0.5)
        );
    }
    if (mode == 7u) {
        return vec3<f32>(
            soft_light_ch(b.r, s.r),
            soft_light_ch(b.g, s.g),
            soft_light_ch(b.b, s.b)
        );
    }
    return src;
}

fn sample_layer_alpha_at(canvas_uv : vec2<f32>, aspect : f32) -> f32 {
    let luv = canvas_to_layer_uv(canvas_uv, aspect);
    if (luv.x < 0.0 || luv.x > 1.0 || luv.y < 0.0 || luv.y > 1.0) {
        return 0.0;
    }
    let suv = apply_stabilize_inv(luv, aspect);
    if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) {
        return 0.0;
    }
    let ca = eval_flex_crop_alpha(luv, aspect);
    if (ca <= 0.001) { return 0.0; }
    var lpx : vec4<f32>;
    if (u.is_solid == 1u) {
        lpx = vec4<f32>(u.solid_r, u.solid_g, u.solid_b, u.solid_a);
    } else {
        lpx = textureSampleLevel(src_tex, lin_sampler, suv, 0.0);
    }
    let kr = eval_chroma_key_v2(lpx.rgb);
    let ma = eval_mask_alpha(luv, aspect);
    return clamp(lpx.a * kr.alpha * ma * ca, 0.0, 1.0);
}

fn sample_src_blurred(suv : vec2<f32>, r_y : f32, aspect : f32) -> vec4<f32> {
    if (u.is_solid == 1u) {
        return vec4<f32>(u.solid_r, u.solid_g, u.solid_b, u.solid_a);
    }
    if (r_y < 0.0005) {
        return textureSampleLevel(src_tex, lin_sampler, clamp(suv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
    }
    let rx = r_y / max(aspect, 0.1);
    let ry = r_y;
    let d = 0.70710678;
    var acc = textureSampleLevel(src_tex, lin_sampler, clamp(suv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.20;
    acc += textureSampleLevel(src_tex, lin_sampler, clamp(suv + vec2<f32>( rx * 0.5, 0.0), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.10;
    acc += textureSampleLevel(src_tex, lin_sampler, clamp(suv + vec2<f32>(-rx * 0.5, 0.0), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.10;
    acc += textureSampleLevel(src_tex, lin_sampler, clamp(suv + vec2<f32>(0.0,  ry * 0.5), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.10;
    acc += textureSampleLevel(src_tex, lin_sampler, clamp(suv + vec2<f32>(0.0, -ry * 0.5), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.10;
    acc += textureSampleLevel(src_tex, lin_sampler, clamp(suv + vec2<f32>( rx, 0.0), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.05;
    acc += textureSampleLevel(src_tex, lin_sampler, clamp(suv + vec2<f32>(-rx, 0.0), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.05;
    acc += textureSampleLevel(src_tex, lin_sampler, clamp(suv + vec2<f32>(0.0,  ry), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.05;
    acc += textureSampleLevel(src_tex, lin_sampler, clamp(suv + vec2<f32>(0.0, -ry), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.05;
    acc += textureSampleLevel(src_tex, lin_sampler, clamp(suv + vec2<f32>( rx * d,  ry * d), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.05;
    acc += textureSampleLevel(src_tex, lin_sampler, clamp(suv + vec2<f32>(-rx * d,  ry * d), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.05;
    acc += textureSampleLevel(src_tex, lin_sampler, clamp(suv + vec2<f32>( rx * d, -ry * d), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.05;
    acc += textureSampleLevel(src_tex, lin_sampler, clamp(suv + vec2<f32>(-rx * d, -ry * d), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.05;
    return acc;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
    let dims = textureDimensions(base_tex);
    if (gid.x >= dims.x || gid.y >= dims.y) {
        return;
    }

    var out_px : vec4<f32>;
    if ((u.flags & 1u) != 0u) {
        out_px = vec4<f32>(0.0, 0.0, 0.0, 1.0);
    } else {
        out_px = textureLoad(base_tex, vec2<i32>(gid.xy), 0);
    }
    let uv = (vec2<f32>(gid.xy) + vec2<f32>(0.5)) / vec2<f32>(dims);
    let aspect = f32(dims.x) / max(1.0, f32(dims.y));

    // BackgroundFill blur pass (flags bit4): cover-scales source to full canvas, blurs & dims smoothly,
    // honoring inherited wipe / transition alpha so incoming/outgoing transitions never flash background early.
    if ((u.flags & 16u) != 0u) {
        let btm = select(u.trans_mode, 1u, u.trans_mode == 0u && u.wipe_mode == 1u);
        let btp = clamp(select(u.trans_progress, u.wipe_progress, u.trans_mode == 0u && u.wipe_mode == 1u), 0.0, 1.0);
        let bsp = btp * btp * (3.0 - 2.0 * btp);
        var bg_a = clamp(u.opacity, 0.0, 1.0);
        if (btm == 1u && uv.x > bsp) {
            textureStore(dst_tex, vec2<i32>(gid.xy), out_px);
            return;
        } else if (btm == 15u && u.trans_outgoing == 0u) {
            let max_r = length(vec2<f32>(0.5 * aspect, 0.5)) + 0.02;
            let d = length(vec2<f32>((uv.x - 0.5) * aspect, uv.y - 0.5));
            let r = bsp * max_r;
            if (d > r + 0.015) { textureStore(dst_tex, vec2<i32>(gid.xy), out_px); return; }
            bg_a *= (1.0 - smoothstep(r - 0.015, r + 0.015, d));
        } else if (btm >= 3u && u.trans_outgoing == 0u) {
            bg_a *= bsp;
        } else if (btm >= 3u && u.trans_outgoing != 0u) {
            bg_a *= (1.0 - bsp);
        }
        let c_uv = (uv - vec2<f32>(0.5)) / vec2<f32>(max(u.scale_x, 1e-5), max(u.scale_y, 1e-5)) + vec2<f32>(0.5);
        let bpx = sample_src_blurred(c_uv, max(0.008, u.ds_blur), aspect);
        let dim_k = 1.0 - clamp(u.bg_blur_dim, 0.0, 0.95);
        let bg_rgb = bpx.rgb * dim_k;
        let out_rgb = bg_rgb * bg_a + out_px.rgb * (1.0 - bg_a);
        let out_a = bg_a + out_px.a * (1.0 - bg_a);
        textureStore(dst_tex, vec2<i32>(gid.xy), vec4<f32>(out_rgb, out_a));
        return;
    }

    // Clip-level DropShadow pre-pass (flags bit2)
    if ((u.flags & 4u) != 0u) {
        if ((u.wipe_mode == 1u || u.trans_mode == 1u) && uv.x > u.wipe_progress) {
            textureStore(dst_tex, vec2<i32>(gid.xy), out_px);
            return;
        }
        var acc_a = 0.0;
        if ((u.flags & 8u) != 0u) {
            acc_a = textureSampleLevel(src_tex, lin_sampler, uv, 0.0).r;
        } else {
            let sh_center = uv - vec2<f32>(u.ds_offset_x, u.ds_offset_y);
            let blur_y = max(0.0, u.ds_blur);
            if (blur_y < 0.0005) {
                acc_a = sample_layer_alpha_at(sh_center, aspect);
            } else {
                let rx = blur_y / max(aspect, 0.1);
                let ry = blur_y;
                let r_in_x = rx * 0.48;
                let r_in_y = ry * 0.48;
                let d = 0.70710678;
                acc_a += sample_layer_alpha_at(sh_center, aspect) * 0.20;
                acc_a += sample_layer_alpha_at(sh_center + vec2<f32>( r_in_x, 0.0), aspect) * 0.10;
                acc_a += sample_layer_alpha_at(sh_center + vec2<f32>(-r_in_x, 0.0), aspect) * 0.10;
                acc_a += sample_layer_alpha_at(sh_center + vec2<f32>(0.0,  r_in_y), aspect) * 0.10;
                acc_a += sample_layer_alpha_at(sh_center + vec2<f32>(0.0, -r_in_y), aspect) * 0.10;
                acc_a += sample_layer_alpha_at(sh_center + vec2<f32>( rx, 0.0), aspect) * 0.05;
                acc_a += sample_layer_alpha_at(sh_center + vec2<f32>(-rx, 0.0), aspect) * 0.05;
                acc_a += sample_layer_alpha_at(sh_center + vec2<f32>(0.0,  ry), aspect) * 0.05;
                acc_a += sample_layer_alpha_at(sh_center + vec2<f32>(0.0, -ry), aspect) * 0.05;
                acc_a += sample_layer_alpha_at(sh_center + vec2<f32>( rx * d,  ry * d), aspect) * 0.05;
                acc_a += sample_layer_alpha_at(sh_center + vec2<f32>(-rx * d,  ry * d), aspect) * 0.05;
                acc_a += sample_layer_alpha_at(sh_center + vec2<f32>( rx * d, -ry * d), aspect) * 0.05;
                acc_a += sample_layer_alpha_at(sh_center + vec2<f32>(-rx * d, -ry * d), aspect) * 0.05;
            }
        }
        let sh_a = clamp(acc_a * u.ds_opacity * u.opacity, 0.0, 1.0);
        let sh_rgb = vec3<f32>(u.ds_r, u.ds_g, u.ds_b);
        let out_rgb = sh_rgb * sh_a + out_px.rgb * (1.0 - sh_a);
        let out_a = sh_a + out_px.a * (1.0 - sh_a);
        textureStore(dst_tex, vec2<i32>(gid.xy), vec4<f32>(out_rgb, out_a));
        return;
    }

    // 32 Cinematic WGSL Transitions (zero overhead when trans_mode == 0u && wipe_mode == 0u)
    let tm = select(u.trans_mode, 1u, u.trans_mode == 0u && u.wipe_mode == 1u);
    let tp = clamp(select(u.trans_progress, u.wipe_progress, u.trans_mode == 0u && u.wipe_mode == 1u), 0.0, 1.0);
    let sp = tp * tp * (3.0 - 2.0 * tp);

    var eff_uv = uv;
    var trans_alpha = 1.0;
    var trans_blur = 0.0;
    var trans_motion_x = 0.0;
    var trans_radial = 0.0;
    var trans_rgb_split = 0.0;
    var trans_add_rgb = vec3<f32>(0.0);

    if (tm == 1u) {
        // 1: Wipe
        if (uv.x > sp) {
            textureStore(dst_tex, vec2<i32>(gid.xy), out_px);
            return;
        }
    } else if (tm == 3u || tm == 4u) {
        // 3: WhipPanLeft, 4: WhipPanRight
        let dir = select(1.0, -1.0, tm == 3u);
        let bell = sin(tp * 3.14159265);
        trans_motion_x = bell * 0.055;
        if (u.trans_outgoing != 0u) {
            eff_uv.x = uv.x - dir * sp;
        } else {
            eff_uv.x = uv.x + dir * (1.0 - sp);
        }
    } else if (tm == 5u) {
        // 5: AnticipationZoom
        let bell = sin(tp * 3.14159265);
        trans_radial = bell * 0.025;
        if (u.trans_outgoing != 0u) {
            let z = 1.0 - 0.08 * sin(tp * 3.14159265) + 0.42 * tp * tp;
            eff_uv = (uv - vec2<f32>(0.5)) / max(0.2, z) + vec2<f32>(0.5);
        } else {
            let z = 1.0 + 0.42 * (1.0 - sp);
            eff_uv = (uv - vec2<f32>(0.5)) / max(0.2, z) + vec2<f32>(0.5);
            trans_alpha = smoothstep(0.15, 0.85, tp);
        }
    } else if (tm == 6u) {
        // 6: ImpactShake
        let bell = sin(tp * 3.14159265);
        let s = bell * bell;
        let ox = sin(tp * 47.0 + u.time_sec * 13.0) * 0.042 * s;
        let oy = cos(tp * 53.0 + u.time_sec * 17.0) * 0.032 * s;
        eff_uv = (uv - vec2<f32>(0.5)) / (1.0 + 0.08 * s) + vec2<f32>(0.5 + ox, 0.5 + oy);
        trans_rgb_split = 0.014 * s;
        if (u.trans_outgoing == 0u) {
            trans_alpha = smoothstep(0.30, 0.70, tp);
        }
    } else if (tm == 7u) {
        // 7: RackFocus
        let bell = sin(tp * 3.14159265);
        trans_blur = bell * 0.040;
        if (u.trans_outgoing == 0u) {
            trans_alpha = smoothstep(0.22, 0.78, tp);
        }
    } else if (tm == 8u) {
        // 8: BurnDissolve
        let n = hash12(floor(uv * vec2<f32>(64.0, 36.0)) * 0.17) * 0.25 +
                0.75 * (0.5 + 0.5 * sin(uv.x * 11.0 + uv.y * 7.0));
        let edge = tp * 1.35 - n * 0.35;
        if (u.trans_outgoing == 0u) {
            trans_alpha = smoothstep(0.0, 0.28, edge);
            let glow_band = exp(-pow((edge - 0.14) * 9.0, 2.0)) * sin(tp * 3.14159265);
            trans_add_rgb = vec3<f32>(1.0, 0.45, 0.08) * glow_band * 1.1;
        }
    } else if (tm == 9u) {
        // 9: PageCurl
        if (u.trans_outgoing == 0u) {
            let diag = (uv.x * 0.75 + uv.y * 0.25);
            let fold = sp * 1.15 - 0.075;
            if (diag > fold + 0.05) {
                textureStore(dst_tex, vec2<i32>(gid.xy), out_px);
                return;
            }
            let d_fold = fold - diag;
            trans_alpha = smoothstep(-0.04, 0.03, d_fold);
            let curl_hi = exp(-pow(d_fold * 22.0, 2.0)) * 0.35;
            trans_add_rgb = vec3<f32>(curl_hi);
        }
    } else if (tm == 10u) {
        // 10: GlitchCut
        let bell = sin(tp * 3.14159265);
        let row = floor(uv.y * 24.0);
        let rn = hash12(vec2<f32>(row, floor(tp * 16.0) + 5.0));
        eff_uv.x = uv.x + select(0.0, (rn - 0.5) * 0.14 * bell, rn > 0.48);
        trans_rgb_split = 0.022 * bell;
        if (u.trans_outgoing == 0u) {
            let cut_mask = select(0.0, 1.0, tp + (rn - 0.5) * 0.28 > 0.5);
            trans_alpha = cut_mask;
        }
    } else if (tm == 11u) {
        // 11: FlashWhite
        let flash = exp(-pow((tp - 0.5) * 5.2, 2.0));
        trans_add_rgb = vec3<f32>(flash * 1.15);
        if (u.trans_outgoing == 0u) {
            trans_alpha = smoothstep(0.35, 0.65, tp);
        }
    } else if (tm == 12u) {
        // 12: ZoomBlur
        let bell = sin(tp * 3.14159265);
        trans_radial = bell * 0.055;
        let z = select(1.0 + 0.25 * (1.0 - sp), 1.0 + 0.25 * sp, u.trans_outgoing != 0u);
        eff_uv = (uv - vec2<f32>(0.5)) / max(0.2, z) + vec2<f32>(0.5);
        if (u.trans_outgoing == 0u) {
            trans_alpha = smoothstep(0.18, 0.82, tp);
        }
    } else if (tm == 13u) {
        // 13: SlideLeft
        if (u.trans_outgoing != 0u) {
            eff_uv.x = uv.x + sp;
        } else {
            eff_uv.x = uv.x - (1.0 - sp);
        }
    } else if (tm == 14u) {
        // 14: SlideUp
        if (u.trans_outgoing != 0u) {
            eff_uv.y = uv.y + sp;
        } else {
            eff_uv.y = uv.y - (1.0 - sp);
        }
    } else if (tm == 15u) {
        // 15: IrisCircle
        if (u.trans_outgoing == 0u) {
            let max_r = length(vec2<f32>(0.5 * aspect, 0.5)) + 0.02;
            let d = length(vec2<f32>((uv.x - 0.5) * aspect, uv.y - 0.5));
            let r = sp * max_r;
            if (d > r + 0.015) {
                textureStore(dst_tex, vec2<i32>(gid.xy), out_px);
                return;
            }
            trans_alpha = 1.0 - smoothstep(r - 0.015, r + 0.015, d);
        }
    } else if (tm == 16u) {
        // 16: WipeRight
        if (u.trans_outgoing == 0u && (1.0 - uv.x) > sp) {
            textureStore(dst_tex, vec2<i32>(gid.xy), out_px);
            return;
        }
    } else if (tm == 17u) {
        // 17: WipeUp
        if (u.trans_outgoing == 0u && (1.0 - uv.y) > sp) {
            textureStore(dst_tex, vec2<i32>(gid.xy), out_px);
            return;
        }
    } else if (tm == 18u) {
        // 18: WipeDown
        if (u.trans_outgoing == 0u && uv.y > sp) {
            textureStore(dst_tex, vec2<i32>(gid.xy), out_px);
            return;
        }
    } else if (tm == 19u) {
        // 19: DiagonalWipe
        let d_uv = (uv.x + uv.y) * 0.5;
        if (u.trans_outgoing == 0u && d_uv > sp) {
            textureStore(dst_tex, vec2<i32>(gid.xy), out_px);
            return;
        }
    } else if (tm == 20u) {
        // 20: SlideRight
        eff_uv.x = select(uv.x + (1.0 - sp), uv.x - sp, u.trans_outgoing != 0u);
    } else if (tm == 21u) {
        // 21: SlideDown
        eff_uv.y = select(uv.y + (1.0 - sp), uv.y - sp, u.trans_outgoing != 0u);
    } else if (tm == 22u) {
        // 22: ZoomOut
        let z = select(0.58 + 0.42 * sp, 1.0 - 0.42 * sp, u.trans_outgoing != 0u);
        eff_uv = (uv - vec2<f32>(0.5)) / max(0.2, z) + vec2<f32>(0.5);
        if (u.trans_outgoing == 0u) { trans_alpha = smoothstep(0.15, 0.85, tp); }
    } else if (tm == 23u) {
        // 23: SpinBlur
        let bell = sin(tp * 3.14159265);
        let dir = select(-1.0, 1.0, u.trans_outgoing != 0u);
        let ang = bell * 0.55 * dir;
        let ca = cos(ang);
        let sa = sin(ang);
        let p = (uv - vec2<f32>(0.5)) * vec2<f32>(aspect, 1.0);
        let rp = vec2<f32>(p.x * ca - p.y * sa, p.x * sa + p.y * ca) / vec2<f32>(aspect, 1.0);
        eff_uv = rp + vec2<f32>(0.5);
        trans_radial = bell * 0.045;
        if (u.trans_outgoing == 0u) { trans_alpha = smoothstep(0.18, 0.82, tp); }
    } else if (tm == 24u) {
        // 24: CrossZoom
        let bell = sin(tp * 3.14159265);
        let z = select(1.0 + 0.85 * (1.0 - sp) * (1.0 - sp), 1.0 + 0.85 * sp * sp, u.trans_outgoing != 0u);
        eff_uv = (uv - vec2<f32>(0.5)) / max(0.2, z) + vec2<f32>(0.5);
        trans_radial = bell * 0.06;
        if (u.trans_outgoing == 0u) { trans_alpha = smoothstep(0.25, 0.75, tp); }
    } else if (tm == 25u) {
        // 25: LightLeakCut
        let bell = sin(tp * 3.14159265);
        let d_leak = length(uv - vec2<f32>(0.2 + 0.6 * sp, 0.3));
        let flare = exp(-d_leak * d_leak * 3.5) * bell;
        trans_add_rgb = vec3<f32>(1.0, 0.58, 0.22) * (flare * 0.85 + bell * 0.28);
        if (u.trans_outgoing == 0u) { trans_alpha = smoothstep(0.20, 0.80, tp); }
    } else if (tm == 26u) {
        // 26: LumaFade
        if (u.trans_outgoing == 0u) {
            let l_pattern = hash12(floor(uv * vec2<f32>(48.0, 27.0))) * 0.14 + 0.43 * (uv.x + uv.y);
            trans_alpha = smoothstep(l_pattern - 0.18, l_pattern + 0.18, tp * 1.36 - 0.18);
        }
    } else if (tm == 27u) {
        // 27: PixelateCut
        let bell = sin(tp * 3.14159265);
        if (bell > 0.05) {
            let cells = max(10.0, mix(140.0, 12.0, bell));
            let grid = vec2<f32>(cells * aspect, cells);
            eff_uv = (floor(uv * grid) + vec2<f32>(0.5)) / grid;
        }
        if (u.trans_outgoing == 0u) { trans_alpha = smoothstep(0.30, 0.70, tp); }
    } else if (tm == 28u) {
        // 28: SplitHorizontal
        if (u.trans_outgoing == 0u) {
            let d = abs(uv.y - 0.5) * 2.0;
            if (d > sp + 0.02) { textureStore(dst_tex, vec2<i32>(gid.xy), out_px); return; }
            trans_alpha = 1.0 - smoothstep(sp - 0.02, sp + 0.02, d);
        }
    } else if (tm == 29u) {
        // 29: SplitVertical
        if (u.trans_outgoing == 0u) {
            let d = abs(uv.x - 0.5) * 2.0;
            if (d > sp + 0.02) { textureStore(dst_tex, vec2<i32>(gid.xy), out_px); return; }
            trans_alpha = 1.0 - smoothstep(sp - 0.02, sp + 0.02, d);
        }
    } else if (tm == 30u) {
        // 30: DiamondIris
        if (u.trans_outgoing == 0u) {
            let d = abs(uv.x - 0.5) + abs(uv.y - 0.5);
            let lim = sp * 1.05;
            if (d > lim + 0.02) { textureStore(dst_tex, vec2<i32>(gid.xy), out_px); return; }
            trans_alpha = 1.0 - smoothstep(lim - 0.02, lim + 0.02, d);
        }
    } else if (tm == 31u) {
        // 31: RgbGlitchCut
        let bell = sin(tp * 3.14159265);
        let row = floor(uv.y * 28.0);
        let rn = hash12(vec2<f32>(row, floor(tp * 18.0) + 9.0));
        eff_uv.x = uv.x + select(0.0, (rn - 0.5) * 0.16 * bell, rn > 0.44);
        trans_rgb_split = 0.036 * bell;
        if (u.trans_outgoing == 0u) { trans_alpha = smoothstep(0.32, 0.68, tp); }
    }

    let layer_uv = canvas_to_layer_uv(eff_uv, aspect);
    let src_uv = apply_stabilize_inv(layer_uv, aspect);

    // Optional soft drop shadow under masked clip
    if (mask_stack.header.x > 0u || (u.mask_on == 1u && u.mask_keep_outside == 0u && u.mask_shadow > 0.5)) {
        let sh_uv = layer_uv - vec2<f32>(0.0, 0.012);
        if (sh_uv.x >= -0.05 && sh_uv.x <= 1.05 && sh_uv.y >= -0.05 && sh_uv.y <= 1.05) {
            let sh_a = eval_mask_shadow_alpha(sh_uv, aspect);
            if (sh_a > 0.0005) {
                out_px = vec4<f32>(out_px.rgb * (1.0 - sh_a), out_px.a);
            }
        }
    }

    if (layer_uv.x < 0.0 || layer_uv.x > 1.0 || layer_uv.y < 0.0 || layer_uv.y > 1.0 ||
        src_uv.x < 0.0 || src_uv.x > 1.0 || src_uv.y < 0.0 || src_uv.y > 1.0) {
        textureStore(dst_tex, vec2<i32>(gid.xy), out_px);
        return;
    }

    let crop_alpha = eval_flex_crop_alpha(layer_uv, aspect);
    if (crop_alpha <= 0.001) {
        textureStore(dst_tex, vec2<i32>(gid.xy), out_px);
        return;
    }

    var layer_px : vec4<f32>;
    if (u.is_solid == 1u) {
        layer_px = vec4<f32>(u.solid_r, u.solid_g, u.solid_b, u.solid_a);
    } else if (trans_blur > 0.0005) {
        layer_px = sample_src_blurred(src_uv, trans_blur, aspect);
    } else if (trans_motion_x > 0.0005) {
        var acc = textureSampleLevel(src_tex, lin_sampler, src_uv, 0.0) * 0.30;
        acc += textureSampleLevel(src_tex, lin_sampler, clamp(src_uv + vec2<f32>( trans_motion_x * 0.5, 0.0), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.20;
        acc += textureSampleLevel(src_tex, lin_sampler, clamp(src_uv + vec2<f32>(-trans_motion_x * 0.5, 0.0), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.20;
        acc += textureSampleLevel(src_tex, lin_sampler, clamp(src_uv + vec2<f32>( trans_motion_x, 0.0), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.15;
        acc += textureSampleLevel(src_tex, lin_sampler, clamp(src_uv + vec2<f32>(-trans_motion_x, 0.0), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0) * 0.15;
        layer_px = acc;
    } else if (trans_radial > 0.0005) {
        let dir = src_uv - vec2<f32>(0.5);
        var acc = vec4<f32>(0.0);
        for (var i : i32 = 0; i < 5; i = i + 1) {
            let f = 1.0 - (f32(i) * 0.25) * trans_radial * 5.0;
            let ruv = clamp(vec2<f32>(0.5) + dir * f, vec2<f32>(0.0), vec2<f32>(1.0));
            acc += textureSampleLevel(src_tex, lin_sampler, ruv, 0.0) * 0.20;
        }
        layer_px = acc;
    } else if (trans_rgb_split > 0.0005) {
        let c_g = textureSampleLevel(src_tex, lin_sampler, src_uv, 0.0);
        let c_r = textureSampleLevel(src_tex, lin_sampler, clamp(src_uv + vec2<f32>(trans_rgb_split, 0.0), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).r;
        let c_b = textureSampleLevel(src_tex, lin_sampler, clamp(src_uv - vec2<f32>(trans_rgb_split, 0.0), vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).b;
        layer_px = vec4<f32>(c_r, c_g.g, c_b, c_g.a);
    } else {
        layer_px = textureSampleLevel(src_tex, lin_sampler, src_uv, 0.0);
    }

    // Chroma key V1 / V2 (optical key_color, shadows, levels, unmix, spill, restore, view_matte)
    let chroma_res = eval_chroma_key_v2(layer_px.rgb);
    layer_px = vec4<f32>(chroma_res.rgb, layer_px.a);
    let key_alpha = chroma_res.alpha;

    // Multi-mask SDF stack (or legacy single rounded feather mask)
    let mask_alpha = eval_mask_alpha(layer_uv, aspect);

    // View Matte diagnostic mode: bypass LUT & blend mode, output monochrome matte directly
    if (u.key_mode == 3u && u.key_view_matte != 0u) {
        let diag_a = clamp(layer_px.a * mask_alpha * crop_alpha * trans_alpha * u.opacity, 0.0, 1.0);
        let diag_rgb = vec3<f32>(chroma_res.matte);
        let out_rgb = diag_rgb * diag_a + out_px.rgb * (1.0 - diag_a);
        let out_a = diag_a + out_px.a * (1.0 - diag_a);
        textureStore(dst_tex, vec2<i32>(gid.xy), vec4<f32>(out_rgb, out_a));
        return;
    }

    // Apply unified 32^3 or 64^3 3D LUT (36 Looks/.cube + Grade + Hue/Sat + Levels), bypassed when identity
    var graded = layer_px.rgb;
    if ((u.flags & 2u) == 0u) {
        let lut_n = max(2.0, f32(textureDimensions(lut_tex).x));
        let l_scale = (lut_n - 1.0) / lut_n;
        let l_off = 0.5 / lut_n;
        let lut_uvw = clamp(layer_px.rgb, vec3<f32>(0.0), vec3<f32>(1.0)) * l_scale + vec3<f32>(l_off);
        graded = textureSampleLevel(lut_tex, lin_sampler, lut_uvw, 0.0).rgb;
    }

    graded = clamp(graded + trans_add_rgb, vec3<f32>(0.0), vec3<f32>(1.0));
    let blended = apply_blend_mode(out_px.rgb, graded, u.blend_mode);
    let eff_fg = mix(graded, blended, clamp(out_px.a, 0.0, 1.0));
    let alpha = clamp(layer_px.a * key_alpha * mask_alpha * crop_alpha * trans_alpha * u.opacity, 0.0, 1.0);
    let out_rgb = eff_fg * alpha + out_px.rgb * (1.0 - alpha);
    let out_a = alpha + out_px.a * (1.0 - alpha);

    textureStore(dst_tex, vec2<i32>(gid.xy), vec4<f32>(out_rgb, out_a));
}
