'use strict';
'require view';
'require rpc';
'require poll';

var callOverview = rpc.declare({ object: 'rg500l-panel', method: 'overview', expect: {} });
var callCellular = rpc.declare({ object: 'dlink-cellular', method: 'summary', expect: {} });
var callRedial = rpc.declare({ object: 'dlink-cellular', method: 'wan_redial', params: ['confirm'], expect: {} });
var callAirplane = rpc.declare({ object: 'dlink-cellular', method: 'airplane_set', params: ['enabled', 'expected', 'confirm'], expect: {} });
var callReboot = rpc.declare({ object: 'rg500l-panel', method: 'slot_reboot', expect: {} });

function fmtBytes(b) {
	b = Number(b) || 0;
	var u = ['B', 'KB', 'MB', 'GB', 'TB'], i = 0;
	while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
	return b.toFixed(i === 0 ? 0 : (b >= 100 ? 1 : 2)) + ' ' + u[i];
}

function fmtSpeed(bps) {
	bps = Number(bps) || 0;
	if (bps < 0) bps = 0;
	if (bps < 1024) return bps.toFixed(0) + ' B/s';
	if (bps < 1048576) return (bps / 1024).toFixed(1) + ' KB/s';
	return (bps / 1048576).toFixed(2) + ' MB/s';
}

function fmtUptime(s) {
	s = Number(s) || 0;
	var d = Math.floor(s / 86400); s %= 86400;
	var h = Math.floor(s / 3600); s %= 3600;
	var m = Math.floor(s / 60);
	var p = [];
	if (d > 0) p.push(d + '天');
	if (h > 0 || d > 0) p.push(h + '小时');
	p.push(m + '分钟');
	return p.join(' ');
}

function tempColor(c) {
	if (c >= 70) return '#f5365c';
	if (c >= 55) return '#fb6340';
	return '#2dce89';
}

function rsrpGrade(v) {
	if (v === null || v === undefined || isNaN(v)) return { text: '未知', pct: 0, color: '#8898aa' };
	if (v >= -85) return { text: '极佳', pct: 100, color: '#2dce89' };
	if (v >= -95) return { text: '良好', pct: 78, color: '#2dce89' };
	if (v >= -105) return { text: '一般', pct: 55, color: '#fb6340' };
	if (v >= -115) return { text: '较弱', pct: 32, color: '#f5365c' };
	return { text: '很差', pct: 14, color: '#f5365c' };
}

function buildSparkline(rxHist, txHist) {
	var W = 520, H = 104, pad = 6;
	var maxV = 10240;
	rxHist.concat(txHist).forEach(function(v) { if (v > maxV) maxV = v; });
	maxV *= 1.15;

	var toPts = function(arr) {
		var n = Math.max(2, arr.length);
		return arr.map(function(v, i) {
			var x = pad + (W - 2 * pad) * (i / (n - 1));
			var y = H - pad - (H - 2 * pad) * Math.min(1, v / maxV);
			return x.toFixed(1) + ',' + y.toFixed(1);
		}).join(' ');
	};

	var rxPts = toPts(rxHist);
	var txPts = toPts(txHist);
	var rxArea = pad + ',' + (H - pad) + ' ' + rxPts + ' ' + (W - pad) + ',' + (H - pad);

	var svgHtml =
		'<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" style="width:100%;height:104px;display:block">' +
		'<defs><linearGradient id="rgRxFill" x1="0" y1="0" x2="0" y2="1">' +
		'<stop offset="0%" stop-color="#5e72e4" stop-opacity="0.28"/>' +
		'<stop offset="100%" stop-color="#5e72e4" stop-opacity="0.02"/>' +
		'</linearGradient></defs>' +
		'<line x1="0" y1="' + (H * 0.33).toFixed(0) + '" x2="' + W + '" y2="' + (H * 0.33).toFixed(0) + '" stroke="rgba(136,152,170,0.18)" stroke-dasharray="3,3"/>' +
		'<line x1="0" y1="' + (H * 0.66).toFixed(0) + '" x2="' + W + '" y2="' + (H * 0.66).toFixed(0) + '" stroke="rgba(136,152,170,0.18)" stroke-dasharray="3,3"/>' +
		'<polygon points="' + rxArea + '" fill="url(#rgRxFill)"/>' +
		'<polyline points="' + rxPts + '" fill="none" stroke="#5e72e4" stroke-width="2.2" stroke-linejoin="round"/>' +
		'<polyline points="' + txPts + '" fill="none" stroke="#2dce89" stroke-width="2" stroke-linejoin="round"/>' +
		'</svg>';

	var wrap = E('div', { 'class': 'rg-chart-box' });
	wrap.innerHTML = svgHtml;
	return E('div', {}, [
		wrap,
		E('div', { 'class': 'rg-chart-legend' }, [
			E('span', {}, [ E('i', { 'style': 'background:#5e72e4' }), '下行峰值: ' + fmtSpeed(maxV / 1.15) ]),
			E('span', {}, [ E('i', { 'style': 'background:#2dce89' }), '上行曲线 (近 60 秒)' ])
		])
	]);
}

