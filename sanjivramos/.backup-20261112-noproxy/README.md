# SanjivramOS on Termux (Android)

The full SanjivramOS web desktop — same OS as the AppImage — served from your phone, with its Web Browser
running through a built-in [Scramjet](https://github.com/MercuryWorkshop/scramjet) proxy.

## Install

1. Install **Termux** from F-Droid or GitHub (the Play Store version is outdated).
2. Copy `SanjivramOS-<version>-termux.tar.gz` to your phone, then in Termux:

```bash
termux-setup-storage                      # once, so Termux can see Downloads
tar -xzf ~/storage/downloads/SanjivramOS-*-termux.tar.gz -C ~
bash ~/sanjivramos/install.sh
```

## Use

| Command | What it does |
|---|---|
| `sanjivramos` | Start in the background and open it in your browser (`http://localhost:8080/`) |
| `sanjivramos tunnel` | Also give it a public `https://….trycloudflare.com` address for other devices |
| `sanjivramos stop` / `restart` / `status` | Control the server |
| `sanjivramos log` | Watch the server log |
| `sanjivramos password <pw>` | Require a password (any user name). `sanjivramos password ""` removes it |
| `sanjivramos port <n>` | Change the port |
| `sanjivramos shell on` / `off` | Terminal app opens a real shell on this phone (needs a password; restart after) |
| `sanjivramos rammerhead` | Install Rammerhead (done by `install.sh`; needs internet) |
| `sanjivramos run` | Run in the foreground (Ctrl+C to stop) |

In SanjivramOS open **Web Browser** and type any address — the shield in the address bar means the page
came through the Scramjet proxy. Settings → **Web Proxy** has a **Test relay** button.

## Proxy engines

Settings → **Web Proxy** → **Proxy engine**:

| Engine | Works on |
|---|---|
| **Auto** | Picks the best one below for how you opened SanjivramOS |
| **Scramjet** | `https://` (tunnel) or `http://localhost` only — browsers require it |
| **Rammerhead** | Plain `http://` too, e.g. `http://<phone-ip>:8080` from your PC on the same Wi-Fi |
| **Custom** | Any web proxy site by its address, e.g. `https://my-uv.example/service/{xor}` |

## Phone shell

`sanjivramos password <pw>`, then `sanjivramos shell on` and `sanjivramos restart`. SanjivramOS's **Terminal**
app then opens a real shell on the phone (Termux's bash — `pkg`, `python`, `nano`, `git`… all work). For a full
Linux distro inside it: `pkg install proot-distro && proot-distro install alpine && proot-distro login alpine`.
The **sanjsh** button opens the built-in SanjivramOS shell instead.

Anyone who knows your password can run any command on your phone through it, so use a strong one,
and turn it off (`sanjivramos shell off`) before sharing a tunnel link.

## Linux (the Linux desktop)

Open the **Linux** app (🐧) in SanjivramOS (the phone shell must be on: `sanjivramos shell on`). It starts a
Fluxbox desktop on the phone and shows it in the window. `sanjivramos desktop xfce` switches to XFCE (bigger download),
`sanjivramos desktop fluxbox` switches back, `sanjivramos desktop stop` frees the memory. The VNC server only
listens on the phone itself; it's reached through SanjivramOS's password-protected server.

## Linux apps (App Store → Linux Apps)

Turn any Linux program into a SanjivramOS app with its own icon (the phone shell must be on):

- **Terminal (CLI)** apps open in a terminal window running your command, e.g. `htop` or `python3 ~/game.py`.
- **Desktop (GUI)** apps start on the Linux desktop (display :1, starting it if needed) and open in a noVNC window, e.g. `mousepad`.
- **Install command** (optional) runs before the first start if the program isn't found, e.g. `pkg install -y htop`.
- **Run in** Termux or a proot-distro Linux (`pkg install proot-distro && proot-distro install debian`).
- **Icons:** pick one of the built-in icons, an emoji, an uploaded picture or a picture address, plus a tile colour.
- **Add to the Linux menu** also writes a `.desktop` launcher and icon to `~/.local/share/applications` (shows up in XFCE).
- Templates for htop, Python, Node, mc, nano, cmatrix, fastfetch, Mousepad, Geany, GIMP and more.

GUI app output is logged to `~/sanjivramos/linux-apps.log`. After updating, run `sanjivramos restart` once.

## Linux integration

With the phone shell on, SanjivramOS finds every installed Linux app (their `.desktop` files, in Termux and in each
proot-distro) and shows them with their real icons:

- **Applications menu → 🐧 Linux** tab, sorted into Settings, System, Internet, Development, Graphics, Multimedia, Office,
  Games, Education and Accessories (or A–Z, or by distro). Right-click an app to add it to the dock or desktop, open it in a
  terminal, copy its command, or make an editable copy.
- **Linux Apps** app: browse by section or distro, search, grid/list view, details, desktop start/stop and Fluxbox/XFCE switch.
- **Linux Monitor** app: memory, swap, storage, load, uptime and your processes (with End process).
- Search (Ctrl+Space) finds Linux apps, and the built-in Terminal has `linux list | sections | open <name> | scan | monitor`.
- **Settings → Linux** has the options: menu tab, grouping, icons, hidden entries, distros, shared/own windows for desktop
  apps, maximize, keep terminal apps open, default distro and the desktop controls.

## Themes & customization

- **Settings → Fine Tuning:** about 40 extra settings: window title size, weight and caps, accent glow, border and title
  gradient, button shapes, input/switch styles, focus rings, menu density, icon saturation/roundness/hover effects,
  desktop labels, dock spacing, cursors, screen tint, vignette, film grain, CRT scanlines, rainbow accent, wallpaper zoom
  and parallax.
- 53 colour schemes, 46 theme packs, 10 icon styles (new: Glass, Square, Pastel, Outline, Neon), 13 fonts and more
  wallpapers and accent colours.
- **Settings → Themes:** one-click theme packs (filter by dark/light/animated, or search), **Surprise me** for a random
  look, **Undo**, and generators that build a full colour scheme from any colour, from your wallpaper picture, or at random.
- **Settings → App Icons:** any app's icon can now be a picture or an emoji.

## browsh (web browser in the terminal)

Type `browsh` (or `browsh --startup-url https://example.com`) in SanjivramOS's Terminal or in Termux.
It runs a real Firefox in the background and draws pages with coloured text blocks, so JavaScript sites work.
The first start takes a few seconds. Ctrl+L goes to the address bar, Ctrl+Q quits.

## Good to know

- **Other devices:** on `http://<phone-ip>:8080` the browser uses Rammerhead. For Scramjet use
  `sanjivramos tunnel` for an https link. The tunnel address changes each time it starts.
- **Keep it private:** anyone with your tunnel link can browse through your phone. Set a password first.
- **Keep it running:** the launcher takes a Termux wake lock. Also set Android → Apps → Termux →
  Battery → **Unrestricted**, or Android may kill it.
- Add it to your home screen from Chrome's menu (⋮ → Add to Home screen) for a full-screen web OS.
- The relay only opens web ports (80, 443, 8080, 8443) and never connects to your local network.
