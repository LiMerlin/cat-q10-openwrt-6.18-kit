'use strict';
'require view';
'require rpc';
'require poll';
'require ui';

var callSmsList = rpc.declare({ object: 'q10', method: 'sms_list', expect: {}, nobatch: true });
var callSmsSend = rpc.declare({ object: 'q10', method: 'sms_send', params: ['number', 'text'], expect: {}, nobatch: true });
var callSmsDelete = rpc.declare({ object: 'q10', method: 'sms_delete', params: ['id'], expect: {}, nobatch: true });
var callSmsPoll = rpc.declare({ object: 'q10', method: 'sms_poll', expect: {}, nobatch: true });
var callSmsMeta = rpc.declare({ object: 'q10-modem', method: 'get_sms_meta', expect: {} });
var callSetSmsc = rpc.declare({ object: 'q10-modem', method: 'set_smsc', params: ['smsc'], expect: {} });
var callSaveFwd = rpc.declare({ object: 'q10-modem', method: 'save_forwarder', params: ['enabled', 'channel', 'url', 'token', 'chat_id', 'template'], expect: {} });
var callTestFwd = rpc.declare({ object: 'q10-modem', method: 'test_forwarder', params: ['channel', 'url', 'token', 'chat_id', 'template'], expect: {} });

function fmtTime(ts) {
	ts = Number(ts) || 0;
	if (!ts) return '-';
	if (ts > 1e12) ts = Math.floor(ts / 1000);
	var d = new Date(ts * 1000);
	var p = function(n) { return String(n).padStart(2, '0'); };
	return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}

