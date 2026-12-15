"""Generic CC0 audio importer & normalizer for game-kit projects.

Reads a project's `audio_sources.json`, downloads Kenney/OpenGameArt sources into a cache directory,
mixes to mono, resamples per bus, trims silence or crossfades loop seams, normalizes loudness to per-bus
RMS/peak targets, writes RIFF/WAVE `.aud` payloads, and generates `LICENSES.txt` + candidate `manifest.json`.

Usage:
    python tools/asset-pipelines/import_cc0_audio.py \
        --registry scripts/audio/audio_sources.json \
        --out-dir src/ui/assets/audio \
        --candidates-dir scripts/audio/candidates/audio \
        --cache-dir .local/audio-cache \
        --game-name "My Next Game"

Requires: numpy, scipy, soundfile (`pip install numpy scipy soundfile`).
"""
from __future__ import annotations

import argparse
import http.cookiejar
import json
import math
import os
import re
import sys
import urllib.request
import wave
import zipfile

SR_SFX = 22050
SR_MUSIC = 32000
SR_MUSIC_CANDIDATE = 22050
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"

# bus -> (target RMS in dBFS, hard peak ceiling)
TARGETS: dict[str, tuple[float, float]] = {
    "sfx": (-18.0, 0.89),
    "stinger": (-20.0, 0.89),
    "ambience": (-26.0, 0.89),
    "music": (-20.0, 0.89),
    "candidate": (-20.0, 0.89),
}


def camel_to_kebab(name: str) -> str:
    return re.sub(r"([a-z0-9])([A-Z])", r"\1-\2", name).replace("_", "-").lower()


def fetch(url: str, referer: str | None = None, opener=None) -> bytes:
    op = opener or urllib.request.build_opener()
    req = urllib.request.Request(url, headers={"User-Agent": UA, **({"Referer": referer} if referer else {})})
    with op.open(req, timeout=180) as res:
        return res.read()


def kenney_pack(cache_dir: str, slug: str, opener) -> str:
    path = os.path.join(cache_dir, f"kenney_{slug}.zip")
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return path
    os.makedirs(cache_dir, exist_ok=True)
    page = f"https://kenney.nl/assets/{slug}"
    fetch(page, opener=opener)
    link = json.loads(fetch("https://kenney.nl/download-link/" + f"assets/{slug}".encode().hex(), page, opener))["url"]
    with open(path, "wb") as fh:
        fh.write(fetch(link, page, opener))
    return path


def download_sources(registry: dict, cache_dir: str, extract_dir: str) -> None:
    os.makedirs(extract_dir, exist_ok=True)
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    need_kenney: set[str] = set()
    need_oga: dict[str, set[str]] = {}
    for ev in registry.values():
        for e in ev["entries"]:
            top = e["member"].split("/")[0]
            if "__" in top:
                slug = top.split("__", 1)[0]
                if "oga" in e["fileUrl"] or "opengameart" in e["fileUrl"]:
                    need_oga.setdefault(slug, set()).add(e["fileUrl"])
            else:
                need_kenney.add(top)
    zips = [(kenney_pack(cache_dir, slug, opener), slug) for slug in sorted(need_kenney)]
    for slug, urls in sorted(need_oga.items()):
        for url in sorted(urls):
            name = url.rsplit("/", 1)[-1]
            dst = os.path.join(cache_dir, "oga", slug, name)
            if url.endswith(".zip"):
                zips.append((dst, f"{slug}/{name[:-4]}"))
            if not (os.path.exists(dst) and os.path.getsize(dst) > 0):
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                with open(dst, "wb") as fh:
                    fh.write(fetch(url, f"https://opengameart.org/content/{slug}"))
    for zp, key in zips:
        if not (os.path.exists(zp) and os.path.getsize(zp) > 1000):
            print(f"!! missing zip {zp}", file=sys.stderr)
            continue
        with zipfile.ZipFile(zp) as z:
            for n in z.namelist():
                if n.endswith("/") or not n.lower().endswith((".ogg", ".wav", ".mp3", ".flac")):
                    continue
                out = os.path.join(extract_dir, key.replace("/", "__"), os.path.basename(n))
                if not os.path.exists(out):
                    os.makedirs(os.path.dirname(out), exist_ok=True)
                    with open(out, "wb") as fh:
                        fh.write(z.read(n))
    for slug, urls in need_oga.items():
        for url in urls:
            name = url.rsplit("/", 1)[-1]
            src = os.path.join(cache_dir, "oga", slug, name)
            if url.endswith(".zip") or not os.path.exists(src):
                continue
            out = os.path.join(extract_dir, f"{slug}__loose", name)
            os.makedirs(os.path.dirname(out), exist_ok=True)
            if not os.path.exists(out):
                with open(src, "rb") as fh, open(out, "wb") as out_fh:
                    out_fh.write(fh.read())


