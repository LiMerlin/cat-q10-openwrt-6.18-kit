'use strict';
'require view';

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

function normalizeSmsIndexes(value) {
	var indexes = [];

	function add(item) {
		if (item === null || item === undefined)
			return;

		if (Array.isArray(item)) {
			for (var i = 0; i < item.length; i++)
				add(item[i]);
			return;
		}

		String(item).split(/[^0-9]+/).forEach(function(part) {
			if (!part)
				return;
			var index = String(parseInt(part, 10));
			if (indexes.indexOf(index) < 0)
				indexes.push(index);
		});
	}

	add(value);
	return indexes;
}

function style() {
	return h('style', {}, [
		'.cmodem-sms-page{max-width:1200px;margin:0 auto;padding:16px 18px 24px;box-sizing:border-box;background:linear-gradient(180deg,#eef9ff 0%,#f7fbff 40%,#ffffff 100%)}',
		'.cbi-page-actions{display:none!important}',
		'.cmodem-sms-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px}',
		'.cmodem-sms-head h2{margin:0;font-size:22px;font-weight:900;color:#111827}',
		'.cmodem-sms-head .cmodem-sms-sub{margin-top:4px;color:#6b7280;font-size:13px}',
		'.cmodem-sms-card{background:#fff;border-left:4px solid #35bfd1;border-radius:10px;box-shadow:0 10px 28px rgba(15,23,42,.08);padding:16px;box-sizing:border-box;margin-bottom:14px}',
		'.cmodem-sms-card h3{font-size:18px;font-weight:900;margin:0 0 12px;color:#111827}',
		'.cmodem-sms-form{display:grid;grid-template-columns:1fr 2fr;gap:12px}',
		'.cmodem-sms-field{min-width:0}',
		'.cmodem-sms-field label{display:block;margin:0 0 6px;font-size:13px;font-weight:800;color:#667085}',
		'.cmodem-sms-field input,.cmodem-sms-field select,.cmodem-sms-field textarea{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#fff;font-size:14px}',
		'.cmodem-sms-field[data-hidden="1"]{display:none}',
		'.cmodem-sms-field textarea{min-height:132px;resize:vertical}',
		'.cmodem-sms-forward-form{display:grid;grid-template-columns:1fr;gap:12px}',
		'.cmodem-sms-forward-section{border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;padding:12px;box-sizing:border-box}',
		'.cmodem-sms-forward-section[data-hidden="1"]{display:none}',
		'.cmodem-sms-forward-section h4{margin:0 0 10px;font-size:14px;font-weight:900;color:#0f172a}',
		'.cmodem-sms-forward-section[data-type="phone"]{border-color:#bfdbfe;background:#eff6ff}',
		'.cmodem-sms-forward-section[data-type="serverchan"]{border-color:#bae6fd;background:#f0f9ff}',
		'.cmodem-sms-forward-section[data-type="email"]{border-color:#bbf7d0;background:#f0fdf4}',
		'.cmodem-sms-forward-section-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;align-items:end}',
		'.cmodem-sms-forward-form .cmodem-sms-field input,.cmodem-sms-forward-form .cmodem-sms-field select{min-height:38px}',
		'.cmodem-sms-rule-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:12px;padding:12px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc}',
		'.cmodem-sms-check{display:flex;align-items:center;gap:8px;min-height:38px;font-weight:800;color:#334155}',
		'.cmodem-sms-check input{width:16px;height:16px;margin:0}',
		'.cmodem-sms-combo-options{display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center;min-height:38px;padding:7px 10px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc}',
		'.cmodem-sms-combo-options .cmodem-sms-check{min-height:24px;line-height:24px;white-space:nowrap}',
		'.cmodem-sms-forward-form .cmodem-sms-combo-options input[type="checkbox"]{width:16px!important;height:16px!important;min-height:16px!important;padding:0!important;flex:0 0 16px}',
		'.cmodem-sms-rule-field label{display:block;margin:0 0 6px;font-size:13px;font-weight:800;color:#667085}',
		'.cmodem-sms-rule-field input,.cmodem-sms-rule-field select{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;background:#fff;font-size:14px}',
		'.cmodem-sms-rule-field[data-hidden="1"]{display:none}',
		'.cmodem-sms-cleanup-warning,.cmodem-sms-forward-warning{grid-column:1/-1;color:#dc2626;font-size:13px;font-weight:800;line-height:1.55}',
		'.cmodem-sms-card>.cmodem-sms-forward-warning{margin:-4px 0 12px}',
		'.cmodem-sms-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}',
		'.cmodem-sms-actions .btn{border-radius:8px;font-weight:800;min-height:34px}',
		'.cmodem-sms-note{margin-top:8px;color:#6b7280;font-size:12px;line-height:1.5}',
		'.cmodem-sms-help-link{display:inline-block;margin-top:8px;margin-right:14px;color:#0b8bdc;font-size:12px;font-weight:800;text-decoration:none}',
		'.cmodem-sms-help-link:hover{text-decoration:underline}',
		'.cmodem-sms-status{margin-top:10px;padding:10px 12px;border-radius:8px;background:#f8fafc;color:#334155;border:1px solid #e2e8f0;white-space:pre-wrap;word-break:break-word}',
		'.cmodem-sms-status[data-state="error"]{background:#fff1f2;color:#b91c1c;border-color:#fecdd3}',
		'.cmodem-sms-toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;flex-wrap:wrap}',
		'.cmodem-sms-toolbar-info{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:flex-end}',
		'.cmodem-sms-live{color:#0f766e;background:#ecfeff;border:1px solid #a5f3fc;border-radius:999px;padding:3px 8px;font-size:12px;font-weight:800;white-space:nowrap}',
		'.cmodem-sms-live[data-state="error"]{color:#b91c1c;background:#fff1f2;border-color:#fecdd3}',
		'.cmodem-sms-toolbar .cmodem-sms-storage{display:flex;align-items:center;gap:7px;color:#94a3b8;font-size:13px;font-weight:800}',
		'.cmodem-sms-storage-bar{width:64px;height:5px;border-radius:999px;background:#eef2f7;overflow:hidden}',
		'.cmodem-sms-storage-fill{display:block;height:100%;width:0;background:#2f80ed;border-radius:999px}',
		'.cmodem-sms-storage-mode{display:flex;align-items:center;gap:7px;flex-wrap:wrap;color:#64748b;font-size:13px;font-weight:800}',
		'.cmodem-sms-storage-mode select{min-width:78px;height:30px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;padding:0 8px}',
		'.cmodem-sms-storage-mode .btn{min-height:30px;border-radius:8px;font-weight:800;padding:0 10px}',
		'.cmodem-sms-toolbar .cmodem-sms-summary{color:#475569;font-size:13px}',
		'.cmodem-sms-thread-layout{display:grid;grid-template-columns:1fr;min-height:0;border:0;border-radius:0;overflow:visible;background:transparent;gap:0}',
		'.cmodem-sms-contact-pane{min-width:0;border:1px solid #d6e0ee;border-radius:10px;overflow:hidden;background:#fff;box-shadow:0 6px 18px rgba(15,23,42,.07)}',
		'.cmodem-sms-pane-title{min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px 6px 14px;border-bottom:1px solid #d6e0ee;font-size:13px;font-weight:900;color:#334155;background:#f8fafc;box-sizing:border-box}',
		'.cmodem-sms-pane-title-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end}',
		'.cmodem-sms-pane-title-actions .btn{min-height:28px;border-radius:7px;padding:0 8px;font-size:12px;font-weight:800}',
		'.cmodem-sms-contact-status{max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#64748b;font-size:12px;font-weight:800}',
		'.cmodem-sms-contact-status[data-state="ok"]{color:#15803d}',
		'.cmodem-sms-contact-status[data-state="error"]{color:#dc2626}',
		'.cmodem-sms-contact-list{height:auto;max-height:none;overflow:auto}',
		'.cmodem-sms-contact{width:100%;display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:12px 14px 12px 10px;border:0;border-left:4px solid transparent;border-bottom:1px solid #e5e7eb;background:transparent;text-align:left;cursor:pointer;color:#0f172a;box-sizing:border-box}',
		'.cmodem-sms-contact:hover{background:#e0f2fe}',
		'.cmodem-sms-contact[data-selected="1"]{background:#dbeafe;border-left-color:#2f80ed}',
		'.cmodem-sms-contact[data-contact-checked="1"]{background:#eff6ff;border-left-color:#60a5fa}',
		'.cmodem-sms-contact-check{width:16px;height:16px;flex:0 0 16px;margin:2px 0 0 2px;accent-color:#1677ff}',
		'.cmodem-sms-contact-main{min-width:0;flex:1}',
		'.cmodem-sms-contact-number{font-size:14px;font-weight:900;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
		'.cmodem-sms-contact-preview{margin-top:4px;color:#64748b;font-size:12px;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
		'.cmodem-sms-contact-meta{display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex:0 0 auto}',
		'.cmodem-sms-contact-time{color:#94a3b8;font-size:11px;white-space:nowrap}',
		'.cmodem-sms-unread-badge{min-width:18px;height:18px;line-height:18px;border-radius:999px;background:#ef4444;color:#fff;text-align:center;font-size:11px;font-weight:900;padding:0 5px;box-sizing:border-box}',
		'.cmodem-sms-thread-pane{min-width:0;display:flex;flex-direction:column;border:1px solid #d6e0ee;border-radius:10px;overflow:hidden;background:#fff;box-shadow:0 6px 18px rgba(15,23,42,.07)}',
		'.cmodem-sms-thread-head{height:44px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 14px;border-bottom:1px solid #d6e0ee;background:#f8fafc}',
		'.cmodem-sms-thread-back{display:inline-flex;align-items:center;justify-content:center;min-height:30px;border-radius:8px;font-weight:800;padding:0 10px}',
		'.cmodem-sms-thread-title{min-width:0;flex:1;font-size:14px;font-weight:900;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
		'.cmodem-sms-thread-count{color:#94a3b8;font-size:12px;font-weight:800;white-space:nowrap}',
		'.cmodem-sms-thread-body{height:476px;overflow:auto;padding:16px;background:#f8fafc;box-sizing:border-box}',
		'.cmodem-sms-message{display:flex;margin-bottom:14px}',
		'.cmodem-sms-message.in{justify-content:flex-start}',
		'.cmodem-sms-message.out{justify-content:flex-end}',
		'.cmodem-sms-message-inner{max-width:74%;display:flex;flex-direction:column;gap:5px}',
		'.cmodem-sms-message.out .cmodem-sms-message-inner{align-items:flex-end}',
		'.cmodem-sms-message-meta{display:flex;align-items:center;gap:8px;color:#94a3b8;font-size:12px}',
		'.cmodem-sms-message.out .cmodem-sms-message-meta{flex-direction:row-reverse}',
		'.cmodem-sms-bubble{white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;border-radius:16px;padding:11px 14px;line-height:1.55;box-shadow:0 1px 2px rgba(15,23,42,.08)}',
		'.cmodem-sms-message.in .cmodem-sms-bubble{background:#fff;color:#0f172a;border:1px solid #e2e8f0;border-bottom-left-radius:4px}',
		'.cmodem-sms-message.out .cmodem-sms-bubble{background:#1890ff;color:#fff;border-bottom-right-radius:4px}',
		'.cmodem-sms-message-actions{display:flex;gap:8px;flex-wrap:wrap}',
		'.cmodem-sms-message.out .cmodem-sms-message-actions{justify-content:flex-end}',
		'.cmodem-sms-message-actions .btn{min-height:28px;border-radius:8px;font-weight:800;padding:0 9px}',
		'.cmodem-sms-thread-composer{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end;padding:10px 12px;border-top:1px solid #e5e7eb;background:#fff}',
		'.cmodem-sms-thread-composer textarea{width:100%;min-height:44px;max-height:140px;resize:vertical;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:9px 10px;background:#fff;font-size:14px;line-height:1.5}',
		'.cmodem-sms-thread-composer textarea:disabled{background:#f8fafc;color:#94a3b8}',
		'.cmodem-sms-thread-composer .btn{min-height:44px;border-radius:8px;font-weight:800;padding:0 18px}',
		'.cmodem-sms-thread-reply-status{grid-column:1/-1;min-height:28px;display:flex;align-items:center;padding:0 10px;border-radius:8px;background:#f8fafc;color:#334155;border:1px solid #e2e8f0;font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
		'.cmodem-sms-thread-reply-status:empty{display:none}',
		'.cmodem-sms-thread-reply-status[data-state="error"]{background:#fff1f2;color:#b91c1c;border-color:#fecdd3}',
		'.cmodem-sms-thread-layout[data-mobile-view="list"] .cmodem-sms-thread-pane{display:none}',
		'.cmodem-sms-thread-layout[data-mobile-view="list"]+.cmodem-sms-bulk-actions{display:none}',
		'.cmodem-sms-thread-layout[data-mobile-view="thread"] .cmodem-sms-contact-pane{display:none}',
		'.cmodem-sms-table-wrap{overflow:auto;border:1px solid #e5e7eb;border-radius:10px}',
		'.cmodem-sms-table{width:100%;border-collapse:separate!important;border-spacing:0!important;table-layout:fixed;min-width:1040px;background:#fff}',
		'.cmodem-sms-table thead{display:table-header-group!important;position:static!important;float:none!important;transform:none!important}',
		'.cmodem-sms-table tbody{display:table-row-group!important;position:static!important;float:none!important;transform:none!important}',
		'.cmodem-sms-table tr{display:table-row!important;position:static!important;float:none!important;transform:none!important}',
		'.cmodem-sms-table th,.cmodem-sms-table td{display:table-cell!important;position:static!important;float:none!important;transform:none!important;padding:12px 14px;border-bottom:1px solid #eef2f7;text-align:left;vertical-align:top;line-height:1.55;background-clip:padding-box}',
		'.cmodem-sms-table th{font-size:13px;background:#f8fafc;color:#334155;font-weight:900;white-space:nowrap}',
		'.cmodem-sms-table td{font-size:13px;color:#334155;background:#fff}',
		'.cmodem-sms-table th:nth-child(1),.cmodem-sms-table td:nth-child(1){width:44px;text-align:center}',
		'.cmodem-sms-table th:nth-child(2),.cmodem-sms-table td:nth-child(2){width:64px}',
		'.cmodem-sms-table th:nth-child(3),.cmodem-sms-table td:nth-child(3){width:92px}',
		'.cmodem-sms-table th:nth-child(4),.cmodem-sms-table td:nth-child(4){width:170px}',
		'.cmodem-sms-table th:nth-child(5),.cmodem-sms-table td:nth-child(5){width:190px}',
		'.cmodem-sms-table th:nth-child(6),.cmodem-sms-table td:nth-child(6){width:96px}',
		'.cmodem-sms-table th:nth-child(7),.cmodem-sms-table td:nth-child(7){width:116px}',
		'.cmodem-sms-table th:nth-child(8),.cmodem-sms-table td:nth-child(8){width:90px}',
		'.cmodem-sms-table tr:last-child td{border-bottom:0}',
		'.cmodem-sms-main-row{cursor:default}',
		'.cmodem-sms-table tr.cmodem-sms-detail-row{display:none!important}',
		'.cmodem-sms-table tr.cmodem-sms-detail-row[data-open="1"]{display:table-row!important}',
		'.cmodem-sms-detail{padding:14px 16px!important;background:#f8fafc!important}',
		'.cmodem-sms-detail-box{white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;border:1px solid #e2e8f0;border-radius:8px;background:#fff;padding:12px;line-height:1.65;color:#1f2937}',
		'.cmodem-sms-msg-toggle{border:1px solid #bae6fd;background:#f0f9ff;color:#0284c7;border-radius:8px;font-weight:800;min-height:30px;padding:0 10px;cursor:pointer}',
		'.cmodem-sms-select,.cmodem-sms-select-all{width:16px;height:16px;margin:0}',
		'.cmodem-sms-muted{color:#94a3b8}',
		'.cmodem-sms-empty{padding:30px 12px;text-align:center;color:#64748b}',
		'.cmodem-sms-chip{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:800;background:#ecfeff;color:#0891b2;border:1px solid #a5f3fc}',
		'.cmodem-sms-chip.in{background:#eff6ff;color:#2563eb;border-color:#bfdbfe}',
		'.cmodem-sms-chip.out{background:#f0fdf4;color:#16a34a;border-color:#bbf7d0}',
		'.cmodem-sms-chip.unread{background:#fff7ed;color:#ea580c;border-color:#fed7aa}',
		'.cmodem-sms-chip.read{background:#f1f5f9;color:#475569;border-color:#cbd5e1}',
		'.cmodem-sms-chip.unknown{background:#f8fafc;color:#64748b;border-color:#e2e8f0}',
		'.cmodem-sms-row-actions{display:flex;gap:8px;flex-wrap:wrap}',
		'.cmodem-sms-row-actions .btn{min-height:30px;border-radius:8px;font-weight:800;padding:0 10px}',
		'.cmodem-sms-bulk-actions{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:12px}',
		'.cmodem-sms-bulk-actions .btn{border-radius:8px;font-weight:800;min-height:34px}',
		'.cmodem-sms-bulk-status{flex:1;min-height:34px;display:flex;align-items:center;padding:0 10px;border-radius:8px;background:#f8fafc;color:#334155;border:1px solid #e2e8f0;font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
		'.cmodem-sms-bulk-status:empty{display:none}',
		'.cmodem-sms-bulk-status[data-state="error"]{background:#fff1f2;color:#b91c1c;border-color:#fecdd3}',
		'@media (max-width:860px){.cmodem-sms-form,.cmodem-sms-forward-form{grid-template-columns:1fr}#cmodem-sms-combo-field,#cmodem-sms-serverchan-sendkey-field{grid-column:auto}.cmodem-sms-table{min-width:760px}.cmodem-sms-thread-body{height:420px}.cmodem-sms-message-inner{max-width:88%}.cmodem-sms-pane-title{align-items:flex-start}.cmodem-sms-pane-title-actions{max-width:70%}}',
		'@media (max-width:600px){.cmodem-sms-page{padding:10px}.cmodem-sms-card{padding:12px}.cmodem-sms-thread-composer{grid-template-columns:1fr}.cmodem-sms-thread-composer .btn{width:100%}}'
	].join(''));
}

