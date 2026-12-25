// Small schematic previews. The live figures belong to the actual simulators.
const path = (d, attrs = '') => `<path d="${d}" ${attrs}/>`;
const box = (x, y, w, h, fill = 'var(--paper)') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${fill}"/>`;
const node = (x, y, r = 4, solid = false) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${solid ? 'currentColor' : 'var(--paper)'}"/>`;
const label = (x, y, s) => `<text x="${x}" y="${y}" stroke="none" text-anchor="middle" font-size="11" font-family="monospace" font-weight="bold" fill="currentColor">${s}</text>`;
const repeat = (n, render) => Array.from({ length: n }, (_, i) => render(i)).join('');
const block = (x, y, text, w = 48) => box(x - w / 2, y - 10, w, 20) + label(x, y + 4, text);
const axis = path('M19 10V76H236', 'opacity=".45"');
const server = (x, y) => box(x, y, 40, 24) + path(`M${x+7} ${y+8}h25m-25 7h14`) + node(x+31,y+15,2,true);

const previews = {
  'page-load-latency': () => repeat(4, i => {
    const x = [60, 82, 123, 181][i];
    const y = i * 20 + 5;
    const width = [22, 41, 58, 49][i];
    return label(29, y+10, ['DNS','TCP','TLS','HTTP'][i]) +
      path(`M58 ${y+6}H232`, 'opacity=".18" stroke-dasharray="3 4"') +
      box(x, y, width, 11, i === 2 ? 'currentColor' : 'var(--tint)');
  }),
  subnet: () => path('M126 24V36M46 49V36H206V49M126 36V49') +
    block(126,14,'10.0.0.0',80) + repeat(3,i=>block(46+i*80,59,['/26','/27','/27'][i],52)),
  'tcp-congestion': () => axis + path('M23 73L39 70 55 63 71 49 87 18 92 49 131 14 136 46 179 9 184 42 222 14V76H23Z','stroke="none" fill="var(--tint)"') +
    path('M23 73L39 70 55 63 71 49 87 18 92 49 131 14 136 46 179 9 184 42 222 14','stroke-width="2.6"') +
    node(87,18,3,true) + node(131,14,3,true) + node(179,9,3,true),
  'rate-limiting': () => repeat(5,i=>node(20+i*15,43,5,true)) + path('M95 13L107 70H147L159 13M88 43H101M155 43H232') +
    repeat(3,i=>node(178+i*26,43,4,true)) + label(127,48,'429'),
  'websocket-scaling': () => repeat(3,i=>path(`M55 ${15+28*i}L193 43`)+box(28,7+i*28,27,16)) + server(181,31),
  'consistent-hashing': () => node(126,43,34) + node(126,9,6,true)+node(95,57,6,true)+node(157,57,6,true) +
    label(66,23,'key') + path('M81 20l20 2 -6 -5m6 5 -7 4') + node(101,21,3),
  'vector-clocks': () => path('M32 17H222M32 43H222M32 69H222M57 17L102 43M115 69L164 17') +
    [[57,17],[102,43],[115,69],[164,17],[202,43]].map(([x,y])=>node(x,y,5,true)).join(''),
  'raft-consensus': () => path('M126 15L50 62M126 15L202 62M50 62H202','stroke-dasharray="5 4"') + node(126,15,11,true) + node(50,62,10)+node(202,62,10),
  'event-streaming': () => repeat(3,i=>label(38,i*26+21,'P'+i)+repeat(6,j=>box(60+j*24,8+i*26,19,18,j<5-i?'var(--tint)':'var(--paper)'))),
  'distributed-transactions': () => path('M63 40H186M205 55V70H46V54l-4 5m4 -5 4 5') + block(46,40,'Cart') + block(126,40,'Pay') + block(205,40,'Ship'),
  'bloom-filter': () => label(126,18,'hash(key)') + path('M126 24L69 48M126 24V48M126 24L183 48') +
    repeat(11,i=>box(12+21*i,48,18,22,[2,5,8].includes(i)?'currentColor':'var(--paper)')),
  'sql-optimizer': () => path('M126 24V38H48V54M126 38H204V54M126 38V54') + block(126,14,'INDEX',60) +
    repeat(3,i=>box(24+i*78,54,48,19,i===1?'currentColor':'var(--paper)')),
  'db-isolation': () => label(26,26,'T1')+label(26,65,'T2')+path('M42 23H228M42 61H228M112 12V75','stroke-dasharray="4 3"') +block(80,23,'write')+block(172,61,'read'),
  'caching-strategies': () => repeat(3,i=>path(`M39 ${15+28*i}L113 43`)+node(39,15+i*28,5,true)) +
    path('M119 43H222') + block(119,43,'cache',56) + server(190,31),
  'system-design-estimator': () => axis+repeat(6,i=>box(32+i*33,64-i*10,20,11+i*10,i===5?'currentColor':'var(--tint)')),
  'lld-studio': () => path('M126 24V40M65 55V40H187V55')+block(126,14,'Garage',70)+block(65,65,'Space',70)+block(187,65,'Ticket',70),
  'auth-playground': () => path('M46 43H202M126 8L155 18V38Q155 65 126 78Q97 65 97 38V18Z','fill="var(--paper)"')+
    path('M113 41l9 9 18 -19','stroke-width="3"') + node(46,43,6,true)+node(202,43,6,true),
  'linux-shell': () => box(44,5,164,76) + path('M44 24H208M62 40l7 6-7 6M78 53h9') + repeat(3,i=>node(54+i*9,15,2,true)) + label(124,51,'git log'),
  'k8s-debugger': () => repeat(3,i=>server(42+i*65,27)) + path('M126 25V13H61V25M126 13H191V25M183 62l16 14m0 -14 -16 14'),
  'incident-debugger': () => axis + path('M24 53h38l8 -12 9 20 11 -5 9 -44 9 50 10 -14 9 -20 9 24H226','stroke-width="2.5"')+node(99,12,4,true)
};

export function preview(id) {
  return `<svg viewBox="0 0 252 86" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${previews[id]()}</svg>`;
}
