'use strict';
'require baseclass';

return baseclass.extend({
	title: _('Wind Modem'),
	render: function() {
		var host = window.location.hostname || '192.168.11.1';
		var windUrl = 'http://' + host + ':50051/#/network';
		var luciUrl = L.url('admin/modem/windmodem');

		function pill(label, url, newtab) {
			var attrs = {
				'href': url,
				'style': 'display:inline-block;background:#1976d2;color:#fff;border-radius:18px;' +
				         'padding:6px 16px;margin-right:10px;font:600 13px/1.4 sans-serif;' +
				         'box-shadow:0 2px 6px rgba(0,0,0,.25);text-decoration:none;cursor:pointer'
			};
			if (newtab) attrs['target'] = '_blank';
			return E('a', attrs, [ label ]);
		}

		return E('div', { 'style': 'display:flex;align-items:center;gap:8px;padding:4px 0' }, [
			E('span', { 'style': 'color:#555;font-size:13px' },
				[ _('蜂窝/短信/网络管理') ]),
			pill(_('LuCI 管理页'), luciUrl, false),
			pill(_('独立页面 ↗'), windUrl, true)
		]);
	}
});
