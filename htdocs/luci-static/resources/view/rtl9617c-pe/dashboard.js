'use strict';
'require view';
'require dom';
'require rpc';
'require poll';
'require ui';

var callStatus = rpc.declare({
	object: 'luci.rtl9617c-pe',
	method: 'status'
});

var callSetMode = rpc.declare({
	object: 'luci.rtl9617c-pe',
	method: 'set_mode',
	params: [ 'mode' ],
	reject: true
});

var callSetFeature = rpc.declare({
	object: 'luci.rtl9617c-pe',
	method: 'set_feature',
	params: [ 'id', 'enabled', 'pe' ],
	reject: true
});

var callSetParams = rpc.declare({
	object: 'luci.rtl9617c-pe',
	method: 'set_params',
	params: [ 'fq_rate_kbps', 'fq_target_us', 'fq_ecn', 'mcast_rate_kbps', 'direct_rx_ldpid' ],
	reject: true
});

var callDisableAll = rpc.declare({
	object: 'luci.rtl9617c-pe',
	method: 'disable_all',
	reject: true
});

var callSelftest = rpc.declare({
	object: 'luci.rtl9617c-pe',
	method: 'selftest',
	params: [ 'core', 'iter', 'mode' ],
	reject: true
});

var callGetRules = rpc.declare({
	object: 'luci.rtl9617c-pe',
	method: 'get_rules',
	params: [ 'core' ]
});

var callIpsecSa = rpc.declare({
	object: 'luci.rtl9617c-pe',
	method: 'ipsec_sa',
	params: [ 'core', 'cmd' ],
	reject: true
});

var callSrv6Rule = rpc.declare({
	object: 'luci.rtl9617c-pe',
	method: 'srv6_rule',
	params: [ 'core', 'cmd' ],
	reject: true
});

var callGetLog = rpc.declare({
	object: 'luci.rtl9617c-pe',
	method: 'get_log',
	params: [ 'core' ]
});

var callReboot = rpc.declare({
	object: 'system',
	method: 'reboot',
	reject: true
});

function ensureCss() {
	if (document.getElementById('rtl9617c-pe-css'))
		return;
	var link = document.createElement('link');
	link.id = 'rtl9617c-pe-css';
	link.rel = 'stylesheet';
	link.href = L.resource('rtl9617c-pe/pe.css') + '?v=20261208a';
	document.head.appendChild(link);
}

function fmtMhz(hz) {
	var n = Number(hz) || 0;
	if (!n)
		return '-- MHz';
	return (n / 1000000).toFixed(1) + ' MHz';
}

function fmtPct(permille) {
	var p = Number(permille) || 0;
	if (p < 0) p = 0;
	if (p > 1000) p = 1000;
	return (p / 10).toFixed(1) + '%';
}

function fmtUptime(ms) {
	var sec = Math.floor((Number(ms) || 0) / 1000);
	if (sec <= 0)
		return '0s';
	var h = Math.floor(sec / 3600);
	var m = Math.floor((sec % 3600) / 60);
	var s = sec % 60;
	if (h > 0)
		return h + 'h ' + m + 'm ' + s + 's';
	if (m > 0)
		return m + 'm ' + s + 's';
	return s + 's';
}

function fmtCount(n) {
	n = Number(n) || 0;
	if (n >= 1000000000)
		return (n / 1000000000).toFixed(2) + 'G';
	if (n >= 1000000)
		return (n / 1000000).toFixed(2) + 'M';
	if (n >= 1000)
		return (n / 1000).toFixed(1) + 'K';
	return String(n);
}

function fmtBytes(b) {
	b = Number(b) || 0;
	if (b >= 1073741824)
		return (b / 1073741824).toFixed(2) + ' GiB';
	if (b >= 1048576)
		return (b / 1048576).toFixed(2) + ' MiB';
	if (b >= 1024)
		return (b / 1024).toFixed(1) + ' KiB';
	return b + ' B';
}

function badge(text, tone) {
	return E('span', { 'class': 'rp-badge' + (tone ? ' rp-' + tone : '') }, text);
}

function meterClass(permille) {
	if (permille >= 850)
		return 'rp-meter is-danger';
	if (permille >= 600)
		return 'rp-meter is-warn';
	return 'rp-meter is-good';
}

