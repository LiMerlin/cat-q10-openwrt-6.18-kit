#!/bin/sh
log() {
[ -w /sys/class/leds/led9506:power:led/brightness ] && echo 1 > /sys/class/leds/led9506:power:led/brightness 2>/dev/null || true
	logger -t q10-modem-dial "$*"
}

has_wan_ip() {
	for dev in ccmni2 ccmni0 ccmni1 ccmni3; do
		if ip -4 -o addr show dev "$dev" 2>/dev/null | grep -q 'inet '; then
			return 0
		fi
	done
	return 1
}

n=0
while [ "$n" -lt 45 ]; do
	grep -q 'md1:4' /sys/kernel/ccci/boot 2>/dev/null && break
	sleep 1
	n=$((n + 1))
done
log "Modem state: $(cat /sys/kernel/ccci/boot 2>/dev/null)"

for try in 1 2 3; do
	st=$(mipc_wan_cli --nw_radio_state_get 2>/dev/null)
	case "$st" in
		*RADIO_STATE_ON*) break ;;
		*)
			log "Enabling 5G radio (try $try)..."
			mipc_wan_cli --nw_radio_state_set 1 >/dev/null 2>&1 || true
			sleep 3
			;;
	esac
done

n=0
while [ "$n" -lt 25 ]; do
	reg=$(mipc_wan_cli --at_cmd 'AT+CGATT?' 2>/dev/null)
	case "$reg" in
		*'+CGATT: 1'*) break ;;
	esac
	sleep 2
	n=$((n + 2))
done

if has_wan_ip; then
	log "WAN already has IPv4, skipping initial ifup wan"
else
	log "Starting wan (ql_datacall)..."
	ifup wan >/dev/null 2>&1 || true
fi

# Keep process alive for procd: update LED & keep VoLTE/IMS registered when WAN is up
ims_cd=0
while :; do
	if has_wan_ip; then
		[ -w /sys/class/leds/led9504:green:network-g/brightness ] && echo 1 > /sys/class/leds/led9504:green:network-g/brightness 2>/dev/null || true
		if [ "$ims_cd" -le 0 ]; then
			ims_cd=3
			if ! mipc_wan_cli --ims_get_status 2>/dev/null | grep -q '^Registered'; then
				log "IMS unregistered while WAN up, provisioning ims APN and re-registering..."
				/usr/sbin/q10-ims-profile auto >/dev/null 2>&1 || true
				mipc_wan_cli --ims_set_config 0 >/dev/null 2>&1 || true
				sleep 2
				mipc_wan_cli --ims_set_config 1 >/dev/null 2>&1 || true
			fi
		fi
	else
		[ -w /sys/class/leds/led9504:green:network-g/brightness ] && echo 0 > /sys/class/leds/led9504:green:network-g/brightness 2>/dev/null || true
		ims_cd=0
	fi
	[ "$ims_cd" -gt 0 ] && ims_cd=$((ims_cd - 1))
	sleep 20
done
