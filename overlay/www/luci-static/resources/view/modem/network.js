'use strict';
'require view';
'require rpc';
'require ui';

var callGetNet = rpc.declare({ object: 'q10-modem', method: 'get_network', expect: {} });
var callSetWanApn = rpc.declare({ object: 'q10-modem', method: 'set_wan_apn', params: ['apn', 'iptype', 'auth', 'username', 'password', 'auto_conf'], expect: {} });
var callRadioAction = rpc.declare({ object: 'q10-modem', method: 'radio_action', params: ['action'], expect: {} });
var callSetTtl = rpc.declare({ object: 'q10-modem', method: 'set_ttl', params: ['enabled', 'value'], expect: {} });
var callSimPin = rpc.declare({ object: 'q10-modem', method: 'sim_pin', params: ['action', 'pin', 'new_pin', 'puk'], expect: {} });
var callPlmnStart = rpc.declare({ object: 'q10-modem', method: 'plmn_scan_start', expect: {} });
var callPlmnStatus = rpc.declare({ object: 'q10-modem', method: 'plmn_scan_status', expect: {} });
var callSetPlmn = rpc.declare({ object: 'q10-modem', method: 'set_plmn', params: ['mode', 'plmn', 'act'], expect: {} });

function fmtBytes(b) {
	b = Number(b) || 0;
	var u = ['B', 'KB', 'MB', 'GB', 'TB'], i = 0;
	while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
	return b.toFixed(i === 0 ? 0 : (b >= 100 ? 1 : 2)) + ' ' + u[i];
}

