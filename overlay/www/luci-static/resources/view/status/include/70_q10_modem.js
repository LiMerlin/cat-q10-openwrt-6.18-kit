'use strict';
'require baseclass';

return baseclass.extend({
	title: _('基带管理'),
	render: function() {
		function pill(label, path) {
			return E('a', {
				'href': L.url(path),
				'style': 'display:inline-block;background:#5e72e4;color:#fff;border-radius:18px;' +
				         'padding:6px 14px;margin-right:8px;font:600 12.5px/1.4 sans-serif;' +
				         'box-shadow:0 2px 6px rgba(94,114,228,.25);text-decoration:none;cursor:pointer'
			}, [ label ]);
		}

		return E('div', { 'style': 'display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:4px 0' }, [
			E('span', { 'style': 'color:var(--text-muted,#555);font-size:13px;margin-right:6px' },
				[ _('Q10 原生 LuCI 基带控制面') ]),
			pill(_('蜂窝概览'), 'admin/modem/overview'),
			pill(_('锁频与锁小区'), 'admin/modem/bandlock'),
			pill(_('拨号与网络'), 'admin/modem/network'),
			pill(_('蜂窝短信'), 'admin/modem/sms'),
			pill(_('蜂窝语音'), 'admin/modem/voice'),
			pill(_('AT 调试'), 'admin/modem/tools')
		]);
	}
});
