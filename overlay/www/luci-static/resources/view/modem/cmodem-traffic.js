'use strict';
'require view';
'require ui';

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

function apiUrl(method) {
	return L.url('admin/modem/cmodem/api') + '?method=' + encodeURIComponent(method);
}

function fetchJson(method, options, timeoutMs) {
	var controller = window.AbortController ? new AbortController() : null;
	var timer;
	var request;

	options = options || {};
	options.credentials = 'include';
	timeoutMs = timeoutMs || 12000;

	if (controller)
		options.signal = controller.signal;

	request = fetch(apiUrl(method), options).then(function(res) {
		return res.json().catch(function() {
			return { code: res.status, result: res.statusText || 'Request failed' };
		}).then(function(json) {
			if (!res.ok || (json && json.code && json.code != 200 && json.success !== true))
				throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
			return json || {};
		});
	});

	timer = window.setTimeout(function() {
		if (controller)
			controller.abort();
	}, timeoutMs);

	return request.finally(function() {
		window.clearTimeout(timer);
	}).catch(function(err) {
		if (err && err.name == 'AbortError')
			throw new Error('request timeout');
		throw err;
	});
}

function number(v) {
	var n = Number(v);
	return isNaN(n) || n < 0 ? 0 : n;
}

function formatBytes(value) {
	var b = number(value);
	if (b < 1000)
		return b.toFixed(0) + ' B';
	if (b < 1000000)
		return (b / 1000).toFixed(2) + ' KB';
	if (b < 1000000000)
		return (b / 1000000).toFixed(2) + ' MB';
	if (b < 1000000000000)
		return (b / 1000000000).toFixed(2) + ' GB';
	return (b / 1000000000000).toFixed(2) + ' TB';
}

function formatShortBytes(value) {
	var b = number(value);
	if (b < 1000)
		return b.toFixed(0) + 'B';
	if (b < 1000000)
		return (b / 1000).toFixed(0) + 'K';
	if (b < 1000000000)
		return (b / 1000000).toFixed(1) + 'M';
	if (b < 1000000000000)
		return (b / 1000000000).toFixed(1) + 'G';
	return (b / 1000000000000).toFixed(1) + 'T';
}

function formatSpeed(value) {
	return formatBytes(value) + '/s';
}

