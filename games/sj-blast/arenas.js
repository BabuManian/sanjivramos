/* Blast Arena maps. The top seven rows are drawn by hand; the bottom half is the same thing turned round, so all four corners are fair.
   # wall  + crate (usually)  . floor  ~ ice  < > ^ v belt  T spikes  D door  R roofed tunnel  1-3 ring (pairs with its turned copy) */
window.BlastArenas = (() => {
  const turn = { '<': '>', '>': '<', '^': 'v', v: '^' };
  const M = (name, tip, look, rows, extra) => ({ name, tip, ...look, ...extra, f: rows.concat(rows.slice(0, 6).reverse().map(r => [...r].reverse().map(c => turn[c] || c).join(''))).join('') });
  const garden = { floor: ['#4d7c0f', '#538a10'], wall: '#365314', wallTop: '#4d7c0f', crate: '#a16207', crateLine: '#713f12' };
  const works = { floor: ['#3f3f46', '#45454e'], wall: '#18181b', wallTop: '#52525b', crate: '#b45309', crateLine: '#78350f' };
  const ice = { floor: ['#cbd5e1', '#d5dee8'], wall: '#0369a1', wallTop: '#38bdf8', crate: '#e0f2fe', crateLine: '#7dd3fc' };
  const crypt = { floor: ['#57534e', '#5f5a55'], wall: '#1c1917', wallTop: '#44403c', crate: '#92400e', crateLine: '#451a03' };
  const rings = { floor: ['#312e81', '#363390'], wall: '#1e1b4b', wallTop: '#6366f1', crate: '#a78bfa', crateLine: '#5b21b6' };
  const spikes = { floor: ['#7c2d12', '#833217'], wall: '#431407', wallTop: '#c2410c', crate: '#d97706', crateLine: '#78350f' };
  const keep = { floor: ['#78716c', '#807973'], wall: '#292524', wallTop: '#a8a29e', crate: '#a16207', crateLine: '#422006' };
  const core = { floor: ['#1e293b', '#233044'], wall: '#020617', wallTop: '#e11d48', crate: '#64748b', crateLine: '#1e293b' };
  return [
    M('Garden', 'Pillars and hedges. Learn the ropes', garden, ['###############', '#..+++++++++..#', '#.#+#+#+#+#+#.#', '#+++++++++++++#', '#+#+#+#+#+#+#+#', '#+++++++++++++#', '#+#+#+#.#+#+#+#']),
    M('Factory', 'The belt loop carries you and your bombs', works, ['###############', '#..++#+++#++..#', '#.#+++#+#+++#.#', '#+>>>>>>>>>>v+#', '#+^+#+++++#+v+#', '#+^+++#+#+++v+#', '#+^#++.+.++#v+#']),
    M('Ice Lake', 'You slide until something stops you', ice, ['###############', '#..++~~~~~++..#', '#.#+~~~~~~~+#.#', '#++~~#~~~#~~++#', '#+~~~~~+~~~~~+#', '#+~~#~~~~~#~~+#', '#~~~~~+#+~~~~~#']),
    M('Catacombs', 'Long dark tunnels, few ways out', crypt, ['###############', '#..+RRRRRRR+..#', '#.###+###+###.#', '#+#..+.#.+..#+#', '#R#+###+###+#R#', '#R+.+RRRRR+.+R#', '#R##+##R##+##R#'], { fill: .9 }),
    M('Ring Rooms', 'Four rooms joined by rings', rings, ['###############', '#..+++#1#+++..#', '#.#+#+#+#+#+#.#', '#+++2+#+#+3+++#', '#+#+#+#+#+#+#+#', '#+++++++#+++++#', '####+##.##+####']),
    M('Spike Hall', 'Red tiles bite every few seconds', spikes, ['###############', '#..+T+++++T+..#', '#.#+#T#T#T#+#.#', '#+T+++T+T+++T+#', '#+#T#+#T#+#T#+#', '#++T+T+++T+T++#', '#T#+#+T.T+#+#T#']),
    M('Gatehouse', 'Doors open and shut. Shut doors stop fire', keep, ['###############', '#..++++D++++..#', '#.##D#####D##.#', '#+#+++...+++#+#', '#+D+##D#D##+D+#', '#+#+D.....D+#+#', '#D#+#..+..#+#D#']),
    M('Reactor', 'Belts, ice, spikes and rings, and less time', core, ['###############', '#..+>>>v>>>+..#', '#.#+#T#+#T#+#.#', '#+~~~+1#2+~~~+#', '#+~#~+###+~#~+#', '#v~~~T+++T~~~^#', '#v#T#+...+#T#^#'], { time: 65 }),
  ];
})();
