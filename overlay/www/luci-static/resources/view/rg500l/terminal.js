'use strict';
'require view';
'require rpc';

var callExec = rpc.declare({
	object: 'rg500l-panel',
	method: 'exec_cmd',
	params: ['cmd'],
	expect: {}
});

var PRESETS = [
	['系统概览', 'uname -a; uptime; free -m'],
	['网络与路由', 'ip -br a; echo "---"; ip route show default'],
	['网口与 PHY 状态', 'for p in eth0 eth1; do echo "=== $p ==="; ethtool $p 2>/dev/null | grep -E "Speed:|Duplex:|Link detected:"; done'],
	['多节点 Ping 体检', 'for ip in 223.5.5.5 119.29.29.29 114.114.114.114; do echo ">>> $ip"; ping -c 2 -W 2 $ip | tail -n 2; done'],
	['DNS 解析测试', 'nslookup baidu.com 127.0.0.1 | head -n 8'],
	['Modem 状态', 'cat /sys/kernel/ccci/boot; cat /sys/class/net/ccmni2/statistics/tx_dropped 2>/dev/null || true'],
	['A/B 槽位查询', 'dd if=/dev/mtd3ro bs=1 skip=2048 count=16 2>/dev/null | hexdump -C; tr " " "\\n" < /proc/cmdline | grep -E "bootslot=|root=|ubi.mtd="'],
	['最近日志', 'logread | tail -n 25']
];

return view.extend({
	hist: [],
	histIdx: -1,

	render: function() {
		var self = this;
		var style = E('style', {}, `
			.rg-term-presets { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; }
			.rg-term-chip {
				padding:5px 12px; border-radius:999px; font-size:12px; font-weight:600; cursor:pointer;
				border:1px solid rgba(59,130,246,0.3); background:rgba(59,130,246,0.1); color:#2563eb;
			}
			.rg-term-chip:hover { background:rgba(59,130,246,0.2); }
			.rg-term-screen {
				background:#0f172a; color:#e2e8f0; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
				font-size:13px; line-height:1.5; padding:14px 16px; border-radius:12px;
				height:420px; overflow-y:auto; white-space:pre-wrap; word-break:break-all;
				border:1px solid rgba(148,163,184,0.22);
			}
			.rg-term-bar { display:flex; gap:8px; margin-top:10px; }
			.rg-term-input {
				flex:1; padding:9px 12px; border-radius:9px; font-family:monospace; font-size:13px;
				border:1px solid rgba(127,127,127,0.3); background:var(--background-color-high, #fff); color:inherit;
			}
		`);

		var screen = E('div', { 'class': 'rg-term-screen' }, 'CAT Q10 网页终端已就绪（免 ttyd 进程，单条命令超时 15 秒）。\n可直接点击上方快捷指令，或在下方输入 Shell 命令后按回车执行。\n');
		var input = E('input', { 'class': 'rg-term-input', 'type': 'text', 'placeholder': '输入命令，例如: uptime 或 ping -c 3 223.5.5.5' });

		var append = function(txt) {
			screen.textContent += txt;
			screen.scrollTop = screen.scrollHeight;
		};

		var runCmd = function(cmd) {
			cmd = (cmd || '').trim();
			if (!cmd) return;
			self.hist.push(cmd);
			self.histIdx = self.hist.length;
			append('\nroot@rg500l:~# ' + cmd + '\n');
			input.disabled = true;
			callExec(cmd).then(function(res) {
				if (res.output) append(res.output + (res.output.endsWith('\n') ? '' : '\n'));
				if (res.code !== 0) append('[exit ' + res.code + ']\n');
			}).catch(function(err) {
				append('[error] ' + err + '\n');
			}).finally(function() {
				input.disabled = false;
				input.focus();
			});
		};

		input.addEventListener('keydown', function(ev) {
			if (ev.key === 'Enter') {
				var v = input.value; input.value = '';
				runCmd(v);
			} else if (ev.key === 'ArrowUp') {
				if (self.histIdx > 0) { self.histIdx--; input.value = self.hist[self.histIdx]; }
				ev.preventDefault();
			} else if (ev.key === 'ArrowDown') {
				if (self.histIdx < self.hist.length - 1) { self.histIdx++; input.value = self.hist[self.histIdx]; }
				else { self.histIdx = self.hist.length; input.value = ''; }
				ev.preventDefault();
			}
		});

		var chips = PRESETS.map(function(p) {
			return E('button', { 'class': 'rg-term-chip', 'type': 'button', 'click': function() { runCmd(p[1]); } }, p[0]);
		});
		chips.push(E('button', { 'class': 'rg-term-chip', 'type': 'button', 'click': function() { screen.textContent = ''; } }, '清屏'));

		return E('div', {}, [
			E('h2', {}, '网页终端'),
			style,
			E('div', { 'class': 'rg-term-presets' }, chips),
			screen,
			E('div', { 'class': 'rg-term-bar' }, [
				input,
				E('button', { 'class': 'cbi-button cbi-button-apply', 'type': 'button', 'click': function() { var v = input.value; input.value = ''; runCmd(v); } }, '执行')
			])
		]);
	},

	handleSaveApply: null, handleSave: null, handleReset: null
});
