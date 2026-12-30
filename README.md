# CAT-Q10 OpenWrt 6.18 Kit (MT6890 / T750)

面向 **COMPAL CAT Q10（MediaTek MT6890 / T750）** 的 OpenWrt Linux `6.18.60-q10` 定制套件与 **6.12 P18/P20 分区布局原地覆盖刷机方案**。

> [!IMPORTANT]
> 本仓库仅包含开源脚本、LuCI 管理界面、Apple HIG 主题、脱敏配置模板、P20 分区表（Scatter XML）与打包/校验工具；**不包含**任何设备私有 NV/IMEI、个人凭据或专有二进制固件。完整 SP Flash Tool 刷机包（含 `boot_618_p20.img` 与 `rootfs_a.ubi`）请前往 **Releases** 下载或使用 `tools/` 下脚本自行构建。

---

## 核心特性

- **Linux `6.18.60-q10` 内核**：原生适配 COMPAL CAT Q10（MT6890 / aarch64），支持 `ubi.mtd=43` 直接挂载 P20 布局 478 MiB `rootfs_a` 分区。
- **Q10 PPE 硬件加速与流表守护**：`q10-ppe` + `q10-ppe-guard.sh` + `95-q10-flowtable` + nftables `flow_offloading=1`。
- **NXP 88W9098 双频 Wi-Fi 6 AP**：支持 `CAT-Q10-5G`（信道 149 / 80MHz）与 `CAT-Q10-2.4G`（信道 6 / 20MHz），默认桥接 `br-lan`；`q10-wifi.sh` 支持空密码开放接入与 WPA2-PSK 自动切换。
- **原生 Q10 LuCI 管理套件 + Apple HIG 主题**：
  - 蜂窝状态、频段锁定（Bandlock）、小区与 AT 调试
  - 短信 PDU 轮询与多通道推送（Telegram / ServerChan / 飞书 / PushDeer / PushPlus / Webhook）
  - VoLTE 语音、Wi-Fi 管理页面、WindModem 面板集成
- **零风险保 IMEI / NV 刷入方案**：仅刷 `boot_a`、`boot_b`、`rootfs_a` 3 个分区，其余 41 个分区（含 `preloader` 与全部原厂 NV/IMEI）均为 `PROTECTED` 不下载。

---

## 快速刷机指南（6.12 P20 → 6.18）

- **前提**：机器必须已经是 **6.12（Q10Pack P18/P20 分区布局）**，不要刷在原厂 4.19 分区上。
- **刷机**：解压到**全英文路径** → SP Flash Tool v6 加载 `flash-p20-to-618.xml` → 确认**仅勾选 `boot_a`、`boot_b`、`rootfs_a` 3 项** → 模式选 **`Download Only`**（**严禁 `Format All`**）。
- **连接**：首次开机约 40–60 秒（UBI `rootfs_data` 自动扩容至完整 478 MiB 分区）：
  - 后台：`http://192.168.78.1/`（`root` 无密码，直接回车登录）
  - WindModem：`http://192.168.78.1:50051/`
  - Wi-Fi：`CAT-Q10-5G` / `CAT-Q10-2.4G`（无密码开放接入）

> 详细分区对照表与退回 6.12 方法见 [docs/FLASHING_P20_TO_618.md](docs/FLASHING_P20_TO_618.md)。

---

## 仓库目录结构

```text
cat-q10-openwrt-6.18-kit/
├── scatter/
│   ├── scatter-p20-to-618.xml   # P20 44分区安全 Scatter（仅启用 boot_a/boot_b/rootfs_a）
│   ├── flash-p20-to-618.xml     # SP Flash Tool v6 相对路径入口
│   └── flash.xsd                # SP Flash Tool Schema
├── overlay/
│   ├── etc/                     # 脱敏配置模板、init 脚本、hotplug、sysctl
│   ├── usr/                     # q10-wifi/q10-ppe/q10-sms/q10-modem 脚本、Lua 库、RPCD、LuCI 菜单与 ACL
│   └── www/                     # Apple HIG 主题与 LuCI 前端视图
├── tools/
│   ├── backup_q10_ssh.sh        # 通过 SSH 备份在线 Q10 的 boot、rootfs 与 overlay
│   ├── patch_boot_p20.py        # 裁剪 boot 镜像并修改 DTB ubi.mtd=40 -> 43（保留 MTK cert）
│   └── verify_no_leaks.py       # 校验 Scatter 安全性、Boot、UBI 卷表与隐私脱敏扫描
└── docs/
    └── FLASHING_P20_TO_618.md   # 分区对照与刷机/回退说明
```

---

## 隐私脱敏与安全校验

所有分享版固件在发布前均通过 `tools/verify_no_leaks.py` 自动扫描校验：
1. 清除 IMEI、SSH Host Key、uHTTPd TLS 证书、固定 DUID/ULA 与运营商锁定。
2. 清除 EasyTier / Cloudflared / WindModem / 短信历史 / 历史备份等个人数据。
3. 默认 `root` 空密码、Wi-Fi `CAT-Q10-5G` / `CAT-Q10-2.4G` 无密码，建议首次登录后自行设置密码。

---

## License & Disclaimer

- 本仓库脚本与配置采用 [MIT License](LICENSE) 开源。
- 刷机有风险，操作前请务必保存好本机原始 0.99 GB 全盘备份（含 NV / IMEI / 射频校准数据）。
