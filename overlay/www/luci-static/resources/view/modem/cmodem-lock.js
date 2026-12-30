'use strict';
'require view';
'require ui';

var API_METHODS = [
	'get_bandmode_str',
	'get_cellinfo',
	'get_celllock',
	'get_celllock_list',
	'get_imei',
	'get_cfun',
	'get_rat'
];

function append(parent, child) {
	if (child === null || child === undefined)
		return parent;

	if (Array.isArray(child)) {
		for (var i = 0; i < child.length; i++)
			append(parent, child[i]);
		return parent;
	}

	if (child.nodeType) {
		parent.appendChild(child);
		return parent;
	}

	parent.appendChild(document.createTextNode(String(child)));
	return parent;
}

function h(tag, attrs, children) {
	return append(E(tag, attrs || {}), children);
}

function hasValue(v) {
	return v !== null && v !== undefined && v !== '' && v !== '-';
}

function isInvalid(v) {
	if (!hasValue(v))
		return true;

	var s = String(v).trim();
	return s === '' || s === '-' || s === 'UNKNOWN' || s === '-1' ||
		s === '-9999' || s === '65535' || s === '268435455' || s === '4294967295';
}

function text(v, empty) {
	return isInvalid(v) ? (empty || '-') : String(v);
}

function pick() {
	for (var i = 0; i < arguments.length; i++) {
		if (!isInvalid(arguments[i]))
			return arguments[i];
	}
	return '-';
}

function num(v) {
	var n = parseFloat(v);
	return isNaN(n) ? null : n;
}

function signalInvalid(v, type) {
	if (isInvalid(v))
		return true;

	var n = num(v);
	if (n === null)
		return true;

	if (type == 'sinr')
		return n < -50 || n > 50;
	if (type == 'rsrq')
		return n >= 0 || n < -50;
	if (type == 'rsrp')
		return n >= 0 || n < -180;
	if (type == 'rssi')
		return n >= 0 || n < -140;

	return false;
}

function pickSignal(type) {
	for (var i = 1; i < arguments.length; i++) {
		if (!signalInvalid(arguments[i], type))
			return arguments[i];
	}
	return '-';
}

function qualityText(value, type) {
	var n = num(value);
	if (n === null)
		return '未知';

	if (type == 'sinr') {
		if (n >= 18) return '极好';
		if (n >= 10) return '好';
		if (n >= 5) return '一般';
		return '差';
	}

	if (type == 'rsrp') {
		if (n > -70) return '优秀';
		if (n >= -85) return '好';
		if (n >= -100) return '一般';
		return '差';
	}

	return '未知';
}

function qualityClass(value, type) {
	var label = qualityText(value, type);
	if (type == 'rsrp') {
		if (label == '优秀')
			return 'good';
		if (label == '好' || label == '一般')
			return 'warn';
		return 'bad';
	}

	if (label == '极好' || label == '好')
		return 'good';
	if (label == '一般')
		return 'warn';
	return 'bad';
}

function cellLists(cellinfo) {
	cellinfo = cellinfo || {};
	return [
		{ rat: 'NR-SA', cells: cellinfo.sa_info || [] },
		{ rat: 'NR-NSA', cells: cellinfo.nsa_nr_info || [] },
		{ rat: 'LTE-NSA', cells: cellinfo.nsa_lte_info || [] },
		{ rat: 'LTE', cells: cellinfo.lte_info || [] },
		{ rat: 'UMTS', cells: cellinfo.umts_info || [] },
		{ rat: 'GSM', cells: cellinfo.gsm_info || [] }
	];
}

function servingCell(cellinfo) {
	var rat = String((cellinfo || {}).serving_rat || '').toUpperCase();
	var lists = [];

	if (rat.indexOf('NR-NSA') >= 0)
		lists = [
			{ rat: 'NR-NSA', cells: cellinfo.nsa_nr_info || [] },
			{ rat: 'LTE-NSA', cells: cellinfo.nsa_lte_info || [] }
		];
	else if (rat.indexOf('NR') >= 0)
		lists = [{ rat: 'NR-SA', cells: cellinfo.sa_info || [] }];
	else if (rat.indexOf('LTE') >= 0)
		lists = [{ rat: 'LTE', cells: cellinfo.lte_info || [] }];

	lists = lists.concat(cellLists(cellinfo));
	for (var i = 0; i < lists.length; i++) {
		if (lists[i].cells.length)
			return { rat: lists[i].rat, cell: lists[i].cells[0] };
	}

	return { rat: text((cellinfo || {}).serving_rat), cell: {} };
}

function cellFrequency(cell) {
	return pick(cell.nr_arfcn, cell.earfcn, cell.uarfcn, cell.arfcn);
}

function cellRows(cellinfo) {
	var serv = servingCell(cellinfo);
	var rows = [];
	var neighborIndex = 0;

	cellLists(cellinfo).forEach(function(group) {
		group.cells.forEach(function(cell, index) {
			var freq = cellFrequency(cell);
			var pci = pick(cell.pci, cell.psc, cell.bsic);
			var rsrp = pickSignal('rsrp', cell.rsrp, cell.serv_rsrp, cell.ssb_rsrp_avg);
			var rsrq = pickSignal('rsrq', cell.rsrq, cell.serv_rsrq);
			var sinr = pickSignal('sinr', cell.sinr, cell.snr, cell.serv_snr, cell.ssb_snr_avg);
			var isServing = group.rat == serv.rat && index === 0;

			if (freq == '-' && pci == '-' && rsrp == '-')
				return;

			if (!isServing)
				neighborIndex++;

			rows.push({
				role: isServing ? '服务小区' : '邻区 ' + neighborIndex,
				rat: group.rat,
				arfcn: freq,
				pci: pci,
				cid: pick(cell.cid, cell.cell_id),
				rsrp: rsrp,
				rsrq: rsrq,
				sinr: sinr
			});
		});
	});

	return rows;
}

function badge(value, tone) {
	return h('span', { 'class': 'cmodem-badge ' + (tone || 'green') }, text(value));
}

function cellRatKey(rat) {
	var value = String(rat || '').toUpperCase();
	return value == 'NR' || value.indexOf('NR') >= 0 || value.indexOf('5G') >= 0 ? 'nr' : 'lte';
}

function cellRatLabel(rat) {
	return cellRatKey(rat) == 'nr' ? '5G' : '4G';
}

function storedCells() {
	try {
		var cells = JSON.parse(window.localStorage.getItem('cmodem_neighbor_cells') || '[]');
		return Array.isArray(cells) ? cells : [];
	} catch (e) {
		return [];
	}
}

function saveStoredCells(cells) {
	window.localStorage.setItem('cmodem_neighbor_cells', JSON.stringify(cells || []));
}

function cellKey(cell) {
	return cellRatKey(cell.rat) + ':' + text(cell.arfcn) + ':' + text(cell.pci);
}

