#!/usr/bin/env python3
"""Convert a GitHub .face source (SYNCFZ01 or SYNCFAC1) to exact raw SYNCFAC1.
Usage: python3 Sync-App/scripts/unpack-face.py source.face destination.face
Never overwrites an existing destination; no image/video data is produced.
"""
import argparse
import json
import math
from pathlib import Path
import struct
import zlib

MAX_BYTES = 8 * 1024 * 1024
FRAME_BYTES = 3044


def unpack(data):
    if not 12 <= len(data) <= MAX_BYTES:
        raise ValueError("Invalid facial source size")
    if data[:8] == b"SYNCFZ01":
        size = struct.unpack_from("<I", data, 8)[0]
        if not 12 <= size <= MAX_BYTES:
            raise ValueError("Invalid declared uncompressed size")
        gzip = zlib.decompressobj(wbits=31)
        raw = bytearray(gzip.decompress(data[12:], size + 1))
        if len(raw) != size or not gzip.eof or gzip.unused_data or gzip.unconsumed_tail:
            raise ValueError("Invalid or oversized compressed keymap")
        if raw[:8] != b"SYNCFAC1":
            raise ValueError("Invalid inner format")
        base = 12 + struct.unpack_from("<I", raw, 8)[0]
        if not 12 <= base <= len(raw) or (len(raw) - base) % FRAME_BYTES:
            raise ValueError("Invalid inner layout")
        for i in range(base + FRAME_BYTES, len(raw)):
            raw[i] = (raw[i] + raw[i - FRAME_BYTES]) & 255
        data = bytes(raw)
    if data[:8] != b"SYNCFAC1":
        raise ValueError("Unknown keymap format")
    size = struct.unpack_from("<I", data, 8)[0]
    if size > 4096 or 12 + size > len(data):
        raise ValueError("Invalid keymap header")
    meta = json.loads(data[12:12 + size])
    count, duration = meta["frameCount"], meta["duration"]
    base = 12 + size
    if (meta["format"] != "SYNCFAC1" or meta["model"] != "mediapipe-face-landmarker-float16-v1"
            or meta["landmarks"] != 478 or meta["landmarkScale"] != 8192
            or len(meta["blendshapes"]) != 52 or meta["frameBytes"] != FRAME_BYTES
            or type(count) is not int or not 1 <= count <= (MAX_BYTES - 4096) // FRAME_BYTES
            or len(data) != base + count * FRAME_BYTES or not math.isfinite(duration) or duration <= 0):
        raise ValueError("Invalid keymap layout")
    previous, valid_count = -1, 0
    for pos in range(base, len(data), FRAME_BYTES):
        timestamp, valid = struct.unpack_from("<IB", data, pos)
        if not previous < timestamp <= math.ceil(duration * 1000) or valid not in (0, 1):
            raise ValueError("Invalid frame timestamp or validity")
        if valid:
            valid_count += 1
            if not all(map(math.isfinite, struct.unpack_from("<16f", data, pos + FRAME_BYTES - 64))):
                raise ValueError("Invalid pose")
        previous = timestamp
    if not valid_count:
        raise ValueError("No valid face frames")
    return data


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("source", type=Path)
    p.add_argument("destination", type=Path)
    args = p.parse_args()
    try:
        with args.source.open("rb") as f:
            data = unpack(f.read(MAX_BYTES + 1))
        with args.destination.open("xb") as f:
            f.write(data)
    except (OSError, ValueError, TypeError, KeyError, struct.error, zlib.error) as error:
        p.exit(1, f"Keymap error: {error}\n")


if __name__ == "__main__":
    main()
