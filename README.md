<div align="center">

# 📊 luci-app-rtl9617c-pe

**Realtek RTL9617C (Taurus) 双核 Taroko PE0 / PE1 协处理器实时监控看板与一键模式控制台**

**简体中文** | [English](README_EN.md)

[![License: GPL-2.0](https://img.shields.io/badge/License-GPL--2.0-blue.svg)](LICENSE)
[![Target: RTL9617C](https://img.shields.io/badge/Target-RTL9617C%20(Taurus)-brightgreen.svg)](https://github.com/crysister/rtl9617c-packages)
[![i18n: 中文 / EN](https://img.shields.io/badge/i18n-简体中文%20%7C%20English-blueviolet.svg)](#界面展示)
[![Themes: Argon / Vantage / Bootstrap](https://img.shields.io/badge/Themes-Argon%20%7C%20Vantage%20%7C%20Bootstrap-orange.svg)](#核心卖点)

*将芯片内部两颗 800 MHz MIPS-I 协处理器的实时负载、特性占用、DMA 队列与看门狗心跳全部可视化，点一下鼠标即可完成模式切换、核心自检与一键省电关钟。*

</div>

---

## ✨ 核心卖点

- **📈 双核 800 MHz 硬件级实时遥测**：直观展示 PE 主频（`800.0 MHz`）、PE AXI 总线频率（`400.0 MHz`）、PE0 / PE1 实时利用率进度条、`PrId` 核标识、运行时长、看门狗心跳计数与 DMA VP / L3QM 队列入队数。
- **🎛️ 三态角色一键切换 + 智能探测**：支持在「**节能关闭（全停）**」「**通用数据面卸载（非独占共享）**」「**硬件 Wi-Fi 卸载（WFO）**」之间一键切换，自动识别当前机型是否配备无线网卡（无无线机型自动安全锁定仅启用有线卸载）。
- **🔋 一键关闭全部并省电**：顶部提供醒目的全局释放按钮，点击即刻停止全部 PE 特性并触发内核 `PD_OFFLOAD` 关钟，几秒内降低整机待机功耗与发热。
- **🧪 在线硬件核自检 & 密码引擎自检**：直接在浏览器触发 PE0 / PE1 MIPS-I 算力 CRC 校验自检与片上密码引擎自检，无需敲 SSH 命令即可验证硬件工作状态。
- **🔍 特性占用表与跨页面直达**：清晰列出每个非独占卸载特性的所在核、实时包数/字节数/队列深度，并提供一键直达所属功能页（QoS / 硬件加速 / VPN）与单项开关。
- **📜 实时 PE 环形日志查看器**：页面内直接拉取裸机固件运行日志，方便排查异常与性能调优。

---

## 🖼️ 实机界面展示

### 1. 通用有线数据面卸载模式（友华 PT1500-H10）
<div align="center">
  <img src="docs/images/pe-dashboard.png" alt="RTL9617C PE 协处理器通用有线数据面卸载看板" width="95%" />
  <br />
  <sub>Youhua PT1500-H10 实机：双核 800 MHz、4/5 非独占有线卸载特性（FQ-CoDel / SRv6 / 组播 / L3QM 直通）运行中</sub>
</div>

### 2. 硬件 Wi-Fi 卸载（WFO）模式（天邑 TYFZA1）
<div align="center">
  <img src="docs/images/pe-wfo.png" alt="天邑 TYFZA1 PE 协处理器无线 WFO 运行看板" width="95%" />
  <br />
  <sub>Tianyi TYFZA1 实机：内核 <code>rtw89 + rtl9617c/pe-radio.bin</code> 无线 WFO 运行中，PE0 承接上行 RX WFO、PE1 承接下行 TX WFO</sub>
</div>

---

## 🚀 安装与编译

> [!IMPORTANT]
> **主仓库要求**：编译 **OpenWrt** 请务必使用 [**lyq1996/rtl9617c-openwrt**](https://github.com/lyq1996/rtl9617c-openwrt)（`refactor` 分支），编译 **ImmortalWrt** 请使用 [**crysister/rtl9617c-immortalwrt**](https://github.com/crysister/rtl9617c-immortalwrt)（两者均已内置 RTL9617C 内核驱动与 `rtl9617c-packages` 源；原版上游 OpenWrt 尚未包含 `rtl9617c` 平台）。

将统一软件源添加到 `feeds.conf.default`：

```text
src-git rtl9617c https://github.com/crysister/rtl9617c-packages.git
```

更新并安装：

```sh
./scripts/feeds update rtl9617c
./scripts/feeds install -a -p rtl9617c
```

在 `make menuconfig` 中勾选 `LuCI → Applications → luci-app-rtl9617c-pe`（会自动依赖并勾选底层 `rtl9617c-pe-offload`、驱动 `kmod-rtl9617c-pe` 以及中文语言包 `luci-i18n-rtl9617c-pe-zh-cn`）。

安装完成后即可在 LuCI 左侧菜单 **网络 → PE 协处理器看板** 打开使用。

---

## 🔗 关联仓库

- 📦 统一软件源集合：[crysister/rtl9617c-packages](https://github.com/crysister/rtl9617c-packages)
- ⚙️ 底层驱动与裸机固件：[crysister/rtl9617c-pe-offload](https://github.com/crysister/rtl9617c-pe-offload)
- 📶 Wi-Fi 硬件卸载（WFO）：[crysister/rtl9617c-wfo](https://github.com/crysister/rtl9617c-wfo)
- 🚀 智能硬件流控 v2：[crysister/luci-app-rtl9617c-qos-v2](https://github.com/crysister/luci-app-rtl9617c-qos-v2)

---

## 📄 开源协议

本项目基于 **GNU General Public License v2.0** 协议开源，详见 [LICENSE](LICENSE)。
