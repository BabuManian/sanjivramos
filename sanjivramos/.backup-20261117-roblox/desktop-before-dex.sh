#!/data/data/com.termux/files/usr/bin/bash
# VNC displays for SanjivramOS's "Linux" (noVNC) and "scrcpy" apps. They only listen on this phone
# (127.0.0.1); the browser reaches them through SanjivramOS's password-protected server.
#   sanjivramos desktop start|stop|restart|status   the Fluxbox/XFCE desktop (display :1, port 5901)
#   sanjivramos desktop fluxbox|xfce                 choose the desktop (installs it if needed)
#   sanjivramos desktop firefox [url]                open Firefox on the apps display (starts it if needed)
#   sanjivramos desktop apps-start|apps-stop         the apps display (:3, port 5903): just Fluxbox, where Firefox and
#                                                    the Linux apps opened from SanjivramOS run, to save RAM
#   sanjivramos desktop scrcpy-start|scrcpy-stop     the phone-screen display (display :2, port 5902)
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
CONF="$DIR/.config"
[ -f "$CONF" ] && . "$CONF"
DE="${SANJIVRAM_DE:-fluxbox}"
TMP="${TMPDIR:-${PREFIX:-/data/data/com.termux/files/usr}/tmp}"
LOG="$DIR/desktop.log" SC_LOG="$DIR/scrcpy.log" APPS_LOG="$DIR/apps-display.log"

alive() { [ -f "$1" ] && kill -0 "$(cat "$1")" 2>/dev/null; }
port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
pkgs() {   # install the packages for the commands given as cmd:package pairs
  local need=() p
  for p in "$@"; do command -v "${p%%:*}" >/dev/null || need+=("${p#*:}"); done
  [ ${#need[@]} -eq 0 ] && return
  echo "==> Installing ${need[*]}"
  apt install -y x11-repo >/dev/null 2>&1 || true
  apt update && apt install -y "${need[@]}"
}

# Xvnc on display $1 (port 590$1), pid in $2, log in $3.
start_xvnc() {
  rm -f "$TMP/.X$1-lock" "$TMP/.X11-unix/X$1"
  nohup Xvnc ":$1" -geometry "$4" -depth 24 -localhost -SecurityTypes None -AlwaysShared -BlacklistThreshold 1000000 -BlacklistTimeout 0 > "$3" 2>&1 &
  echo $! > "$2"
  for _ in $(seq 1 40); do port_open "$((5900 + $1))" && return 0; sleep 0.25; done
  echo "VNC server :$1 didn't start:"; tail -n 20 "$3"; rm -f "$2"; return 1
}
stop_pids() { local f; for f in "$@"; do alive "$f" && kill "$(cat "$f")" 2>/dev/null; rm -f "$f"; done; }

## ---- Desktop (display :1) ----
start() {
  if alive "$DIR/.vnc.pid"; then echo "Desktop already running ($DE)."; return; fi
  pkgs Xvnc:tigervnc
  case "$DE" in
    xfce) pkgs startxfce4:xfce4 xfce4-terminal:xfce4-terminal dbus-launch:dbus firefox:firefox; xfce_browser ;;
    *)    pkgs fluxbox:fluxbox aterm:aterm ;;
  esac
  start_xvnc 1 "$DIR/.vnc.pid" "$LOG" 1280x720 || return 1
  export DISPLAY=:1
  case "$DE" in
    xfce) nohup dbus-launch --exit-with-session startxfce4 >> "$LOG" 2>&1 & ;;
    *)    nohup bash -c 'aterm -geometry 90x26+40+40 & exec fluxbox' >> "$LOG" 2>&1 & ;;
  esac
  echo $! > "$DIR/.desktop.pid"
  echo "Desktop running ($DE). Open the Linux app in SanjivramOS."
}
stop() {
  stop_pids "$DIR/.desktop.pid" "$DIR/.vnc.pid"
  pkill -f 'xfce4-session|xfwm4|xfce4-panel|xfdesktop' 2>/dev/null
  pkill -f "fluxbox$" 2>/dev/null   # the desktop's fluxbox, not the scrcpy display's (that one has -rc)
  rm -f "$TMP/.X1-lock" "$TMP/.X11-unix/X1"
  echo "Desktop stopped."
}
choose() {
  local tmp; tmp="$(mktemp)"
  grep -v '^SANJIVRAM_DE=' "$CONF" 2>/dev/null > "$tmp"; echo "SANJIVRAM_DE=$1" >> "$tmp"
  mv "$tmp" "$CONF"; chmod 600 "$CONF"
  DE="$1"
  case "$DE" in xfce) pkgs startxfce4:xfce4 xfce4-terminal:xfce4-terminal dbus-launch:dbus firefox:firefox; xfce_browser ;; *) pkgs fluxbox:fluxbox aterm:aterm ;; esac
  echo "Desktop set to $1."
  alive "$DIR/.vnc.pid" && { stop; start; }
  return 0
}

