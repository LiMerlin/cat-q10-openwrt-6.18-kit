'use strict';
'require view';
'require rpc';
'require ui';

var callAtExec = rpc.declare({ object: 'q10-modem', method: 'at_exec', params: ['cmd'], expect: {} });
var callSetImei = rpc.declare({ object: 'q10-modem', method: 'set_imei', params: ['imei', 'confirm'], expect: {} });
var callGetDiag = rpc.declare({ object: 'q10-modem', method: 'get_diag', expect: {} });
var callOverview = rpc.declare({ object: 'q10-modem', method: 'overview', params: ['force'], expect: {} });

var QUICK_CMDS = [
	{ lbl: '模组信息 (ATI)', cmd: 'ATI' },
	{ lbl: '信号 (CSQ)', cmd: 'AT+CSQ' },
	{ lbl: '扩展信号 (CESQ)', cmd: 'AT+CESQ' },
	{ lbl: '小区测量 (ECELL)', cmd: 'AT+ECELL' },
	{ lbl: '载波聚合 (EDMF 6,4)', cmd: 'AT+EDMFAPP=6,4' },
	{ lbl: '发射功率 (EDMF 6,10)', cmd: 'AT+EDMFAPP=6,10' },
	{ lbl: '频段掩码 (EPBSEH?)', cmd: 'AT+EPBSEH?' },
	{ lbl: '制式 (ERAT?)', cmd: 'AT+ERAT?' },
	{ lbl: '5G选项 (E5GOPT?)', cmd: 'AT+E5GOPT?' },
	{ lbl: '锁小区 (EMMCHLCK?)', cmd: 'AT+EMMCHLCK?' },
	{ lbl: '运营商 (COPS?)', cmd: 'AT+COPS?' },
	{ lbl: 'APN (CGDCONT?)', cmd: 'AT+CGDCONT?' },
	{ lbl: 'SIM状态 (CPIN?)', cmd: 'AT+CPIN?' },
	{ lbl: '温度 (QTEMP)', cmd: 'AT+QTEMP' },
	{ lbl: 'IMEI (EGMR)', cmd: 'AT+EGMR=0,7' },
	{ lbl: '错误原因 (CEER)', cmd: 'AT+CEER' }
];

function luhnCheck15(imei) {
	if (!/^\d{15}$/.test(imei)) return false;
	var sum = 0;
	for (var i = 0; i < 14; i++) {
		var d = parseInt(imei[i], 10);
		if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
		sum += d;
	}
	return ((10 - (sum % 10)) % 10) === parseInt(imei[14], 10);
}

