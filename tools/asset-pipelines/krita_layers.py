#!/usr/bin/env python3
"""Build an editable Krita document and its PNG composite from 8-bit scene layers.

python tools/asset-pipelines/krita_layers.py --out scene.kra sky.png pier.png ropes.png
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import BadZipFile, ZipFile

from PIL import Image, ImageChops

PORTABLE = Path(__file__).resolve().parents[2] / ".local/hd-pixel/krita/bin/krita.exe"


def find_krita(explicit: str | None) -> Path:
    override = explicit or os.environ.get("KRITA_BIN")
    if not override and PORTABLE.is_file():
        return PORTABLE
    binary = shutil.which(override or "krita")
    if not binary:
        raise FileNotFoundError(f"Krita not found ({override or PORTABLE}). Pass --krita or set KRITA_BIN.")
    return Path(binary).resolve()


def build_ora(path: Path, layers: list[Path]) -> tuple[Image.Image, bool]:
    document = ET.Element("image", version="0.0.3")
    stack = ET.SubElement(document, "stack")
    translucent = False
    with ZipFile(path, "w") as archive:
        archive.writestr("mimetype", "image/openraster")
        for index, layer in enumerate(layers):
            with Image.open(layer, formats=["PNG"]) as image:
                if image.is_animated:
                    raise ValueError(f"Expected a single PNG frame in {layer}")
                if index and image.size != composite.size:
                    raise ValueError(f"{layer} has size {image.size}, expected {composite.size}")
                # Use the same raw RGBA samples in both compositors, without per-layer profiles.
                rgba = image if image.mode == "RGBA" else image.convert("RGBA")
                rgba.info.clear()
                if not translucent:
                    translucent = any(rgba.getchannel("A").histogram()[1:255])
                src = f"data/{index}.png"
                with archive.open(src, "w") as stream:
                    rgba.save(stream, "PNG", compress_level=1)
                composite = Image.alpha_composite(composite, rgba) if index else rgba

        # OpenRaster and Krita list the topmost layer first.
        for index in reversed(range(len(layers))):
            ET.SubElement(stack, "layer", name=layers[index].stem, src=f"data/{index}.png")
        document.set("w", str(composite.width))
        document.set("h", str(composite.height))
        archive.writestr("stack.xml", ET.tostring(document, encoding="utf-8", xml_declaration=True))
        with archive.open("mergedimage.png", "w") as stream:
            composite.save(stream, "PNG", compress_level=1)
    return composite, translucent


def batch_environment(krita: Path, work: Path) -> dict[str, str]:
    # Reuse Krita's resource database only inside the local portable installation.
    profile = krita.parents[1] / "profile" if krita == PORTABLE else work / "profile"
    profile.mkdir(exist_ok=True)
    return dict(
        os.environ, HOME=str(profile), USERPROFILE=str(profile),
        APPDATA=str(profile / "AppData/Roaming"), LOCALAPPDATA=str(profile / "AppData/Local"),
        XDG_CONFIG_HOME=str(profile / "config"), XDG_CACHE_HOME=str(profile / "cache"),
        XDG_DATA_HOME=str(profile / "data"), TEMP=str(work), TMP=str(work), TMPDIR=str(work),
    )


def export(krita: Path, source: Path, destination: Path, env: dict[str, str]) -> None:
    result = subprocess.run(
        [krita, "--nosplash", source, "--export", "--export-filename", destination],
        env=env, capture_output=True, timeout=120,
    )
    if result.returncode or not destination.is_file():
        details = (result.stderr or result.stdout).decode(errors="replace").strip()
        raise ValueError(f"Krita failed to export {destination.name} (exit {result.returncode}). {details}")


def check_layers(kra: Path, layers: list[Path]) -> None:
    with ZipFile(kra) as archive:
        if archive.read("mimetype") != b"application/x-krita":
            raise ValueError("Krita did not write a native KRA file")
        document = ET.fromstring(archive.read("maindoc.xml"))
    nodes = document.findall("./{*}IMAGE/{*}layers/{*}layer")
    if ([node.get("name") for node in nodes] != [layer.stem for layer in reversed(layers)]
            or any(node.get("nodetype") != "paintlayer" for node in nodes)):
        raise ValueError("KRA paint layers do not match the supplied names and stacking order")


def check_composite(png: Path, expected: Image.Image, translucent: bool) -> int:
    with Image.open(png, formats=["PNG"]) as actual:
        if actual.size != expected.size:
            raise ValueError(f"Krita exported {actual.size}, expected {expected.size}")
        # Premultiplication ignores invisible RGB. Only fractional alpha can introduce rounding.
        diff = ImageChops.difference(expected.convert("RGBa"), actual.convert("RGBa"))
    red, green, blue, alpha = (high for low, high in diff.getextrema())
    error = max(red, green, blue)
    if alpha or error > (1 if translucent else 0):
        raise ValueError(f"Krita composite differs from Pillow (max premultiplied RGB {error}, alpha {alpha})")
    return error


def main() -> None:
    parser = argparse.ArgumentParser(description="Make a layered KRA and matching PNG from full-canvas RGBA8 PNGs.")
    parser.add_argument("--out", type=Path, required=True, help="Output .kra path, also writes a sibling .png")
    parser.add_argument("--krita", help="Krita executable (default order: KRITA_BIN, portable install, PATH)")
    parser.add_argument("layers", nargs="+", type=Path, help="Equal-size PNGs, bottom to top")
    args = parser.parse_args()
    out = args.out.absolute()
    if out.suffix.lower() != ".kra":
        parser.error("--out must end in .kra")
    png = out.with_suffix(".png")
    try:
        if out.is_dir() or png.is_dir():
            parser.error("Both output paths must be files")
        destinations = {out.resolve(), png.resolve()}
        if any(layer.resolve() in destinations for layer in args.layers):
            parser.error("Choose an output name that will not overwrite an input layer")
        krita = find_krita(args.krita)
        out.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=out.parent, prefix="krita-") as tmp:
            ora = Path(tmp) / "layers.ora"
            kra = ora.with_suffix(".kra")
            preview = ora.with_suffix(".png")
            composite, translucent = build_ora(ora, args.layers)
            env = batch_environment(krita, Path(tmp))
            export(krita, ora, kra, env)
            check_layers(kra, args.layers)
            export(krita, kra, preview, env)
            error = check_composite(preview, composite, translucent)
            kra.replace(out)
            preview.replace(png)
    except (OSError, ValueError, BadZipFile, KeyError, ET.ParseError, subprocess.TimeoutExpired) as exc:
        parser.error(str(exc))
    print(json.dumps({"kra": str(out), "png": str(png), "size": composite.size,
                      "layers": [layer.stem for layer in args.layers], "maxPremultipliedRgbError": error}))


if __name__ == "__main__":
    main()