## ---- Firefox on the desktop ----
# Make Firefox XFCE's default web browser (the panel's "Web Browser" launcher, links in apps), unless one is already chosen.
xfce_browser() {
  local rc="$HOME/.config/xfce4/helpers.rc"
  grep -q '^WebBrowser=' "$rc" 2>/dev/null && return
  mkdir -p "${rc%/*}"; echo "WebBrowser=firefox" >> "$rc"
}
firefox_open() {
  pkgs firefox:firefox
  apps_start >/dev/null || return 1
  export DISPLAY=:3
  # Join the apps display's D-Bus session, so a second "firefox URL" opens a tab in the running Firefox
  # instead of failing with "Firefox is already running".
  local pid
  pid="$(pgrep -n -f "^fluxbox -rc $FA/init")"
  local bus; [ -n "$pid" ] && bus="$(tr '\0' '\n' < "/proc/$pid/environ" 2>/dev/null | grep -m1 '^DBUS_SESSION_BUS_ADDRESS=')"
  [ -n "$bus" ] && export "$bus"
  export MOZ_ENABLE_WAYLAND=0 MOZ_WEBRENDER=0   # VNC has no GPU
  if pgrep -x firefox >/dev/null || pgrep -f 'lib/firefox/firefox' >/dev/null; then
    # No URL: Firefox is already up (the SanjivramOS Firefox app calls this on every connect), so leave it be.
    [ -z "$1" ] && { echo "Firefox is already open on the desktop."; return 0; }
    nohup firefox --new-tab "$1" >> "$DIR/firefox.log" 2>&1 &
  else
    nohup firefox ${1:+"$1"} >> "$DIR/firefox.log" 2>&1 &
  fi
  echo "Firefox opening on the apps display. Open the Firefox app in SanjivramOS to see it."
}

## ---- Apps display (:3): only Fluxbox (with a taskbar), for single apps — far lighter than XFCE ----
FA="$DIR/fluxbox-apps"
apps_start() {
  if alive "$DIR/.apps-vnc.pid"; then
    pgrep -f "^fluxbox -rc $FA/init" >/dev/null || apps_wm
    echo "Apps display running."; return
  fi
  pkgs Xvnc:tigervnc fluxbox:fluxbox aterm:aterm dbus-launch:dbus
  mkdir -p "$FA"
  printf '%s\n' "session.screen0.toolbar.visible: true" "session.screen0.toolbar.placement: BottomCenter" "session.screen0.toolbar.widthPercent: 100" \
    "session.screen0.workspaces: 1" "session.screen0.workspaceNames: Apps" "session.menuFile: $FA/menu" "session.keyFile: $FA/keys" \
    "session.styleFile: $PREFIX/share/fluxbox/styles/Emerge" > "$FA/init"
  printf '%s\n' "[begin] (Apps)" "[exec] (Terminal) {aterm}" "[exec] (Firefox) {firefox}" "[separator]" "[restart] (Restart Fluxbox)" "[end]" > "$FA/menu"
  printf '%s\n' "OnDesktop Mouse3 :RootMenu" "Mod1 F4 :Close" "Mod1 Tab :NextWindow {groups} (workspace=[current])" "Mod1 F11 :Fullscreen" "Mod1 F10 :Maximize" > "$FA/keys"
  start_xvnc 3 "$DIR/.apps-vnc.pid" "$APPS_LOG" 1280x720 || return 1
  apps_wm
  echo "Apps display running."
}
apps_wm() {
  DISPLAY=:3 nohup dbus-launch --exit-with-session fluxbox -rc "$FA/init" >> "$APPS_LOG" 2>&1 &
  echo $! > "$DIR/.apps-wm.pid"
  sleep 1
}
apps_stop() {
  pkill -f "fluxbox -rc $FA/init" 2>/dev/null
  stop_pids "$DIR/.apps-wm.pid" "$DIR/.apps-vnc.pid"
  rm -f "$TMP/.X3-lock" "$TMP/.X11-unix/X3"
  echo "Apps display stopped."
}

