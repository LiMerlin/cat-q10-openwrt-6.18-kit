'use strict';
'require view';
'require rpc';
'require poll';

var callList = rpc.declare({ object: 'q10', method: 'sms_list', expect: {}, nobatch: true });
var callSend = rpc.declare({ object: 'q10', method: 'sms_send', params: ['number', 'text'], expect: {}, nobatch: true });

function fmtTime(ts) {
	ts = Number(ts) || 0;
	if (!ts) return '-';
	if (ts > 1e12) ts = Math.floor(ts / 1000);
	var d = new Date(ts * 1000);
	var p = function(n) { return String(n).padStart(2, '0'); };
	return d.getFullYear() + '-' + p(d.getMonth()+1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}

return view.extend({
	load: function() {
		return callList().catch(function() { return { ok: false, items: [] }; });
	},

	renderList: function(data) {
		var items = (data && Array.isArray(data.items)) ? data.items : [];
		if (!items.length) {
			return E('div', { 'style': 'text-align:center;color:#888;padding:24px' }, '暂无短信记录');
		}
		return E('div', { 'class': 'q10s-list' }, items.map(function(m) {
			var isSent = m.dir === 'sent';
			return E('div', { 'class': 'q10s-item ' + (isSent ? 'is-sent' : 'is-recv') }, [
				E('div', { 'class': 'q10s-item-hd' }, [
					E('div', { 'style': 'display:flex;align-items:center;gap:8px' }, [
						E('span', { 'class': 'q10s-badge ' + (isSent ? 'q10s-b-sent' : 'q10s-b-recv') }, isSent ? '已发送' : '收件'),
						E('strong', { 'style': 'font-family:monospace' }, m.phone || '未知号码')
					]),
					E('span', { 'style': 'font-size:12px;opacity:0.65' }, fmtTime(m.ts))
				]),
				E('div', { 'class': 'q10s-item-body' }, m.text || '')
			]);
		}));
	},

	renderImsPill: function(ims) {
		var ok = (ims === 'Registered');
		return E('span', { 'class': 'q10s-badge ' + (ok ? 'q10s-b-recv' : 'q10s-b-warn') },
			ok ? 'IMS 已注册 · 可收发短信' : ('IMS 状态: ' + (ims || '未知')));
	},

	render: function(data) {
		var self = this;
		var style = E('style', {}, `
			.q10s-wrap { max-width: 980px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
			.q10s-card { background: var(--background-color-high, #fff); border: 1px solid rgba(128,128,128,0.18); border-radius: 12px; padding: 16px 18px; }
			.q10s-hd { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
			.q10s-title { font-size: 15px; font-weight: 600; }
			.q10s-badge { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 12px; font-weight: 600; }
			.q10s-b-recv { background: rgba(16,185,129,0.15); color: #059669; }
			.q10s-b-sent { background: rgba(59,130,246,0.15); color: #2563eb; }
			.q10s-b-warn { background: rgba(245,158,11,0.18); color: #b45309; }
			.q10s-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 10px; }
			.q10s-input { padding: 8px 10px; border: 1px solid rgba(128,128,128,0.3); border-radius: 8px; background: transparent; color: inherit; font-size: 13px; }
			.q10s-ta { width: 100%; min-height: 78px; padding: 8px 10px; border: 1px solid rgba(128,128,128,0.3); border-radius: 8px; background: transparent; color: inherit; font-size: 13px; box-sizing: border-box; resize: vertical; }
			.q10s-chip { padding: 3px 10px; border: 1px solid rgba(128,128,128,0.28); border-radius: 999px; background: transparent; color: inherit; font-size: 12px; cursor: pointer; }
			.q10s-list { display: flex; flex-direction: column; gap: 10px; }
			.q10s-item { border: 1px solid rgba(128,128,128,0.16); border-radius: 10px; padding: 10px 14px; }
			.q10s-item.is-sent { border-left: 3px solid #2563eb; }
			.q10s-item.is-recv { border-left: 3px solid #10b981; }
			.q10s-item-hd { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap; }
			.q10s-item-body { font-size: 13px; line-height: 1.55; white-space: pre-wrap; word-break: break-word; }
		`);

		var imsBox = E('span', { 'id': 'q10s-ims' }, [ this.renderImsPill(data && data.ims) ]);
		var listBox = E('div', { 'id': 'q10s-list-box' }, [ this.renderList(data) ]);
		var numIn = E('input', { 'class': 'q10s-input', 'type': 'text', 'placeholder': '收件号码（如 10001 或手机号）', 'style': 'flex:1;min-width:200px' });
		var txtIn = E('textarea', { 'class': 'q10s-ta', 'placeholder': '输入短信内容（支持中文、自动 UCS2 编码与长短信分片，走原生 MIPC 0x605 不卡 AT 通道）' });
		var msgEl = E('span', { 'style': 'font-size:13px;font-weight:500' }, '');

		function chip(label, n, t) {
			return E('button', { 'type': 'button', 'class': 'q10s-chip', 'click': function() {
				if (n) numIn.value = n;
				if (t) txtIn.value = t;
			}}, label);
		}

		var sendBtn = E('button', { 'type': 'button', 'class': 'cbi-button cbi-button-apply' }, '发送短信 (MIPC 0x605)');
		var refreshBtn = E('button', { 'type': 'button', 'class': 'cbi-button cbi-button-action' }, '刷新收件箱');

		function reloadList() {
			return callList().then(function(r) {
				if (!r) return;
				var ib = document.getElementById('q10s-ims');
				if (ib) { ib.innerHTML = ''; ib.appendChild(self.renderImsPill(r.ims)); }
				var lb = document.getElementById('q10s-list-box');
				if (lb) { lb.innerHTML = ''; lb.appendChild(self.renderList(r)); }
			}).catch(function() {});
		}

		sendBtn.addEventListener('click', function() {
			var n = numIn.value.trim(), t = txtIn.value.trim();
			if (!n || !t) { msgEl.style.color = '#dc2626'; msgEl.textContent = '请填写号码和短信内容'; return; }
			sendBtn.disabled = true;
			msgEl.style.color = '#2563eb';
			msgEl.textContent = '正在通过 MIPC 0x605 发送...';
			callSend(n, t).then(function(res) {
				sendBtn.disabled = false;
				if (res && res.ok) {
					msgEl.style.color = '#059669';
					msgEl.textContent = '发送成功！(MR=' + (res.mr !== undefined ? res.mr : '-') + ', 分片=' + (res.parts || 1) + ')';
					txtIn.value = '';
					reloadList();
				} else {
					msgEl.style.color = '#dc2626';
					msgEl.textContent = (res && res.error) || '发送失败';
				}
			}).catch(function(err) {
				sendBtn.disabled = false;
				msgEl.style.color = '#dc2626';
				msgEl.textContent = '请求失败: ' + err;
			});
		});

		refreshBtn.addEventListener('click', function() {
			refreshBtn.disabled = true;
			reloadList().finally(function() { refreshBtn.disabled = false; });
		});

		poll.add(reloadList, 10);

		return E('div', { 'class': 'q10s-wrap' }, [
			style,
			E('div', { 'class': 'q10s-hd', 'style': 'margin-bottom:0' }, [
				E('h2', { 'style': 'margin:0' }, '蜂窝短信 (CAT-Q10 MIPC 0x605)'),
				imsBox
			]),
			E('div', { 'class': 'q10s-card' }, [
				E('div', { 'class': 'q10s-hd' }, [
					E('div', { 'class': 'q10s-title' }, '发送短信'),
					E('div', { 'style': 'display:flex;gap:6px;flex-wrap:wrap' }, [
						chip('电信查话费', '10001', '查话费'),
						chip('电信查流量', '10001', '108'),
						chip('电信查套餐', '10001', '101')
					])
				]),
				E('div', { 'class': 'q10s-row' }, [ numIn ]),
				E('div', { 'style': 'margin-bottom:10px' }, [ txtIn ]),
				E('div', { 'class': 'q10s-row', 'style': 'margin-bottom:0' }, [ sendBtn, refreshBtn, msgEl ])
			]),
			E('div', { 'class': 'q10s-card' }, [
				E('div', { 'class': 'q10s-hd' }, [
					E('div', { 'class': 'q10s-title' }, '收发记录（每 10 秒自动刷新）')
				]),
				listBox
			])
		]);
	},

	handleSaveApply: null, handleSave: null, handleReset: null
});
