'use strict';
'require view';
'require ui';

function append(parent, child) {
	if (child === null || child === undefined)
		return parent;

	if (Array.isArray(child)) {
		for (var i = 0; i < child.length; i++)
			append(parent, child[i]);
		return parent;
	}

	if (child.nodeType) {
		parent.appendChild(child);
		return parent;
	}

	parent.appendChild(document.createTextNode(String(child)));
	return parent;
}

function h(tag, attrs, children) {
	return append(E(tag, attrs || {}), children);
}

function style() {
	return h('style', {}, [
		'.cmodem-at-page{max-width:980px;margin:0 auto;padding:14px 18px 20px;box-sizing:border-box;background:linear-gradient(90deg,#e9fbf7 0%,#f5faff 55%,#f7fbff 100%);border-radius:8px}',
		'.cbi-page-actions{display:none!important}',
		'.cmodem-at-card{background:#fff;border-left:4px solid #35bfd1;border-radius:8px;box-shadow:0 10px 28px rgba(15,23,42,.08);padding:18px;box-sizing:border-box;min-width:0}',
		'.cmodem-at-card h3{font-size:18px;font-weight:900;margin:0 0 14px;color:#111827}',
		'.cmodem-at-field{margin-bottom:12px}.cmodem-at-field label{display:block;margin:0 0 6px;font-size:13px;font-weight:900;color:#667085}',
		'.cmodem-at-field textarea{width:100%;min-height:96px;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#fff;font-family:monospace;font-size:13px;resize:vertical}',
		'.cmodem-at-field input{width:100%;height:36px;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:4px 10px;background:#fff;font-family:monospace}',
		'.cmodem-at-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.cmodem-at-actions .btn{border-radius:8px;font-weight:800;min-height:32px}',
		'.cmodem-at-output{min-height:220px;margin:0;white-space:pre-wrap;word-break:break-word;border:1px solid #d8e2ed;border-radius:8px;background:#0f172a;color:#d1e7ff;padding:12px;box-sizing:border-box;font-family:monospace;font-size:13px;line-height:1.45}',
		'.cmodem-at-output[data-state="error"]{background:#2a0f14;color:#ffd8d8;border-color:#feb2b2}',
		'@media (max-width:760px){.cmodem-at-page{padding:8px;border-radius:0}.cmodem-at-card{padding:14px}.cmodem-at-actions{display:grid;grid-template-columns:1fr 1fr}.cmodem-at-actions .btn{width:100%}}',
		'@media (max-width:420px){.cmodem-at-actions{grid-template-columns:1fr}}'
	].join(''));
}

function fetchWithTimeout(url, options, timeoutMs) {
	var controller = window.AbortController ? new AbortController() : null;
	var timer;
	var raceTimer;
	var request;

	options = options || {};
	timeoutMs = timeoutMs || 20000;

	if (controller)
		options.signal = controller.signal;

	request = fetch(url, options).catch(function(err) {
		if (err && err.name == 'AbortError')
			throw new Error('request timeout');
		throw err;
	});

	timer = window.setTimeout(function() {
		if (controller)
			controller.abort();
	}, timeoutMs);

	if (!controller) {
		request = Promise.race([
			request,
			new Promise(function(resolve, reject) {
				raceTimer = window.setTimeout(function() {
					reject(new Error('request timeout'));
				}, timeoutMs);
			})
		]);
	}

	return request.finally(function() {
		window.clearTimeout(timer);
		if (raceTimer)
			window.clearTimeout(raceTimer);
	});
}

return view.extend({
	modemApiUrl: function(method) {
		return L.url('admin/modem/cmodem/api') + '?method=' + encodeURIComponent(method);
	},

	setOutput: function(text, state) {
		var node = document.getElementById('cmodem-at-output');
		if (!node)
			return;
		node.setAttribute('data-state', state || 'ok');
		node.textContent = text || '';
	},

	readCommand: function() {
		var node = document.getElementById('cmodem-at-command');
		return node ? String(node.value || '').trim() : '';
	},

	setCommand: function(command) {
		var node = document.getElementById('cmodem-at-command');
		if (node)
			node.value = command || '';
	},

	sendCommand: function(command) {
		var self = this;
		command = String(command || this.readCommand()).trim();

		if (!command) {
			this.setOutput('请输入 AT 指令。', 'error');
			return;
		}

		if (!/^AT/i.test(command)) {
			this.setOutput('AT 指令必须以 AT 开头。', 'error');
			return;
		}

		this.setOutput('> ' + command + '\n\n执行中...');

		return fetchWithTimeout(this.modemApiUrl('exec_at'), {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
			body: 'command=' + encodeURIComponent(command)
		}, 30000).then(function(res) {
			return res.json().catch(function() {
				return { code: res.status, result: res.statusText || 'AT command failed' };
			}).then(function(json) {
				if (!res.ok || (json && json.code && json.code != 200))
					throw new Error((json && (json.result || json.message)) || ('HTTP ' + res.status));
				return json;
			});
		}).then(function(json) {
			self.setOutput('> ' + command + '\n\n' + (json.output || ''));
		}).catch(function(err) {
			self.setOutput('> ' + command + '\n\n执行失败：' + err.message, 'error');
		});
	},

	render: function() {
		var self = this;

		return h('div', { 'class': 'cmodem-at-page' }, [
			style(),
			h('div', { 'class': 'cmodem-at-card' }, [
				h('h3', {}, 'AT 调试'),
				h('div', { 'class': 'cmodem-at-field' }, [
					h('label', { 'for': 'cmodem-at-command' }, 'AT 指令'),
					h('textarea', {
						'id': 'cmodem-at-command',
						'placeholder': '例如：AT+CGSN'
					}, '')
				]),
				h('div', { 'class': 'cmodem-at-actions' }, [
					h('button', {
						'class': 'btn cbi-button-positive',
						'click': function() {
							self.sendCommand();
						}
					}, '发送'),
					h('button', {
						'class': 'btn cbi-button',
						'click': function() {
							self.setOutput('');
						}
					}, '清空输出')
				]),
				h('div', { 'class': 'cmodem-at-field' }, [
					h('label', {}, '返回'),
					h('pre', { 'id': 'cmodem-at-output', 'class': 'cmodem-at-output' }, '')
				])
			])
		]);
	}
});