return view.extend({
	load: function() {
		return Promise.all([
			callGetDiag().catch(function() { return { ok: false }; }),
			callOverview(false).catch(function() { return { ok: false }; })
		]);
	},

	notify: function(ok, msg) {
		ui.addNotification(null, E('p', {}, msg), ok ? 'info' : 'danger');
	},

	render: function(res) {
		var self = this;
		var diag = res[0] || {};
		var ov = res[1] || {};
		var curImei = (ov.device && ov.device.imei) ? ov.device.imei : '';

		var style = E('style', {}, [
			'.qt-wrap{display:flex;flex-direction:column;gap:14px}',
			'.qt-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(350px,1fr));gap:14px}',
			'.qt-card{background:var(--card-bg,#fff);border:1px solid var(--border-color-medium,rgba(136,152,170,.2));border-radius:12px;padding:16px 18px;box-shadow:0 2px 10px rgba(0,0,0,.04)}',
			'.qt-hd{font-size:15px;font-weight:700;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}',
			'.qt-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}',
			'.qt-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}',
			'.qt-chip{padding:4px 9px;border-radius:6px;border:1px solid rgba(136,152,170,.3);background:rgba(136,152,170,.06);cursor:pointer;font-size:12px}',
			'.qt-chip:hover{border-color:#5e72e4;color:#5e72e4}',
			'.qt-term{background:#0f172a;color:#e2e8f0;border-radius:10px;padding:12px 14px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;line-height:1.5;min-height:220px;max-height:420px;overflow-y:auto;white-space:pre-wrap;word-break:break-all}',
			'.qt-kv{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px dashed rgba(136,152,170,.16);font-size:13px}',
			'.qt-kv:last-child{border-bottom:none}',
			'.qt-muted{font-size:12px;color:var(--text-muted,#64748b)}',
			'.qt-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}'
		].join('\n'));

		// 1. AT Terminal
		var cmdIn = E('input', { 'type': 'text', 'class': 'cbi-input-text qt-mono', 'style': 'flex:1', 'placeholder': '输入 AT 指令 (例如 AT+ECELL / ATI)，回车发送' });
		var termOut = E('pre', { 'class': 'qt-term' }, 'Q10 原生 AT 调试终端 (经 MIPC 串行加锁通道，无 TCP 拥塞)\n点击上方快捷命令或输入 AT 指令按回车执行。\n');

		function runAt(cmd) {
			cmd = (cmd || '').trim();
			if (!cmd) return;
			termOut.textContent += '\n>>> ' + cmd + '\n';
			termOut.scrollTop = termOut.scrollHeight;
			callAtExec(cmd).then(function(r) {
				termOut.textContent += (r && r.response ? r.response : (r && r.error || '(空响应)')) + '\n';
				termOut.scrollTop = termOut.scrollHeight;
			}).catch(function(e) {
				termOut.textContent += '[ERROR] ' + e.message + '\n';
			});
		}

		cmdIn.addEventListener('keydown', function(ev) {
			if (ev.key === 'Enter') { ev.preventDefault(); runAt(cmdIn.value); }
		});

		var atCard = E('div', { 'class': 'qt-card' }, [
			E('div', { 'class': 'qt-hd' }, [
				E('span', {}, 'AT 指令调试终端'),
				E('button', { 'class': 'cbi-button cbi-button-reset', 'style': 'padding:2px 10px;font-size:12px', 'click': function() { termOut.textContent = ''; } }, '清空输出')
			]),
			E('div', { 'class': 'qt-chips' }, QUICK_CMDS.map(function(q) {
				return E('button', { 'type': 'button', 'class': 'qt-chip', 'click': function() { cmdIn.value = q.cmd; runAt(q.cmd); } }, q.lbl);
			})),
			E('div', { 'class': 'qt-row' }, [
				cmdIn,
				E('button', { 'class': 'cbi-button cbi-button-apply', 'click': function() { runAt(cmdIn.value); } }, '发送指令')
			]),
			termOut
		]);

		// 2. IMEI Management
		var imeiIn = E('input', { 'type': 'text', 'class': 'cbi-input-text qt-mono', 'maxlength': 15, 'placeholder': '输入 15 位数字 IMEI', 'value': curImei });
		var imeiCard = E('div', { 'class': 'qt-card' }, [
			E('div', { 'class': 'qt-hd' }, [
				E('span', {}, 'IMEI 管理 (AT+EGMR)'),
				E('span', { 'class': 'qt-muted qt-mono' }, '当前: ' + (curImei || '-'))
			]),
			E('div', { 'class': 'qt-muted', 'style': 'margin-bottom:10px;color:#e12d4b' }, '警告：修改 IMEI 属于高风险操作，请确保符合当地法规并核对 15 位 Luhn 校验码。修改后需重启模组生效。'),
			E('div', { 'class': 'qt-row' }, [
				imeiIn,
				E('button', {
					'class': 'cbi-button cbi-button-negative',
					'click': function() {
						var v = imeiIn.value.trim();
						if (!/^\d{15}$/.test(v)) { self.notify(false, 'IMEI 必须为 15 位纯数字'); return; }
						if (!luhnCheck15(v) && !window.confirm('该 IMEI 未通过标准 Luhn 校验，仍要继续写入吗？')) return;
						if (!window.confirm('二次确认：确定将 IMEI 修改为 ' + v + '？')) return;
						callSetImei(v, true).then(function(r) {
							self.notify(r && r.ok, (r && r.ok) ? ('IMEI 已写入，读回: ' + r.readback) : ('写入失败: ' + (r && (r.error || r.response) || '')));
						});
					}
				}, '写入 IMEI')
			])
		]);

		// 3. Diagnostics, CCCI md1:5 Logs & Export
		var qtemps = diag.qtemp || [];
		var stemps = diag.sys_temps || [];
		var exportDiag = function() {
			var lines = [
				'=== CAT-Q10 Baseband Diagnostic Report ===',
				'Time: ' + new Date().toISOString(),
				'CCCI State: ' + (diag.md_state || '-'),
				'IMS Status: ' + (diag.ims || '-'),
				'Radio State: ' + (diag.radio || '-'),
				'CEER: ' + (diag.ceer || '-'),
				'Flowtable: ' + (diag.flowtable ? 'enabled' : 'disabled'),
				'Loadavg: ' + (diag.loadavg || '-'),
				'IMEI: ' + (curImei || '-'),
				'Saved Locks: ' + (diag.saved_locks || '{}'),
				'',
				'=== Recent CCCI / MD dmesg ===',
				diag.ccci_logs || '(no exception logs)'
			];
			var blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
			var a = document.createElement('a');
			a.href = URL.createObjectURL(blob);
			a.download = 'q10-baseband-diag-' + Math.floor(Date.now() / 1000) + '.txt';
			a.click();
		};

		var diagCard = E('div', { 'class': 'qt-card' }, [
			E('div', { 'class': 'qt-hd' }, [
				E('span', {}, '基带诊断与 CCCI 日志'),
				E('button', { 'class': 'cbi-button cbi-button-action', 'style': 'min-height:30px;padding:4px 10px;font-size:12px', 'click': exportDiag }, '导出诊断报告 (.txt)')
			]),
			E('div', {}, [
				E('div', { 'class': 'qt-kv' }, [ E('span', { 'class': 'qt-muted' }, 'CCCI 基带状态'), E('span', { 'class': 'qt-mono' }, diag.md_state || '-') ]),
				E('div', { 'class': 'qt-kv' }, [ E('span', { 'class': 'qt-muted' }, 'IMS 注册状态'), E('span', { 'class': 'qt-mono' }, diag.ims || '-') ]),
				E('div', { 'class': 'qt-kv' }, [ E('span', { 'class': 'qt-muted' }, '射频开关状态'), E('span', { 'class': 'qt-mono' }, diag.radio || '-') ]),
				E('div', { 'class': 'qt-kv' }, [ E('span', { 'class': 'qt-muted' }, '最近失败原因 (CEER)'), E('span', { 'class': 'qt-mono' }, diag.ceer || '-') ]),
				E('div', { 'class': 'qt-kv' }, [ E('span', { 'class': 'qt-muted' }, '软件流卸载 (Flowtable)'), E('span', { 'class': 'qt-mono' }, diag.flowtable ? '已启用 (nft ft)' : '未启用') ]),
				E('div', { 'class': 'qt-kv' }, [ E('span', { 'class': 'qt-muted' }, '系统负载'), E('span', { 'class': 'qt-mono' }, diag.loadavg || '-') ])
			]),
			E('div', { 'style': 'margin-top:10px;display:flex;flex-wrap:wrap;gap:6px' },
				qtemps.concat(stemps.slice(0, 6)).map(function(t) {
					return E('span', { 'class': 'qt-chip qt-mono' }, t.name + ': ' + Number(t.temp).toFixed(1) + '°C');
				})
			),
			E('div', { 'class': 'qt-muted', 'style': 'margin:12px 0 6px;font-weight:600' }, '最近 CCCI / 基带内核日志 (排查 md1:5 异常)'),
			E('pre', { 'class': 'qt-term', 'style': 'min-height:110px;max-height:220px;font-size:11.5px' }, diag.ccci_logs || '暂无基带异常日志')
		]);

		return E('div', { 'class': 'cbi-map' }, [
			style,
			E('h2', {}, 'AT 与工程调试工具'),
			E('div', { 'class': 'qt-wrap' }, [
				atCard,
				E('div', { 'class': 'qt-grid-2' }, [ imeiCard, diagCard ])
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
