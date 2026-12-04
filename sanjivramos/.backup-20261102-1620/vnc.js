// VNC displays for the noVNC Termux and scrcpy apps: bridges noVNC's WebSocket to a VNC server on this machine
// (localhost only), starting that display first when it isn't running. Same rules as the shell:
// SANJIVRAM_SHELL=1 and a password.
import net from 'node:net';
import { spawn } from 'node:child_process';
import { WebSocketServer } from 'ws';

const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
const CMD = process.env.SANJIVRAM_DESKTOP_CMD || '';   // termux/desktop.sh
const TARGETS = {
  desktop: { port: 5901, start: 'start', hint: 'sanjivramos desktop start' },
  // `always`: run the start command on every connection, so a scrcpy that exited or was killed comes back.
  // Firefox shares the desktop's display; its start command brings up the desktop too, and runs on every
  // connection so a closed Firefox comes back (it does nothing while Firefox is open).
  firefox: { port: 5901, start: 'firefox', hint: 'sanjivramos desktop firefox', always: true },
  scrcpy: { port: 5902, start: 'scrcpy-start', hint: 'sanjivramos desktop scrcpy-start', always: true }
};

const tryConnect = port => new Promise(res => {
  const s = net.connect(port, '127.0.0.1');
  s.once('connect', () => res(s));
  s.once('error', () => res(null));
});

const starting = {};
async function vncSocket(name) {
  const t = TARGETS[name];
  let s = await tryConnect(t.port);
  if (s && t.always && CMD && !starting[name]) spawn(CMD, [t.start], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  if (s || !CMD) return s;
  starting[name] = starting[name] || new Promise(res => {
    const p = spawn(CMD, [t.start], { detached: true, stdio: 'ignore' });
    p.on('error', () => res());
    p.on('exit', () => res());
    p.unref();
  }).finally(() => { setTimeout(() => { delete starting[name]; }, 1000); });
  await starting[name];
  // First start may install packages, so wait up to a minute.
  for (let i = 0; i < 120 && !s; i++) { await new Promise(r => setTimeout(r, 500)); s = await tryConnect(t.port); }
  return s;
}

export function handleVnc(req, socket, head, name = 'desktop') {
  wss.handleUpgrade(req, socket, head, async ws => {
    const vnc = await vncSocket(name);
    if (!vnc) { ws.close(1011, `Couldn't start. In Termux run: ${TARGETS[name].hint}`); return; }
    vnc.on('data', d => { if (ws.readyState === ws.OPEN) ws.send(d); });
    vnc.on('close', () => ws.close());
    vnc.on('error', () => ws.close());
    ws.on('message', d => vnc.write(d));
    ws.on('close', () => vnc.destroy());
  });
}
