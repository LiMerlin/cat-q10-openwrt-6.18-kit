'use strict';
'require view';
'require rpc';
'require ui';

var callGetLocks = rpc.declare({ object: 'q10-modem', method: 'get_locks', expect: {} });
var callSetRat = rpc.declare({ object: 'q10-modem', method: 'set_rat', params: ['rat_mode', 'e5gopt'], expect: {} });
var callSetBands = rpc.declare({ object: 'q10-modem', method: 'set_bands', params: ['lte_bands', 'nr_bands', 'reset'], expect: {} });
var callSetCellLock = rpc.declare({ object: 'q10-modem', method: 'set_cell_lock', params: ['enable', 'rat', 'arfcn', 'pci'], expect: {} });
var callSetPlmn = rpc.declare({ object: 'q10-modem', method: 'set_plmn', params: ['mode', 'plmn', 'act'], expect: {} });

var LTE_ALL = [1, 3, 5, 7, 8, 20, 28, 32, 34, 38, 39, 40, 41, 42, 43];
var NR_ALL = [1, 3, 5, 7, 8, 20, 28, 38, 40, 41, 77, 78, 79];

var RAT_OPTIONS = [
	{ val: 21, label: '自动 (5G + 4G + 3G + 2G)' },
	{ val: 19, label: '5G + 4G 优先 (推荐)' },
	{ val: 15, label: '仅 5G NR' },
	{ val: 3,  label: '仅 4G LTE' },
	{ val: 1,  label: '仅 3G WCDMA' }
];

var E5G_OPTIONS = [
	{ val: 7, label: 'SA + NSA 双模 (默认)' },
	{ val: 5, label: '仅 5G SA' },
	{ val: 3, label: '仅 5G NSA' },
	{ val: 1, label: '关闭 5G' }
];

function getQueryParam(k) {
	var q = (window.location.search || '').replace(/^\?/, '').split('&');
	for (var i = 0; i < q.length; i++) {
		var kv = q[i].split('=');
		if (kv[0] === k) return decodeURIComponent(kv[1] || '');
	}
	return '';
}

