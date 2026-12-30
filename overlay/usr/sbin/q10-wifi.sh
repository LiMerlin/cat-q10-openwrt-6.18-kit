#!/bin/sh
[ -f /etc/q10-wifi.conf ] && . /etc/q10-wifi.conf
[ "${WIFI_ENABLE:-1}" = "1" ] || exit 0

log() {
	logger -t q10-wifi "$*"
	[ -w /dev/kmsg ] && printf '<6>q10-wifi: %s\n' "$*" > /dev/kmsg 2>/dev/null || true
}

# Load native 6.18.60 cfg80211.ko first
[ -d /sys/module/cfg80211 ] || lsmod | grep -q "^cfg80211 " || insmod /lib/modules/$(uname -r)/cfg80211.ko || true

# Reload signed regulatory.db after rootfs is mounted and set country domain
iw reg reload 2>/dev/null || true
iw reg set "${COUNTRY:-CN}" 2>/dev/null || true

# Load NXP 88W9098 PCIe driver (mlan + moal)
if ! lsmod | grep -q '^mlan '; then
	insmod /lib/modules/$(uname -r)/extra/mlan.ko || { log "insmod mlan.ko failed"; exit 1; }
fi
if ! lsmod | grep -q '^moal '; then
	insmod /lib/modules/$(uname -r)/extra/moal.ko fw_name=nxp/pcieuart9098_combo_v1.bin drv_mode=2 ps_mode=2 auto_ds=2 cfg80211_wext=0xf host_mlme=1 pm_keep_power=1 fw_serial=1 tcpackenh=0 || {
		log "insmod moal.ko with mod_para failed, trying direct args"
		insmod /lib/modules/$(uname -r)/extra/moal.ko drv_mode=2 ps_mode=2 auto_ds=2 host_mlme=1 cfg80211_wext=0xf fw_name=nxp/pcieuart9098_combo_v1.bin || {
			log "insmod moal.ko failed"
			exit 1
		}
	}
fi

# Wait up to 20s for uap0 / muap0 netdevs
n=0
while [ "$n" -lt 20 ]; do
	[ -d /sys/class/net/uap0 ] && [ -d /sys/class/net/muap0 ] && break
	sleep 1
	n=$((n + 1))
done
sleep 1

# Re-apply country domain after wiphy registration
iw reg set "${COUNTRY:-CN}" 2>/dev/null || true

# Prefer HE-capable (Wi-Fi 6) phy for 5 GHz, second phy for 2.4 GHz
IF_5G=""
IF_2G=""
for iface in uap0 muap0 uap1; do
	[ -d "/sys/class/net/$iface" ] || continue
	phy=$(cat "/sys/class/net/$iface/phy80211/name" 2>/dev/null)
	[ -n "$phy" ] || continue
	info=$(iw phy "$phy" info 2>/dev/null)
	if echo "$info" | grep -q '5745.*MHz' && echo "$info" | grep -q 'HE Iftypes:.*AP' && [ -z "$IF_5G" ]; then
		IF_5G="$iface"
	fi
done
for iface in uap0 muap0 uap1; do
	[ -d "/sys/class/net/$iface" ] || continue
	[ "$iface" = "$IF_5G" ] && continue
	phy=$(cat "/sys/class/net/$iface/phy80211/name" 2>/dev/null)
	[ -n "$phy" ] || continue
	info=$(iw phy "$phy" info 2>/dev/null)
	if [ -z "$IF_5G" ] && echo "$info" | grep -q '5745.*MHz'; then
		IF_5G="$iface"
	elif [ -z "$IF_2G" ] && echo "$info" | grep -q '2412.*MHz'; then
		IF_2G="$iface"
	fi
done
[ -z "$IF_5G" ] && [ -d /sys/class/net/uap0 ] && IF_5G="uap0"
[ -z "$IF_2G" ] && [ -d /sys/class/net/muap0 ] && [ "$IF_5G" != "muap0" ] && IF_2G="muap0"
log "Detected Wi-Fi interfaces: 5G=${IF_5G:-none} 2.4G=${IF_2G:-none}"

# Ensure br-lan exists
n=0
while [ "$n" -lt 15 ] && [ ! -d /sys/class/net/br-lan/bridge ]; do
	sleep 1
	n=$((n + 1))
done

phy_supports_he_ap() {
	local ifc="$1" phy
	phy=$(cat "/sys/class/net/$ifc/phy80211/name" 2>/dev/null)
	[ -n "$phy" ] && iw phy "$phy" info 2>/dev/null | grep -q 'HE Iftypes:.*AP'
}

wait_hostapd_up() {
	local pid="$1" logfile="$2" i=0
	while [ "$i" -lt 10 ]; do
		sleep 1
		if ! kill -0 "$pid" 2>/dev/null; then
			return 1
		fi
		if grep -q 'AP-ENABLED' "$logfile" 2>/dev/null; then
			return 0
		fi
		i=$((i + 1))
	done
	kill -0 "$pid" 2>/dev/null
}

seg0_for_5g_chan() {
	case "$1" in
		36|40|44|48) echo 42 ;;
		52|56|60|64) echo 58 ;;
		149|153|157|161) echo 155 ;;
		*) echo 155 ;;
	esac
}