## ---- scrcpy (display :2): Fluxbox without toolbar or borders, scrcpy always maximized ----
FB="$DIR/fluxbox-scrcpy"
# Safe to run any time: starts whatever part of the scrcpy display isn't running (the app calls it on every open).
scrcpy_start() {
  if alive "$DIR/.scrcpy-vnc.pid"; then
    alive "$DIR/.scrcpy-wm.pid" || { DISPLAY=:2 nohup fluxbox -rc "$FB/init" >> "$SC_LOG" 2>&1 & echo $! > "$DIR/.scrcpy-wm.pid"; }
    alive "$DIR/.scrcpy-loop.pid" || { DISPLAY=:2 nohup bash "$0" scrcpy-loop >> "$SC_LOG" 2>&1 & echo $! > "$DIR/.scrcpy-loop.pid"; }
    echo "scrcpy display running."; return
  fi
  pkgs Xvnc:tigervnc fluxbox:fluxbox aterm:aterm scrcpy:scrcpy adb:android-tools
  mkdir -p "$FB"
  printf '%s\n' "session.screen0.toolbar.visible: false" "session.screen0.slit.autoHide: true" \
    "session.screen0.workspaces: 1" "session.appsFile: $FB/apps" "session.menuFile: $FB/menu" \
    "session.styleFile: $PREFIX/share/fluxbox/styles/Emerge" > "$FB/init"
  printf '%s\n' "[app] (.*)" "  [Deco] {NONE}" "  [Maximized] {yes}" "[end]" > "$FB/apps"
  printf '%s\n' "[begin] (scrcpy)" "[restart] (Restart)" "[end]" > "$FB/menu"
  start_xvnc 2 "$DIR/.scrcpy-vnc.pid" "$SC_LOG" 540x1080 || return 1
  DISPLAY=:2 nohup fluxbox -rc "$FB/init" >> "$SC_LOG" 2>&1 &
  echo $! > "$DIR/.scrcpy-wm.pid"
  DISPLAY=:2 nohup bash "$0" scrcpy-loop >> "$SC_LOG" 2>&1 &
  echo $! > "$DIR/.scrcpy-loop.pid"
  echo "scrcpy display running. Open the scrcpy app in SanjivramOS."
}
scrcpy_stop() {
  stop_pids "$DIR/.scrcpy-loop.pid"
  pkill -f '^scrcpy ' 2>/dev/null
  stop_pids "$DIR/.scrcpy-wm.pid" "$DIR/.scrcpy-vnc.pid"
  rm -f "$TMP/.X2-lock" "$TMP/.X11-unix/X2"
  echo "scrcpy display stopped."
}
device() { adb devices 2>/dev/null | awk 'NR>1 && $2=="device" {print $1; exit}'; }
# Wireless debugging picks a new port each time it turns on, and Termux's adb can't discover it (no mDNS),
# so try every open local port (only a paired phone accepts).
auto_connect() {
  local p
  for p in $(node "$DIR/adb-ports.mjs" 2>/dev/null); do
    case "$(timeout 5 adb connect "127.0.0.1:$p" 2>&1)" in *connected\ to*) [ -n "$(device)" ] && return 0 ;; esac
    adb disconnect "127.0.0.1:$p" >/dev/null 2>&1
  done
  return 1
}
HELP='scrcpy: phone not connected

On this phone: Settings > Developer options >
Wireless debugging (on). The first time, tap
"Pair device with pairing code", then in
SanjivramOS Terminal run:
  adb pair 127.0.0.1:PAIR_PORT CODE
After that this window connects by itself
(or run: adb connect 127.0.0.1:PORT).'
scrcpy_loop() {
  export SDL_RENDER_DRIVER=software   # no GPU in a VNC display
  local msg="" wait=20 next=0
  while true; do
    serial="$(device)"
    # Looking for wireless debugging means probing thousands of local ports, which slows down everything else on the
    # phone (including SanjivramOS). So when nothing answers, wait longer each time: 20 s, 40 s, … up to 5 minutes.
    if [ -z "$serial" ] && [ "$(date +%s)" -ge "$next" ]; then
      auto_connect; serial="$(device)"
      if [ -z "$serial" ]; then next=$(( $(date +%s) + wait )); wait=$(( wait * 2 > 300 ? 300 : wait * 2 )); fi
    fi
    if [ -n "$serial" ]; then
      wait=20; next=0
      [ -n "$msg" ] && { kill "$msg" 2>/dev/null; msg=""; }
      # The phone's resolution (an override wins), so the scrcpy app can shape its window like the phone.
      adb -s "$serial" shell wm size 2>/dev/null | awk -F': *' '/size/ {s=$2} END {if (s) print s}' | tr -d '\r' > "$DIR/.phone-size"
      scrcpy -s "$serial" --fullscreen --no-audio --max-size 1280 --max-fps 30 --video-bit-rate 6M --window-title scrcpy
    elif [ -z "$msg" ] || ! kill -0 "$msg" 2>/dev/null; then
      HELP="$HELP" aterm -title scrcpy -bg '#1e1c1b' -fg '#e8e6e3' -e bash -c 'echo "$HELP"; sleep infinity' &
      msg=$!
    fi
    sleep 3
  done
}