return view.extend({
	activeLogCore: 0,
	busyAction: false,
	wfoLocked: false,
	paramBuilt: false,

	load: function() {
		var self = this;
		ensureCss();
		return callStatus().catch(function() { return null; }).then(function(st) {
			var wifi = (st && st.wireless) || {};
			var wfoLocked = !!(st && (st.wfo_locked || wifi.wfo_kernel_managed));
			self.wfoLocked = wfoLocked;
			var reqs = [
				callGetLog(0).catch(function() { return { log: '' }; })
			];
			if (st && !wfoLocked) {
				reqs.push(callGetRules(0).catch(function() { return { ipsec_sas: [], srv6_rules: [] }; }));
				reqs.push(callGetRules(1).catch(function() { return { ipsec_sas: [], srv6_rules: [] }; }));
			}
			return Promise.all(reqs).then(function(rest) {
				return [
					st,
					rest[0],
					rest[1] || { ipsec_sas: [], srv6_rules: [] },
					rest[2] || { ipsec_sas: [], srv6_rules: [] }
				];
			});
		});
	},

	runAction: function(promise, okMsg) {
		var self = this;
		if (self.busyAction)
			return;
		self.busyAction = true;
		return promise.then(function(res) {
			self.busyAction = false;
			if (res && res.ok === false) {
				ui.addNotification(null, E('p', _('Operation failed: %s').format(res.error ? _(res.error) : _('Unknown error'))), 'warning');
			} else if (okMsg) {
				var msg = (typeof(okMsg) === 'function') ? okMsg(res) : okMsg;
				if (msg)
					ui.addNotification(null, E('p', msg), 'info');
			}
			return self.refreshNow();
		}).catch(function(err) {
			self.busyAction = false;
			ui.addNotification(null, E('p', _('RPC error: %s').format(err && err.message ? err.message : String(err))), 'danger');
		});
	},

	confirmReboot: function(pendingLabel) {
		ui.showModal(_('Confirm System Reboot'), [
			E('p', {}, _('Reboot now so PE0/PE1 switch to "%s" on boot? Network and wireless connections will briefly drop during reboot.').format(pendingLabel)),
			E('div', { 'class': 'right' }, [
				E('button', {
					'type': 'button',
					'class': 'cbi-button cbi-button-neutral',
					'click': ui.hideModal
				}, _('Cancel')),
				' ',
				E('button', {
					'type': 'button',
					'class': 'cbi-button cbi-button-apply important',
					'click': function() {
						ui.hideModal();
						return callReboot().then(function() {
							ui.showModal(_('Rebooting…'), [
								E('p', { 'class': 'spinning' }, _('Waiting for device...'))
							]);
							ui.awaitReconnect();
						}).catch(function(err) {
							ui.addNotification(null, E('p', _('Reboot failed: %s').format(err && err.message ? err.message : String(err))), 'danger');
						});
					}
				}, _('Reboot Now'))
			])
		]);
	},

	refreshNow: function() {
		var self = this;
		var skipRules = !!self.wfoLocked;
		var reqs = [
			callStatus().catch(function() { return null; }),
			callGetLog(self.activeLogCore).catch(function() { return { log: '' }; })
		];
		if (!skipRules) {
			reqs.push(callGetRules(0).catch(function() { return { ipsec_sas: [], srv6_rules: [] }; }));
			reqs.push(callGetRules(1).catch(function() { return { ipsec_sas: [], srv6_rules: [] }; }));
		}
		return Promise.all(reqs).then(function(res) {
			var st = res[0];
			if (!self.rootNode || !st)
				return;
			var wifi = st.wireless || {};
			var nowLocked = !!(st.wfo_locked || wifi.wfo_kernel_managed);
			self.wfoLocked = nowLocked;
			if (!nowLocked && skipRules) {
				return Promise.all([
					callGetRules(0).catch(function() { return { ipsec_sas: [], srv6_rules: [] }; }),
					callGetRules(1).catch(function() { return { ipsec_sas: [], srv6_rules: [] }; })
				]).then(function(r2) {
					self.renderDashboard(st, res[1] ? res[1].log : '', [ r2[0] || {}, r2[1] || {} ]);
				});
			}
			self.renderDashboard(st, res[1] ? res[1].log : '', [ res[2] || {}, res[3] || {} ]);
		});
	},

	renderDashboard: function(st, logText, rulesByCore) {
		var self = this;
		var canWrite = L.hasViewPermission();
		var wifi = st.wireless || {};
		var cores = st.cores || [];
		var features = st.features || [];
		var radios = wifi.radios || [];
		var wfoLocked = !!(st.wfo_locked || wifi.wfo_kernel_managed);
		var wfoActive = !!wifi.wfo_active;

		var activeFeatures = features.filter(function(f) { return f.enabled; });
		var anyRunning = cores.some(function(c) { return c.state === 'running'; });

		/* 1. Top hardware KPI summary */
		function modeTitle(m) {
			if (m === 'wifi_wfo')
				return _('Wi-Fi Hardware Offload');
			if (m === 'off')
				return _('All Off (Power Saving)');
			return _('General Wired Data-Plane Offload');
		}

		var wifiText, wifiTone, wifiBadge, wifiSub;
		if (wfoActive) {
			wifiText = _('Wireless WFO active (%s) · %s').format((wifi.phys || []).join(', '), wifi.wfo_fw || 'rtl9617c/pe-radio.bin');
			wifiTone = 'good';
			wifiBadge = _('WFO Active');
			wifiSub = _('Dual-PE Wi-Fi hardware offload is active (PE0 RX/uplink + PE1 TX/downlink A-MSDU, zero ARM forwarding overhead).');
		} else if (wifi.wfo_available && wifi.wfo_boot_enabled === false) {
			wifiText = _('Wireless (%s) · WFO disabled (Host CPU Wi-Fi active)').format((wifi.phys || []).join(', '));
			wifiTone = 'warn';
			wifiBadge = _('WFO Disabled');
			wifiSub = _('rtl9617c-wfo is disabled in /etc/modules.conf so PE0/PE1 can run general data-plane offloads; select "Hardware Wi-Fi Offload (WFO)" below to re-enable after reboot.');
		} else if (wifi.wfo_available) {
			wifiText = _('Wireless ready (%s) · WFO firmware installed (%s)').format((wifi.phys || []).join(', '), wifi.wfo_fw || 'rtl9617c/pe-radio.bin');
			wifiTone = 'good';
			wifiBadge = _('Available');
			wifiSub = _('On wireless models in the same SoC family with WFO firmware installed, you can switch to Wi-Fi hardware offload here.');
		} else if (wifi.present) {
			wifiText = _('Wireless detected (%s) · WFO firmware not installed').format((wifi.phys || []).join(', '));
			wifiTone = 'warn';
			wifiBadge = _('Unavailable');
			wifiSub = _('On wireless models in the same SoC family with WFO firmware installed, you can switch to Wi-Fi hardware offload here.');
		} else {
			wifiText = _('No wireless NIC on this device (wired data-plane offload only)');
			wifiTone = '';
			wifiBadge = _('Unavailable');
			wifiSub = _('On wireless models in the same SoC family with WFO firmware installed, you can switch to Wi-Fi hardware offload here.');
		}

		var modeLabel = modeTitle(st.mode);

		var modeKpi = wfoActive
			? String(wifi.active_radios || radios.length) + ' / ' + String(radios.length || (wifi.phys || []).length)
			: String(activeFeatures.length) + ' / ' + String(features.length);
		var modeSub = wfoActive
			? _('Active WFO radios (PE0 handles Wi-Fi RX/uplink, PE1 handles Wi-Fi TX/downlink)')
			: _('Enabled non-exclusive offload features (idle cores are clock-gated automatically)');

		var summaryGrid = E('div', { 'class': 'rp-grid-3' }, [
			E('div', { 'class': 'rp-card' }, [
				E('div', { 'class': 'rp-card-head' }, [
					E('h3', _('PE Core Frequency')),
					badge(wfoActive ? _('Kernel WFO Ready') : (st.driver_loaded ? _('Driver Ready') : _('Driver Not Loaded')), st.driver_loaded ? 'good' : 'danger')
				]),
				E('div', { 'class': 'rp-kpi' }, fmtMhz(st.pe_clk_hz)),
				E('div', { 'class': 'rp-kpi-sub' }, _('PE AXI Bus: %s · %s').format(fmtMhz(st.peaxi_clk_hz), st.arch || 'Taroko MIPS-I'))
			]),
			E('div', { 'class': 'rp-card' }, [
				E('div', { 'class': 'rp-card-head' }, [
					E('h3', _('Current Operating Mode')),
					badge(modeLabel, anyRunning ? 'good' : '')
				]),
				E('div', { 'class': 'rp-kpi' }, modeKpi),
				E('div', { 'class': 'rp-kpi-sub' }, modeSub)
			]),
			E('div', { 'class': 'rp-card' }, [
				E('div', { 'class': 'rp-card-head' }, [
					E('h3', _('Wireless Offload Detection')),
					badge(wifiBadge, wifiTone)
				]),
				E('div', { 'class': 'rp-note', 'style': 'margin-top:2px;font-size:13px;color:var(--rp-text)' }, wifiText),
				E('div', { 'class': 'rp-note' }, wifiSub)
			])
		]);

		/* 2. Mode selection bar + One-click disable all */
		var wfoLockTip = _('Managed by kernel Wi-Fi WFO (pe-radio.bin)');
		var pendingMode = st.reboot_required ? st.pending_mode : null;
		var pendingLabel = pendingMode ? modeTitle(pendingMode) : '';
		var disableAllTip = wfoLocked
			? _('Runtime clock-gating cannot stop active WFO; select "Power Saving (All Off)" below to apply after reboot')
			: null;

		var rebootBanner = pendingMode ? E('div', { 'class': 'rp-reboot-banner' }, [
			E('div', { 'class': 'rp-reboot-msg' }, [
				badge(_('Pending Reboot'), 'warn'),
				E('span', {}, pendingMode === 'wifi_wfo'
					? _('Reboot required to restore Wi-Fi Hardware Offload (WFO). Current mode "%s" stays active until reboot.').format(modeTitle(st.mode))
					: _('Reboot required: next boot will disable rtl9617c-wfo (Wi-Fi uses host ARM CPU) and release PE0/PE1 for "%s". Active WFO continues running until reboot.').format(pendingLabel))
			]),
			E('div', { 'class': 'rp-actions' }, [
				E('button', {
					'type': 'button',
					'class': 'cbi-button cbi-button-apply rp-btn-sm',
					'disabled': canWrite ? null : 'disabled',
					'click': function() { self.confirmReboot(pendingLabel); }
				}, _('Reboot Now')),
				E('button', {
					'type': 'button',
					'class': 'cbi-button cbi-button-neutral rp-btn-sm',
					'disabled': canWrite ? null : 'disabled',
					'click': function() {
						self.runAction(
							callSetMode(st.mode),
							_('Cancelled pending switch; keeping "%s" on boot.').format(modeTitle(st.mode))
						);
					}
				}, _('Cancel Switch'))
			])
		]) : null;

		var modeCard = E('div', { 'class': 'rp-card' }, [
			E('div', { 'class': 'rp-card-head' }, [
				E('h3', _('PE Role Mode & One-Click Release')),
				E('button', {
					'class': 'cbi-button cbi-button-remove',
					'disabled': (!canWrite || wfoLocked || (!anyRunning && activeFeatures.length === 0)) ? 'disabled' : null,
					'title': disableAllTip,
					'click': function() {
						self.runAction(callDisableAll(), _('All PE offload features disabled; PE0/PE1 have been reset and clock-gated.'));
					}
				}, _('Disable All & Save Power'))
			]),
			E('div', { 'class': 'rp-mode-bar' }, [
				E('button', {
					'class': 'rp-mode-btn' + (st.mode === 'off' ? ' is-active' : '') + (pendingMode === 'off' ? ' is-pending' : ''),
					'disabled': (!canWrite || (!wfoLocked && !st.driver_loaded)) ? 'disabled' : null,
					'title': wfoLocked
						? _('Blacklist rtl9617c-wfo and switch PE0/PE1 to power-saving off mode after reboot')
						: _('Disable all PE wired offloads and clock-gate PE0/PE1'),
					'click': function() {
						self.runAction(callSetMode('off'), function(res) {
							return (res && res.reboot_required)
								? _('Saved! PE0/PE1 will release WFO and power off after reboot.')
								: _('Switched to power-saving off mode; PE0/PE1 clock-gated.');
						});
					}
				}, pendingMode === 'off' ? _('Power Saving (All Off)') + ' · ' + _('Pending Reboot') : _('Power Saving (All Off)')),
				E('button', {
					'class': 'rp-mode-btn' + (st.mode === 'offload' ? ' is-active' : '') + (pendingMode === 'offload' ? ' is-pending' : ''),
					'disabled': (!canWrite || (!wfoLocked && !st.driver_loaded)) ? 'disabled' : null,
					'title': wfoLocked
						? _('Disable rtl9617c-wfo after reboot so PE0/PE1 can run FQ-CoDel / IPsec / SRv6 / Multicast / Direct-RX (Wi-Fi uses host ARM CPU)')
						: _('Assign PE0/PE1 to general wired data-plane offload mode'),
					'click': function() {
						self.runAction(callSetMode('offload'), function(res) {
							return (res && res.reboot_required)
								? _('Saved! PE0/PE1 will switch to General Data-Plane Offload after reboot.')
								: _('Switched to general wired data-plane offload mode.');
						});
					}
				}, pendingMode === 'offload' ? _('General Data-Plane Offload (Shared)') + ' · ' + _('Pending Reboot') : _('General Data-Plane Offload (Shared)')),
				E('button', {
					'class': 'rp-mode-btn' + (st.mode === 'wifi_wfo' ? ' is-active' : '') + (pendingMode === 'wifi_wfo' ? ' is-pending' : ''),
					'disabled': (!canWrite || !wifi.wfo_available) ? 'disabled' : null,
					'title': wifi.wfo_available
						? (wfoLocked ? _('Wi-Fi hardware offload (WFO) is active') : _('Enable rtl9617c-wfo on next boot to restore Dual-PE Wi-Fi hardware offload'))
						: wifiText,
					'click': function() {
						self.runAction(callSetMode('wifi_wfo'), function(res) {
							return (res && res.reboot_required)
								? _('Saved! Wi-Fi Hardware Offload (WFO) will take effect after reboot.')
								: _('Wi-Fi hardware offload mode kept active on boot.');
						});
					}
				}, pendingMode === 'wifi_wfo' ? _('Hardware Wi-Fi Offload (WFO)') + ' · ' + _('Pending Reboot') : _('Hardware Wi-Fi Offload (WFO)'))
			]),
			rebootBanner,
			E('p', { 'class': 'rp-note' }, wfoLocked
				? _('PE0/PE1 are currently owned by kernel rtw89 + pe-radio.bin Wi-Fi Hardware Offload (WFO), so live wired feature toggles and clock-gating controls are locked. You can select "General Data-Plane Offload (Shared)" or "Power Saving (All Off)" above to disable rtl9617c-wfo and switch PE0/PE1 after reboot.')
				: _('In "General Data-Plane Offload" mode, multiple wired offload features share the same bare-metal firmware without exclusive conflict (even on wireless models once WFO is disabled via reboot). When a PE core has no active features, it is automatically reset and clock-gated (PD_OFFLOAD) to reduce power consumption and heat.'))
		].filter(Boolean));

		/* 3. Per-core PE0 / PE1 cards */
		var coreCards = cores.map(function(c) {
			var isWfoCore = (c.owner === 'kernel_wfo' && c.wfo);
			var isRun = c.state === 'running';
			var isFault = c.state === 'fault';

			if (isWfoCore) {
				var w = c.wfo;
				var isPe0 = (w.role === 'rx_uplink' || c.core === 0);
				var utilPct = isRun ? (Number(c.util_permille) || 0) : 0;
				var winMs = Number(c.window_cycles) || 0;
				var busyMs = Number(c.busy_cycles) || 0;
				var busyWindowStr = winMs > 0
					? ((busyMs / 1000000).toFixed(2) + ' / ' + (winMs / 1000000).toFixed(0) + ' ms')
					: '--';
				var wBadge = isFault ? badge(_('Fault Protected'), 'danger') : badge(_('WFO Running'), 'good');
				var wKpi = fmtPct(utilPct);
				var wFramesSub = isPe0
					? fmtCount(w.ul_fwd || 0) + ' ' + _('frames')
					: fmtCount(w.ni_rec || 0) + ' ' + _('frames');
				var wPill = isPe0
					? _('Wi-Fi RX / Uplink WFO (802.11 → NI VP)')
					: _('Wi-Fi TX / Downlink WFO (NI EPP → A-MSDU)');
				var wCommonMeta = [
					E('div', {}, [ 'PrId: ', E('span', { 'class': 'rp-mono' }, isRun ? (c.cp0_prid || '--') : '--') ]),
					E('div', {}, _('Uptime: %s').format(fmtUptime(c.uptime_ms))),
					E('div', {}, _('Watchdog Heartbeat: %s').format(String(c.heartbeat || 0))),
					E('div', {}, _('Busy / Window: %s').format(busyWindowStr))
				];
				var wMeta = isPe0 ? wCommonMeta.concat([
					E('div', {}, [ _('WFO Firmware:'), ' ', E('span', { 'class': 'rp-mono' }, w.firmware || 'rtl9617c/pe-radio.bin') ]),
					E('div', {}, _('Attached Radios: %d (%s)').format(w.radios || 0, (w.vps && w.vps.length) ? w.vps.join(', ') : '--')),
					E('div', {}, _('Air Captured: %s').format(fmtCount(w.cap || 0))),
					E('div', {}, _('HW Uplink Fwd: %s').format(fmtCount(w.ul_fwd || 0))),
					E('div', {}, _('Uplink A-MSDU: %s').format(fmtCount(w.ul_amsdu || 0))),
					E('div', {}, _('NI Busy / Faults: %s / %s').format(fmtCount(w.ni_busy || 0), String(w.faults || 0)))
				]) : wCommonMeta.concat([
					E('div', {}, [ _('WFO Firmware:'), ' ', E('span', { 'class': 'rp-mono' }, w.firmware || 'rtl9617c/pe-radio.bin') ]),
					E('div', {}, _('Attached Radios: %d (%s)').format(w.radios || 0, (w.cpus && w.cpus.length) ? w.cpus.join(', ') : '--')),
					E('div', {}, _('NI Sent / Reclaimed: %s / %s').format(fmtCount(w.ni_sent || 0), fmtCount(w.ni_rec || 0))),
					E('div', {}, _('HW MPDU / A-MSDU: %s / %s').format(fmtCount(w.mpdu || 0), fmtCount(w.amsdu || 0))),
					E('div', {}, _('TX Drops / Failures: %s / %s').format(fmtCount(w.drop || 0), fmtCount(w.ni_fail || 0))),
					E('div', {}, _('Active Peers / Faults: %s / %s').format(String(w.peers || 0), String(w.faults || 0)))
				]);

				return E('div', { 'class': 'rp-card' }, [
					E('div', { 'class': 'rp-card-head' }, [
						E('h3', _('PE%d Coprocessor').format(c.core)),
						E('div', { 'class': 'rp-actions' }, [ wBadge ])
					]),
					E('div', { 'style': 'display:flex;align-items:baseline;justify-content:space-between;gap:10px' }, [
						E('div', { 'class': 'rp-kpi' }, wKpi),
						E('div', { 'class': 'rp-kpi-sub' }, fmtMhz(c.pe_clk_hz || st.pe_clk_hz) + ' · ' + wFramesSub)
					]),
					E('div', { 'class': isFault ? 'rp-meter is-danger' : meterClass(utilPct) }, [
						E('span', { 'style': 'width:' + (isFault ? 100 : (utilPct / 10)).toFixed(1) + '%' })
					]),
					E('div', { 'style': 'margin-top:6px;min-height:26px' }, [
						E('span', { 'class': 'rp-pill' }, wPill)
					]),
					E('div', { 'class': 'rp-meta-row' }, wMeta)
				]);
			}

			var stBadge = isRun
				? badge(_('Running'), 'good')
				: (isFault ? badge(_('Fault Protected'), 'danger') : badge(c.clk_gated ? _('Clock-Gated') : _('Stopped'), ''));

			var coreFeats = features.filter(function(f) { return f.enabled && f.pe === c.core; });
			var pills = coreFeats.length
				? coreFeats.map(function(f) { return E('span', { 'class': 'rp-pill' }, _(f.name)); })
				: [ E('span', { 'class': 'rp-note', 'style': 'margin:0' }, isRun ? _('Idle Ready') : _('No features assigned (idle power-saving)')) ];

			var utilPct = isRun ? (Number(c.util_permille) || 0) : 0;

			return E('div', { 'class': 'rp-card' }, [
				E('div', { 'class': 'rp-card-head' }, [
					E('h3', _('PE%d Coprocessor').format(c.core)),
					E('div', { 'class': 'rp-actions' }, [
						stBadge,
						E('button', {
							'class': 'cbi-button cbi-button-action rp-btn-sm',
							'disabled': (canWrite && isRun) ? null : 'disabled',
							'title': _('Run 8000 rounds of FNV-1a verification on PE%d to test real compute throughput and utilization reporting').format(c.core),
							'click': function() {
								self.runAction(
									callSelftest(c.core, 8000, 'crc'),
									_('PE%d MIPS-I self-test passed (CRC verified).').format(c.core)
								);
							}
						}, _('Self-Test')),
						E('button', {
							'class': 'cbi-button cbi-button-neutral rp-btn-sm',
							'disabled': (canWrite && isRun) ? null : 'disabled',
							'title': _('Verify ATU[7] 0x90500000 HW Crypto DMA from PE%d using NIST AES-128-GCM KAT').format(c.core),
							'click': function() {
								self.runAction(
									callSelftest(c.core, 0, 'crypto'),
									_('PE%d HW Crypto AES-128-GCM KAT passed (rev 0x20200104).').format(c.core)
								);
							}
						}, _('Crypto KAT'))
					])
				]),
				E('div', { 'style': 'display:flex;align-items:baseline;justify-content:space-between;gap:10px' }, [
					E('div', { 'class': 'rp-kpi' }, fmtPct(utilPct)),
					E('div', { 'class': 'rp-kpi-sub' }, fmtMhz(c.pe_clk_hz || st.pe_clk_hz))
				]),
				E('div', { 'class': meterClass(utilPct) }, [
					E('span', { 'style': 'width:' + (utilPct / 10).toFixed(1) + '%' })
				]),
				E('div', { 'style': 'margin-top:6px;min-height:26px' }, pills),
				E('div', { 'class': 'rp-meta-row' }, [
					E('div', {}, [ 'PrId: ', E('span', { 'class': 'rp-mono' }, isRun ? (c.cp0_prid || '--') : '--') ]),
					E('div', {}, _('Uptime: %s').format(fmtUptime(c.uptime_ms))),
					E('div', {}, _('Watchdog Heartbeat: %s').format(String(c.heartbeat || 0))),
					E('div', {}, [ _('Feature Mask:'), ' ', E('span', { 'class': 'rp-mono' }, '0x' + (Number(c.feature_mask) || 0).toString(16)) ]),
					E('div', {}, _('DMA VP: %s').format(c.dma_vp_ready ? _('VP%s Ready').format(String(c.dma_vp_id)) : _('Unbound'))),
					E('div', {}, _('L3QM Direct-RX: %s').format(c.rx_ready ? _('Ready · Recycled %s').format(fmtCount(c.direct_rx_recycled)) : _('Off'))),
					E('div', {}, _('HW Crypto: %s').format(c.crypto_armed ? _('Armed (%s · Ops %s / Err %s)').format(c.crypto_rev || '0x0', fmtCount(c.crypto_ops), fmtCount(c.crypto_errs)) : _('ARM-Owned'))),
					E('div', {}, _('Enqueue / Bypass: %s / %s').format(fmtCount(c.dp_enq), fmtCount(c.dp_bypass)))
				])
			]);
		});

		/* 3b. Live Wi-Fi WFO radio table when radios are attached */
		var wfoRadioCard = null;
		if (radios.length > 0) {
			var radioRows = radios.map(function(r) {
				var rOk = r.attached && r.running && !r.faults;
				var rBadge = r.faults
					? badge(_('Fault Protected'), 'danger')
					: (rOk ? badge(_('WFO Running'), 'good') : badge(_('Detached'), 'warn'));
				var hwPath = 'Slot ' + r.slot + ' · CPU' + r.cpu + ' · EQ' + r.eq + ' · VP' + r.vp;
				var dlInfo = fmtCount(r.pe1_ni_rec || 0) + ' · A-MSDU ' + fmtCount(r.pe1_amsdu || 0) + ' · ' + _('Fail %s').format(String(r.pe1_ni_fail || 0));
				var ulInfo = fmtCount(r.pe0_ul_fwd || 0) + ' · A-MSDU ' + fmtCount(r.pe0_ul_amsdu || 0) + ' · ' + _('Busy %s').format(fmtCount(r.pe0_ni_busy || 0));
				return E('tr', {}, [
					E('td', {}, [
						E('strong', {}, r.phy),
						E('div', { 'class': 'rp-note rp-mono', 'style': 'margin-top:2px' }, r.driver || 'rtw89')
					]),
					E('td', {}, [
						E('div', { 'class': 'rp-mono' }, r.route_dev || '--'),
						E('div', { 'class': 'rp-note rp-mono', 'style': 'margin-top:2px' }, hwPath)
					]),
					E('td', {}, [
						rBadge,
						E('div', { 'class': 'rp-note', 'style': 'margin-top:2px' }, (r.ni_active && r.uplink_armed) ? _('NI + UL Armed') : _('Partial'))
					]),
					E('td', { 'class': 'rp-mono' }, dlInfo),
					E('td', { 'class': 'rp-mono' }, ulInfo),
					E('td', { 'class': 'rp-mono' }, _('%d peers · %d faults').format(r.peers || 0, r.faults || 0))
				]);
			});
			wfoRadioCard = E('div', { 'class': 'rp-card' }, [
				E('div', { 'class': 'rp-card-head' }, [
					E('h3', _('Wi-Fi Hardware Offload Radios (Dual-PE WFO)')),
					badge(_('%d / %d active').format(wifi.active_radios || 0, radios.length), wifi.active_radios ? 'good' : 'warn')
				]),
				E('div', { 'class': 'rp-table-wrap' }, [
					E('table', { 'class': 'rp-table' }, [
						E('thead', {}, E('tr', {}, [
							E('th', {}, _('Radio / Driver')),
							E('th', {}, _('Interface / HW Path')),
							E('th', {}, _('Status')),
							E('th', {}, _('PE1 Downlink WFO')),
							E('th', {}, _('PE0 Uplink WFO')),
							E('th', {}, _('Peers / Faults'))
						])),
						E('tbody', {}, radioRows)
					])
				])
			]);
		}

		/* 4. Feature occupancy table */
		var featRows = features.map(function(f) {
			var fName = _(f.name);
			var sel = E('select', {
				'class': 'rp-sel',
				'disabled': (!canWrite || wfoLocked) ? 'disabled' : null,
				'change': function(ev) {
					var newPe = parseInt(ev.target.value, 10);
					self.runAction(
						callSetFeature(f.id, f.enabled, newPe),
						_('Assigned "%s" to PE%d.').format(fName, newPe)
					);
				}
			}, [
				E('option', { 'value': '0', 'selected': f.pe === 0 ? 'selected' : null }, 'PE0'),
				E('option', { 'value': '1', 'selected': f.pe === 1 ? 'selected' : null }, 'PE1')
			]);

			var stCell;
			if (wfoLocked)
				stCell = badge(_('Locked by WFO'), '');
			else if (f.active && f.hw_bound)
				stCell = badge(_('Hardware Direct'), 'good');
			else if (f.active && !f.hw_bound)
				stCell = badge(_('Framework Placeholder'), 'warn');
			else if (f.enabled)
				stCell = badge(_('Standby'), 'warn');
			else
				stCell = badge(_('Disabled'), '');

			var statSub = (f.active && f.hw_bound)
				? E('div', { 'class': 'rp-note', 'style': 'margin-top:2px' },
					_('Queue %s · Drops %s · ECN %s').format(String(f.qdepth || 0), fmtCount(f.drops || 0), fmtCount(f.ecn_marks || 0)))
				: null;

			return E('tr', {}, [
				E('td', { 'class': 'rq-wrap rp-wrap' }, [
					E('strong', {}, fName),
					E('div', { 'class': 'rp-note', 'style': 'margin-top:2px' }, _(f.desc))
				]),
				E('td', {}, E('a', { 'href': L.url(f.module_url) }, _(f.module_title) + ' ↗')),
				E('td', {}, sel),
				E('td', {}, stCell),
				E('td', { 'class': 'rp-mono' }, fmtPct(f.util_permille)),
				E('td', { 'class': 'rp-mono' }, [
					E('div', {}, fmtCount(f.packets) + ' / ' + fmtBytes(f.bytes)),
					statSub
				].filter(Boolean)),
				E('td', {}, f.enabled
					? E('button', {
						'class': 'cbi-button cbi-button-remove rp-btn-sm',
						'disabled': (!canWrite || wfoLocked) ? 'disabled' : null,
						'click': function() {
							self.runAction(
								callSetFeature(f.id, false, f.pe),
								_('Disabled PE offload for "%s".').format(fName)
							);
						}
					}, _('Disable'))
					: E('button', {
						'class': 'cbi-button cbi-button-positive rp-btn-sm',
						'disabled': (!canWrite || wfoLocked || !st.driver_loaded) ? 'disabled' : null,
						'title': wfoLocked ? wfoLockTip : null,
						'click': function() {
							self.runAction(
								callSetFeature(f.id, true, f.pe),
								_('Enabled on PE%d: "%s".').format(f.pe, fName)
							);
						}
					}, _('Enable')))
			]);
		});

		var featCard = E('div', { 'class': 'rp-card' }, [
			E('div', { 'class': 'rp-card-head' }, [
				E('h3', _('PE Feature Allocation (One-Click Disable & Live Core Migration)')),
				badge(wfoLocked ? _('WFO Exclusive') : _('%d active').format(activeFeatures.length), activeFeatures.length ? 'good' : '')
			]),
			E('div', { 'class': 'rp-table-wrap' }, [
				E('table', { 'class': 'rp-table' }, [
					E('thead', {}, E('tr', {}, [
						E('th', {}, _('Offload Feature')),
						E('th', {}, _('Owner Module')),
						E('th', {}, _('Core')),
						E('th', {}, _('Status')),
						E('th', {}, _('Utilization')),
						E('th', {}, _('Packets / Traffic / AQM')),
						E('th', {}, _('Action'))
					])),
					E('tbody', {}, featRows)
				])
			])
		]);

		/* 5. Live PE IPsec SA & SRv6 Policy Table readback (wired offload mode only) */
		var rulesCard = null;
		if (!wfoLocked) {
			var ruleLines = [];
			(rulesByCore || []).forEach(function(rc, idx) {
				((rc && rc.ipsec_sas) || []).forEach(function(line) {
					ruleLines.push('PE' + idx + ' IPsec: ' + line);
				});
				((rc && rc.srv6_rules) || []).forEach(function(line) {
					ruleLines.push('PE' + idx + ' SRv6:  ' + line);
				});
			});
			rulesCard = E('div', { 'class': 'rp-card' }, [
				E('div', { 'class': 'rp-card-head' }, [
					E('h3', _('Active PE Hardware IPsec SA & SRv6 Policies')),
					badge(_('%d entries').format(ruleLines.length), ruleLines.length ? 'good' : '')
				]),
				E('pre', { 'class': 'rp-log rp-mono', 'style': 'max-height:160px' },
					ruleLines.length ? ruleLines.join('\n') : _('(No PE IPsec SAs or SRv6 rules programmed yet; configure via the panel below or /sys/kernel/rtl9617c_pe/pe{0,1}/{ipsec_sa,srv6_rule})'))
			]);
		}

		/* 6. Live PE ring log / WFO telemetry viewer */
		var logCard = E('div', { 'class': 'rp-card' }, [
			E('div', { 'class': 'rp-card-head' }, [
				E('h3', wfoLocked ? _('PE Kernel WFO Telemetry (Live Snapshot)') : _('PE Bare-Metal Runtime Log (Live Ring Buffer)')),
				E('div', { 'class': 'rp-log-tabs' }, [
					E('button', {
						'type': 'button',
						'class': 'rp-tab-btn' + (self.activeLogCore === 0 ? ' is-active' : ''),
						'click': function() { self.activeLogCore = 0; self.refreshNow(); }
					}, _('PE0 Log')),
					E('button', {
						'type': 'button',
						'class': 'rp-tab-btn' + (self.activeLogCore === 1 ? ' is-active' : ''),
						'click': function() { self.activeLogCore = 1; self.refreshNow(); }
					}, _('PE1 Log'))
				])
			]),
			E('pre', { 'class': 'rp-log rp-mono' }, logText && logText.length ? logText : _('(No log output from this core yet)'))
		]);

		self.wfoLocked = wfoLocked;
		if (self.paramNode) {
			if (!self.paramBuilt) {
				dom.content(self.paramNode, self.buildParamCard(st));
				self.paramBuilt = true;
			}
			self.paramNode.style.display = wfoLocked ? 'none' : '';
		}

		dom.content(self.dynNode || self.rootNode, [
			E('div', { 'class': 'rp-header' }, [
				E('div', {}, [
					E('div', { 'class': 'rp-eyebrow' }, 'RTL9617C TAURUS COPROCESSOR'),
					E('h2', {}, _('PE Coprocessor Dashboard')),
					E('div', { 'class': 'rp-note' }, wfoLocked
						? _('Monitor PE0/PE1 real-time clocks and kernel Dual-PE Wi-Fi Hardware Offload (WFO) telemetry across active radios.')
						: _('Monitor PE0/PE1 real-time clocks, L3QM Direct-RX rings, ATU[7] HW Crypto handover, DMA VP queues, and AQM counters with live core migration and clock gating.'))
				])
			]),
			summaryGrid,
			modeCard,
			E('div', { 'class': 'rp-grid' }, coreCards),
			wfoRadioCard,
			featCard,
			rulesCard,
			logCard
		].filter(Boolean));
	},

	buildParamCard: function(st) {
		var self = this;
		var p = (st && st.params) || {};
		var inpFqRate = E('input', {
			'type': 'number', 'min': '0', 'max': '10000000', 'step': '1000',
			'class': 'cbi-input-text rp-param-input',
			'value': String(p.fq_rate_kbps != null ? p.fq_rate_kbps : 0)
		});
		var inpFqTarget = E('input', {
			'type': 'number', 'min': '100', 'max': '100000', 'step': '500',
			'class': 'cbi-input-text rp-param-input',
			'value': String(p.fq_target_us != null ? p.fq_target_us : 5000)
		});
		var inpMcastRate = E('input', {
			'type': 'number', 'min': '0', 'max': '10000000', 'step': '1000',
			'class': 'cbi-input-text rp-param-input',
			'value': String(p.mcast_rate_kbps != null ? p.mcast_rate_kbps : 0)
		});
		var inpDirectLdpid = E('input', {
			'type': 'number', 'min': '0', 'max': '63', 'step': '1',
			'class': 'cbi-input-text rp-param-input',
			'value': String(p.direct_rx_ldpid != null ? p.direct_rx_ldpid : 25)
		});
		var inpEcn = E('input', {
			'type': 'checkbox',
			'checked': (p.fq_ecn === undefined || p.fq_ecn) ? 'checked' : null
		});

		var selRuleCore = E('select', { 'class': 'rp-sel' }, [
			E('option', { 'value': '0' }, 'PE0 (LDPID 0x14)'),
			E('option', { 'value': '1' }, 'PE1 (LDPID 0x15)')
		]);
		var selRuleType = E('select', { 'class': 'rp-sel' }, [
			E('option', { 'value': 'ipsec' }, _('IPsec ESP SA')),
			E('option', { 'value': 'srv6' }, _('SRv6 Policy'))
		]);
		var inpRuleCmd = E('input', {
			'type': 'text',
			'class': 'cbi-input-text',
			'style': 'flex:1;min-width:260px',
			'autocomplete': 'off',
			'autocorrect': 'off',
			'autocapitalize': 'off',
			'spellcheck': 'false',
			'placeholder': 'add 0 enc gcm 12345678 10.0.0.1 10.0.0.2 25 00112233445566778899aabbccddeeff aabbccdd'
		});

		return E('div', {}, [
			E('div', { 'class': 'rp-card' }, [
				E('div', { 'class': 'rp-card-head' }, [
					E('h3', _('PE Data-Plane & Direct-RX Parameters (1ns PTP Hardware Timer)')),
					E('button', {
						'type': 'button',
						'class': 'cbi-button cbi-button-apply',
						'disabled': L.hasViewPermission() ? null : 'disabled',
						'click': function() {
							var rq = parseInt(inpFqRate.value, 10) || 0;
							var tq = parseInt(inpFqTarget.value, 10) || 5000;
							var mq = parseInt(inpMcastRate.value, 10) || 0;
							var dl = parseInt(inpDirectLdpid.value, 10);
							if (isNaN(dl) || dl < 0 || dl > 63) dl = 25;
							var ecn = inpEcn.checked ? 1 : 0;
							self.runAction(
								callSetParams(rq, tq, ecn, mq, dl),
								_('Applied PE parameters (FQ=%d kbps, ECN=%d, Direct-RX LDPID=%d).').format(rq, ecn, dl)
							);
						}
					}, _('Save & Apply Live'))
				]),
				E('div', { 'class': 'rp-param-grid' }, [
					E('label', { 'class': 'rp-param-field' }, [ E('span', {}, _('FQ-CoDel Shaping Rate (kbps, 0=unlimited)')), inpFqRate ]),
					E('label', { 'class': 'rp-param-field' }, [ E('span', {}, _('CoDel Target Delay (us)')), inpFqTarget ]),
					E('label', { 'class': 'rp-param-field' }, [ E('span', {}, _('Multicast Pacing Rate (kbps, 0=unlimited)')), inpMcastRate ]),
					E('label', { 'class': 'rp-param-field' }, [ E('span', {}, _('Direct-RX Egress LDPID (25=L3FE, 6=LAN1, 7=PON)')), inpDirectLdpid ]),
					E('label', { 'class': 'rp-param-check' }, [ inpEcn, E('span', {}, _('Enable ECN CE Marking')) ])
				]),
				E('div', { 'class': 'rp-note', 'style': 'margin-top:8px' },
					_('Tip: Direct-RX LDPID 25 (0x19) re-injects packets cleanly into L3FE for hardware routing; use L3 CLS TCAM redirect (ldpid=pe0/pe1) to steer specific flows into PE0/PE1 zero-CPU rings.'))
			]),
			E('div', { 'class': 'rp-card' }, [
				E('div', { 'class': 'rp-card-head' }, [
					E('h3', _('Program PE IPsec ESP SA / SRv6 Policy')),
					E('div', { 'class': 'rp-actions' }, [
						E('button', {
							'type': 'button',
							'class': 'cbi-button cbi-button-apply rp-btn-sm',
							'disabled': L.hasViewPermission() ? null : 'disabled',
							'click': function() {
								var core = parseInt(selRuleCore.value, 10) || 0;
								var cmd = (inpRuleCmd.value || '').trim();
								if (!cmd) return;
								var fn = selRuleType.value === 'srv6' ? callSrv6Rule : callIpsecSa;
								self.runAction(fn(core, cmd), _('Applied PE%d hardware rule.').format(core));
							}
						}, _('Apply Command')),
						E('button', {
							'type': 'button',
							'class': 'cbi-button cbi-button-remove rp-btn-sm',
							'disabled': L.hasViewPermission() ? null : 'disabled',
							'click': function() {
								var core = parseInt(selRuleCore.value, 10) || 0;
								var fn = selRuleType.value === 'srv6' ? callSrv6Rule : callIpsecSa;
								self.runAction(fn(core, 'flush'), _('Flushed PE%d rules.').format(core));
							}
						}, _('Flush Table'))
					])
				]),
				E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:8px;align-items:center' }, [
					selRuleCore, selRuleType, inpRuleCmd
				]),
				E('div', { 'class': 'rp-note', 'style': 'margin-top:8px' },
					_('IPsec syntax: add <idx> <enc|dec> gcm <spi_hex> <src_v4> <dst_v4> <ldpid> <key_hex> [salt_hex] [dmac] [smac] · SRv6 syntax: add <idx> <end|encap|decap> <dst_v6>/<plen> <ldpid> [src_v6] [sid0] [sid1]'))
			])
		]);
	},

	render: function(data) {
		var self = this;
		var st = data && data[0];
		var logText = data && data[1] ? data[1].log : '';
		var rulesByCore = [ (data && data[2]) || {}, (data && data[3]) || {} ];

		self.dynNode = E('div');
		self.paramNode = E('div');
		self.paramBuilt = false;
		self.rootNode = E('div', { 'class': 'rtlpe' }, [ self.dynNode, self.paramNode ]);
		if (st) {
			self.renderDashboard(st, logText, rulesByCore);
		} else {
			self.paramNode.style.display = 'none';
			dom.content(self.dynNode, E('div', { 'class': 'rp-card' }, [
				E('h3', {}, _('Unable to connect to luci.rtl9617c-pe service')),
				E('p', { 'class': 'rp-note' }, _('Please ensure rtl9617c-pe-offload is installed and restart rpcd.'))
			]));
		}

		poll.add(function() {
			return self.refreshNow();
		}, 2);

		return self.rootNode;
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