function style() {
	return h('style', {}, [
		'.cbi-page-actions{display:none!important}',
		'.cmodem-traffic-page{max-width:1120px;margin:0 auto;padding:14px 18px 22px;box-sizing:border-box;background:linear-gradient(90deg,#e9fbf7 0%,#f5faff 55%,#f7fbff 100%);border-radius:8px}',
		'.cmodem-traffic-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 14px}.cmodem-traffic-head h2{margin:0;font-size:22px;font-weight:900;color:#111827}.cmodem-traffic-head .btn{border-radius:8px;font-weight:800}',
		'.cmodem-traffic-grid{display:grid;grid-template-columns:repeat(12,1fr);gap:14px}',
		'.cmodem-traffic-card{grid-column:span 12;background:#fff;border-left:4px solid #35bfd1;border-radius:8px;box-shadow:0 10px 28px rgba(15,23,42,.08);padding:16px;box-sizing:border-box;min-width:0}',
		'.cmodem-traffic-card h3{font-size:16px;font-weight:900;margin:0 0 14px;color:#111827}.cmodem-traffic-total{background:linear-gradient(135deg,#2f9cf4 0%,#0f65c9 100%);color:#fff;border-left:0}.cmodem-traffic-total h3{color:#fff}',
		'.cmodem-traffic-iface{display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.18);padding:4px 10px;border-radius:999px;font-size:12px;font-weight:800;margin-bottom:14px}.cmodem-traffic-dot{width:8px;height:8px;border-radius:50%;background:#52c41a;box-shadow:0 0 8px rgba(82,196,26,.5)}',
		'.cmodem-traffic-total-num{text-align:center;font-size:38px;line-height:1.1;font-weight:900;letter-spacing:-.5px;margin:18px 0 14px;font-variant-numeric:tabular-nums}',
		'.cmodem-traffic-total-bar{display:flex;height:8px;border-radius:999px;background:rgba(255,255,255,.18);overflow:hidden;margin:12px 0 9px}.cmodem-traffic-total-dl{background:rgba(255,255,255,.9)}.cmodem-traffic-total-ul{background:rgba(255,184,77,.85)}',
		'.cmodem-traffic-total-legend{display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;opacity:.9}',
		'.cmodem-traffic-duo{grid-column:span 6}.cmodem-traffic-mini{display:flex;align-items:center;gap:12px}.cmodem-traffic-icon{width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:900;flex:0 0 auto}.cmodem-traffic-icon.dl{background:#e8f4ff;color:#1890ff}.cmodem-traffic-icon.ul{background:#fff3e0;color:#fa8c16}',
		'.cmodem-traffic-title{font-size:12px;color:#7a8798;font-weight:800;margin-bottom:3px}.cmodem-traffic-value{font-size:22px;font-weight:900;color:#111827;font-variant-numeric:tabular-nums}.cmodem-traffic-value.dl{color:#1890ff}.cmodem-traffic-value.ul{color:#fa8c16}',
		'.cmodem-traffic-speed{grid-column:span 12}.cmodem-traffic-speed-row{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}.cmodem-traffic-chart-wrap{border-top:1px solid #eef2f7;padding-top:14px;overflow:hidden}.cmodem-traffic-canvas{width:100%;display:block}',
		'.cmodem-traffic-settings{grid-column:span 12}.cmodem-traffic-form{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;align-items:end}.cmodem-traffic-field label{display:block;font-size:12px;color:#667085;font-weight:900;margin:0 0 5px}.cmodem-traffic-field input,.cmodem-traffic-field select{width:100%;height:36px;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;background:#fff;padding:4px 10px;font-weight:700}',
		'.cmodem-traffic-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:12px}.cmodem-traffic-actions .btn{border-radius:8px;font-weight:800}.cmodem-traffic-result{display:none;margin-top:12px;border:1px solid #d8e2ed;border-radius:8px;padding:10px;background:#f8fafc;color:#334155}.cmodem-traffic-result[data-state="error"]{display:block;border-color:#fecaca;color:#b91c1c;background:#fff5f5}.cmodem-traffic-result[data-state="ok"]{display:block;border-color:#bbf7d0;color:#166534;background:#f0fdf4}',
		'.cmodem-traffic-disabled{padding:12px;border:1px solid #fde68a;background:#fffbeb;border-radius:8px;color:#92400e;font-weight:800;margin-bottom:12px}',
		'@media (max-width:760px){.cmodem-traffic-page{padding:8px;border-radius:0}.cmodem-traffic-duo{grid-column:span 12}.cmodem-traffic-speed-row,.cmodem-traffic-form{grid-template-columns:1fr}.cmodem-traffic-total-num{font-size:30px}}'
	].join(''));
}

function statusText(node, text, state) {
	if (!node)
		return;
	node.setAttribute('data-state', state || 'ok');
	node.textContent = text || '';
}

function updateText(id, value) {
	var node = document.getElementById(id);
	if (node)
		node.textContent = value;
}

function setWidth(id, pct) {
	var node = document.getElementById(id);
	if (node)
		node.style.width = Math.max(0, Math.min(100, pct)) + '%';
}

