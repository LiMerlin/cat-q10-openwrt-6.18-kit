#!/bin/sh
CONF=/etc/q10-wifi.conf
sleep 25
while :; do
	WIFI_ENABLE=1
	[ -f "$CONF" ] && . "$CONF"
	if [ "${WIFI_ENABLE:-1}" = "1" ] && [ -d /sys/class/net/uap0 ]; then
		need_fix=0
		st5=$(ubus call hostapd.uap0 get_status 2>/dev/null | grep -c '"ENABLED"' || true)
		st2=$(ubus call hostapd.muap0 get_status 2>/dev/null | grep -c '"ENABLED"' || true)
		[ "$st5" = "0" ] && need_fix=1
		[ -d /sys/class/net/muap0 ] && [ "$st2" = "0" ] && need_fix=1
		if [ "$need_fix" = "1" ]; then
			logger -t q10-wifi-watch "Detected AP down (5G=$st5 2.4G=$st2), restarting q10-wifi..."
			for pidf in /var/run/hostapd-5g.pid /var/run/hostapd-2g.pid; do
				[ -f "$pidf" ] && kill "$(cat "$pidf")" 2>/dev/null || true
				rm -f "$pidf"
			done
			killall hostapd 2>/dev/null || true
			sleep 1
			/usr/sbin/q10-wifi.sh >/var/log/q10-wifi.log 2>&1
		fi
	fi
	sleep 30
done