## ---- Android apps in SanjivramOS windows (displays :10-:17, ports 5910-5917) ----
# Each app runs on its own Android virtual display (scrcpy --new-display), so the phone's real screen keeps showing
# SanjivramOS. scrcpy draws it full-size on its own Xvnc; the SanjivramOS window shows that through noVNC.
# Quick ways first (Android's own port property, adb's mDNS discovery); the slow scan of every local port (~1 min)
# only when asked ("full").
quick_connect() {
  local p a
  p="$(getprop service.adb.tls.port 2>/dev/null)"
  [ -n "$p" ] && [ "$p" != 0 ] && timeout 5 adb connect "127.0.0.1:$p" >/dev/null 2>&1 && [ -n "$(device)" ] && return 0
  for a in $(timeout 5 adb mdns services 2>/dev/null | awk '/_adb-tls-connect/ {print $NF}'); do
    timeout 5 adb connect "127.0.0.1:${a##*:}" >/dev/null 2>&1 && [ -n "$(device)" ] && return 0
  done
  return 1
}
adb_connect() {
  local s; s="$(device)"
  [ -z "$s" ] && quick_connect && s="$(device)"
  [ -z "$s" ] && [ "$1" = full ] && auto_connect && s="$(device)"
  [ -n "$s" ] && echo "$s"
}
android_stop() {
  stop_pids "$DIR/.android-$1-sc.pid"
  pkill -f "scrcpy .*--window-title=sjand$1\$" 2>/dev/null
  stop_pids "$DIR/.android-$1-vnc.pid"
  rm -f "$TMP/.X$1-lock" "$TMP/.X11-unix/X$1"
}
# android-app N PACKAGE WxH DPI [full]
android_app() {
  local n="$1" pkg="$2" size="$3" dpi="$4" serial w h
  case "$n" in 1[0-7]) ;; *) echo "bad display"; return 2 ;; esac
  pkgs Xvnc:tigervnc scrcpy:scrcpy adb:android-tools >/dev/null
  serial="$(adb_connect "$5")"
  [ -z "$serial" ] && { echo "NOADB"; return 3; }
  android_stop "$n"
  w="${size%x*}"; h="${size#*x}"
  start_xvnc "$n" "$DIR/.android-$n-vnc.pid" "$DIR/android-apps.log" "$size" || return 1
  # When scrcpy ends (app closed, phone disconnected) the display goes too, so the window knows.
  DISPLAY=":$n" SDL_RENDER_DRIVER=software nohup bash -c "scrcpy -s '$serial' --new-display='$size/$dpi' --start-app='$pkg' --no-vd-system-decorations \
    --no-audio --max-fps 30 --video-bit-rate 6M --window-borderless --window-x=0 --window-y=0 --window-width='$w' --window-height='$h' \
    --no-window-aspect-ratio-lock --window-title=sjand$n; kill \$(cat '$DIR/.android-$n-vnc.pid') 2>/dev/null" >> "$DIR/android-apps.log" 2>&1 &
  echo $! > "$DIR/.android-$n-sc.pid"
  echo "OK $serial"
}

case "${1:-status}" in
  start)        start ;;
  stop)         stop ;;
  restart)      stop; start ;;
  status)       if alive "$DIR/.vnc.pid"; then echo "Desktop running ($DE)."; else echo "Desktop not running ($DE)."; fi
                if alive "$DIR/.apps-vnc.pid"; then echo "Apps display (Fluxbox) running."; fi
                if alive "$DIR/.scrcpy-vnc.pid"; then echo "scrcpy display running."; fi ;;
  apps-start)   apps_start ;;
  apps-stop)    apps_stop ;;
  fluxbox)      choose fluxbox ;;
  xfce)         choose xfce ;;
  firefox)      firefox_open "$2" ;;
  scrcpy-start) scrcpy_start ;;
  adb-connect)  adb_connect "$2" ;;
  android-app)  android_app "$2" "$3" "$4" "$5" "$6" ;;
  android-stop) android_stop "$2" ;;
  scrcpy-stop)  scrcpy_stop ;;
  scrcpy-loop)  scrcpy_loop ;;
  *)            sed -n '4,7p' "$0" | sed 's/^# \{0,1\}//' ;;
esac
