'use strict';
'require view';
'require rpc';
'require poll';
'require ui';

var callOverview = rpc.declare({ object: 'q10-modem', method: 'overview', params: ['force'], expect: {} });
var callRadioAction = rpc.declare({ object: 'q10-modem', method: 'radio_action', params: ['action'], expect: {} });
var callSavePlan = rpc.declare({ object: 'q10-modem', method: 'save_traffic_plan', params: ['plan_gb', 'reset_day', 'warn_pct', 'reset_used'], expect: {} });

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

function rsrpInfo(v) {
	if (v === null || v === undefined || isNaN(v)) return { label: '无信号', pct: 0, color: '#8898aa' };
	if (v >= -85) return { label: '极佳', pct: 100, color: '#2dce89' };
	if (v >= -95) return { label: '良好', pct: 78, color: '#2dce89' };
	if (v >= -105) return { label: '一般', pct: 55, color: '#fb6340' };
	if (v >= -115) return { label: '较弱', pct: 30, color: '#f5365c' };
	return { label: '很差', pct: 12, color: '#f5365c' };
}

function buildTrendSvg(hist) {
	var W = 520, H = 96, pad = 8;
	var minV = -130, maxV = -60;
	var arr = hist.length >= 2 ? hist : [-100, -100];
	var pts = arr.map(function(v, i) {
		var x = pad + (W - 2 * pad) * (i / (arr.length - 1));
		var clamped = Math.max(minV, Math.min(maxV, v));
		var y = H - pad - (H - 2 * pad) * ((clamped - minV) / (maxV - minV));
		return x.toFixed(1) + ',' + y.toFixed(1);
	}).join(' ');
	var area = pad + ',' + (H - pad) + ' ' + pts + ' ' + (W - pad) + ',' + (H - pad);
	var box = E('div', { 'style': 'width:100%;overflow:hidden;border-radius:8px;background:rgba(94,114,228,.04);border:1px solid rgba(136,152,170,.16)' });
	box.innerHTML =
		'<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" style="width:100%;height:96px;display:block">' +
		'<defs><linearGradient id="qmSigFill" x1="0" y1="0" x2="0" y2="1">' +
		'<stop offset="0%" stop-color="#5e72e4" stop-opacity="0.3"/>' +
		'<stop offset="100%" stop-color="#5e72e4" stop-opacity="0.02"/>' +
		'</linearGradient></defs>' +
		'<line x1="0" y1="32" x2="' + W + '" y2="32" stroke="rgba(136,152,170,.2)" stroke-dasharray="3,3"/>' +
		'<line x1="0" y1="64" x2="' + W + '" y2="64" stroke="rgba(136,152,170,.2)" stroke-dasharray="3,3"/>' +
		'<polygon points="' + area + '" fill="url(#qmSigFill)"/>' +
		'<polyline points="' + pts + '" fill="none" stroke="#5e72e4" stroke-width="2.2" stroke-linejoin="round"/>' +
		'</svg>';
	return box;
}

