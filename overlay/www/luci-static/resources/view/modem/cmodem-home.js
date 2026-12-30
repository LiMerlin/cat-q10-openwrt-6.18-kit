'use strict';
'require view';
'require ui';

var API_METHODS = [
	'get_device_info',
	'get_bandinfo',
	'get_cainfo',
	'get_cellinfo',
	'get_lcd_info',
	'get_client_count',
	'get_measinfo',
	'get_roaming',
	'get_signalstrength',
	'get_sim_qci',
	'get_throughput',
	'get_mac_throughput',
	'get_wan_ping',
	'signal_history',
	'traffic_total'
];

var API_FAST_METHODS = [
	'get_bandinfo_fast',
	'get_cainfo',
	'get_cellinfo',
	'get_lcd_info',
	'get_client_count',
	'get_measinfo',
	'get_roaming',
	'get_signalstrength',
	'get_throughput',
	'get_mac_throughput',
	'signal_history',
	'traffic_total'
];

var AT_REFRESH_METHODS = [
	'get_device_info',
	'get_bandinfo',
	'get_sim_qci',
	'get_wan_ping'
];

var API_RESULT_KEYS = {
	get_bandinfo_fast: 'bandinfo',
	get_device_info: 'deviceinfo',
	get_bandinfo: 'bandinfo',
	get_cainfo: 'cainfo',
	get_cellinfo: 'cellinfo',
	get_lcd_info: 'lcdinfo',
	get_client_count: 'clientcount',
	get_measinfo: 'measinfo',
	get_roaming: 'roaming',
	get_signalstrength: 'signal',
	get_sim_qci: 'simqci',
	get_throughput: 'throughput',
	get_mac_throughput: 'macrate',
	get_wan_ping: 'wanping',
	signal_history: 'signalhistory',
	traffic_total: 'traffic'
};

var AT_REFRESH_METHOD_SET = {};
for (var atRefreshIndex = 0; atRefreshIndex < AT_REFRESH_METHODS.length; atRefreshIndex++)
	AT_REFRESH_METHOD_SET[AT_REFRESH_METHODS[atRefreshIndex]] = true;

var apiRefreshTimer = null;
var apiRefreshPrimed = false;
var atRefreshTimer = null;
var atRefreshPrimed = false;
var atRefreshRetryCount = 0;
var currentRoot = null;
var expandedCarriers = {};
var operatorLogoNodes = {};
var SIGNAL_HISTORY_WINDOW_MS = 12 * 60 * 60 * 1000;
var MAC_RATE_HISTORY_WINDOW_MS = 10 * 60 * 1000;
var AT_REFRESH_RETRY_LIMIT = 12;

function scheduleApiRefresh(refreshFn, delayMs) {
	if (apiRefreshTimer)
		window.clearTimeout(apiRefreshTimer);

	if (window._CMODEM_STOP_REFRESH) {
		apiRefreshTimer = null;
		return;
	}

	apiRefreshTimer = window.setTimeout(function() {
		apiRefreshTimer = null;
		refreshFn();
	}, delayMs || 3000);
}

function scheduleAtRefresh(refreshFn, delayMs) {
	if (atRefreshTimer)
		return;

	if (window._CMODEM_STOP_REFRESH) {
		atRefreshTimer = null;
		return;
	}

	atRefreshTimer = window.setTimeout(function() {
		atRefreshTimer = null;
		refreshFn();
	}, delayMs || 10000);
}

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

function svg(tag, attrs, children) {
	var node = document.createElementNS('http://www.w3.org/2000/svg', tag);

	attrs = attrs || {};
	for (var key in attrs)
		node.setAttribute(key, attrs[key]);

	return append(node, children);
}

function toneColor(tone, muted) {
	if (tone == 'good')
		return muted ? '#d9f7be' : '#52c41a';
	if (tone == 'bad')
		return muted ? '#ffd6d6' : '#ff4d4f';
	return muted ? '#ffe7b3' : '#ffa800';
}

function signalLevel(percent) {
	var n = num(percent);
	if (n === null)
		return 0;
	return clamp(Math.ceil(n / 25), 1, 4);
}

function signalBarsIcon(percent, tone) {
	var level = signalLevel(percent);
	var bars = [];

	for (var i = 0; i < 4; i++)
		bars.push(svg('rect', {
			x: String(15 + i * 17),
			y: String(70 - i * 14),
			width: '11',
			height: String(14 + i * 14),
			rx: '2',
			fill: i < level ? toneColor(tone) : toneColor(tone, true)
		}));

	return svg('svg', { 'class': 'cmodem-icon-svg signal', viewBox: '0 0 92 92', 'aria-hidden': 'true' }, bars);
}

function svgIcon(name, tone) {
	tone = tone || 'good';

	if (name == 'router')
		return svg('svg', { 'class': 'cmodem-icon-svg router', viewBox: '0 0 96 96', 'aria-hidden': 'true' }, [
			svg('path', { d: 'M18 28c17-17 43-17 60 0', fill: 'none', stroke: toneColor(tone), 'stroke-width': '6', 'stroke-linecap': 'round' }),
			svg('path', { d: 'M29 37c11-10 27-10 38 0', fill: 'none', stroke: toneColor(tone), 'stroke-width': '6', 'stroke-linecap': 'round' }),
			svg('path', { d: 'M39 45c5-4 13-4 18 0', fill: 'none', stroke: toneColor(tone), 'stroke-width': '6', 'stroke-linecap': 'round' }),
			svg('rect', { x: '18', y: '50', width: '60', height: '30', rx: '8', fill: toneColor(tone) }),
			svg('circle', { cx: '32', cy: '65', r: '4', fill: '#fff4ed' }),
			svg('circle', { cx: '47', cy: '65', r: '4', fill: '#fff4ed' }),
			svg('path', { d: 'M20 78h56', stroke: 'rgba(0,0,0,.12)', 'stroke-width': '5' })
		]);

	if (name == 'client')
		return svg('svg', { 'class': 'cmodem-icon-svg client', viewBox: '0 0 96 96', 'aria-hidden': 'true' }, [
			svg('rect', { x: '14', y: '24', width: '46', height: '34', rx: '4', fill: 'none', stroke: toneColor(tone), 'stroke-width': '8' }),
			svg('path', { d: 'M32 72h18M41 58v14', fill: 'none', stroke: toneColor(tone), 'stroke-width': '8', 'stroke-linecap': 'round' }),
			svg('rect', { x: '72', y: '18', width: '17', height: '46', rx: '5', fill: 'none', stroke: toneColor(tone), 'stroke-width': '6' })
		]);

	if (name == 'sim')
		return svg('svg', { 'class': 'cmodem-icon-svg sim', viewBox: '0 0 96 96', 'aria-hidden': 'true' }, [
			svg('path', { d: 'M28 12h30l18 18v54H28z', fill: toneColor(tone) }),
			svg('path', { d: 'M58 12v20h18', fill: toneColor(tone, true) }),
			svg('rect', { x: '39', y: '51', width: '27', height: '20', rx: '4', fill: '#f6f7f8' }),
			svg('path', { d: 'M43 61h19M52 51v20', stroke: '#c4cad0', 'stroke-width': '3' })
		]);

	return null;
}

function captureTableScroll(root) {
	var state = [];
	var nodes = root ? root.querySelectorAll('.cmodem-table-scroll') : [];

	for (var i = 0; i < nodes.length; i++) {
		state.push({
			left: nodes[i].scrollLeft,
			top: nodes[i].scrollTop
		});
	}

	return state;
}

function restoreTableScroll(root, state) {
	var nodes = root && state ? root.querySelectorAll('.cmodem-table-scroll') : [];

	for (var i = 0; i < nodes.length && i < state.length; i++) {
		nodes[i].scrollLeft = state[i].left;
		nodes[i].scrollTop = state[i].top;
	}
}

function isEmptyData(value) {
	if (value === null || value === undefined)
		return true;
	if (Array.isArray(value))
		return value.length === 0;
	if (typeof value == 'object')
		return Object.keys(value).length === 0;
	return value === '';
}

function mergeData(oldData, newData) {
	var merged = {};
	var key;

	oldData = oldData || {};
	newData = newData || {};

	for (key in oldData)
		merged[key] = oldData[key];

	for (key in newData) {
		if (key != 'throughput' && key != 'macrate' && key != 'lcdinfo' &&
			isEmptyData(newData[key]) && !isEmptyData(merged[key]))
			continue;
		merged[key] = newData[key];
	}

	return merged;
}

