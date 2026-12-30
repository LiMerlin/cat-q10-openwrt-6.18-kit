'use strict';
'require view';
'require rpc';
'require poll';

var callThermal = rpc.declare({
	object: 'rg500l-panel',
	method: 'thermal',
	expect: {}
});

var LABELS = {
	soc_dram_ntc: 'SoC / DRAM 温度',
	pmic_vcore: 'PMIC 核心供电 (VCore)',
	pmic_vproc: 'PMIC 处理器供电 (VProc)',
	pmic_vgpu: 'PMIC GPU 供电',
	md_rf: 'Modem 基带射频',
	nrpa_ntc: '5G 功放 (NR PA)',
	ltepa_ntc: '4G 功放 (LTE PA)',
	rf_ntc: '射频前端 (RF NTC)',
	phy_eth0: '2.5G 网口 PHY 0 (RTL8221B)',
	phy_eth1: '2.5G 网口 PHY 1 (RTL8221B)',
	conn_gps: 'GNSS / GPS'
};

function tColor(c) {
	if (c >= 75) return '#ef4444';
	if (c >= 58) return '#f59e0b';
	return '#10b981';
}

return view.extend({
	load: function() { return callThermal(); },

	buildView: function(data) {
		var zones = (data.zones || []).slice().sort(function(a, b) {
			return (Number(b.temp_mc) || 0) - (Number(a.temp_mc) || 0);
		});
		var maxC = 0, pmicC = 0, phyC = 0, rfC = 0;
		zones.forEach(function(z) {
			var c = (Number(z.temp_mc) || 0) / 1000;
			if (c > maxC) maxC = c;
			if (z.type === 'pmic_vcore' || z.type === 'soc_dram_ntc') pmicC = Math.max(pmicC, c);
			if (z.type === 'phy_eth0' || z.type === 'phy_eth1') phyC = Math.max(phyC, c);
			if (z.type === 'nrpa_ntc' || z.type === 'ltepa_ntc' || z.type === 'md_rf' || z.type === 'rf_ntc') rfC = Math.max(rfC, c);
		});

		var rows = zones.map(function(z) {
			var c = (Number(z.temp_mc) || 0) / 1000;
			var col = tColor(c);
			var pct = Math.max(5, Math.min(100, Math.round(c)));
			return E('div', { 'class': 'rg-th-item' }, [
				E('div', { 'class': 'rg-th-top' }, [
					E('span', { 'class': 'rg-th-name' }, LABELS[z.type] || z.type),
					E('span', { 'class': 'rg-th-raw' }, z.type),
					E('strong', { 'class': 'rg-th-val', 'style': 'color:' + col }, c.toFixed(1) + ' °C')
				]),
				E('div', { 'class': 'rg-th-bar' }, [
					E('div', { 'class': 'rg-th-fill', 'style': 'width:' + pct + '%;background:' + col })
				])
			]);
		});

		return E('div', { 'class': 'rg-th-wrap' }, [
			E('div', { 'class': 'rg-th-kpis' }, [
				E('div', { 'class': 'rg-th-kpi' }, [ E('div', {}, '整机最高温'), E('strong', { 'style': 'color:' + tColor(maxC) }, maxC.toFixed(1) + ' °C') ]),
				E('div', { 'class': 'rg-th-kpi' }, [ E('div', {}, 'SoC / PMIC'), E('strong', { 'style': 'color:' + tColor(pmicC) }, pmicC.toFixed(1) + ' °C') ]),
				E('div', { 'class': 'rg-th-kpi' }, [ E('div', {}, '2.5G 网口 PHY'), E('strong', { 'style': 'color:' + tColor(phyC) }, phyC.toFixed(1) + ' °C') ]),
				E('div', { 'class': 'rg-th-kpi' }, [ E('div', {}, '5G/4G 射频功放'), E('strong', { 'style': 'color:' + tColor(rfC) }, rfC.toFixed(1) + ' °C') ])
			]),
			E('div', { 'class': 'rg-th-meta' },
				'系统负载: ' + (data.load || '-') + '  |  内存已用: ' + Math.round((data.mem_used_kb || 0) / 1024) + ' / ' + Math.round((data.mem_total_kb || 0) / 1024) + ' MB  |  每 3 秒自动刷新'),
			E('div', { 'class': 'rg-th-grid' }, rows)
		]);
	},

	render: function(data) {
		var self = this;
		var style = E('style', {}, `
			.rg-th-wrap { display:flex; flex-direction:column; gap:14px; }
			.rg-th-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:12px; }
			.rg-th-kpi { padding:16px 18px; border-radius:12px; border:1px solid rgba(127,127,127,0.2); background:var(--background-color-high, rgba(255,255,255,0.82)); }
			.rg-th-kpi > div { font-size:12px; opacity:.72; margin-bottom:6px; }
			.rg-th-kpi > strong { font-size:24px; }
			.rg-th-meta { font-size:12px; opacity:.75; padding:2px 4px; }
			.rg-th-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:10px; }
			.rg-th-item { padding:12px 14px; border-radius:10px; border:1px solid rgba(127,127,127,0.18); background:var(--background-color-high, rgba(255,255,255,0.82)); }
			.rg-th-top { display:flex; align-items:center; gap:8px; font-size:13px; }
			.rg-th-name { font-weight:600; }
			.rg-th-raw { font-size:11px; opacity:.55; font-family:monospace; }
			.rg-th-val { margin-left:auto; font-size:14px; }
			.rg-th-bar { height:6px; border-radius:99px; background:rgba(127,127,127,0.18); overflow:hidden; margin-top:8px; }
			.rg-th-fill { height:100%; border-radius:99px; transition:width .3s ease; }
		`);
		var root = E('div', { 'id': 'rg500l-th-root' }, [ this.buildView(data) ]);
		poll.add(function() {
			return callThermal().then(function(res) {
				var el = document.getElementById('rg500l-th-root');
				if (el) { el.innerHTML = ''; el.appendChild(self.buildView(res)); }
			}).catch(function() {});
		}, 3);
		return E('div', {}, [ E('h2', {}, '温度监控'), style, root ]);
	},

	handleSaveApply: null, handleSave: null, handleReset: null
});