return view.extend({
	rsrpHist: [],
	prevRx: null,
	prevTx: null,
	prevTs: null,
	rxRate: 0,
	txRate: 0,

	load: function() {
		return callOverview(false).catch(function() { return { ok: false }; });
	},

	doAction: function(act, label, needConfirm) {
		var self = this;
		if (needConfirm && !window.confirm('确认执行「' + label + '」？这可能会导致短暂断网。'))
			return;
		ui.addNotification(null, E('p', {}, '正在执行：' + label + '...'), 'info');
		callRadioAction(act).then(function(res) {
			ui.addNotification(null, E('p', {}, label + (res && res.ok ? ' 已完成' : (' 失败：' + (res && res.error || '')))), (res && res.ok) ? 'info' : 'danger');
			setTimeout(function() { self.refresh(true); }, 1500);
		}).catch(function(e) {
			ui.addNotification(null, E('p', {}, label + ' 执行出错: ' + e.message), 'danger');
		});
	},

	buildBody: function(data) {
		var self = this;
		if (!data || !data.ok) {
			return E('div', { 'class': 'cbi-section' }, E('p', { 'style': 'color:#f5365c;padding:16px' }, '无法读取基带数据，请检查 MIPC/基带状态。'));
		}

		var dev = data.device || {};
		var reg = data.register || {};
		var sig = data.signal || {};
		var srv = data.serving || {};
		var wan = data.wan || {};
		var traffic = data.traffic || { plan_gb: 0, reset_day: 1, warn_pct: 80, used_bytes: 0, pct: 0, cycle_key: '-' };
		var carriers = data.carriers || [];
		var cells = data.cells || [];
		var temps = data.temps || [];

		var now = Date.now();
		if (self.prevTs !== null && now > self.prevTs) {
			var dt = (now - self.prevTs) / 1000;
			self.rxRate = Math.max(0, (wan.rx_bytes - self.prevRx) / dt);
			self.txRate = Math.max(0, (wan.tx_bytes - self.prevTx) / dt);
		}
		self.prevRx = wan.rx_bytes;
		self.prevTx = wan.tx_bytes;
		self.prevTs = now;

		if (sig.rsrp !== null && sig.rsrp !== undefined) {
			self.rsrpHist.push(Number(sig.rsrp));
			if (self.rsrpHist.length > 24) self.rsrpHist.shift();
		}

		var rInfo = rsrpInfo(sig.rsrp);
		var isAirplane = (dev.cfun === 4 || dev.cfun === 0);
		var dataOn = (data.data_enabled !== false);
		var maxTemp = temps.length ? temps[0].temp : null;

		function kv(k, v, mono) {
			return E('div', { 'class': 'qm-kv' }, [
				E('span', { 'class': 'qm-k' }, k),
				E('span', { 'class': 'qm-v' + (mono ? ' qm-mono' : '') }, (v !== null && v !== undefined && v !== '') ? String(v) : '-')
			]);
		}

		function metric(title, val, unit, color) {
			return E('div', { 'class': 'qm-metric' }, [
				E('div', { 'class': 'qm-m-lbl' }, title),
				E('div', { 'class': 'qm-m-val', 'style': color ? ('color:' + color) : '' }, [
					E('span', {}, (val !== null && val !== undefined) ? String(val) : '-'),
					unit ? E('small', {}, ' ' + unit) : ''
				])
			]);
		}

		// Carrier table
		var caRows = carriers.length ? carriers.map(function(c) {
			var fTxt = (c.freq_mhz !== null && c.freq_mhz !== undefined) ? (c.arfcn + ' (' + Number(c.freq_mhz).toFixed(1) + ' MHz)') : String(c.arfcn);
			return E('tr', {}, [
				E('td', {}, E('span', { 'class': 'qm-tag ' + (c.is_nr ? 'qm-tag-nr' : 'qm-tag-lte') }, c.role)),
				E('td', { 'class': 'qm-mono' }, (c.is_nr ? 'n' : 'B') + c.band),
				E('td', { 'class': 'qm-mono' }, String(c.pci)),
				E('td', { 'class': 'qm-mono' }, fTxt),
				E('td', {}, c.bw_dl + ' / ' + c.bw_ul),
				E('td', { 'class': 'qm-mono' }, (c.tx_power !== null && c.tx_power !== undefined) ? (c.tx_power + ' dBm') : '-')
			]);
		}) : [ E('tr', {}, E('td', { 'colspan': 6, 'style': 'text-align:center;color:#8898aa;padding:12px' }, '暂无载波聚合详情')) ];

		// Cell table
		var cellRows = cells.length ? cells.map(function(c) {
			var lockRat = (c.rat && c.rat.indexOf('5G') >= 0) ? 11 : 7;
			var lockHref = L.url('admin/modem/bandlock') + '?rat=' + lockRat + '&arfcn=' + encodeURIComponent(c.arfcn) + '&pci=' + encodeURIComponent(c.pci);
			var fTxt = (c.freq_mhz !== null && c.freq_mhz !== undefined) ? (c.arfcn + ' (' + Number(c.freq_mhz).toFixed(1) + ' MHz)') : String(c.arfcn);
			return E('tr', {}, [
				E('td', {}, E('span', { 'class': 'qm-tag ' + (c.serving ? 'qm-tag-ok' : 'qm-tag-sub') }, c.serving ? '服务小区' : '邻区')),
				E('td', {}, c.rat),
				E('td', { 'class': 'qm-mono' }, c.band ? ((c.rat.indexOf('5G') >= 0 ? 'n' : 'B') + c.band) : '-'),
				E('td', { 'class': 'qm-mono' }, String(c.pci)),
				E('td', { 'class': 'qm-mono' }, fTxt),
				E('td', { 'class': 'qm-mono' }, c.rsrp !== null ? (c.rsrp + ' dBm') : '-'),
				E('td', { 'class': 'qm-mono' }, c.rsrq !== null ? (c.rsrq.toFixed(1) + ' dB') : '-'),
				E('td', {}, E('a', { 'class': 'cbi-button cbi-button-action', 'style': 'padding:2px 8px;font-size:12px', 'href': lockHref }, '锁定'))
			]);
		}) : [ E('tr', {}, E('td', { 'colspan': 8, 'style': 'text-align:center;color:#8898aa;padding:12px' }, '暂无小区测量数据')) ];

		return E('div', { 'class': 'qm-wrap' }, [
			// Top Banner
			E('div', { 'class': 'qm-hero' }, [
				E('div', {}, [
					E('div', { 'class': 'qm-hero-title' }, [
						E('span', {}, (reg.operator || '未知运营商') + ' · ' + (reg.rat || '未知制式')),
						E('span', { 'class': 'qm-pill ' + (reg.registered ? 'ok' : 'warn') }, reg.registered ? (reg.roaming ? '漫游已注册' : '已注册') : '未注册'),
						E('span', { 'class': 'qm-pill info' }, dev.model || 'RG500L-EU'),
						maxTemp !== null ? E('span', { 'class': 'qm-pill ' + (maxTemp >= 65 ? 'warn' : 'info') }, '模组 ' + maxTemp.toFixed(1) + ' °C') : ''
					]),
					E('div', { 'class': 'qm-hero-sub' },
						'基带状态: ' + (data.md_state || '-') + '  ·  SIM: ' + (dev.sim_state || '-') + ' (卡槽 ' + (dev.sim_slot || 1) + ')  ·  PCI: ' + (srv.pci != null ? srv.pci : '-') + '  ·  EARFCN: ' + (srv.arfcn != null ? srv.arfcn : '-'))
				]),
				E('div', { 'class': 'qm-actions' }, [
					E('button', { 'class': 'cbi-button cbi-button-apply', 'click': function() { self.doAction('redial', '重新拨号', false); } }, '重新拨号'),
					E('button', { 'class': 'cbi-button ' + (dataOn ? 'cbi-button-reset' : 'cbi-button-positive'), 'click': function() { self.doAction(dataOn ? 'data_off' : 'data_on', dataOn ? '关闭蜂窝数据（保留语音短信）' : '开启蜂窝数据', dataOn); } }, dataOn ? '关闭数据' : '开启数据'),
					E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { self.doAction('ims_rearm', 'IMS / VoLTE 重新注册', false); } }, 'IMS 重注册'),
					E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { self.doAction(isAirplane ? 'airplane_off' : 'airplane_on', isAirplane ? '关闭飞行模式' : '开启飞行模式', true); } }, isAirplane ? '关闭飞行模式' : '开启飞行模式'),
					E('button', { 'class': 'cbi-button cbi-button-reset', 'click': function() { self.doAction('rf_reset', '射频软重启 (CFUN 0→1)', true); } }, '射频软重启'),
					E('button', { 'class': 'cbi-button cbi-button-negative', 'click': function() { self.doAction('modem_reboot', '模组硬重启 (CFUN 1,1)', true); } }, '模组重启')
				])
			]),

			// Row 1: Signal + Live Traffic
			E('div', { 'class': 'qm-grid-2' }, [
				E('div', { 'class': 'qm-card' }, [
					E('div', { 'class': 'qm-card-hd' }, [
						E('span', {}, '实时信号质量'),
						E('span', { 'class': 'qm-pill', 'style': 'background:' + rInfo.color + '22;color:' + rInfo.color }, rInfo.label + ' (' + rInfo.pct + '%)')
					]),
					E('div', { 'class': 'qm-metrics-4' }, [
						metric('RSRP', sig.rsrp, 'dBm', rInfo.color),
						metric('RSRQ', sig.rsrq !== null ? sig.rsrq.toFixed(1) : null, 'dB'),
						metric('SINR', sig.sinr !== null ? sig.sinr.toFixed(1) : null, 'dB'),
						metric('RSSI / CSQ', sig.rssi !== null ? (sig.rssi + ' / ' + sig.csq) : '-', '')
					]),
					E('div', { 'class': 'qm-bar-bg' }, E('div', { 'class': 'qm-bar-fg', 'style': 'width:' + rInfo.pct + '%;background:' + rInfo.color })),
					E('div', { 'style': 'margin-top:12px' }, buildTrendSvg(self.rsrpHist))
				]),
				E('div', { 'class': 'qm-card' }, [
					E('div', { 'class': 'qm-card-hd' }, [
						E('span', {}, '拨号与实时流量'),
						E('span', { 'class': 'qm-mono qm-muted' }, wan.dev || 'ccmni1')
					]),
					E('div', { 'class': 'qm-metrics-2' }, [
						metric('实时下行', fmtSpeed(self.rxRate), '', '#5e72e4'),
						metric('实时上行', fmtSpeed(self.txRate), '', '#2dce89')
					]),
					E('div', { 'class': 'qm-kv-list' }, [
						kv('IPv4 地址', wan.ipv4, true),
						kv('IPv6 地址', wan.ipv6, true),
						kv('默认网关', wan.gw, true),
						kv('本次开机 下行 / 上行', fmtBytes(wan.rx_bytes) + ' / ' + fmtBytes(wan.tx_bytes), true),
						kv('本周期已用 (' + (traffic.cycle_key || '-') + ' 起)',
							fmtBytes(traffic.used_bytes) + (traffic.plan_gb > 0 ? (' / ' + traffic.plan_gb + ' GB (' + Number(traffic.pct || 0).toFixed(1) + '%)') : ' (未设套餐上限)'), true)
					]),
					traffic.plan_gb > 0 ? E('div', { 'class': 'qm-bar-bg', 'style': 'margin-top:8px' },
						E('div', { 'class': 'qm-bar-fg', 'style': 'width:' + Math.min(100, Number(traffic.pct || 0)).toFixed(1) + '%;background:' + (traffic.warn ? '#f5365c' : '#007aff') })
					) : '',
					E('div', { 'style': 'margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [
						E('button', { 'class': 'cbi-button cbi-button-action', 'style': 'min-height:30px;padding:4px 10px;font-size:12px', 'click': function() {
							var gb = window.prompt('输入月套餐总量 (GB，填 0 关闭上限):', String(traffic.plan_gb || 0));
							if (gb === null) return;
							var day = window.prompt('输入每月结算日 (1~28):', String(traffic.reset_day || 1));
							if (day === null) return;
							callSavePlan(Number(gb) || 0, Number(day) || 1, Number(traffic.warn_pct) || 80, false).then(function(r) {
								ui.addNotification(null, E('p', {}, (r && r.ok) ? '套餐设置已保存' : '保存失败'), (r && r.ok) ? 'info' : 'danger');
								self.refresh(true);
							});
						} }, '设置月套餐'),
						E('button', { 'class': 'cbi-button cbi-button-reset', 'style': 'min-height:30px;padding:4px 10px;font-size:12px', 'click': function() {
							if (!window.confirm('确认清零本周期累计流量统计？')) return;
							callSavePlan(Number(traffic.plan_gb) || 0, Number(traffic.reset_day) || 1, Number(traffic.warn_pct) || 80, true).then(function() {
								self.refresh(true);
							});
						} }, '清零周期用量')
					])
				])
			]),

			// Row 2: Device Identity + Carrier Aggregation
			E('div', { 'class': 'qm-grid-2' }, [
				E('div', { 'class': 'qm-card' }, [
					E('div', { 'class': 'qm-card-hd' }, E('span', {}, '模组与 SIM 卡信息')),
					E('div', { 'class': 'qm-kv-list' }, [
						kv('模组型号', dev.model),
						kv('固件版本', dev.revision, true),
						kv('IMEI', dev.imei, true),
						kv('IMSI', dev.imsi, true),
						kv('ICCID', dev.iccid, true),
						kv('PLMN / 运营商', (reg.plmn || '-') + ' · ' + (reg.operator || '-')),
						kv('TAC / 小区 ID', (srv.tac || '-') + ' / ' + (srv.cid || '-'), true)
					])
				]),
				E('div', { 'class': 'qm-card' }, [
					E('div', { 'class': 'qm-card-hd' }, [
						E('span', {}, '载波聚合 (PCC / SCC)'),
						E('span', { 'class': 'qm-muted' }, carriers.length + ' 载波')
					]),
					E('div', { 'style': 'overflow-x:auto' }, [
						E('table', { 'class': 'qm-table' }, [
							E('thead', {}, E('tr', {}, [
								E('th', {}, '角色'), E('th', {}, '频段'), E('th', {}, 'PCI'),
								E('th', {}, '频点'), E('th', {}, '带宽 (DL/UL)'), E('th', {}, '发射功率')
							])),
							E('tbody', {}, caRows)
						])
					])
				])
			]),

			// Row 3: Serving & Neighbor Cells
			E('div', { 'class': 'qm-card' }, [
				E('div', { 'class': 'qm-card-hd' }, [
					E('span', {}, '服务小区与邻区测量 (AT+ECELL)'),
					E('span', { 'class': 'qm-muted' }, '共 ' + cells.length + ' 个小区 · 点击「锁定」可快速填入锁小区参数')
				]),
				E('div', { 'style': 'overflow-x:auto' }, [
					E('table', { 'class': 'qm-table' }, [
						E('thead', {}, E('tr', {}, [
							E('th', {}, '类型'), E('th', {}, '制式'), E('th', {}, '频段'),
							E('th', {}, 'PCI'), E('th', {}, 'ARFCN'), E('th', {}, 'RSRP'),
							E('th', {}, 'RSRQ'), E('th', {}, '操作')
						])),
						E('tbody', {}, cellRows)
					])
				])
			])
		]);
	},

	refresh: function(force) {
		var self = this;
		return callOverview(!!force).then(function(data) {
			var root = document.getElementById('qm-overview-root');
			if (root) {
				root.innerHTML = '';
				root.appendChild(self.buildBody(data));
			}
		}).catch(function() {});
	},

	render: function(data) {
		var self = this;
		var style = E('style', {}, [
			'.qm-wrap{display:flex;flex-direction:column;gap:14px}',
			'.qm-hero,.qm-card{background:var(--card-bg,#fff);border:1px solid var(--border-color-medium,rgba(136,152,170,.2));border-radius:12px;padding:16px 18px;box-shadow:0 2px 10px rgba(0,0,0,.04)}',
			'.qm-hero{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}',
			'.qm-hero-title{font-size:17px;font-weight:700;display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
			'.qm-hero-sub{font-size:12.5px;color:var(--text-muted,#64748b);margin-top:4px}',
			'.qm-actions{display:flex;gap:8px;flex-wrap:wrap}',
			'.qm-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:14px}',
			'.qm-card-hd{font-size:14.5px;font-weight:700;display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}',
			'.qm-metrics-4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px}',
			'.qm-metrics-2{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:12px}',
			'.qm-metric{background:rgba(136,152,170,.07);border-radius:8px;padding:10px 12px}',
			'.qm-m-lbl{font-size:11.5px;color:var(--text-muted,#64748b)}',
			'.qm-m-val{font-size:17px;font-weight:700;margin-top:2px}',
			'.qm-m-val small{font-size:11px;font-weight:500;opacity:.75}',
			'.qm-bar-bg{height:6px;border-radius:4px;background:rgba(136,152,170,.18);overflow:hidden}',
			'.qm-bar-fg{height:100%;border-radius:4px;transition:width .35s ease}',
			'.qm-kv-list{display:flex;flex-direction:column;gap:6px}',
			'.qm-kv{display:flex;justify-content:space-between;gap:12px;font-size:13px;padding:4px 0;border-bottom:1px dashed rgba(136,152,170,.16)}',
			'.qm-kv:last-child{border-bottom:none}',
			'.qm-k{color:var(--text-muted,#64748b);white-space:nowrap}',
			'.qm-v{font-weight:500;text-align:right;word-break:break-all}',
			'.qm-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}',
			'.qm-muted{color:var(--text-muted,#64748b);font-size:12px;font-weight:400}',
			'.qm-pill{display:inline-block;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:600}',
			'.qm-pill.ok{background:rgba(45,206,137,.16);color:#1aae6f}',
			'.qm-pill.warn{background:rgba(245,54,92,.14);color:#e12d4b}',
			'.qm-pill.info{background:rgba(94,114,228,.14);color:#5e72e4}',
			'.qm-table{width:100%;border-collapse:collapse;font-size:12.5px}',
			'.qm-table th,.qm-table td{padding:7px 8px;border-bottom:1px solid rgba(136,152,170,.16);text-align:left;white-space:nowrap}',
			'.qm-table th{color:var(--text-muted,#64748b);font-weight:600}',
			'.qm-tag{display:inline-block;padding:2px 7px;border-radius:6px;font-size:11px;font-weight:600}',
			'.qm-tag-nr{background:rgba(94,114,228,.16);color:#5e72e4}',
			'.qm-tag-lte{background:rgba(17,205,239,.16);color:#0b9eb8}',
			'.qm-tag-ok{background:rgba(45,206,137,.16);color:#1aae6f}',
			'.qm-tag-sub{background:rgba(136,152,170,.15);color:#64748b}'
		].join('\n'));

		var root = E('div', { 'id': 'qm-overview-root' }, [ self.buildBody(data) ]);
		poll.add(function() { return self.refresh(false); }, 5);

		return E('div', { 'class': 'cbi-map' }, [
			style,
			E('h2', {}, '基带概览 · 蜂窝信号与载波'),
			root
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
