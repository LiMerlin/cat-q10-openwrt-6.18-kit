'use strict';
'require view';

return view.extend({
	render: function() {
		var host = window.location.hostname || '192.168.11.1';
		var windUrl = 'http://' + host + ':50051/';

		var style = E('style', {}, [
			'.wm-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}',
			'.wm-title-grp{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}',
			'.wm-sub{font-size:13px;font-weight:400;color:var(--text-muted,#64748b)}',
			'.wm-open-btn{display:inline-flex;align-items:center;gap:6px;background:var(--primary,#5e72e4);color:#fff !important;',
			'border-radius:8px;padding:7px 14px;font:500 13px/1.2 sans-serif;text-decoration:none !important;',
			'box-shadow:0 2px 6px rgba(94,114,228,.28);transition:opacity .15s ease,transform .15s ease}',
			'.wm-open-btn:hover{opacity:.92;transform:translateY(-1px)}',
			'.wm-frame-card{padding:0 !important;overflow:hidden;border-radius:var(--radius-card,12px)}',
			'.wm-iframe{width:100%;height:calc(100vh - 215px);min-height:580px;border:0;display:block;background:var(--card-bg,#fff)}'
		].join('\n'));

		var openBtn = E('a', {
			'href': windUrl + '#/network',
			'target': '_blank',
			'class': 'wm-open-btn'
		}, [ _('独立打开 Wind Modem'), ' ↗' ]);

		var header = E('h2', { 'class': 'wm-header' }, [
			E('span', { 'class': 'wm-title-grp' }, [
				E('span', {}, _('Wind Modem 管理')),
				E('span', { 'class': 'wm-sub' }, _('蜂窝信号 · 短信 · 锁频 · 网络设置'))
			]),
			openBtn
		]);

		var frameCard = E('div', { 'class': 'cbi-section wm-frame-card' }, [
			E('iframe', {
				'src': windUrl,
				'class': 'wm-iframe',
				'allow': 'clipboard-read; clipboard-write'
			})
		]);

		return E('div', { 'class': 'cbi-map' }, [ style, header, frameCard ]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