function selectedCellsView(cells) {
	return h('div', { 'id': 'cmodem-selected-cells', 'class': 'cmodem-selected-cells' },
		cells.length ? cells.map(function(cell, index) {
			return h('div', { 'class': 'cmodem-selected-cell' }, [
				h('span', {}, [
					badge(cellRatLabel(cell.rat), 'green'),
					' 频点: ' + text(cell.arfcn) + ' / PCI: ' + text(cell.pci)
				]),
				h('button', {
					'class': 'btn cbi-button',
					'click': function() {
						var latest = storedCells();
						latest.splice(index, 1);
						saveStoredCells(latest);
						updateSelectedCells();
					}
				}, '移除')
			]);
		}) : h('div', { 'class': 'cmodem-selected-empty' }, '还没有添加多小区锁定目标。'));
}

function updateSelectedCells() {
	var node = document.getElementById('cmodem-selected-cells');
	if (node && node.parentNode)
		node.parentNode.replaceChild(selectedCellsView(storedCells()), node);
}

function rfPowerState() {
	try {
		return window.localStorage.getItem('cmodem_rf_power_state') || '0';
	} catch (e) {
		return '0';
	}
}

function rfPowerDbm() {
	try {
		return window.localStorage.getItem('cmodem_rf_power_dbm') || '26';
	} catch (e) {
		return '26';
	}
}

function saveRfPowerState(enable, power) {
	try {
		window.localStorage.setItem('cmodem_rf_power_state', enable == '1' ? '1' : '0');
		window.localStorage.setItem('cmodem_rf_power_dbm', String(power || '26'));
	} catch (e) {}
}

function rfPowerStateLabel(enable, power) {
	return enable == '1' ? '启用 | ' + String(power || '26') + ' dBm' : '禁用';
}

function rfPowerStateClass(enable) {
	return 'cmodem-rf-state ' + (enable == '1' ? 'enabled' : 'disabled');
}

function bandValue(v) {
	return isInvalid(v) || String(v) === '0' ? '' : String(v);
}

var DEFAULT_UMTS_BANDS = ['1', '2', '4', '5', '6', '8', '19'];
var DEFAULT_LTE_BANDS = ['1', '2', '3', '4', '5', '7', '8', '12', '13', '14', '17', '18', '19', '20', '25', '26', '28', '29', '30', '32', '34', '38', '39', '40', '41', '42', '43', '46', '48', '66', '70', '71'];
var DEFAULT_NR_BANDS = ['1', '2', '3', '5', '7', '8', '12', '20', '25', '28', '38', '40', '41', '48', '66', '70', '71', '77', '78', '79'];
var RF_LTE_BANDS = ['1', '3', '5', '8', '28', '41'];
var RF_NR_BANDS = ['1', '3', '5', '8', '28', '41', '77', '78', '79'];
var RAT_OPTIONS = [
	{ value: '1', label: '3G Only' },
	{ value: '3', label: '4G Only' },
	{ value: '15', label: '5G Only' },
	{ value: '19', label: '4G+5G' },
	{ value: '21', label: 'AUTO' }
];

var CFUN_OPTIONS = [
	{ value: '1', label: '全功能', current: '1 - 全功能(正常)', tone: 'green' },
	{ value: '0', label: '飞行模式', current: '0 - 飞行模式', tone: 'orange' },
	{ value: '4', label: '关闭射频', current: '4 - 关闭射频', tone: 'red' }
];

function cfunOption(value) {
	for (var i = 0; i < CFUN_OPTIONS.length; i++) {
		if (CFUN_OPTIONS[i].value == String(value))
			return CFUN_OPTIONS[i];
	}
	return { value: String(value || ''), label: '未知', current: isInvalid(value) ? '未知' : String(value), tone: 'orange' };
}

function cfunLabel(value) {
	return cfunOption(value).current;
}

function cfunTone(value) {
	return cfunOption(value).tone;
}

function updateCfunUi(value) {
	var current = document.getElementById('cmodem-cfun-current');
	var nodes = document.querySelectorAll('button[data-cfun-mode]');

	if (current) {
		current.className = 'cmodem-badge ' + cfunTone(value);
		current.textContent = cfunLabel(value);
	}

	for (var i = 0; i < nodes.length; i++)
		nodes[i].className = 'btn cmodem-segment-btn' + (nodes[i].getAttribute('data-cfun-mode') == String(value) ? ' active' : '');
}

function ratLabel(value) {
	for (var i = 0; i < RAT_OPTIONS.length; i++) {
		if (RAT_OPTIONS[i].value == String(value))
			return RAT_OPTIONS[i].label;
	}
	return isInvalid(value) ? '未知' : String(value);
}

function splitBandList(value) {
	var seen = {};
	var out = [];

	String(bandValue(value)).split(/[\/,\s]+/).forEach(function(item) {
		item = item.replace(/^n/i, '').replace(/^b/i, '').trim();
		if (!item || !/^\d+$/.test(item) || seen[item])
			return;
		seen[item] = true;
		out.push(item);
	});

	return out;
}

function supportedBands(value, defaults) {
	var bands = splitBandList(value);
	return bands.length ? bands : defaults;
}

function selectedBandMap(value) {
	var map = {};
	splitBandList(value).forEach(function(band) {
		map[band] = true;
	});
	return map;
}

function bandCheckboxId(group, band) {
	return 'cmodem-band-' + group + '-' + band;
}

function rfBandCheckboxId(group, band) {
	return 'cmodem-rf-band-' + group + '-' + band;
}

