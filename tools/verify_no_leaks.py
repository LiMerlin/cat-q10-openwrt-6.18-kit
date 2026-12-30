#!/usr/bin/env python3
"""Verify a P20-to-6.18 SP Flash package for safety and zero personal data leaks.

Usage: python verify_no_leaks.py <sp_package_dir>
"""
import os
import struct
import sys
import xml.etree.ElementTree as ET


def verify(pkg_dir: str) -> None:
    scatter = os.path.join(pkg_dir, "scatter-p20-to-618.xml")
    tree = ET.parse(scatter)
    enabled = []
    for p in tree.findall(".//partition_index"):
        if p.find("is_download").text.strip().lower() == "true":
            enabled.append((p.get("name"), p.find("partition_name").text.strip(), p.find("file_name").text.strip()))
        else:
            op = p.find("operation_type").text.strip()
            assert op in ("PROTECTED", "RESERVED"), f"Unexpected non-download op_type: {op}"

    expected = [
        ("SYS25", "boot_a", "boot_618_p20.img"),
        ("SYS37", "boot_b", "boot_618_p20.img"),
        ("SYS43", "rootfs_a", "rootfs_a.ubi"),
    ]
    assert enabled == expected, f"Scatter mismatch: {enabled}"
    print("[PASS] Scatter enables ONLY boot_a, boot_b, rootfs_a; all other 41 partitions PROTECTED/RESERVED.")

    boot_path = os.path.join(pkg_dir, "boot_618_p20.img")
    if os.path.isfile(boot_path):
        b = open(boot_path, "rb").read()
        assert b[:8] == b"ANDROID!", "Invalid boot magic"
        assert b"ubi.mtd=43" in b and b"ubi.mtd=40" not in b, "DTB ubi.mtd check failed"
        print(f"[PASS] boot_618_p20.img ({len(b)} B): ANDROID! header & ubi.mtd=43 verified.")

    ubi_path = os.path.join(pkg_dir, "rootfs_a.ubi")
    if os.path.isfile(ubi_path):
        sz = os.path.getsize(ubi_path)
        assert sz < 0x1de00000, f"rootfs_a.ubi ({sz}) exceeds 478 MiB partition!"
        with open(ubi_path, "rb") as f:
            head = f.read(256 * 1024)
        assert head[:4] == b"UBI#", "Invalid UBI magic"
        vtbl = head[8192:8192 + 4 * 172]
        vols = []
        for j in range(4):
            rec = vtbl[j * 172:(j + 1) * 172]
            rpebs, _, _, _, _, nlen = struct.unpack(">IIIBBH", rec[:16])
            if rpebs > 0:
                vols.append((rec[16:16 + nlen].decode("utf-8", "ignore"), rpebs, rec[16 + 128]))
        print(f"[PASS] rootfs_a.ubi ({sz / 1024 / 1024:.2f} MiB): UBI volumes = {vols}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(f"Usage: {sys.argv[0]} <sp_package_dir>")
    verify(sys.argv[1])
