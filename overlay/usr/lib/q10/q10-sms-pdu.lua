-- Native Q10 SIM/ME SMS PDU poller, decoder & multi-channel forwarder trigger
local json = require('luci.jsonc')
local INBOX_PATH = '/data/q10-sms-inbox.json'
local SENT_PATH = '/data/q10-sms-sent.json'
local WIND_PATH = '/data/wind/sms-v1.json'

local function read_json(path)
	local f = io.open(path, 'r')
	if not f then return nil end
	local s = f:read('*a'); f:close()
	return json.parse(s)
end

local function write_json(path, tbl)
	local tmp = path .. '.tmp'
	local f = assert(io.open(tmp, 'w'))
	f:write(json.stringify(tbl, false) .. '\n')
	f:close()
	os.rename(tmp, path)
end

local function sh_quote(s)
	return "'" .. tostring(s or ''):gsub("'", "'\\''") .. "'"
end

local function at(cmd)
	local p = io.popen('Q10_MIPC_TIMEOUT=8 /usr/sbin/q10-cell-cli --at_cmd ' .. sh_quote(cmd) .. ' 2>/dev/null')
	if not p then return '' end
	local s = p:read('*a') or ''
	p:close()
	return s:gsub('\r', '')
end

local function unswap_bcd(hex)
	local out = {}
	for i = 1, #hex, 2 do
		local a = hex:sub(i, i)
		local b = hex:sub(i + 1, i + 1)
		if b ~= '' and b:upper() ~= 'F' then out[#out + 1] = b end
		if a ~= '' and a:upper() ~= 'F' then out[#out + 1] = a end
	end
	return table.concat(out)
end

local function ucs2_to_utf8(hex)
	local out = {}
	for i = 1, #hex - 3, 4 do
		local cp = tonumber(hex:sub(i, i + 3), 16) or 0x3F
		if cp < 0x80 then
			out[#out + 1] = string.char(cp)
		elseif cp < 0x800 then
			out[#out + 1] = string.char(0xC0 + math.floor(cp / 64), 0x80 + (cp % 64))
		else
			out[#out + 1] = string.char(
				0xE0 + math.floor(cp / 4096),
				0x80 + (math.floor(cp / 64) % 64),
				0x80 + (cp % 64)
			)
		end
	end
	return table.concat(out)
end

local function gsm7_decode(hex, skip_bits, count)
	local bytes = {}
	for i = 1, #hex - 1, 2 do
		bytes[#bytes + 1] = tonumber(hex:sub(i, i + 1), 16) or 0
	end
	local out = {}
	local bitpos = skip_bits or 0
	for _ = 1, count do
		local byte_idx = math.floor(bitpos / 8) + 1
		local bit_off = bitpos % 8
		if byte_idx > #bytes then break end
		local v = math.floor(bytes[byte_idx] / (2 ^ bit_off))
		if bit_off > 1 and byte_idx < #bytes then
			v = v + bytes[byte_idx + 1] * (2 ^ (8 - bit_off))
		end
		v = v % 128
		if v == 0 then out[#out + 1] = '@'
		elseif v >= 32 and v <= 126 then out[#out + 1] = string.char(v)
		elseif v == 10 or v == 13 then out[#out + 1] = '\n'
		else out[#out + 1] = ' ' end
		bitpos = bitpos + 7
	end
	return table.concat(out)
end

local function decode_pdu(pdu)
	pdu = pdu:gsub('%s+', ''):upper()
	if #pdu < 20 then return nil end
	local smsc_len = tonumber(pdu:sub(1, 2), 16) or 0
	local pos = 3 + smsc_len * 2
	local first = tonumber(pdu:sub(pos, pos + 1), 16) or 0
	local udhi = (math.floor(first / 64) % 2) == 1
	pos = pos + 2
	local oa_len = tonumber(pdu:sub(pos, pos + 1), 16) or 0
	local oa_type = tonumber(pdu:sub(pos + 2, pos + 3), 16) or 0x81
	pos = pos + 4
	local oa_hex_len = oa_len + (oa_len % 2)
	local oa_hex = pdu:sub(pos, pos + oa_hex_len - 1)
	local sender = unswap_bcd(oa_hex)
	if oa_type == 0x91 and sender ~= '' then sender = '+' .. sender end
	pos = pos + oa_hex_len
	local pid = tonumber(pdu:sub(pos, pos + 1), 16) or 0
	local dcs = tonumber(pdu:sub(pos + 2, pos + 3), 16) or 0
	pos = pos + 4
	local scts = unswap_bcd(pdu:sub(pos, pos + 11))
	local ts_str = os.date('%Y-%m-%d %H:%M:%S')
	if #scts >= 12 then
		ts_str = string.format('20%s-%s-%s %s:%s:%s',
			scts:sub(1,2), scts:sub(3,4), scts:sub(5,6),
			scts:sub(7,8), scts:sub(9,10), scts:sub(11,12))
	end
	pos = pos + 14
	local udl = tonumber(pdu:sub(pos, pos + 1), 16) or 0
	pos = pos + 2
	local ud_hex = pdu:sub(pos)
	local udh_len = 0
	if udhi and #ud_hex >= 2 then
		udh_len = (tonumber(ud_hex:sub(1, 2), 16) or 0) + 1
	end

	local text = ''
	local coding = math.floor(dcs / 4) % 4
	if coding == 2 or dcs == 0x08 then
		text = ucs2_to_utf8(ud_hex:sub(udh_len * 2 + 1))
	elseif coding == 0 then
		local skip_bits = (udh_len > 0) and (math.ceil((udh_len * 8) / 7) * 7) or 0
		local septets = math.max(0, udl - math.floor(skip_bits / 7))
		text = gsm7_decode(ud_hex, skip_bits, septets)
	else
		local raw = ud_hex:sub(udh_len * 2 + 1)
		local t = {}
		for i = 1, #raw - 1, 2 do t[#t + 1] = string.char(tonumber(raw:sub(i, i + 1), 16) or 32) end
		text = table.concat(t)
	end
	return { phone = sender, text = text, ts = os.time(), time_str = ts_str }
end

local function poll_sim()
	local cpms = at('AT+CPMS?')
	local used = tonumber(cpms:match('%+CPMS:%s*"[^"]*",%s*(%d+)')) or 0
	if used <= 0 then return 0 end

	at('AT+CMGF=0')
	local raw = at('AT+CMGL=4')
	local inbox = read_json(INBOX_PATH)
	if type(inbox) ~= 'table' then inbox = {} end

	local count = 0
	local lines = {}
	for l in (raw .. '\n'):gmatch('([^\n]+)') do lines[#lines + 1] = l end
	for i = 1, #lines do
		local idx = lines[i]:match('^%+CMGL:%s*(%d+),')
		if idx and lines[i + 1] then
			local msg = decode_pdu(lines[i + 1])
			if msg and msg.text ~= '' then
				local id = 'r_' .. tostring(os.time()) .. '_' .. tostring(idx)
				table.insert(inbox, 1, {
					id = id,
					dir = 'recv',
					phone = msg.phone,
					text = msg.text,
					ts = msg.ts,
					source = 'sim'
				})
				count = count + 1
				os.execute(string.format('/usr/sbin/q10-sms-forwarder.sh notify %s %s %s >/dev/null 2>&1 &',
					sh_quote(msg.phone), sh_quote(msg.time_str), sh_quote(msg.text)))
			end
			at('AT+CMGD=' .. idx)
		end
	end

	if count > 0 then
		while #inbox > 200 do table.remove(inbox) end
		pcall(write_json, INBOX_PATH, inbox)
	end
	return count
end

local function delete_by_id(target_id)
	if not target_id or target_id == '' then return { ok = false, error = '缺少短信 ID' } end
	local deleted = false

	for _, path in ipairs({ INBOX_PATH, SENT_PATH }) do
		local arr = read_json(path)
		if type(arr) == 'table' then
			local out = {}
			for _, r in ipairs(arr) do
				if tostring(r.id or '') == target_id then deleted = true else out[#out + 1] = r end
			end
			if deleted then pcall(write_json, path, out) end
		end
	end

	if target_id:sub(1, 2) == 'w_' then
		local wid = target_id:sub(3)
		local wd = read_json(WIND_PATH)
		if wd and type(wd.records) == 'table' then
			local out = {}
			for _, r in ipairs(wd.records) do
				if tostring(r.id or '') == wid then deleted = true else out[#out + 1] = r end
			end
			if deleted then wd.records = out; pcall(write_json, WIND_PATH, wd) end
		end
	end

	return { ok = deleted, id = target_id, error = deleted and '' or '未找到指定短信' }
end

if arg and arg[1] == 'poll' then
	local n = poll_sim()
	print(json.stringify({ ok = true, fetched = n }))
elseif arg and arg[1] == 'delete' then
	local a = json.parse(io.read('*a') or '') or {}
	print(json.stringify(delete_by_id(tostring(a.id or ''))))
end
