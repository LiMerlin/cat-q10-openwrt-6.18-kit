#!/bin/sh
# Q10 Native SMS Multi-Channel Forwarder (Telegram / ServerChan / Feishu / PushDeer / PushPlus / Webhook)

send_push() {
	local ch="$1" url="$2" token="$3" chat_id="$4" msg="$5"
	local resp code
	case "$ch" in
		telegram)
			local api="${url:-https://api.telegram.org}"
			resp=$(curl -sS -m 10 -w "\nHTTP_CODE:%{http_code}" -X POST "${api%/}/bot${token}/sendMessage" \
				--data-urlencode "chat_id=${chat_id}" \
				--data-urlencode "text=${msg}" 2>&1)
			;;
		serverchan)
			resp=$(curl -sS -m 10 -w "\nHTTP_CODE:%{http_code}" -X POST "https://sctapi.ftqq.com/${token}.send" \
				--data-urlencode "title=Q10 短信通知" \
				--data-urlencode "desp=${msg}" 2>&1)
			;;
		feishu)
			local jmsg
			jmsg=$(printf '%s' "$msg" | sed 's/\\/\\\\/g; s/"/\\"/g; s/$/\\n/' | tr -d '\n' | sed 's/\\n$//')
			resp=$(curl -sS -m 10 -w "\nHTTP_CODE:%{http_code}" -X POST "$url" \
				-H "Content-Type: application/json" \
				-d "{\"msg_type\":\"text\",\"content\":{\"text\":\"${jmsg}\"}}" 2>&1)
			;;
		pushdeer)
			local api="${url:-https://api2.pushdeer.com/message/push}"
			resp=$(curl -sS -m 10 -w "\nHTTP_CODE:%{http_code}" -X POST "$api" \
				--data-urlencode "pushkey=${token}" \
				--data-urlencode "text=${msg}" 2>&1)
			;;
		pushplus)
			resp=$(curl -sS -m 10 -w "\nHTTP_CODE:%{http_code}" -X POST "https://www.pushplus.plus/send" \
				--data-urlencode "token=${token}" \
				--data-urlencode "title=Q10 短信通知" \
				--data-urlencode "content=${msg}" 2>&1)
			;;
		webhook)
			local jmsg
			jmsg=$(printf '%s' "$msg" | sed 's/\\/\\\\/g; s/"/\\"/g; s/$/\\n/' | tr -d '\n' | sed 's/\\n$//')
			resp=$(curl -sS -m 10 -w "\nHTTP_CODE:%{http_code}" -X POST "$url" \
				-H "Content-Type: application/json" \
				-d "{\"text\":\"${jmsg}\"}" 2>&1)
			;;
		*)
			echo "UNSUPPORTED_CHANNEL:$ch"
			return 1
			;;
	esac
	code=$(printf '%s\n' "$resp" | sed -n 's/^HTTP_CODE://p' | tail -n1)
	if [ "$code" = "200" ] || [ "$code" = "201" ] || [ "$code" = "204" ]; then
		echo "PUSH_OK (HTTP $code)"
		return 0
	else
		echo "PUSH_FAIL (HTTP ${code:-0}): $(printf '%s' "$resp" | head -c 240)"
		return 1
	fi
}

if [ "$1" = "test" ]; then
	send_push "$2" "$3" "$4" "$5" "$6"
	exit $?
fi

if [ "$1" = "notify" ]; then
	en=$(uci -q get q10-modem.sms_fwd.enabled)
	[ "$en" = "1" ] || exit 0
	ch=$(uci -q get q10-modem.sms_fwd.channel)
	url=$(uci -q get q10-modem.sms_fwd.url)
	token=$(uci -q get q10-modem.sms_fwd.token)
	chat_id=$(uci -q get q10-modem.sms_fwd.chat_id)
	tpl=$(uci -q get q10-modem.sms_fwd.template)
	[ -n "$tpl" ] || tpl="【Q10短信】发件人: {SENDER} 时间: {TIME} 内容: {CONTENT}"
	sender="$2"; ts="$3"; content="$4"
	msg=$(printf '%s' "$tpl" | sed "s|{SENDER}|${sender}|g; s|{TIME}|${ts}|g; s|{CONTENT}|${content}|g")
	send_push "$ch" "$url" "$token" "$chat_id" "$msg" >/dev/null 2>&1
fi
