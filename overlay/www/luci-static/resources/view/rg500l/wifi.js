'use strict';
'require view';
'require rpc';
'require poll';
'require ui';

var callStatus = rpc.declare({
	object: 'q10-wifi',
	method: 'status',
	expect: {}
});

var callSave = rpc.declare({
	object: 'q10-wifi',
	method: 'save',
	params: ['wifi_enable', 'country', 'ssid_5g', 'pass_5g', 'chan_5g', 'ssid_2g', 'pass_2g', 'chan_2g', 'apply'],
	expect: {}
});

var callRestart = rpc.declare({
	object: 'q10-wifi',
	method: 'restart',
	expect: {}
});

function fmtBytes(b) {
	b = Number(b) || 0;
	if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
	if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
	if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
	return b + ' B';
}

function sigBadge(sig) {
	sig = Number(sig) || 0;
	var cls = 'q10w-badge-ok';
	if (sig <= -75) cls = 'q10w-badge-bad';
	else if (sig <= -65) cls = 'q10w-badge-warn';
	return E('span', { 'class': 'q10w-badge ' + cls }, sig + ' dBm');
}

return view.extend({
	load: function() {
		return callStatus().catch(function() { return {}; });
	},

	renderApCards: function(data) {
		var ap5 = data.ap_5g || {};
		var ap2 = data.ap_2g || {};
		var clients = Array.isArray(data.clients) ? data.clients : [];
		var c5 = clients.filter(function(c) { return c.band === '5G'; }).length;
		var c2 = clients.filter(function(c) { return c.band === '2.4G'; }).length;

		function makeCard(title, ap, count) {
			var on = ap.status === 'ENABLED';
			return E('div', { 'class': 'q10w-card' }, [
				E('div', { 'class': 'q10w-card-head' }, [
					E('div', { 'class': 'q10w-card-title' }, title),
					E('span', { 'class': 'q10w-badge ' + (on ? 'q10w-badge-ok' : 'q10w-badge-bad') },
						on ? ('运行中' + (ap.he ? ' · Wi-Fi 6' : '')) : '已停止')
				]),
				E('div', { 'class': 'q10w-kv' }, [
					E('div', {}, [ E('span', {}, 'SSID'), E('strong', {}, ap.ssid || '-') ]),
					E('div', {}, [ E('span', {}, '实际信道'), E('strong', {}, on ? ('CH ' + ap.channel + ' (' + ap.freq + ' MHz)') : '-') ]),
					E('div', {}, [ E('span', {}, '接口 / BSSID'), E('strong', {}, (ap.iface || '-') + ' / ' + (ap.bssid || '-')) ]),
					E('div', {}, [ E('span', {}, '在线设备'), E('strong', {}, count + ' 台') ])
				])
			]);
		}

		return E('div', { 'class': 'q10w-grid2' }, [
			makeCard('5 GHz 无线网络 (uap0)', ap5, c5),
			makeCard('2.4 GHz 无线网络 (muap0)', ap2, c2)
		]);
	},

	renderClients: function(data) {
		var clients = Array.isArray(data.clients) ? data.clients : [];
		var rows = clients.length ? clients.map(function(c) {
			return E('tr', {}, [
				E('td', {}, E('span', { 'class': 'q10w-badge ' + (c.band === '5G' ? 'q10w-badge-info' : 'q10w-badge-ok') }, c.band)),
				E('td', {}, c.hostname || '-'),
				E('td', {}, c.ip || '-'),
				E('td', { 'style': 'font-family:monospace' }, c.mac || '-'),
				E('td', {}, sigBadge(c.signal)),
				E('td', {}, fmtBytes(c.rx_bytes) + ' / ' + fmtBytes(c.tx_bytes)),
				E('td', {}, (c.inactive_ms || 0) + ' ms')
			]);
		}) : [
			E('tr', {}, [
				E('td', { 'colspan': '7', 'style': 'text-align:center;color:#888;padding:16px' }, '当前暂无无线客户端连接')
			])
		];

		return E('div', { 'class': 'q10w-card' }, [
			E('div', { 'class': 'q10w-card-head' }, [
				E('div', { 'class': 'q10w-card-title' }, '已连接无线客户端 (' + clients.length + ')'),
				E('span', { 'style': 'font-size:12px;color:#888' }, '每 5 秒自动刷新（数据来自 hostapd / iw）')
			]),
			E('div', { 'style': 'overflow-x:auto' }, [
				E('table', { 'class': 'q10w-table' }, [
					E('thead', {}, E('tr', {}, [
						E('th', {}, '频段'),
						E('th', {}, '设备名'),
						E('th', {}, 'IP 地址'),
						E('th', {}, 'MAC 地址'),
						E('th', {}, '信号强度'),
						E('th', {}, '接收 / 发送'),
						E('th', {}, '空闲')
					])),
					E('tbody', {}, rows)
				])
			])
		]);
	},

	render: function(data) {
		var self = this;
		var cfg = (data && data.config) || {};

		var style = E('style', {}, `
			.q10w-wrap { max-width: 1120px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
			.q10w-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
			.q10w-card { background: var(--background-color-high, #fff); border: 1px solid rgba(128,128,128,0.18); border-radius: 12px; padding: 16px 18px; box-shadow: 0 1px 4px rgba(0,0,0,0.04); }
			.q10w-card-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; gap: 8px; flex-wrap: wrap; }
			.q10w-card-title { font-size: 15px; font-weight: 600; }
			.q10w-badge { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 12px; font-weight: 600; }
			.q10w-badge-ok { background: rgba(16,185,129,0.15); color: #059669; }
			.q10w-badge-info { background: rgba(59,130,246,0.15); color: #2563eb; }
			.q10w-badge-warn { background: rgba(245,158,11,0.18); color: #b45309; }
			.q10w-badge-bad { background: rgba(239,68,68,0.15); color: #dc2626; }
			.q10w-kv { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 14px; font-size: 13px; }
			.q10w-kv > div { display: flex; flex-direction: column; gap: 2px; }
			.q10w-kv span { font-size: 12px; opacity: 0.65; }
			.q10w-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px 16px; }
			.q10w-field { display: flex; flex-direction: column; gap: 5px; }
			.q10w-field label { font-size: 12px; font-weight: 600; opacity: 0.8; }
			.q10w-field input, .q10w-field select { padding: 7px 10px; border: 1px solid rgba(128,128,128,0.3); border-radius: 7px; font-size: 13px; background: transparent; color: inherit; width: 100%; box-sizing: border-box; }
			.q10w-pwd-wrap { display: flex; gap: 6px; }
			.q10w-pwd-wrap input { flex: 1; }
			.q10w-pwd-btn { padding: 0 10px; border: 1px solid rgba(128,128,128,0.3); border-radius: 7px; background: transparent; color: inherit; cursor: pointer; font-size: 12px; }
			.q10w-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-top: 14px; }
			.q10w-msg { font-size: 13px; font-weight: 500; }
			.q10w-table { width: 100%; border-collapse: collapse; font-size: 13px; }
			.q10w-table th, .q10w-table td { text-align: left; padding: 8px 10px; border-bottom: 1px solid rgba(128,128,128,0.14); white-space: nowrap; }
			.q10w-table th { font-size: 12px; opacity: 0.7; font-weight: 600; }
		`);

		var apBox = E('div', { 'id': 'q10w-ap-box' }, [ this.renderApCards(data || {}) ]);
		var cliBox = E('div', { 'id': 'q10w-cli-box' }, [ this.renderClients(data || {}) ]);

		function makeSelect(id, opts, val) {
			return E('select', { 'id': id }, opts.map(function(o) {
				var ov = Array.isArray(o) ? o[0] : o;
				var ol = Array.isArray(o) ? o[1] : String(o);
				var attrs = { 'value': String(ov) };
				if (String(ov) === String(val)) attrs.selected = 'selected';
				return E('option', attrs, ol);
			}));
		}

		function makePwdInput(id, val) {
			var inp = E('input', { 'id': id, 'type': 'password', 'value': val || '', 'maxlength': '63', 'autocomplete': 'off' });
			var btn = E('button', {
				'type': 'button',
				'class': 'q10w-pwd-btn',
				'click': function() {
					inp.type = inp.type === 'password' ? 'text' : 'password';
					btn.textContent = inp.type === 'password' ? '显示' : '隐藏';
				}
			}, '显示');
			return E('div', { 'class': 'q10w-pwd-wrap' }, [ inp, btn ]);
		}

		var chan5Opts = [
			[36, '36 (5180 MHz)'], [40, '40 (5200 MHz)'], [44, '44 (5220 MHz)'], [48, '48 (5240 MHz)'],
			[52, '52 (DFS)'], [56, '56 (DFS)'], [60, '60 (DFS)'], [64, '64 (DFS)'],
			[149, '149 (5745 MHz · 推荐)'], [153, '153 (5765 MHz)'], [157, '157 (5785 MHz)'], [161, '161 (5805 MHz)']
		];
		var chan2Opts = [1,2,3,4,5,6,7,8,9,10,11,12,13].map(function(c) {
			return [c, 'CH ' + c + (c === 1 || c === 6 || c === 11 ? ' (推荐)' : '')];
		});
		var countryOpts = [
			['CN', 'CN - 中国'], ['US', 'US - 美国'], ['JP', 'JP - 日本'],
			['TW', 'TW - 中国台湾'], ['GB', 'GB - 英国'], ['DE', 'DE - 德国']
		];
		var enableOpts = [ [1, '开启 Wi-Fi'], [0, '关闭 Wi-Fi'] ];

		var msgEl = E('span', { 'class': 'q10w-msg' }, '');
		var saveBtn = E('button', { 'type': 'button', 'class': 'cbi-button cbi-button-apply' }, '保存并应用（重启 Wi-Fi）');
		var restartBtn = E('button', { 'type': 'button', 'class': 'cbi-button cbi-button-action' }, '仅重启 Wi-Fi');

		saveBtn.addEventListener('click', function() {
			var wifiEnable = Number(document.getElementById('q10w-enable').value);
			var country = document.getElementById('q10w-country').value;
			var ssid5 = document.getElementById('q10w-ssid5').value.trim();
			var pass5 = document.getElementById('q10w-pass5').value;
			var chan5 = Number(document.getElementById('q10w-chan5').value);
			var ssid2 = document.getElementById('q10w-ssid2').value.trim();
			var pass2 = document.getElementById('q10w-pass2').value;
			var chan2 = Number(document.getElementById('q10w-chan2').value);

			if (!ssid5 || !ssid2) { msgEl.style.color = '#dc2626'; msgEl.textContent = 'SSID 不能为空'; return; }
			if (pass5.length < 8 || pass2.length < 8) { msgEl.style.color = '#dc2626'; msgEl.textContent = 'WPA2 密码长度至少 8 位'; return; }

			saveBtn.disabled = true;
			msgEl.style.color = '#2563eb';
			msgEl.textContent = '正在写入 /etc/q10-wifi.conf 并重启 Wi-Fi...';
			callSave(wifiEnable, country, ssid5, pass5, chan5, ssid2, pass2, chan2, true).then(function(res) {
				saveBtn.disabled = false;
				if (res && res.ok) {
					msgEl.style.color = '#059669';
					msgEl.textContent = '已保存！Wi-Fi 正在重启（约 3–5 秒后上方状态卡将自动刷新）';
				} else {
					msgEl.style.color = '#dc2626';
					msgEl.textContent = '保存失败：' + ((res && res.error) || '未知错误');
				}
			}).catch(function(err) {
				saveBtn.disabled = false;
				msgEl.style.color = '#dc2626';
				msgEl.textContent = '请求失败：' + err;
			});
		});

		restartBtn.addEventListener('click', function() {
			restartBtn.disabled = true;
			msgEl.style.color = '#2563eb';
			msgEl.textContent = '正在重启 Wi-Fi...';
			callRestart().then(function() {
				restartBtn.disabled = false;
				msgEl.style.color = '#059669';
				msgEl.textContent = 'Wi-Fi 重启指令已下发（约 3–5 秒恢复）';
			}).catch(function(err) {
				restartBtn.disabled = false;
				msgEl.style.color = '#dc2626';
				msgEl.textContent = '重启失败：' + err;
			});
		});

		var formCard = E('div', { 'class': 'q10w-card' }, [
			E('div', { 'class': 'q10w-card-head' }, [
				E('div', { 'class': 'q10w-card-title' }, 'Q10 Wi-Fi 6 配置（/etc/q10-wifi.conf）'),
				E('span', { 'style': 'font-size:12px;color:#888' }, 'NXP 88W9098 专用配置，WPA2-PSK CCMP')
			]),
			E('div', { 'class': 'q10w-form-grid', 'style': 'margin-bottom:14px' }, [
				E('div', { 'class': 'q10w-field' }, [ E('label', {}, 'Wi-Fi 总开关'), makeSelect('q10w-enable', enableOpts, cfg.wifi_enable !== undefined ? cfg.wifi_enable : 1) ]),
				E('div', { 'class': 'q10w-field' }, [ E('label', {}, '国家/地区码'), makeSelect('q10w-country', countryOpts, cfg.country || 'CN') ])
			]),
			E('div', { 'class': 'q10w-grid2' }, [
				E('div', { 'style': 'padding:12px;border:1px solid rgba(128,128,128,0.16);border-radius:9px;display:flex;flex-direction:column;gap:10px' }, [
					E('div', { 'style': 'font-weight:600;font-size:13px' }, '5 GHz 频段（Wi-Fi 6 · 80 MHz）'),
					E('div', { 'class': 'q10w-field' }, [ E('label', {}, '5G SSID'), E('input', { 'id': 'q10w-ssid5', 'type': 'text', 'maxlength': '32', 'value': cfg.ssid_5g || '' }) ]),
					E('div', { 'class': 'q10w-field' }, [ E('label', {}, '5G 密码（8–63 位）'), makePwdInput('q10w-pass5', cfg.pass_5g || '') ]),
					E('div', { 'class': 'q10w-field' }, [ E('label', {}, '5G 信道'), makeSelect('q10w-chan5', chan5Opts, cfg.chan_5g || 149) ])
				]),
				E('div', { 'style': 'padding:12px;border:1px solid rgba(128,128,128,0.16);border-radius:9px;display:flex;flex-direction:column;gap:10px' }, [
					E('div', { 'style': 'font-weight:600;font-size:13px' }, '2.4 GHz 频段（20 MHz）'),
					E('div', { 'class': 'q10w-field' }, [ E('label', {}, '2.4G SSID'), E('input', { 'id': 'q10w-ssid2', 'type': 'text', 'maxlength': '32', 'value': cfg.ssid_2g || '' }) ]),
					E('div', { 'class': 'q10w-field' }, [ E('label', {}, '2.4G 密码（8–63 位）'), makePwdInput('q10w-pass2', cfg.pass_2g || '') ]),
					E('div', { 'class': 'q10w-field' }, [ E('label', {}, '2.4G 信道'), makeSelect('q10w-chan2', chan2Opts, cfg.chan_2g || 6) ])
				])
			]),
			E('div', { 'class': 'q10w-actions' }, [ saveBtn, restartBtn, msgEl ])
		]);

		poll.add(function() {
			return callStatus().then(function(r) {
				if (!r) return;
				var a = document.getElementById('q10w-ap-box');
				if (a) { a.innerHTML = ''; a.appendChild(self.renderApCards(r)); }
				var c = document.getElementById('q10w-cli-box');
				if (c) { c.innerHTML = ''; c.appendChild(self.renderClients(r)); }
			}).catch(function() {});
		}, 5);

		return E('div', { 'class': 'q10w-wrap' }, [
			style,
			E('h2', { 'style': 'margin:0' }, '无线管理 (CAT-Q10 Wi-Fi 6)'),
			apBox,
			formCard,
			cliBox
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
