#!/usr/bin/env python3
"""Read Sync SYNCRIG1/SYNCRIG2 animation data without MediaPipe or calibration."""
import argparse
import bisect
import gzip
import json
import math
from pathlib import Path

MAX_BYTES = 4 * 1024 * 1024
MAX_FRAMES = (8 * 1024 * 1024 - 4096) // 3044


def load_rig(path):
    path = Path(path)
    if path.stat().st_size > MAX_BYTES:
        raise ValueError("Animation file too large")
    with path.open("rb") as stream:
        compressed = stream.read(2) == b"\x1f\x8b"
    opener = gzip.open if compressed else open
    with opener(path, "rb") as stream:
        raw = stream.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ValueError("Animation exceeds decompressed size limit")
    rig = json.loads(raw)
    if (rig.get("format"), rig.get("version")) not in (("SYNCRIG1", 1), ("SYNCRIG2", 2)) or rig.get("scale") != 1000:
        raise ValueError("Unsupported animation format")
    duration, channels, rows = rig["duration"], rig["channels"], rig["frames"]
    if (not isinstance(duration, (float, int)) or not math.isfinite(duration) or duration <= 0
            or not isinstance(channels, list) or not channels or len(channels) > 200
            or any(not isinstance(n, str) for n in channels) or len(set(channels)) != len(channels)
            or not isinstance(rows, list) or not 1 <= len(rows) <= MAX_FRAMES):
        raise ValueError("Invalid animation metadata")
    last, valid = -1, 0
    for row in rows:
        if (not isinstance(row, list) or len(row) < 2 or type(row[0]) is not int
                or not last < row[0] <= math.ceil(duration * 1000)
                or type(row[1]) is not int or row[1] not in (0, 1)
                or len(row) != 2 + row[1] * len(channels)
                or any(type(v) is not int or abs(v) > 1000 for v in row[2:])):
            raise ValueError("Invalid animation frame")
        last, valid = row[0], valid + row[1]
    if not valid:
        raise ValueError("No valid animation frames")
    return rig


def sample_rig(rig, seconds):
    """Return named normalized channels, or None for a missing face."""
    if not math.isfinite(seconds) or not 0 <= seconds <= rig["duration"]:
        return None
    t = seconds * 1000
    rows = rig["frames"]
    i = bisect.bisect_right(rows, t, key=lambda row: row[0]) - 1
    if i < 0 or not rows[i][1] or t - rows[i][0] > 200:
        return None
    a = rows[i]
    values = a[2:]
    if i + 1 < len(rows):
        b = rows[i + 1]
        if b[1] and b[0] - a[0] <= 200:
            alpha = (t - a[0]) / (b[0] - a[0])
            values = [x + (y - x) * alpha for x, y in zip(values, b[2:])]
    return {name: v / rig["scale"] for name, v in zip(rig["channels"], values)}


def sample_clip(rig, clip, scene_seconds):
    """Apply the scene timeline placement, offset and recalage."""
    local = scene_seconds - clip["start"]
    if not 0 <= local < clip["duration"]:
        return None
    return sample_rig(rig, local + clip["offset"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", help="rig .json or .json.gz")
    parser.add_argument("seconds", type=float, help="time in the source clip")
    args = parser.parse_args()
    print(json.dumps(sample_rig(load_rig(args.path), args.seconds), ensure_ascii=False))
