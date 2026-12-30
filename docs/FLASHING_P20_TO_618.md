# CAT-Q10 从 6.12 (P18/P20) 原地刷入 6.18 说明

## 1. 分区布局对照

| 分区 | 6.12 P18/P20 (44 分区) | 6.18 非对称 A/B (46 分区) | 说明 |
| :--- | :--- | :--- | :--- |
| `SYS0`–`SYS26` (`proinfo`/`protect`/`nvdata`/`nvram` 等) | `mtd0`–`mtd26` | `mtd0`–`mtd26` | **完全一致**，刷机完全不碰 |
| `boot_a` | `SYS25` (`0x13500000`, 32 MiB) | `SYS25` (`0x13500000`, 32 MiB) | 写入 `boot_618_p20.img` |
| `boot_b` | `SYS37` (`0x1b780000`, 32 MiB) | `SYS38` (`0x23780000`, 32 MiB) | 写入 `boot_618_p20.img` |
| `rootfs_a` | `SYS43` (`0x22080000`, **478 MiB**) | `SYS27` (`0x15580000`, 128 MiB) | 写入 `rootfs_a.ubi` (`ubi.mtd=43`) |
| `rootfs_b` | *不存在* | `SYS40` (`0x25800000`, 316 MiB) | P20 布局无 `rootfs_b` |

将 6.18 内核 DTB 中的 `ubi.mtd=40` 改为 `ubi.mtd=43`，并同步刷入 `boot_a` 与 `boot_b`，即可在不改动 PMT 分区表与任何原厂 NV 分区的前提下，直接从 6.12 P20 布局启动 6.18。

## 2. 刷机步骤（SP Flash Tool v6）

1. 解压 Release 刷机包到**全英文路径**（如 `D:\Q10_618\`）。
2. 打开 `SPFlashToolV6.exe`，在 `Download-XML` 中选择 `flash-p20-to-618.xml`。
3. 核对界面**仅勾选 3 项**：`boot_a`、`boot_b`、`rootfs_a`。
4. 下拉模式选择 **`Download Only`**（严禁 `Format All + Download`）。
5. 点击 `Download`，设备断电后插 USB 进 BROM/Preloader 模式，等待 100% 完成。
6. 重新上电，首次开机约 40–60 秒（UBI `rootfs_data` 自动扩容）。

## 3. 退回 6.12

在 SP Flash Tool v6 中加载你之前用 `Q10Pack` 生成的 6.12 专属包，模式选 **`Download Only`**，**仅勾选 `boot_a`、`boot_b`、`rootfs_a`** 覆盖刷回即可。
