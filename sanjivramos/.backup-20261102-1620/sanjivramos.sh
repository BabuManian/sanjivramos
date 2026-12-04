#!/data/data/com.termux/files/usr/bin/bash
# SanjivramOS launcher for Termux.
#   sanjivramos            start the OS + Scramjet proxy and open it in the browser
#   sanjivramos tunnel     also publish a public https:// address (Cloudflare quick tunnel)
#   sanjivramos stop       stop a background server
#   sanjivramos log        show the server log
#   sanjivramos password X require password X (empty to remove)
#   sanjivramos port N     use port N (default 8080)
#   sanjivramos rammerhead install Rammerhead, the proxy engine that works over plain http
#   sanjivramos shell on   let the Terminal and Linux apps use this phone (needs a password)
#   sanjivramos desktop …  start|stop|status the noVNC desktop, pick fluxbox|xfce, or firefox [url]
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
CONF="$DIR/.config"
LOG="$DIR/server.log"
PIDF="$DIR/.server.pid"
TPIDF="$DIR/.tunnel.pid"
[ -f "$CONF" ] && . "$CONF"
export PORT="${PORT:-8080}" SITE_PASSWORD="${SITE_PASSWORD:-}" SANJIVRAM_SHELL="${SANJIVRAM_SHELL:-0}"

save_conf() { printf 'PORT=%q\nSITE_PASSWORD=%q\nSANJIVRAM_SHELL=%q\nSANJIVRAM_DE=%q\n' "$PORT" "$SITE_PASSWORD" "$SANJIVRAM_SHELL" "${SANJIVRAM_DE:-fluxbox}" > "$CONF"; chmod 600 "$CONF"; }
export SANJIVRAM_DESKTOP_CMD="$DIR/desktop.sh"   # the server starts the desktop when the noVNC app connects
running() { [ -f "$PIDF" ] && kill -0 "$(cat "$PIDF")" 2>/dev/null; }
lan_ip() { ip -4 addr show wlan0 2>/dev/null | awk '/inet /{sub(/\/.*/,"",$2); print $2; exit}'; }

stop() {
  [ -f "$DIR/desktop.sh" ] && { bash "$DIR/desktop.sh" stop; bash "$DIR/desktop.sh" scrcpy-stop; } >/dev/null 2>&1
  for f in "$TPIDF" "$PIDF"; do [ -f "$f" ] && kill "$(cat "$f")" 2>/dev/null; rm -f "$f"; done
  command -v termux-wake-unlock >/dev/null && termux-wake-unlock
  echo "SanjivramOS stopped."
}

start_server() {
  if running; then echo "Already running (pid $(cat "$PIDF"))."; return; fi
  # Keep Android from pausing the server when the screen turns off.
  command -v termux-wake-lock >/dev/null && termux-wake-lock
  nohup node "$DIR/server/index.js" > "$LOG" 2>&1 &
  echo $! > "$PIDF"
  for _ in $(seq 1 30); do
    curl -fs "http://127.0.0.1:$PORT/healthz" >/dev/null 2>&1 && break
    sleep 0.2
  done
  if ! running; then echo "Server failed to start:"; cat "$LOG"; exit 1; fi
  echo "SanjivramOS is running."
  echo "  On this phone:  http://localhost:$PORT/"
  local ip; ip="$(lan_ip)"
  [ -n "$ip" ] && echo "  On your Wi-Fi:  http://$ip:$PORT/   (OS works; the proxy needs https here — use 'sanjivramos tunnel')"
  [ -n "$SITE_PASSWORD" ] && echo "  Password protected (any user name)."
  [ "$SANJIVRAM_SHELL" = 1 ] && [ -n "$SITE_PASSWORD" ] && echo "  Terminal app: real shell on this phone."
  # Start the scrcpy display now, so the scrcpy app shows the phone the moment it opens.
  [ "$SANJIVRAM_SHELL" = 1 ] && [ -n "$SITE_PASSWORD" ] && [ -f "$DIR/desktop.sh" ] && setsid -f bash "$DIR/desktop.sh" scrcpy-start >/dev/null 2>&1
  return 0
}