function style() {
	return h('style', {}, [
		'.cmodem-page{max-width:1180px;margin:0 auto;padding:14px 18px 20px;box-sizing:border-box;background:linear-gradient(90deg,#e9fbf7 0%,#f5faff 55%,#f7fbff 100%);border-radius:8px}',
		'.cbi-page-actions{display:none!important}',
		'.cmodem-lock-grid{display:grid;grid-template-columns:1fr;gap:18px}',
		'.cmodem-card{background:#fff;border-left:4px solid #35bfd1;border-radius:8px;box-shadow:0 10px 28px rgba(15,23,42,.08);padding:18px;box-sizing:border-box;min-width:0}',
		'.cmodem-card h3{font-size:18px;font-weight:900;margin:0 0 14px;color:#111827}',
		'.cmodem-subtitle{font-size:15px!important;margin:18px 0 10px!important}',
		'.cmodem-form-grid{display:grid;grid-template-columns:1fr;gap:14px}',
		'.cmodem-section{border:1px solid #e6edf5;border-radius:8px;background:#fbfdff;padding:14px;box-sizing:border-box}',
		'.cmodem-section-title{font-size:15px;font-weight:900;margin:0 0 12px;color:#111827}',
		'.cmodem-warning{margin:0 0 12px;color:#e11d48;font-size:13px;font-weight:900;line-height:1.55}',
		'.cmodem-readonly{min-height:36px;border:1px solid #d8e2ed;border-radius:8px;background:#f6f9fd;padding:8px 10px;box-sizing:border-box;font-size:15px;font-weight:900;color:#344054;word-break:break-all}',
		'.cmodem-field{margin-bottom:12px}.cmodem-field label{display:block;margin:0 0 6px;font-size:13px;font-weight:900;color:#667085}',
		'.cmodem-field input,.cmodem-field select{width:100%;height:36px;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:4px 10px;background:#fff}',
		'.cmodem-band-group{margin-bottom:14px}.cmodem-band-title{display:block;margin:0 0 8px;font-size:13px;font-weight:900;color:#667085}',
		'.cmodem-band-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(58px,1fr));gap:8px}',
		'.cmodem-band-option{display:flex;align-items:center;justify-content:center;gap:5px;min-height:32px;border:1px solid #d8e2ed;border-radius:8px;background:#f8fafc;font-size:12px;font-weight:900;color:#344054;cursor:pointer;user-select:none}',
		'.cmodem-band-option input{width:14px;height:14px;margin:0}.cmodem-band-option:has(input:checked){border-color:#35bfd1;background:#e9fbf7;color:#087b8a}',
		'.cmodem-button-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.cmodem-button-row .btn{border-radius:8px;font-weight:800;min-height:32px}',
		'.cmodem-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 14px}.cmodem-card-head h3{margin:0}.cmodem-cfun-line{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:10px 0 18px}.cmodem-cfun-label{font-weight:900;color:#344054}.cmodem-divider{height:1px;background:#edf0f5;margin:16px 0}.cmodem-segment{display:inline-flex;border:1px solid #d8e2ed;border-radius:8px;overflow:hidden;background:#fff}.cmodem-segment-btn{min-width:96px;border:0!important;border-right:1px solid #d8e2ed!important;border-radius:0!important;background:#fff!important;color:#111827!important;font-weight:900!important}.cmodem-segment-btn:last-child{border-right:0!important}.cmodem-segment-btn.active{background:#168cff!important;color:#fff!important}',
		'.cmodem-result{display:none;margin-top:16px;white-space:pre-wrap;border-radius:8px;padding:12px;border:1px solid #d8e2ed;background:#fff}',
		'.cmodem-result[data-state="success"]{border-color:#68d391;color:#087b45;background:#f0fff4}.cmodem-result[data-state="error"]{border-color:#feb2b2;color:#b42318;background:#fff5f5}',
		'.cmodem-local-result{display:none;margin-top:12px;white-space:pre-wrap;border-radius:8px;padding:10px;border:1px solid #d8e2ed;background:#fff;font-size:13px;font-weight:800}',
		'.cmodem-local-result[data-state="success"]{border-color:#68d391;color:#087b45;background:#f0fff4}.cmodem-local-result[data-state="error"]{border-color:#feb2b2;color:#b42318;background:#fff5f5}.cmodem-local-result[data-state="info"]{border-color:#90cdf4;color:#075985;background:#eff6ff}',
		'.cmodem-table-wrap{grid-column:1 / -1;background:#fff;border-left:4px solid #35bfd1;border-radius:8px;box-shadow:0 10px 28px rgba(15,23,42,.08);overflow:hidden}',
		'.cmodem-table-inner{grid-column:auto;border-left:0;box-shadow:none;margin-top:18px;border:1px solid #e6edf5}',
		'.cmodem-table-title{font-size:18px;font-weight:900;margin:0;padding:16px 18px;border-bottom:1px solid #e6edf5}',
		'.cmodem-table-scroll{overflow-x:auto;padding:10px}.cmodem-data-table{border:1px solid #edf0f5;border-radius:8px;overflow:hidden;background:#fff;font-size:12px}.cmodem-grid-head,.cmodem-grid-row{display:grid;grid-template-columns:var(--cmodem-cols)}',
		'.cmodem-th,.cmodem-td{min-height:42px;padding:8px 10px;display:flex;align-items:center;justify-content:center;text-align:center;border-right:1px solid #edf0f5;border-bottom:1px solid #edf0f5;white-space:nowrap;box-sizing:border-box}.cmodem-th{background:#f6f9fd;font-weight:900;color:#111827}.cmodem-td{color:#344054}.cmodem-grid-row:last-child .cmodem-td{border-bottom:0}.cmodem-th:last-child,.cmodem-td:last-child{border-right:0}.cmodem-empty{justify-content:center;color:#667085}',
		'.cmodem-row-actions{display:flex;gap:6px;justify-content:center}.cmodem-row-actions .btn{padding:3px 9px;min-height:26px;border-radius:8px;font-size:12px;font-weight:800}',
		'.cmodem-badge{display:inline-flex;align-items:center;justify-content:center;min-height:22px;padding:0 9px;border-radius:5px;font-size:12px;font-weight:900;border:1px solid #b7eba3;color:#52c41a;background:#f6ffed}',
		'.cmodem-badge.orange{border-color:#ffd591;color:#fa8c16;background:#fff7e6}.cmodem-badge.red{border-color:#ffa39e;color:#f5222d;background:#fff1f0}',
		'.cmodem-green{color:#52c41a;font-weight:900}.cmodem-blue{color:#168cff;font-weight:900}.cmodem-orange{color:#fa8c16;font-weight:900}.cmodem-red{color:#ff4d4f;font-weight:900}',
		'.cmodem-rf-state{font-weight:900;color:#52c41a}.cmodem-rf-state.enabled,.cmodem-rf-state.disabled{color:#52c41a}',
		'.cmodem-selected-cells{display:grid;gap:8px;margin:8px 0 0}.cmodem-selected-cell{display:flex;align-items:center;justify-content:space-between;gap:8px;border:1px solid #d8e2ed;border-radius:8px;background:#f8fafc;padding:8px 10px;font-size:12px;font-weight:800}.cmodem-selected-cell .btn{min-height:26px;padding:3px 9px;border-radius:8px}.cmodem-selected-empty{color:#667085;font-size:12px;border:1px dashed #cbd5e1;border-radius:8px;padding:10px;background:#f8fafc}',
		'@media (max-width:760px){.cmodem-page{padding:8px;border-radius:0}.cmodem-lock-grid{gap:12px}.cmodem-card{padding:14px}.cmodem-card h3,.cmodem-table-title{font-size:16px}.cmodem-band-list{grid-template-columns:repeat(auto-fill,minmax(48px,1fr));gap:7px}.cmodem-band-option{min-height:30px;font-size:11px}.cmodem-button-row{display:grid;grid-template-columns:1fr 1fr;width:100%}.cmodem-button-row .btn{width:100%;padding-left:6px;padding-right:6px}.cmodem-selected-cell{align-items:flex-start;flex-direction:column}.cmodem-selected-cell .btn{align-self:flex-end}.cmodem-table-scroll{overflow-x:visible;padding:8px}.cmodem-data-table{border:0;background:transparent;min-width:0!important}.cmodem-grid-head{display:none}.cmodem-grid-row{display:grid;grid-template-columns:1fr 1fr;margin:0 0 10px;border:1px solid #edf0f5;border-radius:8px;overflow:hidden;background:#fff;box-shadow:0 2px 8px rgba(15,23,42,.05)}.cmodem-td{min-height:38px;justify-content:space-between;text-align:right;white-space:normal;border-right:0;border-bottom:1px solid #edf0f5;padding:8px 10px;gap:10px;overflow-wrap:anywhere}.cmodem-td:before{content:attr(data-label);font-weight:900;color:#667085;text-align:left}.cmodem-grid-row .cmodem-td:last-child{grid-column:1 / -1;border-bottom:0}.cmodem-row-actions{justify-content:flex-end}.cmodem-row-actions .btn{min-width:58px}.cmodem-empty-row{display:block}.cmodem-empty:before{content:""}}',
		'@media (max-width:420px){.cmodem-button-row{grid-template-columns:1fr}.cmodem-band-list{grid-template-columns:repeat(auto-fill,minmax(44px,1fr))}.cmodem-grid-row{grid-template-columns:1fr}.cmodem-td{text-align:left;align-items:flex-start;flex-direction:column;gap:4px}.cmodem-row-actions{justify-content:flex-start}}'
	].join(''));
}