return view.extend({
	load: function() {
		return callGetNet().catch(function() { return { ok: false }; });
	},

	notify: function(ok, msg) {
		ui.addNotification(null, E('p', {}, msg), ok ? 'info' : 'danger');
	},

	render: function(data) {
		var self = this;
		data = data || {};
		var apns = data.apns || [];
		var activePdp = data.active_pdp || [];
		var ttl = data.ttl || { enabled: false, value: 64 };
		var sim = data.sim || {};
		var clients = data.clients || [];
		var ifaces = data.ifaces || [];

		var style = E('style', {}, [
			'.qn-wrap{display:flex;flex-direction:column;gap:14px}',
			'.qn-card{background:var(--card-bg,#fff);border:1px solid var(--border-color-medium,rgba(136,152,170,.2));border-radius:12px;padding:16px 18px;box-shadow:0 2px 10px rgba(0,0,0,.04)}',
			'.qn-hd{font-size:15px;font-weight:700;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}',
			'.qn-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(350px,1fr));gap:14px}',
			'.qn-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px}',
			'.qn-lbl{font-size:13px;color:var(--text-muted,#64748b);min-width:95px}',
			'.qn-table{width:100%;border-collapse:collapse;font-size:12.5px}',
			'.qn-table th,.qn-table td{padding:7px 8px;border-bottom:1px solid rgba(136,152,170,.16);text-align:left}',
			'.qn-table th{color:var(--text-muted,#64748b);font-weight:600}',
			'.qn-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}',
			'.qn-muted{font-size:12px;color:var(--text-muted,#64748b)}'
		].join('\n'));

		// 1. UCI network.wan APN / PDP + Carrier Presets + Boot Lock Restore
		var wu = data.wan_uci || {};
		var autoCb = E('input', { 'type': 'checkbox' });
		autoCb.checked = !!wu.auto_conf;
		var apnIn = E('input', { 'type': 'text', 'class': 'cbi-input-text', 'placeholder': '例如 ctnet / cmnet / 3gnet / cbnet', 'value': wu.apn || (apns.length ? apns[0].apn : '') });
		var ipSel = E('select', { 'class': 'cbi-input-select' }, [
			{ v: '3', l: 'IPv4 / IPv6 双栈' },
			{ v: '1', l: '仅 IPv4' },
			{ v: '2', l: '仅 IPv6' }
		].map(function(o) { var opt = E('option', { 'value': o.v }, o.l); if (String(wu.iptype || '3') === o.v) opt.selected = true; return opt; }));
		var authSel = E('select', { 'class': 'cbi-input-select' }, [
			{ v: '0', l: '无认证' },
			{ v: '1', l: 'PAP' },
			{ v: '2', l: 'CHAP' },
			{ v: '3', l: 'PAP / CHAP' }
		].map(function(o) { var opt = E('option', { 'value': o.v }, o.l); if (String(wu.auth || '0') === o.v) opt.selected = true; return opt; }));
		var userIn = E('input', { 'type': 'text', 'class': 'cbi-input-text', 'placeholder': '用户名 (选填)', 'value': wu.username || '' });
		var passIn = E('input', { 'type': 'password', 'class': 'cbi-input-text', 'placeholder': '密码 (选填)', 'value': wu.password || '' });

		function applyPreset(apn, auth, user, pass) {
			autoCb.checked = false;
			apnIn.value = apn;
			authSel.value = auth;
			userIn.value = user;
			passIn.value = pass;
		}

		var restoreCb = E('input', { 'type': 'checkbox' });
		restoreCb.checked = (data.restore_on_boot !== false);
		restoreCb.addEventListener('change', function() {
			callRadioAction(restoreCb.checked ? 'restore_boot_on' : 'restore_boot_off').then(function(r) {
				self.notify(r && r.ok, (r && r.response) || '已更新');
			});
		});

		var apnCard = E('div', { 'class': 'qn-card' }, [
			E('div', { 'class': 'qn-hd' }, [
				E('span', {}, 'APN 与拨号配置 (联动 network.wan + AT+CGDCONT)'),
				E('label', { 'style': 'display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:500;cursor:pointer' }, [ restoreCb, '开机自动恢复锁频/锁小区' ])
			]),
			E('div', { 'class': 'qn-row' }, [
				E('span', { 'class': 'qn-lbl' }, '运营商预设'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { applyPreset('cmnet', '0', '', ''); } }, '中国移动 (cmnet)'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { applyPreset('3gnet', '0', '', ''); } }, '中国联通 (3gnet)'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { applyPreset('ctnet', '3', 'ctnet@mycdma.cn', 'vnet.mobi'); } }, '中国电信 (ctnet)'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { applyPreset('cbnet', '0', '', ''); } }, '中国广电 (cbnet)')
			]),
			E('div', { 'class': 'qn-row' }, [
				E('span', { 'class': 'qn-lbl' }, 'APN / 协议'),
				apnIn, ipSel,
				E('label', { 'style': 'display:inline-flex;align-items:center;gap:6px;cursor:pointer' }, [ autoCb, '自动跟随 SIM' ])
			]),
			E('div', { 'class': 'qn-row' }, [
				E('span', { 'class': 'qn-lbl' }, '认证 / 凭据'),
				authSel, userIn, passIn
			]),
			E('div', { 'class': 'qn-row' }, [
				E('button', {
					'class': 'cbi-button cbi-button-apply',
					'click': function() {
						callSetWanApn(apnIn.value.trim(), ipSel.value, authSel.value, userIn.value, passIn.value, autoCb.checked).then(function(r) {
							self.notify(r && r.ok, (r && r.ok) ? ('APN (' + r.apn + ') 已写入 network.wan 并触发重拨') : ('保存失败: ' + (r && (r.error || r.response) || '')));
						});
					}
				}, '保存 APN 并重新拨号')
			]),
			activePdp.length ? E('div', { 'class': 'qn-muted qn-mono', 'style': 'margin-top:6px' },
				'当前激活 DNS: ' + activePdp.map(function(p) { return p.apn + ' [' + (p.dns1 || '-') + ', ' + (p.dns2 || '-') + ']'; }).join(' | ')) : ''
		]);

		// 2. TTL Spoofing
		var ttlEn = E('input', { 'type': 'checkbox' });
		ttlEn.checked = !!ttl.enabled;
		var ttlVal = E('input', { 'type': 'number', 'class': 'cbi-input-text', 'style': 'width:90px', 'min': 1, 'max': 255, 'value': String(ttl.value || 64) });

		var ttlCard = E('div', { 'class': 'qn-card' }, [
			E('div', { 'class': 'qn-hd' }, [
				E('span', {}, 'TTL / HopLimit 伪装 (防热点检测)'),
				E('span', { 'class': 'qn-muted' }, ttl.nft_active ? 'nftables 规则已激活' : '未启用')
			]),
			E('div', { 'class': 'qn-row' }, [
				E('label', { 'style': 'display:inline-flex;align-items:center;gap:6px;cursor:pointer' }, [ ttlEn, '启用固定出站 TTL (ccmni*)' ]),
				ttlVal,
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { ttlVal.value = '64'; } }, '64 (Android/Linux)'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { ttlVal.value = '65'; } }, '65'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { ttlVal.value = '128'; } }, '128 (Windows)')
			]),
			E('div', { 'class': 'qn-row' }, [
				E('button', {
					'class': 'cbi-button cbi-button-apply',
					'click': function() {
						callSetTtl(ttlEn.checked, Number(ttlVal.value)).then(function(r) {
							self.notify(r && r.ok, (r && r.ok) ? 'TTL 规则已写入并重载防火墙' : ('设置失败: ' + (r && r.error || '')));
						});
					}
				}, '保存并应用 TTL')
			])
		]);

		// 3. SIM & PIN
		var pinIn = E('input', { 'type': 'password', 'class': 'cbi-input-text', 'placeholder': '当前 PIN (4~8位)' });
		var newPinIn = E('input', { 'type': 'password', 'class': 'cbi-input-text', 'placeholder': '新 PIN (修改/解锁时填写)' });
		var simCard = E('div', { 'class': 'qn-card' }, [
			E('div', { 'class': 'qn-hd' }, [
				E('span', {}, 'SIM 卡与 PIN 安全管理'),
				E('span', { 'class': 'qn-muted qn-mono' }, (sim.cpin || '-') + ' · PIN锁: ' + (sim.pin_locked ? '已开启' : '未开启'))
			]),
			E('div', { 'class': 'qn-muted', 'style': 'margin-bottom:10px' },
				'PIN1 剩余尝试次数: ' + (sim.pin1_left != null ? sim.pin1_left : '-') + '  ·  PUK1 剩余次数: ' + (sim.puk1_left != null ? sim.puk1_left : '-') + '  ·  USIM: ' + (sim.eusim || '-')),
			E('div', { 'class': 'qn-row' }, [ pinIn, newPinIn ]),
			E('div', { 'class': 'qn-row' }, [
				E('button', { 'class': 'cbi-button cbi-button-apply', 'click': function() {
					callSimPin('verify', pinIn.value, '', '').then(function(r) { self.notify(r && r.ok, r && r.ok ? 'PIN 验证成功' : ('失败: ' + (r && r.response || ''))); });
				} }, '验证 PIN'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() {
					var act = sim.pin_locked ? 'disable' : 'enable';
					if (!window.confirm('确认' + (sim.pin_locked ? '关闭' : '开启') + ' SIM PIN 锁？')) return;
					callSimPin(act, pinIn.value, '', '').then(function(r) { self.notify(r && r.ok, r && r.ok ? '操作成功' : ('失败: ' + (r && r.response || ''))); });
				} }, sim.pin_locked ? '关闭 PIN 锁' : '开启 PIN 锁'),
				E('button', { 'class': 'cbi-button cbi-button-reset', 'click': function() {
					if (!pinIn.value || !newPinIn.value) { self.notify(false, '请输入当前 PIN 和新 PIN'); return; }
					callSimPin('change', pinIn.value, newPinIn.value, '').then(function(r) { self.notify(r && r.ok, r && r.ok ? 'PIN 已修改' : ('失败: ' + (r && r.response || ''))); });
				} }, '修改 PIN')
			])
		]);

		// 4. Async PLMN Scan & Operator Selection (AT+COPS=?)
		var plmnStateEl = E('span', { 'class': 'qn-muted' }, '未扫描');
		var plmnTbody = E('tbody', {}, [ E('tr', {}, E('td', { 'colspan': 5, 'class': 'qn-muted' }, '点击「开始搜网」异步扫描周边可用运营商（耗时 30~60 秒，期间会短暂中断网络）')) ]);
		var plmnTimer = null;

		function renderPlmn(st) {
			if (!st) return;
			plmnStateEl.textContent = st.state === 'running' ? '正在后台搜网中 (约 30~60 秒)...' : (st.state === 'done' ? ('扫描完成，发现 ' + (st.operators || []).length + ' 个网络') : '空闲');
			if (st.state === 'done') {
				if (plmnTimer) { clearInterval(plmnTimer); plmnTimer = null; }
				var ops = st.operators || [];
				plmnTbody.innerHTML = '';
				if (!ops.length) {
					plmnTbody.appendChild(E('tr', {}, E('td', { 'colspan': 5, 'class': 'qn-muted' }, '未扫描到可用运营商')));
					return;
				}
				ops.forEach(function(o) {
					plmnTbody.appendChild(E('tr', {}, [
						E('td', {}, o.name),
						E('td', { 'class': 'qn-mono' }, o.plmn),
						E('td', {}, o.rat),
						E('td', {}, o.stat_text),
						E('td', {}, E('button', {
							'class': 'cbi-button cbi-button-action',
							'style': 'min-height:28px;padding:2px 10px;font-size:12px',
							'click': function() {
								if (!window.confirm('确认手动注册到 ' + o.name + ' (' + o.plmn + ' / ' + o.rat + ')？')) return;
								callSetPlmn(1, o.plmn, o.act).then(function(r) {
									self.notify(r && r.ok, (r && r.ok) ? '已发送手动注册请求' : ('注册失败: ' + (r && (r.error || r.response) || '')));
								});
							}
						}, '注册'))
					]));
				});
			}
		}

		callPlmnStatus().then(renderPlmn).catch(function() {});

		var plmnCard = E('div', { 'class': 'qn-card' }, [
			E('div', { 'class': 'qn-hd' }, [
				E('span', {}, '运营商搜网与手动选网 (异步 AT+COPS=?)'),
				plmnStateEl
			]),
			E('div', { 'class': 'qn-row' }, [
				E('button', { 'class': 'cbi-button cbi-button-apply', 'click': function() {
					if (!window.confirm('开始周边运营商搜网（AT+COPS=?）约需 30~60 秒且期间可能短暂断网，确认继续？')) return;
					callPlmnStart().then(function(r) {
						self.notify(r && r.ok, (r && (r.message || r.error)) || '已启动搜网');
						if (r && r.ok) {
							plmnStateEl.textContent = '正在后台搜网中 (约 30~60 秒)...';
							if (plmnTimer) clearInterval(plmnTimer);
							plmnTimer = setInterval(function() { callPlmnStatus().then(renderPlmn).catch(function() {}); }, 3500);
						}
					});
				} }, '开始异步搜网'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() {
					callSetPlmn(0, '', 0).then(function(r) {
						self.notify(r && r.ok, (r && r.ok) ? '已恢复自动选网' : '切换失败');
					});
				} }, '恢复自动选网')
			]),
			E('table', { 'class': 'qn-table' }, [
				E('thead', {}, E('tr', {}, [ E('th', {}, '运营商'), E('th', {}, 'PLMN'), E('th', {}, '制式'), E('th', {}, '状态'), E('th', {}, '操作') ])),
				plmnTbody
			])
		]);

		// 5. Online Clients & Interface Traffic
		var cliCard = E('div', { 'class': 'qn-card' }, [
			E('div', { 'class': 'qn-hd' }, [
				E('span', {}, '局域网在线终端'),
				E('span', { 'class': 'qn-muted' }, clients.length + ' 台设备')
			]),
			E('table', { 'class': 'qn-table' }, [
				E('thead', {}, E('tr', {}, [ E('th', {}, '主机名'), E('th', {}, 'IP 地址'), E('th', {}, 'MAC 地址'), E('th', {}, '状态') ])),
				E('tbody', {}, clients.length ? clients.map(function(c) {
					return E('tr', {}, [
						E('td', {}, c.host),
						E('td', { 'class': 'qn-mono' }, c.ip),
						E('td', { 'class': 'qn-mono' }, c.mac),
						E('td', {}, c.state)
					]);
				}) : [ E('tr', {}, E('td', { 'colspan': 4, 'class': 'qn-muted' }, '暂无终端')) ])
			])
		]);

		var ifCard = E('div', { 'class': 'qn-card' }, [
			E('div', { 'class': 'qn-hd' }, E('span', {}, '网络接口流量统计 (/proc/net/dev)')),
			E('table', { 'class': 'qn-table' }, [
				E('thead', {}, E('tr', {}, [ E('th', {}, '接口'), E('th', {}, '接收流量'), E('th', {}, '发送流量'), E('th', {}, '收/发包数') ])),
				E('tbody', {}, ifaces.map(function(f) {
					return E('tr', {}, [
						E('td', { 'class': 'qn-mono' }, f.name),
						E('td', { 'class': 'qn-mono' }, fmtBytes(f.rx_bytes)),
						E('td', { 'class': 'qn-mono' }, fmtBytes(f.tx_bytes)),
						E('td', { 'class': 'qn-mono qn-muted' }, f.rx_pkts + ' / ' + f.tx_pkts)
					]);
				}))
			])
		]);

		return E('div', { 'class': 'cbi-map' }, [
			style,
			E('h2', {}, '拨号与网络设置'),
			E('div', { 'class': 'qn-wrap' }, [
				apnCard,
				plmnCard,
				E('div', { 'class': 'qn-grid-2' }, [ ttlCard, simCard ]),
				E('div', { 'class': 'qn-grid-2' }, [ cliCard, ifCard ])
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