return view.extend({
	load: function() {
		return Promise.all([
			callSmsList().catch(function() { return { ok: false, items: [] }; }),
			callSmsMeta().catch(function() { return { ok: false }; })
		]);
	},

	notify: function(ok, msg) {
		ui.addNotification(null, E('p', {}, msg), ok ? 'info' : 'danger');
	},

	renderImsPill: function(ims) {
		var ok = (ims === 'Registered');
		return E('span', { 'class': 'qs-badge ' + (ok ? 'recv' : 'warn') },
			ok ? 'IMS 已注册 · 可收发短信' : ('IMS 状态: ' + (ims || '未知')));
	},

	renderMessages: function(listData, onDelete) {
		var items = (listData && Array.isArray(listData.items)) ? listData.items : [];
		if (!items.length) {
			return E('div', { 'style': 'text-align:center;color:#8898aa;padding:24px' }, '暂无短信记录');
		}
		return E('div', { 'class': 'qs-list' }, items.map(function(m) {
			var isSent = m.dir === 'sent';
			return E('div', { 'class': 'qs-item ' + (isSent ? 'sent' : 'recv') }, [
				E('div', { 'class': 'qs-item-hd' }, [
					E('div', { 'style': 'display:flex;align-items:center;gap:8px' }, [
						E('span', { 'class': 'qs-badge ' + (isSent ? 'sent' : 'recv') }, isSent ? '已发' : '收件'),
						E('strong', { 'class': 'qs-mono' }, m.phone || m.number || '未知号码')
					]),
					E('div', { 'style': 'display:flex;align-items:center;gap:8px' }, [
						E('span', { 'class': 'qs-muted' }, fmtTime(m.ts || m.time)),
						m.id ? E('button', {
							'type': 'button',
							'class': 'cbi-button cbi-button-reset',
							'style': 'min-height:24px;padding:2px 8px;font-size:11.5px',
							'click': function() { if (onDelete) onDelete(m.id); }
						}, '删除') : ''
					])
				]),
				E('div', { 'class': 'qs-body' }, m.text || m.content || '')
			]);
		}));
	},

	render: function(res) {
		var self = this;
		var listData = res[0] || {};
		var meta = res[1] || {};
		var st = meta.storage || { used: 0, total: 0 };
		var fwd = meta.forwarder || {};

		var style = E('style', {}, [
			'.qs-wrap{display:flex;flex-direction:column;gap:14px}',
			'.qs-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(350px,1fr));gap:14px}',
			'.qs-card{background:var(--card-bg,#fff);border:1px solid var(--border-color-medium,rgba(136,152,170,.2));border-radius:12px;padding:16px 18px;box-shadow:0 2px 10px rgba(0,0,0,.04)}',
			'.qs-hd{font-size:15px;font-weight:700;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}',
			'.qs-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px}',
			'.qs-lbl{font-size:13px;color:var(--text-muted,#64748b);min-width:95px}',
			'.qs-chip{padding:3px 10px;border:1px solid rgba(136,152,170,.3);border-radius:999px;background:rgba(136,152,170,.06);color:inherit;font-size:12px;cursor:pointer}',
			'.qs-chip:hover{border-color:#5e72e4;color:#5e72e4}',
			'.qs-list{display:flex;flex-direction:column;gap:8px;max-height:480px;overflow-y:auto}',
			'.qs-item{padding:10px 12px;border-radius:9px;border:1px solid rgba(136,152,170,.18);background:rgba(136,152,170,.04)}',
			'.qs-item.sent{border-left:3px solid #5e72e4}',
			'.qs-item.recv{border-left:3px solid #2dce89}',
			'.qs-item-hd{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:12.5px}',
			'.qs-body{font-size:13.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word}',
			'.qs-badge{padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:600}',
			'.qs-badge.sent{background:rgba(94,114,228,.16);color:#5e72e4}',
			'.qs-badge.recv{background:rgba(45,206,137,.16);color:#1aae6f}',
			'.qs-badge.warn{background:rgba(245,158,11,.18);color:#b45309}',
			'.qs-muted{font-size:12px;color:var(--text-muted,#64748b)}',
			'.qs-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}'
		].join('\n'));

		var imsBox = E('span', { 'id': 'qs-ims-pill' }, [ self.renderImsPill(listData.ims) ]);
		var countEl = E('span', { 'class': 'qs-muted' }, '共 ' + ((listData.items && listData.items.length) || 0) + ' 条（后台每 30 秒自动收信与推送）');
		var inboxWrap = E('div', { 'id': 'qs-inbox-wrap' });

		var handleDelete = function(id) {
			if (!window.confirm('确认删除这条短信？')) return;
			callSmsDelete(id).then(function(r) {
				self.notify(r && r.ok, (r && r.ok) ? '短信已删除' : ('删除失败: ' + (r && r.error || '')));
				if (r && r.ok) refreshInbox();
			});
		};

		var refreshInbox = function() {
			return callSmsList().then(function(d) {
				if (!d) return;
				imsBox.innerHTML = '';
				imsBox.appendChild(self.renderImsPill(d.ims));
				inboxWrap.innerHTML = '';
				inboxWrap.appendChild(self.renderMessages(d, handleDelete));
				countEl.textContent = '共 ' + ((d.items && d.items.length) || 0) + ' 条（后台每 30 秒自动收信与推送）';
			}).catch(function() {});
		};
		inboxWrap.appendChild(self.renderMessages(listData, handleDelete));

		poll.add(refreshInbox, 10);

		// 1. Send SMS (Merged from rg500l/sms.js MIPC 0x605)
		var numIn = E('input', { 'type': 'text', 'class': 'cbi-input-text', 'style': 'flex:1', 'placeholder': '收件号码 (如 10001 / 手机号)' });
		var txtIn = E('textarea', { 'class': 'cbi-input-textarea', 'rows': 3, 'style': 'width:100%', 'placeholder': '输入短信内容（支持中文、自动 UCS2 编码与长短信分片，走原生 MIPC 0x605 不卡 AT 通道）' });
		var sendBtn = E('button', { 'class': 'cbi-button cbi-button-apply' }, '发送短信');

		function chip(label, n, t) {
			return E('button', { 'type': 'button', 'class': 'qs-chip', 'click': function() {
				if (n) numIn.value = n;
				if (t) txtIn.value = t;
			} }, label);
		}

		sendBtn.addEventListener('click', function() {
			var n = numIn.value.trim(), t = txtIn.value.trim();
			if (!n || !t) { self.notify(false, '请填写收件号码和短信内容'); return; }
			sendBtn.disabled = true;
			callSmsSend(n, t).then(function(r) {
				sendBtn.disabled = false;
				var ok = r && (r.ok || r.status === 'ok');
				if (ok) {
					self.notify(true, '发送成功！(MR=' + (r.mr !== undefined ? r.mr : '-') + ', 分片=' + (r.parts || 1) + ')');
					txtIn.value = '';
					setTimeout(refreshInbox, 1000);
				} else {
					self.notify(false, '发送失败: ' + ((r && r.error) || '未知错误'));
				}
			}).catch(function(e) {
				sendBtn.disabled = false;
				self.notify(false, '请求失败: ' + e.message);
			});
		});

		var sendCard = E('div', { 'class': 'qs-card' }, [
			E('div', { 'class': 'qs-hd' }, [
				E('span', {}, '发送短信 (MIPC 0x605)'),
				E('div', { 'style': 'display:flex;gap:6px;flex-wrap:wrap;align-items:center' }, [
					chip('电信查话费', '10001', '查话费'),
					chip('电信查流量', '10001', '108'),
					chip('电信查套餐', '10001', '101'),
					E('span', { 'class': 'qs-muted' }, 'SIM: ' + st.used + '/' + st.total)
				])
			]),
			E('div', { 'class': 'qs-row' }, [ E('span', { 'class': 'qs-lbl' }, '收件号码'), numIn ]),
			E('div', { 'style': 'margin-bottom:10px' }, [ txtIn ]),
			E('div', { 'class': 'qs-row' }, [
				sendBtn,
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() {
					callSmsPoll().then(function(r) {
						self.notify(true, '已同步 SIM 短信（新增 ' + ((r && r.fetched) || 0) + ' 条）');
						refreshInbox();
					});
				} }, '立即拉取 SIM 短信'),
				E('button', { 'class': 'cbi-button cbi-button-reset', 'click': refreshInbox }, '刷新列表')
			])
		]);

		// 2. SMSC + Multi-Channel Forwarder
		var smscIn = E('input', { 'type': 'text', 'class': 'cbi-input-text', 'value': meta.smsc || '' });
		var fwdEn = E('input', { 'type': 'checkbox' });
		fwdEn.checked = !!fwd.enabled;
		var chSel = E('select', { 'class': 'cbi-input-select' }, [
			{ v: 'telegram', l: 'Telegram Bot' },
			{ v: 'serverchan', l: 'Server酱 (Turbo)' },
			{ v: 'feishu', l: '飞书群机器人' },
			{ v: 'pushdeer', l: 'PushDeer' },
			{ v: 'pushplus', l: 'PushPlus' },
			{ v: 'webhook', l: '通用 Webhook (JSON)' }
		].map(function(o) {
			var opt = E('option', { 'value': o.v }, o.l);
			if (fwd.channel === o.v) opt.selected = true;
			return opt;
		}));
		var urlIn = E('input', { 'type': 'text', 'class': 'cbi-input-text', 'style': 'flex:1', 'placeholder': 'Webhook/API 地址 (Telegram 可留空用官方)', 'value': fwd.url || '' });
		var tokIn = E('input', { 'type': 'text', 'class': 'cbi-input-text', 'style': 'flex:1', 'placeholder': 'Bot Token / SendKey / PushKey', 'value': fwd.token || '' });
		var chatIn = E('input', { 'type': 'text', 'class': 'cbi-input-text', 'style': 'flex:1', 'placeholder': 'Chat ID (Telegram 必填)', 'value': fwd.chat_id || '' });
		var tplIn = E('textarea', { 'class': 'cbi-input-textarea', 'rows': 2, 'style': 'width:100%' }, fwd.template || '【Q10短信】\n发件人: {SENDER}\n时间: {TIME}\n内容: {CONTENT}');

		var fwdCard = E('div', { 'class': 'qs-card' }, [
			E('div', { 'class': 'qs-hd' }, E('span', {}, '短信推送转发与 SMSC 设置')),
			E('div', { 'class': 'qs-row' }, [
				E('span', { 'class': 'qs-lbl' }, '短信中心 SMSC'),
				smscIn,
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() {
					callSetSmsc(smscIn.value).then(function(r) {
						self.notify(r && r.ok, (r && r.ok) ? 'SMSC 已更新' : ('设置失败: ' + (r && (r.error || r.response) || '')));
					});
				} }, '保存 SMSC')
			]),
			E('hr', { 'style': 'border:none;border-top:1px dashed rgba(136,152,170,.25);margin:10px 0' }),
			E('div', { 'class': 'qs-row' }, [
				E('label', { 'style': 'display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-weight:600' }, [ fwdEn, '启用新短信自动推送' ]),
				chSel
			]),
			E('div', { 'class': 'qs-row' }, [ E('span', { 'class': 'qs-lbl' }, 'API / URL'), urlIn ]),
			E('div', { 'class': 'qs-row' }, [ E('span', { 'class': 'qs-lbl' }, 'Token / Key'), tokIn ]),
			E('div', { 'class': 'qs-row' }, [ E('span', { 'class': 'qs-lbl' }, 'Chat ID'), chatIn ]),
			E('div', { 'style': 'margin-bottom:10px' }, [
				E('div', { 'class': 'qs-muted', 'style': 'margin-bottom:4px' }, '消息模板 (支持 {SENDER} / {TIME} / {CONTENT})'),
				tplIn
			]),
			E('div', { 'class': 'qs-row' }, [
				E('button', { 'class': 'cbi-button cbi-button-apply', 'click': function() {
					callSaveFwd(fwdEn.checked, chSel.value, urlIn.value, tokIn.value, chatIn.value, tplIn.value).then(function(r) {
						self.notify(r && r.ok, (r && r.ok) ? '推送配置已保存到 UCI' : '保存失败');
					});
				} }, '保存推送配置'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'click': function() {
					self.notify(true, '正在发送测试推送...');
					callTestFwd(chSel.value, urlIn.value, tokIn.value, chatIn.value, tplIn.value).then(function(r) {
						self.notify(r && r.ok, (r && r.ok) ? ('测试成功: ' + r.output) : ('测试失败: ' + (r && r.output || '')));
					});
				} }, '发送测试推送')
			])
		]);

		// 3. Inbox List
		var inboxCard = E('div', { 'class': 'qs-card' }, [
			E('div', { 'class': 'qs-hd' }, [
				E('span', {}, '短信收发记录'),
				countEl
			]),
			inboxWrap
		]);

		return E('div', { 'class': 'cbi-map' }, [
			style,
			E('div', { 'class': 'qs-hd', 'style': 'margin-bottom:10px' }, [
				E('h2', { 'style': 'margin:0' }, '蜂窝短信与推送 (MIPC 0x605)'),
				imsBox
			]),
			E('div', { 'class': 'qs-wrap' }, [
				E('div', { 'class': 'qs-grid-2' }, [ sendCard, fwdCard ]),
				inboxCard
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
