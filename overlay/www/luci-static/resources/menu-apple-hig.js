'use strict';
'require baseclass';
'require ui';

function svgIcon(name) {
	var paths = {
		home: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
		status: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
		modem: '<rect x="5" y="2" width="14" height="20" rx="2.5"/><path d="M10 18h4"/>',
		network: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
		system: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
		services: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
		logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
		dot: '<circle cx="12" cy="12" r="3.5"/>'
	};
	var wrap = document.createElement('span');
	wrap.className = 'ah-ico';
	wrap.setAttribute('aria-hidden', 'true');
	wrap.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (paths[name] || paths.dot) + '</svg>';
	return wrap;
}

function chevronSvg() {
	var s = document.createElement('span');
	s.className = 'ah-chevron';
	s.setAttribute('aria-hidden', 'true');
	s.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';
	return s;
}

return baseclass.extend({
	__init__: function() {
		this.bindMobileDrawer();
		this.highlightTabbar();
		ui.menu.load().then(L.bind(this.render, this));
	},

	bindMobileDrawer: function() {
		var menuBtn = document.getElementById('ah-menu-btn');
		var closeBtn = document.getElementById('ah-close-btn');
		var sidebar = document.getElementById('mainmenu');
		var backdrop = document.getElementById('ah-backdrop');

		function setOpen(open) {
			if (!sidebar) return;
			sidebar.classList.toggle('is-open', open);
			if (backdrop) backdrop.classList.toggle('is-open', open);
			if (menuBtn) menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
		}

		if (menuBtn) menuBtn.addEventListener('click', function() { setOpen(true); });
		if (closeBtn) closeBtn.addEventListener('click', function() { setOpen(false); });
		if (backdrop) backdrop.addEventListener('click', function() { setOpen(false); });
		document.addEventListener('keydown', function(e) { if (e.key === 'Escape') setOpen(false); });
	},

	highlightTabbar: function() {
		var page = document.body.getAttribute('data-page') || '';
		document.querySelectorAll('#ah-tabbar .ah-tabbar-item').forEach(function(a) {
			var m = a.getAttribute('data-tab-match') || '';
			if (m && page.indexOf(m) === 0) a.setAttribute('aria-current', 'page');
		});
	},

	render: function(tree) {
		var node = tree;
		var url = '';
		this.renderModeMenu(tree);

		if (L.env.dispatchpath.length >= 3) {
			for (var i = 0; i < 3 && node; i++) {
				node = node.children && node.children[L.env.dispatchpath[i]];
				url = url + (url ? '/' : '') + L.env.dispatchpath[i];
			}
			if (node) this.renderTabMenu(node, url);
		}
	},

	renderTabMenu: function(tree, url, level) {
		var container = document.querySelector('#tabmenu');
		if (!container) return E([]);
		var ul = E('ul', { 'class': 'tabs' });
		var children = ui.menu.getChildren(tree);
		var activeNode = null;

		children.forEach(function(child) {
			var isActive = (L.env.dispatchpath[3 + (level || 0)] == child.name);
			var cls = 'tabmenu-item-' + child.name + (isActive ? ' active' : '');
			ul.appendChild(E('li', { 'class': cls }, [
				E('a', { 'href': L.url(url, child.name) }, [ _(child.title) ])
			]));
			if (isActive) activeNode = child;
		});

		if (ul.children.length === 0) return E([]);
		container.appendChild(ul);
		container.style.display = '';
		if (activeNode) this.renderTabMenu(activeNode, url + '/' + activeNode.name, (level || 0) + 1);
		return ul;
	},

	renderMainMenu: function(tree, url) {
		var host = document.getElementById('ah-sidebar-nav');
		if (!host) return;
		host.innerHTML = '';

		var dp = L.env.dispatchpath || [];
		var children = ui.menu.getChildren(tree);
		var toolbarTitle = document.getElementById('ah-toolbar-title');

		children.forEach(function(child) {
			var sub = ui.menu.getChildren(child);
			var isGroupActive = (dp[1] === child.name);
			var iconKey = child.name === 'windmodem' ? 'home' :
				(child.name === 'modem' ? 'modem' :
				(child.name === 'status' ? 'status' :
				(child.name === 'network' ? 'network' :
				(child.name === 'system' ? 'system' :
				(child.name === 'logout' ? 'logout' : 'services')))));

			if (!sub.length) {
				var a = E('a', {
					'class': 'ah-sidebar-row',
					'href': L.url(url, child.name)
				}, [ svgIcon(iconKey), E('span', {}, _(child.title)) ]);
				if (isGroupActive) {
					a.setAttribute('aria-current', 'page');
					if (toolbarTitle) toolbarTitle.textContent = _(child.title);
				}
				host.appendChild(a);
				return;
			}

			var details = E('details', { 'class': 'ah-sidebar-group' });
			if (isGroupActive || child.name === 'modem' || child.name === 'status')
				details.setAttribute('open', 'open');

			details.appendChild(E('summary', {}, [
				E('span', {}, _(child.title)),
				chevronSvg()
			]));

			var nav = E('nav', { 'class': 'ah-sidebar-nav' });
			sub.forEach(function(item) {
				var isItemActive = (isGroupActive && dp[2] === item.name);
				var link = E('a', {
					'class': 'ah-sidebar-row',
					'href': L.url(url, child.name, item.name)
				}, [ svgIcon(iconKey), E('span', {}, _(item.title)) ]);
				if (isItemActive) {
					link.setAttribute('aria-current', 'page');
					if (toolbarTitle) toolbarTitle.textContent = _(child.title) + ' · ' + _(item.title);
				}
				nav.appendChild(link);
			});

			details.appendChild(nav);
			host.appendChild(details);
		});
	},

	renderModeMenu: function(tree) {
		var ul = document.querySelector('#modemenu');
		var children = ui.menu.getChildren(tree);
		var self = this;

		children.forEach(function(child, index) {
			var isActive = L.env.requestpath.length ? (child.name === L.env.requestpath[0]) : (index === 0);
			if (ul) {
				ul.appendChild(E('li', { 'class': isActive ? 'active' : '' }, [
					E('a', { 'href': L.url(child.name) }, [ _(child.title) ])
				]));
			}
			if (isActive) self.renderMainMenu(child, child.name);
		});

		if (ul && ul.children.length > 1) ul.style.display = '';
	}
});
