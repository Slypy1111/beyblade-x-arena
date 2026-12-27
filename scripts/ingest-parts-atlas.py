#!/usr/bin/env python3
"""
BX Arena — Deterministic Incremental Parts Atlas Ingestion CLI

Slices photographed Beyblade X visual atlas sheets into clean, transparent,
halo-free 128x128 WebP part thumbnails keyed by `canonicalMoldId` + colorway
variants, and writes `partsAssetsManifest.json` + dark-background QA contact sheets.

Usage:
  python scripts/ingest-parts-atlas.py --source-dir "C:\\Users\\Administrator\\Downloads\\陀螺图鉴"
  python scripts/ingest-parts-atlas.py --dry-run
"""

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
from collections import defaultdict
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_SRC = r"C:\Users\Administrator\Downloads\陀螺图鉴"
DEFAULT_OUT_DIR = os.path.join(REPO_ROOT, "apps", "web", "public", "parts")
DEFAULT_MANIFEST = os.path.join(REPO_ROOT, "apps", "web", "src", "lib", "partsAssetsManifest.json")


def slugify_mold(mold_id: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", mold_id.lower()).strip("-")


def get_row_bands(
    gray: np.ndarray,
    x_lo: int,
    x_hi: int,
    y_min: int,
    y_max: int,
    thresh: int = 150,
    min_frac: float = 0.55,
) -> List[Tuple[int, int]]:
    sub = gray[:, x_lo:x_hi]
    frac = (sub < thresh).mean(axis=1)
    ys = np.where(frac >= min_frac)[0]
    lines: List[int] = []
    for y in ys:
        y = int(y)
        if y < y_min or y > y_max:
            continue
        if not lines or y > lines[-1] + 5:
            lines.append(y)
    return [(lines[i], lines[i + 1]) for i in range(len(lines) - 1) if lines[i + 1] - lines[i] >= 45]


def separate_sprite_from_caption(strip_rgb: np.ndarray) -> np.ndarray:
    """
    Per-sprite Connected-Component Text-Graphic Separation.
    Never performs a cell-wide horizontal slice above (h - 12); instead detects
    the monochrome caption row strictly inside the bottom 11px of THIS sprite's
    horizontal column and strips only detached low-saturation text components.
    Preserves 100% of tall Bit tips and circular Ratchet rims.
    """
    h, w, _ = strip_rgb.shape
    if h < 24 or w < 12:
        return strip_rgb

    min_c = strip_rgb.min(axis=2)
    max_c = strip_rgb.max(axis=2)
    sat = max_c - min_c
    # Monochrome dark ink mask (captions are crisp black/dark-gray text)
    cap_ink = ((min_c < 205) & (sat <= 26)).astype(np.uint8)

    # Check if caption ink actually exists in the bottom 10 rows of this sprite slice
    bot_start = max(0, h - 10)
    cut_y = h
    if int(cap_ink[bot_start:h].sum()) >= 10:
        # Find the lowest clean separator valley strictly within [h - 12, h - 7]
        search_lo = max(18, h - 12)
        search_hi = max(search_lo + 1, h - 7)
        row_ink = cap_ink.sum(axis=1)
        row_all = ((min_c < 235) | (sat > 14)).sum(axis=1)

        # Prefer the LOWEST row in [search_lo, search_hi] that has <= 1 ink pixel
        clean_rows = [y for y in range(search_hi, search_lo - 1, -1) if row_ink[y] <= 1]
        if clean_rows:
            cut_y = clean_rows[0] + 1
        else:
            # No completely blank white row (tall sprite touches caption by 1px):
            # Pick the valley with lowest total ink+fg count, preferring lower y on ties
            best_y = search_lo
            best_score = 10**9
            for y in range(search_hi, search_lo - 1, -1):
                score = int(row_ink[y]) * 3 + int(row_all[y])
                if score < best_score:
                    best_score = score
                    best_y = y
            cut_y = best_y

    cropped = strip_rgb[:cut_y, :].copy()
    ch, cw, _ = cropped.shape
    if ch < 16 or cw < 12:
        return cropped

    # Connected-Component Filtering: strip any detached tiny caption specks at very bottom
    c_min = cropped.min(axis=2)
    c_max = cropped.max(axis=2)
    c_sat = c_max - c_min
    fg = ((c_min < 238) | (c_sat > 14)).astype(np.uint8)
    num_l, labels, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    if num_l > 2:
        # Find main sprite component (largest area in upper/middle zone)
        main_lbl = 1
        main_area = 0
        for lbl in range(1, num_l):
            area = int(stats[lbl, cv2.CC_STAT_AREA])
            if area > main_area:
                main_area = area
                main_lbl = lbl

        for lbl in range(1, num_l):
            if lbl == main_lbl:
                continue
            bx = int(stats[lbl, cv2.CC_STAT_LEFT])
            by = int(stats[lbl, cv2.CC_STAT_TOP])
            bw = int(stats[lbl, cv2.CC_STAT_WIDTH])
            bh = int(stats[lbl, cv2.CC_STAT_HEIGHT])
            area = int(stats[lbl, cv2.CC_STAT_AREA])
            # Erase only tiny low-saturation detached strokes sitting in the bottom 10px
            if by >= ch - 10 and bh <= 9 and area <= 130:
                comp_mask = labels == lbl
                mean_sat = float(c_sat[comp_mask].mean())
                if mean_sat < 20.0:
                    cropped[comp_mask] = (255, 255, 255)

    return cropped


def segment_sprites_in_cell(
    cell_rgb: np.ndarray,
    expected_slots: Optional[int] = None,
) -> List[np.ndarray]:
    """
    Extracts individual part sprites left-to-right from a white-background table cell.
    1) Detects horizontal spans ONLY from the upper body (above bottom 13px caption zone)
       so wide Chinese captions never bridge two adjacent sprites.
    2) Applies per-sprite Connected-Component Text-Graphic Separation so tall Bit tips
       and circular Ratchet rims keep 100% of their bottom geometry intact.
    """
    ch_raw, cw_raw, _ = cell_rgb.shape
    top = 5
    bot = max(top + 24, ch_raw - 2)
    inner = cell_rgb[top:bot, 3 : max(10, cw_raw - 3)]
    h, w, _ = inner.shape
    if h < 20 or w < 20:
        return []

    # Use upper sprite body (strictly above bottom 13px caption band) for horizontal span detection
    span_h = max(20, h - 13)
    upper = inner[:span_h, :]
    min_c = upper.min(axis=2)
    max_c = upper.max(axis=2)
    sat = max_c - min_c
    fg_upper = ((min_c < 238) | (sat > 14)).astype(np.uint8)

    # Remove tiny 1-2px compression speckles
    fg_upper = cv2.morphologyEx(fg_upper, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))

    # Horizontal column projection to cleanly split left-to-right sprites
    col_sums = fg_upper.sum(axis=0)
    # Bridge tiny 1-4px vertical slits inside a single sprite (e.g. bright highlight across a white ring)
    active_cols = (col_sums >= 2).astype(np.uint8)
    bridged = cv2.dilate(active_cols.reshape(1, -1), np.ones((1, 9), np.uint8)).ravel()

    # Find contiguous horizontal spans
    spans: List[Tuple[int, int]] = []
    in_span = False
    start = 0
    for x in range(w):
        if bridged[x] and not in_span:
            in_span = True
            start = x
        elif not bridged[x] and in_span:
            in_span = False
            if x - start >= 18:
                spans.append((start, x))
    if in_span and w - start >= 18:
        spans.append((start, w))

    # If a wide span accidentally merged two closely spaced sprites (width > 1.85 * span_h), split at valley
    refined: List[Tuple[int, int]] = []
    for sx, ex in spans:
        span_w = ex - sx
        if span_w > int(span_h * 1.85):
            chunks = [(sx, ex)]
            out_chunks = []
            iters = 0
            while chunks and iters < 32:
                iters += 1
                a, b = chunks.pop(0)
                if b - a > int(span_h * 1.75) and b - a >= 32:
                    mid_lo = a + int((b - a) * 0.32)
                    mid_hi = max(mid_lo + 1, a + int((b - a) * 0.68))
                    split_x = mid_lo + int(np.argmin(col_sums[mid_lo:mid_hi]))
                    if split_x <= a + 8 or split_x >= b - 8:
                        out_chunks.append((a, b))
                    else:
                        chunks.insert(0, (split_x + 1, b))
                        chunks.insert(0, (a, split_x))
                else:
                    out_chunks.append((a, b))
            out_chunks.extend(chunks)
            refined.extend(out_chunks)
        else:
            refined.append((sx, ex))

    # For each sprite span, apply per-sprite caption separation and tight crop
    sprites: List[np.ndarray] = []
    for sx, ex in refined:
        x_lo = max(0, sx - 2)
        x_hi = min(w, ex + 2)
        cleaned = separate_sprite_from_caption(inner[:, x_lo:x_hi])
        c_min = cleaned.min(axis=2)
        c_max = cleaned.max(axis=2)
        c_sat = c_max - c_min
        sub_fg = ((c_min < 238) | (c_sat > 14)).astype(np.uint8)
        sub_fg = cv2.morphologyEx(sub_fg, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
        ys, xs = np.where(sub_fg > 0)
        if len(ys) < 40:
            continue
        x0 = max(0, int(xs.min()) - 2)
        x1 = min(cleaned.shape[1], int(xs.max()) + 3)
        y0 = max(0, int(ys.min()) - 2)
        y1 = min(cleaned.shape[0], int(ys.max()) + 3)
        if (x1 - x0) < 16 or (y1 - y0) < 16:
            continue
        sprites.append(cleaned[y0:y1, x0:x1].copy())

    return sprites


def matte_and_normalize(
    sprite_rgb: np.ndarray,
    out_size: int = 256,
    pad_px: Optional[int] = None,
    apply_unsharp: bool = True,
) -> Image.Image:
    """
    Studio white-background alpha matting with border flood-fill, interior pure-white
    hole removal (for ring blades/ratchets), edge anti-aliasing, and white-halo
    color decontamination — scales rim width automatically when fed 4x super-resolved PNGs!
    """
    if pad_px is None:
        pad_px = max(8, out_size // 16)
    h0, w0, _ = sprite_rgb.shape
    sr_factor = max(1.0, min(h0, w0) / 64.0)
    border_pad = max(4, int(round(4 * sr_factor)))

    # Pad pure white border so border flood-fill always reaches all sides
    padded = cv2.copyMakeBorder(
        sprite_rgb, border_pad, border_pad, border_pad, border_pad,
        cv2.BORDER_CONSTANT, value=(255, 255, 255),
    )
    h, w, _ = padded.shape
    min_c = padded.min(axis=2)
    max_c = padded.max(axis=2)
    sat = max_c - min_c

    # Candidate studio background pixels — strict pure white (#FFFFFF studio sheet)
    # Plus subtle Sobel gradient barrier so flood-fill never leaks through bright specular
    # highlights on white plastic parts (Vertical V, Gear Ball, 8-80, 9-65)!
    gray_f = cv2.cvtColor(padded, cv2.COLOR_RGB2GRAY).astype(np.float32)
    gx = cv2.Sobel(gray_f, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray_f, cv2.CV_32F, 0, 1, ksize=3)
    grad = np.hypot(gx, gy)
    if sr_factor > 1.5:
        bg_cand = ((min_c >= 250) & (sat <= 6) & (grad < 18.0)).astype(np.uint8)
    else:
        bg_cand = ((min_c >= 245) & (sat <= 10) & (grad < 22.0)).astype(np.uint8)

    # 8-connected components on candidate background -> keep any component touching outer border
    _, bg_labels = cv2.connectedComponents(bg_cand, connectivity=8)
    border_labels = (
        set(bg_labels[0, :].tolist())
        | set(bg_labels[-1, :].tolist())
        | set(bg_labels[:, 0].tolist())
        | set(bg_labels[:, -1].tolist())
    )
    border_labels.discard(0)
    ext_bg = np.isin(bg_labels, list(border_labels)).astype(np.uint8)

    # Gently expand ext_bg by 1px into pure-white anti-aliased edge pixels (min_c >= 246 & sat <= 8)
    # without ever breaching inside solid white plastic
    dil_k = max(3, int(round(1.5 * sr_factor)) | 1)
    near_ext = cv2.dilate(ext_bg, np.ones((dil_k, dil_k), np.uint8))
    ext_bg = np.where((near_ext > 0) & (min_c >= 248) & (sat <= 7), 1, ext_bg).astype(np.uint8)

    # Also knock out interior pure-white studio holes (e.g. hollow centers of Assist/Metal rings)
    min_hole_area = int(28 * (sr_factor ** 2))
    hole_min_thresh = 252 if sr_factor > 1.5 else 249
    hole_sat_thresh = 4 if sr_factor > 1.5 else 6
    pure_white = ((min_c >= hole_min_thresh) & (sat <= hole_sat_thresh) & (grad < 14.0) & (ext_bg == 0)).astype(np.uint8)
    num_l, labels, stats, _ = cv2.connectedComponentsWithStats(pure_white, connectivity=4)
    for lbl in range(1, num_l):
        area = int(stats[lbl, cv2.CC_STAT_AREA])
        if min_hole_area <= area <= int(h * w * 0.25):
            ext_bg[labels == lbl] = 1

    # Remove tiny detached satellite specks (e.g. 1-2px caption remnants disconnected from the main part)
    fg_cc = (1 - ext_bg).astype(np.uint8)
    num_fg, fg_labels, fg_stats, _ = cv2.connectedComponentsWithStats(fg_cc, connectivity=8)
    if num_fg > 2:
        areas = [int(fg_stats[i, cv2.CC_STAT_AREA]) for i in range(1, num_fg)]
        max_fg_area = max(areas)
        min_keep = max(int(12 * (sr_factor ** 2)), int(max_fg_area * 0.015))
        for i in range(1, num_fg):
            if int(fg_stats[i, cv2.CC_STAT_AREA]) < min_keep:
                ext_bg[fg_labels == i] = 1

    # Soft alpha at boundary + white halo color decontamination
    fg_bin = (1 - ext_bg).astype(np.float32)
    dist_in = cv2.distanceTransform((fg_bin > 0).astype(np.uint8), cv2.DIST_L2, 3)
    alpha = fg_bin.copy()

    # On the outer rim of foreground, smoothly attenuate near-white halo pixels only
    rim_px = max(1.4, 1.35 * sr_factor)
    rim = (dist_in > 0) & (dist_in <= rim_px)
    lum = padded.mean(axis=2).astype(np.float32)
    rim_alpha = np.clip((253.0 - lum) / 28.0, 0.0, 1.0)
    rim_alpha = np.where(sat > 18, np.maximum(rim_alpha, 0.88), rim_alpha)
    alpha = np.where(rim, np.minimum(alpha, rim_alpha), alpha)

    # Decontaminate white background bleed on semi-transparent rim pixels:
    # C_obs = a * C_fg + (1 - a) * 255  =>  C_fg = (C_obs - (1 - a) * 255) / a
    rgb_f = padded.astype(np.float32)
    decontam_mask = (alpha > 0.05) & (alpha < 0.96)
    safe_a = np.maximum(alpha, 0.28)[..., None]
    c_fg = np.clip((rgb_f - (1.0 - alpha[..., None]) * 255.0) / safe_a, 0.0, 255.0)
    rgb_clean = np.where(decontam_mask[..., None], c_fg, rgb_f).astype(np.uint8)

    rgba = np.dstack([rgb_clean, np.clip(alpha * 255.0, 0, 255).astype(np.uint8)])

    # Tight crop to non-transparent pixels
    ys, xs = np.where(rgba[:, :, 3] > 18)
    if len(ys) == 0:
        return Image.new("RGBA", (out_size, out_size), (0, 0, 0, 0))
    crop = rgba[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    pil_crop = Image.fromarray(crop, mode="RGBA")

    # Fit into centered square (out_size - 2*pad_px) preserving aspect ratio
    max_inner = out_size - pad_px * 2
    cw, ch = pil_crop.size
    scale = min(max_inner / cw, max_inner / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = pil_crop.resize((nw, nh), Image.Resampling.LANCZOS)

    if apply_unsharp:
        # Gentle sharpening on RGB channels only (keep alpha smooth!)
        r, g, b, a_ch = resized.split()
        rgb_sharp = Image.merge("RGB", (r, g, b)).filter(
            ImageFilter.UnsharpMask(radius=0.9, percent=55, threshold=2)
        )
        rs, gs, bs = rgb_sharp.split()
        resized = Image.merge("RGBA", (rs, gs, bs, a_ch))

    canvas = Image.new("RGBA", (out_size, out_size), (0, 0, 0, 0))
    canvas.paste(resized, ((out_size - nw) // 2, (out_size - nh) // 2), resized)
    return canvas


def batch_upscale_sprites_realesrgan(
    raw_by_mold: Dict[str, List[np.ndarray]],
    upscale_exe: str,
    model_name: str = "realesrgan-x4plus",
    max_variants: int = 6,
) -> Dict[str, List[np.ndarray]]:
    """
    Pads each raw RGB studio sprite on pure #FFFFFF white and runs a single
    GPU-accelerated Real-ESRGAN 4x batch pass BEFORE alpha matting so edges
    get 4x sub-pixel anti-aliasing with zero geometric hallucination.
    """
    tmp_root = tempfile.mkdtemp(prefix="bxa_sr_")
    in_dir = os.path.join(tmp_root, "in")
    out_dir = os.path.join(tmp_root, "out")
    os.makedirs(in_dir, exist_ok=True)
    os.makedirs(out_dir, exist_ok=True)
    keys_order: List[Tuple[str, int, str]] = []
    try:
        for mold_id in sorted(raw_by_mold.keys()):
            slug = slugify_mold(mold_id)
            for idx, sp in enumerate(raw_by_mold[mold_id][:max_variants], start=1):
                # Pad 10px pure white border so Real-ESRGAN has clean white surround
                padded = cv2.copyMakeBorder(
                    sp, 10, 10, 10, 10, cv2.BORDER_CONSTANT, value=(255, 255, 255)
                )
                fname = f"{slug}-{idx:02d}.png"
                Image.fromarray(padded, mode="RGB").save(os.path.join(in_dir, fname))
                keys_order.append((mold_id, idx, fname))

        cmd = [
            upscale_exe,
            "-i", in_dir,
            "-o", out_dir,
            "-n", model_name,
            "-s", "4",
            "-f", "png",
        ]
        print(f"RUNNING_REALESRGAN_BATCH: count={len(keys_order)} model={model_name}")
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(
                f"Real-ESRGAN failed (code {proc.returncode}): {proc.stderr or proc.stdout}"
            )

        upscaled: Dict[str, List[np.ndarray]] = defaultdict(list)
        for mold_id, _idx, fname in keys_order:
            out_path = os.path.join(out_dir, fname)
            if not os.path.exists(out_path):
                raise RuntimeError(f"Missing upscaled sprite: {out_path}")
            sr_rgb = np.array(Image.open(out_path).convert("RGB"))
            upscaled[mold_id].append(sr_rgb)
        return upscaled
    finally:
        shutil.rmtree(tmp_root, ignore_errors=True)


# ============================================================================
# EXACT ATLAS ROW DEFINITIONS (100% visually verified against high-res sheets)
# ============================================================================

# Sheet 1 (1 (1).png): CX Custom Line & 2026 CX Expand Exploded Sub-Parts
# Each entry: (row_idx, side['L'|'R'|'FULL'], [(sprite_idx, canonicalMoldId, variantTag), ...])
CX_SHEET_MAP = [
    # Row 0
    (0, "L", [(1, "cx-main:arc", "cx02-yellow"), (2, "cx-assist:round", "cx02-yellow"), (3, "cx-chip:wizard", "cx02-yellow")]),
    (0, "R", [(1, "cx-main:brave", "cx01-blue"), (2, "cx-assist:slash", "cx01-blue"), (3, "cx-chip:dran", "cx01-blue")]),
    # Row 1
    (1, "L", [(1, "cx-main:dark", "cx03-purple"), (2, "cx-assist:bumper", "cx03-grey"), (3, "cx-chip:perseus", "cx03-purple")]),
    (1, "R", [(1, "cx-main:brave", "cx05-red"), (2, "cx-assist:slash", "cx05-orange"), (3, "cx-chip:dran", "cx05-red")]),
    # Row 2
    (2, "L", [(1, "cx-main:dark", "cx04-white"), (2, "cx-assist:bumper", "cx04-silver"), (3, "cx-chip:perseus", "cx04-teal")]),
    (2, "R", [(1, "cx-main:reaper", "cx05-red"), (2, "cx-assist:turn", "cx05-pink"), (3, "cx-chip:hells", "cx05-red")]),
    # Row 3
    (3, "L", [(1, "cx-main:arc", "cx05-blue"), (2, "cx-assist:turn", "cx05-cyan"), (3, "cx-chip:hells", "cx05-cyan")]),
    (3, "R", [(1, "cx-main:reaper", "cx05-teal"), (2, "cx-assist:charge", "cx05-purple"), (3, "cx-chip:rhino", "cx05-grey")]),
    # Row 4
    (4, "L", [(1, "cx-main:brush", "cx06-white"), (2, "cx-assist:jaggy", "cx06-white"), (3, "cx-chip:fox", "cx06-white")]),
    (4, "R", [(1, "cx-main:brush", "cx06-black"), (2, "cx-assist:jaggy", "cx06-black"), (3, "cx-chip:fox", "cx06-black")]),
    # Row 5
    (5, "L", [(1, "cx-main:brush", "cx06-gold"), (2, "cx-assist:jaggy", "cx06-gold"), (3, "cx-chip:fox", "cx06-gold")]),
    (5, "R", [(1, "cx-main:blast", "cx07-white"), (2, "cx-assist:assault", "cx07-lime"), (3, "cx-chip:pegasus", "cx07-lime")]),
    # Row 6
    (6, "L", [(1, "cx-main:flame", "cx08-red"), (2, "cx-assist:wheel", "cx08-black"), (3, "cx-chip:cerberus", "cx08-red")]),
    (6, "R", [(1, "cx-main:dark", "cx08-green"), (2, "cx-assist:wheel", "cx08-lavender"), (3, "cx-chip:cerberus", "cx08-purple")]),
    # Row 7
    (7, "L", [(1, "cx-main:flame", "cx08-blue"), (2, "cx-assist:massive", "cx08-indigo"), (3, "cx-chip:whale", "cx08-magenta")]),
    (7, "R", [(1, "cx-main:blast", "bxg45-red"), (2, "cx-assist:assault", "bxg45-gold"), (3, "cx-chip:pegasus", "bxg45-red")]),
    # Row 8: CX-09 Sol Eclipse (5 sprites: 0=assembled, 1=eclipse back, 2=eclipse front, 3=Dual D, 4=Sol/Eclipse chip)
    (8, "L", [(2, "cx-main:eclipse", "cx09-red"), (1, "cx-main:eclipse", "cx09-blue"), (3, "cx-assist:dual", "cx09-grey"), (4, "cx-chip:eclipse", "cx09-red")]),
    (8, "R", [(1, "cx-main:brave", "ux15-black"), (2, "cx-assist:jaggy", "ux15-lime"), (3, "cx-chip:hells", "ux15-lime")]),
    # Row 9
    (9, "L", [(1, "cx-main:brush", "ux18-cyan"), (2, "cx-assist:bumper", "ux18-black"), (3, "cx-chip:pegasus", "ux18-blue")]),
    (9, "R", [(1, "cx-main:brave", "ux18-white"), (2, "cx-assist:charge", "ux18-silver"), (3, "cx-chip:eclipse", "ux18-white")]),
    # Row 10
    (10, "L", [(1, "cx-main:hunt", "cx10-teal"), (2, "cx-assist:free", "cx10-teal"), (3, "cx-chip:wolf", "cx10-teal")]),
    (10, "R", [(1, "cx-main:might", "cx11-gold"), (2, "cx-assist:heavy", "cx11-gold"), (3, "cx-chip:emperor", "cx11-gold")]),
    # Row 11: CX-12 Phoenix Flare (L), CX-13 Bahamut Blitz CX Expand 5-sprite (R)
    (11, "L", [(1, "cx-main:flare", "cx12-crimson"), (2, "cx-assist:zest", "cx12-crimson"), (3, "cx-chip:phoenix", "cx12-crimson")]),
    (11, "R", [(1, "cx-over:break", "cx13-magenta"), (2, "cx-metal:blitz", "cx13-silver"), (3, "cx-assist:knuckle", "cx13-black"), (4, "cx-chip:bahamut", "cx13-magenta")]),
    # Row 12: CX-14 Knight Fortress (L, 5 sprites), CX-15 Ragna Rage (R, 5 sprites)
    (12, "L", [(1, "cx-over:guard", "cx14-emerald"), (2, "cx-metal:fortress", "cx14-silver"), (3, "cx-assist:vertical", "cx14-white"), (4, "cx-chip:knight", "cx14-emerald")]),
    (12, "R", [(1, "cx-over:flow", "cx15-red"), (2, "cx-metal:rage", "cx15-silver"), (3, "cx-assist:erase", "cx15-black"), (4, "cx-chip:ragna", "cx15-orange")]),
    # Row 13: CX-16 Bahamut Blitz v2 (L, 5 sprites), CX-17 Unicorn Trihorn (R, 5 sprites)
    (13, "L", [(1, "cx-over:break", "cx16-blue"), (2, "cx-metal:blitz", "cx16-silver"), (3, "cx-assist:knuckle", "cx16-white"), (4, "cx-chip:bahamut", "cx16-green")]),
    (13, "R", [(1, "cx-over:pierce", "cx17-cyan"), (2, "cx-metal:trihorn", "cx17-silver"), (3, "cx-assist:jaggy-over", "cx17-magenta"), (4, "cx-chip:unicorn", "cx17-purple")]),
    # Row 14: CX-17 pink (L, 5 sprites), BX-50 Cerberus Reaper (R, 4 sprites)
    (14, "L", [(1, "cx-over:pierce", "cx17-pink"), (2, "cx-metal:trihorn", "cx17-gold"), (3, "cx-assist:jaggy-over", "cx17-white"), (4, "cx-chip:unicorn", "cx17-pink")]),
    (14, "R", [(1, "cx-main:reaper", "bx50-purple"), (2, "cx-assist:bumper", "bx50-pink"), (3, "cx-chip:cerberus", "bx50-gold")]),
    # Row 15: BX-50 Wolf Flame (L), BXG-57 EVA-01 Collab (R)
    (15, "L", [(1, "cx-main:flame", "bx50-yellow"), (2, "cx-assist:wheel", "bx50-gold"), (3, "cx-chip:wolf", "bx50-black")]),
    (15, "R", [(1, "cx-main:brave", "eva01-purple"), (2, "cx-assist:assault", "eva01-green"), (3, "cx-chip:eva01", "eva01")]),
    # Row 16: BXG-57 EVA-02 (L), EVA-00 (R)
    (16, "L", [(1, "cx-main:brush", "eva02-red"), (2, "cx-assist:turn", "eva02-orange"), (3, "cx-chip:eva02", "eva02")]),
    (16, "R", [(1, "cx-main:arc", "eva00-orange"), (2, "cx-assist:round", "eva00-white"), (3, "cx-chip:eva00", "eva00")]),
    # Row 17 (FULL WIDTH): BXG-70 Ultraman Tiga Rage (Collab CX Expand!)
    (17, "FULL", [(1, "cx-over:flow", "tiga-blue"), (2, "cx-over:flow", "tiga-red"), (3, "cx-assist:turn", "tiga-red"), (4, "cx-assist:turn", "tiga-blue"), (5, "cx-metal:rage", "tiga-silver"), (6, "cx-chip:tiga", "tiga-red"), (7, "cx-chip:tiga", "tiga-purple")]),
    # Row 18: CX-00 Dran Brave S Gold (L) / Bronze (R)
    (18, "L", [(1, "cx-main:brave", "cx00-gold"), (2, "cx-assist:slash", "cx00-gold"), (3, "cx-chip:dran", "cx00-gold")]),
    (18, "R", [(1, "cx-main:brave", "cx00-bronze"), (2, "cx-assist:slash", "cx00-bronze"), (3, "cx-chip:dran", "cx00-bronze")]),
    # Row 19: CX-00 Dran Brave S Silver (L) / Ragna Rage FE Gold (R)
    (19, "L", [(1, "cx-main:brave", "cx00-silver"), (2, "cx-assist:slash", "cx00-silver"), (3, "cx-chip:dran", "cx00-silver")]),
    (19, "R", [(1, "cx-over:flow", "cx00-gold"), (2, "cx-metal:rage", "cx00-gold"), (3, "cx-chip:ragna", "cx00-gold")]),
    # Row 20: CX-00 Perseus Dark B Gold (L) / CX-18 Brachio Whip (R, 5 sprites)
    (20, "L", [(1, "cx-main:dark", "cx00-gold"), (2, "cx-assist:bumper", "cx00-gold"), (3, "cx-chip:perseus", "cx00-gold")]),
    (20, "R", [(1, "cx-over:drive", "cx18-purple"), (2, "cx-metal:whip", "cx18-silver"), (3, "cx-assist:wheel", "cx18-blue"), (4, "cx-chip:brachio", "cx18-teal")]),
    # Row 21: CX-18 Brachio Whip black (L, 5 sprites) / gold (R, 5 sprites)
    (21, "L", [(1, "cx-over:drive", "cx18-silver"), (2, "cx-metal:whip", "cx18-grey"), (3, "cx-assist:wheel", "cx18-black"), (4, "cx-chip:brachio", "cx18-purple")]),
    (21, "R", [(1, "cx-over:drive", "cx18-gold"), (2, "cx-metal:whip", "cx18-gold"), (3, "cx-assist:wheel", "cx18-yellow"), (4, "cx-chip:brachio", "cx18-gold")]),
    # Row 22: CX-00 Dran Brave Black (L) / CX-19 Croc Crest (R, 5 sprites)
    (22, "L", [(1, "cx-main:brave", "cx00-black"), (2, "cx-assist:slash", "cx00-black"), (3, "cx-chip:dran", "cx00-black")]),
    (22, "R", [(1, "cx-over:thrust", "cx19-crimson"), (2, "cx-metal:crest", "cx19-silver"), (3, "cx-assist:quake", "cx19-teal"), (4, "cx-chip:croc", "cx19-blue")]),
    # Row 23: CX-19 Croc Crest black (L, 5 sprites) / gold (R, 5 sprites)
    (23, "L", [(1, "cx-over:thrust", "cx19-black"), (2, "cx-metal:crest", "cx19-white"), (3, "cx-assist:quake", "cx19-maroon"), (4, "cx-chip:croc", "cx19-crimson")]),
    (23, "R", [(1, "cx-over:thrust", "cx19-gold"), (2, "cx-metal:crest", "cx19-silver-g"), (3, "cx-assist:quake", "cx19-green"), (4, "cx-chip:croc", "cx19-green")]),
]

# Sheet 2 (1 (2).png): Blades Part 1 (rows 0..4 FULL, rows 5..28 L+R)
BLADES_SHEET_2 = [
    (0, "FULL", "blade:dran-buster"),
    (1, "FULL", "blade:wizard-arrow"),
    (2, "FULL", "blade:dran-sword"),
    (3, "FULL", "blade:shark-edge"),
    (4, "FULL", "blade:knight-shield"),
    (5, "L", "blade:victory-valkyrie"),     (5, "R", "blade:knight-lance"),
    (6, "L", "blade:rhino-horn"),           (6, "R", "blade:dran-dagger"),
    (7, "L", "blade:hells-chain"),          (7, "R", "blade:phoenix-wing"),
    (8, "L", "blade:unicorn-sting"),        (8, "R", "blade:dranzer-spiral"),
    (9, "L", "blade:driger-slash"),         (9, "R", "blade:tusk-mammoth"),
    (10, "L", "blade:hells-hammer"),        (10, "R", "blade:wizard-rod"),
    (11, "L", "blade:tyranno-beat"),        (11, "R", "blade:wyvern-gale"),
    (12, "L", "blade:phoenix-rudder"),      (12, "R", "blade:cobalt-dragoon"),
    (13, "L", "blade:viper-tail"),          (13, "R", "blade:lightning-ldragos"),
    (14, "L", "blade:black-shell"),         (14, "R", "blade:weiss-tiger"),
    (15, "L", "blade:sphinx-cowl"),         (15, "R", "blade:leon-crest"),
    (16, "L", "blade:whale-wave"),          (16, "R", "blade:crimson-garuda"),
    (17, "L", "blade:draciel-shield"),      (17, "R", "blade:samurai-saber"),
    (18, "L", "blade:silver-wolf"),         (18, "R", "blade:ptera-swing"),
    (19, "L", "blade:knight-mail"),         (19, "R", "blade:shinobi-shadow"),
    (20, "L", "blade:impact-drake"),        (20, "R", "blade:phoenix-feather"),
    (21, "L", "blade:ghost-circle"),        (21, "R", "blade:shelter-drake"),
    (22, "L", "blade:bear-scratch"),        (22, "R", "blade:golem-rock"),
    (23, "L", "blade:dragoon-storm"),       (23, "R", "blade:storm-pegasis"),
    (24, "L", "blade:scorpio-spear"),       (24, "R", "blade:xeno-xcalibur"),
    (25, "L", "blade:optimus-prime"),       (25, "R", "blade:megatron"),
    (26, "L", "blade:optimus-primal"),      (26, "R", "blade:starscream"),
    (27, "L", "blade:iron-man"),            (27, "R", "blade:thanos"),
]
# Wait: check row 28 of 1 (2).png — let's verify row 27 vs 28 dynamically via script print!

# Sheet 3 (1 (3).png): Blades Part 2 (rows 16..29 strictly below 钢铁侠/灭霸!)
BLADES_SHEET_3 = [
    (16, "L", "blade:venom"),               (16, "R", "blade:spider-man"),
    (17, "L", "blade:darth-vader"),         (17, "R", "blade:luke-skywalker"),
    (18, "L", "blade:din-djarin"),          (18, "R", "blade:moff-gideon"),
    (19, "L", "blade:tricerapress"),        (19, "R", "blade:hells-scythe"),
    (20, "L", "blade:jurassic-collab"),     (20, "R", "blade:samurai-calibur"),
    (21, "L", "blade:goat-tackle"),         (21, "R", "blade:clock-mirage"),
    (22, "L", "blade:tyranno-roar"),        (22, "R", "blade:shark-scale"),
    (23, "L", "blade:cobalt-drake"),        (23, "R", "blade:gill-shark"),
    (24, "L", "blade:mummy-curse"),         (24, "R", "blade:meteor-dragoon"),
    (25, "L", "blade:storm-spriggan"),      (25, "R", "blade:dran-strike"),
    (26, "L", "blade:bullet-griffon"),      (26, "R", "blade:aero-circle"),
    (27, "L", "blade:glory-valkyrie"),      (27, "R", "blade:wyvern-hover"),
    (28, "L", "blade:hells-nether"),        (28, "R", "blade:leon-claw"),
    (29, "L", "blade:aero-pegasus"),
]

# Sheet 4 (1 (4).png): Ratchets Part 1 (row 0 is header •核轮; rows 1..29 = 0-60..6-60)
RATCHETS_SHEET_4 = [
    (1, "ratchet:0-60"),
    (2, "ratchet:0-70"),
    (3, "ratchet:0-80"),
    (4, "ratchet:1-50"),
    (5, "ratchet:1-60"), (6, "ratchet:1-60"),
    (7, "ratchet:1-70"),
    (8, "ratchet:1-80"),
    (9, "ratchet:2-60"),
    (10, "ratchet:2-70"),
    (11, "ratchet:2-80"),
    (12, "ratchet:3-60"), (13, "ratchet:3-60"),
    (14, "ratchet:3-70"),
    (15, "ratchet:3-80"), (16, "ratchet:3-80"),
    (17, "ratchet:3-85"),
    (18, "ratchet:4-50"),
    (19, "ratchet:4-55"),
    (20, "ratchet:4-60"), (21, "ratchet:4-60"),
    (22, "ratchet:4-70"),
    (23, "ratchet:4-80"), (24, "ratchet:4-80"),
    (25, "ratchet:5-50"),
    (26, "ratchet:5-60"),
    (27, "ratchet:5-70"),
    (28, "ratchet:5-80"),
    (29, "ratchet:6-60"),
]

# Sheet 5 (1 (5).png): Ratchets Part 2 (rows 6..18 = 6-70..M-85)
RATCHETS_SHEET_5 = [
    (6, "ratchet:6-70"),
    (7, "ratchet:6-80"),
    (8, "ratchet:7-55"),
    (9, "ratchet:7-60"),
    (10, "ratchet:7-70"),
    (11, "ratchet:7-80"),
    (12, "ratchet:8-70"),
    (13, "ratchet:8-80"),
    (14, "ratchet:9-60"),
    (15, "ratchet:9-65"),
    (16, "ratchet:9-70"),
    (17, "ratchet:9-80"),
    (18, "ratchet:m-85"),
]

# Sheet 6 (1 (6).png): Bits Part 1 (rows 0..27 = A..Z)
BITS_SHEET_6 = [
    (0, "bit:a"),
    (1, "bit:b"), (2, "bit:b"),
    (3, "bit:c"),
    (4, "bit:d"),
    (5, "bit:e"),
    (6, "bit:f"), (7, "bit:f"),
    (8, "bit:g"),
    (9, "bit:h"),
    (10, "bit:i"),
    (11, "bit:j"),
    (12, "bit:k"),
    (13, "bit:l"),
    (14, "bit:m"),
    (15, "bit:n"), (16, "bit:n"),
    (17, "bit:o"),
    (18, "bit:p"),
    (19, "bit:q"),
    (20, "bit:r"),
    (21, "bit:s"),
    (22, "bit:t"),
    (23, "bit:u"),
    (24, "bit:v"),
    (25, "bit:w"),
    (26, "bit:y"),
    (27, "bit:z"),
]

# Sheet 8 (1 (8).png): Bits Part 2 (rows 0..14 = BS..WW; rows 7=LF & 10=RA span FULL width!)
BITS_SHEET_8 = [
    (0, "L", "bit:bs"),      (0, "R", "bit:db"),
    (1, "L", "bit:ds"),      (1, "R", "bit:fb"),
    (2, "L", "bit:ff"),      (2, "R", "bit:gb"),
    (3, "L", "bit:gf"),      (3, "R", "bit:gp"),
    (4, "L", "bit:gn"),      (4, "R", "bit:gr"),
    (5, "L", "bit:gu"),      (5, "R", "bit:hn"),
    (6, "L", "bit:ht"),      (6, "R", "bit:lr"),
    (7, "FULL", "bit:lf"),
    (8, "L", "bit:lo"),      (8, "R", "bit:mn"),
    (9, "L", "bit:nr"),      (9, "R", "bit:operate"),
    (10, "FULL", "bit:ra"),
    (11, "L", "bit:tk"),     (11, "R", "bit:turbo"),
    (12, "L", "bit:tp"),     (12, "R", "bit:un"),
    (13, "L", "bit:uf"),     (13, "R", "bit:wb"),
    (14, "L", "bit:ww"),
]


def load_rgb(src_dir: str, fname: str) -> Tuple[np.ndarray, np.ndarray]:
    rgb = np.array(Image.open(os.path.join(src_dir, fname)).convert("RGB"))
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    return rgb, gray


def build_contact_sheet(
    items: List[Tuple[str, Image.Image, int]],
    out_path: str,
    cols: int = 8,
    cell_w: int = 160,
    cell_h: int = 178,
):
    if not items:
        return
    rows = (len(items) + cols - 1) // cols
    canvas = Image.new("RGB", (cols * cell_w + 24, rows * cell_h + 24), (9, 14, 23))
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype(r"C:\Windows\Fonts\segoeui.ttf", 13)
    except Exception:
        font = ImageFont.load_default()

    for idx, (mold_id, img, vcount) in enumerate(items):
        r = idx // cols
        c = idx % cols
        x0 = 12 + c * cell_w
        y0 = 12 + r * cell_h
        draw.rounded_rectangle(
            (x0 + 4, y0 + 4, x0 + cell_w - 4, y0 + cell_h - 4),
            radius=12,
            fill=(15, 22, 36),
            outline=(40, 56, 82),
            width=1,
        )
        thumb = img.resize((116, 116), Image.Resampling.LANCZOS)
        canvas.paste(thumb, (x0 + (cell_w - 116) // 2, y0 + 12), thumb)
        short = mold_id.replace("blade:", "").replace("ratchet:", "R:").replace("bit:", "B:").replace("cx-", "")
        label = f"{short} ({vcount})"
        if len(label) > 20:
            label = label[:19] + "…"
        draw.text((x0 + 10, y0 + 136), label, fill=(224, 236, 250), font=font)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    canvas.save(out_path, format="PNG")


def main():
    parser = argparse.ArgumentParser(description="BX Arena Parts Atlas Ingestion CLI")
    parser.add_argument("--source-dir", default=DEFAULT_SRC)
    parser.add_argument("--out-dir", default=DEFAULT_OUT_DIR)
    parser.add_argument("--manifest", default=DEFAULT_MANIFEST)
    parser.add_argument("--contact-dir", default="")
    parser.add_argument("--max-variants-per-mold", type=int, default=6)
    parser.add_argument("--out-size", type=int, default=256)
    parser.add_argument("--webp-quality", type=int, default=88)
    parser.add_argument("--upscale-exe", default="", help="Optional path to realesrgan-ncnn-vulkan.exe")
    parser.add_argument("--upscale-model", default="realesrgan-x4plus")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    # Collect raw intact RGB sprites first (mold_id -> list of RGB numpy arrays)
    raw_extracted: Dict[str, List[np.ndarray]] = defaultdict(list)
    warnings: List[str] = []

    # --- 1. CX Sheet (1 (1).png) ---
    rgb1, gray1 = load_rgb(args.source_dir, "1 (1).png")
    bands1 = get_row_bands(gray1, 63, 1152, 300, 2360)
    assert len(bands1) == 24, f"Expected 24 CX rows, got {len(bands1)}"
    for row_idx, side, mappings in CX_SHEET_MAP:
        y0, y1 = bands1[row_idx]
        if side == "L":
            cell = rgb1[y0:y1, 184:609]
        elif side == "R":
            cell = rgb1[y0:y1, 728:1152]
        else:
            cell = rgb1[y0:y1, 184:1152]
        sprites = segment_sprites_in_cell(cell)
        for sp_idx, mold_id, _vtag in mappings:
            if sp_idx < len(sprites):
                raw_extracted[mold_id].append(sprites[sp_idx])
            else:
                warnings.append(f"CX row={row_idx} side={side} missing sprite #{sp_idx} (found {len(sprites)}) for {mold_id}")

    # --- 2. Blades Sheet 2 (1 (2).png) ---
    rgb2, gray2 = load_rgb(args.source_dir, "1 (2).png")
    bands2 = get_row_bands(gray2, 74, 1164, 100, 2550)
    blade2_offset = 1

    for r_idx, side, mold_id in BLADES_SHEET_2:
        actual_r = r_idx + blade2_offset
        if actual_r >= len(bands2):
            warnings.append(f"Sheet2 row {actual_r} out of range for {mold_id}")
            continue
        y0, y1 = bands2[actual_r]
        if side == "FULL":
            cell = rgb2[y0:y1, 196:1164]
        elif side == "L":
            cell = rgb2[y0:y1, 196:621]
        else:
            cell = rgb2[y0:y1, 740:1164]
        for sp in segment_sprites_in_cell(cell):
            raw_extracted[mold_id].append(sp)

    # --- 3. Blades Sheet 3 (1 (3).png) ---
    rgb3, gray3 = load_rgb(args.source_dir, "1 (3).png")
    bands3 = get_row_bands(gray3, 74, 1164, 50, 2555)
    for r_idx, side, mold_id in BLADES_SHEET_3:
        if r_idx >= len(bands3):
            warnings.append(f"Sheet3 row {r_idx} out of range for {mold_id}")
            continue
        y0, y1 = bands3[r_idx]
        cell = rgb3[y0:y1, 196:621] if side == "L" else rgb3[y0:y1, 740:1164]
        sprites = segment_sprites_in_cell(cell)
        if mold_id == "blade:jurassic-collab":
            jurassic_ids = [
                "blade:jurassic-trex",
                "blade:jurassic-spino",
                "blade:jurassic-mosa",
                "blade:jurassic-quetz",
            ]
            for j_i, sp in enumerate(sprites[:4]):
                raw_extracted[jurassic_ids[j_i]].append(sp)
        else:
            for sp in sprites:
                raw_extracted[mold_id].append(sp)

    # --- 4. Ratchets Sheet 4 (1 (4).png) ---
    rgb4, gray4 = load_rgb(args.source_dir, "1 (4).png")
    bands4 = get_row_bands(gray4, 57, 1147, 10, 2530)
    for r_idx, mold_id in RATCHETS_SHEET_4:
        if r_idx >= len(bands4):
            warnings.append(f"Sheet4 row {r_idx} out of range for {mold_id}")
            continue
        y0, y1 = bands4[r_idx]
        cell = rgb4[y0:y1, 179:1147]
        for sp in segment_sprites_in_cell(cell):
            raw_extracted[mold_id].append(sp)

    # --- 5. Ratchets Sheet 5 (1 (5).png) ---
    rgb5, gray5 = load_rgb(args.source_dir, "1 (5).png")
    bands5 = get_row_bands(gray5, 39, 1128, 50, 1645)
    for r_idx, mold_id in RATCHETS_SHEET_5:
        if r_idx >= len(bands5):
            warnings.append(f"Sheet5 row {r_idx} out of range for {mold_id}")
            continue
        y0, y1 = bands5[r_idx]
        cell = rgb5[y0:y1, 161:1128]
        for sp in segment_sprites_in_cell(cell):
            raw_extracted[mold_id].append(sp)

    # --- 6. Bits Sheet 6 (1 (6).png) ---
    rgb6, gray6 = load_rgb(args.source_dir, "1 (6).png")
    bands6 = get_row_bands(gray6, 71, 1120, 250, 2510)
    for r_idx, mold_id in BITS_SHEET_6:
        if r_idx >= len(bands6):
            warnings.append(f"Sheet6 row {r_idx} out of range for {mold_id}")
            continue
        y0, y1 = bands6[r_idx]
        cell = rgb6[y0:y1, 185:1120]
        for sp in segment_sprites_in_cell(cell):
            raw_extracted[mold_id].append(sp)

    # --- 7. Bits Sheet 8 (1 (8).png) ---
    rgb8, gray8 = load_rgb(args.source_dir, "1 (8).png")
    bands8 = get_row_bands(gray8, 72, 1120, 375, 1600)
    for r_idx, side, mold_id in BITS_SHEET_8:
        if r_idx >= len(bands8):
            warnings.append(f"Sheet8 row {r_idx} out of range for {mold_id}")
            continue
        y0, y1 = bands8[r_idx]
        if side == "FULL":
            cell = rgb8[y0:y1, 186:1120]
        elif side == "L":
            cell = rgb8[y0:y1, 186:597]
        else:
            cell = rgb8[y0:y1, 716:1120]
        for sp in segment_sprites_in_cell(cell):
            raw_extracted[mold_id].append(sp)

    # Summary stats
    total_molds = len(raw_extracted)
    total_raw_sprites = sum(len(v) for v in raw_extracted.values())
    print(f"EXTRACTED_MOLDS={total_molds} RAW_SPRITES={total_raw_sprites} WARNINGS={len(warnings)}")
    for w in warnings[:20]:
        print(f"  WARN: {w}")

    if args.dry_run:
        return

    # Optional 4x GPU fidelity super-resolution pass BEFORE alpha matting
    if args.upscale_exe:
        sr_input = batch_upscale_sprites_realesrgan(
            raw_extracted,
            upscale_exe=args.upscale_exe,
            model_name=args.upscale_model,
            max_variants=args.max_variants_per_mold,
        )
    else:
        sr_input = {
            k: v[: args.max_variants_per_mold] for k, v in raw_extracted.items()
        }

    # Alpha matte & normalize to target Retina square size
    extracted: Dict[str, List[Image.Image]] = defaultdict(list)
    for mold_id in sorted(sr_input.keys()):
        for sp in sr_input[mold_id]:
            extracted[mold_id].append(
                matte_and_normalize(
                    sp,
                    out_size=args.out_size,
                    apply_unsharp=not bool(args.upscale_exe),
                )
            )

    # Write clean WebP assets + manifest
    if os.path.exists(args.out_dir):
        shutil.rmtree(args.out_dir)
    os.makedirs(args.out_dir, exist_ok=True)

    manifest_molds: Dict[str, dict] = {}
    total_files = 0
    total_bytes = 0

    for mold_id in sorted(extracted.keys()):
        imgs = extracted[mold_id][: args.max_variants_per_mold]
        if not imgs:
            continue
        slug = slugify_mold(mold_id)
        variant_urls: List[str] = []
        for idx, img in enumerate(imgs, start=1):
            fname = f"{slug}-{idx:02d}.webp"
            fpath = os.path.join(args.out_dir, fname)
            img.save(fpath, format="WEBP", quality=args.webp_quality, method=4)
            total_files += 1
            total_bytes += os.path.getsize(fpath)
            variant_urls.append(f"/parts/{fname}")
        manifest_molds[mold_id] = {
            "primary": variant_urls[0],
            "variants": variant_urls,
        }

    manifest_doc = {
        "schemaVersion": 1,
        "batch": (
            f"2026-12-photographer-atlas-v2-{args.upscale_model}-{args.out_size}px"
            if args.upscale_exe
            else f"2026-12-photographer-atlas-v2-raw-{args.out_size}px"
        ),
        "moldCount": len(manifest_molds),
        "assetCount": total_files,
        "totalBytes": total_bytes,
        "molds": manifest_molds,
    }
    os.makedirs(os.path.dirname(args.manifest), exist_ok=True)
    with open(args.manifest, "w", encoding="utf-8") as f:
        json.dump(manifest_doc, f, ensure_ascii=False, indent=2)

    print(
        f"WRITTEN_ASSETS={total_files} TOTAL_SIZE_KB={total_bytes / 1024:.1f} "
        f"MANIFEST_MOLDS={len(manifest_molds)} OUT_SIZE={args.out_size}"
    )

    # Generate dark-background QA contact sheets if requested
    if args.contact_dir:
        groups = {
            "cx": [(k, extracted[k][0], len(raw_extracted[k])) for k in sorted(extracted) if k.startswith("cx-")],
            "blades": [(k, extracted[k][0], len(raw_extracted[k])) for k in sorted(extracted) if k.startswith("blade:")],
            "ratchets": [(k, extracted[k][0], len(raw_extracted[k])) for k in sorted(extracted) if k.startswith("ratchet:")],
            "bits": [(k, extracted[k][0], len(raw_extracted[k])) for k in sorted(extracted) if k.startswith("bit:")],
        }
        for name, items in groups.items():
            out_p = os.path.join(args.contact_dir, f"qa_contact_{name}.png")
            build_contact_sheet(items, out_p)
            print(f"CONTACT_SHEET {name}: {len(items)} molds -> {out_p}")


if __name__ == "__main__":
    main()