return view.extend({
	load: function() {
		return callGetLocks().catch(function() { return { ok: false }; });
	},

	notify: function(ok, msg) {
		ui.addNotification(null, E('p', {}, msg), ok ? 'info' : 'danger');
	},

	render: function(data) {
		var self = this;
		data = data || {};
		var erat = data.erat || {};
		var bands = data.bands || { lte_bands: [], nr_bands: [] };
		var sup = data.supported || {};
		var lteList = (sup.lte_bands && sup.lte_bands.length) ? sup.lte_bands : LTE_ALL;
		var nrList = (sup.nr_bands && sup.nr_bands.length) ? sup.nr_bands : NR_ALL;
		var lock = data.cell_lock || {};
		var cops = data.cops || {};

		var curLte = new Set(bands.lte_bands || []);
		var curNr = new Set(bands.nr_bands || []);

		var style = E('style', {}, [
			'.ql-wrap{display:flex;flex-direction:column;gap:14px}',
			'.ql-card{background:var(--card-bg,#fff);border:1px solid var(--border-color-medium,rgba(136,152,170,.2));border-radius:12px;padding:16px 18px;box-shadow:0 2px 10px rgba(0,0,0,.04)}',
			'.ql-hd{font-size:15px;font-weight:700;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}',
			'.ql-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px}',
			'.ql-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px}',
			'.ql-lbl{font-size:13px;color:var(--text-muted,#64748b);min-width:90px}',
			'.ql-bands{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 12px}',
			'.ql-chip{display:inline-flex;align-items:center;gap:5px;padding:5px 11px;border-radius:8px;border:1px solid rgba(136,152,170,.3);cursor:pointer;font-size:12.5px;font-weight:600;user-select:none;transition:all .15s}',
			'.ql-chip input{margin:0;cursor:pointer}',
			'.ql-chip.on{background:rgba(94,114,228,.14);border-color:#5e72e4;color:#5e72e4}',
			'.ql-muted{font-size:12px;color:var(--text-muted,#64748b)}',
			'.ql-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}'
		].join('\n'));

		// 1. RAT & 5G Mode
		var ratSel = E('select', { 'class': 'cbi-input-select' }, RAT_OPTIONS.map(function(o) {
			var opt = E('option', { 'value': String(o.val) }, o.label);
			if (erat.mode === o.val) opt.selected = true;
			return opt;
		}));
		var e5gSel = E('select', { 'class': 'cbi-input-select' }, E5G_OPTIONS.map(function(o) {
			var opt = E('option', { 'value': String(o.val) }, o.label);
			if (data.e5gopt === o.val) opt.selected = true;
			return opt;
		}));

		var ratCard = E('div', { 'class': 'ql-card' }, [
			E('div', { 'class': 'ql-hd' }, [
				E('span', {}, '网络制式偏好 (AT+ERAT / AT+E5GOPT)'),
				E('span', { 'class': 'ql-muted ql-mono' }, '当前: mode=' + (erat.mode != null ? erat.mode : '-') + ', 5gopt=' + (data.e5gopt != null ? data.e5gopt : '-'))
			]),
			E('div', { 'class': 'ql-row' }, [ E('span', { 'class': 'ql-lbl' }, '优先制式'), ratSel ]),
			E('div', { 'class': 'ql-row' }, [ E('span', { 'class': 'ql-lbl' }, '5G 模式'), e5gSel ]),
			E('div', { 'class': 'ql-row' }, [
				E('button', {
					'class': 'cbi-button cbi-button-apply',
					'click': function() {
						callSetRat(Number(ratSel.value), Number(e5gSel.value)).then(function(r) {
							self.notify(r && r.ok, (r && r.ok) ? '网络制式已更新，基带正在重新驻网。' : ('设置失败: ' + (r && r.erat_resp || '')));
						});
					}
				}, '应用制式设置')
			])
		]);

		// 2. Band Lock
		var lteChecks = {}, nrChecks = {};
		function makeBandChip(prefix, b, checked, store) {
			var cb = E('input', { 'type': 'checkbox' });
			cb.checked = checked;
			var lbl = E('label', { 'class': 'ql-chip' + (checked ? ' on' : '') }, [ cb, prefix + b ]);
			cb.addEventListener('change', function() {
				lbl.classList.toggle('on', cb.checked);
			});
			store[b] = { cb: cb, lbl: lbl };
			return lbl;
		}

		function setPreset(lteArr, nrArr) {
			lteList.forEach(function(b) {
				var on = lteArr.indexOf(b) >= 0;
				lteChecks[b].cb.checked = on;
				lteChecks[b].lbl.classList.toggle('on', on);
			});
			nrList.forEach(function(b) {
				var on = nrArr.indexOf(b) >= 0;
				nrChecks[b].cb.checked = on;
				nrChecks[b].lbl.classList.toggle('on', on);
			});
		}

		var bandCard = E('div', { 'class': 'ql-card' }, [
			E('div', { 'class': 'ql-hd' }, [
				E('span', {}, '频段锁定 (AT+EPBSEH · 硬件支持回读校验)'),
				E('span', { 'class': 'ql-muted' }, '修改后自动回读校验并触发后台重拨，约需 20~40 秒恢复')
			]),
			E('div', { 'class': 'ql-row' }, [
				E('span', { 'class': 'ql-muted' }, '快捷预设：'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { setPreset([1,3,5,8,38,39,40,41], [1,28,41,78,79]); } }, '国内常用全频段'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { setPreset([1,3,5,8], [1,78]); } }, '电信/联通 5G+4G'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { setPreset([3,8,38,39,40,41], [28,41,79]); } }, '移动 5G+4G'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() { setPreset([], [78]); } }, '仅锁 n78')
			]),
			E('div', { 'style': 'font-weight:600;font-size:13px;margin-top:6px' }, '4G LTE 频段 (硬件支持 ' + lteList.length + ' 个)'),
			E('div', { 'class': 'ql-bands' }, lteList.map(function(b) { return makeBandChip('B', b, curLte.has(b), lteChecks); })),
			E('div', { 'style': 'font-weight:600;font-size:13px;margin-top:6px' }, '5G NR 频段 (硬件支持 ' + nrList.length + ' 个)'),
			E('div', { 'class': 'ql-bands' }, nrList.map(function(b) { return makeBandChip('n', b, curNr.has(b), nrChecks); })),
			E('div', { 'class': 'ql-row' }, [
				E('button', {
					'class': 'cbi-button cbi-button-apply',
					'click': function() {
						var selLte = lteList.filter(function(b) { return lteChecks[b].cb.checked; });
						var selNr = nrList.filter(function(b) { return nrChecks[b].cb.checked; });
						if (!selLte.length && !selNr.length) {
							self.notify(false, '请至少选择一个 4G 或 5G 频段！');
							return;
						}
						if (!window.confirm('确认写入频段锁定？基带将短暂断网重新搜索信号。')) return;
						callSetBands(selLte, selNr, false).then(function(r) {
							if (r && r.ok) {
								self.notify(true, '频段锁定成功！' + (r.note || '') + ' 后台正在重新拨号...');
							} else {
								self.notify(false, '频段锁定失败: ' + ((r && (r.error || r.response)) || '未知错误'));
							}
						});
					}
				}, '保存并应用频段'),
				E('button', {
					'class': 'cbi-button cbi-button-reset',
					'click': function() {
						if (!window.confirm('确认恢复出厂默认全频段？')) return;
						callSetBands([], [], true).then(function(r) {
							self.notify(r && r.ok, (r && r.ok) ? '已恢复默认全频段，请稍候刷新页面。' : '恢复失败');
							if (r && r.ok) setTimeout(function() { window.location.reload(); }, 1200);
						});
					}
				}, '恢复默认全频段')
			])
		]);

		// 3. Cell Lock (Supports both 4G LTE rat=7 and 5G NR rat=11 per COMPAL-Q10 open-source)
		var qRat = getQueryParam('rat') || (lock.rat != null ? String(lock.rat) : '7');
		var qArfcn = getQueryParam('arfcn') || (lock.arfcn != null ? String(lock.arfcn) : '');
		var qPci = getQueryParam('pci') || (lock.pci != null ? String(lock.pci) : '');
		var cellRatSel = E('select', { 'class': 'cbi-input-select' }, [
			E('option', { 'value': '7', 'selected': (qRat === '7') }, '4G LTE (PCI 0~503)'),
			E('option', { 'value': '11', 'selected': (qRat === '11') }, '5G NR (PCI 0~1007)')
		]);
		var arfcnIn = E('input', { 'type': 'number', 'class': 'cbi-input-text', 'placeholder': '例如 1850 (LTE) / 627264 (NR)', 'value': qArfcn });
		var pciIn = E('input', { 'type': 'number', 'class': 'cbi-input-text', 'placeholder': '例如 204', 'value': qPci });

		var cellCard = E('div', { 'class': 'ql-card' }, [
			E('div', { 'class': 'ql-hd' }, [
				E('span', {}, '小区锁定 (4G/5G AT+EMMCHLCK)'),
				E('span', { 'class': 'ql-muted' }, lock.enabled ? ('已锁定 RAT=' + lock.rat + ', ARFCN=' + lock.arfcn + ', PCI=' + lock.pci) : '当前未锁定')
			]),
			E('div', { 'class': 'ql-row' }, [ E('span', { 'class': 'ql-lbl' }, '锁定制式'), cellRatSel ]),
			E('div', { 'class': 'ql-row' }, [ E('span', { 'class': 'ql-lbl' }, '频点 ARFCN'), arfcnIn ]),
			E('div', { 'class': 'ql-row' }, [ E('span', { 'class': 'ql-lbl' }, '物理小区 PCI'), pciIn ]),
			E('div', { 'class': 'ql-row' }, [
				E('button', {
					'class': 'cbi-button cbi-button-apply',
					'click': function() {
						var r = Number(cellRatSel.value), a = Number(arfcnIn.value), p = Number(pciIn.value);
						if (!a || isNaN(p)) { self.notify(false, '请输入有效的 ARFCN 和 PCI'); return; }
						if (!window.confirm('确认锁定到 ' + (r === 11 ? '5G NR' : '4G LTE') + ' ARFCN=' + a + ', PCI=' + p + '？')) return;
						callSetCellLock(true, r, a, p).then(function(res) {
							self.notify(res && res.ok, (res && res.ok) ? '小区锁定已生效，后台正在触发重拨' : ('锁定失败: ' + (res && (res.error || res.response) || '')));
						});
					}
				}, '锁定指定小区'),
				E('button', {
					'class': 'cbi-button cbi-button-reset',
					'click': function() {
						callSetCellLock(false, 7, 0, 0).then(function(res) {
							self.notify(res && res.ok, (res && res.ok) ? '已解除小区锁定' : '解锁失败');
						});
					}
				}, '解除小区锁定')
			])
		]);

		// 4. PLMN Selection
		var plmnIn = E('input', { 'type': 'text', 'class': 'cbi-input-text', 'placeholder': '例如 46011 (电信) / 46000 (移动) / 46001 (联通)', 'value': cops.plmn || '' });
		var actSel = E('select', { 'class': 'cbi-input-select' }, [
			E('option', { 'value': '12' }, '5G NR SA (Act=12)'),
			E('option', { 'value': '7', 'selected': true }, '4G LTE (Act=7)'),
			E('option', { 'value': '2' }, '3G WCDMA (Act=2)')
		]);

		var plmnCard = E('div', { 'class': 'ql-card' }, [
			E('div', { 'class': 'ql-hd' }, [
				E('span', {}, '运营商选网 (AT+COPS)'),
				E('span', { 'class': 'ql-muted ql-mono' }, cops.mode === 0 ? '自动选网' : ('手动: ' + cops.plmn))
			]),
			E('div', { 'class': 'ql-row' }, [ E('span', { 'class': 'ql-lbl' }, 'PLMN 编号'), plmnIn ]),
			E('div', { 'class': 'ql-row' }, [ E('span', { 'class': 'ql-lbl' }, '接入技术'), actSel ]),
			E('div', { 'class': 'ql-row' }, [
				E('button', {
					'class': 'cbi-button cbi-button-apply',
					'click': function() {
						if (!window.confirm('确认手动注册到 PLMN ' + plmnIn.value + '？')) return;
						callSetPlmn(1, plmnIn.value, Number(actSel.value)).then(function(r) {
							self.notify(r && r.ok, (r && r.ok) ? '已发送手动选网请求' : ('选网失败: ' + (r && (r.error || r.response) || '')));
						});
					}
				}, '手动选网'),
				E('button', {
					'class': 'cbi-button cbi-button-action',
					'click': function() {
						callSetPlmn(0, '', 0).then(function(r) {
							self.notify(r && r.ok, (r && r.ok) ? '已切换为自动选网' : '切换失败');
						});
					}
				}, '恢复自动选网')
			])
		]);

		return E('div', { 'class': 'cbi-map' }, [
			style,
			E('h2', {}, '锁频与锁小区'),
			E('div', { 'class': 'ql-wrap' }, [
				bandCard,
				E('div', { 'class': 'ql-grid-2' }, [ ratCard, cellCard ]),
				plmnCard
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