function fetchWithTimeout(url, options, timeoutMs) {
	var controller = window.AbortController ? new AbortController() : null;
	var timer;
	var raceTimer;
	var request;

	options = options || {};
	timeoutMs = timeoutMs || 20000;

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

function toggleMessageDetail(key) {
	var row = document.getElementById('cmodem-sms-detail-' + key);
	var btn = document.getElementById('cmodem-sms-toggle-' + key);
	var open;

	if (!row)
		return;

	open = row.getAttribute('data-open') == '1';
	row.setAttribute('data-open', open ? '0' : '1');

	if (btn)
		btn.textContent = open ? '查看内容' : '收起内容';

	return !open;
}

function normalizeMessages(payload) {
	var input = payload && payload.messages;
	var keys;

	if (Array.isArray(input))
		return input;

	if (input && typeof input == 'object') {
		keys = Object.keys(input).sort(function(a, b) {
			var na = Number(a);
			var nb = Number(b);

			if (isNaN(na) || isNaN(nb))
				return String(a).localeCompare(String(b));

			return na - nb;
		});

		return keys.map(function(key) {
			return input[key];
		}).filter(function(item) {
			return item && typeof item == 'object';
		});
	}

	return [];
}

function normalizePhoneNumber(phoneNumber) {
	var normalizedNumber = String(phoneNumber || '').trim().replace(/^\+/, '');
	var remainingDigits;
	var digitsOnly;

	if (!normalizedNumber)
		return '';

	if (normalizedNumber.indexOf('86') === 0 && normalizedNumber.length > 2) {
		remainingDigits = normalizedNumber.substring(2);
		if (/^\d+$/.test(remainingDigits))
			return remainingDigits;
	}

	if (/^\d+$/.test(normalizedNumber))
		return normalizedNumber;

	digitsOnly = normalizedNumber.replace(/\D/g, '');
	if (digitsOnly.length > 0)
		return digitsOnly;

	return normalizedNumber;
}

function smsDirection(item) {
	return String((item && item.type) || (item && item.sender ? 'in' : 'out')).toLowerCase();
}

function smsIsOutgoing(direction) {
	return direction == 'sent' || direction == 'out' || direction == 'submitted' || direction == 'sending';
}

function smsMessageNumber(item, direction) {
	if (smsIsOutgoing(direction))
		return String((item && (item.receiver || item.number || item.sender)) || '').trim();
	return String((item && (item.number || item.sender || item.receiver)) || '').trim();
}

function smsTimeValue(value) {
	var raw = String(value || '').trim();
	var parsed;

	if (!raw)
		return 0;

	parsed = Date.parse(raw.replace(/-/g, '/'));
	return isNaN(parsed) ? 0 : parsed;
}

function smsReadFlag(item, isOutgoing) {
	var value;

	if (isOutgoing)
		return true;

	if (!item)
		return false;

	value = item.is_read;
	if (value === undefined)
		value = item.isRead;
	if (value === undefined)
		value = item.read_status;

	if (value === true)
		return true;
	if (value === false || value === undefined || value === null)
		return false;

	value = String(value).toLowerCase();
	return value == '1' || value == 'true' || value == 'read' || value == 'yes';
}

function smsPreparedMessage(item) {
	var indexes = normalizeSmsIndexes([
		item && item.message_indexes,
		item && item.indexes,
		item && item.index,
		item && item.message_index
	]);
	var indexText = indexes.length ? indexes.join(',') : '-';
	var direction = smsDirection(item || {});
	var number = smsMessageNumber(item || {}, direction);
	var normalizedNumber = normalizePhoneNumber(number);
	var content = (item && (item.content || item.text)) || '';
	var time = (item && item.time) || '-';
	var rawKey = indexText != '-' ? indexText : [number, time, content].join('|');
	var key = String(rawKey || Math.random()).replace(/[^A-Za-z0-9_-]/g, '_');
	var isOutgoing = smsIsOutgoing(direction);
	var isRead = smsReadFlag(item, isOutgoing);
	var isLocal = !!(item && (item.local_message || item.source == 'local' || item.local_id));

	return {
		item: item || {},
		indexes: indexes,
		indexText: indexText,
		selectValue: indexes.join(','),
		direction: direction,
		isOutgoing: isOutgoing,
		number: number,
		normalizedNumber: normalizedNumber,
		threadKey: normalizedNumber || (number ? ('raw:' + number) : '__unknown__'),
		displayNumber: number || '未知号码',
		content: content,
		time: time,
		timeValue: smsTimeValue(time),
		key: key,
		readKey: String((item && item.read_key) || ''),
		isRead: isRead,
		isLocal: isLocal,
		canReply: !isOutgoing && !!number
	};
}

function buildSmsThreads(messages) {
	var map = {};
	var threads = [];

	messages.forEach(function(item) {
		var msg = smsPreparedMessage(item);
		var thread = map[msg.threadKey];

		if (!thread) {
			thread = {
				key: msg.threadKey,
				displayNumber: msg.displayNumber,
				messages: [],
				unreadCount: 0,
				latestTimeValue: 0,
				latestTime: '-',
				latestContent: ''
			};
			map[msg.threadKey] = thread;
			threads.push(thread);
		}

		thread.messages.push(msg);
		if (!msg.isOutgoing && !msg.isRead)
			thread.unreadCount++;

		if (msg.timeValue >= thread.latestTimeValue) {
			thread.latestTimeValue = msg.timeValue;
			thread.latestTime = msg.time;
			thread.latestContent = msg.content;
			if (msg.number)
				thread.displayNumber = msg.displayNumber;
		}
	});

	threads.sort(function(a, b) {
		return b.latestTimeValue - a.latestTimeValue;
	});

	return {
		list: threads,
		map: map
	};
}

function renderSmsStorage(node, used, total) {
	var percent = 0;

	if (!node)
		return;

	used = Number(used || 0);
	total = Number(total || 0);

	if (total > 0)
		percent = Math.max(0, Math.min(100, Math.round((used / total) * 100)));

	node.innerHTML = '';
	node.appendChild(h('span', {}, total > 0 ? (used + '/' + total) : ('已用 ' + used + ' 条')));
	node.appendChild(h('span', { 'class': 'cmodem-sms-storage-bar' }, [
		h('span', { 'class': 'cmodem-sms-storage-fill', 'style': 'width:' + percent + '%' }, '')
	]));
}

function normalizeStorageMode(mode) {
	var value = mode;

	if (mode && typeof mode == 'object')
		value = mode.name !== undefined ? mode.name : mode.storage;

	if (value === 0 || value === '0') return 'SIM';
	if (value === 1 || value === '1') return 'ME';
	if (value === 4 || value === '4') return 'MT';

	value = String(value || '').toUpperCase();
	if (value == 'SIM' || value == 'ME' || value == 'MT')
		return value;

	return '';
}

function storageModeLabel(mode) {
	var name = normalizeStorageMode(mode);

	if (name == 'SIM') return 'SIM卡';
	if (name == 'ME') return '模组存储';
	if (name == 'MT') return '全部存储';

	return '';
}

function renderSmsStorageMode(mode) {
	var name = normalizeStorageMode(mode);
	var label = document.getElementById('cmodem-sms-storage-mode-current');
	var select = document.getElementById('cmodem-sms-storage-mode');

	if (label)
		label.textContent = name ? ('当前位置：' + storageModeLabel(name)) : '当前位置：未知';
	if (select && name)
		select.value = name;
}

function smsEventKey(event) {
	return [
		event && event.message_index !== undefined ? event.message_index : '',
		event && event.time !== undefined ? event.time : '',
		event && event.content !== undefined ? event.content : ''
	].join('|');
}

return view.extend({
	smsApiUrl: function(method) {
		return L.url('admin/modem/cmodem/api') + '?method=' + encodeURIComponent(method);
	},

	setLiveStatus: function(text, state) {
		var node = document.getElementById('cmodem-sms-live-status');
		if (!node)
			return;
		node.setAttribute('data-state', state || 'ok');
		node.textContent = text || '';
	},

	startSmsEventPolling: function() {
		var self = this;

		if (window.cmodemSmsEventPoller)
			window.clearInterval(window.cmodemSmsEventPoller);

		self.smsEventSeen = {};
		self.smsEventPollBusy = false;
		self.smsLastFullRefresh = Date.now();

		function refreshMessagesFallback(now) {
			if (now - (self.smsLastFullRefresh || 0) < 10000)
				return Promise.resolve();
			self.smsLastFullRefresh = now;
			return self.loadMessages({ silent: true });
		}

		function pruneSeen() {
			var keys = Object.keys(self.smsEventSeen || {});
			if (keys.length <= 500)
				return;
			keys.sort(function(a, b) {
				return (self.smsEventSeen[b] || 0) - (self.smsEventSeen[a] || 0);
			}).slice(500).forEach(function(key) {
				delete self.smsEventSeen[key];
			});
		}

		function pollEvents() {
			if (!document.getElementById('cmodem-sms-thread-body')) {
				window.clearInterval(window.cmodemSmsEventPoller);
				window.cmodemSmsEventPoller = null;
				return;
			}

			if (self.smsEventPollBusy)
				return;

			self.smsEventPollBusy = true;
			fetchWithTimeout(self.smsApiUrl('get_sms_events'), {
				method: 'GET',
				credentials: 'include'
			}, 8000).then(function(res) {
				return res.json().catch(function() {
					return { code: res.status, result: res.statusText || 'get sms events failed' };
				}).then(function(json) {
					if (!res.ok || (json && json.code && json.code >= 400))
						throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
					return json;
				});
			}).then(function(json) {
				var events = Array.isArray(json && json.events) ? json.events : [];
				var now = Date.now();
				var newEvents = [];

				events.forEach(function(event) {
					var key = smsEventKey(event);
					if (!key)
						return;
					if (!self.smsEventSeen[key])
						newEvents.push(key);
				});

				if (!newEvents.length)
					return refreshMessagesFallback(now);

				newEvents.forEach(function(key) {
					self.smsEventSeen[key] = now;
				});
				pruneSeen();
				self.setLiveStatus('收到新短信，正在刷新...', 'ok');
				return self.loadMessages({ silent: true }).then(function() {
					self.setLiveStatus('已自动刷新', 'ok');
				});
			}).catch(function(err) {
				self.setLiveStatus('短信事件监听异常：' + err.message, 'error');
			}).finally(function() {
				self.smsEventPollBusy = false;
			});
		}

		self.setLiveStatus('新短信监听中', 'ok');
		window.cmodemSmsEventPoller = window.setInterval(pollEvents, 3000);
		pollEvents();
	},

	markMessageRead: function(readKey, key) {
		var self = this;

		if (!readKey)
			return Promise.resolve();

		return fetchWithTimeout(self.smsApiUrl('mark_sms_read'), {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
			body: 'key=' + encodeURIComponent(readKey)
		}, 10000).then(function(res) {
			return res.json().catch(function() {
				return { code: res.status, result: res.statusText || 'mark sms read failed' };
			}).then(function(json) {
				if (!res.ok || (json && json.code && json.code >= 400))
					throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
				return json;
			});
		}).then(function() {
			var node = document.getElementById('cmodem-sms-read-' + key);
			if (node) {
				node.className = 'cmodem-sms-chip read';
				node.textContent = '已读';
			}
		}).catch(function(err) {
			self.setStatus('保存已读状态失败：' + err.message, 'error');
		});
	},

	setStatus: function(text, state) {
		var node = document.getElementById('cmodem-sms-status');
		if (!node)
			return;
		node.setAttribute('data-state', state || 'ok');
		node.textContent = text || '';
	},

	setBulkStatus: function(text, state) {
		var node = document.getElementById('cmodem-sms-bulk-status');
		var contactNode = document.getElementById('cmodem-sms-contact-status');
		if (node) {
			node.setAttribute('data-state', state || 'ok');
			node.textContent = text || '';
		}
		if (contactNode) {
			contactNode.setAttribute('data-state', state || 'ok');
			contactNode.textContent = text || '';
		}
	},

	setLoading: function(flag) {
		var btn = document.getElementById('cmodem-sms-refresh');
		if (btn)
			btn.disabled = !!flag;
	},

	setForwardStatus: function(text, state) {
		var node = document.getElementById('cmodem-sms-forward-status');
		if (!node)
			return;
		node.setAttribute('data-state', state || 'ok');
		node.textContent = text || '';
	},

	setCleanupStatus: function(text, state) {
		var node = document.getElementById('cmodem-sms-cleanup-status');
		if (!node)
			return;
		node.setAttribute('data-state', state || 'ok');
		node.textContent = text || '';
	},

	setConfigStatus: function(target, text, state) {
		if (target == 'cleanup')
			this.setCleanupStatus(text, state);
		else
			this.setForwardStatus(text, state);
	},

	updateForwardModeFields: function() {
		var mode = document.getElementById('cmodem-sms-forward-mode');
		var comboField = document.getElementById('cmodem-sms-combo-field');
		var phoneSection = document.getElementById('cmodem-sms-phone-section');
		var serverchanSection = document.getElementById('cmodem-sms-serverchan-section');
		var emailSection = document.getElementById('cmodem-sms-email-section');
		var phoneCheck = document.getElementById('cmodem-sms-combo-phone');
		var serverchanCheck = document.getElementById('cmodem-sms-combo-serverchan');
		var emailCheck = document.getElementById('cmodem-sms-combo-email');
		var phoneField = document.getElementById('cmodem-sms-forward-number-field');
		var serverchanField = document.getElementById('cmodem-sms-serverchan-sendkey-field');
		var emailFields = document.querySelectorAll('.cmodem-sms-email-field');
		var value = mode ? mode.value : 'none';
		var isCombo = value == 'combo';
		var showPhone = value == 'phone' || (isCombo && phoneCheck && phoneCheck.checked);
		var showServerchan = value == 'serverchan' || (isCombo && serverchanCheck && serverchanCheck.checked);
		var showEmail = value == 'email' || (isCombo && emailCheck && emailCheck.checked);
		var i;

		if (comboField)
			comboField.setAttribute('data-hidden', isCombo ? '0' : '1');
		if (phoneSection)
			phoneSection.setAttribute('data-hidden', showPhone ? '0' : '1');
		if (serverchanSection)
			serverchanSection.setAttribute('data-hidden', showServerchan ? '0' : '1');
		if (emailSection)
			emailSection.setAttribute('data-hidden', showEmail ? '0' : '1');
		if (phoneField)
			phoneField.setAttribute('data-hidden', showPhone ? '0' : '1');
		if (serverchanField)
			serverchanField.setAttribute('data-hidden', showServerchan ? '0' : '1');
		for (i = 0; i < emailFields.length; i++)
			emailFields[i].setAttribute('data-hidden', showEmail ? '0' : '1');
	},

	updateDeleteRuleFields: function() {
		var deleteRule = document.getElementById('cmodem-sms-delete-rule');
		var thresholdField = document.getElementById('cmodem-sms-cleanup-threshold-field');
		var keepField = document.getElementById('cmodem-sms-cleanup-keep-field');
		var showThreshold = deleteRule && deleteRule.value == 'low_space_forwarded_oldest';
		var showKeep = deleteRule && (deleteRule.value == 'low_space_forwarded_oldest' || deleteRule.value == 'archive_local_oldest');

		if (thresholdField)
			thresholdField.setAttribute('data-hidden', showThreshold ? '0' : '1');
		if (keepField)
			keepField.setAttribute('data-hidden', showKeep ? '0' : '1');
	},

	setForwardForm: function(payload) {
		var mode = document.getElementById('cmodem-sms-forward-mode');
		var number = document.getElementById('cmodem-sms-forward-number');
		var deleteRule = document.getElementById('cmodem-sms-delete-rule');
		var cleanupThreshold = document.getElementById('cmodem-sms-cleanup-threshold');
		var cleanupKeep = document.getElementById('cmodem-sms-cleanup-keep');
		var serverchanSendkey = document.getElementById('cmodem-sms-serverchan-sendkey');
		var phoneCheck = document.getElementById('cmodem-sms-combo-phone');
		var serverchanCheck = document.getElementById('cmodem-sms-combo-serverchan');
		var emailCheck = document.getElementById('cmodem-sms-combo-email');
		var emailSmtpServer = document.getElementById('cmodem-sms-email-smtp-server');
		var emailSmtpPort = document.getElementById('cmodem-sms-email-smtp-port');
		var emailSmtpSecurity = document.getElementById('cmodem-sms-email-smtp-security');
		var emailSmtpUser = document.getElementById('cmodem-sms-email-smtp-user');
		var emailSmtpPassword = document.getElementById('cmodem-sms-email-smtp-password');
		var emailFrom = document.getElementById('cmodem-sms-email-from');
		var emailTo = document.getElementById('cmodem-sms-email-to');
		var emailSubject = document.getElementById('cmodem-sms-email-subject');
		var active = payload && payload.forward_enable;
		var pushActive = payload && payload.serverchan_enable;
		var emailActive = payload && payload.email_enable;
		var activeCount = (active ? 1 : 0) + (pushActive ? 1 : 0) + (emailActive ? 1 : 0);
		var rule = payload && payload.delete_rule;
		var forwardMode = 'none';

		if (!rule) {
			if (payload && payload.auto_delete_forwarded)
				rule = 'forward_success_oldest';
			else if (payload && payload.archive_cleanup_enable)
				rule = 'archive_local_oldest';
			else if (payload && payload.cleanup_enable)
				rule = 'low_space_forwarded_oldest';
			else
				rule = 'archive_local_oldest';
		}

		if (activeCount > 1)
			forwardMode = 'combo';
		else if (active)
			forwardMode = 'phone';
		else if (pushActive)
			forwardMode = 'serverchan';
		else if (emailActive)
			forwardMode = 'email';

		if (mode)
			mode.value = forwardMode;
		if (phoneCheck)
			phoneCheck.checked = !!active;
		if (serverchanCheck)
			serverchanCheck.checked = !!pushActive;
		if (emailCheck)
			emailCheck.checked = !!emailActive;
		if (number)
			number.value = active && payload && payload.forward_number ? payload.forward_number : '';
		if (deleteRule)
			deleteRule.value = rule;
		if (cleanupThreshold)
			cleanupThreshold.value = payload && payload.cleanup_threshold !== undefined ? payload.cleanup_threshold : 90;
		if (cleanupKeep)
			cleanupKeep.value = payload && payload.cleanup_keep !== undefined ? payload.cleanup_keep : (rule == 'archive_local_oldest' ? 0 : 20);
		if (serverchanSendkey)
			serverchanSendkey.value = payload && payload.serverchan_sendkey ? payload.serverchan_sendkey : '';
		if (emailSmtpServer)
			emailSmtpServer.value = payload && payload.email_smtp_server ? payload.email_smtp_server : '';
		if (emailSmtpPort)
			emailSmtpPort.value = payload && payload.email_smtp_port !== undefined ? payload.email_smtp_port : 587;
		if (emailSmtpSecurity)
			emailSmtpSecurity.value = payload && payload.email_smtp_security ? payload.email_smtp_security : 'starttls';
		if (emailSmtpUser)
			emailSmtpUser.value = payload && payload.email_smtp_user ? payload.email_smtp_user : '';
		if (emailSmtpPassword)
			emailSmtpPassword.value = payload && payload.email_smtp_password ? payload.email_smtp_password : '';
		if (emailFrom)
			emailFrom.value = payload && payload.email_from ? payload.email_from : '';
		if (emailTo)
			emailTo.value = payload && payload.email_to ? payload.email_to : '';
		if (emailSubject)
			emailSubject.value = payload && payload.email_subject ? payload.email_subject : 'CModem SMS';
		this.updateForwardModeFields();
		this.updateDeleteRuleFields();
		this.setForwardStatus((active || pushActive || emailActive) ? '转发功能已配置' : '转发功能未启用', 'ok');
		this.setCleanupStatus('自动清理规则已读取', 'ok');
	},

	loadForwardConfig: function() {
		var self = this;

		return fetchWithTimeout(self.smsApiUrl('get_sms_forward'), {
			method: 'GET',
			credentials: 'include'
		}, 10000).then(function(res) {
			return res.json().catch(function() {
				return { code: res.status, result: res.statusText || 'get sms forward failed' };
			}).then(function(json) {
				if (!res.ok || (json && json.code && json.code >= 400))
					throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
				return json;
			});
		}).then(function(json) {
			self.setForwardForm(json || {});
		}).catch(function(err) {
			self.setForwardStatus('读取短信转发状态失败：' + err.message, 'error');
		});
	},

	applyForwardConfig: function(statusTarget) {
		var self = this;
		var mode = document.getElementById('cmodem-sms-forward-mode');
		var number = document.getElementById('cmodem-sms-forward-number');
		var deleteRule = document.getElementById('cmodem-sms-delete-rule');
		var cleanupThreshold = document.getElementById('cmodem-sms-cleanup-threshold');
		var cleanupKeep = document.getElementById('cmodem-sms-cleanup-keep');
		var serverchanSendkey = document.getElementById('cmodem-sms-serverchan-sendkey');
		var phoneCheck = document.getElementById('cmodem-sms-combo-phone');
		var serverchanCheck = document.getElementById('cmodem-sms-combo-serverchan');
		var emailCheck = document.getElementById('cmodem-sms-combo-email');
		var emailSmtpServer = document.getElementById('cmodem-sms-email-smtp-server');
		var emailSmtpPort = document.getElementById('cmodem-sms-email-smtp-port');
		var emailSmtpSecurity = document.getElementById('cmodem-sms-email-smtp-security');
		var emailSmtpUser = document.getElementById('cmodem-sms-email-smtp-user');
		var emailSmtpPassword = document.getElementById('cmodem-sms-email-smtp-password');
		var emailFrom = document.getElementById('cmodem-sms-email-from');
		var emailTo = document.getElementById('cmodem-sms-email-to');
		var emailSubject = document.getElementById('cmodem-sms-email-subject');
		var forwardMode = mode ? String(mode.value || 'none') : 'none';
		var isCombo = forwardMode == 'combo';
		var enable = forwardMode == 'phone' || (isCombo && phoneCheck && phoneCheck.checked);
		var forwardNumber = number ? String(number.value || '').trim() : '';
		var rule = deleteRule ? String(deleteRule.value || 'none') : 'none';
		var threshold = cleanupThreshold ? Math.max(50, Math.min(100, parseInt(cleanupThreshold.value || '90', 10) || 90)) : 90;
		var keep = cleanupKeep ? Math.max(0, Math.min(500, parseInt(cleanupKeep.value || '20', 10) || 20)) : 20;
		var pushEnable = forwardMode == 'serverchan' || (isCombo && serverchanCheck && serverchanCheck.checked);
		var sendkey = serverchanSendkey ? String(serverchanSendkey.value || '').trim() : '';
		var emailEnable = forwardMode == 'email' || (isCombo && emailCheck && emailCheck.checked);
		var smtpServer = emailSmtpServer ? String(emailSmtpServer.value || '').trim() : '';
		var smtpPort = emailSmtpPort ? Math.max(1, Math.min(65535, parseInt(emailSmtpPort.value || '587', 10) || 587)) : 587;
		var smtpSecurity = emailSmtpSecurity ? String(emailSmtpSecurity.value || 'starttls') : 'starttls';
		var smtpUser = emailSmtpUser ? String(emailSmtpUser.value || '').trim() : '';
		var smtpPassword = emailSmtpPassword ? String(emailSmtpPassword.value || '') : '';
		var mailFrom = emailFrom ? String(emailFrom.value || '').trim() : '';
		var mailTo = emailTo ? String(emailTo.value || '').trim() : '';
		var mailSubject = emailSubject ? String(emailSubject.value || '').trim() : 'CModem SMS';

		if (isCombo && !enable && !pushEnable && !emailEnable) {
			self.setConfigStatus(statusTarget, '请选择至少一种组合推送方式', 'error');
			return;
		}
		if (enable && !forwardNumber) {
			self.setConfigStatus(statusTarget, '请输入转发号码', 'error');
			return;
		}
		if (pushEnable && !sendkey) {
			self.setConfigStatus(statusTarget, '请输入 Server 酱 SendKey', 'error');
			return;
		}
		if (emailEnable && (!smtpServer || !smtpUser || !smtpPassword || !mailTo)) {
			self.setConfigStatus(statusTarget, '请输入完整邮箱 SMTP 配置', 'error');
			return;
		}

		self.setConfigStatus(statusTarget, '正在保存设置...', 'ok');
		return fetchWithTimeout(self.smsApiUrl('set_sms_forward'), {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
			body: 'payload=' + encodeURIComponent(JSON.stringify({
				forward_enable: enable,
				forward_number: forwardNumber,
				delete_rule: rule,
				auto_delete_forwarded: rule == 'forward_success_oldest',
				cleanup_enable: rule == 'low_space_forwarded_oldest' || rule == 'archive_local_oldest',
				archive_cleanup_enable: rule == 'archive_local_oldest',
				cleanup_threshold: threshold,
				cleanup_keep: keep,
				serverchan_enable: pushEnable,
				serverchan_sendkey: sendkey,
				email_enable: emailEnable,
				email_smtp_server: smtpServer,
				email_smtp_port: smtpPort,
				email_smtp_security: smtpSecurity,
				email_smtp_user: smtpUser,
				email_smtp_password: smtpPassword,
				email_from: mailFrom,
				email_to: mailTo,
				email_subject: mailSubject
			}))
		}, 30000).then(function(res) {
			return res.json().catch(function() {
				return { code: res.status, result: res.statusText || 'set sms forward failed' };
			}).then(function(json) {
				if (!res.ok || (json && json.code && json.code >= 400))
					throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
				return json;
			});
		}).then(function(json) {
			self.setForwardForm(json || { forward_enable: enable, forward_number: forwardNumber });
			self.setConfigStatus(statusTarget, statusTarget == 'cleanup' ? '自动清理规则已保存' : '转发设置已保存', 'ok');
		}).catch(function(err) {
			self.setConfigStatus(statusTarget, '保存设置失败：' + err.message, 'error');
		});
	},

	setThreadReplyStatus: function(text, state) {
		var node = document.getElementById('cmodem-sms-thread-reply-status');
		if (!node)
			return;
		node.setAttribute('data-state', state || 'ok');
		node.textContent = text || '';
	},

	renderSmsThreadComposer: function(thread) {
		var textarea = document.getElementById('cmodem-sms-thread-text');
		var button = document.getElementById('cmodem-sms-thread-send');
		var disabled = !thread || !thread.displayNumber || thread.displayNumber == '未知号码';

		if (textarea) {
			textarea.disabled = disabled;
			textarea.placeholder = disabled ? '选择号码后输入短信内容' : ('发送给 ' + thread.displayNumber);
		}
		if (button)
			button.disabled = disabled;

		if (disabled)
			this.setThreadReplyStatus('', 'ok');
	},

	sendThreadMessage: function() {
		var self = this;
		var thread = self.smsThreadMap && self.selectedSmsNumber ? self.smsThreadMap[self.selectedSmsNumber] : null;
		var textarea = document.getElementById('cmodem-sms-thread-text');
		var button = document.getElementById('cmodem-sms-thread-send');
		var number = thread && thread.displayNumber && thread.displayNumber != '未知号码' ? thread.displayNumber : '';
		var text = textarea ? String(textarea.value || '').trim() : '';

		if (!number) {
			self.setThreadReplyStatus('请选择要发送的号码', 'error');
			return;
		}

		if (!text) {
			self.setThreadReplyStatus('请输入短信内容', 'error');
			if (textarea)
				textarea.focus();
			return;
		}

		if (button)
			button.disabled = true;
		if (textarea)
			textarea.disabled = true;
		self.setThreadReplyStatus('正在发送短信...', 'ok');

		return fetchWithTimeout(self.smsApiUrl('send_sms_text'), {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
			body: 'number=' + encodeURIComponent(number) + '&text=' + encodeURIComponent(text)
		}, 300000).then(function(res) {
			return res.json().catch(function() {
				return { code: res.status, result: res.statusText || 'send sms failed' };
			}).then(function(json) {
				if (!res.ok || (json && json.code && json.code >= 400))
					throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
				return json;
			});
		}).then(function(json) {
			var parts = Number(json && json.parts || 1);
			var sentParts = Number(json && json.sent_parts || parts);
			self.selectedSmsNumber = normalizePhoneNumber(number) || ('raw:' + number);
			if (textarea)
				textarea.value = '';
			self.setThreadReplyStatus(parts > 1 ? ('发送成功：已提交 ' + sentParts + '/' + parts + ' 个分片') : '发送成功', 'ok');
			window.setTimeout(function() {
				self.loadMessages({ silent: true });
			}, 1200);
			return json;
		}).catch(function(err) {
			self.setThreadReplyStatus('发送失败：' + err.message, 'error');
		}).finally(function() {
			self.renderSmsThreadComposer(thread);
			if (textarea && !textarea.disabled)
				textarea.focus();
		});
	},

	readForm: function() {
		var number = document.getElementById('cmodem-sms-number');
		var text = document.getElementById('cmodem-sms-text');
		return {
			number: number ? String(number.value || '').trim() : '',
			text: text ? String(text.value || '').trim() : ''
		};
	},

	renderSmsMobileView: function() {
		var layout = document.getElementById('cmodem-sms-thread-layout');
		var view;

		if (!layout)
			return;

		view = this.smsMobileView || (this.selectedSmsNumber ? 'thread' : 'list');
		if (view != 'thread')
			view = 'list';

		layout.setAttribute('data-mobile-view', view);
	},

	showSmsThreadList: function() {
		this.smsMobileView = 'list';
		this.renderSmsMobileView();
	},

	renderSmsContacts: function() {
		var list = document.getElementById('cmodem-sms-contact-list');
		var threads = this.smsThreads || [];
		var selected = this.selectedSmsNumber || '';
		var contactSelectMode = !!this.smsContactSelectMode;
		var selectedContacts = this.smsSelectedContacts || {};

		if (!list)
			return;

		list.innerHTML = '';

		if (!threads.length) {
			list.appendChild(h('div', { 'class': 'cmodem-sms-empty' }, '没有短信记录'));
			return;
		}

		threads.forEach(function(thread) {
			list.appendChild(h('button', {
				'type': 'button',
				'class': 'cmodem-sms-contact',
				'data-selected': thread.key == selected ? '1' : '0',
				'data-contact-checked': selectedContacts[thread.key] ? '1' : '0',
				'click': function(threadKey, ev) {
					if (ev && ev.target && ev.target.classList && ev.target.classList.contains('cmodem-sms-contact-check'))
						return;
					if (this.smsContactSelectMode) {
						this.toggleSmsContact(threadKey);
						return;
					}
					this.selectSmsThread(threadKey);
				}.bind(this, thread.key)
			}, [
				contactSelectMode ? h('input', {
					'type': 'checkbox',
					'class': 'cmodem-sms-contact-check',
					'checked': selectedContacts[thread.key] ? 'checked' : null,
					'click': function(threadKey, ev) {
						if (ev)
							ev.stopPropagation();
						this.toggleSmsContact(threadKey);
					}.bind(this, thread.key)
				}) : null,
				h('div', { 'class': 'cmodem-sms-contact-main' }, [
					h('div', { 'class': 'cmodem-sms-contact-number' }, thread.displayNumber || '未知号码'),
					h('div', { 'class': 'cmodem-sms-contact-preview' }, thread.latestContent || '(无内容)')
				]),
				h('div', { 'class': 'cmodem-sms-contact-meta' }, [
					h('span', { 'class': 'cmodem-sms-contact-time' }, thread.latestTime || '-'),
					thread.unreadCount > 0 ? h('span', { 'class': 'cmodem-sms-unread-badge' }, String(thread.unreadCount)) : null
				])
			]));
		}, this);
	},

	toggleSmsContactSelectMode: function() {
		this.smsContactSelectMode = !this.smsContactSelectMode;
		this.smsSelectedContacts = {};
		this.renderSmsContactPaneTitle();
		this.renderSmsContacts();
	},

	renderSmsContactPaneTitle: function() {
		var title = document.getElementById('cmodem-sms-pane-title');
		var self = this;
		var selectedCount = Object.keys(this.smsSelectedContacts || {}).length;

		if (!title)
			return;

		title.innerHTML = '';
		title.appendChild(h('span', {}, this.smsContactSelectMode ? ('已选择 ' + selectedCount + ' 个号码') : '号码'));
		title.appendChild(h('span', { 'id': 'cmodem-sms-contact-status', 'class': 'cmodem-sms-contact-status', 'data-state': 'ok' }, ''));
		title.appendChild(h('div', { 'class': 'cmodem-sms-pane-title-actions' }, [
			this.smsContactSelectMode ? h('button', {
				'class': 'btn cbi-button',
				'click': function() {
					self.toggleAllSmsContacts();
				}
			}, '全选') : null,
			this.smsContactSelectMode ? h('button', {
				'class': 'btn cbi-button-negative',
				'click': function() {
					self.deleteSelectedSmsContacts();
				}
			}, '删除') : null,
			h('button', {
				'class': 'btn cbi-button',
				'click': function() {
					self.toggleSmsContactSelectMode();
				}
			}, this.smsContactSelectMode ? '完成' : '选择')
		]));
	},

	toggleSmsContact: function(threadKey) {
		var selected = this.smsSelectedContacts || {};

		if (selected[threadKey])
			delete selected[threadKey];
		else
			selected[threadKey] = true;

		this.smsSelectedContacts = selected;
		this.renderSmsContactPaneTitle();
		this.renderSmsContacts();
	},

	toggleAllSmsContacts: function() {
		var selected = {};
		var threads = this.smsThreads || [];
		var allSelected = threads.length > 0 && threads.every(function(thread) {
			return this.smsSelectedContacts && this.smsSelectedContacts[thread.key];
		}, this);

		if (!allSelected) {
			threads.forEach(function(thread) {
				selected[thread.key] = true;
			});
		}

		this.smsSelectedContacts = selected;
		this.renderSmsContactPaneTitle();
		this.renderSmsContacts();
	},

	deleteSelectedSmsContacts: function() {
		var selected = this.smsSelectedContacts || {};
		var indexes = [];
		var selectedThreads = (this.smsThreads || []).filter(function(thread) {
			return selected[thread.key];
		});

		selectedThreads.forEach(function(thread) {
			thread.messages.forEach(function(message) {
				indexes = indexes.concat(message.indexes || []);
			});
		});
		indexes = normalizeSmsIndexes(indexes);

		if (!selectedThreads.length) {
			this.setBulkStatus('请先选择要删除的号码', 'error');
			return;
		}
		if (!indexes.length) {
			this.setBulkStatus('所选号码没有可删除的短信', 'error');
			return;
		}
		if (!window.confirm('删除选中的 ' + selectedThreads.length + ' 个号码下的 ' + indexes.length + ' 条短信？'))
			return;

		this.setBulkStatus('正在删除 ' + selectedThreads.length + ' 个号码...', 'ok');
		this.smsContactSelectMode = false;
		this.smsSelectedContacts = {};
		this.renderSmsContactPaneTitle();
		return this.deleteMessage(indexes).then(function(result) {
			if (result !== false)
				this.setBulkStatus('删除完成，列表已刷新', 'ok');
			return result;
		}.bind(this));
	},

	renderSmsThread: function() {
		var body = document.getElementById('cmodem-sms-thread-body');
		var title = document.getElementById('cmodem-sms-thread-title');
		var count = document.getElementById('cmodem-sms-thread-count');
		var thread = this.smsThreadMap && this.selectedSmsNumber ? this.smsThreadMap[this.selectedSmsNumber] : null;
		var messages;

		if (!body)
			return;

		body.innerHTML = '';

		if (!thread) {
			if (title)
				title.textContent = '选择号码查看短信';
			if (count)
				count.textContent = '';
			body.appendChild(h('div', { 'class': 'cmodem-sms-empty' }, '选择左侧号码查看会话'));
			this.renderSmsThreadComposer(null);
			return;
		}

		if (title)
			title.textContent = thread.displayNumber || '未知号码';
		if (count)
			count.textContent = thread.messages.length + ' 条短信';

		messages = thread.messages.slice().sort(function(a, b) {
			if (a.timeValue !== b.timeValue)
				return a.timeValue - b.timeValue;
			return Number(a.indexes[0] || 0) - Number(b.indexes[0] || 0);
		});

		messages.forEach(function(msg) {
			body.appendChild(h('div', { 'class': 'cmodem-sms-message ' + (msg.isOutgoing ? 'out' : 'in') }, [
				h('div', { 'class': 'cmodem-sms-message-inner' }, [
					h('div', { 'class': 'cmodem-sms-message-meta' }, [
						msg.indexes.length ? h('input', {
							'type': 'checkbox',
							'class': 'cmodem-sms-select',
							'value': msg.selectValue
						}) : null,
						h('span', {}, msg.time || '-'),
						h('span', { 'class': 'cmodem-sms-chip ' + (msg.isOutgoing ? 'out' : 'in') }, msg.isOutgoing ? '已发送' : '已接收'),
						msg.isLocal ? h('span', { 'class': 'cmodem-sms-chip read' }, '本地') : null,
						h('span', {
							'id': 'cmodem-sms-read-' + msg.key,
							'class': 'cmodem-sms-chip ' + (msg.isRead ? 'read' : 'unread')
						}, msg.isRead ? '已读' : '未读')
					]),
					h('div', { 'class': 'cmodem-sms-bubble' }, msg.content || '-'),
					h('div', { 'class': 'cmodem-sms-message-actions' }, [
						msg.indexes.length ? h('button', {
							'class': 'btn cbi-button',
							'click': function(deleteIndexes) {
								if (!window.confirm('删除这条短信？')) return;
								return this.deleteMessage(deleteIndexes);
							}.bind(this, msg.indexes)
						}, '删除') : h('span', { 'class': 'cmodem-sms-muted' }, msg.isLocal ? '本地记录' : '无索引')
					])
				])
			]));
		}, this);

		body.scrollTop = body.scrollHeight;
		this.renderSmsThreadComposer(thread);
	},

	selectSmsThread: function(threadKey) {
		var thread;
		var numberInput;
		var replyText;
		var changed = this.selectedSmsNumber != threadKey;
		var unread;

		this.selectedSmsNumber = threadKey;
		this.smsMobileView = 'thread';
		thread = this.smsThreadMap && threadKey ? this.smsThreadMap[threadKey] : null;

		if (thread) {
			if (changed) {
				replyText = document.getElementById('cmodem-sms-thread-text');
				if (replyText)
					replyText.value = '';
				this.setThreadReplyStatus('', 'ok');
			}

			numberInput = document.getElementById('cmodem-sms-number');
			if (numberInput && thread.displayNumber && thread.displayNumber != '未知号码')
				numberInput.value = thread.displayNumber;

			unread = thread.messages.filter(function(msg) {
				return !msg.isOutgoing && !msg.isRead && msg.readKey;
			});

			if (unread.length) {
				thread.unreadCount = 0;
				unread.forEach(function(msg) {
					msg.isRead = true;
					this.markMessageRead(msg.readKey, msg.key);
				}, this);
			}
		}

		this.renderSmsContacts();
		this.renderSmsThread();
		this.renderSmsMobileView();
	},

	setMessages: function(payload) {
		var summary = document.getElementById('cmodem-sms-summary');
		var storage = document.getElementById('cmodem-sms-storage');
		var messages = normalizeMessages(payload);
		var grouped = buildSmsThreads(messages);
		var smsStorage = (payload && (payload.sms_storage || payload.storage)) || {};
		var used = smsStorage.used !== undefined ? smsStorage.used : (payload && payload.pdu_count !== undefined ? payload.pdu_count : messages.length);
		var total = smsStorage.total;
		var smsStorageMode = payload && (payload.sms_storage_mode || payload.storage_mode);

		this.smsThreads = grouped.list;
		this.smsThreadMap = grouped.map;
		if (!this.smsSelectedContacts)
			this.smsSelectedContacts = {};

		if (summary)
			summary.textContent = '共 ' + messages.length + ' 条短信 / ' + grouped.list.length + ' 个号码';
		if (storage)
			renderSmsStorage(storage, used, total);
		renderSmsStorageMode(smsStorageMode);

		if (this.selectedSmsNumber && !this.smsThreadMap[this.selectedSmsNumber])
			this.selectedSmsNumber = '';
		if (!this.smsMobileView)
			this.smsMobileView = this.selectedSmsNumber ? 'thread' : 'list';

		this.renderSmsContacts();
		this.renderSmsContactPaneTitle();
		this.renderSmsThread();
		this.renderSmsMobileView();
	},

	getSelectedIndexes: function() {
		var nodes = document.querySelectorAll('.cmodem-sms-select:checked');
		var indexes = [];

		for (var i = 0; i < nodes.length; i++) {
			var values = normalizeSmsIndexes(nodes[i].value || '');
			for (var j = 0; j < values.length; j++) {
				if (indexes.indexOf(values[j]) < 0)
					indexes.push(values[j]);
			}
		}

		return indexes;
	},

	setAllSelected: function(checked) {
		var nodes = document.querySelectorAll('.cmodem-sms-select');
		var selectAll = document.getElementById('cmodem-sms-select-all');

		for (var i = 0; i < nodes.length; i++)
			nodes[i].checked = !!checked;

		if (selectAll)
			selectAll.checked = !!checked;
	},

	applyStorageMode: function() {
		var self = this;
		var select = document.getElementById('cmodem-sms-storage-mode');
		var mode = select ? String(select.value || '').trim() : '';

		if (!mode) {
			self.setStatus('请选择短信存储位置', 'error');
			return;
		}

		self.setStatus('正在设置短信存储位置...', 'ok');
		return fetchWithTimeout(self.smsApiUrl('set_sms_storage_mode'), {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
			body: 'payload=' + encodeURIComponent(JSON.stringify({ mode: mode }))
		}, 30000).then(function(res) {
			return res.json().catch(function() {
				return { code: res.status, result: res.statusText || 'set sms storage failed' };
			}).then(function(json) {
				if (!res.ok || (json && json.code && json.code >= 400))
					throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
				return json;
			});
		}).then(function(json) {
			renderSmsStorageMode(json || mode);
			self.setStatus('短信存储位置已切换为：' + (storageModeLabel(json) || storageModeLabel(mode) || mode), 'ok');
			return self.loadMessages({ silent: true });
		}).catch(function(err) {
			self.setStatus('设置短信存储位置失败：' + err.message, 'error');
		});
	},

	toggleAllSelected: function() {
		var nodes = document.querySelectorAll('.cmodem-sms-select');
		var shouldSelect = false;

		for (var i = 0; i < nodes.length; i++) {
			if (!nodes[i].checked) {
				shouldSelect = true;
				break;
			}
		}

		this.setAllSelected(shouldSelect);
	},

	loadMessages: function(options) {
		var self = this;
		var silent = options && options.silent;
		self.setLoading(true);
		if (!silent)
			self.setStatus('正在读取短信...', 'ok');

		return fetchWithTimeout(self.smsApiUrl('get_sms_messages'), {
			method: 'GET',
			credentials: 'include'
		}, 30000).then(function(res) {
			return res.json().catch(function() {
				return { code: res.status, result: res.statusText || 'read sms failed' };
			}).then(function(json) {
				if (!res.ok || (json && json.code && json.code >= 400))
					throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
				return json;
			});
		}).then(function(json) {
			self.setMessages(json || {});
			self.smsLastFullRefresh = Date.now();
			if (!silent)
				self.setStatus('读取完成', 'ok');
		}).catch(function(err) {
			if (!silent) {
				self.setStatus('读取短信失败：' + err.message, 'error');
				self.setMessages({ messages: [] });
			}
		}).finally(function() {
			self.setLoading(false);
		});
	},

	sendMessage: function() {
		var self = this;
		var form = self.readForm();

		if (!form.number) {
			self.setStatus('请输入收件人号码', 'error');
			return;
		}

		if (!form.text) {
			self.setStatus('请输入短信内容', 'error');
			return;
		}

		self.setStatus('正在发送短信...', 'ok');

		return fetchWithTimeout(self.smsApiUrl('send_sms_text'), {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
			body: 'number=' + encodeURIComponent(form.number) + '&text=' + encodeURIComponent(form.text)
		}, 300000).then(function(res) {
			return res.json().catch(function() {
				return { code: res.status, result: res.statusText || 'send sms failed' };
			}).then(function(json) {
				if (!res.ok || (json && json.code && json.code >= 400))
					throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
				return json;
			});
		}).then(function(json) {
			var parts = Number(json && json.parts || 1);
			var sentParts = Number(json && json.sent_parts || parts);
			self.setStatus(parts > 1 ? ('发送成功：已提交 ' + sentParts + '/' + parts + ' 个分片') : '发送成功', 'ok');
			self.selectedSmsNumber = normalizePhoneNumber(form.number) || ('raw:' + form.number);
			var text = document.getElementById('cmodem-sms-text');
			if (text)
				text.value = '';
			window.setTimeout(function() {
				self.loadMessages({ silent: true });
			}, 1500);
			return json;
		}).catch(function(err) {
			self.setStatus('发送失败：' + err.message, 'error');
		});
	},

	deleteMessage: function(indexes) {
		var self = this;
		var deleteIndexes = normalizeSmsIndexes(indexes);
		var body;
		var timeoutMs = 120000;
		var count = deleteIndexes.length;

		if (!count) {
			self.setBulkStatus('删除失败：短信索引无效', 'error');
			return Promise.resolve();
		}

		body = 'message_indexes=' + encodeURIComponent(deleteIndexes.join(','));

		if (count > 1)
			timeoutMs = Math.max(timeoutMs, 60000 + (count * 5000));

		self.setBulkStatus('正在删除短信...', 'ok');

		return fetchWithTimeout(self.smsApiUrl('delete_sms'), {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
			body: body
		}, timeoutMs).then(function(res) {
			return res.json().catch(function() {
				return { code: res.status, result: res.statusText || 'delete sms failed' };
			}).then(function(json) {
				if (!res.ok || (json && json.code && json.code >= 400))
					throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
				return json;
			});
		}).then(function() {
			self.setBulkStatus('删除成功，正在刷新...', 'ok');
			return self.loadMessages().then(function(result) {
				self.setBulkStatus('删除成功，列表已刷新', 'ok');
				return result;
			});
		}).catch(function(err) {
			self.setBulkStatus('删除失败：' + err.message, 'error');
			return false;
		});
	},

	deleteSelectedMessages: function() {
		var indexes = this.getSelectedIndexes();

		if (!indexes.length) {
			this.setBulkStatus('请先勾选要删除的短信', 'error');
			return;
		}

		if (!window.confirm('删除选中的 ' + indexes.length + ' 条短信索引？'))
			return;

		return this.deleteMessage(indexes);
	},

	render: function() {
		var self = this;

		window.setTimeout(function() {
			self.loadMessages();
			self.loadForwardConfig();
			self.startSmsEventPolling();
		}, 0);

		return h('div', { 'class': 'cmodem-sms-page' }, [
			style(),
			h('div', { 'class': 'cmodem-sms-head' }, [
				h('div', {}, [
					h('h2', {}, '短信'),
					h('div', { 'class': 'cmodem-sms-sub' }, '支持短信发送、读取、删除和转发')
				]),
				h('button', {
					'id': 'cmodem-sms-refresh',
					'class': 'btn cbi-button-positive',
					'click': function() {
						self.loadMessages();
					}
				}, '刷新')
			]),
			h('div', { 'class': 'cmodem-sms-card', 'id': 'cmodem-sms-send-card' }, [
				h('h3', {}, '发送短信'),
				h('div', { 'class': 'cmodem-sms-form' }, [
					h('div', { 'class': 'cmodem-sms-field' }, [
						h('label', { 'for': 'cmodem-sms-number' }, '收件人号码'),
						h('input', {
							'id': 'cmodem-sms-number',
							'type': 'text',
							'placeholder': '例如：13800138000'
						})
					]),
					h('div', { 'class': 'cmodem-sms-field' }, [
						h('label', { 'for': 'cmodem-sms-text' }, '短信内容'),
						h('textarea', {
							'id': 'cmodem-sms-text',
							'placeholder': '请输入短信内容，中文会自动按 UCS2 编码'
						}, '')
					])
				]),
				h('div', { 'class': 'cmodem-sms-actions' }, [
					h('button', {
						'class': 'btn cbi-button-positive',
						'click': function() {
							self.sendMessage();
						}
					}, '发送'),
					h('button', {
						'class': 'btn cbi-button',
						'click': function() {
							var number = document.getElementById('cmodem-sms-number');
							var text = document.getElementById('cmodem-sms-text');
							if (number) number.value = '';
							if (text) text.value = '';
							self.setStatus('已清空输入框', 'ok');
						}
					}, '清空')
				]),
				h('div', { 'id': 'cmodem-sms-status', 'class': 'cmodem-sms-status' }, '')
			]),
			h('div', { 'class': 'cmodem-sms-card', 'id': 'cmodem-sms-forward-card' }, [
				h('h3', {}, '短信转发'),
					h('div', { 'class': 'cmodem-sms-forward-warning' }, '警告：短信转发仅限本人SIM卡自用管理，不得转借、代他人代收短信，违规使用后果自负！'),
				h('div', { 'class': 'cmodem-sms-forward-form' }, [
					h('div', { 'class': 'cmodem-sms-forward-section' }, [
						h('h4', {}, '基础设置'),
						h('div', { 'class': 'cmodem-sms-forward-section-grid' }, [
							h('div', { 'class': 'cmodem-sms-field' }, [
								h('label', { 'for': 'cmodem-sms-forward-mode' }, '转发方式'),
								h('select', {
									'id': 'cmodem-sms-forward-mode',
									'change': function() {
										self.updateForwardModeFields();
									}
								}, [
									h('option', { 'value': 'none' }, '不启用'),
									h('option', { 'value': 'phone' }, '转发到号码'),
									h('option', { 'value': 'serverchan' }, 'Server 酱推送'),
									h('option', { 'value': 'email' }, '邮箱推送'),
									h('option', { 'value': 'combo' }, '组合推送')
								])
							]),
							h('div', { 'class': 'cmodem-sms-field', 'id': 'cmodem-sms-combo-field', 'data-hidden': '1' }, [
								h('label', {}, '组合推送方式'),
								h('div', { 'class': 'cmodem-sms-combo-options' }, [
									h('label', { 'class': 'cmodem-sms-check' }, [
										h('input', {
											'id': 'cmodem-sms-combo-phone',
											'type': 'checkbox',
											'change': function() {
												self.updateForwardModeFields();
											}
										}),
										'转发到号码'
									]),
									h('label', { 'class': 'cmodem-sms-check' }, [
										h('input', {
											'id': 'cmodem-sms-combo-serverchan',
											'type': 'checkbox',
											'change': function() {
												self.updateForwardModeFields();
											}
										}),
										'Server 酱推送'
									]),
									h('label', { 'class': 'cmodem-sms-check' }, [
										h('input', {
											'id': 'cmodem-sms-combo-email',
											'type': 'checkbox',
											'change': function() {
												self.updateForwardModeFields();
											}
										}),
										'邮箱推送'
									])
								])
							])
						])
					]),
					h('div', { 'class': 'cmodem-sms-forward-section', 'id': 'cmodem-sms-phone-section', 'data-type': 'phone', 'data-hidden': '1' }, [
						h('h4', {}, '号码转发'),
						h('div', { 'class': 'cmodem-sms-forward-section-grid' }, [
							h('div', { 'class': 'cmodem-sms-field', 'id': 'cmodem-sms-forward-number-field', 'data-hidden': '1' }, [
								h('label', { 'for': 'cmodem-sms-forward-number' }, '转发到号码'),
								h('input', {
									'id': 'cmodem-sms-forward-number',
									'type': 'text',
									'placeholder': '例如：13800138000'
								})
							])
						])
					]),
					h('div', { 'class': 'cmodem-sms-forward-section', 'id': 'cmodem-sms-serverchan-section', 'data-type': 'serverchan', 'data-hidden': '1' }, [
						h('h4', {}, 'Server 酱推送'),
						h('div', { 'class': 'cmodem-sms-forward-section-grid' }, [
							h('div', { 'class': 'cmodem-sms-field', 'id': 'cmodem-sms-serverchan-sendkey-field', 'data-hidden': '1' }, [
								h('label', { 'for': 'cmodem-sms-serverchan-sendkey' }, 'Server 酱 SendKey'),
								h('input', {
									'id': 'cmodem-sms-serverchan-sendkey',
									'type': 'password',
									'placeholder': '例如：SCTxxxxxxxxxxxxxxxx'
								}),
								h('a', {
									'class': 'cmodem-sms-help-link',
									'href': 'https://sct.ftqq.com/login',
									'target': '_blank',
									'rel': 'noopener noreferrer',
									'click': function(ev) {
										if (ev)
											ev.preventDefault();
										window.open('https://sct.ftqq.com/login', '_blank', 'noopener');
									}
								}, '打开 Server 酱官网'),
									h('a', {
										'class': 'cmodem-sms-help-link',
										'href': 'https://sc3.ft07.com/',
										'target': '_blank',
										'rel': 'noopener noreferrer',
										'click': function(ev) {
											if (ev)
												ev.preventDefault();
											window.open('https://sc3.ft07.com/', '_blank', 'noopener');
										}
									}, '打开 Server 酱 3 官网')
							])
						])
					]),
					h('div', { 'class': 'cmodem-sms-forward-section', 'id': 'cmodem-sms-email-section', 'data-type': 'email', 'data-hidden': '1' }, [
						h('h4', {}, '邮箱推送'),
						h('div', { 'class': 'cmodem-sms-forward-section-grid' }, [
							h('div', { 'class': 'cmodem-sms-field cmodem-sms-email-field', 'data-hidden': '1' }, [
								h('label', { 'for': 'cmodem-sms-email-smtp-server' }, 'SMTP 服务器'),
								h('input', {
									'id': 'cmodem-sms-email-smtp-server',
									'type': 'text',
									'placeholder': '例如：smtp.qq.com'
								})
							]),
							h('div', { 'class': 'cmodem-sms-field cmodem-sms-email-field', 'data-hidden': '1' }, [
								h('label', { 'for': 'cmodem-sms-email-smtp-port' }, 'SMTP 端口'),
								h('input', {
									'id': 'cmodem-sms-email-smtp-port',
									'type': 'number',
									'min': '1',
									'max': '65535',
									'value': '587'
								})
							]),
							h('div', { 'class': 'cmodem-sms-field cmodem-sms-email-field', 'data-hidden': '1' }, [
								h('label', { 'for': 'cmodem-sms-email-smtp-security' }, '加密方式'),
								h('select', { 'id': 'cmodem-sms-email-smtp-security' }, [
									h('option', { 'value': 'starttls' }, 'STARTTLS'),
									h('option', { 'value': 'ssl' }, 'SSL/TLS'),
									h('option', { 'value': 'none' }, '不加密')
								])
							]),
							h('div', { 'class': 'cmodem-sms-field cmodem-sms-email-field', 'data-hidden': '1' }, [
								h('label', { 'for': 'cmodem-sms-email-smtp-user' }, 'SMTP 用户名'),
								h('input', {
									'id': 'cmodem-sms-email-smtp-user',
									'type': 'text',
									'placeholder': '例如：name@qq.com'
								})
							]),
							h('div', { 'class': 'cmodem-sms-field cmodem-sms-email-field', 'data-hidden': '1' }, [
								h('label', { 'for': 'cmodem-sms-email-smtp-password' }, 'SMTP 密码/授权码'),
								h('input', {
									'id': 'cmodem-sms-email-smtp-password',
									'type': 'password',
									'placeholder': '邮箱授权码'
								})
							]),
							h('div', { 'class': 'cmodem-sms-field cmodem-sms-email-field', 'data-hidden': '1' }, [
								h('label', { 'for': 'cmodem-sms-email-from' }, '发件邮箱'),
								h('input', {
									'id': 'cmodem-sms-email-from',
									'type': 'text',
									'placeholder': '留空则使用 SMTP 用户名'
								})
							]),
							h('div', { 'class': 'cmodem-sms-field cmodem-sms-email-field', 'data-hidden': '1' }, [
								h('label', { 'for': 'cmodem-sms-email-to' }, '收件邮箱'),
								h('input', {
									'id': 'cmodem-sms-email-to',
									'type': 'text',
									'placeholder': '例如：user@example.com'
								})
							]),
							h('div', { 'class': 'cmodem-sms-field cmodem-sms-email-field', 'data-hidden': '1' }, [
								h('label', { 'for': 'cmodem-sms-email-subject' }, '邮件标题'),
								h('input', {
									'id': 'cmodem-sms-email-subject',
									'type': 'text',
									'value': 'CModem SMS'
								})
							])
						])
					])
				]),
				h('div', { 'class': 'cmodem-sms-actions' }, [
					h('button', {
						'class': 'btn cbi-button-positive',
						'click': function() {
							self.applyForwardConfig('forward');
						}
					}, '应用转发设置')
				]),
				h('div', { 'id': 'cmodem-sms-forward-status', 'class': 'cmodem-sms-status' }, '正在读取短信转发状态...')
			]),
			h('div', { 'class': 'cmodem-sms-card', 'id': 'cmodem-sms-cleanup-card' }, [
				h('h3', {}, '短信自动清理'),
				h('div', { 'class': 'cmodem-sms-rule-grid' }, [
					h('div', { 'class': 'cmodem-sms-rule-field' }, [
						h('label', { 'for': 'cmodem-sms-delete-rule' }, '删除规则'),
						h('select', {
							'id': 'cmodem-sms-delete-rule',
							'change': function() {
								var keepInput = document.getElementById('cmodem-sms-cleanup-keep');
								if (this.value == 'archive_local_oldest' && keepInput)
									keepInput.value = 0;
								self.updateDeleteRuleFields();
							}
						}, [
							h('option', { 'value': 'none' }, '不自动删除'),
							h('option', { 'value': 'forward_success_oldest' }, '转发成功后自动删除最早短信'),
							h('option', { 'value': 'low_space_forwarded_oldest' }, '空间不足时自动清理最早已转发短信'),
							h('option', { 'value': 'archive_local_oldest' }, '转存到本地并清理')
						])
					]),
					h('div', { 'class': 'cmodem-sms-rule-field', 'id': 'cmodem-sms-cleanup-threshold-field', 'data-hidden': '1' }, [
						h('label', { 'for': 'cmodem-sms-cleanup-threshold' }, '清理阈值（%）'),
						h('input', {
							'id': 'cmodem-sms-cleanup-threshold',
							'type': 'number',
							'min': '50',
							'max': '100',
							'value': '90'
						})
					]),
					h('div', { 'class': 'cmodem-sms-rule-field', 'id': 'cmodem-sms-cleanup-keep-field', 'data-hidden': '1' }, [
						h('label', { 'for': 'cmodem-sms-cleanup-keep' }, '保留最近短信数'),
						h('input', {
							'id': 'cmodem-sms-cleanup-keep',
							'type': 'number',
							'min': '0',
							'max': '500',
							'value': '20'
						})
					]),
					h('div', { 'class': 'cmodem-sms-cleanup-warning' },
						'提示：短信空间存满后，模组侧会拒收新短信，建议开启短信自动清理，避免存储空间满后漏失短信！'
					)
				]),
				h('div', { 'class': 'cmodem-sms-actions' }, [
					h('button', {
						'class': 'btn cbi-button-positive',
						'click': function() {
							self.applyForwardConfig('cleanup');
						}
					}, '应用清理规则')
				]),
				h('div', { 'id': 'cmodem-sms-cleanup-status', 'class': 'cmodem-sms-status' }, '正在读取自动清理规则...')
			]),
			h('div', { 'class': 'cmodem-sms-card' }, [
				h('div', { 'class': 'cmodem-sms-toolbar' }, [
					h('h3', {}, '收件箱'),
					h('div', { 'class': 'cmodem-sms-toolbar-info' }, [
						h('div', { 'class': 'cmodem-sms-live', 'id': 'cmodem-sms-live-status' }, '新短信监听中'),
						h('div', { 'class': 'cmodem-sms-storage', 'id': 'cmodem-sms-storage' }, '存储：已用 0 条'),
						h('div', { 'class': 'cmodem-sms-storage-mode' }, [
							h('span', { 'id': 'cmodem-sms-storage-mode-current' }, '当前位置：未知'),
							h('select', { 'id': 'cmodem-sms-storage-mode' }, [
								h('option', { value: 'SIM' }, 'SIM卡'),
								h('option', { value: 'ME' }, '模组存储'),
								h('option', { value: 'MT' }, '全部存储')
							]),
							h('button', {
								'class': 'btn cbi-button',
								'click': function() {
									self.applyStorageMode();
								}
							}, '应用')
						]),
						h('div', { 'class': 'cmodem-sms-summary', 'id': 'cmodem-sms-summary' }, '共 0 条短信')
					])
				]),
				h('div', { 'id': 'cmodem-sms-thread-layout', 'class': 'cmodem-sms-thread-layout', 'data-mobile-view': 'list' }, [
					h('div', { 'class': 'cmodem-sms-contact-pane' }, [
						h('div', { 'id': 'cmodem-sms-pane-title', 'class': 'cmodem-sms-pane-title' }, [
							h('span', {}, '号码'),
								h('span', { 'id': 'cmodem-sms-contact-status', 'class': 'cmodem-sms-contact-status', 'data-state': 'ok' }, ''),
							h('div', { 'class': 'cmodem-sms-pane-title-actions' }, [
								h('button', {
									'class': 'btn cbi-button',
									'click': function() {
										self.toggleSmsContactSelectMode();
									}
								}, '选择')
							])
						]),
						h('div', { 'id': 'cmodem-sms-contact-list', 'class': 'cmodem-sms-contact-list' }, [
							h('div', { 'class': 'cmodem-sms-empty' }, '正在加载...')
						])
					]),
					h('div', { 'class': 'cmodem-sms-thread-pane' }, [
						h('div', { 'class': 'cmodem-sms-thread-head' }, [
							h('button', {
								'class': 'btn cbi-button cmodem-sms-thread-back',
								'click': function() {
									self.showSmsThreadList();
								}
							}, '返回'),
							h('div', { 'id': 'cmodem-sms-thread-title', 'class': 'cmodem-sms-thread-title' }, '选择号码查看短信'),
							h('div', { 'id': 'cmodem-sms-thread-count', 'class': 'cmodem-sms-thread-count' }, '')
						]),
						h('div', { 'id': 'cmodem-sms-thread-body', 'class': 'cmodem-sms-thread-body' }, [
							h('div', { 'class': 'cmodem-sms-empty' }, '正在加载...')
						]),
						h('div', { 'class': 'cmodem-sms-thread-composer' }, [
							h('textarea', {
								'id': 'cmodem-sms-thread-text',
								'placeholder': '选择号码后输入短信内容'
							}, ''),
							h('button', {
								'id': 'cmodem-sms-thread-send',
								'class': 'btn cbi-button-positive',
								'click': function() {
									self.sendThreadMessage();
								}
							}, '发送'),
							h('div', { 'id': 'cmodem-sms-thread-reply-status', 'class': 'cmodem-sms-thread-reply-status' }, '')
						])
					])
				]),
				h('div', { 'class': 'cmodem-sms-bulk-actions' }, [
					h('div', { 'id': 'cmodem-sms-bulk-status', 'class': 'cmodem-sms-bulk-status' }, ''),
					h('button', {
						'class': 'btn cbi-button',
						'click': function() {
							self.toggleAllSelected();
						}
					}, '全选'),
					h('button', {
						'class': 'btn cbi-button-negative',
						'click': function() {
							self.deleteSelectedMessages();
						}
					}, '删除选中')
				])
			])
		]);
	}
});
