#!/data/data/com.termux/files/usr/bin/bash
# SanjivramOS for Termux: installs Node.js, copies the OS + Scramjet proxy into ~/sanjivramos
# and adds the `sanjivramos` command. Run from the unpacked folder: bash install.sh
set -e
# From the Terminal app's phone shell the install restarts the server, which would end this shell halfway.
if [ -n "$SANJIVRAMOS_WEB_SHELL" ]; then
  echo "Installing in the background — this terminal will disconnect. Press Enter to reconnect in ~1 min;"
  echo "progress: cat ~/sanjivramos-install.log"
  SANJIVRAMOS_WEB_SHELL= setsid -f bash "$0" "$@" > "$HOME/sanjivramos-install.log" 2>&1
  exit 0
fi
SRC="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/sanjivramos"
BIN="${PREFIX:-/data/data/com.termux/files/usr}/bin/sanjivramos"

echo "==> Installing Node.js"
# Termux needs a full upgrade first: a new nodejs on old libraries (libc++ etc.) fails with
# "CANNOT LINK EXECUTABLE ... cannot locate symbol". apt (not pkg) keeps the mirror you chose;
# pkg picks a random one each time, and some of those refuse with "429 Too Many Requests".
apt update
yes | apt full-upgrade -y -o Dpkg::Options::=--force-confnew
apt install -y nodejs-lts || apt install -y nodejs
apt install -y util-linux || true   # `script`: gives the Terminal app's phone shell a real terminal
if ! node -v >/dev/null 2>&1; then
  echo "==> Node.js won't start; reinstalling its libraries"
  apt install --reinstall -y libc++ c-ares libicu libsqlite openssl zlib nodejs-lts || true
  node -v >/dev/null 2>&1 || { echo "Node.js still won't start. Run 'termux-change-repo', pick another mirror, then run this again."; exit 1; }
fi

# Find the SanjivramOS files: next to this script, or in a SanjivramOS-*-termux package
# (.tar.gz or .zip) next to it or in Downloads.
if [ ! -f "$SRC/server/index.js" ]; then
  PKG="$(ls -t "$SRC"/SanjivramOS-*-termux.tar.gz "$SRC"/SanjivramOS-*-termux.zip \
              "$HOME"/storage/downloads/SanjivramOS-*-termux.tar.gz "$HOME"/storage/downloads/SanjivramOS-*-termux.zip 2>/dev/null | head -1)"
  if [ -z "$PKG" ]; then
    echo "Can't find SanjivramOS. Put SanjivramOS-<version>-termux.tar.gz in your Downloads folder"
    echo "(run termux-setup-storage once so Termux can see it), then run this again."
    exit 1
  fi
  echo "==> Unpacking $(basename "$PKG")"
  TMP="$(mktemp -d)"
  case "$PKG" in
    *.zip) apt install -y unzip >/dev/null; unzip -q "$PKG" -d "$TMP" ;;
    *)     tar -xzf "$PKG" -C "$TMP" ;;
  esac
  SRC="$TMP/sanjivramos"
fi

# Stop a running server first; it's started again at the end.
WAS_RUNNING=""
if [ -f "$DEST/.server.pid" ] && kill -0 "$(cat "$DEST/.server.pid")" 2>/dev/null; then
  WAS_RUNNING=1; bash "$DEST/sanjivramos.sh" stop
fi

echo "==> Copying SanjivramOS to $DEST"
if [ "$SRC" != "$DEST" ]; then
  [ -f "$DEST/.config" ] && cp "$DEST/.config" "$SRC/.config"   # keep password/port settings
  rm -rf "$DEST"
  mkdir -p "$DEST"
  cp -r "$SRC"/. "$DEST"/
fi
[ -n "$TMP" ] && rm -rf "$TMP"

# node_modules ships with the package (pure JS; bufferutil falls back to JS on Android),
# so only reinstall if it is missing. --ignore-scripts skips native builds that need clang.
if [ ! -d "$DEST/server/node_modules/@mercuryworkshop/wisp-js" ]; then
  echo "==> Installing server packages"
  (cd "$DEST/server" && npm install --omit=dev --ignore-scripts)
fi

# Rammerhead: the proxy engine for plain http (Scramjet needs https or localhost). Optional, so don't fail on it.
if [ ! -d "$DEST/server/node_modules/@rubynetwork/rh" ]; then
  bash "$DEST/sanjivramos.sh" rammerhead || echo "Skipped Rammerhead — Scramjet still works. Try later with: sanjivramos rammerhead"
fi

ln -sf "$DEST/sanjivramos.sh" "$BIN"
chmod +x "$DEST/sanjivramos.sh" "$DEST/desktop.sh" "$DEST/game.sh"
ln -sf "$DEST/game.sh" "$(dirname "$BIN")/game.sh"   # game sites: game.sh install
rm -f "$(dirname "$BIN")/brow6el"   # replaced by browsh (brow6el's Chromium can't start on many phones)

# Desktop for the Linux app (VNC server + Fluxbox; XFCE with: sanjivramos desktop xfce). Optional.
if ! command -v Xvnc >/dev/null || ! command -v fluxbox >/dev/null; then
  echo "==> Installing the desktop (TigerVNC + Fluxbox)"
  { apt install -y x11-repo && apt update && apt install -y tigervnc fluxbox aterm; } || echo "Skipped the desktop. Try later with: sanjivramos desktop start"
fi

# browsh: a web browser that runs inside the terminal (uses Firefox, ~300 MB). Optional, so don't fail on it.
if ! command -v browsh >/dev/null; then
  echo "==> Installing browsh (terminal web browser, with Firefox)"
  { apt install -y x11-repo && apt update && apt install -y browsh; } || echo "Skipped browsh. Try later with: apt install x11-repo && apt install browsh"
fi

echo
[ -n "$WAS_RUNNING" ] && bash "$DEST/sanjivramos.sh" start
echo "Installed. Start it with:   sanjivramos"
echo "More options:               sanjivramos help"
