#!/bin/sh
# Back up live CAT-Q10 OpenWrt 6.18 boot, rootfs squashfs, and /overlay/upper via SSH.
# Usage: Q10_HOST=192.168.78.1 OUT_DIR=./backup ./backup_q10_ssh.sh
set -eu

Q10_HOST="${Q10_HOST:-192.168.78.1}"
Q10_USER="${Q10_USER:-root}"
OUT_DIR="${OUT_DIR:-./q10_backup_$(date +%Y%m%d_%H%M%S)}"
BOOT_MTD="${BOOT_MTD:-mtd38}"
ROM_MTD="${ROM_MTD:-mtd47}"

mkdir -p "$OUT_DIR"
SSH="ssh -o StrictHostKeyChecking=accept-new ${Q10_USER}@${Q10_HOST}"

echo "[1/4] Dumping /dev/${BOOT_MTD} ..."
$SSH "dd if=/dev/${BOOT_MTD} bs=262144 2>/dev/null" > "$OUT_DIR/${BOOT_MTD}_boot_raw.bin"

echo "[2/4] Dumping /dev/${ROM_MTD} (squashfs) ..."
$SSH "dd if=/dev/${ROM_MTD} bs=262144 2>/dev/null" > "$OUT_DIR/${ROM_MTD}_rootfs_rom.squashfs"

echo "[3/4] Archiving /overlay/upper ..."
$SSH "tar -C /overlay/upper -czf - ." > "$OUT_DIR/overlay_upper_raw.tar.gz"

echo "[4/4] Saving system metadata ..."
$SSH 'uname -a; cat /proc/cmdline; cat /proc/mtd; ubinfo -a 2>/dev/null || true' > "$OUT_DIR/system_info.txt"

echo "Done: $OUT_DIR"
ls -lh "$OUT_DIR"