start_ap_5g() {
	local ifc="$1" ax="$2" ch="${CHAN_5G:-149}" seg0 pid
	seg0=$(seg0_for_5g_chan "$ch")
	rm -f /var/run/hostapd-5g.pid /var/log/hostapd-5g.log
	ip link set "$ifc" down 2>/dev/null || true
	cat <<CONF > /var/run/hostapd-5g.conf
interface=${ifc}
bridge=br-lan
driver=nl80211
country_code=${COUNTRY:-CN}
ieee80211d=1
ssid=${SSID_5G:-CAT-Q10-5G}
hw_mode=a
channel=${ch}
wmm_enabled=1
ieee80211n=1
ieee80211ac=1
$( [ "$ax" = "1" ] && printf 'ieee80211ax=1\nhe_oper_chwidth=1\nhe_oper_centr_freq_seg0_idx=%s\n' "$seg0" )
ht_capab=[HT40+][SHORT-GI-20][SHORT-GI-40]
vht_oper_chwidth=1
vht_oper_centr_freq_seg0_idx=${seg0}
auth_algs=1
$( [ -n "${PASS_5G}" ] && printf 'wpa=2\nwpa_passphrase=%s\nwpa_key_mgmt=WPA-PSK\nrsn_pairwise=CCMP\n' "${PASS_5G}" )
ctrl_interface=/var/run/hostapd
CONF
	/usr/sbin/hostapd -P /var/run/hostapd-5g.pid /var/run/hostapd-5g.conf >/var/log/hostapd-5g.log 2>&1 </dev/null &
	pid=$!
	echo "$pid" > /var/run/hostapd-5g.pid
	if wait_hostapd_up "$pid" /var/log/hostapd-5g.log; then
		return 0
	fi
	kill "$pid" 2>/dev/null || true
	return 1
}

start_ap_2g() {
	local ifc="$1" ax="$2" pid
	rm -f /var/run/hostapd-2g.pid /var/log/hostapd-2g.log
	ip link set "$ifc" down 2>/dev/null || true
	cat <<CONF > /var/run/hostapd-2g.conf
interface=${ifc}
bridge=br-lan
driver=nl80211
country_code=${COUNTRY:-CN}
ieee80211d=1
ssid=${SSID_2G:-CAT-Q10-2.4G}
hw_mode=g
channel=${CHAN_2G:-6}
wmm_enabled=1
ieee80211n=1
$( [ "$ax" = "1" ] && echo "ieee80211ax=1" )
ht_capab=[SHORT-GI-20]
auth_algs=1
$( [ -n "${PASS_2G}" ] && printf 'wpa=2\nwpa_passphrase=%s\nwpa_key_mgmt=WPA-PSK\nrsn_pairwise=CCMP\n' "${PASS_2G}" )
ctrl_interface=/var/run/hostapd
CONF
	/usr/sbin/hostapd -P /var/run/hostapd-2g.pid /var/run/hostapd-2g.conf >/var/log/hostapd-2g.log 2>&1 </dev/null &
	pid=$!
	echo "$pid" > /var/run/hostapd-2g.pid
	if wait_hostapd_up "$pid" /var/log/hostapd-2g.log; then
		return 0
	fi
	kill "$pid" 2>/dev/null || true
	return 1
}

mkdir -p /var/log /var/run/hostapd

if [ -n "$IF_5G" ]; then
	if phy_supports_he_ap "$IF_5G" && start_ap_5g "$IF_5G" 1; then
		log "5G Wi-Fi 6 AP started on $IF_5G (SSID=${SSID_5G:-CAT-Q10-5G} ch=${CHAN_5G:-149})"
		[ -w /sys/class/leds/led9502:blue:wifi-b/brightness ] && echo 1 > /sys/class/leds/led9502:blue:wifi-b/brightness 2>/dev/null || true
	elif start_ap_5g "$IF_5G" 0; then
		log "5G 11ac AP started on $IF_5G (SSID=${SSID_5G:-CAT-Q10-5G} ch=${CHAN_5G:-149})"
		[ -w /sys/class/leds/led9502:blue:wifi-b/brightness ] && echo 1 > /sys/class/leds/led9502:blue:wifi-b/brightness 2>/dev/null || true
	else
		log "5G AP start failed (see /var/log/hostapd-5g.log)"
	fi
fi

if [ -n "$IF_2G" ]; then
	if phy_supports_he_ap "$IF_2G" && start_ap_2g "$IF_2G" 1; then
		log "2.4G Wi-Fi 6 AP started on $IF_2G (SSID=${SSID_2G:-CAT-Q10-2.4G} ch=${CHAN_2G:-6})"
		[ -w /sys/class/leds/led9501:green:wifi-g/brightness ] && echo 1 > /sys/class/leds/led9501:green:wifi-g/brightness 2>/dev/null || true
	elif start_ap_2g "$IF_2G" 0; then
		log "2.4G 11n AP started on $IF_2G (SSID=${SSID_2G:-CAT-Q10-2.4G} ch=${CHAN_2G:-6})"
		[ -w /sys/class/leds/led9501:green:wifi-g/brightness ] && echo 1 > /sys/class/leds/led9501:green:wifi-g/brightness 2>/dev/null || true
	else
		log "2.4G AP start failed (see /var/log/hostapd-2g.log)"
	fi
fi