return view.extend({
	prevRx: null,
	prevTx: null,
	prevTs: null,
	rxHist: [],
	txHist: [],
	actionMsg: '',

	load: function() {
		return Promise.all([
			callOverview().catch(function() { return {}; }),
			callCellular().catch(function() { return {}; })
		]);
	},

	renderCards: function(data, cell) {
		var self = this;
		var now = Date.now();
		var wan = data.wan || {};
		var rx = Number(wan.rx_bytes) || 0;
		var tx = Number(wan.tx_bytes) || 0;
		var rxRate = 0, txRate = 0;
		if (this.prevTs !== null && now > this.prevTs) {
			var dt = (now - this.prevTs) / 1000;
			if (rx >= this.prevRx) rxRate = (rx - this.prevRx) / dt;
			if (tx >= this.prevTx) txRate = (tx - this.prevTx) / dt;
		}
		this.prevRx = rx; this.prevTx = tx; this.prevTs = now;
		this.rxHist.push(rxRate); this.txHist.push(txRate);
		if (this.rxHist.length > 20) { this.rxHist.shift(); this.txHist.shift(); }
		if (this.rxHist.length < 2) { this.rxHist.push(rxRate); this.txHist.push(txRate); }

		var temps = data.temps || {};
		var tSoc = (Number(temps.soc) || 0) / 1000;
		var tMd = (Number(temps.modem) || 0) / 1000;
		var tNrPa = (Number(temps.nrpa) || 0) / 1000;
		var tLtePa = (Number(temps.ltepa) || 0) / 1000;
		var tPmic = (Number(temps.pmic) || 0) / 1000;
		var tCpu = (Number(temps.cpu) || 0) / 1000;
		var tempChips = [
			{ label: 'SoC', val: tSoc },
			{ label: 'CPU', val: tCpu },
			{ label: '基带', val: tMd },
			{ label: '5G 功放', val: tNrPa },
			{ label: '4G 功放', val: tLtePa },
			{ label: 'PMIC', val: tPmic }
		].filter(function(item) { return item.val > 0; });
		var sensorCnt = Number(data.sensor_count) || 8;

		var memTot = Number(data.mem_total_kb) || 1;
		var memUsed = Number(data.mem_used_kb) || 0;
		var memPct = Math.min(100, Math.round(memUsed * 100 / memTot));
		var cpuPct = Number(data.cpu_pct) || 0;
		var ov = data.overlay || {};
		var ovPct = Number(ov.pct) || 0;
		var cpus = data.cpu_khz || [];

		var slotUpper = (data.slot || 'a').toUpperCase();
		var windUrl = 'http://' + window.location.hostname + ':50051/';

		cell = cell || {};
		var reg = cell.register || {};
		var carriers = cell.carriers || [];
		var pcc = carriers[0] || {};
		var isNr = (reg.rat || '').indexOf('5G') !== -1 || (reg.rat || '').indexOf('NR') !== -1 || (cell.nr && cell.nr.rsrp != null);
		var sig = (isNr && cell.nr) ? cell.nr : (cell.lte || {});
		var rsrp = (sig.rsrp !== undefined && sig.rsrp !== null) ? Number(sig.rsrp) : null;
		var rsrq = (sig.rsrq !== undefined && sig.rsrq !== null) ? Number(sig.rsrq) : null;
		var sinr = (sig.sinr10 !== undefined && sig.sinr10 !== null) ? (Number(sig.sinr10) / 10).toFixed(1) : null;
		var rssi = (sig.rssi !== undefined && sig.rssi !== null) ? Number(sig.rssi) : null;
		var grade = rsrpGrade(rsrp);
		var bandTxt = pcc.band ? ((isNr ? 'n' : 'B') + pcc.band) : '-';
		var ratTxt = reg.rat || (isNr ? '5G NR' : '4G LTE');

		var portsEl = (data.ports || []).map(function(p) {
			var up = p.state === 'up';
			var spd = (p.speed > 0) ? (p.speed >= 1000 ? (p.speed / 1000) + ' Gbps' : p.speed + ' Mbps') : '未连接';
			return E('div', { 'class': 'rg-port-item ' + (up ? 'is-up' : 'is-down') }, [
				E('div', { 'class': 'rg-port-dot' }),
				E('div', { 'class': 'rg-port-name' }, p.name.toUpperCase()),
				E('div', { 'class': 'rg-port-spd' }, up ? spd : '未插网线')
			]);
		});

		var leases = data.leases || [];
		var clientRows = leases.length ? leases.map(function(c) {
			var active = c.state === 'REACHABLE';
			return E('div', { 'class': 'rg-cli-row' }, [
				E('div', { 'class': 'rg-cli-left' }, [
					E('span', { 'class': 'rg-cli-dot ' + (active ? 'ok' : '') }),
					E('div', { 'class': 'rg-cli-main' }, [
						E('strong', {}, c.host || '未知设备'),
						E('span', { 'class': 'rg-mono rg-muted' }, c.mac || '')
					])
				]),
				E('div', { 'class': 'rg-cli-ip' }, [
					E('span', { 'class': 'rg-mono' }, c.ip || '-'),
					E('span', { 'class': 'rg-badge ' + (active ? 'ok' : 'idle') }, active ? '活跃' : (c.state || '在线'))
				])
			]);
		}) : [ E('div', { 'class': 'rg-muted', 'style': 'padding:16px 0;text-align:center;font-size:13px' }, '暂无在线客户端记录') ];

		var mdReady = (data.md_state || '').indexOf('md1:4') !== -1;
		var svcBadge = function(label, ok, sub) {
			return E('div', { 'class': 'rg-svc-row' }, [
				E('span', { 'class': 'rg-svc-name' }, label),
				E('span', { 'class': 'rg-badge ' + (ok ? 'ok' : 'warn') }, ok ? (sub || '运行中') : '未运行')
			]);
		};

		var setMsg = function(t) {
			self.actionMsg = t;
			var el = document.getElementById('rg-act-msg');
			if (el) el.textContent = t;
		};

		var cpuChips = cpus.map(function(k, i) {
			return E('div', { 'class': 'rg-mini-chip' }, [
				E('span', {}, 'CPU' + i),
				E('strong', {}, (Number(k) / 1000000).toFixed(2) + ' G')
			]);
		});

		return E('div', { 'class': 'rg-sios-wrap' }, [
			// 1. Solid White Hero Card
			E('div', { 'class': 'rg-hero' }, [
				E('div', { 'class': 'rg-hero-left' }, [
					E('div', { 'class': 'rg-hero-title' }, [
						E('span', {}, (data.hostname || 'CAT-Q10') + ' · 网络控制台'),
						E('span', { 'class': 'rg-pill rg-pill-primary' }, 'Slot ' + slotUpper + ' · ' + (data.kernel || '6.18')),
						E('span', { 'class': 'rg-pill rg-pill-ok' }, ratTxt + ' · ' + bandTxt)
					]),
					E('div', { 'class': 'rg-hero-sub' },
						'已运行 ' + fmtUptime(data.uptime) + '  ·  负载 ' + (data.load || '-') + '  ·  拨号口 ' + (wan.dev || '未连接') + '  ·  小区 PCI ' + (pcc.pci || '-'))
				]),
				E('div', { 'class': 'rg-hero-actions' }, [
					E('a', { 'class': 'rg-btn rg-btn-primary', 'href': L.url('admin/modem/overview') }, '基带管理'),
					E('a', { 'class': 'rg-btn', 'href': L.url('admin/network/speedtest-node') }, '网络测速'),
					E('a', { 'class': 'rg-btn', 'href': L.url('admin/status/vnstat2') }, '流量统计'),
					E('a', { 'class': 'rg-btn', 'href': L.url('admin/status/thermal') }, '温度监控'),
					E('a', { 'class': 'rg-btn', 'href': L.url('admin/system/slotctl') }, '槽位管理'),
					E('a', { 'class': 'rg-btn', 'href': L.url('admin/system/usbmode') }, 'USB 模式'),
					E('a', { 'class': 'rg-btn', 'href': L.url('admin/system/terminal') }, '网页终端')
				])
			]),

			// 2. Top 2 Major Cards: Cellular Signal + Live Speed Waveform
			E('div', { 'class': 'rg-grid-2' }, [
				E('div', { 'class': 'rg-card' }, [
					E('div', { 'class': 'rg-card-hd-row' }, [
						E('span', { 'class': 'rg-card-hd' }, '蜂窝信号与基站信息'),
						E('span', { 'class': 'rg-badge ' + (reg.registered ? 'ok' : 'warn') }, reg.registered ? ('已注册 · ' + grade.text) : '搜网中')
					]),
					E('div', { 'class': 'rg-cell-hero' }, [
						E('div', {}, [
							E('div', { 'class': 'rg-kpi-main', 'style': 'color:' + grade.color }, (rsrp !== null ? rsrp + ' dBm' : 'N/A')),
							E('div', { 'class': 'rg-card-ft', 'style': 'margin-top:4px' }, 'RSRP 信号强度 (' + ratTxt + ' ' + bandTxt + ')')
						]),
						E('div', { 'class': 'rg-cell-metrics' }, [
							E('div', { 'class': 'rg-mini-chip' }, [ E('span', {}, 'RSRQ'), E('strong', {}, rsrq !== null ? (rsrq + ' dB') : '-') ]),
							E('div', { 'class': 'rg-mini-chip' }, [ E('span', {}, sinr !== null ? 'SINR' : 'RSSI'), E('strong', {}, sinr !== null ? (sinr + ' dB') : (rssi !== null ? (rssi + ' dBm') : '-')) ]),
							E('div', { 'class': 'rg-mini-chip' }, [ E('span', {}, '频段'), E('strong', {}, bandTxt) ]),
							E('div', { 'class': 'rg-mini-chip' }, [ E('span', {}, 'PCI'), E('strong', {}, pcc.pci || '-') ])
						])
					]),
					E('div', { 'class': 'rg-bar' }, [
						E('div', { 'class': 'rg-bar-fill', 'style': 'width:' + grade.pct + '%;background:' + grade.color })
					]),
					E('div', { 'class': 'rg-kv', 'style': 'margin-top:12px' }, [
						E('div', {}, [ E('span', {}, '小区 ID / TAC / 频点'), E('strong', { 'class': 'rg-mono' }, (reg.cell || '-') + ' / ' + (reg.tac || '-') + ' / ' + (pcc.arfcn || '-')) ]),
						E('div', {}, [ E('span', {}, 'IPv4 地址 / 网关'), E('strong', { 'class': 'rg-mono' }, (wan.ip4 || '未分配') + (wan.gw ? (' → ' + wan.gw) : '')) ]),
						E('div', {}, [ E('span', {}, 'IPv6 公网地址'), E('strong', { 'class': 'rg-mono' }, wan.ip6 || '未分配') ])
					])
				]),

				E('div', { 'class': 'rg-card' }, [
					E('div', { 'class': 'rg-card-hd-row' }, [
						E('span', { 'class': 'rg-card-hd' }, '实时网速波形 (' + (wan.dev || 'WAN') + ')'),
						E('span', { 'class': 'rg-badge ' + (wan.tx_dropped > 100 ? 'warn-soft' : 'idle') }, 'TX 丢包: ' + (wan.tx_dropped || 0))
					]),
					E('div', { 'class': 'rg-spd-row' }, [
						E('div', {}, [ E('span', { 'class': 'rg-muted' }, '下行 '), E('strong', { 'style': 'color:#5e72e4;font-size:21px' }, '↓ ' + fmtSpeed(rxRate)) ]),
						E('div', {}, [ E('span', { 'class': 'rg-muted' }, '上行 '), E('strong', { 'style': 'color:#2dce89;font-size:21px' }, '↑ ' + fmtSpeed(txRate)) ])
					]),
					buildSparkline(this.rxHist, this.txHist),
					E('div', { 'class': 'rg-card-ft', 'style': 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-top:10px' }, [
						E('span', {}, '累计下行 ' + fmtBytes(rx) + '  ·  累计上行 ' + fmtBytes(tx)),
						E('span', {}, '连接数 (Conntrack): ' + (data.conntrack || 0))
					])
				])
			]),

			// 3. Middle 3 Balanced Cards: Thermal + System/Storage + Quick Actions
			E('div', { 'class': 'rg-grid-3' }, [
				E('div', { 'class': 'rg-card rg-card-flex' }, [
					E('div', { 'class': 'rg-card-hd-row' }, [
						E('span', { 'class': 'rg-card-hd' }, '核心温度'),
						E('a', { 'class': 'rg-link', 'href': L.url('admin/status/thermal') }, '全部 ' + sensorCnt + ' 项 ›')
					]),
					E('div', { 'class': 'rg-kpi-main', 'style': 'color:' + tempColor(tSoc) }, tSoc.toFixed(1) + ' °C'),
					E('div', { 'class': 'rg-bar' }, [
						E('div', { 'class': 'rg-bar-fill', 'style': 'width:' + Math.min(100, Math.round(tSoc)) + '%;background:' + tempColor(tSoc) })
					]),
					tempChips.length ? E('div', { 'class': 'rg-mini-grid-4', 'style': 'margin-top:auto;padding-top:12px;grid-template-columns:repeat(' + Math.min(4, tempChips.length) + ',1fr)' }, tempChips.map(function(c) {
						return E('div', { 'class': 'rg-mini-chip' }, [ E('span', {}, c.label), E('strong', {}, c.val.toFixed(1) + '°') ]);
					})) : ''
				]),

				E('div', { 'class': 'rg-card rg-card-flex' }, [
					E('div', { 'class': 'rg-card-hd-row' }, [
						E('span', { 'class': 'rg-card-hd' }, '系统资源与存储'),
						E('span', { 'class': 'rg-badge idle' }, 'CPU ' + cpuPct + '%')
					]),
					E('div', { 'class': 'rg-res-row' }, [
						E('span', {}, '运行内存'),
						E('span', {}, Math.round(memUsed / 1024) + ' / ' + Math.round(memTot / 1024) + ' MB (' + memPct + '%)')
					]),
					E('div', { 'class': 'rg-bar' }, [ E('div', { 'class': 'rg-bar-fill', 'style': 'width:' + memPct + '%;background:#5e72e4' }) ]),
					E('div', { 'class': 'rg-res-row', 'style': 'margin-top:10px' }, [
						E('span', {}, '/overlay 存储'),
						E('span', {}, Math.round((ov.used_kb || 0) / 1024) + ' / ' + Math.round((ov.total_kb || 0) / 1024) + ' MB (' + ovPct + '%)')
					]),
					E('div', { 'class': 'rg-bar' }, [ E('div', { 'class': 'rg-bar-fill', 'style': 'width:' + ovPct + '%;background:#11cdef' }) ]),
					E('div', { 'class': 'rg-mini-grid-4', 'style': 'margin-top:auto;padding-top:12px' }, cpuChips)
				]),

				E('div', { 'class': 'rg-card rg-card-flex' }, [
					E('div', { 'class': 'rg-card-hd' }, '快捷操作'),
					E('div', { 'class': 'rg-act-grid' }, [
						E('a', { 'class': 'rg-act-btn', 'href': L.url('admin/network/speedtest-node') }, '一键网络测速'),
						E('button', { 'class': 'rg-act-btn', 'type': 'button', 'click': function() {
							if (!confirm('确认执行蜂窝一键重拨（wan_redial）吗？会短暂断网几秒。')) return;
							setMsg('正在触发蜂窝重拨...');
							callRedial(true).then(function() { setMsg('已发送重拨指令'); }).catch(function(e) { setMsg('失败: ' + e); });
						} }, '蜂窝一键重拨'),
						E('button', { 'class': 'rg-act-btn', 'type': 'button', 'click': function() {
							if (!confirm('确认执行飞行模式快速复位（关→开射频）吗？')) return;
							setMsg('正在关闭射频...');
							callAirplane(true, true, true).then(function() {
								setMsg('正在重新开启射频...');
								setTimeout(function() {
									callAirplane(false, false, true).then(function() { setMsg('射频复位完成'); });
								}, 2500);
							}).catch(function(e) { setMsg('失败: ' + e); });
						} }, '飞行模式复位'),
						E('button', { 'class': 'rg-act-btn rg-act-danger', 'type': 'button', 'click': function() {
							if (!confirm('确认立即重启路由器吗？')) return;
							setMsg('正在重启路由器...');
							callReboot();
						} }, '重启路由器')
					]),
					E('div', { 'id': 'rg-act-msg', 'class': 'rg-card-ft', 'style': 'margin-top:auto;padding-top:10px' }, this.actionMsg || '操作均带二次确认，安全防误触')
				])
			]),

			// 4. Bottom 2 Cards: Connected Clients + Ports & Services
			E('div', { 'class': 'rg-grid-2' }, [
				E('div', { 'class': 'rg-card' }, [
					E('div', { 'class': 'rg-card-hd-row' }, [
						E('span', { 'class': 'rg-card-hd' }, '在线终端列表'),
						E('span', { 'class': 'rg-badge ok' }, leases.length + ' 台在线')
					]),
					E('div', {}, clientRows)
				]),
				E('div', { 'class': 'rg-card' }, [
					E('div', { 'class': 'rg-card-hd' }, '物理网口与核心服务'),
					E('div', { 'class': 'rg-ports', 'style': 'margin-top:0;margin-bottom:12px' }, portsEl),
					svcBadge('5G/4G Modem 基带', mdReady, mdReady ? 'READY (md1:4)' : (data.md_state || '异常')),
					svcBadge('基带管理 (LuCI 原生)', true, '已集成'),
					svcBadge('EasyTier 异地组网', !!data.easytier_up, data.easytier_ip || '运行中'),
					svcBadge('Dnsmasq DNS/DHCP', !!data.dnsmasq_up, '正常')
				])
			])
		]);
	},

	render: function(res) {
		var self = this;
		var style = E('style', {}, `
			.rg-sios-wrap { display:flex; flex-direction:column; gap:16px; margin-top:2px; }
			.rg-hero {
				display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:14px;
				padding:18px 22px; border-radius:10px;
				background: var(--background-color-high, #ffffff);
				border: 1px solid rgba(0,0,0,0.06);
				box-shadow: 0 4px 16px rgba(94,114,228,0.10);
			}
			.rg-hero-title { display:flex; flex-wrap:wrap; align-items:center; gap:9px; font-size:18px; font-weight:700; color:var(--text-color-highest, #32325d); }
			.rg-hero-sub { margin-top:6px; font-size:12.5px; color:var(--text-color-medium, #8898aa); }
			.rg-pill { font-size:11.5px; font-weight:600; padding:2px 10px; border-radius:999px; }
			.rg-pill-primary { background:rgba(94,114,228,0.12); color:#5e72e4; }
			.rg-pill-ok { background:rgba(45,206,137,0.14); color:#1aae6f; }
			.rg-hero-actions { display:flex; flex-wrap:wrap; gap:8px; }
			.rg-btn {
				display:inline-flex; align-items:center; padding:7px 14px; border-radius:7px;
				font-size:12.5px; font-weight:600; text-decoration:none !important;
				background:#f4f5f7; color:#525f7f !important; border:1px solid #e9ecef;
				transition: all .15s ease;
			}
			.rg-btn:hover { transform:translateY(-1px); background:#e9ecef; color:#32325d !important; }
			.rg-btn-primary {
				background:#5e72e4 !important; color:#ffffff !important; border-color:#5e72e4 !important;
				box-shadow:0 4px 10px rgba(94,114,228,0.32);
			}
			.rg-btn-primary:hover { background:#4b60d9 !important; color:#ffffff !important; }
			.rg-grid-3 { display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:16px; }
			.rg-grid-2 { display:grid; grid-template-columns:repeat(auto-fit, minmax(340px, 1fr)); gap:16px; }
			.rg-card {
				padding:18px 20px; border-radius:10px;
				background: var(--background-color-high, #ffffff);
				border: 1px solid rgba(0,0,0,0.05);
				box-shadow: 0 2px 12px rgba(136,152,170,0.12);
			}
			.rg-card-flex { display:flex; flex-direction:column; }
			.rg-card-hd { font-size:13.5px; font-weight:700; color:var(--text-color-high, #525f7f); margin-bottom:12px; }
			.rg-card-hd-row { display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; }
			.rg-card-hd-row .rg-card-hd { margin-bottom:0; }
			.rg-link { font-size:12px; font-weight:600; color:#5e72e4 !important; text-decoration:none !important; }
			.rg-kpi-main { font-size:26px; font-weight:700; line-height:1.15; letter-spacing:-.3px; }
			.rg-card-ft { font-size:12px; color:var(--text-color-medium, #8898aa); margin-top:8px; }
			.rg-muted { color:var(--text-color-medium, #8898aa); }
			.rg-bar { height:6px; border-radius:99px; background:#e9ecef; overflow:hidden; margin-top:8px; }
			.rg-bar-fill { height:100%; border-radius:99px; transition:width .3s ease; }
			.rg-cell-hero { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; }
			.rg-cell-metrics { display:grid; grid-template-columns:repeat(4, minmax(56px,1fr)); gap:8px; }
			.rg-mini-grid-4 { display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; }
			.rg-mini-chip { text-align:center; padding:6px 6px; border-radius:7px; background:#f6f9fc; border:1px solid #edf2f7; }
			.rg-mini-chip > span { display:block; font-size:11px; color:#8898aa; }
			.rg-mini-chip > strong { font-size:12.5px; color:#32325d; font-weight:700; }
			.rg-spd-row { display:flex; justify-content:space-between; align-items:baseline; margin-bottom:8px; gap:10px; }
			.rg-chart-box { border-radius:8px; background:#f8fafc; padding:4px 0; border:1px solid #edf2f7; }
			.rg-chart-legend { display:flex; justify-content:space-between; font-size:11.5px; color:#8898aa; margin-top:6px; }
			.rg-chart-legend i { display:inline-block; width:8px; height:8px; border-radius:50%; margin-right:5px; }
			.rg-kv > div { display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px dashed #e9ecef; font-size:12.5px; gap:8px; }
			.rg-kv > div:last-child { border-bottom:none; }
			.rg-kv > div > span { color:#8898aa; white-space:nowrap; }
			.rg-mono { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:12px; word-break:break-all; text-align:right; }
			.rg-res-row { display:flex; justify-content:space-between; font-size:12.5px; font-weight:600; color:#525f7f; }
			.rg-act-grid { display:grid; grid-template-columns:1fr 1fr; gap:9px; }
			.rg-act-btn {
				display:flex; justify-content:center; align-items:center; padding:9px 10px; border-radius:7px;
				font-size:12.5px; font-weight:600; cursor:pointer; text-decoration:none !important;
				background:rgba(94,114,228,0.10); color:#5e72e4 !important; border:1px solid rgba(94,114,228,0.22);
				transition: all .15s ease;
			}
			.rg-act-btn:hover { background:rgba(94,114,228,0.18); transform:translateY(-1px); }
			.rg-act-danger { background:rgba(245,54,92,0.10); color:#f5365c !important; border-color:rgba(245,54,92,0.24); }
			.rg-act-danger:hover { background:rgba(245,54,92,0.18); }
			.rg-cli-row { display:flex; justify-content:space-between; align-items:center; padding:9px 0; border-bottom:1px dashed #e9ecef; gap:8px; }
			.rg-cli-row:last-child { border-bottom:none; }
			.rg-cli-left { display:flex; align-items:center; gap:10px; }
			.rg-cli-dot { width:8px; height:8px; border-radius:50%; background:#adb5bd; }
			.rg-cli-dot.ok { background:#2dce89; box-shadow:0 0 6px rgba(45,206,137,0.6); }
			.rg-cli-main { display:flex; flex-direction:column; gap:2px; font-size:13px; }
			.rg-cli-ip { display:flex; align-items:center; gap:8px; }
			.rg-ports { display:flex; gap:10px; flex-wrap:wrap; }
			.rg-port-item { flex:1; min-width:120px; display:flex; align-items:center; gap:8px; padding:9px 12px; border-radius:8px; border:1px solid #edf2f7; background:#f6f9fc; }
			.rg-port-dot { width:9px; height:9px; border-radius:50%; background:#adb5bd; }
			.rg-port-item.is-up .rg-port-dot { background:#2dce89; box-shadow:0 0 8px rgba(45,206,137,0.7); }
			.rg-port-name { font-weight:700; font-size:13px; color:#32325d; }
			.rg-port-spd { margin-left:auto; font-size:12px; color:#525f7f; }
			.rg-svc-row { display:flex; justify-content:space-between; align-items:center; padding:8px 0; border-bottom:1px dashed #e9ecef; font-size:13px; }
			.rg-svc-row:last-child { border-bottom:none; }
			.rg-badge { font-size:11.5px; font-weight:600; padding:2px 9px; border-radius:999px; white-space:nowrap; }
			.rg-badge.ok { background:rgba(45,206,137,0.14); color:#1aae6f; }
			.rg-badge.warn { background:rgba(245,54,92,0.14); color:#f5365c; }
			.rg-badge.warn-soft { background:rgba(251,99,64,0.14); color:#fb6340; }
			.rg-badge.idle { background:#edf2f7; color:#525f7f; }
			@media (prefers-color-scheme: dark) {
				.rg-hero, .rg-card { background:#252526; border-color:rgba(255,255,255,0.08); }
				.rg-hero-title, .rg-card-hd, .rg-port-name, .rg-mini-chip > strong, .rg-res-row { color:#e2e8f0; }
				.rg-btn, .rg-mini-chip, .rg-port-item, .rg-chart-box, .rg-badge.idle { background:rgba(255,255,255,0.06); border-color:rgba(255,255,255,0.1); color:#cbd5e1 !important; }
				.rg-bar { background:rgba(255,255,255,0.12); }
				.rg-kv > div, .rg-cli-row, .rg-svc-row { border-color:rgba(255,255,255,0.1); }
			}
		`);

		var container = E('div', { 'id': 'rg500l-home-root' }, [ this.renderCards(res[0], res[1]) ]);

		poll.add(function() {
			return Promise.all([
				callOverview().catch(function() { return {}; }),
				callCellular().catch(function() { return {}; })
			]).then(function(r) {
				var el = document.getElementById('rg500l-home-root');
				if (el) {
					el.innerHTML = '';
					el.appendChild(self.renderCards(r[0], r[1]));
				}
			});
		}, 5);

		return E('div', {}, [ style, container ]);
	},

	handleSaveApply: null, handleSave: null, handleReset: null
});