function emptyApiData(methods) {
	var data = {};

	methods = methods || API_METHODS;

	for (var i = 0; i < methods.length; i++)
		data[API_RESULT_KEYS[methods[i]]] = {};

	return data;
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

function isServiceApn(value) {
	var apn = String(value || '').trim().toLowerCase();
	return apn === 'ims' || apn === 'sos' || apn === 'emergency';
}

function pickApn() {
	for (var i = 0; i < arguments.length; i++) {
		if (!isInvalid(arguments[i]) && !isServiceApn(arguments[i]))
			return arguments[i];
	}
	return '-';
}

function displayApn(value) {
	return text(value).replace(/\.MNC\d+\.MCC\d+\.GPRS$/i, '');
}

function rememberStaticValue(snapshot, key, value) {
	if (!snapshot)
		return value;

	if (isInvalid(snapshot[key]) && !isInvalid(value))
		snapshot[key] = value;

	return snapshot[key];
}

function rememberOperatorPlmn(snapshot, key, simPlmn) {
	var plmn = normalizePlmn(simPlmn);

	if (!snapshot)
		return plmn;

	if (isInvalid(snapshot[key]) && !isInvalid(plmn))
		snapshot[key] = String(plmn).trim();

	return snapshot[key] || '-';
}

function rememberLatestValue(snapshot, key, value) {
	if (!snapshot)
		return value;

	if (!isInvalid(value))
		snapshot[key] = value;

	return snapshot[key];
}

function resetStaticInfo(root) {
	atRefreshPrimed = false;
	atRefreshRetryCount = 0;
	if (root && root._cmodemData)
		root._cmodemData._staticInfo = {};
}

function needsStaticAtRefresh(modemModel, firmwareVersion, imei) {
	return isInvalid(modemModel) || isInvalid(firmwareVersion) || isInvalid(imei);
}

function first(value) {
	if (Array.isArray(value))
		return value[0] || {};
	return value || {};
}

function num(v) {
	var n = parseFloat(v);
	return isNaN(n) ? null : n;
}

function clamp(v, min, max) {
	return Math.max(min, Math.min(max, v));
}

function formatUnit(v, unit) {
	return isInvalid(v) ? '-' : String(v) + (unit ? ' ' + unit : '');
}

function formatTemp(v) {
	var n = num(v);
	return n === null || n < 0 ? '-' : n.toFixed(1) + ' C';
}

function formatModuleVoltage(mv, display) {
	var n = num(mv);

	if (n !== null && n >= 0)
		return (n / 1000).toFixed(3) + 'V';

	if (isInvalid(display))
		return '-';

	n = num(display);
	if (n !== null && n >= 0)
		return (n > 20 ? n / 1000 : n).toFixed(3) + 'V';

	return text(display);
}

function formatPercent(v) {
	var n = num(v);
	if (n === null || n < 0)
		return '-';
	return String(Math.round(n)) + '%';
}

function metricNumber(v) {
	var n = num(v);
	return n === null || n < 0 ? null : n;
}

function hasPositiveMetric(v) {
	var n = metricNumber(v);
	return n !== null && n > 0;
}

function throughputGrantAvailable(tp) {
	return !!tp && (hasPositiveMetric(tp.dl_grant) || hasPositiveMetric(tp.ul_grant));
}

function throughputBlerAvailable(tp) {
	return throughputGrantAvailable(tp) || hasPositiveMetric(tp.dl_bler) || hasPositiveMetric(tp.ul_bler);
}

function formatThroughputGrant(tp, v) {
	var n = metricNumber(v);
	if (!throughputGrantAvailable(tp) || n === null)
		return '-';
	return String(Math.round(n));
}

function formatThroughputBler(tp, v) {
	return throughputBlerAvailable(tp) ? formatPercent(v) : '-';
}

function formatRate(v) {
	var n = num(v);
	if (n === null || n < 0)
		return '-';
	if (n >= 1000000)
		return (n / 1000000).toFixed(2) + ' Mbps';
	if (n >= 1000)
		return (n / 1000).toFixed(2) + ' Kbps';
	return n.toFixed(2) + ' bps';
}

function formatCarrierTput(v) {
	var n = num(v);
	if (n === null || n < 0)
		return '-';

	return formatRate(n * 1024 * 8);
}

function formatBytes(v) {
	var n = num(v);

	if (n === null || n < 0)
		n = 0;
	if (n < 1000)
		return n.toFixed(0) + ' B';
	if (n < 1000000)
		return (n / 1000).toFixed(2) + ' KB';
	if (n < 1000000000)
		return (n / 1000000).toFixed(2) + ' MB';
	if (n < 1000000000000)
		return (n / 1000000000).toFixed(2) + ' GB';
	return (n / 1000000000000).toFixed(2) + ' TB';
}

function formatKbps(v) {
	if (isInvalid(v))
		return '-';

	var s = String(v).trim();
	var n = num(s.replace(/[^0-9.]/g, ''));
	if (n === null)
		return s;

	if (/kbps/i.test(s) || !/[a-z]/i.test(s)) {
		var mbps = n / 1000;
		return (mbps % 1 === 0 ? mbps.toFixed(0) : mbps.toFixed(2)) + ' Mbps';
	}

	return s;
}

function withHex(v) {
	if (isInvalid(v))
		return '-';

	var n = parseInt(v, 10);
	if (isNaN(n))
		return String(v);

	return String(v) + ' (0x' + n.toString(16).toUpperCase() + ')';
}

function bandName(rat, band) {
	var n = num(band);
	if (n === null || n <= 0)
		return '-';
	return (String(rat).indexOf('NR') >= 0 ? 'n' : 'B') + n;
}

function normalizePlmn(plmn) {
	if (isInvalid(plmn))
		return '-';
	return String(plmn).replace(/\D/g, '');
}

function mccMnc(plmn) {
	plmn = normalizePlmn(plmn);
	if (plmn == '-' || plmn.length < 5)
		return '-';
	return plmn.substr(0, 3) + ' ' + plmn.substr(3);
}

function operatorName(plmn) {
	plmn = normalizePlmn(plmn);
	var map = {
		'46000': '中国移动',
		'46002': '中国移动',
		'46004': '中国移动',
		'46007': '中国移动',
		'46008': '中国移动',
		'46013': '中国移动',
		'46020': '中国移动',
		'46001': '中国联通',
		'46006': '中国联通',
		'46009': '中国联通',
		'46010': '中国联通',
		'46003': '中国电信',
		'46005': '中国电信',
		'46011': '中国电信',
		'46012': '中国电信',
		'46059': '中国电信',
		'45502': '中国电信',
		'45507': '中国电信',
		'99904': '中国电信',
		'46015': '中国广电'
	};

	if (plmn == '-')
		return '-';

	return map[plmn] || ('PLMN ' + plmn);
}

function displayOperatorName(name, plmn) {
	name = text(name);
	if (!isInvalid(name) && !/^\d{5,6}$/.test(name))
		return name;

	return operatorName(plmn);
}

function operatorTone(plmn) {
	plmn = normalizePlmn(plmn);
	if (/^460(00|02|04|07|08|13|20)$/.test(plmn))
		return 'cmcc';
	if (/^460(01|06|09|10)$/.test(plmn))
		return 'cu';
	if (/^(460(03|05|11|12|59)|455(02|07)|99904)$/.test(plmn))
		return 'ct';
	if (plmn == '46015')
		return 'cbn';
	return 'unknown';
}

function operatorLogoText(plmn) {
	var tone = operatorTone(plmn);
	if (tone == 'cmcc')
		return '移';
	if (tone == 'cu')
		return '联';
	if (tone == 'ct')
		return '电';
	if (tone == 'cbn')
		return '广';
	return '网';
}

function operatorLogoSrc(plmn) {
	var tone = operatorTone(plmn);
	var file = {
		cmcc: 'cmodem-logo-cmcc.png',
		ct: 'cmodem-logo-ct.png',
		cu: 'cmodem-logo-cu.png',
		cbn: 'cmodem-logo-cbn.png'
	}[tone];

	if (!file)
		return '';

	return L.resource('view/modem/' + file);
}

function operatorLogo(plmn) {
	var tone = operatorTone(plmn);
	var src = operatorLogoSrc(plmn);
	var img;

	if (src) {
		img = operatorLogoNodes[tone];
		if (!img || img.getAttribute('src') !== src) {
			img = document.createElement('img');
			img.className = 'cmodem-operator-logo-img';
			img.alt = '';
			img.src = src;
			operatorLogoNodes[tone] = img;
		}

		return img;
	}

	return h('span', { 'class': 'cmodem-operator-logo' }, operatorLogoText(plmn));
}

function ratDisplayName(rat) {
	if (isInvalid(rat))
		return '-';

	var s = String(rat).toUpperCase();
	return s.replace(/NR/g, '5G').replace(/LTE/g, '4G').replace(/WCDMA|UMTS/g, '3G');
}

function ratText(rat) {
	return ratDisplayName(rat);
}

function servingCell(cellinfo) {
	cellinfo = cellinfo || {};
	var rat = String(cellinfo.serving_rat || '').toUpperCase();
	var lists = [];

	if (rat.indexOf('NR-NSA') >= 0)
		lists = [
			{ type: 'NR-NSA', cells: cellinfo.nsa_nr_info || [] },
			{ type: 'LTE-NSA', cells: cellinfo.nsa_lte_info || [] }
		];
	else if (rat.indexOf('NR') >= 0)
		lists = [{ type: 'NR-SA', cells: cellinfo.sa_info || [] }];
	else if (rat.indexOf('LTE') >= 0)
		lists = [{ type: 'LTE', cells: cellinfo.lte_info || [] }];

	lists = lists.concat([
		{ type: 'NR-SA', cells: cellinfo.sa_info || [] },
		{ type: 'NR-NSA', cells: cellinfo.nsa_nr_info || [] },
		{ type: 'LTE-NSA', cells: cellinfo.nsa_lte_info || [] },
		{ type: 'LTE', cells: cellinfo.lte_info || [] },
		{ type: 'UMTS', cells: cellinfo.umts_info || [] },
		{ type: 'GSM', cells: cellinfo.gsm_info || [] }
	]);

	for (var i = 0; i < lists.length; i++) {
		if (lists[i].cells.length)
			return { rat: lists[i].type, cell: lists[i].cells[0] };
	}

	return { rat: text(cellinfo.serving_rat), cell: {} };
}

function cellFrequency(cell) {
	return pick(cell.nr_arfcn, cell.earfcn, cell.uarfcn, cell.arfcn);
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

function csqFromRssi(rssi) {
	var n = num(rssi);
	if (n === null || signalInvalid(rssi, 'rssi'))
		return '-';

	return clamp(Math.floor((n + 113) / 2), 0, 31);
}

function measSignalSource(meas, networkType) {
	meas = meas || {};
	var preferNr = String(networkType).indexOf('NR') >= 0;
	var nr = first(meas.nr_pcc_info);
	var lte = first(meas.lte_pcc_info);

	if (preferNr && Object.keys(nr).length)
		return { rat: 'NR', cell: nr };
	if (!preferNr && Object.keys(lte).length)
		return { rat: 'LTE', cell: lte };
	if (Object.keys(nr).length)
		return { rat: 'NR', cell: nr };
	if (Object.keys(lte).length)
		return { rat: 'LTE', cell: lte };

	return { rat: preferNr ? 'NR' : 'LTE', cell: {} };
}

function cellSignal(cell, name) {
	if (name == 'rsrp')
		return pickSignal('rsrp', cell.rsrp, cell.serv_rsrp, cell.ssb_rsrp_avg);
	if (name == 'rsrq')
		return pickSignal('rsrq', cell.rsrq, cell.serv_rsrq);
	if (name == 'sinr')
		return pickSignal('sinr', cell.sinr, cell.snr, cell.serv_snr, cell.ssb_snr_avg);
	if (name == 'rssi')
		return pickSignal('rssi', cell.rssi, cell.serv_rssi);
	return '-';
}

function caField(cell, prefix, field) {
	return pick(cell[prefix + '_' + field], cell[field]);
}

function bandwidthNumber(v) {
	if (isInvalid(v))
		return null;

	var n = parseFloat(String(v).replace(/[^0-9.-]/g, ''));
	return isNaN(n) || n <= 0 ? null : n;
}

var LTE_CA_BANDWIDTH = {
	0: 1.4,
	1: 3,
	2: 5,
	3: 10,
	4: 15,
	5: 20
};

var NR_CA_BANDWIDTH = {
	0: 5,
	1: 10,
	2: 15,
	3: 20,
	4: 25,
	5: 30,
	6: 40,
	7: 50,
	8: 60,
	9: 80,
	10: 90,
	11: 100,
	12: 200,
	13: 400,
	14: 70
};

function caBandwidthNumber(rat, v) {
	if (isInvalid(v))
		return null;

	var s = String(v).trim();
	if (/mhz/i.test(s))
		return bandwidthNumber(v);

	var n = parseFloat(s.replace(/[^0-9.-]/g, ''));
	if (isNaN(n) || n < 0)
		return null;

	var map = String(rat).indexOf('NR') >= 0 ? NR_CA_BANDWIDTH : LTE_CA_BANDWIDTH;
	if (n % 1 === 0 && map[n] !== undefined)
		return map[n];

	return n > 0 ? n : null;
}

function caBandwidthText(rat, v) {
	var n = caBandwidthNumber(rat, v);
	if (n === null)
		return text(v);

	return formatBandwidth(n) + 'MHz';
}

function caUlConfigured(cell, prefix) {
	var v = caField(cell || {}, prefix, 'ul_configured');
	return isInvalid(v) || String(v) !== '0';
}

function formatBandwidth(v) {
	var n = bandwidthNumber(v);
	if (n === null)
		return text(v);

	return n % 1 === 0 ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

function bandwidthText(v) {
	var n = bandwidthNumber(v);
	if (n === null)
		return text(v);

	return formatBandwidth(v) + 'MHz';
}

function addBandwidth(total, cell, prefix, rat) {
	var dl = caBandwidthNumber(rat, caField(cell || {}, prefix, 'dl_bandwidth'));
	var ul = caUlConfigured(cell, prefix) ? caBandwidthNumber(rat, caField(cell || {}, prefix, 'ul_bandwidth')) : null;

	if (dl !== null) {
		total.dl += dl;
		total.hasDl = true;
	}

	if (ul !== null) {
		total.ul += ul;
		total.hasUl = true;
	}
}

function totalCaBandwidth(cainfo, fallbackDl, fallbackUl) {
	var total = { dl: 0, ul: 0, hasDl: false, hasUl: false };
	var groups = [
		{ list: cainfo.lte_pcc_info || [], prefix: 'lte_pcc', rat: 'LTE' },
		{ list: cainfo.lte_scc_info || [], prefix: 'lte_scc', rat: 'LTE' },
		{ list: cainfo.nr_pcc_info || [], prefix: 'nr_pcc', rat: 'NR' },
		{ list: cainfo.nr_scc_info || [], prefix: 'nr_scc', rat: 'NR' }
	];

	groups.forEach(function(group) {
		group.list.forEach(function(cell) {
			addBandwidth(total, cell, group.prefix, group.rat);
		});
	});

	return {
		dl: total.hasDl ? formatBandwidth(total.dl) : text(fallbackDl),
		ul: total.hasUl ? formatBandwidth(total.ul) : text(fallbackUl)
	};
}

function carrierRows(cainfo, meas, networkType) {
	cainfo = cainfo || {};
	meas = meas || {};

	var preferNr = String(networkType).indexOf('NR') >= 0;
	var order = preferNr ? [
		{ rat: 'NR', pcc: cainfo.nr_pcc_info || [], scc: cainfo.nr_scc_info || [], pfx: 'nr_pcc', sfx: 'nr_scc', mpcc: meas.nr_pcc_info || [], mscc: meas.nr_scc_info || [] },
		{ rat: 'LTE', pcc: cainfo.lte_pcc_info || [], scc: cainfo.lte_scc_info || [], pfx: 'lte_pcc', sfx: 'lte_scc', mpcc: meas.lte_pcc_info || [], mscc: meas.lte_scc_info || [] }
	] : [
		{ rat: 'LTE', pcc: cainfo.lte_pcc_info || [], scc: cainfo.lte_scc_info || [], pfx: 'lte_pcc', sfx: 'lte_scc', mpcc: meas.lte_pcc_info || [], mscc: meas.lte_scc_info || [] },
		{ rat: 'NR', pcc: cainfo.nr_pcc_info || [], scc: cainfo.nr_scc_info || [], pfx: 'nr_pcc', sfx: 'nr_scc', mpcc: meas.nr_pcc_info || [], mscc: meas.nr_scc_info || [] }
	];
	var rows = [];

	order.forEach(function(group) {
		group.pcc.forEach(function(cell, index) {
			rows.push({
				rat: group.rat,
				role: 'PCC (主载波)',
				status: '主载波',
				prefix: group.pfx,
				cell: cell || {},
				meas: group.mpcc[index] || {}
			});
		});

		group.scc.forEach(function(cell, index) {
			rows.push({
				rat: group.rat,
				role: 'SCC' + (index + 1) + ' (辅载波' + (index + 1) + ')',
				status: '辅载波',
				prefix: group.sfx,
				cell: cell || {},
				meas: group.mscc[index] || {}
			});
		});
	});

	return rows;
}

function modulationText(value) {
	if (isInvalid(value))
		return '-';

	var map = {
		'0': 'BPSK',
		'1': 'QPSK',
		'2': '16QAM',
		'3': '64QAM',
		'4': '256QAM'
	};
	var key = String(value);

	return map[key] || key;
}

function carrierModeLine(label, mimo, mcs, modulation) {
	return label + ': MIMO ' + text(mimo) +
		' | MCS ' + text(mcs) +
		' | ' + modulationText(modulation);
}

function carrierBandwidthText(row, direction, fallback) {
	var cell = row.cell || {};
	var raw = caField(cell, row.prefix, direction + '_bandwidth');

	if (direction == 'ul' && !caUlConfigured(cell, row.prefix))
		return '-';

	if (!isInvalid(raw))
		return caBandwidthText(row.rat, raw);

	return bandwidthText(fallback);
}

function findMatchingField(obj, pattern) {
	obj = obj || {};

	for (var key in obj)
		if (pattern.test(key) && !isInvalid(obj[key]))
			return obj[key];

	return '-';
}

function carrierBandBadgeText(rat, band) {
	var name = bandName(rat, band);
	var digits = String(name).replace(/\D/g, '');

	return 'Band ' + (digits || text(name));
}

function carrierActiveText(cell, prefix) {
	var raw = pick(
		caField(cell, prefix, 'active'),
		caField(cell, prefix, 'activated'),
		caField(cell, prefix, 'activation'),
		caField(cell, prefix, 'configured'),
		caField(cell, prefix, 'state'),
		caField(cell, prefix, 'status')
	);
	var value = String(raw || '').trim().toLowerCase();

	if (value === '-' || value === '')
		return '激活';
	if (value === '0' || value === 'false' || value === 'inactive' ||
		value === 'deactive' || value === 'deactivated' || value === 'disabled' ||
		value.indexOf('未') >= 0)
		return '未激活';

	return '激活';
}

function carrierCardData(row, fallback) {
	fallback = fallback || {};

	var cell = row.cell || {};
	var measCell = row.meas || {};
	var prefix = row.prefix;
	var rat = row.rat || fallback.rat;
	var band = pick(caField(cell, prefix, 'band'), fallback.band);
	var pci = pick(caField(cell, prefix, 'pci'), fallback.pci);
	var arfcn = pick(caField(cell, prefix, 'arfcn'), fallback.arfcn);
	var dlBw = carrierBandwidthText(row, 'dl', fallback.dlBw);
	var ulBw = carrierBandwidthText(row, 'ul', fallback.ulBw);
	var hasUl = caUlConfigured(cell, prefix);
	var dlMimo = caField(cell, prefix, 'dl_mimo');
	var ulMimo = hasUl ? caField(cell, prefix, 'ul_mimo') : '-';
	var dlMcs = caField(cell, prefix, 'dl_mcs');
	var ulMcs = hasUl ? caField(cell, prefix, 'ul_mcs') : '-';
	var dlMod = modulationText(caField(cell, prefix, 'dl_modulation'));
	var ulMod = hasUl ? modulationText(caField(cell, prefix, 'ul_modulation')) : '-';
	var dlRb = caField(cell, prefix, 'dl_rb');
	var ulRb = hasUl ? caField(cell, prefix, 'ul_rb') : '-';
	var pusch = hasUl ? pick(caField(cell, prefix, 'pusch_tx_pwr'), fallback.pusch) : '-';
	var pucch = hasUl ? caField(cell, prefix, 'pucch_tx_pwr') : '-';
	var ssbRsrp = pickSignal('rsrp', measCell.ssb_rsrp_avg, fallback.ssbRsrp, fallback.rsrp);
	var ssbSnr = pickSignal('sinr', measCell.ssb_snr_avg, measCell.trs_snr_avg, fallback.ssbSnr, fallback.sinr);
	var rsrp = pickSignal('rsrp', fallback.rsrp, measCell.serv_rsrp, measCell.trs_rsrp_avg, ssbRsrp);
	var rsrq = pickSignal('rsrq', measCell.serv_rsrq, measCell.rsrq, fallback.rsrq);
	var sinr = pickSignal('sinr', fallback.sinr, ssbSnr, measCell.serv_snr, measCell.snr);
	var rssi = pickSignal('rssi', measCell.serv_rssi, fallback.rssi);
	var pathLoss = pick(measCell.path_loss, fallback.pathLoss);
	var rank = pick(measCell.rank_indicator, caField(cell, prefix, 'rank_indicator'), fallback.rank);
	var isPcc = String(row.role || '').indexOf('PCC') >= 0 || String(prefix || '').indexOf('pcc') >= 0;
	var cqi = pick(
		caField(cell, prefix, 'cqi'),
		caField(cell, prefix, 'dl_cqi'),
		measCell.cqi,
		measCell.dl_cqi,
		measCell.wideband_cqi,
		findMatchingField(cell, /cqi/i),
		findMatchingField(measCell, /cqi/i),
		isPcc ? fallback.cqi : '-'
	);

	return {
		id: String(prefix || rat || 'carrier') + '-' + text(arfcn) + '-' + text(pci) + '-' + String(row.role || ''),
		rat: rat,
		role: row.role,
		status: row.status,
		activeText: carrierActiveText(cell, prefix),
		band: bandName(rat, band),
		bandBadge: carrierBandBadgeText(rat, band),
		pci: text(pci),
		arfcn: text(arfcn),
		dlBw: dlBw,
		ulBw: ulBw,
		cqi: text(cqi),
		dlMimo: text(dlMimo),
		ulMimo: text(ulMimo),
		dlMcs: text(dlMcs),
		ulMcs: text(ulMcs),
		dlMod: dlMod,
		ulMod: ulMod,
		dlRb: text(dlRb),
		ulRb: text(ulRb),
		pusch: text(pusch),
		pucch: text(pucch),
		rsrp: text(rsrp),
		rsrq: text(rsrq),
		sinr: text(sinr),
		rssi: text(rssi),
		ssbRsrp: text(ssbRsrp),
		ssbSnr: text(ssbSnr),
		pathLoss: text(pathLoss),
		rank: rank == '-' ? '-' : 'Rank ' + rank,
		dlTput: formatCarrierTput(caField(cell, prefix, 'dl_tput')),
		ulTput: hasUl ? formatCarrierTput(caField(cell, prefix, 'ul_tput')) : '-'
	};
}

function carrierTableRow(row, fallback) {
	var item = carrierCardData(row, fallback || {});

	return h('tr', {}, [
		h('td', { 'class': item.status == '主载波' ? 'cmodem-link' : '' }, item.role),
		h('td', {}, badge(ratText(item.rat), 'green')),
		h('td', {}, h('b', {}, item.band)),
		h('td', {}, arrowLine(item.dlBw, item.ulBw)),
		h('td', {}, item.arfcn),
		h('td', {}, item.pci),
		h('td', {}, arrowLine(item.dlMimo, item.ulMimo)),
		h('td', {}, arrowLine(item.dlMod, item.ulMod)),
		h('td', { 'class': 'cmodem-blue' }, item.rsrp),
		h('td', { 'class': 'cmodem-green' }, item.rssi),
		h('td', { 'class': 'cmodem-orange' }, item.ssbRsrp),
		h('td', { 'class': 'cmodem-blue' }, item.ssbSnr),
		h('td', {}, arrowLine(item.dlRb, item.ulRb)),
		h('td', {}, arrowLine(item.dlMcs, item.ulMcs)),
		h('td', { 'class': 'cmodem-txpower' }, [h('div', {}, 'PUCCH: ' + item.pucch), h('div', {}, 'PUSCH: ' + item.pusch)]),
		h('td', {}, arrowLine(item.dlTput, item.ulTput)),
		h('td', { 'class': 'cmodem-orange' }, item.pathLoss),
		h('td', {}, badge(item.rank, 'green')),
		h('td', {}, item.status)
	]);
}

function carrierMetric(label, value, tone) {
	return h('div', { 'class': 'cmodem-carrier-metric ' + (tone || '') }, [
		h('span', {}, label),
		h('b', {}, text(value))
	]);
}

function carrierMetricGrid(items) {
	return h('div', { 'class': 'cmodem-carrier-metric-grid' }, items.map(function(item) {
		return carrierMetric(item[0], item[1], item[2]);
	}));
}

function carrierSignalRow(label, value, unit, type) {
	var tone = qualityClass(value, type);
	var width = meterPercent(value, type);

	return h('div', { 'class': 'cmodem-carrier-signal-row' }, [
		h('span', {}, label),
		h('div', { 'class': 'cmodem-carrier-signal-track' }, h('div', {
			'class': 'cmodem-carrier-signal-fill ' + tone,
			'style': 'width:' + Math.max(width, isInvalid(value) ? 0 : 2) + '%'
		}, '')),
		h('b', {}, formatUnit(value, unit))
	]);
}

function carrierSection(title, tone, body) {
	return h('div', { 'class': 'cmodem-carrier-section ' + (tone || '') }, [
		h('h4', {}, title),
		body
	]);
}

function carrierBandBadge(label) {
	return h('span', { 'class': 'cmodem-carrier-band' }, [
		h('span', { 'class': 'cmodem-carrier-bars' }, [
			h('i', { 'style': 'height:8px' }, ''),
			h('i', { 'style': 'height:12px' }, ''),
			h('i', { 'style': 'height:16px' }, ''),
			h('i', { 'style': 'height:20px' }, '')
		]),
		h('b', {}, text(label))
	]);
}

function toggleCarrier(card, arrow, id) {
	var open = card.classList.toggle('open');

	expandedCarriers[id] = open;
	arrow.textContent = open ? '▲' : '▼';
}

function carrierCard(row, fallback) {
	var item = carrierCardData(row, fallback || {});
	var open = expandedCarriers[item.id] ? ' open' : '';
	var card;
	var arrow;
	var header;

	arrow = h('button', {
		'class': 'cmodem-carrier-arrow',
		title: '展开/收起',
		click: function(ev) {
			if (ev)
				ev.stopPropagation();
			toggleCarrier(card, arrow, item.id);
		}
	}, expandedCarriers[item.id] ? '▲' : '▼');

	header = h('div', {
		'class': 'cmodem-carrier-card-head',
		click: function() {
			toggleCarrier(card, arrow, item.id);
		}
	}, [
		h('div', { 'class': 'cmodem-carrier-title' }, [
			h('div', { 'class': 'cmodem-carrier-title-main' }, [
				h('b', {}, item.role),
				h('em', {
					'class': 'cmodem-carrier-active ' + (item.activeText == '未激活' ? 'inactive' : 'active')
				}, item.activeText)
			]),
			h('span', {}, ratText(item.rat))
		]),
		carrierBandBadge(item.bandBadge),
		arrow
	]);

	card = h('div', { 'class': 'cmodem-carrier-card' + open }, [
		header,
		carrierMetricGrid([
			['PCI', item.pci],
			['ARFCN', item.arfcn],
			['带宽', item.dlBw, 'blue'],
			['CQI', item.cqi]
		]),
		h('div', { 'class': 'cmodem-carrier-details' }, [
			carrierSection('信号强度', '', h('div', { 'class': 'cmodem-carrier-signal-list' }, [
				carrierSignalRow('RSRP', item.rsrp, 'dBm', 'rsrp'),
				carrierSignalRow('SINR', item.sinr, 'dB', 'sinr'),
				carrierSignalRow('RSRQ', item.rsrq, 'dB', 'rsrq'),
				carrierSignalRow('RSSI', item.rssi, 'dBm', 'rssi')
			])),
			carrierSection('下行', 'down', carrierMetricGrid([
				['MIMO', item.dlMimo],
				['调制', item.dlMod],
				['RB', item.dlRb],
				['MCS', item.dlMcs],
				['速率', item.dlTput, 'blue']
			])),
			carrierSection('上行', 'up', carrierMetricGrid([
				['MIMO', item.ulMimo],
				['调制', item.ulMod],
				['RB', item.ulRb],
				['MCS', item.ulMcs],
				['速率', item.ulTput, 'orange'],
				['PUCCH', formatUnit(item.pucch, 'dBm')],
				['PUSCH', formatUnit(item.pusch, 'dBm')],
				['路损', item.pathLoss],
				['秩指示', item.rank]
			]))
		])
	]);

	return card;
}

function carrierCards(rows, fallback) {
	if (!rows.length)
		return h('div', { 'class': 'cmodem-empty cmodem-carrier-empty' }, '无数据');

	return h('div', { 'class': 'cmodem-carrier-cards' }, rows.map(function(row) {
		return carrierCard(row, fallback);
	}));
}

function pccCarrier(cainfo, networkType) {
	cainfo = cainfo || {};
	var preferNr = String(networkType).indexOf('NR') >= 0;
	var nr = first(cainfo.nr_pcc_info);
	var lte = first(cainfo.lte_pcc_info);

	if (preferNr && Object.keys(nr).length)
		return { rat: 'NR', prefix: 'nr_pcc', cell: nr };
	if (Object.keys(lte).length)
		return { rat: 'LTE', prefix: 'lte_pcc', cell: lte };
	if (Object.keys(nr).length)
		return { rat: 'NR', prefix: 'nr_pcc', cell: nr };

	return { rat: preferNr ? 'NR' : 'LTE', prefix: preferNr ? 'nr_pcc' : 'lte_pcc', cell: {} };
}

function signalSource(signal, networkType) {
	signal = signal || {};
	var preferNr = String(networkType).indexOf('NR') >= 0;
	var nr = first(signal.nr_info);
	var lte = first(signal.lte_info);

	if (preferNr && Object.keys(nr).length)
		return { rat: 'NR', main: nr, cc: first(nr.nr_cc_info) };
	if (Object.keys(lte).length)
		return { rat: 'LTE', main: lte, cc: first(signal.lte_cc_info) };
	if (Object.keys(nr).length)
		return { rat: 'NR', main: nr, cc: first(nr.nr_cc_info) };

	return { rat: preferNr ? 'NR' : 'LTE', main: {}, cc: {} };
}

function rxValue(obj, prefixes, index, type) {
	if (!Array.isArray(prefixes))
		prefixes = [prefixes];

	for (var i = 0; i < prefixes.length; i++) {
		var prefix = prefixes[i];
		var v = pick(obj[prefix + index], obj[prefix + '_rx' + index]);

		if (type ? !signalInvalid(v, type) : !isInvalid(v))
			return v;
	}

	return '-';
}

function rxLines(obj, prefixes, unit, type, fallback) {
	var out = [];
	var hasRx = false;

	for (var i = 0; i < 4; i++) {
		var v = rxValue(obj, prefixes, i, type);
		var valid = type ? !signalInvalid(v, type) : !isInvalid(v);

		if (valid)
			hasRx = true;
		else if (i === 0 && (type ? !signalInvalid(fallback, type) : !isInvalid(fallback)))
			v = fallback;
		else
			v = '-';

		out.push('RX' + i + ': ' + text(v) + (v !== '-' && unit ? ' ' + unit : ''));
	}

	if (hasRx || (type ? !signalInvalid(fallback, type) : !isInvalid(fallback)))
		return out.join('  |  ');

	return '-';
}

function rxRsrpValues(signal, networkType, fallback) {
	var src = signalSource(signal, networkType);
	var obj = src.cc || {};
	var prefixes = signalRat(networkType) == 'NR' ? ['trs_rsrp_rx', 'ssb_rsrp_rx', 'rsrp_rx'] : ['rsrp_rx', 'trs_rsrp_rx', 'ssb_rsrp_rx'];
	var out = [];

	for (var i = 0; i < 4; i++) {
		var v = rxValue(obj, prefixes, i, 'rsrp');
		if (v == '-' && i === 0 && !signalInvalid(fallback, 'rsrp'))
			v = fallback;
		out.push(v);
	}

	return out;
}

function rxRsrpCard(values) {
	return h('div', { 'class': 'cmodem-rx-rsrp-grid' }, values.map(function(value, index) {
		var cls = signalInvalid(value, 'rsrp') ? 'empty' : qualityClass(value, 'rsrp');
		return h('div', { 'class': 'cmodem-rx-rsrp-item ' + cls }, [
			h('span', {}, 'RX' + index),
			h('b', {}, value == '-' ? '-' : text(value) + ' dBm'),
			h('em', {}, signalInvalid(value, 'rsrp') ? '未知' : qualityText(value, 'rsrp'))
		]);
	}));
}

function signalPercent(rsrp) {
	var n = num(rsrp);
	if (n === null)
		return '-';
	return clamp(Math.round(((n + 120) / 50) * 100), 0, 100);
}

function qualityText(value, type) {
	var n = num(value);
	if (n === null)
		return '未知';

	if (type == 'csq') {
		if (n >= 20) return '极好';
		if (n >= 15) return '好';
		if (n >= 10) return '一般';
		return '差';
	}

	if (type == 'sinr') {
		if (n >= 18) return '极好';
		if (n >= 10) return '好';
		if (n >= 5) return '一般';
		return '差';
	}

	if (type == 'rsrq') {
		if (n >= -10) return '极好';
		if (n >= -15) return '好';
		if (n >= -20) return '一般';
		return '差';
	}

	if (type == 'rssi') {
		if (n >= -65) return '极好';
		if (n >= -80) return '好';
		if (n >= -95) return '一般';
		return '差';
	}

	if (type == 'rsrp') {
		if (n > -70) return '优秀';
		if (n >= -85) return '好';
		if (n >= -100) return '一般';
		return '差';
	}

	if (n >= -90) return '极好';
	if (n >= -105) return '好';
	if (n >= -115) return '一般';
	return '差';
}

function meterPercent(value, type) {
	var n = num(value);
	if (n === null)
		return 0;

	if (type == 'sinr')
		return clamp(Math.round((n / 30) * 100), 0, 100);
	if (type == 'rsrq')
		return clamp(Math.round(((n + 25) / 20) * 100), 0, 100);
	if (type == 'csq')
		return clamp(Math.round((n / 31) * 100), 0, 100);
	if (type == 'rssi')
		return clamp(Math.round(((n + 110) / 60) * 100), 0, 100);

	return signalPercent(n);
}

function meterClass(value, type) {
	return qualityClass(value, type);
}

function metricValue(value, unit, type) {
	if (isInvalid(value))
		return '-';

	var label = qualityText(value, type);
	return String(value) + (unit ? ' ' + unit : '') + ' | ' + label;
}

function signalNumber(value, type) {
	return signalInvalid(value, type) ? null : num(value);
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

function signalRat(networkType) {
	var s = String(networkType || '').toUpperCase();

	if (s.indexOf('NR') >= 0 || s.indexOf('5G') >= 0)
		return 'NR';
	if (s.indexOf('LTE') >= 0 || s.indexOf('4G') >= 0)
		return 'LTE';
	return 'LTE';
}

function signalHistoryColors(networkType) {
	if (signalRat(networkType) == 'NR')
		return { rsrp: '#168cff', sinr: '#7c3aed', fillRsrp: 'rgba(22,140,255,.025)', fillSinr: 'rgba(124,58,237,.025)' };

	return { rsrp: '#32a852', sinr: '#d946ef', fillRsrp: 'rgba(50,168,82,.025)', fillSinr: 'rgba(217,70,239,.025)' };
}

function signalRatText(networkType) {
	return signalRat(networkType) == 'NR' ? '5G' : '4G';
}

function chartY(value, min, max, top, height) {
	var n = Math.max(min, Math.min(max, value));
	return top + (max - n) / (max - min) * height;
}

function historyTime(item) {
	var t = Number(item && item.t);
	if (!isFinite(t))
		return null;
	if (t > 0 && t < 100000000000)
		t = t * 1000;
	return t;
}

function signalHistoryItems(data, now, windowMs) {
	var history = Array.isArray(data) ? data : (Array.isArray(data && data.history) ? data.history : []);

	return history.filter(function(item) {
		var t = historyTime(item);
		return t !== null && t > now - windowMs && t <= now + 60000 &&
			(signalNumber(item.rsrp, 'rsrp') !== null || signalNumber(item.sinr, 'sinr') !== null);
	});
}

function signalHistoryWindow(data) {
	var seconds = Number(data && data.window);
	if (isFinite(seconds) && seconds > 0)
		return seconds * 1000;
	return SIGNAL_HISTORY_WINDOW_MS;
}

function compactSignalHistory(history, minTime, maxTime, bucketMs) {
	var buckets = {};

	history.forEach(function(item) {
		var t = historyTime(item);
		if (t === null || t < minTime || t > maxTime)
			return;

		var key = Math.floor((t - minTime) / bucketMs);
		var bucket = buckets[key] || (buckets[key] = {
			t: 0,
			count: 0,
			rsrp: 0,
			rsrpCount: 0,
			sinr: 0,
			sinrCount: 0,
			rat: item.rat
		});
		var rsrp = signalNumber(item.rsrp, 'rsrp');
		var sinr = signalNumber(item.sinr, 'sinr');

		bucket.t += t;
		bucket.count++;
		bucket.rat = item.rat || bucket.rat;
		if (rsrp !== null) {
			bucket.rsrp += rsrp;
			bucket.rsrpCount++;
		}
		if (sinr !== null) {
			bucket.sinr += sinr;
			bucket.sinrCount++;
		}
	});

	return Object.keys(buckets).sort(function(a, b) {
		return Number(a) - Number(b);
	}).map(function(key) {
		var bucket = buckets[key];
		return {
			t: bucket.count ? Math.round(bucket.t / bucket.count) : minTime + Number(key) * bucketMs,
			rat: bucket.rat,
			rsrp: bucket.rsrpCount ? bucket.rsrp / bucket.rsrpCount : null,
			sinr: bucket.sinrCount ? bucket.sinr / bucket.sinrCount : null
		};
	});
}

function chartPoints(history, field, min, max, minTime, maxTime, left, top, width, height) {
	var points = [];

	history.forEach(function(item) {
		var value = signalNumber(item[field], field);
		var t = historyTime(item);

		if (value === null || t === null || t < minTime || t > maxTime)
			return;

		points.push({
			x: left + (t - minTime) / (maxTime - minTime) * width,
			y: chartY(value, min, max, top, height),
			value: value,
			rat: item.rat
		});
	});

	return points;
}

function macRateNumber(value) {
	var n = num(value);
	return n === null || n < 0 || isInvalid(value) ? null : n;
}

function macBytesRateNumber(value) {
	var n = macRateNumber(value);
	return n === null ? null : n * 8;
}

function macBpsRateNumber(value) {
	return macRateNumber(value);
}

function macApiRateNumber(info, field) {
	return info.mac_throughput_unit == 'B/s' ? macBytesRateNumber(info[field]) : macBpsRateNumber(info[field]);
}

function preferredMacRate() {
	var zero = null;
	var n;
	var i;

	for (i = 0; i < arguments.length; i++) {
		n = macRateNumber(arguments[i]);
		if (n === null)
			continue;
		if (n > 0)
			return n;
		if (zero === null)
			zero = n;
	}

	return zero;
}

function rememberMacRateHistory(data, down, up) {
	var now = Date.now();
	var minTime = now - MAC_RATE_HISTORY_WINDOW_MS;
	var dl = macRateNumber(down);
	var ul = macRateNumber(up);
	var history = Array.isArray(data._macRateHistory) ? data._macRateHistory : [];
	var last;

	history = history.filter(function(item) {
		return item && item.t >= minTime;
	});

	if (dl !== null || ul !== null) {
		last = history.length ? history[history.length - 1] : null;
		if (last && now - last.t < 1500) {
			last.dl = dl;
			last.ul = ul;
			last.t = now;
		}
		else {
			history.push({ t: now, dl: dl, ul: ul });
		}
	}

	data._macRateHistory = history.slice(-180);
	return data._macRateHistory;
}

function niceRateCeil(value) {
	var n = Math.max(1000, Number(value) || 0);
	var base = Math.pow(10, Math.floor(Math.log(n) / Math.LN10));
	var scaled = n / base;
	var nice = scaled <= 1 ? 1 : (scaled <= 2 ? 2 : (scaled <= 2.5 ? 2.5 : (scaled <= 5 ? 5 : 10)));

	return nice * base;
}

function compactMacRateHistory(history, minTime, maxTime, bucketMs) {
	var buckets = {};

	history.forEach(function(item) {
		var t = historyTime(item);
		var dl = macRateNumber(item.dl);
		var ul = macRateNumber(item.ul);
		var key;
		var bucket;

		if (t === null || t < minTime || t > maxTime || (dl === null && ul === null))
			return;

		key = Math.floor((t - minTime) / bucketMs);
		bucket = buckets[key] || (buckets[key] = {
			t: 0,
			count: 0,
			dl: 0,
			dlCount: 0,
			ul: 0,
			ulCount: 0
		});

		bucket.t += t;
		bucket.count++;
		if (dl !== null) {
			bucket.dl += dl;
			bucket.dlCount++;
		}
		if (ul !== null) {
			bucket.ul += ul;
			bucket.ulCount++;
		}
	});

	return Object.keys(buckets).sort(function(a, b) {
		return Number(a) - Number(b);
	}).map(function(key) {
		var bucket = buckets[key];

		return {
			t: bucket.count ? Math.round(bucket.t / bucket.count) : minTime + Number(key) * bucketMs,
			dl: bucket.dlCount ? bucket.dl / bucket.dlCount : null,
			ul: bucket.ulCount ? bucket.ul / bucket.ulCount : null
		};
	});
}

function macRateDurationLabel(duration) {
	var seconds = Math.max(1, Math.ceil(duration / 1000));

	if (seconds >= 600)
		return '10m前';
	if (seconds >= 60)
		return Math.ceil(seconds / 60) + 'm前';
	return seconds + 's前';
}

function macRateDisplayWindow(history, now) {
	var floor = now - MAC_RATE_HISTORY_WINDOW_MS;
	var first = null;
	var span;
	var pad;
	var minTime;

	history.forEach(function(item) {
		var t = historyTime(item);

		if (t === null || t < floor || t > now || (macRateNumber(item.dl) === null && macRateNumber(item.ul) === null))
			return;

		if (first === null || t < first)
			first = t;
	});

	if (first === null)
		return {
			minTime: floor,
			maxTime: now,
			windowMs: MAC_RATE_HISTORY_WINDOW_MS,
			startLabel: '10m前'
		};

	if (first <= floor + 1000)
		return {
			minTime: floor,
			maxTime: now,
			windowMs: MAC_RATE_HISTORY_WINDOW_MS,
			startLabel: '10m前'
		};

	span = Math.max(0, now - first);
	pad = Math.max(3000, Math.min(30000, Math.round(span * 0.08)));
	minTime = Math.max(floor, first - pad);

	if (now - minTime < 10000)
		minTime = Math.max(floor, now - 10000);

	return {
		minTime: minTime,
		maxTime: now,
		windowMs: now - minTime,
		startLabel: macRateDurationLabel(now - minTime)
	};
}

function macRateScaleMax(history, down, up, minTime, maxTime) {
	var values = [];
	var currentMax = Math.max(macRateNumber(down) || 0, macRateNumber(up) || 0);
	var median;
	var typical;
	var fullMax;
	var robustMax;

	function addValue(value) {
		value = macRateNumber(value);
		if (value !== null)
			values.push(value);
	}

	history.forEach(function(item) {
		var t = historyTime(item);

		if (t === null || t < minTime || t > maxTime)
			return;

		addValue(item.dl);
		addValue(item.ul);
	});

	addValue(down);
	addValue(up);

	if (!values.length)
		return niceRateCeil(1000);

	values.sort(function(a, b) {
		return a - b;
	});

	median = values[Math.floor((values.length - 1) * 0.5)];
	typical = values[Math.floor((values.length - 1) * 0.65)];
	fullMax = values[values.length - 1];
	robustMax = Math.max(currentMax * 2.2, median * 3.2, typical * 2.8, 1000);

	return niceRateCeil((fullMax > robustMax * 2 ? robustMax : fullMax) * 1.08);
}

function macRatePoints(history, field, maxRate, minTime, maxTime, left, top, width, height) {
	var points = [];

	history.forEach(function(item) {
		var value = macRateNumber(item[field]);
		var t = historyTime(item);

		if (value === null || t === null || t < minTime || t > maxTime)
			return;

		points.push({
			x: left + (t - minTime) / (maxTime - minTime) * width,
			y: chartY(value, 0, maxRate, top, height),
			value: value
		});
	});

	return points;
}

function macRateChart(history, down, up) {
	history = Array.isArray(history) ? history : [];

	var now = Date.now();
	var timeWindow = macRateDisplayWindow(history, now);
	var minTime = timeWindow.minTime;
	var maxTime = timeWindow.maxTime;
	var displayHistory = compactMacRateHistory(history, minTime, maxTime, Math.max(1000, Math.round(timeWindow.windowMs / 120)));
	var width = 760;
	var height = 178;
	var left = 64;
	var right = 18;
	var top = 16;
	var bottom = 28;
	var chartWidth = width - left - right;
	var chartHeight = height - top - bottom;
	var chartBottom = top + chartHeight;
	var maxRate = macRateScaleMax(displayHistory, down, up, minTime, maxTime);
	var grid = [];
	var dlPoints;
	var ulPoints;
	var tooltip = h('div', { 'class': 'cmodem-chart-tooltip cmodem-mac-tooltip' }, '');
	var hoverLine = svg('line', { x1: left, y1: top, x2: left, y2: chartBottom, 'class': 'cmodem-chart-hover-line', style: 'display:none' });
	var hoverDl = svg('circle', { r: '4.5', fill: '#168cff', stroke: '#fff', 'stroke-width': '2', style: 'display:none' });
	var hoverUl = svg('circle', { r: '4.5', fill: '#fa8c16', stroke: '#fff', 'stroke-width': '2', style: 'display:none' });
	var chartSvg;

	function hideTooltip() {
		tooltip.style.display = 'none';
		hoverLine.setAttribute('style', 'display:none');
		hoverDl.setAttribute('style', 'display:none');
		hoverUl.setAttribute('style', 'display:none');
	}

	function showTooltip(ev) {
		var rect;
		var wrapRect;
		var viewX;
		var targetTime;
		var nearest = null;
		var best = Infinity;
		var lineX;
		var dlValue;
		var ulValue;
		var leftPx;
		var topPx;

		if (!displayHistory.length)
			return hideTooltip();

		rect = chartSvg.getBoundingClientRect();
		viewX = (ev.clientX - rect.left) / rect.width * width;
		viewX = clamp(viewX, left, left + chartWidth);
		targetTime = minTime + (viewX - left) / chartWidth * (maxTime - minTime);

		displayHistory.forEach(function(item) {
			var t = historyTime(item);
			var diff = t === null ? Infinity : Math.abs(t - targetTime);

			if (diff < best) {
				best = diff;
				nearest = item;
			}
		});

		if (!nearest)
			return hideTooltip();

		targetTime = historyTime(nearest);
		lineX = left + (targetTime - minTime) / (maxTime - minTime) * chartWidth;
		dlValue = macRateNumber(nearest.dl);
		ulValue = macRateNumber(nearest.ul);

		hoverLine.setAttribute('x1', lineX.toFixed(1));
		hoverLine.setAttribute('x2', lineX.toFixed(1));
		hoverLine.setAttribute('style', '');

		if (dlValue !== null) {
			hoverDl.setAttribute('cx', lineX.toFixed(1));
			hoverDl.setAttribute('cy', chartY(dlValue, 0, maxRate, top, chartHeight).toFixed(1));
			hoverDl.setAttribute('style', '');
		}
		else {
			hoverDl.setAttribute('style', 'display:none');
		}

		if (ulValue !== null) {
			hoverUl.setAttribute('cx', lineX.toFixed(1));
			hoverUl.setAttribute('cy', chartY(ulValue, 0, maxRate, top, chartHeight).toFixed(1));
			hoverUl.setAttribute('style', '');
		}
		else {
			hoverUl.setAttribute('style', 'display:none');
		}

		tooltip.textContent = chartTimeText(targetTime) +
			'  下行 ' + formatRate(dlValue) +
			'  上行 ' + formatRate(ulValue);
		tooltip.style.display = 'block';

		wrapRect = tooltip.parentNode.getBoundingClientRect();
		leftPx = ev.clientX - wrapRect.left + 12;
		topPx = ev.clientY - wrapRect.top - 42;

		if (leftPx > wrapRect.width - tooltip.offsetWidth - 8)
			leftPx = ev.clientX - wrapRect.left - tooltip.offsetWidth - 12;
		if (topPx < 6)
			topPx = ev.clientY - wrapRect.top + 14;

		tooltip.style.left = Math.max(6, leftPx) + 'px';
		tooltip.style.top = Math.max(6, topPx) + 'px';
	}

	dlPoints = macRatePoints(displayHistory, 'dl', maxRate, minTime, maxTime, left, top, chartWidth, chartHeight);
	ulPoints = macRatePoints(displayHistory, 'ul', maxRate, minTime, maxTime, left, top, chartWidth, chartHeight);

	for (var i = 0; i <= 4; i++) {
		var y = top + chartHeight * i / 4;
		grid.push(svg('line', { x1: left, y1: y.toFixed(1), x2: left + chartWidth, y2: y.toFixed(1), 'class': 'cmodem-chart-grid' }));
	}

	for (var j = 0; j <= 5; j++) {
		var x = left + chartWidth * j / 5;
		grid.push(svg('line', { x1: x.toFixed(1), y1: top, x2: x.toFixed(1), y2: chartBottom, 'class': 'cmodem-chart-grid vertical' }));
	}

	chartSvg = svg('svg', {
		'class': 'cmodem-mac-chart-svg',
		viewBox: '0 0 ' + width + ' ' + height,
		preserveAspectRatio: 'none',
		role: 'img'
	}, [
		svg('rect', { x: left, y: top, width: chartWidth, height: chartHeight, rx: '8', fill: '#fbfcfe' }),
		grid,
		dlPoints.length > 1 ? svg('polygon', { points: areaString(dlPoints, chartBottom), fill: '#168cff', 'fill-opacity': '0.10' }) : null,
		ulPoints.length > 1 ? svg('polygon', { points: areaString(ulPoints, chartBottom), fill: '#fa8c16', 'fill-opacity': '0.08' }) : null,
		dlPoints.length > 1 ? svg('polyline', { points: pointString(dlPoints), fill: 'none', stroke: '#168cff', 'stroke-width': '2.15', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) : null,
		ulPoints.length > 1 ? svg('polyline', { points: pointString(ulPoints), fill: 'none', stroke: '#fa8c16', 'stroke-width': '2.15', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) : null,
		hoverLine,
		hoverDl,
		hoverUl,
		chartDot(dlPoints, '#168cff'),
		chartDot(ulPoints, '#fa8c16')
	]);

	chartSvg.addEventListener('mousemove', showTooltip);
	chartSvg.addEventListener('mouseleave', hideTooltip);

	return h('div', { 'class': 'cmodem-mac-chart-wrap' }, [
		chartSvg,
		h('span', { 'class': 'cmodem-mac-axis-label top' }, formatRate(maxRate)),
		h('span', { 'class': 'cmodem-mac-axis-label mid' }, formatRate(maxRate / 2)),
		h('span', { 'class': 'cmodem-mac-axis-label zero' }, '0'),
		h('span', { 'class': 'cmodem-mac-time-label start' }, timeWindow.startLabel),
		h('span', { 'class': 'cmodem-mac-time-label end' }, '现在'),
		tooltip,
		!dlPoints.length && !ulPoints.length ? h('div', { 'class': 'cmodem-mac-chart-empty' }, '暂无速率数据') : null
	]);
}

function pointString(points) {
	return points.map(function(point) {
		return point.x.toFixed(1) + ',' + point.y.toFixed(1);
	}).join(' ');
}

function areaString(points, bottom) {
	if (!points.length)
		return '';

	return pointString(points) + ' ' +
		points[points.length - 1].x.toFixed(1) + ',' + bottom.toFixed(1) + ' ' +
		points[0].x.toFixed(1) + ',' + bottom.toFixed(1);
}

function chartDot(points, color) {
	if (!points.length)
		return null;

	var point = points[points.length - 1];
	return svg('circle', {
		cx: point.x.toFixed(1),
		cy: point.y.toFixed(1),
		r: '4',
		fill: color,
		stroke: '#fff',
		'stroke-width': '2'
	});
}

function signalPointColors(point, fallbackNetworkType) {
	return signalHistoryColors(point && point.rat ? point.rat : fallbackNetworkType);
}

function signalChartSegments(points, fallbackNetworkType) {
	var segments = [];
	var current = [];
	var lastRat = null;

	points.forEach(function(point) {
		var rat = signalRat(point && point.rat ? point.rat : fallbackNetworkType);

		if (current.length && rat != lastRat) {
			segments.push({ rat: lastRat, points: current });
			current = [current[current.length - 1], point];
		}
		else {
			current.push(point);
		}

		lastRat = rat;
	});

	if (current.length)
		segments.push({ rat: lastRat, points: current });

	return segments;
}

function signalSegmentAreas(points, field, bottom, fallbackNetworkType) {
	var fillKey = field == 'rsrp' ? 'fillRsrp' : 'fillSinr';

	return signalChartSegments(points, fallbackNetworkType).map(function(segment) {
		var colors = signalHistoryColors(segment.rat || fallbackNetworkType);

		return segment.points.length > 1 ? svg('polygon', {
			points: areaString(segment.points, bottom),
			fill: colors[fillKey]
		}) : null;
	});
}

function signalSegmentLines(points, field, fallbackNetworkType) {
	return signalChartSegments(points, fallbackNetworkType).map(function(segment) {
		var colors = signalHistoryColors(segment.rat || fallbackNetworkType);

		return segment.points.length > 1 ? svg('polyline', {
			points: pointString(segment.points),
			fill: 'none',
			stroke: colors[field],
			'stroke-width': '2.1',
			'stroke-linecap': 'round',
			'stroke-linejoin': 'round'
		}) : null;
	});
}

function signalChartDot(points, field, fallbackNetworkType) {
	if (!points.length)
		return null;

	var point = points[points.length - 1];
	var colors = signalPointColors(point, fallbackNetworkType);

	return svg('circle', {
		cx: point.x.toFixed(1),
		cy: point.y.toFixed(1),
		r: '4',
		fill: colors[field],
		stroke: '#fff',
		'stroke-width': '2'
	});
}

function signalColorDot(color) {
	return h('span', {
		'class': 'cmodem-chart-color-dot',
		'style': 'background:' + color
	});
}

function signalRatColorKey(networkType) {
	var colors = signalHistoryColors(networkType);

	return h('span', { 'class': 'cmodem-chart-rat-key' }, [
		h('span', { 'class': 'cmodem-chart-rat-label' }, signalRatText(networkType)),
		signalColorDot(colors.rsrp),
		h('span', { 'class': 'cmodem-chart-rat-sep' }, '/'),
		signalColorDot(colors.sinr)
	]);
}

function valueText(value, unit) {
	return isInvalid(value) ? '-' : text(value) + ' ' + unit;
}

function chartValueText(value, unit) {
	var n = num(value);
	var s;

	if (n === null)
		return '-';

	s = Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1);
	return s + ' ' + unit;
}

function chartTimeText(t) {
	var d = new Date(t);
	var h = d.getHours();
	var m = d.getMinutes();

	return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}

function signalHistoryChart(historyData, networkType, rsrp, sinr) {
	var colors = signalHistoryColors(networkType);
	var now = Date.now();
	var windowMs = signalHistoryWindow(historyData);
	var history = signalHistoryItems(historyData, now, windowMs);
	var minTime = now - windowMs;
	var displayHistory = compactSignalHistory(history, minTime, now, Math.max(300000, Math.round(windowMs / 96)));
	var width = 760;
	var height = 260;
	var left = 52;
	var right = 32;
	var top = 18;
	var bottom = 36;
	var chartWidth = width - left - right;
	var chartHeight = height - top - bottom;
	var chartBottom = top + chartHeight;
	var rsrpPoints = chartPoints(displayHistory, 'rsrp', -120, -60, minTime, now, left, top, chartWidth, chartHeight);
	var sinrPoints = chartPoints(displayHistory, 'sinr', -10, 30, minTime, now, left, top, chartWidth, chartHeight);
	var grid = [];
	var axis = [];
	var tooltip = h('div', { 'class': 'cmodem-chart-tooltip' }, '');
	var hoverLine = svg('line', { x1: left, y1: top, x2: left, y2: chartBottom, 'class': 'cmodem-chart-hover-line', style: 'display:none' });
	var hoverRsrp = svg('circle', { r: '4.5', fill: colors.rsrp, stroke: '#fff', 'stroke-width': '2', style: 'display:none' });
	var hoverSinr = svg('circle', { r: '4.5', fill: colors.sinr, stroke: '#fff', 'stroke-width': '2', style: 'display:none' });
	var chartSvg;

	function hideTooltip() {
		tooltip.style.display = 'none';
		hoverLine.setAttribute('style', 'display:none');
		hoverRsrp.setAttribute('style', 'display:none');
		hoverSinr.setAttribute('style', 'display:none');
	}

	function showTooltip(ev) {
		var rect;
		var wrapRect;
		var viewX;
		var targetTime;
		var nearest = null;
		var best = Infinity;
		var rsrpValue;
		var sinrValue;
		var lineX;
		var leftPx;
		var topPx;
		var hoverColors;

		if (!displayHistory.length)
			return hideTooltip();

		rect = chartSvg.getBoundingClientRect();
		viewX = (ev.clientX - rect.left) / rect.width * width;
		viewX = clamp(viewX, left, left + chartWidth);
		targetTime = minTime + (viewX - left) / chartWidth * (now - minTime);

		displayHistory.forEach(function(item) {
			var t = historyTime(item);
			var diff = t === null ? Infinity : Math.abs(t - targetTime);

			if (diff < best) {
				best = diff;
				nearest = item;
			}
		});

		if (!nearest)
			return hideTooltip();

		targetTime = historyTime(nearest);
		lineX = left + (targetTime - minTime) / (now - minTime) * chartWidth;
		rsrpValue = signalNumber(nearest.rsrp, 'rsrp');
		sinrValue = signalNumber(nearest.sinr, 'sinr');
		hoverColors = signalHistoryColors(nearest.rat || networkType);

		hoverLine.setAttribute('x1', lineX.toFixed(1));
		hoverLine.setAttribute('x2', lineX.toFixed(1));
		hoverLine.setAttribute('style', '');

		if (rsrpValue !== null) {
			hoverRsrp.setAttribute('cx', lineX.toFixed(1));
			hoverRsrp.setAttribute('cy', chartY(rsrpValue, -120, -60, top, chartHeight).toFixed(1));
			hoverRsrp.setAttribute('fill', hoverColors.rsrp);
			hoverRsrp.setAttribute('style', '');
		}
		else {
			hoverRsrp.setAttribute('style', 'display:none');
		}

		if (sinrValue !== null) {
			hoverSinr.setAttribute('cx', lineX.toFixed(1));
			hoverSinr.setAttribute('cy', chartY(sinrValue, -10, 30, top, chartHeight).toFixed(1));
			hoverSinr.setAttribute('fill', hoverColors.sinr);
			hoverSinr.setAttribute('style', '');
		}
		else {
			hoverSinr.setAttribute('style', 'display:none');
		}

		tooltip.textContent = '目标 ' + chartTimeText(targetTime) + ' ' + signalRatText(nearest.rat || networkType) +
			'  RSRP ' + chartValueText(rsrpValue, 'dBm') +
			'  SINR ' + chartValueText(sinrValue, 'dB');
		tooltip.style.display = 'block';

		wrapRect = tooltip.parentNode.getBoundingClientRect();
		leftPx = ev.clientX - wrapRect.left + 12;
		topPx = ev.clientY - wrapRect.top - 42;

		if (leftPx > wrapRect.width - tooltip.offsetWidth - 8)
			leftPx = ev.clientX - wrapRect.left - tooltip.offsetWidth - 12;
		if (topPx < 6)
			topPx = ev.clientY - wrapRect.top + 14;

		tooltip.style.left = Math.max(6, leftPx) + 'px';
		tooltip.style.top = Math.max(6, topPx) + 'px';
	}

	for (var i = 0; i <= 8; i++) {
		var y = top + chartHeight * i / 8;
		grid.push(svg('line', { x1: left, y1: y.toFixed(1), x2: left + chartWidth, y2: y.toFixed(1), 'class': 'cmodem-chart-grid' }));
	}

	for (var j = 0; j <= 12; j++) {
		var x = left + chartWidth * j / 12;
		grid.push(svg('line', { x1: x.toFixed(1), y1: top, x2: x.toFixed(1), y2: chartBottom, 'class': 'cmodem-chart-grid vertical' }));
	}

	[-60, -70, -80, -90, -100, -110, -120].forEach(function(tick) {
		axis.push(svg('text', { x: String(left - 10), y: (chartY(tick, -120, -60, top, chartHeight) + 4).toFixed(1), 'class': 'cmodem-chart-axis', 'text-anchor': 'end' }, String(tick)));
	});
	[30, 20, 10, 0, -10].forEach(function(tick) {
		axis.push(svg('text', { x: String(left + chartWidth + 10), y: (chartY(tick, -10, 30, top, chartHeight) + 4).toFixed(1), 'class': 'cmodem-chart-axis right' }, String(tick)));
	});
	for (var k = 0; k <= 12; k += 2) {
		var hours = Math.max(0, Math.round(windowMs / 3600000 - (windowMs / 3600000) * k / 12));
		var label = k == 12 ? '现在' : (k == 0 ? hours + 'h前' : hours + 'h');
		axis.push(svg('text', { x: (left + chartWidth * k / 12).toFixed(1), y: height - 10, 'class': 'cmodem-chart-time', 'text-anchor': 'middle' }, label));
	}

	chartSvg = svg('svg', { 'class': 'cmodem-chart-svg', viewBox: '0 0 ' + width + ' ' + height, preserveAspectRatio: 'none', role: 'img' }, [
		svg('rect', { x: left, y: top, width: chartWidth, height: chartHeight, rx: '8', fill: '#fbfcfe' }),
		grid,
		axis,
		signalSegmentAreas(rsrpPoints, 'rsrp', chartBottom, networkType),
		signalSegmentAreas(sinrPoints, 'sinr', chartBottom, networkType),
		signalSegmentLines(rsrpPoints, 'rsrp', networkType),
		signalSegmentLines(sinrPoints, 'sinr', networkType),
		hoverLine,
		hoverRsrp,
		hoverSinr,
		signalChartDot(rsrpPoints, 'rsrp', networkType),
		signalChartDot(sinrPoints, 'sinr', networkType),
		!rsrpPoints.length && !sinrPoints.length ? svg('text', { x: String(left + chartWidth / 2 - 40), y: String(top + chartHeight / 2), 'class': 'cmodem-chart-empty' }, '暂无采样数据') : null
	]);

	chartSvg.addEventListener('mousemove', showTooltip);
	chartSvg.addEventListener('mouseleave', hideTooltip);

	return h('div', { 'class': 'cmodem-signal-history' }, [
		h('div', { 'class': 'cmodem-chart-legend' }, [
			h('span', { 'class': 'cmodem-chart-pill', 'style': 'border-color:' + colors.rsrp + ';color:' + colors.rsrp }, 'RSRP ' + valueText(rsrp, 'dBm')),
			h('span', { 'class': 'cmodem-chart-pill', 'style': 'border-color:' + colors.sinr + ';color:' + colors.sinr }, 'SINR ' + valueText(sinr, 'dB')),
			signalRatColorKey('NR'),
			signalRatColorKey('LTE')
		]),
		h('div', { 'class': 'cmodem-chart-wrap' }, [
			chartSvg,
			tooltip
		])
	]);
}

function cellRows(cellinfo) {
	cellinfo = cellinfo || {};
	var serv = servingCell(cellinfo);
	var groups = [
		{ rat: 'NR-SA', cells: cellinfo.sa_info || [] },
		{ rat: 'NR-NSA', cells: cellinfo.nsa_nr_info || [] },
		{ rat: 'LTE-NSA', cells: cellinfo.nsa_lte_info || [] },
		{ rat: 'LTE', cells: cellinfo.lte_info || [] },
		{ rat: 'UMTS', cells: cellinfo.umts_info || [] },
		{ rat: 'GSM', cells: cellinfo.gsm_info || [] }
	];
	var rows = [];

	groups.forEach(function(group) {
		group.cells.forEach(function(cell, index) {
			var isServing = group.rat == serv.rat && index === 0;
			var freq = cellFrequency(cell);
			var pci = pick(cell.pci, cell.psc, cell.bsic);
			var rsrp = pickSignal('rsrp', cell.rsrp, cell.serv_rsrp, cell.ssb_rsrp_avg);
			var rsrq = pickSignal('rsrq', cell.rsrq, cell.serv_rsrq);
			var sinr = pickSignal('sinr', cell.sinr, cell.snr, cell.serv_snr, cell.ssb_snr_avg);

			if (isServing)
				return;

			if (freq == '-' && pci == '-' && rsrp == '-')
				return;

			rows.push({
				role: '邻区 ' + (rows.length + 1),
				rat: group.rat,
				pci: pci,
				arfcn: freq,
				rsrp: rsrp,
				rsrq: rsrq,
				sinr: sinr
			});
		});
	});

	return rows;
}

function formatKbpsWithRaw(v) {
	if (isInvalid(v))
		return '-';
	return formatKbps(v) + ' (' + String(v).replace(/\s+$/g, '') + (/kbps/i.test(String(v)) ? '' : ' Kbps') + ')';
}

function cleanAtValue(v) {
	if (isInvalid(v))
		return '-';

	return String(v).replace(/^\s*\+[^:]+:\s*/g, '').trim();
}

function hasAddress(v) {
	if (isInvalid(v))
		return false;

	var s = String(v).trim().toLowerCase();
	return s !== '0.0.0.0' && s !== '::' && s !== '::/0' && s !== 'none' && s !== 'unknown';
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
	var children = headers.map(function(head) {
		return h('div', { 'class': 'cmodem-th' }, head);
	});

	if (rows.length) {
		rows.forEach(function(row) {
			tableCells(row).forEach(function(cell) {
				if (cell && cell.nodeType && String(cell.tagName).toLowerCase() == 'td')
					children.push(h('div', { 'class': 'cmodem-td ' + (cell.className || '') }, Array.prototype.slice.call(cell.childNodes)));
				else
					children.push(h('div', { 'class': 'cmodem-td' }, cell));
			});
		});
	}
	else {
		children.push(h('div', { 'class': 'cmodem-td cmodem-empty', 'style': 'grid-column:1 / span ' + cols }, '无数据'));
	}

	return h('div', { 'class': 'cmodem-table-scroll' },
		h('div', {
			'class': 'cmodem-data-table',
			'style': 'grid-template-columns:repeat(' + cols + ', minmax(108px, 1fr));min-width:' + Math.max(cols * 108, 780) + 'px'
		}, children));
}

function badge(textValue, tone) {
	return h('span', { 'class': 'cmodem-badge ' + (tone || 'blue') }, text(textValue));
}

function panel(title, body, action) {
	return h('div', { 'class': 'cmodem-panel' }, [
		h('div', { 'class': 'cmodem-panel-head' }, [
			h('h3', {}, title),
			action || null
		]),
		body
	]);
}

function signalBars(percent, tone) {
	var bars = [];
	tone = tone || 'warn';
	for (var i = 0; i < 4; i++)
		bars.push(h('span', {
			'class': (percent == '-' || percent >= (i + 1) * 20) ? 'active' : 'inactive',
			'style': 'height:' + (18 + i * 13) + 'px'
		}));
	return h('div', { 'class': 'cmodem-signal-bars ' + tone }, bars);
}

function signalMetric(label, value, unit, type, hint) {
	return h('div', { 'class': 'cmodem-signal-metric' }, [
		h('div', { 'class': 'cmodem-signal-num ' + qualityClass(value, type) }, formatUnit(value, unit)),
		h('div', { 'class': 'cmodem-signal-label' }, label),
		h('div', { 'class': 'cmodem-signal-hint' }, hint)
	]);
}

function signalBarRow(label, value, unit, type) {
	var tone = qualityClass(value, type);
	var width = meterPercent(value, type);

	return h('div', { 'class': 'cmodem-signal-bar-row' }, [
		h('div', { 'class': 'cmodem-signal-bar-name' }, label),
		h('div', { 'class': 'cmodem-signal-bar-track' }, h('div', {
			'class': 'cmodem-signal-bar-fill ' + tone,
			'style': 'width:' + (width || 3) + '%'
		})),
		h('div', { 'class': 'cmodem-signal-bar-value' }, formatUnit(value, unit))
	]);
}

function signalBoard(percent, rsrp, sinr, rsrq, rssi, networkType, operator, plmn, registered, dialed, onlineDevices) {
	var signalTone = qualityClass(rsrp, 'rsrp');
	var regTone = registered ? 'good' : 'bad';
	var dialTone = dialed ? 'good' : 'bad';
	var onlineCount = num(onlineDevices);
	var clientText = dialed ? '已连接' : '未连接';
	var clientTone = dialTone;
	var clientCountText = onlineCount !== null && onlineCount >= 0 ? ('在线设备 ' + Math.round(onlineCount)) : '';
	var clientCountTone = onlineCount !== null && onlineCount > 0 ? 'good' : 'muted';
	var regText = registered ? 'SIM已注册' : 'SIM未注册';
	var operatorVisible = !isInvalid(plmn);
	var opTone = operatorVisible ? operatorTone(plmn) : 'unknown';

	return panel('状态预览', h('div', { 'class': 'cmodem-status-board' }, [
		h('div', { 'class': 'cmodem-status-scene' }, [
			h('div', { 'class': 'cmodem-status-row' }, [
				h('div', { 'class': 'cmodem-access-node' }, [
					operatorVisible ? h('div', { 'class': 'cmodem-operator-brand ' + opTone }, [
						operatorLogo(plmn),
						h('b', {}, text(operator))
					]) : null,
					h('div', { 'class': 'cmodem-net-pill' }, ratDisplayName(networkType)),
					h('div', { 'class': 'cmodem-tower' }, signalBarsIcon(percent, signalTone)),
					h('div', { 'class': 'cmodem-access-quality cmodem-quality-text ' + signalTone }, qualityText(rsrp, 'rsrp'))
				]),
				h('div', { 'class': 'cmodem-link-line ' + regTone }),
				h('div', { 'class': 'cmodem-router-stack' }, [
					h('div', { 'class': 'cmodem-router-icon' }, svgIcon('router', regTone)),
					h('div', { 'class': 'cmodem-status-foot' }, [
						h('div', { 'class': 'cmodem-sim-icon' }, svgIcon('sim', regTone)),
						h('div', { 'class': 'cmodem-register-text ' + regTone }, regText)
					])
				]),
				h('div', { 'class': 'cmodem-link-line ' + clientTone }),
				h('div', { 'class': 'cmodem-client-stack' }, [
					clientCountText ? h('div', { 'class': 'cmodem-client-count ' + clientCountTone }, clientCountText) : '',
					h('div', { 'class': 'cmodem-client-icon' }, svgIcon('client', clientTone)),
					h('div', { 'class': 'cmodem-client-text ' + clientTone }, clientText)
				])
			])
		]),
		h('div', { 'class': 'cmodem-signal-summary' }, [
			h('div', { 'class': 'cmodem-signal-summary-head' }, [
				h('div', {}, '信号信息'),
				h('span', { 'class': 'cmodem-quality-text ' + signalTone }, qualityText(rsrp, 'rsrp'))
			]),
			signalBarRow('RSRP', rsrp, 'dBm', 'rsrp'),
			signalBarRow('SINR', sinr, 'dB', 'sinr'),
			signalBarRow('RSRQ', rsrq, 'dB', 'rsrq'),
			signalBarRow('RSSI', rssi, 'dBm', 'rssi')
		]),
	]));
}

function networkParamCard(pci, arfcn, plmn, tac, cid) {
	return panel('网络参数', h('div', { 'class': 'cmodem-param-grid' }, [
		h('div', {}, [h('span', {}, 'PCI:'), h('b', {}, text(pci))]),
		h('div', {}, [h('span', {}, '频点:'), h('b', {}, text(arfcn))]),
		h('div', {}, [h('span', {}, 'MCC-MNC:'), h('b', {}, mccMnc(plmn))]),
		h('div', {}, [h('span', {}, 'TAC:'), h('b', {}, text(tac))]),
		h('div', {}, [h('span', {}, '小区ID:'), h('b', {}, text(cid))])
	]));
}

function trafficOverviewCard(traffic, macDl, macUl, macHistory) {
	traffic = traffic || {};

	var totalRx = num(traffic.total_rx) || 0;
	var totalTx = num(traffic.total_tx) || 0;
	var total = totalRx + totalTx;
	var rxPct = total > 0 ? Math.round(totalRx / total * 100) : 50;
	var txPct = total > 0 ? 100 - rxPct : 50;

	return panel('总流量', h('div', { 'class': 'cmodem-traffic-overview' }, [
		h('div', { 'class': 'cmodem-traffic-layout' }, [
			h('div', { 'class': 'cmodem-traffic-donut-side' }, [
				h('div', {
					'class': 'cmodem-traffic-donut',
					'style': 'background:conic-gradient(#168cff 0 ' + rxPct + '%,#fa8c16 ' + rxPct + '% 100%)'
				}, h('div', { 'class': 'cmodem-traffic-donut-inner' }, [
					h('span', {}, '总量'),
					h('b', {}, formatBytes(total))
				])),
				h('div', { 'class': 'cmodem-traffic-ratio-grid' }, [
					h('div', {}, [
						h('span', {}, '下载占比'),
						h('b', { 'class': 'dl' }, rxPct + '%'),
						h('em', {}, formatBytes(totalRx))
					]),
					h('div', {}, [
						h('span', {}, '上传占比'),
						h('b', { 'class': 'ul' }, txPct + '%'),
						h('em', {}, formatBytes(totalTx))
					])
				])
			]),
			h('div', { 'class': 'cmodem-mac-rate-panel' }, [
				h('div', { 'class': 'cmodem-mac-rate-head' }, [
					h('b', {}, 'MAC空口速率'),
					h('div', { 'class': 'cmodem-mac-rate-values' }, [
						h('span', { 'class': 'dl' }, '下行 ' + formatRate(macDl)),
						h('span', { 'class': 'ul' }, '上行 ' + formatRate(macUl))
					])
				]),
				macRateChart(macHistory, macDl, macUl)
			])
		])
	]));
}

function arrowLine(down, up) {
	return h('div', { 'class': 'cmodem-dual' }, [
		h('span', {}, '↓ ' + text(down)),
		h('span', {}, '↑ ' + text(up))
	]);
}

function infoBox(title, tone, lines) {
	return h('div', { 'class': 'cmodem-info-box ' + (tone || '') }, [
		h('h4', {}, title),
		h('div', { 'class': 'cmodem-info-lines' }, lines)
	]);
}

function lineItem(label, value) {
	return h('div', {}, [
		h('span', {}, label),
		h('b', {}, text(value))
	]);
}

function rateGroup(title, down, up) {
	return h('div', { 'class': 'cmodem-rate-block' }, [
		h('h5', {}, title),
		h('div', {}, [h('span', {}, '下行:'), h('b', {}, text(down))]),
		h('div', {}, [h('span', {}, '上行:'), h('b', {}, text(up))])
	]);
}

function style() {
	return h('style', {}, [
		'.cmodem-page{max-width:none;margin:0;padding:10px;background:#f5f5f5;color:#2b2f36;box-sizing:border-box;font-size:14px}',
		'.cbi-page-actions{display:none!important}',
		'.cmodem-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 14px;padding:0 2px}',
		'.cmodem-title{font-size:15px;font-weight:900;color:#20242a}',
		'.cmodem-top-grid{display:grid;grid-template-columns:1fr;gap:14px;margin-bottom:14px}',
		'.cmodem-panel{background:#fff;border:1px solid #e5e7eb;border-radius:8px;box-shadow:0 2px 8px rgba(15,23,42,.04);overflow:hidden;margin-bottom:14px}',
		'.cmodem-panel-head{height:42px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;border-bottom:1px solid #edf0f2;background:#fff}',
		'.cmodem-panel-head h3{margin:0;font-size:14px;font-weight:900;color:#20242a}',
		'.cmodem-head-badges{display:flex;gap:10px;align-items:center}',
		'.cmodem-badge{display:inline-flex;align-items:center;justify-content:center;min-height:22px;padding:0 9px;border-radius:5px;font-size:12px;font-weight:900;border:1px solid #d6e7ff;color:#198cff;background:#f2f8ff}',
		'.cmodem-badge.green{border-color:#b7eba3;color:#52c41a;background:#f6ffed}.cmodem-badge.orange{border-color:#ffd591;color:#fa8c16;background:#fff7e6}.cmodem-badge.red{border-color:#ffa39e;color:#f5222d;background:#fff1f0}',
		'.cmodem-status-board{display:grid;grid-template-columns:minmax(0,1fr) 245px;gap:14px;min-height:205px;padding:22px 16px;background:linear-gradient(90deg,#fff 0%,#fff 72%,#fbfbfd 100%)}',
		'.cmodem-status-scene{position:relative;min-height:190px;display:grid;align-content:center;padding:8px 8px 8px;overflow:hidden}',
		'.cmodem-status-row{position:relative;z-index:1;display:grid;grid-template-columns:96px minmax(44px,.65fr) 110px minmax(42px,.65fr) 82px;align-items:center;gap:6px;margin-top:8px}',
		'.cmodem-access-node{position:relative;height:150px;align-self:center;display:grid;justify-items:center;text-align:center}.cmodem-access-node .cmodem-operator-brand{position:absolute;left:50%;top:0;transform:translateX(-50%);margin:0}.cmodem-access-node .cmodem-tower{position:absolute;left:50%;top:60%;transform:translate(-50%,-50%);width:72px}.cmodem-net-pill{position:absolute;left:50%;top:52px;transform:translateX(-50%);min-width:72px;padding:0;color:#3d7195;text-align:center;font-weight:900;font-size:14px}.cmodem-access-quality{position:absolute;left:50%;bottom:0;transform:translateX(-50%);text-align:center;font-size:14px;white-space:nowrap}',
		'.cmodem-tower,.cmodem-router-icon,.cmodem-client-icon{height:78px;position:relative;display:flex;align-items:center;justify-content:center}.cmodem-router-stack,.cmodem-client-stack{display:grid;justify-items:center;gap:4px}.cmodem-icon-svg{display:block;max-width:100%;height:auto}.cmodem-icon-svg.signal{width:64px}.cmodem-icon-svg.router{width:74px}.cmodem-icon-svg.client{width:76px}.cmodem-icon-svg.sim{width:30px}',
		'.cmodem-operator-brand{display:inline-flex;flex-direction:column;align-items:center;gap:2px;min-width:90px;justify-content:center;font-size:11px;font-weight:900;line-height:1.12;color:#30343b}.cmodem-operator-brand b{display:block;max-width:88px;text-align:center;white-space:normal;overflow-wrap:anywhere}.cmodem-operator-logo-img{width:28px;height:28px;display:block;object-fit:contain;flex:0 0 auto}.cmodem-operator-logo{display:inline-flex;width:24px;height:24px;border-radius:50%;align-items:center;justify-content:center;color:#fff;font-size:12px;font-weight:900;background:#8a9099}.cmodem-operator-brand.cmcc b{color:#007cba}.cmodem-operator-brand.cu b{color:#b40016}.cmodem-operator-brand.ct b{color:#0b4ea2}.cmodem-operator-brand.cbn b{color:#0c5d98}',
		'.cmodem-link-line{height:0;border-top:5px dashed #69ad6e;position:relative}.cmodem-link-line.good{border-color:#69ad6e}.cmodem-link-line.bad{border-color:#d94f43}',
		'.cmodem-link-line,.cmodem-router-stack,.cmodem-client-stack{transform:translateY(8px)}',
		'.cmodem-status-foot{position:relative;z-index:1;display:flex;align-items:center;justify-content:center;gap:8px}.cmodem-sim-icon{width:34px;height:34px;display:flex;align-items:center;justify-content:center}.cmodem-register-text,.cmodem-client-text{font-size:13px;font-weight:900;white-space:nowrap}.cmodem-client-count{min-height:16px;font-size:12px;font-weight:900;line-height:1;white-space:nowrap}.cmodem-register-text.good,.cmodem-client-text.good,.cmodem-client-count.good{color:#52c41a}.cmodem-register-text.bad,.cmodem-client-text.bad{color:#ff4d4f}.cmodem-client-count.muted{color:#8a9099}.cmodem-quality-chip{min-width:38px;border-radius:50%;padding:9px 7px;text-align:center;font-size:12px;font-weight:900;color:#fff}.cmodem-quality-chip.good{background:#52c41a}.cmodem-quality-chip.warn{background:#ffa800}.cmodem-quality-chip.bad{background:#ff4d4f}',
		'.cmodem-signal-summary{align-self:center;background:#fff;border-radius:18px;padding:18px 16px;box-shadow:0 8px 22px rgba(15,23,42,.08);border:1px solid #f0f2f5}.cmodem-signal-summary-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;font-size:16px;font-weight:900;color:#20242a}.cmodem-signal-summary-head .cmodem-quality-text{font-size:13px}',
		'.cmodem-signal-bar-row{display:grid;grid-template-columns:44px minmax(90px,1fr) 70px;gap:8px;align-items:center;margin:11px 0}.cmodem-signal-bar-name{font-size:12px;color:#8a9099}.cmodem-signal-bar-track{height:12px;border-radius:10px;background:#fff3df;overflow:hidden}.cmodem-signal-bar-fill{height:100%;border-radius:10px;background:#ffa800}.cmodem-signal-bar-fill.good{background:#52c41a}.cmodem-signal-bar-fill.warn{background:#ffa800}.cmodem-signal-bar-fill.bad{background:#ff4d4f}.cmodem-signal-bar-value{text-align:right;font-size:12px;font-weight:900;color:#30343b;white-space:nowrap}',
		'.cmodem-signal-board{display:grid;grid-template-columns:1.05fr repeat(3,1fr);align-items:center;min-height:155px;padding:26px 28px 20px;gap:18px}',
		'.cmodem-signal-quality{text-align:center}.cmodem-signal-bars{height:62px;display:flex;align-items:flex-end;justify-content:center;gap:7px;margin-bottom:10px}.cmodem-signal-bars span{display:block;width:12px;border-radius:3px 3px 0 0}.cmodem-signal-bars.good span.active{background:#52c41a}.cmodem-signal-bars.warn span.active{background:#ffa800}.cmodem-signal-bars.bad span.active{background:#ff4d4f}.cmodem-signal-bars.good span.inactive{background:#d9f7be}.cmodem-signal-bars.warn span.inactive{background:#ffe7b3}.cmodem-signal-bars.bad span.inactive{background:#ffd6d6}',
		'.cmodem-quality-text{font-size:18px;font-weight:900}.cmodem-quality-text.good,.cmodem-signal-num.good{color:#52c41a}.cmodem-quality-text.warn,.cmodem-signal-num.warn{color:#ffa800}.cmodem-quality-text.bad,.cmodem-signal-num.bad{color:#ff4d4f}',
		'.cmodem-signal-metric{text-align:center}.cmodem-signal-num{font-size:28px;font-weight:900;color:#ffa800;line-height:1.1}.cmodem-signal-label{font-size:13px;font-weight:900;margin-top:16px;color:#30343b}.cmodem-signal-hint{font-size:12px;color:#9097a1;margin-top:8px}',
		'.cmodem-param-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:18px 36px;padding:24px 20px 18px}.cmodem-param-grid div{display:grid;gap:5px}.cmodem-param-grid span{font-size:12px;color:#8a9099}.cmodem-param-grid b{font-size:15px;color:#20242a}',
		'.cmodem-traffic-overview{padding:16px;background:linear-gradient(135deg,#f8fcff 0%,#eef8f2 100%)}.cmodem-traffic-layout{display:grid;grid-template-columns:230px minmax(0,1fr);gap:16px;align-items:stretch}.cmodem-traffic-donut-side{display:grid;align-content:center;justify-items:center;gap:14px;min-width:0}.cmodem-traffic-donut{width:164px;aspect-ratio:1;border-radius:50%;display:grid;place-items:center;box-shadow:inset 0 0 0 1px rgba(15,23,42,.04),0 10px 22px rgba(15,23,42,.08)}.cmodem-traffic-donut-inner{width:112px;aspect-ratio:1;border-radius:50%;background:#fff;display:grid;align-content:center;justify-items:center;gap:5px;text-align:center;box-shadow:0 3px 12px rgba(15,23,42,.08)}.cmodem-traffic-donut-inner span{font-size:12px;color:#8a9099;font-weight:900}.cmodem-traffic-donut-inner b{font-size:21px;line-height:1.05;color:#168cff;font-weight:900;font-variant-numeric:tabular-nums;max-width:92px;overflow-wrap:anywhere}.cmodem-traffic-ratio-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%}.cmodem-traffic-ratio-grid div{border:1px solid #edf0f2;border-radius:6px;background:#fff;padding:10px;display:grid;gap:5px}.cmodem-traffic-ratio-grid span{font-size:12px;color:#8a9099;font-weight:800}.cmodem-traffic-ratio-grid b{font-size:19px;font-weight:900;line-height:1}.cmodem-traffic-ratio-grid b.dl{color:#168cff}.cmodem-traffic-ratio-grid b.ul{color:#fa8c16}.cmodem-traffic-ratio-grid em{font-style:normal;font-size:12px;color:#667085;font-weight:800;font-variant-numeric:tabular-nums}.cmodem-mac-rate-panel{min-width:0;border:1px solid #edf0f2;border-radius:8px;background:#fff;padding:12px;display:grid;grid-template-rows:auto minmax(0,1fr);gap:8px}.cmodem-mac-rate-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}.cmodem-mac-rate-head>b{font-size:14px;color:#20242a;font-weight:900}.cmodem-mac-rate-values{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.cmodem-mac-rate-values span{display:inline-flex;min-height:24px;align-items:center;border:1px solid;border-radius:5px;background:#fff;padding:0 8px;font-size:12px;font-weight:900}.cmodem-mac-rate-values .dl{border-color:#b7ddff;color:#168cff}.cmodem-mac-rate-values .ul{border-color:#ffd591;color:#fa8c16}.cmodem-mac-chart-wrap{min-width:0}.cmodem-mac-chart-svg{display:block;width:100%;height:178px;border:1px solid #edf0f2;border-radius:8px;background:#fff;cursor:crosshair}',
		'.cmodem-mac-chart-wrap{position:relative;min-width:0}.cmodem-mac-axis-label,.cmodem-mac-time-label{position:absolute;z-index:2;line-height:1;pointer-events:none;color:#8a9099;font-size:11px;font-weight:800;text-shadow:0 1px 0 rgba(255,255,255,.9)}.cmodem-mac-axis-label{left:10px;padding:1px 3px;border-radius:3px;background:rgba(255,255,255,.72)}.cmodem-mac-axis-label.top{top:13px}.cmodem-mac-axis-label.mid{top:calc(50% - 6px);color:#b2bac6}.cmodem-mac-axis-label.zero{left:54px;bottom:31px;background:transparent;color:#8a9099}.cmodem-mac-time-label{bottom:9px}.cmodem-mac-time-label.start{left:8.4%}.cmodem-mac-time-label.end{right:2.6%}.cmodem-mac-tooltip{max-width:320px}.cmodem-mac-chart-empty{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#8a9099;font-size:13px;font-weight:900;pointer-events:none}',
		'.cmodem-table-scroll{overflow-x:auto;padding:10px 12px 12px}.cmodem-data-table{display:grid;border:1px solid #edf0f2;border-radius:8px;overflow:hidden;background:#fff;font-size:12px}',
		'.cmodem-th,.cmodem-td{min-height:40px;padding:10px 9px;display:flex;align-items:center;justify-content:center;text-align:center;border-right:1px solid #edf0f2;border-bottom:1px solid #edf0f2;white-space:nowrap;box-sizing:border-box}.cmodem-th{background:#fafafa;font-weight:900;color:#30343b}.cmodem-td{color:#30343b}.cmodem-empty{justify-content:center;color:#8a9099}.cmodem-txpower{flex-direction:column;gap:3px;line-height:1.35;white-space:normal}.cmodem-data-table>:nth-child(n){min-width:0}',
		'.cmodem-link{color:#168cff;font-weight:900}.cmodem-green{color:#52c41a;font-weight:900}.cmodem-blue{color:#168cff;font-weight:900}.cmodem-orange{color:#fa8c16;font-weight:900}.cmodem-red{color:#ff4d4f;font-weight:900}.cmodem-muted{color:#8a9099;font-size:12px;margin-top:4px}',
		'.cmodem-dual{display:grid;gap:2px}',
		'.cmodem-carrier-cards{display:grid;grid-template-columns:1fr;gap:12px;padding:12px}.cmodem-carrier-empty{padding:22px}.cmodem-carrier-card{background:#eef3f7;border-radius:8px;padding:14px;box-sizing:border-box;min-width:0}.cmodem-carrier-card-head{display:flex;align-items:center;gap:10px;margin-bottom:12px;cursor:pointer}.cmodem-carrier-title{display:grid;gap:2px;min-width:0;margin-right:auto}.cmodem-carrier-title-main{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}.cmodem-carrier-title b{font-size:16px;font-weight:900;color:#007487;overflow-wrap:anywhere}.cmodem-carrier-title span{font-size:12px;font-weight:900;color:#667085}.cmodem-carrier-active{display:inline-flex;align-items:center;justify-content:center;min-height:24px;padding:0 8px;border-radius:5px;border:1px solid #b7eba3;background:#f6ffed;color:#52c41a;font-size:12px;font-weight:900;font-style:normal;white-space:nowrap}.cmodem-carrier-active.inactive{border-color:#ffa39e;background:#fff1f0;color:#ff4d4f}.cmodem-carrier-band{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:34px;white-space:nowrap}.cmodem-carrier-band b{font-size:15px;font-weight:900;color:#20242a}.cmodem-carrier-bars{display:inline-flex;align-items:flex-end;gap:2px;height:22px}.cmodem-carrier-bars i{display:block;width:3px;border-radius:2px 2px 0 0;background:#007487}.cmodem-carrier-arrow{width:32px;height:36px;border:0;background:transparent;color:#007487;font-size:17px;font-weight:900;line-height:1;cursor:pointer}.cmodem-carrier-metric-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.cmodem-carrier-metric{min-width:0;padding:7px 6px;display:grid;gap:4px}.cmodem-carrier-metric span{font-size:12px;color:#8a9099}.cmodem-carrier-metric b{font-size:14px;font-weight:900;color:#20242a;overflow-wrap:anywhere}.cmodem-carrier-metric.blue b{color:#168cff}.cmodem-carrier-metric.orange b{color:#fa8c16}.cmodem-carrier-details{display:none;border-top:1px solid #cfd8df;margin-top:8px;padding-top:12px}.cmodem-carrier-card.open .cmodem-carrier-details{display:grid;gap:12px}.cmodem-carrier-section{display:grid;gap:8px}.cmodem-carrier-section h4{margin:0;font-size:15px;font-weight:900;color:#20242a}.cmodem-carrier-section.down h4,.cmodem-carrier-section.up h4{color:#be3158}.cmodem-carrier-signal-list{display:grid;gap:8px}.cmodem-carrier-signal-row{display:grid;grid-template-columns:52px minmax(90px,1fr) 76px;gap:8px;align-items:center}.cmodem-carrier-signal-row span{font-size:12px;color:#8a9099;font-weight:800}.cmodem-carrier-signal-track{height:10px;border-radius:10px;background:#fff3df;overflow:hidden}.cmodem-carrier-signal-fill{height:100%;border-radius:10px;background:#ffa800}.cmodem-carrier-signal-fill.good{background:#52c41a}.cmodem-carrier-signal-fill.warn{background:#ffa800}.cmodem-carrier-signal-fill.bad{background:#ff4d4f}.cmodem-carrier-signal-row b{text-align:right;font-size:12px;font-weight:900;color:#30343b;white-space:nowrap}',
		'.cmodem-signal-history{padding:12px 14px 16px}.cmodem-chart-legend{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}.cmodem-chart-rat-key{display:inline-flex;align-items:center;gap:5px;min-height:24px;padding:0 8px;border:1px solid #e5eaf0;border-radius:12px;background:#fff;color:#64748b;font-size:12px;font-weight:900}.cmodem-chart-rat-label{line-height:1}.cmodem-chart-rat-sep{color:#94a3b8;font-weight:800;line-height:1}.cmodem-chart-color-dot{display:inline-block;width:8px;height:8px;border-radius:50%;box-shadow:0 0 0 2px rgba(255,255,255,.9),0 0 0 3px rgba(148,163,184,.18)}.cmodem-chart-pill{display:inline-flex;align-items:center;min-height:24px;padding:0 10px;border:1px solid;border-radius:5px;background:#fff;font-size:12px;font-weight:900}.cmodem-chart-wrap{position:relative}.cmodem-chart-svg{display:block;width:100%;height:260px;border:1px solid #edf0f2;border-radius:8px;background:#fff;cursor:crosshair}.cmodem-chart-grid{stroke:#e8edf3;stroke-width:1}.cmodem-chart-grid.vertical{stroke-dasharray:4 6}.cmodem-chart-axis,.cmodem-chart-time{font-size:11px;fill:#8a9099;font-weight:800}.cmodem-chart-empty{font-size:13px;fill:#8a9099;font-weight:900}.cmodem-chart-hover-line{stroke:#64748b;stroke-width:1;stroke-dasharray:4 4;opacity:.75}.cmodem-chart-tooltip{position:absolute;z-index:4;display:none;max-width:280px;padding:7px 9px;border-radius:6px;background:rgba(17,24,39,.92);color:#fff;font-size:12px;font-weight:900;line-height:1.35;white-space:nowrap;pointer-events:none;box-shadow:0 6px 18px rgba(15,23,42,.18)}',
		'.cmodem-rx-rsrp-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;padding:12px 14px 14px}.cmodem-rx-rsrp-item{min-height:88px;border:1px solid #e5e7eb;border-radius:7px;background:#fafbfc;display:grid;align-content:center;justify-items:center;gap:7px}.cmodem-rx-rsrp-item span{font-size:12px;color:#667085;font-weight:900}.cmodem-rx-rsrp-item b{font-size:24px;line-height:1;color:#20242a;font-weight:900}.cmodem-rx-rsrp-item em{font-style:normal;font-size:12px;font-weight:900;color:#8a9099}.cmodem-rx-rsrp-item.good{border-color:#b7e7b8;background:#f0fff1}.cmodem-rx-rsrp-item.good b,.cmodem-rx-rsrp-item.good em{color:#38b000}.cmodem-rx-rsrp-item.warn{border-color:#ffd38a;background:#fff7e8}.cmodem-rx-rsrp-item.warn b,.cmodem-rx-rsrp-item.warn em{color:#fa8c16}.cmodem-rx-rsrp-item.bad{border-color:#ffb3b3;background:#fff3f3}.cmodem-rx-rsrp-item.bad b,.cmodem-rx-rsrp-item.bad em{color:#ff4d4f}.cmodem-rx-rsrp-item.empty b,.cmodem-rx-rsrp-item.empty em{color:#8a9099}',
		'.cmodem-info-grid{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:14px;padding:12px}.cmodem-info-box{min-height:115px;border:1px solid #e5e7eb;background:#fafbfc;border-radius:5px;padding:14px;box-sizing:border-box}.cmodem-info-box h4{margin:0 0 14px;font-size:14px;font-weight:900}.cmodem-info-box.wide{grid-column:span 2}.cmodem-info-box.blue{background:#eaf6ff;border-color:#b7ddff;color:#168cff}.cmodem-info-box.green{background:#f0fff1;border-color:#b7e7b8;color:#38b000}.cmodem-info-box.orange{background:#fff7e8;border-color:#ffd38a;color:#fa8c16}',
		'.cmodem-info-lines{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 20px}.cmodem-info-lines div{display:grid;gap:5px;min-width:0}.cmodem-info-lines span{color:#8a9099;font-size:12px}.cmodem-info-lines b{font-size:13px;line-height:1.35;color:inherit;overflow-wrap:anywhere}.cmodem-rate-block{grid-column:1 / -1!important;display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px 22px!important}.cmodem-rate-block h5{grid-column:1 / -1;margin:0 0 -3px;font-size:12px;font-weight:900;color:#667085}.cmodem-rate-block div{display:grid;gap:5px;min-width:0}.cmodem-rate-block span{color:#8a9099;font-size:12px}.cmodem-rate-block b{font-size:13px;line-height:1.35;color:inherit;overflow-wrap:anywhere}',
		'.cmodem-neighbor-title{color:#168cff;font-weight:900}.cmodem-mini-buttons{display:flex;gap:8px;justify-content:center}.cmodem-mini-buttons .btn{min-height:28px;border-radius:4px;font-size:12px;font-weight:900;padding:3px 10px}',
		'@media (max-width:1100px){.cmodem-info-box.wide{grid-column:span 2}.cmodem-info-grid{grid-template-columns:1fr 1fr}.cmodem-signal-board{grid-template-columns:1fr 1fr}.cmodem-param-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.cmodem-traffic-layout{grid-template-columns:1fr}.cmodem-traffic-donut-side{grid-template-columns:180px minmax(0,1fr);justify-items:center}.cmodem-traffic-ratio-grid{align-self:center}}',
		'@media (max-width:760px){.cmodem-status-board{grid-template-columns:1fr}.cmodem-signal-summary{max-width:360px;width:100%;justify-self:end}}',
		'@media (max-width:700px){.cmodem-info-box.wide{grid-column:auto}.cmodem-page{padding:8px}.cmodem-head{align-items:flex-start;flex-direction:column}.cmodem-info-grid,.cmodem-signal-board{grid-template-columns:1fr}.cmodem-rx-rsrp-grid{grid-template-columns:repeat(2,minmax(0,1fr));padding:10px}.cmodem-param-grid{grid-template-columns:1fr}.cmodem-traffic-donut-side{grid-template-columns:1fr}.cmodem-traffic-ratio-grid{grid-template-columns:1fr}.cmodem-mac-rate-head{display:grid}.cmodem-mac-rate-values{justify-content:flex-start}.cmodem-carrier-cards{padding:10px}.cmodem-carrier-card{padding:12px}.cmodem-carrier-card-head{gap:7px}.cmodem-carrier-title b{font-size:15px}.cmodem-carrier-band b{font-size:13px}.cmodem-carrier-metric-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.cmodem-carrier-signal-row{grid-template-columns:46px minmax(70px,1fr) 68px}.cmodem-signal-num{font-size:24px}.cmodem-status-board{padding:12px 10px;gap:10px}.cmodem-status-scene{min-height:178px;padding:4px 4px 6px}.cmodem-status-row{grid-template-columns:72px minmax(24px,.45fr) 86px minmax(24px,.45fr) 66px;gap:3px;margin-top:2px}.cmodem-access-node{height:132px}.cmodem-access-node .cmodem-tower{top:63%;transform:translate(-50%,-50%);width:60px}.cmodem-net-pill{top:48px;padding:0;font-size:13px;min-width:64px}.cmodem-access-quality{font-size:13px}.cmodem-icon-svg.signal{width:52px}.cmodem-icon-svg.router{width:56px}.cmodem-icon-svg.client{width:52px}.cmodem-icon-svg.sim{width:20px}.cmodem-sim-icon{width:20px;height:24px}.cmodem-status-foot{gap:5px}.cmodem-router-stack,.cmodem-client-stack{gap:2px}.cmodem-link-line,.cmodem-router-stack,.cmodem-client-stack{transform:translateY(6px)}.cmodem-register-text,.cmodem-client-text{font-size:12px}.cmodem-signal-summary{max-width:none;justify-self:stretch}.cmodem-signal-bar-row{grid-template-columns:42px minmax(80px,1fr) 64px}.cmodem-signal-history{padding:10px}.cmodem-chart-svg{height:230px}.cmodem-mac-chart-svg{height:170px}}'
	].join(''));
}

function infoCard(label, body, sub) {
	return h('div', { 'class': 'cmodem-info-card' }, [
		h('div', { 'class': 'cmodem-label' }, label),
		body && body.nodeType ? body : h('div', { 'class': 'cmodem-value' }, text(body)),
		sub ? h('div', { 'class': 'cmodem-card-sub' }, sub) : null
	]);
}

function signalStrengthCard(percent) {
	var bars = [];
	for (var i = 0; i < 5; i++)
		bars.push(h('span', { 'style': 'height:' + (10 + i * 7) + 'px;opacity:' + (percent == '-' || percent >= (i + 1) * 18 ? '1' : '.25') }));

	return infoCard('信号强度', h('div', { 'class': 'cmodem-signal-line' }, [
		h('div', { 'class': 'cmodem-value big' }, percent == '-' ? '-' : percent + '%'),
		h('div', { 'class': 'cmodem-bars' }, bars)
	]));
}

function metricCard(title, value, unit, type, hint) {
	var percent = meterPercent(value, type);
	var cls = meterClass(value, type);

	return infoCard(title, h('div', {}, [
		h('div', { 'class': 'cmodem-meter' }, h('div', {
			'class': 'cmodem-meter-fill ' + cls,
			'style': 'width:' + (percent || 1) + '%'
		}, metricValue(value, unit, type))),
		h('div', { 'class': 'cmodem-card-sub' }, hint || '')
	]));
}

function kvLines(lines) {
	return h('div', { 'class': 'cmodem-kv-lines' }, lines.map(function(line) {
		return h('div', {}, line);
	}));
}

function section(title, cards) {
	return h('div', { 'class': 'cmodem-section' }, [
		h('div', { 'class': 'cmodem-section-title' }, title),
		h('div', { 'class': 'cmodem-card-grid' }, cards)
	]);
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
	modemApiUrl: function(method) {
		return L.url('admin/modem/cmodem/api') + '?method=' + encodeURIComponent(method);
	},

	callModemApi: function(method) {
		var timeout = (method == 'get_mac_throughput' || AT_REFRESH_METHOD_SET[method]) ? 6000 : 2500;

		return fetchWithTimeout(this.modemApiUrl(method), {
			method: 'GET',
			credentials: 'include'
		}, timeout).then(function(res) {
			return res.json().catch(function() {
				return { code: res.status, result: res.statusText || 'Modem API request failed' };
			}).then(function(json) {
				if (!res.ok)
					throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
				if (json && json.code && json.code != 200)
					throw new Error(json.result || json.message || ('API ' + json.code));
				return json;
			});
		});
	},

	load: function(methods) {
		var self = this;
		methods = methods || API_METHODS;
		window._CMODEM_STOP_REFRESH = false;

		if (arguments.length === 0) {
			apiRefreshPrimed = false;
			atRefreshPrimed = false;
			atRefreshRetryCount = 0;
			return Promise.resolve(emptyApiData(methods));
		}

		return Promise.all(methods.map(function(method) {
			return L.resolveDefault(self.callModemApi(method), {});
		})).then(function(results) {
			var data = {};

			for (var i = 0; i < methods.length; i++)
				data[API_RESULT_KEYS[methods[i]]] = results[i] || {};

			return data;
		});
	},

	refreshData: function(root, methods) {
		var self = this;
		if (!root || !root.parentNode || window._CMODEM_STOP_REFRESH)
			return Promise.resolve();

		methods = methods || API_METHODS;

		return self.load(methods).then(function(newData) {
			var target = currentRoot && currentRoot.parentNode ? currentRoot : root;

			if (!target || !target.parentNode || window._CMODEM_STOP_REFRESH)
				return null;

			var scrollState = captureTableScroll(target);
			var data = mergeData(target._cmodemData, newData);
			var fresh = self.render(data);
			if (target.parentNode) {
				target.parentNode.replaceChild(fresh, target);
				restoreTableScroll(fresh, scrollState);
			}
			return fresh;
		}).catch(function(err) {
			if (window.console)
				console.warn('CModem refresh failed:', err);
			if (root.parentNode) {
				if (methods !== AT_REFRESH_METHODS) {
					scheduleApiRefresh(function() {
						self.refreshData(currentRoot, API_FAST_METHODS);
					});
				}
			}
		});
	},

	render: function(data) {
		var self = this;

		var bandinfo = data.bandinfo || {};
		var cainfo = data.cainfo || {};
		var cellinfo = data.cellinfo || {};
		var device = data.deviceinfo && data.deviceinfo.device_info ? data.deviceinfo.device_info : (data.deviceinfo || {});
		var lcd = data.lcdinfo && data.lcdinfo.lcd_info ? data.lcdinfo.lcd_info : (data.lcdinfo || {});
		var meas = data.measinfo && data.measinfo.meas_info ? data.measinfo.meas_info : (data.measinfo || {});
		var roaming = data.roaming && data.roaming.roaming_status ? data.roaming.roaming_status : {};
		var serv = servingCell(cellinfo);
		var cell = serv.cell || {};
		var networkType = pick(lcd.network_type, cellinfo.serving_rat, serv.rat);
		var ca = pccCarrier(cainfo, networkType);
		var caCell = ca.cell || {};
		var sig = signalSource(data.signal, networkType);
		var sigMain = sig.main || {};
		var sigCc = sig.cc || {};
		var measSig = measSignalSource(meas, networkType);
		var measCell = measSig.cell || {};
		var nrTp = first((data.throughput || {}).nr_throughput_info);
		var lteTp = first((data.throughput || {}).lte_throughput_info);
		var preferNr = String(networkType).indexOf('NR') >= 0 || String(networkType).indexOf('5G') >= 0;
		var tp = preferNr ? (Object.keys(nrTp).length ? nrTp : lteTp) : (Object.keys(lteTp).length ? lteTp : nrTp);
		var macTp = data.macrate && data.macrate.mac_throughput_info ? data.macrate.mac_throughput_info : {};
		var traffic = data.traffic || {};
		var clientCount = data.clientcount || {};
		var staticInfo = data._staticInfo || {};
		var rsrp = pickSignal('rsrp', cellSignal(cell, 'rsrp'), sigMain.rsrp, sigMain.serv_rsrp, sigMain.ssb_rsrp_avg, measCell.serv_rsrp, measCell.rsrp, measCell.ssb_rsrp_avg, lcd.rsrp);
		var rsrq = pickSignal('rsrq', cellSignal(cell, 'rsrq'), sigMain.rsrq, sigMain.serv_rsrq, measCell.serv_rsrq, measCell.rsrq, lcd.rsrq);
		var sinr = pickSignal('sinr', cellSignal(cell, 'sinr'), sigMain.snr, sigMain.serv_snr, sigMain.ssb_snr_avg, sigMain.sinr, measCell.serv_snr, measCell.ssb_snr_avg, measCell.sinr, measCell.snr, lcd.sinr);
		var rssi = pickSignal('rssi', cellSignal(cell, 'rssi'), sigMain.rssi, sigMain.serv_rssi, measCell.serv_rssi, measCell.rssi, lcd.rssi);
		var csq = csqFromRssi(rssi);
		var qci = pick((data.simqci || {}).qci);
		var qciList = (data.simqci || {}).bearers;
		var carrierCqi = pick(lcd.cqi);
		var band = pick(caField(caCell, ca.prefix, 'band'), bandinfo.nr_band, bandinfo.lte_band, lcd.band);
		var pci = pick(caField(caCell, ca.prefix, 'pci'), lcd.pci, cell.pci);
		var arfcn = pick(caField(caCell, ca.prefix, 'arfcn'), cellFrequency(cell), bandinfo.nr_dl_arfcn, bandinfo.lte_dl_earfcn);
		var dlBw = pick(caField(caCell, ca.prefix, 'dl_bandwidth'), bandinfo.nr_dl_bandwidth, bandinfo.lte_dl_bandwidth, lcd.dl_bandwidth);
		var ulBw = pick(caField(caCell, ca.prefix, 'ul_bandwidth'), bandinfo.nr_ul_bandwidth, bandinfo.lte_ul_bandwidth, lcd.ul_bandwidth);
		var totalBw = totalCaBandwidth(cainfo, dlBw, ulBw);
		var carrier = ca.rat + ' ' + bandName(ca.rat, band);
		var percent = signalPercent(rsrp);
		var ping = data.wanping || {};
		var simPlmn = pick(device.sim_plmn, lcd.sim_plmn);
		var servingPlmn = pick(ping.registered_plmn, ping.network_plmn, ping.plmn, device.registered_plmn, device.network_plmn, device.plmn, cell.plmn, lcd.plmn);
		var plmn = servingPlmn;
		var operatorText = pick(ping.operator_name, ping.network_operator, device.operator_name, device.network_operator, lcd.operator_name, lcd.network_operator);
		var registered = networkType != '-' && networkType != 'OTHERS';
		var dialed = ping.connected === true;
		var statusText = registered ? '已注册' : '未注册';
		var caRows = carrierRows(cainfo, meas, networkType);
		var cid = pick(cell.cid, cell.cell_id);
		var pathLoss = pick(measCell.path_loss);
		var rank = pick(measCell.rank_indicator);
		var dlMimo = caField(caCell, ca.prefix, 'dl_mimo');
		var ulMimo = caField(caCell, ca.prefix, 'ul_mimo');
		var dlMcs = caField(caCell, ca.prefix, 'dl_mcs');
		var ulMcs = caField(caCell, ca.prefix, 'ul_mcs');
		var dlMod = modulationText(caField(caCell, ca.prefix, 'dl_modulation'));
		var ulMod = modulationText(caField(caCell, ca.prefix, 'ul_modulation'));
		var dlRb = caField(caCell, ca.prefix, 'dl_rb');
		var ulRb = caField(caCell, ca.prefix, 'ul_rb');
		var pusch = pick(caField(caCell, ca.prefix, 'pusch_tx_pwr'), lcd.tx_power);
		var pucch = caField(caCell, ca.prefix, 'pucch_tx_pwr');
		var macAvailable = (data.macrate || {}).code == 200;
		var lcdMacDl = macBpsRateNumber(lcd.mac_throughput_dl);
		var lcdMacUl = macBpsRateNumber(lcd.mac_throughput_ul);
		var nativeMacAvailable = (data.throughput || {}).code == 200;
		var macDl = nativeMacAvailable ? macBpsRateNumber(tp.mac_throughput_dl) : null;
		var macUl = nativeMacAvailable ? macBpsRateNumber(tp.mac_throughput_ul) : null;
		if (macDl === null && macAvailable)
			macDl = macApiRateNumber(macTp, 'mac_throughput_dl');
		if (macUl === null && macAvailable)
			macUl = macApiRateNumber(macTp, 'mac_throughput_ul');
		if (macDl === null)
			macDl = lcdMacDl;
		if (macUl === null)
			macUl = lcdMacUl;
		var macHistory = rememberMacRateHistory(data, macDl, macUl);
		var netDl = formatKbps(bandinfo.net_ambr_dl);
		var netUl = formatKbps(bandinfo.net_ambr_ul);
		var imsDl = formatKbps(bandinfo.ims_ambr_dl);
		var imsUl = formatKbps(bandinfo.ims_ambr_ul);
		var apn = pickApn(ping.apn, device.apn, lcd.apn, bandinfo.apn, ping.nw_apn, device.nw_apn);
		var modemModel = cleanAtValue(pick(device.modem_model, device.model, lcd.modem_model, lcd.model));
		var firmwareVersion = cleanAtValue(pick(device.firmware, device.revision, lcd.revision, lcd.firmware, lcd.version));
		var imei = cleanAtValue(pick(device.imei, lcd.imei));
		var iccid = cleanAtValue(pick(device.iccid, lcd.iccid));
		var dialMode = pick(device.dial_mode, device.protocol, lcd.dial_mode);
		var moduleVoltage = formatModuleVoltage(device.module_voltage_mv, device.module_voltage);
		var onlineDevices = pick(clientCount.online_devices, clientCount.client_count, clientCount.count);
		var staticOperatorPlmn = rememberOperatorPlmn(staticInfo, 'operatorPlmn', simPlmn);
		var staticOperatorText = rememberLatestValue(staticInfo, 'operatorText', operatorText);
		var staticQci = rememberStaticValue(staticInfo, 'qci', qci);
		var staticApn = rememberLatestValue(staticInfo, 'apn', apn);
		var staticNetDl = rememberStaticValue(staticInfo, 'netDl', netDl);
		var staticNetUl = rememberStaticValue(staticInfo, 'netUl', netUl);
		var staticImsDl = rememberStaticValue(staticInfo, 'imsDl', imsDl);
		var staticImsUl = rememberStaticValue(staticInfo, 'imsUl', imsUl);
		var staticStatusText = rememberStaticValue(staticInfo, 'statusText', (networkType != '-' && networkType != 'OTHERS') ? statusText : '-');
		var staticModemModel = rememberStaticValue(staticInfo, 'modemModel', modemModel);
		var staticFirmwareVersion = rememberStaticValue(staticInfo, 'firmwareVersion', firmwareVersion);
		var staticImei = rememberStaticValue(staticInfo, 'imei', imei);
		var staticIccid = rememberStaticValue(staticInfo, "iccid", iccid);
		var staticDialMode = rememberStaticValue(staticInfo, 'dialMode', dialMode);
		var qciText = isInvalid(staticQci) ? (qci == '-' ? (qciList ? '未获取' : '-') : qci) : staticQci;
		var needsAtRefresh = needsStaticAtRefresh(staticModemModel, staticFirmwareVersion, staticImei)
			|| isInvalid(staticQci)
			|| isInvalid(staticNetDl)
			|| isInvalid(staticNetUl)
			|| isInvalid(staticApn)
			|| (isInvalid(staticOperatorText) && isInvalid(staticOperatorPlmn));
		var businessStatusText = isInvalid(staticStatusText) ? statusText : staticStatusText;
		var ssbRsrp = pickSignal('rsrp', rxValue(sigCc, 'ssb_rsrp_rx', 0, 'rsrp'), rsrp);
		var ssbSnr = pickSignal('sinr', rxValue(sigCc, 'ssb_snr_rx', 0, 'sinr'), sinr);
		var signalHistory = data.signalhistory || {};
		var rxRsrp = rxRsrpValues(data.signal, networkType, rsrp);
		var carrierFallback = {
			rat: ca.rat,
			band: band,
			pci: pci,
			arfcn: arfcn,
			dlBw: dlBw,
			ulBw: ulBw,
			rsrp: rsrp,
			rsrq: rsrq,
			sinr: sinr,
			rssi: rssi,
			ssbRsrp: ssbRsrp,
			ssbSnr: ssbSnr,
			pathLoss: pathLoss,
			rank: rank,
			pusch: pusch,
			cqi: carrierCqi
		};

		data._staticInfo = staticInfo;

		if (!caRows.length)
			caRows.push({ rat: ca.rat, role: 'PCC (主载波)', status: '主载波', prefix: ca.prefix, cell: caCell, meas: measCell });

		var root = h('div', { 'class': 'cmodem-page' }, [
			style(),
			h('div', { 'class': 'cmodem-head' }, [
				h('div', { 'class': 'cmodem-title' }, '网络状态监控')
			]),
			h('div', { 'class': 'cmodem-top-grid' }, [
				signalBoard(percent, rsrp, sinr, rsrq, rssi, text(networkType), displayOperatorName(staticOperatorText, staticOperatorPlmn), staticOperatorPlmn, registered, dialed, onlineDevices),
				trafficOverviewCard(traffic, macDl, macUl, macHistory)
			]),
			panel('载波聚合信息（' + caRows.length + '载波 | 总带宽: 下行' + bandwidthText(totalBw.dl) + ' / 上行' + bandwidthText(totalBw.ul) + '）',
				carrierCards(caRows, carrierFallback)
			),
			panel('RSRP / SINR 曲线（12小时）', signalHistoryChart(signalHistory, networkType, rsrp, sinr)),
			panel('网络信息', h('div', { 'class': 'cmodem-info-grid' }, [
				infoBox('业务状态', 'blue wide', [
					lineItem('ICCID:', pick(staticIccid)),
					lineItem('QCI等级:', qciText),
					lineItem('APN:', displayApn(staticApn)),
					lineItem('网络签约下行:', staticNetDl),
					lineItem('网络签约上行:', staticNetUl),
					lineItem('IMS签约下行:', staticImsDl),
					lineItem('IMS签约上行:', staticImsUl),
					lineItem('注册:', businessStatusText)
				]),
				infoBox('设备信息', '', [
					lineItem('Modem:', staticModemModel),
					lineItem('IMEI:', pick(staticImei)),
					lineItem('基带版本:', staticFirmwareVersion),
					lineItem('模组电压:', moduleVoltage),
					lineItem('拨号方式:', pick(staticDialMode, 'MIPC'))
				]),
				infoBox('4MIMO RSRP', 'green', rxRsrp.map(function(value, index) {
					return lineItem('RX' + index + ':', value == '-' ? '-' : text(value) + ' dBm');
				})),
				throughputBlerAvailable(tp) ? infoBox('误码率 (BLER)', 'orange', [
					lineItem('下行:', formatThroughputBler(tp, tp.dl_bler)),
					lineItem('上行:', formatThroughputBler(tp, tp.ul_bler))
				]) : null,
				throughputGrantAvailable(tp) ? infoBox('Grant授权次数', 'green', [
					lineItem('下行:', formatThroughputGrant(tp, tp.dl_grant)),
					lineItem('上行:', formatThroughputGrant(tp, tp.ul_grant))
				]) : null,
				infoBox('发射功率', 'orange', [
					lineItem('PUCCH:', pucch == '-' ? '-' : text(pucch) + ' dBm'),
					lineItem('PUSCH:', pusch == '-' ? '-' : text(pusch) + ' dBm')
				])
			]), h('button', {
				'class': 'btn cbi-button',
				'click': function() {
					resetStaticInfo(root);
					self.refreshData(root, API_FAST_METHODS);
				}
			}, '刷新数据'))
		]);
		root._cmodemData = data;
		currentRoot = root;

		scheduleApiRefresh(function() {
			self.refreshData(currentRoot, API_FAST_METHODS);
		}, apiRefreshPrimed ? 3000 : 100);
		apiRefreshPrimed = true;

		if (needsAtRefresh && atRefreshRetryCount < AT_REFRESH_RETRY_LIMIT) {
			scheduleAtRefresh(function() {
				atRefreshRetryCount++;
				self.refreshData(currentRoot, AT_REFRESH_METHODS);
			}, atRefreshPrimed ? 5000 : 800);
			atRefreshPrimed = true;
		} else if (!needsAtRefresh) {
			atRefreshRetryCount = 0;
		}

		return root;
	}
});
