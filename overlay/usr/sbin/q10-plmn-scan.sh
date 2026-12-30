#!/bin/sh
# Async PLMN network scanner (AT+COPS=?) for Q10
mkdir -p /tmp/q10 /var/lock
OUT=/tmp/q10/plmn-scan.json
LOCK=/var/lock/q10-plmn-scan.lock

case "$1" in
	status)
		if [ -s "$OUT" ]; then
			cat "$OUT"
		else
			echo '{"ok":true,"state":"idle","operators":[]}'
		fi
		;;
	start)
		if ! grep -q 'md1:4' /sys/kernel/ccci/boot 2>/dev/null; then
			echo '{"ok":false,"state":"error","error":"基带未就绪 (非 md1:4)"}'
			exit 0
		fi
		(
			exec 9>"$LOCK"
			flock -n 9 || exit 0
			now=$(date +%s)
			printf '{"ok":true,"state":"running","started_at":%s,"operators":[]}\n' "$now" > "$OUT.tmp" && mv -f "$OUT.tmp" "$OUT"
			raw=$(Q10_MIPC_TIMEOUT=60 /usr/sbin/q10-cell-cli --at_cmd 'AT+COPS=?' 2>&1)
			lua -e '
				local json = require("luci.jsonc")
				local raw = io.read("*a") or ""
				local ops = {}
				local act_map = { [0]="2G GSM", [2]="3G WCDMA", [3]="2G EDGE", [4]="3G HSDPA", [5]="3G HSUPA", [6]="3G HSPA", [7]="4G LTE", [11]="5G NR", [12]="5G NR SA", [13]="5G NR" }
				local stat_map = { [0]="未知", [1]="可用", [2]="当前", [3]="禁止" }
				for stat, longn, shortn, plmn, act in raw:gmatch("%((%d+),\"([^\"]*)\",\"([^\"]*)\",\"(%d+)\",(%d+)%)") do
					local st = tonumber(stat) or 0
					local ac = tonumber(act) or 7
					ops[#ops+1] = {
						stat = st,
						stat_text = stat_map[st] or "未知",
						name = (longn ~= "" and longn) or (shortn ~= "" and shortn) or ("PLMN " .. plmn),
						plmn = plmn,
						act = ac,
						rat = act_map[ac] or ("ACT " .. ac)
					}
				end
				print(json.stringify({ ok = true, state = "done", finished_at = os.time(), operators = ops }))
			' <<EOF > "$OUT.tmp" && mv -f "$OUT.tmp" "$OUT"
$raw
EOF
		) </dev/null >/dev/null 2>&1 &
		echo '{"ok":true,"state":"running","message":"已启动后台搜网，约需 30~60 秒"}'
		;;
esac