function drawSpeedChart(canvas, rx, tx) {
	if (!canvas || !canvas.parentNode)
		return;

	var dpr = window.devicePixelRatio || 1;
	var rect = canvas.parentNode.getBoundingClientRect();
	var w = Math.max(260, Math.floor(rect.width || 0));
	var height = 150;
	var ctx;
	var pad = { top: 10, right: 12, bottom: 26, left: 52 };
	var drawW = w - pad.left - pad.right;
	var drawH = height - pad.top - pad.bottom;
	var values = rx.concat(tx);
	var maxV = Math.max.apply(null, values.concat([1000]));
	var mag = Math.pow(10, Math.floor(Math.log10(maxV)));

	maxV = Math.ceil(maxV / mag) * mag;

	canvas.width = w * dpr;
	canvas.height = height * dpr;
	canvas.style.width = w + 'px';
	canvas.style.height = height + 'px';
	ctx = canvas.getContext('2d');
	ctx.scale(dpr, dpr);
	ctx.clearRect(0, 0, w, height);

	ctx.strokeStyle = 'rgba(100,116,139,.16)';
	ctx.lineWidth = 1;
	for (var i = 0; i <= 4; i++) {
		var y = pad.top + drawH * (i / 4);
		ctx.beginPath();
		ctx.moveTo(pad.left, y);
		ctx.lineTo(w - pad.right, y);
		ctx.stroke();
		ctx.fillStyle = '#8a9099';
		ctx.font = '10px sans-serif';
		ctx.textAlign = 'right';
		ctx.fillText(formatShortBytes(maxV * (1 - i / 4)) + '/s', pad.left - 6, y + 4);
	}

	function drawLine(arr, stroke, fill) {
		var len = arr.length;
		if (len < 2)
			return;
		ctx.beginPath();
		for (var i = 0; i < len; i++) {
			var x = pad.left + (i / (len - 1)) * drawW;
			var y = pad.top + drawH - (arr[i] / maxV) * drawH;
			if (i === 0)
				ctx.moveTo(x, y);
			else
				ctx.lineTo(x, y);
		}
		ctx.strokeStyle = stroke;
		ctx.lineWidth = 2;
		ctx.stroke();
		ctx.lineTo(pad.left + drawW, pad.top + drawH);
		ctx.lineTo(pad.left, pad.top + drawH);
		ctx.closePath();
		ctx.fillStyle = fill;
		ctx.fill();
	}

	drawLine(rx, '#1890ff', 'rgba(24,144,255,.08)');
	drawLine(tx, '#fa8c16', 'rgba(250,140,22,.08)');

	ctx.font = '11px sans-serif';
	ctx.textAlign = 'left';
	ctx.fillStyle = '#1890ff';
	ctx.fillRect(pad.left, height - 12, 16, 3);
	ctx.fillStyle = '#64748b';
	ctx.fillText('下载', pad.left + 21, height - 7);
	ctx.fillStyle = '#fa8c16';
	ctx.fillRect(pad.left + 70, height - 12, 16, 3);
	ctx.fillStyle = '#64748b';
	ctx.fillText('上传', pad.left + 91, height - 7);
}

function drawDailyChart(canvas, days) {
	if (!canvas || !canvas.parentNode)
		return;

	var dpr = window.devicePixelRatio || 1;
	var rect = canvas.parentNode.getBoundingClientRect();
	var w = Math.max(260, Math.floor(rect.width || 0));
	var height = 190;
	var ctx;
	var pad = { top: 20, right: 12, bottom: 28, left: 52 };
	var drawW = w - pad.left - pad.right;
	var drawH = height - pad.top - pad.bottom;
	var maxV = 1000;

	days.forEach(function(day) {
		maxV = Math.max(maxV, number(day.rx) + number(day.tx));
	});

	var mag = Math.pow(10, Math.floor(Math.log10(maxV)));
	maxV = Math.ceil(maxV / mag) * mag;

	canvas.width = w * dpr;
	canvas.height = height * dpr;
	canvas.style.width = w + 'px';
	canvas.style.height = height + 'px';
	ctx = canvas.getContext('2d');
	ctx.scale(dpr, dpr);
	ctx.clearRect(0, 0, w, height);

	ctx.strokeStyle = 'rgba(100,116,139,.16)';
	ctx.setLineDash([4, 4]);
	for (var i = 0; i <= 4; i++) {
		var y = pad.top + drawH * (i / 4);
		ctx.beginPath();
		ctx.moveTo(pad.left, y);
		ctx.lineTo(w - pad.right, y);
		ctx.stroke();
		ctx.fillStyle = '#8a9099';
		ctx.font = '10px sans-serif';
		ctx.textAlign = 'right';
		ctx.fillText(formatShortBytes(maxV * (1 - i / 4)), pad.left - 6, y + 4);
	}
	ctx.setLineDash([]);

	var groupW = drawW / Math.max(days.length, 1);
	var barW = Math.max(12, Math.min(36, groupW * .48));

	days.forEach(function(day, idx) {
		var total = number(day.rx) + number(day.tx);
		var x = pad.left + idx * groupW + (groupW - barW) / 2;
		var barH = total > 0 ? Math.max(4, (total / maxV) * drawH) : 4;
		var y = pad.top + drawH - barH;

		ctx.fillStyle = total > 0 ? '#7dd3fc' : 'rgba(148,163,184,.25)';
		ctx.beginPath();
		ctx.roundRect ? ctx.roundRect(x, y, barW, barH, 5) : ctx.rect(x, y, barW, barH);
		ctx.fill();

		if (total > 0) {
			ctx.fillStyle = '#64748b';
			ctx.font = '9px sans-serif';
			ctx.textAlign = 'center';
			ctx.fillText(formatShortBytes(total), x + barW / 2, y - 5);
		}

		ctx.fillStyle = '#8a9099';
		ctx.font = '10px sans-serif';
		ctx.textAlign = 'center';
		ctx.fillText(day.label, pad.left + idx * groupW + groupW / 2, height - 8);
	});
}