start_tunnel() {
  if ! command -v cloudflared >/dev/null; then
    echo "==> Installing cloudflared"
    apt install -y cloudflared || pkg install -y cloudflared
  fi
  [ -z "$SITE_PASSWORD" ] && echo "Warning: anyone with the tunnel link can use your proxy. Consider: sanjivramos password <something>"
  [ -f "$TPIDF" ] && kill "$(cat "$TPIDF")" 2>/dev/null
  # http2 over TCP 443: QUIC (UDP 7844) is often blocked on phones/Wi-Fi, which gives Cloudflare error 1033.
  nohup cloudflared tunnel --no-autoupdate --protocol http2 --edge-ip-version 4 --url "http://127.0.0.1:$PORT" > "$DIR/tunnel.log" 2>&1 &
  echo $! > "$TPIDF"
  echo "Connecting tunnel (up to 45s)..."
  url=""
  for _ in $(seq 1 90); do
    [ -z "$url" ] && url="$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$DIR/tunnel.log" | head -1)"
    [ -n "$url" ] && grep -q 'Registered tunnel connection' "$DIR/tunnel.log" && break
    sleep 0.5
  done
  if [ -n "$url" ] && grep -q 'Registered tunnel connection' "$DIR/tunnel.log"; then
    echo "  Public:         $url/"
  else
    echo "Tunnel didn't connect. Last lines of $DIR/tunnel.log:"
    tail -n 15 "$DIR/tunnel.log"
    url=""
  fi
}

open_browser() { command -v termux-open-url >/dev/null && termux-open-url "${1:-http://localhost:$PORT/}"; }

# From the Terminal app's phone shell, stopping the server would end this shell (and this command) halfway,
# so run it in the background instead.
if [ -n "$SANJIVRAMOS_WEB_SHELL" ] && [[ "$1" =~ ^(stop|restart|tunnel)$ ]]; then
  echo "Running 'sanjivramos $1' in the background — this terminal will disconnect. Press Enter to reconnect in ~5 s."
  SANJIVRAMOS_WEB_SHELL= setsid -f "$0" "$@" > "$DIR/background.log" 2>&1
  exit 0
fi

case "${1:-start}" in
  start)    start_server; open_browser ;;
  tunnel)   start_server; start_tunnel; [ -n "$url" ] && open_browser "$url" ;;
  run)      command -v termux-wake-lock >/dev/null && termux-wake-lock; exec node "$DIR/server/index.js" ;;  # foreground
  stop)     stop ;;
  restart)  stop; start_server ;;
  status)   if running; then echo "Running on port $PORT (pid $(cat "$PIDF"))."; else echo "Not running."; fi ;;
  log)      tail -n 50 -f "$LOG" ;;
  password) SITE_PASSWORD="$2"; save_conf; if [ -n "$2" ]; then echo "Password set."; else echo "Password removed."; fi; echo "Run: sanjivramos restart" ;;
  rammerhead)
    echo "==> Installing Rammerhead (about 30 MB)"
    (cd "$DIR/server" && npm install --omit=dev --ignore-scripts --no-audit --no-fund @rubynetwork/rh@1.2.76) || { echo "Rammerhead install failed."; exit 1; }
    echo "Done. Run: sanjivramos restart" ;;
  desktop)  bash "$DIR/desktop.sh" "${@:2}" ;;
  shell)
    case "$2" in
      on)  [ -z "$SITE_PASSWORD" ] && { echo "Set a password first — the shell can run any command on this phone: sanjivramos password <pw>"; exit 1; }
           command -v script >/dev/null || apt install -y util-linux
           SANJIVRAM_SHELL=1; save_conf; echo "Phone shell on. Run: sanjivramos restart" ;;
      off) SANJIVRAM_SHELL=0; save_conf; echo "Phone shell off. Run: sanjivramos restart" ;;
      *)   echo "usage: sanjivramos shell on|off  (now: $([ "$SANJIVRAM_SHELL" = 1 ] && echo on || echo off))" ;;
    esac ;;
  port)     PORT="${2:?usage: sanjivramos port 8080}"; save_conf; echo "Port set to $PORT. Run: sanjivramos restart" ;;
  *)        sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//' ;;
esac
