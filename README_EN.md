<div align="center">

# 📊 luci-app-rtl9617c-pe

**Real-Time Dual Taroko PE0 / PE1 Coprocessor Dashboard & One-Click Mode Controller for Realtek RTL9617C (Taurus)**

[简体中文](README.md) | **English**

[![License: GPL-2.0](https://img.shields.io/badge/License-GPL--2.0-blue.svg)](LICENSE)
[![Target: RTL9617C](https://img.shields.io/badge/Target-RTL9617C%20(Taurus)-brightgreen.svg)](https://github.com/crysister/rtl9617c-packages/blob/main/README_EN.md)
[![i18n: EN / 中文](https://img.shields.io/badge/i18n-English%20%7C%20%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-blueviolet.svg)](#live-screenshots)
[![Themes: Argon / Vantage / Bootstrap](https://img.shields.io/badge/Themes-Argon%20%7C%20Vantage%20%7C%20Bootstrap-orange.svg)](#key-highlights)

*Brings live telemetry, one-click role switching, on-demand hardware self-tests, and instant clock power-gating for RTL9617C's dual 800 MHz MIPS-I Packet Engines directly into LuCI.*

</div>

---

## ✨ Key Highlights

- **📈 Live Dual-Core 800 MHz Telemetry**: Real-time PE core clock (`800.0 MHz`), PE AXI bus clock (`400.0 MHz`), per-core PE0 / PE1 utilization bars, `PrId`, uptime, watchdog heartbeats, and DMA VP / L3QM enqueue counters.
- **🎛️ One-Click 3-Mode Role Switcher**: Switch cleanly between **Power-Off (Clock Gated)**, **General Wired Dataplane Offload (Non-Exclusive Shared)**, and **Hardware Wi-Fi Offload (WFO)** with automatic wireless hardware detection.
- **🔋 One-Click Release & Power-Down**: Stop all PE offload features and engage `PD_OFFLOAD` clock gating in one click to immediately cut idle power draw and heat.
- **🧪 Online Core & Crypto Engine Self-Tests**: Trigger MIPS-I CRC compute verification and on-die Crypto Engine checks straight from your browser — no SSH required.
- **🔍 Feature Occupancy Matrix & Live Ring Logs**: Inspect every active offload feature's PE core assignment, packets/bytes/queue depth, deep-link into owning LuCI views, and inspect the live PE ring buffer log.

---

## 🖼️ Live Screenshots

### 1. General Wired Dataplane Offload Mode (Youhua PT1500-H10)
<div align="center">
  <img src="docs/images/en/pe-dashboard.png" alt="RTL9617C PE Coprocessor Wired Offload Dashboard" width="95%" />
  <br />
  <sub>Live Youhua PT1500-H10 capture: dual 800 MHz cores running 4/5 non-exclusive wired offload features (FQ-CoDel, SRv6, Multicast, L3QM Direct-RX)</sub>
</div>

### 2. Hardware Wi-Fi Offload (WFO) Mode (Tianyi TYFZA1)
<div align="center">
  <img src="docs/images/en/pe-wfo.png" alt="Tianyi TYFZA1 PE Coprocessor Wi-Fi WFO Dashboard" width="95%" />
  <br />
  <sub>Live Tianyi TYFZA1 capture: kernel <code>rtw89 + rtl9617c/pe-radio.bin</code> active across 2/2 radios — PE0 handling RX Uplink WFO and PE1 handling TX Downlink WFO</sub>
</div>

---

## 🚀 Installation & Build

> [!IMPORTANT]
> **Required Main Tree**: To build **OpenWrt**, you **must** use [**lyq1996/rtl9617c-openwrt**](https://github.com/lyq1996/rtl9617c-openwrt) (`refactor` branch). To build **ImmortalWrt**, use [**crysister/rtl9617c-immortalwrt**](https://github.com/crysister/rtl9617c-immortalwrt). Both trees include the RTL9617C SoC kernel drivers and pre-configure `rtl9617c-packages` (vanilla upstream OpenWrt does not yet include the `rtl9617c` target).

```text
src-git rtl9617c https://github.com/crysister/rtl9617c-packages.git
```

```sh
./scripts/feeds update rtl9617c
./scripts/feeds install -a -p rtl9617c
```

Select `LuCI → Applications → luci-app-rtl9617c-pe` in `make menuconfig` (automatically pulls `rtl9617c-pe-offload` and `kmod-rtl9617c-pe`), then open **Network → PE Coprocessor Dashboard** in LuCI.

---

## 🔗 Related Repositories

- 📦 Unified Package Feed: [crysister/rtl9617c-packages](https://github.com/crysister/rtl9617c-packages/blob/main/README_EN.md)
- ⚙️ PE Kernel Driver & Firmware: [crysister/rtl9617c-pe-offload](https://github.com/crysister/rtl9617c-pe-offload/blob/main/README_EN.md)
- 📶 Wireless WFO Accelerator: [crysister/rtl9617c-wfo](https://github.com/crysister/rtl9617c-wfo/blob/main/README_EN.md)
- 🚀 Smart Hardware SQM v2: [crysister/luci-app-rtl9617c-qos-v2](https://github.com/crysister/luci-app-rtl9617c-qos-v2/blob/main/README_EN.md)

---

## 📄 License

Licensed under the **GNU General Public License v2.0 (GPL-2.0)** — see [LICENSE](LICENSE) for full details.