function field(id, label, value, placeholder) {
	return h('div', { 'class': 'cmodem-field' }, [
		h('label', { 'for': id }, label),
		h('input', {
			'id': id,
			'value': value || '',
			'placeholder': placeholder || ''
		})
	]);
}

function readonlyField(label, value) {
	return h('div', { 'class': 'cmodem-field' }, [
		h('label', {}, label),
		h('div', { 'id': 'cmodem-imei-current', 'class': 'cmodem-readonly' }, text(value, '未读取'))
	]);
}

function bandGroup(group, label, bands, current) {
	var selected = selectedBandMap(current);

	return h('div', { 'class': 'cmodem-band-group' }, [
		h('label', { 'class': 'cmodem-band-title' }, label),
		h('div', { 'class': 'cmodem-band-list' }, bands.map(function(band) {
			var id = bandCheckboxId(group, band);
			return h('label', { 'class': 'cmodem-band-option', 'for': id }, [
				h('input', {
					'id': id,
					'type': 'checkbox',
					'value': band,
					'data-band-group': group,
					'checked': selected[band] ? 'checked' : null
				}),
				h('span', {}, band)
			]);
		}))
	]);
}

function rfBandGroup(group, label, bands, current) {
	var selected = selectedBandMap(current);

	return h('div', { 'class': 'cmodem-band-group' }, [
		h('label', { 'class': 'cmodem-band-title' }, label),
		h('div', { 'class': 'cmodem-band-list' }, bands.map(function(band) {
			var id = rfBandCheckboxId(group, band);
			return h('label', { 'class': 'cmodem-band-option', 'for': id }, [
				h('input', {
					'id': id,
					'type': 'checkbox',
					'value': band,
					'data-rf-band-group': group,
					'checked': selected[band] ? 'checked' : null
				}),
				h('span', {}, band)
			]);
		}))
	]);
}

function tableCells(row) {
	if (Array.isArray(row))
		return row;

	if (row && row.nodeType && String(row.tagName).toLowerCase() == 'tr') {
		var cells = [];
		for (var i = 0; i < row.childNodes.length; i++)
			cells.push(row.childNodes[i]);
		return cells;
	}

	return [row];
}

function table(headers, rows) {
	var cols = headers.length;
	var rowStyle = '--cmodem-cols:repeat(' + cols + ', minmax(104px, 1fr));min-width:' + Math.max(cols * 104, 850) + 'px';
	var children = [
		h('div', { 'class': 'cmodem-grid-head' }, headers.map(function(head) {
			return h('div', { 'class': 'cmodem-th' }, head);
		}))
	];

	if (rows.length) {
		rows.forEach(function(row) {
			children.push(h('div', { 'class': 'cmodem-grid-row' }, tableCells(row).map(function(cell, index) {
				if (cell && cell.nodeType && String(cell.tagName).toLowerCase() == 'td')
					return h('div', { 'class': 'cmodem-td ' + (cell.className || ''), 'data-label': headers[index] || '' }, Array.prototype.slice.call(cell.childNodes));
				else
					return h('div', { 'class': 'cmodem-td', 'data-label': headers[index] || '' }, cell);
			})));
		});
	}
	else {
		children.push(h('div', { 'class': 'cmodem-grid-row cmodem-empty-row', 'style': '--cmodem-cols:1fr' },
			h('div', { 'class': 'cmodem-td cmodem-empty', 'data-label': '' }, '无数据')));
	}

	return h('div', { 'class': 'cmodem-table-scroll' },
		h('div', {
			'class': 'cmodem-data-table',
			'style': rowStyle
		}, children));
}

function fetchWithTimeout(url, options, timeoutMs) {
	var controller = window.AbortController ? new AbortController() : null;
	var timer;
	var raceTimer;
	var request;

	options = options || {};
	timeoutMs = timeoutMs || 8000;

	if (controller)
		options.signal = controller.signal;

	request = fetch(url, options).catch(function(err) {
		if (err && err.name == 'AbortError')
			throw new Error('request timeout');
		throw err;
	});

	timer = window.setTimeout(function() {
		if (controller)
			controller.abort();
	}, timeoutMs);

	if (!controller) {
		request = Promise.race([
			request,
			new Promise(function(resolve, reject) {
				raceTimer = window.setTimeout(function() {
					reject(new Error('request timeout'));
				}, timeoutMs);
			})
		]);
	}

	return request.finally(function() {
		window.clearTimeout(timer);
		if (raceTimer)
			window.clearTimeout(raceTimer);
	});
}