function sevenDays(data) {
	var out = [];
	var map = {};

	(data || []).forEach(function(item) {
		map[item.date] = item;
	});

	for (var i = 6; i >= 0; i--) {
		var d = new Date();
		d.setDate(d.getDate() - i);
		var key = '' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);
		out.push({
			key: key,
			label: (d.getMonth() + 1) + '/' + d.getDate(),
			rx: map[key] ? number(map[key].rx) : 0,
			tx: map[key] ? number(map[key].tx) : 0
		});
	}

	return out;
}

return view.extend({
	speedRx: [],
	speedTx: [],
	speedTimer: null,
	totalTimer: null,
	dailyTimer: null,

	load: function() {
		return Promise.all([
			L.resolveDefault(fetchJson('traffic_status'), {}),
			L.resolveDefault(fetchJson('traffic_settings'), {}),
			L.resolveDefault(fetchJson('traffic_daily'), [])
		]);
	},

	render: function(data) {
		var self = this;
		var status = data[0] || {};
		var settings = data[1] || {};
		var daily = sevenDays(data[2] || []);
		var totalRx = number(status.total_rx);
		var totalTx = number(status.total_tx);
		var total = totalRx + totalTx;
		var pctRx = total > 0 ? Math.round(totalRx / total * 100) : 50;
		var pctTx = total > 0 ? 100 - pctRx : 50;
		var disabled = status.disabled === true || String(settings.enabled || '0') !== '1';

		window._CMODEM_STOP_REFRESH = true;

		window.setTimeout(function() {
			self.refreshTotals();
			self.refreshSpeed();
			self.refreshDaily();
		}, 50);

		return h('div', { 'class': 'cmodem-traffic-page' }, [
			style(),
			h('div', { 'class': 'cmodem-traffic-head' }, [
				h('h2', {}, '流量监控'),
				h('button', {
					'class': 'btn cbi-button',
					'click': function() {
						self.refreshAll();
					}
				}, '刷新')
			]),
			disabled ? h('div', { 'class': 'cmodem-traffic-disabled' }, '流量统计未启用，启用后会按当前接口建立基准并开始统计。') : null,
			h('div', { 'class': 'cmodem-traffic-grid' }, [
				h('div', { 'class': 'cmodem-traffic-card cmodem-traffic-total' }, [
					h('h3', {}, '总流量'),
					h('div', { 'class': 'cmodem-traffic-iface' }, [h('span', { 'class': 'cmodem-traffic-dot' }, ''), h('span', { 'id': 'traffic-iface' }, status.wan_iface || '-')]),
					h('div', { 'id': 'traffic-total', 'class': 'cmodem-traffic-total-num' }, formatBytes(total)),
					h('div', { 'class': 'cmodem-traffic-total-bar' }, [
						h('div', { 'id': 'traffic-bar-dl', 'class': 'cmodem-traffic-total-dl', 'style': 'width:' + pctRx + '%' }, ''),
						h('div', { 'id': 'traffic-bar-ul', 'class': 'cmodem-traffic-total-ul', 'style': 'width:' + pctTx + '%' }, '')
					]),
					h('div', { 'class': 'cmodem-traffic-total-legend' }, [
						h('span', { 'id': 'traffic-pct-dl' }, '下载 ' + pctRx + '%'),
						h('span', { 'id': 'traffic-pct-ul' }, '上传 ' + pctTx + '%')
					])
				]),
				this.totalCard('下载流量', 'traffic-total-rx', formatBytes(totalRx), '▼', 'dl'),
				this.totalCard('上传流量', 'traffic-total-tx', formatBytes(totalTx), '▲', 'ul'),
				h('div', { 'class': 'cmodem-traffic-card cmodem-traffic-speed' }, [
					h('h3', {}, '实时速率'),
					h('div', { 'class': 'cmodem-traffic-speed-row' }, [
						this.speedItem('下载', 'traffic-speed-rx', '0 B/s', '▼', 'dl'),
						this.speedItem('上传', 'traffic-speed-tx', '0 B/s', '▲', 'ul')
					]),
					h('div', { 'class': 'cmodem-traffic-chart-wrap' }, h('canvas', { 'id': 'traffic-speed-chart', 'class': 'cmodem-traffic-canvas' }, ''))
				]),
				h('div', { 'class': 'cmodem-traffic-card cmodem-traffic-speed' }, [
					h('h3', {}, '最近 7 日用量'),
					h('div', { 'class': 'cmodem-traffic-chart-wrap' }, h('canvas', { 'id': 'traffic-daily-chart', 'class': 'cmodem-traffic-canvas' }, ''))
				]),
				h('div', { 'class': 'cmodem-traffic-card cmodem-traffic-settings' }, [
					h('h3', {}, '统计设置'),
					h('div', { 'class': 'cmodem-traffic-form' }, [
						this.selectField('traffic-enabled', '启用统计', settings.enabled || '0', [['1', '启用'], ['0', '禁用']]),
						this.selectField('traffic-auto-reset', '每月自动清零', settings.auto_reset || '1', [['1', '启用'], ['0', '禁用']]),
						this.inputField('traffic-reset-day', '清零日期', settings.reset_day || '1', 'number', { min: '1', max: '31' }),
						this.selectField('traffic-save-interval', '保存间隔', settings.save_interval || '30', [['10', '10 秒'], ['30', '30 秒'], ['60', '1 分钟'], ['120', '2 分钟'], ['300', '5 分钟'], ['600', '10 分钟']])
					]),
					h('div', { 'class': 'cmodem-traffic-actions' }, [
						h('button', { 'class': 'btn cbi-button-positive', 'click': function() { self.saveSettings(); } }, '应用设置'),
						h('button', { 'class': 'btn cbi-button-reset', 'click': function() { self.resetTraffic(); } }, '清零流量')
					]),
					h('div', { 'id': 'traffic-result', 'class': 'cmodem-traffic-result' }, '')
				])
			])
		]);
	},

	totalCard: function(title, id, value, icon, tone) {
		return h('div', { 'class': 'cmodem-traffic-card cmodem-traffic-duo' }, [
			h('div', { 'class': 'cmodem-traffic-mini' }, [
				h('div', { 'class': 'cmodem-traffic-icon ' + tone }, icon),
				h('div', {}, [
					h('div', { 'class': 'cmodem-traffic-title' }, title),
					h('div', { 'id': id, 'class': 'cmodem-traffic-value ' + tone }, value)
				])
			])
		]);
	},

	speedItem: function(title, id, value, icon, tone) {
		return h('div', { 'class': 'cmodem-traffic-mini' }, [
			h('div', { 'class': 'cmodem-traffic-icon ' + tone }, icon),
			h('div', {}, [
				h('div', { 'class': 'cmodem-traffic-title' }, title),
				h('div', { 'id': id, 'class': 'cmodem-traffic-value ' + tone }, value)
			])
		]);
	},

	selectField: function(id, label, value, options) {
		return h('div', { 'class': 'cmodem-traffic-field' }, [
			h('label', { 'for': id }, label),
			h('select', { 'id': id }, options.map(function(option) {
				return h('option', { value: option[0], selected: String(value) == String(option[0]) ? 'selected' : null }, option[1]);
			}))
		]);
	},

	inputField: function(id, label, value, type, attrs) {
		attrs = attrs || {};
		attrs.id = id;
		attrs.type = type || 'text';
		attrs.value = value;
		return h('div', { 'class': 'cmodem-traffic-field' }, [
			h('label', { 'for': id }, label),
			h('input', attrs, '')
		]);
	},

	refreshAll: function() {
		this.refreshTotals();
		this.refreshSpeed();
		this.refreshDaily();
	},

	refreshTotals: function() {
		var self = this;

		if (this.totalTimer)
			window.clearTimeout(this.totalTimer);

		return fetchJson('traffic_status').then(function(data) {
			var totalRx = number(data.total_rx);
			var totalTx = number(data.total_tx);
			var total = totalRx + totalTx;
			var pctRx = total > 0 ? Math.round(totalRx / total * 100) : 50;
			var pctTx = total > 0 ? 100 - pctRx : 50;

			updateText('traffic-iface', data.wan_iface || '-');
			updateText('traffic-total', formatBytes(total));
			updateText('traffic-total-rx', formatBytes(totalRx));
			updateText('traffic-total-tx', formatBytes(totalTx));
			updateText('traffic-pct-dl', '下载 ' + pctRx + '%');
			updateText('traffic-pct-ul', '上传 ' + pctTx + '%');
			setWidth('traffic-bar-dl', pctRx);
			setWidth('traffic-bar-ul', pctTx);
		}).catch(function() {}).finally(function() {
			self.totalTimer = window.setTimeout(function() {
				self.refreshTotals();
			}, 3000);
		});
	},

	refreshSpeed: function() {
		var self = this;

		if (this.speedTimer)
			window.clearTimeout(this.speedTimer);

		return fetchJson('traffic_speed').then(function(data) {
			var rx = number(data.speed_rx);
			var tx = number(data.speed_tx);

			updateText('traffic-speed-rx', formatSpeed(rx));
			updateText('traffic-speed-tx', formatSpeed(tx));
			self.speedRx.push(rx);
			self.speedTx.push(tx);
			if (self.speedRx.length > 60) {
				self.speedRx.shift();
				self.speedTx.shift();
			}
			drawSpeedChart(document.getElementById('traffic-speed-chart'), self.speedRx, self.speedTx);
		}).catch(function() {}).finally(function() {
			self.speedTimer = window.setTimeout(function() {
				self.refreshSpeed();
			}, 1200);
		});
	},

	refreshDaily: function() {
		var self = this;

		if (this.dailyTimer)
			window.clearTimeout(this.dailyTimer);

		return fetchJson('traffic_daily', null, 20000).then(function(data) {
			drawDailyChart(document.getElementById('traffic-daily-chart'), sevenDays(data));
		}).catch(function() {}).finally(function() {
			self.dailyTimer = window.setTimeout(function() {
				self.refreshDaily();
			}, 10000);
		});
	},

	saveSettings: function() {
		var result = document.getElementById('traffic-result');
		var payload = {
			enabled: document.getElementById('traffic-enabled').value,
			auto_reset: document.getElementById('traffic-auto-reset').value,
			reset_day: document.getElementById('traffic-reset-day').value,
			save_interval: document.getElementById('traffic-save-interval').value
		};

		statusText(result, '正在保存...');
		return fetchJson('traffic_settings', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		}, 20000).then(function() {
			statusText(result, '设置已保存。', 'ok');
		}).catch(function(err) {
			statusText(result, '保存失败：' + err.message, 'error');
		});
	},

	resetTraffic: function() {
		var self = this;
		var result = document.getElementById('traffic-result');

		return ui.showModal('确认清零流量', [
			h('p', {}, '确定要清零当前流量统计吗？'),
			h('div', { 'class': 'right' }, [
				h('button', { 'class': 'btn', 'click': ui.hideModal }, '取消'),
				' ',
				h('button', { 'class': 'btn cbi-button-reset', 'click': function() {
					ui.hideModal();
					statusText(result, '正在清零...');
					fetchJson('traffic_reset', { method: 'POST' }, 20000).then(function() {
						statusText(result, '流量已清零。', 'ok');
						self.refreshAll();
					}).catch(function(err) {
						statusText(result, '清零失败：' + err.message, 'error');
					});
				} }, '清零')
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
