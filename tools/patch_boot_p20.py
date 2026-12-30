#!/usr/bin/env python3
"""Trim a raw MT6890 Android v2 boot dump (preserving MTK cert tail)
and patch DTB bootargs from ubi.mtd=40 (AsymAB rootfs_b) to ubi.mtd=43 (P20 rootfs_a).

Usage: python patch_boot_p20.py <input_boot.bin> <output_boot_p20.img>
"""
import struct
import sys

PAGE = 0x800
DT_MAGIC = b"\xd7\xb7\xab\x1e"
CERT_MAGIC = b"\x88\x16\x88\x58"


def main(src_path: str, dst_path: str) -> None:
    raw = open(src_path, "rb").read()
    assert raw[:8] == b"ANDROID!", "Invalid ANDROID! boot header"

    boff = raw.find(DT_MAGIC)
    assert boff > 0 and boff % PAGE == 0, "DT block missing or unaligned"
    bsz = struct.unpack_from(">I", raw, boff + 4)[0]
    vend_end = boff + bsz
    cstart = vend_end + ((PAGE - vend_end % PAGE) % PAGE)

    if raw[cstart:cstart + 4] == CERT_MAGIC:
        exact_end = cstart + 3712
    else:
        exact_end = cstart

    data = bytearray(raw[:exact_end])
    old, new = b"ubi.mtd=40", b"ubi.mtd=43"
    cnt = data.count(old)
    assert cnt == 1, f"Expected exactly 1 occurrence of {old!r}, found {cnt}"
    idx = data.index(old)
    data[idx:idx + len(old)] = new

    open(dst_path, "wb").write(data)
    print(f"OK: {dst_path} ({len(data)} bytes), patched ubi.mtd=40 -> 43 at 0x{idx:x}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(f"Usage: {sys.argv[0]} <input_boot.bin> <output_boot_p20.img>")
    main(sys.argv[1], sys.argv[2])