return view.extend({
	_lockCooldown: false,
	_currentUmtsBand: '',

	modemApiUrl: function(method) {
		return L.url('admin/modem/cmodem/api') + '?method=' + encodeURIComponent(method);
	},

	_withCooldown: function(fn, resultId) {
		var self = this;
		return function() {
			if (self._lockCooldown) {
				if (resultId)
					self.setLocalResult(resultId, '操作过于频繁，请稍后再试。', 'error');
				else
					self.setResult('操作过于频繁，请稍后再试。', 'error');
				return;
			}
			self._lockCooldown = true;
			var result = fn.apply(self, arguments);
			var release = function() {
				setTimeout(function() { self._lockCooldown = false; }, 2000);
			};
			if (result && typeof result.then === 'function')
				result.then(release, release);
			else
				release();
			return result;
		};
	},

	callModemApi: function(method, payload) {
		var payloadText = payload ? JSON.stringify(payload) : '';
		var options = {
			method: payload ? 'POST' : 'GET',
			credentials: 'include'
		};

		if (payload) {
			options.headers = { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' };
			options.body = 'payload=' + encodeURIComponent(payloadText);
		}

		return fetchWithTimeout(this.modemApiUrl(method), options,
			payload ? 90000 : (method == 'get_bandmode_str' ? 20000 : 6000)).then(function(res) {
			return res.json().catch(function() {
				return { code: res.status, result: res.statusText || 'Modem API request failed' };
			}).then(function(json) {
				if (!res.ok)
					throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
				if (json && json.code && json.code != 200)
					throw new Error(json.result || json.message || 'Modem API request failed');
				return json;
			});
		});
	},

	postFormApi: function(method, fields, timeoutMs) {
		var body = [];
		fields = fields || {};
		Object.keys(fields).forEach(function(key) {
			body.push(encodeURIComponent(key) + '=' + encodeURIComponent(fields[key]));
		});

		return fetchWithTimeout(this.modemApiUrl(method), {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
			body: body.join('&')
		}, timeoutMs || 20000).then(function(res) {
			return res.json().catch(function() {
				return { code: res.status, result: res.statusText || 'Modem API request failed' };
			}).then(function(json) {
				if (!res.ok)
					throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
				if (json && json.code && json.code != 200)
					throw new Error(json.result || json.message || 'Modem API request failed');
				return json;
			});
		});
	},

	setResult: function(message, state) {
		var node = document.getElementById('cmodem-result');
		if (!node)
			return;
		node.style.display = 'block';
		node.setAttribute('data-state', state || 'info');
		node.textContent = message;
		clearTimeout(node._cmodemHideTimer);
		node._cmodemHideTimer = setTimeout(function() {
			node.style.display = 'none';
		}, 5000);
	},

	setLocalResult: function(id, message, state) {
		var node = document.getElementById(id);
		if (!node)
			return;
		node.style.display = 'block';
		node.setAttribute('data-state', state || 'info');
		node.textContent = message;
		clearTimeout(node._cmodemHideTimer);
		node._cmodemHideTimer = setTimeout(function() {
			node.style.display = 'none';
		}, 5000);
	},

	readValue: function(id) {
		var node = document.getElementById(id);
		return node ? String(node.value || '').trim() : '';
	},

	setValue: function(id, value) {
		var node = document.getElementById(id);
		if (node)
			node.value = value || '';
	},

	readBandSelection: function(group) {
		var nodes = document.querySelectorAll('input[data-band-group="' + group + '"]:checked');
		var values = [];

		for (var i = 0; i < nodes.length; i++)
			values.push(nodes[i].value);

		return values.join('/');
	},

	setBandSelection: function(group, value) {
		var selected = selectedBandMap(value);
		var nodes = document.querySelectorAll('input[data-band-group="' + group + '"]');

		for (var i = 0; i < nodes.length; i++)
			nodes[i].checked = !!selected[nodes[i].value];
	},

	readRfBandSelection: function(group) {
		var nodes = document.querySelectorAll('input[data-rf-band-group="' + group + '"]:checked');
		var values = [];

		for (var i = 0; i < nodes.length; i++)
			values.push(nodes[i].value);

		return values.join(',');
	},

	handleImeiRead: function() {
		var self = this;
		this.setLocalResult('cmodem-imei-result', '正在读取 IMEI...');

		return this.callModemApi('get_imei').then(function(res) {
			var imei = res.imei || '';
			var current = document.getElementById('cmodem-imei-current');
			if (current)
				current.textContent = imei || '未读取';
			self.setValue('cmodem-imei-input', imei);
			self.setLocalResult('cmodem-imei-result', imei ? 'IMEI 已读取。' : '未读取到 IMEI。', imei ? 'success' : 'error');
		}).catch(function(err) {
			self.setLocalResult('cmodem-imei-result', '读取 IMEI 失败：' + err.message, 'error');
		});
	},

	handleImeiSave: function() {
		var self = this;
		var imei = this.readValue('cmodem-imei-input');

		if (!/^\d{15}$/.test(imei)) {
			this.setLocalResult('cmodem-imei-result', '请输入 15 位 IMEI。', 'error');
			return;
		}

		this.setLocalResult('cmodem-imei-result', '正在写入 IMEI...');
		return this.postFormApi('set_imei', { imei: imei }, 30000).then(function() {
			var current = document.getElementById('cmodem-imei-current');
			if (current)
				current.textContent = imei;
			self.setLocalResult('cmodem-imei-result', 'IMEI 写入成功。', 'success');
		}).catch(function(err) {
			self.setLocalResult('cmodem-imei-result', 'IMEI 写入失败：' + err.message, 'error');
		});
	},

	handleCfunRead: function() {
		var self = this;
		this.setLocalResult('cmodem-cfun-result', '正在读取功能模式...');

		return this.callModemApi('get_cfun').then(function(res) {
			var mode = String(res.mode || '');
			if (mode)
				updateCfunUi(mode);
			self.setLocalResult('cmodem-cfun-result', mode ? '功能模式已读取。' : '未读取到功能模式。', mode ? 'success' : 'error');
		}).catch(function(err) {
			self.setLocalResult('cmodem-cfun-result', '读取功能模式失败：' + err.message, 'error');
		});
	},

	handleCfunApply: function(mode) {
		var self = this;
		mode = String(mode || '');

		if (mode != '0' && mode != '1' && mode != '4') {
			this.setLocalResult('cmodem-cfun-result', '请选择有效的功能模式。', 'error');
			return;
		}

		this.setLocalResult('cmodem-cfun-result', '正在设置功能模式为 ' + cfunLabel(mode) + '...');
		return this.postFormApi('set_cfun', { mode: mode }, 30000).then(function() {
			updateCfunUi(mode);
			self.setLocalResult('cmodem-cfun-result', '功能模式已设置为 ' + cfunLabel(mode) + '。', 'success');
		}).catch(function(err) {
			self.setLocalResult('cmodem-cfun-result', '设置功能模式失败：' + err.message, 'error');
		});
	},

	handleRfPowerApply: function() {
		var self = this;
		var rat = this.readValue('cmodem-rf-rat');
		var power = this.readValue('cmodem-rf-power');
		var enable = this.readValue('cmodem-rf-enable');
		var bands = rat == 'nr' ? RF_NR_BANDS.join(',') : RF_LTE_BANDS.join(',');
		var n = parseFloat(power);

		if (!bands) {
			this.setLocalResult('cmodem-rf-result', '请至少勾选一个射频功率频段。', 'error');
			return;
		}

		if (isNaN(n) || n < 0 || n > 29) {
			this.setLocalResult('cmodem-rf-result', '请输入 0-29 dBm 的射频功率。', 'error');
			return;
		}

		this.setLocalResult('cmodem-rf-result', '正在提交射频功率配置...');
		return this.postFormApi('set_rf_power', {
			rat: rat,
			bands: bands,
			power: power,
			enable: enable
		}, 30000).then(function() {
			var label = document.getElementById('cmodem-rf-current-state');
			saveRfPowerState(enable, power);
			if (label) {
				label.className = rfPowerStateClass(enable);
				label.textContent = rfPowerStateLabel(enable, power);
			}
			self.setLocalResult('cmodem-rf-result', '射频功率配置已提交。', 'success');
		}).catch(function(err) {
			self.setLocalResult('cmodem-rf-result', '射频功率配置失败：' + err.message, 'error');
		});
	},

	handleRatRead: function() {
		var self = this;
		this.setLocalResult('cmodem-rat-result', '正在读取网络制式...');

		return this.callModemApi('get_rat').then(function(res) {
			var rat = String(res.rat || '');
			var current = document.getElementById('cmodem-rat-current');
			if (current)
				current.textContent = ratLabel(rat);
			if (rat)
				self.setValue('cmodem-rat-mode', rat);
			self.setLocalResult('cmodem-rat-result', rat ? '网络制式已读取。' : '未读取到网络制式。', rat ? 'success' : 'error');
		}).catch(function(err) {
			self.setLocalResult('cmodem-rat-result', '读取网络制式失败：' + err.message, 'error');
		});
	},

	handleRatApply: function() {
		var self = this;
		var rat = this.readValue('cmodem-rat-mode');

		if (!rat) {
			this.setLocalResult('cmodem-rat-result', '请选择网络制式。', 'error');
			return;
		}

		this.setLocalResult('cmodem-rat-result', '正在设置网络制式...');
		return this.postFormApi('set_rat', { rat: rat }, 30000).then(function() {
			var current = document.getElementById('cmodem-rat-current');
			if (current)
				current.textContent = ratLabel(rat);
			self.setLocalResult('cmodem-rat-result', '网络制式已设置为 ' + ratLabel(rat) + '。', 'success');
		}).catch(function(err) {
			self.setLocalResult('cmodem-rat-result', '设置网络制式失败：' + err.message, 'error');
		});
	},

	handleBandRead: function() {
		var self = this;
		this.setLocalResult('cmodem-band-result', '正在读取频段配置...');

		return this.callModemApi('get_bandmode_str').then(function(res) {
			self.setBandSelection('lte', res.current_lte_band);
			self.setBandSelection('nr', res.current_nr_band);
			self.setLocalResult('cmodem-band-result', '当前频段配置已读取。', 'success');
		}).catch(function(err) {
			self.setLocalResult('cmodem-band-result', '读取频段失败：' + err.message, 'error');
		});
	},

	_waitForModem: function(retries, interval) {
		var self = this;
		retries = retries || 8;
		interval = interval || 5000;

		function poll(remaining) {
			self.setLocalResult('cmodem-band-result', '锁频段已提交，等待模组恢复（约' + Math.ceil(remaining * interval / 1000) + '秒）...');
			return new Promise(function(resolve) {
				setTimeout(resolve, interval);
			}).then(function() {
				return self.callModemApi('get_bandmode_str').then(function() {
					return true;
				}).catch(function() {
					if (remaining <= 1)
						return false;
					return poll(remaining - 1);
				});
			});
		}

		return new Promise(function(resolve) {
			setTimeout(resolve, 8000);
		}).then(function() {
			return poll(retries);
		});
	},

	_bandApplyWithRetry: function(payload, attempt) {
		var self = this;
		attempt = attempt || 1;
		return self.callModemApi('set_bandmode_str', payload).then(function() {
			self._lockCooldown = true;
			self.setLocalResult('cmodem-band-result', '锁频段已提交，模组正在重启...');
			return self._waitForModem().then(function(ok) {
				if (!ok) {
					self.setLocalResult('cmodem-band-result', '锁频段已提交，模组恢复较慢，请手动刷新查看。', 'success');
					return;
				}
				self.setLocalResult('cmodem-band-result', '模组已恢复，正在刷新频段配置...');
				return new Promise(function(resolve) {
					setTimeout(resolve, 3000);
				}).then(function() {
					return self.callModemApi('get_bandmode_str');
				}).then(function(res) {
					self.setBandSelection('lte', res.current_lte_band);
					self.setBandSelection('nr', res.current_nr_band);
					self.setLocalResult('cmodem-band-result', '锁频段成功，当前频段配置已刷新。', 'success');
				}).catch(function() {
					self.setLocalResult('cmodem-band-result', '锁频段已提交，请手动点击读取查看最新配置。', 'success');
				});
			}).then(function() {
				setTimeout(function() { self._lockCooldown = false; }, 3000);
			});
		}).catch(function(err) {
			if (attempt < 3) {
				var delay = attempt === 1 ? 8000 : 5000;
				self.setLocalResult('cmodem-band-result', '锁频段第' + attempt + '次尝试失败，等待模组就绪后重试...');
				return new Promise(function(resolve) {
					setTimeout(resolve, delay);
				}).then(function() {
					return self._bandApplyWithRetry(payload, attempt + 1);
				});
			}
			self.setLocalResult('cmodem-band-result', '锁频段失败：' + err.message, 'error');
		});
	},

	handleBandApply: function() {
		var self = this;
		var payload = {};
		var umts = this._currentUmtsBand || '';
		var lte = this.readBandSelection('lte');
		var nr = this.readBandSelection('nr');

		if (!lte && !nr) {
			this.setLocalResult('cmodem-band-result', '请至少勾选一个 4G 或 5G 频段。', 'error');
			return;
		}

		if (umts) payload.set_umts_band = umts;
		if (lte) payload.set_lte_band = lte;
		if (nr) payload.set_nr_band = nr;

		this.setLocalResult('cmodem-band-result', '正在提交锁频段...');
		return this._bandApplyWithRetry(payload);
	},

	handleUseCell: function(row) {
		this.setValue('cmodem-cell-rat', cellRatKey(row.rat));
		this.setValue('cmodem-cell-arfcn', row.arfcn == '-' ? '' : row.arfcn);
		this.setValue('cmodem-cell-pci', row.pci == '-' ? '' : row.pci);
		this.setLocalResult('cmodem-cell-result', '已填入小区参数。', 'success');
	},

	handleCellLockRow: function(row) {
		this.handleUseCell(row);
		return this.handleCellLock();
	},

	handleAddNeighborRow: function(row) {
		var arfcn = parseInt(row.arfcn, 10);
		var pci = parseInt(row.pci, 10);
		var cells = storedCells();
		var cell;
		var exists = false;

		if (!arfcn || arfcn < 1 || isNaN(pci) || pci < 0) {
			this.setLocalResult('cmodem-cell-result', '该小区缺少有效的频点或 PCI，不能加入多小区列表。', 'error');
			return;
		}

		cell = {
			rat: cellRatKey(row.rat),
			arfcn: arfcn,
			pci: pci
		};

		exists = cells.some(function(item) {
			return cellKey(item) == cellKey(cell);
		});

		if (!exists)
			cells.push(cell);

		saveStoredCells(cells);
		updateSelectedCells();
		this.setLocalResult('cmodem-cell-result', exists ? '该小区已经在多小区列表中。' : '已加入多小区锁定列表。', exists ? 'error' : 'success');
	},

	handleClearNeighborRows: function() {
		saveStoredCells([]);
		updateSelectedCells();
		this.setLocalResult('cmodem-cell-result', '多小区锁定列表已清空。', 'success');
	},

	handleMultiCellLock: function() {
		var self = this;
		var cells = storedCells();
		var lteCells = cells.filter(function(cell) { return cellRatKey(cell.rat) != 'nr'; });
		var nrCells = cells.filter(function(cell) { return cellRatKey(cell.rat) == 'nr'; });

		if (!cells.length) {
			this.setLocalResult('cmodem-cell-result', '请先从邻区信息中添加一个或多个小区。', 'error');
			return;
		}

		this.setLocalResult('cmodem-cell-result', '正在提交多小区锁定...');

		return this.callModemApi('set_celllock_list', {
			lte_cell_count: lteCells.length,
			nr_cell_count: nrCells.length,
			lte_cell_list: lteCells.map(function(cell) {
				return { earfcn: cell.arfcn, pci: cell.pci };
			}),
			nr_cell_list: nrCells.map(function(cell) {
				return { nr_arfcn: cell.arfcn, pci: cell.pci };
			})
		}).then(function() {
			self.setLocalResult('cmodem-cell-result', '多小区锁定已提交，模组会重新搜网。', 'success');
		}).catch(function(err) {
			self.setLocalResult('cmodem-cell-result', '多小区锁定失败：' + err.message, 'error');
		});
	},

	handleCellLock: function() {
		var self = this;
		var rat = this.readValue('cmodem-cell-rat');
		var arfcn = parseInt(this.readValue('cmodem-cell-arfcn'), 10);
		var pci = parseInt(this.readValue('cmodem-cell-pci') || '0', 10);

		if (!arfcn || arfcn < 1) {
			this.setLocalResult('cmodem-cell-result', '请输入有效的 ARFCN / EARFCN。', 'error');
			return;
		}

		if (isNaN(pci) || pci < 0) {
			this.setLocalResult('cmodem-cell-result', '请输入有效的 PCI。', 'error');
			return;
		}

		this.setLocalResult('cmodem-cell-result', '正在提交锁小区...');

		return this.callModemApi('set_celllock', {
			act: rat == 'nr' ? 11 : 7,
			arfcn: arfcn,
			pci: pci,
			lock_mode: 3
		}).then(function() {
			self.setLocalResult('cmodem-cell-result', '锁小区已提交，模组会重新搜网。', 'success');
		}).catch(function(err) {
			self.setLocalResult('cmodem-cell-result', '锁小区失败：' + err.message, 'error');
		});
	},

	handleCellUnlock: function() {
		var self = this;
		this.setLocalResult('cmodem-cell-result', '正在取消锁小区...');

		return L.resolveDefault(this.callModemApi('set_celllock_list', {
			lte_cell_count: 0,
			nr_cell_count: 0,
			lte_cell_list: [],
			nr_cell_list: []
		}), null).then(function() {
			return self.callModemApi('set_celllock', {
				act: 2,
				arfcn: 0,
				pci: 0,
				lock_mode: 0
			});
		}).then(function() {
			saveStoredCells([]);
			updateSelectedCells();
			self.setLocalResult('cmodem-cell-result', '小区锁定已取消。', 'success');
		}).catch(function(err) {
			self.setLocalResult('cmodem-cell-result', '取消锁小区失败：' + err.message, 'error');
		});
	},

	handleCellUnlockSingle: function() {
		var self = this;
		this.setLocalResult('cmodem-cell-result', '正在取消单小区锁定...');

		return this.callModemApi('set_celllock', {
			act: 2,
			arfcn: 0,
			pci: 0,
			lock_mode: 0
		}).then(function() {
			self.setLocalResult('cmodem-cell-result', '小区锁定已取消。', 'success');
		}).catch(function(err) {
			self.setLocalResult('cmodem-cell-result', '取消锁小区失败：' + err.message, 'error');
		});
	},

	load: function() {
		var self = this;
		window._CMODEM_STOP_REFRESH = true;
		self._lockCooldown = true;
		return Promise.all(API_METHODS.map(function(method) {
			return L.resolveDefault(self.callModemApi(method), {});
		})).then(function(results) {
			setTimeout(function() { self._lockCooldown = false; }, 2000);
			return {
				bandmode: results[0] || {},
				cellinfo: results[1] || {},
				celllock: results[2] || {},
				celllocklist: results[3] || {},
				imei: results[4] || {},
				cfun: results[5] || {},
				rat: results[6] || {}
			};
		});
	},

	render: function(data) {
		var self = this;
		var doCfunRead = self.handleCfunRead;
		var doCfunApply = self._withCooldown(self.handleCfunApply, 'cmodem-cfun-result');
		var doImeiRead = self.handleImeiRead;
		var doImeiSave = self.handleImeiSave;
		var doRfPowerApply = self.handleRfPowerApply;
		var doRatApply = self._withCooldown(self.handleRatApply, 'cmodem-rat-result');
		var doBandApply = self._withCooldown(self.handleBandApply, 'cmodem-band-result');
		var doCellLock = self._withCooldown(self.handleCellLock, 'cmodem-cell-result');
		var doCellLockRow = self._withCooldown(self.handleCellLockRow, 'cmodem-cell-result');
		var doMultiCellLock = self._withCooldown(self.handleMultiCellLock, 'cmodem-cell-result');
		var doCellUnlock = self._withCooldown(self.handleCellUnlock, 'cmodem-cell-result');
		var bandmode = data.bandmode || {};
		var rows = cellRows(data.cellinfo || {});
		var serv = servingCell(data.cellinfo || {});
		var servCell = serv.cell || {};
		var lockInfo = data.celllock && data.celllock.cell_lock_info ? data.celllock.cell_lock_info : {};
		self._currentUmtsBand = bandmode.current_umts_band || bandmode.support_umts_band || '';
		var lteBands = supportedBands(bandmode.support_lte_band, DEFAULT_LTE_BANDS);
		var nrBands = supportedBands(bandmode.support_nr_band, DEFAULT_NR_BANDS);
		var currentImei = (data.imei || {}).imei || '';
		var currentCfun = String((data.cfun || {}).mode || '');
		var currentRat = String((data.rat || {}).rat || '');
		var rfState = rfPowerState();
		var rfDbm = rfPowerDbm();

		setTimeout(function() { window._CMODEM_STOP_REFRESH = false; }, 5000);

		return h('div', { 'class': 'cmodem-page' }, [
			style(),
			h('div', { 'class': 'cmodem-lock-grid' }, [
				h('div', { 'class': 'cmodem-card' }, [
					h('h3', {}, '频段锁定'),
					h('div', { 'class': 'cmodem-section' }, [
						h('div', { 'class': 'cmodem-section-title' }, '网络制式'),
						h('div', { 'class': 'cmodem-field' }, [
							h('label', { 'for': 'cmodem-rat-mode' }, [
								'当前制式：',
								h('span', { 'id': 'cmodem-rat-current', 'class': 'cmodem-green' }, ratLabel(currentRat))
							]),
							h('select', { 'id': 'cmodem-rat-mode' }, RAT_OPTIONS.map(function(opt) {
								return h('option', {
									'value': opt.value,
									'selected': String(currentRat || '21') == opt.value ? 'selected' : null
								}, opt.label);
							}))
						]),
						h('div', { 'class': 'cmodem-button-row' }, [
							h('button', {
								'class': 'btn cbi-button',
								'click': ui.createHandlerFn(self, self.handleRatRead)
							}, '读取制式'),
							h('button', {
								'class': 'btn cbi-button-positive',
								'click': ui.createHandlerFn(self, doRatApply)
							}, '应用制式')
						]),
						h('div', { 'id': 'cmodem-rat-result', 'class': 'cmodem-local-result' }, '')
					]),
					bandGroup('lte', '4G bands', lteBands, bandmode.current_lte_band),
					bandGroup('nr', '5G bands', nrBands, bandmode.current_nr_band),
					h('div', { 'class': 'cmodem-button-row' }, [
						h('button', {
							'class': 'btn cbi-button',
							'click': ui.createHandlerFn(self, self.handleBandRead)
						}, '读取'),
						h('button', {
							'class': 'btn cbi-button-positive',
							'click': ui.createHandlerFn(self, doBandApply)
						}, '应用')
					]),
					h('div', { 'id': 'cmodem-band-result', 'class': 'cmodem-local-result' }, '')
				]),
				h('div', { 'class': 'cmodem-card' }, [
					h('h3', {}, '锁小区'),
					h('div', { 'class': 'cmodem-field' }, [
						h('label', { 'for': 'cmodem-cell-rat' }, 'RAT'),
						h('select', { 'id': 'cmodem-cell-rat' }, [
							h('option', { 'value': 'lte' }, '4G'),
							h('option', { 'value': 'nr', 'selected': String(serv.rat).indexOf('NR') >= 0 ? 'selected' : null }, '5G')
						])
					]),
					field('cmodem-cell-arfcn', 'ARFCN / EARFCN', pick(cellFrequency(servCell), lockInfo.arfcn), '627264'),
					field('cmodem-cell-pci', 'PCI', pick(servCell.pci, lockInfo.pci), '174'),
					h('div', { 'class': 'cmodem-button-row' }, [
						h('button', {
							'class': 'btn cbi-button',
							'click': ui.createHandlerFn(self, self.handleUseCell, {
								rat: serv.rat,
								arfcn: cellFrequency(servCell),
								pci: pick(servCell.pci)
							})
						}, '使用当前'),
						h('button', {
							'class': 'btn cbi-button-positive',
							'click': ui.createHandlerFn(self, doCellLock)
						}, '锁定'),
						h('button', {
							'class': 'btn cbi-button-negative',
							'click': ui.createHandlerFn(self, doCellUnlock)
						}, '解锁')
					]),
					h('h3', { 'class': 'cmodem-subtitle' }, '多小区锁定列表'),
					selectedCellsView(storedCells()),
					h('div', { 'class': 'cmodem-button-row' }, [
						h('button', {
							'class': 'btn cbi-button-positive',
							'click': ui.createHandlerFn(self, doMultiCellLock)
						}, '锁定多小区'),
						h('button', {
							'class': 'btn cbi-button',
							'click': ui.createHandlerFn(self, self.handleClearNeighborRows)
						}, '清空列表')
					]),
					h('div', { 'id': 'cmodem-cell-result', 'class': 'cmodem-local-result' }, ''),
					h('div', { 'class': 'cmodem-table-wrap cmodem-table-inner' }, [
						h('h3', { 'class': 'cmodem-table-title' }, '邻区信息（' + rows.length + '个小区）'),
						table(['小区编号', '制式', 'PCI', '频点', 'RSRP (dBm)', 'RSRQ (dB)', 'SINR (dB)', '信号质量', '操作'], rows.map(function(row) {
							var tone = qualityClass(row.rsrp, 'rsrp');
							return h('tr', {}, [
								h('td', {}, row.role),
								h('td', {}, badge(cellRatLabel(row.rat), 'green')),
								h('td', {}, text(row.pci)),
								h('td', {}, text(row.arfcn)),
								h('td', { 'class': tone == 'good' ? 'cmodem-green' : (tone == 'bad' ? 'cmodem-red' : 'cmodem-orange') }, text(row.rsrp)),
								h('td', { 'class': 'cmodem-orange' }, text(row.rsrq)),
								h('td', { 'class': tone == 'bad' ? 'cmodem-red' : 'cmodem-orange' }, text(row.sinr)),
								h('td', {}, badge(qualityText(row.rsrp, 'rsrp'), tone == 'bad' ? 'red' : (tone == 'warn' ? 'orange' : 'green'))),
								h('td', {}, h('div', { 'class': 'cmodem-row-actions' }, [
									h('button', {
										'class': 'btn cbi-button-positive',
										'click': ui.createHandlerFn(self, doCellLockRow, row)
									}, '锁定'),
									h('button', {
										'class': 'btn cbi-button',
										'click': ui.createHandlerFn(self, self.handleAddNeighborRow, row)
									}, '添加')
								]))
							]);
						}))
					])
				]),
				h('div', { 'class': 'cmodem-card' }, [
					h('div', { 'class': 'cmodem-form-grid' }, [
						h('div', { 'class': 'cmodem-section' }, [
							h('div', { 'class': 'cmodem-card-head' }, [
								h('h3', {}, 'AT+CFUN（功能模式）'),
								h('button', {
								'class': 'btn cbi-button',
								'click': ui.createHandlerFn(self, doCfunRead)
							}, '刷新')
						]),
							h('div', { 'class': 'cmodem-cfun-line' }, [
								h('span', { 'class': 'cmodem-cfun-label' }, '当前模式：'),
								h('span', { 'id': 'cmodem-cfun-current', 'class': 'cmodem-badge ' + cfunTone(currentCfun) }, cfunLabel(currentCfun))
						]),
							h('div', { 'class': 'cmodem-divider' }, ''),
							h('div', { 'class': 'cmodem-section-title' }, '设置模式'),
							h('div', { 'class': 'cmodem-segment' }, CFUN_OPTIONS.map(function(opt) {
							return h('button', {
								'class': 'btn cmodem-segment-btn' + (String(currentCfun || '1') == opt.value ? ' active' : ''),
								'data-cfun-mode': opt.value,
								'click': ui.createHandlerFn(self, doCfunApply, opt.value)
							}, opt.label);
						})),
							h('div', { 'id': 'cmodem-cfun-result', 'class': 'cmodem-local-result' }, '')
					]),
						h('div', { 'class': 'cmodem-section' }, [
							h('div', { 'class': 'cmodem-section-title' }, 'IMEI'),
							h('p', { 'class': 'cmodem-warning' }, '警告：修改IMEI是一个高风险操作，可能违反相关法律法规并导致设备无法正常使用。请确保您完全了解此操作的风险。'),
							readonlyField('当前 IMEI', currentImei),
							field('cmodem-imei-input', '新 IMEI', currentImei, '请输入 15 位 IMEI'),
							h('div', { 'class': 'cmodem-button-row' }, [
								h('button', {
									'class': 'btn cbi-button',
									'click': ui.createHandlerFn(self, doImeiRead)
								}, '读取'),
								h('button', {
									'class': 'btn cbi-button-positive',
									'click': ui.createHandlerFn(self, doImeiSave)
								}, '保存')
							]),
							h('div', { 'id': 'cmodem-imei-result', 'class': 'cmodem-local-result' }, '')
						]),
						h('div', { 'class': 'cmodem-section' }, [
							h('div', { 'class': 'cmodem-section-title' }, '射频功率'),
							h('p', { 'class': 'cmodem-warning' }, '警告：修改射频功率可能会导致烧毁射频功放芯片，烧毁功放芯片不在质保范围内，请谨慎修改。'),
							h('div', { 'class': 'cmodem-field' }, [
								h('label', { 'for': 'cmodem-rf-rat' }, '制式'),
								h('select', { 'id': 'cmodem-rf-rat' }, [
									h('option', { 'value': 'nr', 'selected': 'selected' }, '5G'),
									h('option', { 'value': 'lte' }, '4G')
								])
							]),
							field('cmodem-rf-power', '功率 (dBm)', rfDbm, '0-29，默认 26'),
							h('div', { 'class': 'cmodem-field' }, [
								h('label', { 'for': 'cmodem-rf-enable' }, [
									'状态（当前状态：',
									h('span', { 'id': 'cmodem-rf-current-state', 'class': rfPowerStateClass(rfState) }, rfPowerStateLabel(rfState, rfDbm)),
									'）'
								]),
								h('select', { 'id': 'cmodem-rf-enable' }, [
									h('option', { 'value': '1', 'selected': rfState == '1' ? 'selected' : null }, '启用'),
									h('option', { 'value': '0', 'selected': rfState == '1' ? null : 'selected' }, '禁用')
								])
							]),
							h('div', { 'class': 'cmodem-button-row' }, [
								h('button', {
									'class': 'btn cbi-button-positive',
									'click': ui.createHandlerFn(self, doRfPowerApply)
								}, '应用射频功率')
							]),
							h('div', { 'id': 'cmodem-rf-result', 'class': 'cmodem-local-result' }, '')
						])
					])
				]),
				h('div', { 'id': 'cmodem-result', 'class': 'cmodem-result' }, '')
			])
		]);
	}
});