def process_registry(registry: dict, extract_dir: str, out_dir: str, cand_dir: str, ext: str) -> tuple[dict, list[str]]:
    import numpy as np
    import soundfile as sf
    from scipy.signal import resample_poly

    def to_mono_resampled(data, sr: int, target_sr: int):
        mono = data.mean(axis=1)
        if sr != target_sr:
            g = math.gcd(sr, target_sr)
            mono = resample_poly(mono, target_sr // g, sr // g)
        return mono

    def active_span(x, floor_db: float = -50.0) -> tuple[int, int]:
        peak = float(np.max(np.abs(x))) if x.size else 0.0
        if peak <= 0:
            return 0, x.size
        thr = peak * (10 ** (floor_db / 20))
        nz = np.nonzero(np.abs(x) > thr)[0]
        return (int(nz[0]), int(nz[-1]) + 1) if len(nz) else (0, x.size)

    def fade(x, sr: int, in_ms: float = 0.0, out_ms: float = 8.0):
        x = x.copy()
        n_in, n_out = int(sr * in_ms / 1000), int(sr * out_ms / 1000)
        if n_in > 1:
            x[:n_in] *= np.linspace(0.0, 1.0, n_in)
        if n_out > 1 and x.size > n_out:
            x[-n_out:] *= np.linspace(1.0, 0.0, n_out)
        return x

    def seam_metric(x) -> float:
        if x.size < 8:
            return 0.0
        return float(abs(x[0] - (2.0 * x[-1] - x[-2])))

    def make_loop(x, sr: int, xfade_ms: float):
        if seam_metric(x) <= 0.02:
            return x, False
        n = min(int(sr * xfade_ms / 1000), x.size // 3)
        if n < 8:
            return x, False
        alpha = 0.5 + 0.5 * np.cos(np.linspace(0.0, math.pi, n))
        tail = x[-n:].copy()
        x = x[:-n].copy()
        x[:n] = x[:n] * (1.0 - alpha) + tail * alpha
        return x, True

    def normalise(x, target_db: float, peak_cap: float):
        rms = float(np.sqrt(np.mean(x**2))) if x.size else 0.0
        if rms <= 0:
            return x
        gain = 10 ** (target_db / 20) / rms
        peak = float(np.max(np.abs(x)))
        if peak * gain > peak_cap:
            gain = peak_cap / peak
        return x * gain

    def write_aud(path: str, x, sr: int) -> None:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        pcm = np.clip(np.round(x * 32767.0), -32768, 32767).astype("<i2")
        with wave.open(path, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sr)
            wf.writeframes(pcm.tobytes())

    def measure(path: str) -> dict:
        data, sr = sf.read(path, dtype="float64", always_2d=True)
        mono = data.mean(axis=1)
        peak = float(np.max(np.abs(mono))) if mono.size else 0.0
        rms = float(np.sqrt(np.mean(mono**2))) if mono.size else 0.0
        return {
            "durationS": round(mono.size / sr, 2),
            "sampleRate": sr,
            "peak": round(peak, 3),
            "rmsDb": round(20 * math.log10(rms + 1e-12), 1),
            "clipped": bool(np.max(np.abs(mono)) >= 0.999),
            "seam": round(seam_metric(mono), 4),
        }

    manifest: dict = {"events": {}}
    licence_rows: list[str] = []
    for event, spec in registry.items():
        bus_default = "music" if spec.get("music") else "sfx"
        bus_name = spec.get("bus", bus_default)
        is_music = bus_name == "music" or bool(spec.get("music"))
        is_loop = bool(spec.get("loop")) or bus_name in ("music", "ambience")
        stem = spec.get("filename") or camel_to_kebab(event)
        rows = []

        for idx, entry in enumerate(spec["entries"]):
            shipped = entry["role"] == "shipped"
            sr = (SR_MUSIC if is_music else SR_SFX) if shipped else (SR_MUSIC_CANDIDATE if is_music else SR_SFX)
            data, src_sr = sf.read(os.path.join(extract_dir, entry["member"]), dtype="float64", always_2d=True)
            x = to_mono_resampled(data, src_sr, sr)
            start, end = active_span(x)
            if is_loop:
                lead_keep = int(0.05 * sr)
                if start > lead_keep * 2:
                    x = x[max(0, start - lead_keep):]
                x, xfd = make_loop(x, sr, xfade_ms=1500 if is_music else 400)
            else:
                x = x[max(0, start - int(0.004 * sr)): min(x.size, end + int(0.03 * sr))]
                xfd = False

            cap_s, fade_s = spec.get("capS"), spec.get("fadeS")
            if not is_loop and cap_s and x.size > cap_s * sr:
                x = fade(x[: int(cap_s * sr)], sr, out_ms=(fade_s or 1.0) * 1000)
            elif not is_loop:
                x = fade(x, sr)
            if is_music and x.size > (120 if shipped else 60) * sr:
                x = fade(x[: int((120 if shipped else 60) * sr)], sr, out_ms=2500 if shipped else 2000)
                x, xfd = make_loop(x, sr, xfade_ms=1500)

            effective_bus = "candidate" if (is_music and not shipped) else bus_name
            target_db, peak_cap = TARGETS.get(effective_bus, TARGETS["sfx"])
            x = normalise(x, target_db, peak_cap)

            name = f"{stem}{ext}" if shipped else f"{stem}-c{idx}{ext}"
            path = os.path.join(out_dir if shipped else cand_dir, name)
            write_aud(path, x, sr)
            stats = measure(path)
            rows.append({
                "role": entry["role"],
                "file": name,
                "shipped": shipped,
                "sourceMember": entry["member"],
                "sourcePage": entry["sourcePage"],
                "fileUrl": entry["fileUrl"],
                "author": entry["author"],
                "license": entry["license"],
                "downloaded": entry["downloaded"],
                "loopFixed": xfd,
                **stats,
            })
            if shipped:
                inner = entry["member"].split("/")[-1]
                licence_rows.append(
                    f"{name} | {entry['fileUrl']} | inside: {inner} | author: {entry['author']} | licence: {entry['license']} | downloaded: {entry['downloaded']} | page: {entry['sourcePage']}"
                )
        manifest["events"][event] = rows
    return manifest, licence_rows


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Import and normalize CC0 audio samples into .aud assets + LICENSES.txt.")
    parser.add_argument("--registry", required=True, help="Path to audio_sources.json")
    parser.add_argument("--out-dir", required=True, help="Output directory for shipped audio files & LICENSES.txt")
    parser.add_argument("--candidates-dir", required=True, help="Output directory for candidate files & manifest.json")
    parser.add_argument("--cache-dir", default=".local/audio-cache", help="Download cache directory")
    parser.add_argument("--game-name", default="Game", help="Project title written to LICENSES.txt header")
    parser.add_argument("--ext", default=".aud", help="Output file extension (default: .aud)")
    parser.add_argument("--skip-download", action="store_true", help="Process already extracted files without hitting network")
    args = parser.parse_args(argv)

    with open(args.registry, encoding="utf8") as fh:
        registry = json.load(fh)
    extract_dir = os.path.join(args.cache_dir, "extracted")
    if not args.skip_download:
        download_sources(registry, args.cache_dir, extract_dir)

    manifest, licence_rows = process_registry(registry, extract_dir, args.out_dir, args.candidates_dir, args.ext)
    os.makedirs(args.candidates_dir, exist_ok=True)
    with open(os.path.join(args.candidates_dir, "manifest.json"), "w", encoding="utf8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=1)

    os.makedirs(args.out_dir, exist_ok=True)
    header = (
        f"{args.game_name} — CC0 audio assets\n"
        f"Every file below is a RIFF/WAVE PCM payload ({args.ext}) derived from a CC0 / public-domain\n"
        "sample, one line per shipped file: file | direct URL | inner name | author | licence | downloaded | page.\n\n"
    )
    with open(os.path.join(args.out_dir, "LICENSES.txt"), "w", encoding="utf8", newline="\n") as fh:
        fh.write(header + "\n".join(licence_rows) + "\n")
    print(f"Wrote {len(licence_rows)} shipped audio assets to {args.out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
