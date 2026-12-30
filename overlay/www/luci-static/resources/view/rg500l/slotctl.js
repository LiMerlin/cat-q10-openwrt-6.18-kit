'use strict';
'require view';
'require rpc';
'require ui';

var callStatus = rpc.declare({ object: 'rg500l-panel', method: 'slot_status', expect: {} });
var callSwitch = rpc.declare({ object: 'rg500l-panel', method: 'slot_switch', expect: {} });
var callReboot = rpc.declare({ object: 'rg500l-panel', method: 'slot_reboot', expect: {} });

return view.extend({
	load: function() { return callStatus(); },

	renderSlotCard: function(title, key, info, isActive, isNext) {
		info = info || {};
		var okTag = function(v) {
			return E('span', { 'class': 'rg-s-tag ' + (v ? 'ok' : 'bad') }, v ? '正常' : '缺失');
		};
		var badgeText = isActive ? '当前运行槽位' : (isNext ? '下次启动槽位' : '备用槽位');
		var badgeCls = isActive ? 'cur' : (isNext ? 'next' : 'idle');
		return E('div', { 'class': 'rg-s-card ' + (isActive ? 'is-active' : '') }, [
			E('div', { 'class': 'rg-s-hd' }, [
				E('strong', {}, title),
				E('span', { 'class': 'rg-s-badge ' + badgeCls }, badgeText)
			]),
			E('div', { 'class': 'rg-s-row' }, [ E('span', {}, '基带版本'), E('strong', { 'class': 'rg-mono' }, info.baseband || '未知') ]),
			E('div', { 'class': 'rg-s-row' }, [ E('span', {}, 'boot_' + key + ' 内核分区'), okTag(info.boot) ]),
			E('div', { 'class': 'rg-s-row' }, [ E('span', {}, 'rootfs_' + key + ' 根文件系统'), okTag(info.rootfs) ]),
			E('div', { 'class': 'rg-s-row' }, [ E('span', {}, 'md1img_' + key + ' 基带镜像'), okTag(info.md1img) ]),
			E('div', { 'class': 'rg-s-row' }, [ E('span', {}, 'md1dsp_' + key + ' DSP 镜像'), okTag(info.md1dsp) ])
		]);
	},

	render: function(data) {
		var cur = (data.active || 'a').toLowerCase();
		var next = (data.next || cur).toLowerCase();
		var target = (next === 'a') ? 'B' : 'A';
		var style = E('style', {}, `
			.rg-s-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(300px,1fr)); gap:16px; margin-top:12px; }
			.rg-s-card { padding:18px 20px; border-radius:14px; border:1px solid rgba(127,127,127,0.22); background:var(--background-color-high, rgba(255,255,255,0.82)); }
			.rg-s-card.is-active { border-color:#2563eb; box-shadow:0 0 0 1px rgba(37,99,235,0.25); }
			.rg-s-hd { display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; font-size:16px; }
			.rg-s-badge { font-size:12px; padding:3px 10px; border-radius:999px; font-weight:600; }
			.rg-s-badge.cur { background:rgba(37,99,235,0.16); color:#2563eb; }
			.rg-s-badge.next { background:rgba(245,158,11,0.18); color:#d97706; }
			.rg-s-badge.idle { background:rgba(127,127,127,0.14); opacity:.8; }
			.rg-s-row { display:flex; justify-content:space-between; align-items:center; padding:8px 0; border-bottom:1px dashed rgba(127,127,127,0.16); font-size:13px; gap:8px; }
			.rg-s-row:last-child { border-bottom:none; }
			.rg-s-tag { font-size:12px; font-weight:600; padding:2px 8px; border-radius:6px; }
			.rg-s-tag.ok { background:rgba(16,185,129,0.16); color:#059669; }
			.rg-s-tag.bad { background:rgba(239,68,68,0.16); color:#dc2626; }
			.rg-s-ops { margin-top:18px; padding:16px 20px; border-radius:14px; border:1px solid rgba(127,127,127,0.2); background:var(--background-color-high, rgba(255,255,255,0.82)); }
			.rg-s-btns { display:flex; flex-wrap:wrap; gap:10px; margin-top:12px; }
			.rg-mono { font-family:monospace; font-size:12px; word-break:break-all; }
			#rg-slot-msg { margin-top:12px; font-family:monospace; font-size:12px; white-space:pre-wrap; opacity:.85; }
		`);

		var msgBox = E('div', { 'id': 'rg-slot-msg' }, '当前内核: ' + (data.kernel || '-') + '\nmisc (mtd3): ' + (data.query || data.raw || '-'));

		var btnSwitch = E('button', {
			'class': 'cbi-button cbi-button-apply',
			'click': function() {
				if (!confirm('确认修改 misc (mtd3) 将下次启动槽位切换为 Slot ' + target + ' 吗？（不会修改任何系统分区数据，重启后生效）')) return;
				msgBox.textContent = '正在写入 misc (mtd3) 切换槽位...';
				callSwitch().then(function(res) {
					msgBox.textContent = (res.ok ? '切换成功:\n' : '切换失败:\n') + (res.output || '') + '\n' + (res.query || '');
					if (res.ok) {
						target = (target === 'A') ? 'B' : 'A';
						btnSwitch.textContent = '切换下次启动至 Slot ' + target;
					}
				}).catch(function(err) {
					msgBox.textContent = '请求失败: ' + err;
				});
			}
		}, '切换下次启动至 Slot ' + target);

		var btnReboot = E('button', {
			'class': 'cbi-button cbi-button-negative',
			'click': function() {
				if (!confirm('确认立即重启路由器吗？')) return;
				msgBox.textContent = '正在重启设备，请等待约 1 分钟后刷新页面...';
				callReboot();
			}
		}, '立即重启设备');

		return E('div', {}, [
			E('h2', {}, 'A/B 槽位管理'),
			E('div', { 'class': 'cbi-map-descr' }, '查看 CAT Q10 (MT6890 46 分区 asymAB NAND) 双槽位分区与基带信息，支持安全切换下次启动槽位（仅重写 misc mtd3 的 AB0 启动优先级，不改动任何系统分区）。'),
			style,
			E('div', { 'class': 'rg-s-grid' }, [
				this.renderSlotCard(cur === 'a' ? ('Slot A (槽位 A · ' + (data.kernel || '当前系统') + ')') : 'Slot A (槽位 A · 原厂备用 4.19)', 'a', data.slot_a, cur === 'a', next === 'a'),
				this.renderSlotCard(cur === 'b' ? ('Slot B (槽位 B · ' + (data.kernel || '当前系统') + ')') : 'Slot B (槽位 B · Linux 6.18)', 'b', data.slot_b, cur === 'b', next === 'b')
			]),
			E('div', { 'class': 'rg-s-ops' }, [
				E('strong', {}, '槽位切换操作'),
				E('div', { 'class': 'rg-s-btns' }, [ btnSwitch, btnReboot ]),
				msgBox
			])
		]);
	},

	handleSaveApply: null, handleSave: null, handleReset: null
});
