#!/bin/sh
# Lightweight Q10 PPE guard for Linux 6.18.60-q10
# Auto-enables hardware downlink offload on active ccmni1/2/3 once MEDMCU is warmed up,
# and safely falls back to software flow_offloading if any hard_drop/driver fault occurs.
CONF=/etc/q10-ppe.conf
[ -f "$CONF" ] || echo "PPE_ENABLE=1" > "$CONF"

get_val() {
	awk -v k="$1" '{for(i=1;i<=NF;i++){split($i,a,"="); if(a[1]==k){print a[2]; exit}}}' /proc/q10_ppe_status 2>/dev/null
}

sleep 15
while :; do
	PPE_ENABLE=1
	[ -f "$CONF" ] && . "$CONF"
	if [ ! -e /proc/q10_ppe_status ] || [ ! -w /proc/q10_ppe_enable ]; then
		sleep 30
		continue
	fi
	if [ "${PPE_ENABLE:-1}" != "1" ]; then
		[ "$(get_val binding_enabled)" = "1" ] && echo 0 > /proc/q10_ppe_enable 2>/dev/null || true
		sleep 15
		continue
	fi
	hard=$(get_val hard_drop); hard=${hard:-0}
	bid=$(get_val bid_mismatch); bid=${bid:-0}
	badout=$(get_val bad_output); badout=${badout:-0}
	if [ "$hard" -gt 0 ] || [ "$bid" -gt 0 ] || [ "$badout" -gt 0 ]; then
		if [ "$(get_val binding_enabled)" = "1" ]; then
			logger -t q10-ppe "Fault detected (hard=$hard bid=$bid badout=$badout), falling back to software flowtable"
			echo 0 > /proc/q10_ppe_enable 2>/dev/null || true
		fi
		sleep 30
		continue
	fi
	dev=$(ip -4 -o addr show | awk '/ccmni[123] / {print $2; exit}')
	chan="${dev#ccmni}"
	st=$(get_val stage); st=${st:-0}
	med=$(get_val med_consumed); med=${med:-0}
	be=$(get_val binding_enabled); be=${be:-0}
	wc=$(get_val wan_channel); wc=${wc:-0}
	if [ -n "$chan" ] && [ "$med" -ge 1000 ]; then
		if [ "$st" = "2" ] || { [ "$st" = "4" ] && { [ "$be" != "1" ] || [ "$wc" != "$chan" ]; }; }; then
			if echo "$chan" > /proc/q10_ppe_enable 2>/dev/null; then
				logger -t q10-ppe "Hardware PPE enabled on ccmni$chan (stage=$st med_consumed=$med)"
			fi
		fi
	fi
	sleep 10
done
