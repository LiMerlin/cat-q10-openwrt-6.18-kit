local json = require('luci.jsonc')
local M = {}
local SENT_PATH = '/data/q10-sms-sent.json'
local INBOX_PATH = '/data/q10-sms-inbox.json'
local WIND_PATH = '/data/wind/sms-v1.json'

local function read_json(path)
	local f = io.open(path, 'r')
	if not f then return nil end
	local s = f:read('*a')
	f:close()
	return json.parse(s)
end

local function write_json(path, tbl)
	local tmp = path .. '.tmp'
	local f = assert(io.open(tmp, 'w'))
	f:write(json.stringify(tbl, false) .. '\n')
	f:close()
	os.rename(tmp, path)
end

local function swap_bcd(digits)
	if (#digits % 2) == 1 then digits = digits .. 'F' end
	local out = {}
	for i = 1, #digits, 2 do
		out[#out + 1] = digits:sub(i + 1, i + 1) .. digits:sub(i, i)
	end
	return table.concat(out)
end

local function get_smsc()
	local p = io.popen("/usr/sbin/q10-cell-cli --at_cmd_old 'AT+CSCA?' 2>/dev/null")
	if p then
		local s = p:read('*a') or ''
		p:close()
		local m = s:match('%+CSCA:%s*"(%+?%d+)"')
		if m and #m > 0 then return m end
	end
	return '+8613334113200'
end

local function get_ims()
	local p = io.popen("/usr/sbin/q10-cell-cli --ims_get_status 2>/dev/null")
	if not p then return 'Unknown' end
	local s = (p:read('*a') or ''):gsub('%s+$', '')
	p:close()
	return s ~= '' and s or 'Unknown'
end

local function utf8_to_codepoints(s)
	local cps = {}
	local i, n = 1, #s
	while i <= n do
		local c = s:byte(i)
		local cp
		if c < 0x80 then
			cp = c; i = i + 1
		elseif c < 0xE0 then
			cp = (c - 0xC0) * 64 + ((s:byte(i + 1) or 0x80) - 0x80); i = i + 2
		elseif c < 0xF0 then
			cp = (c - 0xE0) * 4096 + ((s:byte(i + 1) or 0x80) - 0x80) * 64 + ((s:byte(i + 2) or 0x80) - 0x80); i = i + 3
		else
			cp = 0x3F; i = i + 4
		end
		cps[#cps + 1] = cp
	end
	return cps
end

local function cps_to_hex(cps, a, b)
	local out = {}
	for i = a, b do
		out[#out + 1] = string.format('%04X', cps[i])
	end
	return table.concat(out)
end

local function build_pdus(num, text, sca)
	local sca_ton = (sca:sub(1, 1) == '+' or sca:sub(1, 2) == '86') and '91' or '81'
	local sca_dig = sca:gsub('^%+', '')
	local sca_bcd = swap_bcd(sca_dig)
	local sca_hdr = string.format('%02X%s%s', 1 + (#sca_bcd / 2), sca_ton, sca_bcd)

	local da_ton = (num:sub(1, 1) == '+') and '91' or '81'
	local da_dig = num:gsub('^%+', '')
	local da_bcd = swap_bcd(da_dig)
	local da_hdr = string.format('%02X%s%s', #da_dig, da_ton, da_bcd)

	local cps = utf8_to_codepoints(text)
	if #cps <= 70 then
		local ud = cps_to_hex(cps, 1, #cps)
		return { sca_hdr .. '1100' .. da_hdr .. '0008AA' .. string.format('%02X', #ud / 2) .. ud }
	end
	local pdus = {}
	local total = math.ceil(#cps / 67)
	assert(total <= 6, '短信过长（最多 6 条分片）')
	local ref = (os.time() % 255) + 1
	for idx = 1, total do
		local a = (idx - 1) * 67 + 1
		local b = math.min(#cps, idx * 67)
		local udh = string.format('050003%02X%02X%02X', ref, total, idx)
		local ud = udh .. cps_to_hex(cps, a, b)
		pdus[#pdus + 1] = sca_hdr .. '5100' .. da_hdr .. '0008AA' .. string.format('%02X', #ud / 2) .. ud
	end
	return pdus
end

function M.list()
	local items = {}
	local idb = read_json(INBOX_PATH)
	if type(idb) == 'table' then
		for _, r in ipairs(idb) do
			items[#items + 1] = { id = tostring(r.id or ''), dir = 'recv', phone = tostring(r.phone or ''), text = tostring(r.text or ''), ts = tonumber(r.ts) or 0, source = 'sim' }
		end
	end
	local wd = read_json(WIND_PATH)
	if wd and type(wd.records) == 'table' then
		for _, r in ipairs(wd.records) do
			items[#items + 1] = {
				id = 'w_' .. tostring(r.id or 0),
				dir = (r.type == 'sent') and 'sent' or 'recv',
				phone = tostring(r.phone or ''),
				text = tostring(r.text or ''),
				ts = tonumber(r.timestamp) or tonumber(r.source_timestamp) or 0,
				source = 'wind'
			}
		end
	end
	local sd = read_json(SENT_PATH)
	if type(sd) == 'table' then
		for _, r in ipairs(sd) do
			items[#items + 1] = {
				id = tostring(r.id or ''),
				dir = 'sent',
				phone = tostring(r.phone or ''),
				text = tostring(r.text or ''),
				ts = tonumber(r.ts) or 0,
				mr = r.mr,
				source = 'q10'
			}
		end
	end
	table.sort(items, function(a, b) return (a.ts or 0) > (b.ts or 0) end)
	return { ok = true, ims = get_ims(), items = items }
end

function M.send(a)
	local num = tostring(a.number or ''):gsub('[%s%-%(%)]', '')
	local text = tostring(a.text or ''):gsub('^%s+', ''):gsub('%s+$', '')
	assert(num:match('^%+?%d+$') and #num >= 3 and #num <= 20, '号码格式无效')
	assert(#text > 0, '短信内容不能为空')

	local sca = get_smsc()
	local pdus = build_pdus(num, text, sca)
	local last_mr = nil
	for idx, pdu in ipairs(pdus) do
		local cmd = string.format("flock /var/lock/q10-mipc.lock timeout 35 /usr/sbin/q10-sms --send-pdu '%s' 2>&1", pdu)
		local p = assert(io.popen(cmd))
		local out = p:read('*a') or ''
		p:close()
		local res = tonumber(out:match('SMS_RESULT=(%d+)'))
		local mr = tonumber(out:match('MR=(%d+)'))
		if res ~= 0 then
			return { ok = false, error = '发送失败（分片 ' .. idx .. '/' .. #pdus .. '）：' .. (out:gsub('%s+$', '')), ims = get_ims() }
		end
		last_mr = mr
	end

	local sd = read_json(SENT_PATH)
	if type(sd) ~= 'table' then sd = {} end
	table.insert(sd, 1, { id = 's_' .. tostring(os.time()) .. '_' .. tostring(last_mr or 0), phone = num, text = text, ts = os.time(), mr = last_mr })
	while #sd > 100 do table.remove(sd) end
	pcall(write_json, SENT_PATH, sd)
	return { ok = true, mr = last_mr, parts = #pdus, smsc = sca }
end

if arg and arg[1] then
	local m = arg[1]
	local ok, r = pcall(function()
		if m == 'list' then return M.list()
		elseif m == 'send' then return M.send(json.parse(io.read('*a')) or {})
		else error('unsupported') end
	end)
	print(json.stringify(ok and r or { ok = false, error = tostring(r):gsub('^.-:%d+: ', '') }))
end
