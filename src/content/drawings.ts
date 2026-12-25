/**
 * The line drawings, all made with the same few pens so they look like 1 hand:
 * a 2.4 outline, a 1.3 detail line, and thin hatching for shade. Each named
 * part is a group a step can light up. Server only; pages receive the markup.
 */
export type DrawingPart = {
  /** Where the leader line touches the part. */
  at: [number, number];
  /** Where the numbered balloon sits. */
  pin: [number, number];
};

export type Drawing = {
  title: string;
  width: number;
  height: number;
  svg: string;
  parts: Record<string, DrawingPart>;
};

type Cls = 'f' | 's' | 'l' | 'd' | 'k' | 'b' | 'g' | 'h';

const rect = (x: number, y: number, w: number, h: number, r = 0, cls: Cls = 'f') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${cls}"/>`;
const path = (d: string, cls: Cls = 'f') => `<path d="${d}" class="${cls}"/>`;
const circle = (x: number, y: number, r: number, cls: Cls = 'f') =>
  `<circle cx="${x}" cy="${y}" r="${r}" class="${cls}"/>`;
const ellipse = (x: number, y: number, rx: number, ry: number, cls: Cls = 'f') =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" class="${cls}"/>`;
const text = (x: number, y: number, value: string, anchor = 'middle', size = 21) =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" class="t">${value}</text>`;

/** Slanted shade lines inside a box, always leaning the same way. */
function hatch(x: number, y: number, w: number, h: number, gap = 7): string {
  let d = '';
  for (let k = gap / 2; k < w + h; k += gap) {
    const x1 = Math.max(0, k - h);
    const y1 = Math.min(h, k);
    const x2 = Math.min(w, k);
    const y2 = Math.max(0, k - w);
    d += `M${r1(x + x1)} ${r1(y + y1)}L${r1(x + x2)} ${r1(y + y2)}`;
  }
  return path(d, 'h');
}
const r1 = (value: number) => Math.round(value * 10) / 10;

/** Vertical shade lines that crowd toward the right edge of a round body. */
const round = (x: number, y: number, w: number, h: number) =>
  path(
    [0.7, 0.79, 0.86, 0.92, 0.965]
      .map((k, i) => `M${r1(x + w * k)} ${y + 10 - i * 1.5}V${y + h - 10 + i * 1.5}`)
      .join(''),
    'h'
  );

/** Knurling or thread: short upright lines across a ring. */
const ribs = (x: number, y: number, w: number, h: number, n: number) =>
  path(
    Array.from({ length: n }, (_, i) => `M${r1(x + (w * (i + 1)) / (n + 1))} ${y}v${h}`).join(''),
    'd'
  );

/** A braided hose along a path. */
const hose = (d: string, width = 15) =>
  `<path d="${d}" class="hose-o" stroke-width="${width}"/><path d="${d}" class="hose-i" stroke-width="${width - 4.4}"/><path d="${d}" class="hose-b" stroke-width="${width - 5}"/>`;

/** A hexagon nut seen from the side. */
const nut = (x: number, y: number, w: number, h: number) =>
  rect(x, y, w, h, 2.5) + path(`M${r1(x + w * 0.28)} ${y}v${h}M${r1(x + w * 0.72)} ${y}v${h}`, 'd');

/** A nut whose hose runs sideways. */
const sideNut = (x: number, y: number, w: number, h: number) =>
  rect(x, y, w, h, 2.5) + path(`M${x} ${r1(y + h * 0.28)}h${w}M${x} ${r1(y + h * 0.72)}h${w}`, 'd');

const arrow = (d: string, tip: [number, number], angle: number) =>
  `<path d="${d}" class="a"/><path d="M-13 -7L0 0L-13 7" class="a" transform="translate(${tip[0]} ${tip[1]}) rotate(${angle})"/>`;

const part = (name: string, ...inner: string[]) =>
  `<g data-part="${name}">${inner.join('')}</g>`;

/** The housing wrench. Origin: center of its ring. */
const ringWrench = () =>
  path('M-46 0A46 46 0 1 1 20 41L32 128Q34 146 18 146Q4 146 2 130L-8 45A46 46 0 0 1 -46 0Z') +
  circle(0, 0, 30) +
  path('M16 60l8 62', 'd');

const move = (x: number, y: number, inner: string, scale = 1, rotate = 0) =>
  `<g transform="translate(${x} ${y})${rotate ? ` rotate(${rotate})` : ''}${scale === 1 ? '' : ` scale(${scale})`}">${inner}</g>`;

/** Outside dimension line with ticks. */
const dimension = (x1: number, y1: number, x2: number, y2: number, label: string, side = 1) => {
  const vertical = x1 === x2;
  return (
    path(
      vertical
        ? `M${x1} ${y1}V${y2}M${x1 - 7} ${y1}h14M${x1 - 7} ${y2}h14`
        : `M${x1} ${y1}H${x2}M${x1} ${y1 - 7}v14M${x2} ${y1 - 7}v14`,
      'd'
    ) +
    (vertical
      ? text(x1 + 13 * side, (y1 + y2) / 2 + 5, label, side > 0 ? 'start' : 'end')
      : text((x1 + x2) / 2, y1 - 12, label))
  );
};

/* Pieces that appear in more than 1 drawing. */

/** The shutoff valve on the wall pipe. Origin: center of its body. */
const valve = (open = true) =>
  rect(-78, -9, 40, 18, 0) +
  ellipse(-80, 0, 6, 21) +
  rect(-40, -17, 62, 34, 5) +
  hatch(-36, 5, 54, 9, 5) +
  nut(-12, -43, 30, 26) +
  rect(22, -7, 16, 14) +
  (open
    ? rect(36, -7, 44, 14, 7) + path('M44 0h26', 'd')
    : rect(37, -26, 14, 52, 7) + path('M44 -17v34', 'd'));

/** The filter unit from the front. 128 wide, 360 tall, origin top left. */
const unitHead = () =>
  part('inlet', rect(10, -26, 28, 28, 2), ribs(10, -26, 28, 11, 5), rect(8, -8, 32, 9, 2, 'b')) +
  part('outlet', rect(90, -26, 28, 28, 2), ribs(90, -26, 28, 11, 5), rect(88, -8, 32, 9, 2)) +
  part(
    'head',
    path('M0 14Q0 0 14 0H114Q128 0 128 14V84H0Z'),
    round(0, 4, 128, 78),
    path('M0 64H128', 'd'),
    text(50, 42, 'tidewell', 'middle', 20)
  );

const unitHousing = () =>
  path('M6 104H122V326Q122 352 96 352H32Q6 352 6 326Z') +
  round(6, 112, 116, 226) +
  path('M20 130V318', 'd') +
  path('M34 352v8h60v-8', 'l');

const unitCollar = () => rect(-3, 82, 134, 24, 4) + ribs(-3, 84, 134, 20, 22);

const cartridge = (w: number, h: number) =>
  rect(0, 14, w, h - 28, 2) +
  path(
    Array.from({ length: Math.floor((h - 40) / 9) }, (_, i) => `M4 ${22 + i * 9}H${w - 4}`).join(''),
    'h'
  ) +
  rect(-4, 0, w + 8, 16, 4) +
  rect(-4, h - 16, w + 8, 16, 4) +
  rect(w / 2 - 11, -12, 22, 13, 3, 's');

/** The Tap Sensor from the front. 120 wide, 132 tall, origin top left. */
const sensorFace = () =>
  part('clamp', path('M-12 38h14v56h-14q-8 0-8-8V46q0-8 8-8zM132 38h-14v56h14q8 0 8-8V46q0-8-8-8z'), path('M-12 52v28M132 52v28', 'd')) +
  part('body', rect(0, 0, 120, 132, 30), round(8, 14, 108, 104)) +
  part('light', circle(60, 52, 36), circle(60, 52, 36, 'b'), circle(60, 52, 25)) +
  part('button', rect(40, 100, 40, 15, 7.5, 's'));

/** A tap with a tall curved neck. Origin: center of its base. */
const tap = () =>
  path('M-15 0V-128C-15 -196 112 -196 112 -128V-108H86V-128C86 -164 13 -164 13 -128V0Z') +
  rect(82, -112, 34, 16, 3) +
  path('M7 -8V-126', 'h') +
  path('M3 -8V-118', 'h') +
  rect(-24, -10, 46, 12, 3) +
  path('M-15 -44h-20l-22 -22 7 -8 24 18h11z');

const drawings: Record<string, Drawing> = {};

/* 1. The whole system in its cabinet. */
drawings['under-sink'] = {
  title: 'Tidewell under a kitchen sink',
  width: 880,
  height: 640,
  svg: [
    // Cabinet, cut open.
    path('M70 246V606H810V246', 'l'),
    path('M70 606H810', 'l'),
    hatch(52, 246, 18, 360, 9),
    hatch(810, 246, 18, 360, 9),
    // Counter and sink bowl.
    path('M20 218H300V246H20ZM600 218H860V246H600Z'),
    hatch(24, 233, 272, 11, 6),
    hatch(604, 233, 252, 11, 6),
    path('M300 218H600V232H584V318Q584 344 558 344H342Q316 344 316 318V232H300Z'),
    path('M328 240V314Q328 332 346 332H554Q572 332 572 314V240', 'd'),
    path('M424 344v22h52v-22M438 366v240M462 366v240', 'l'),
    path('M430 392h40v14h-40z'),
    part('tap', move(236, 219, tap())),
    part('supply', path('M229 246V300M243 246V300', 'l'), rect(224, 296, 24, 16, 2)),
    part('outlet', hose('M703 312C703 264 622 268 596 340C560 440 500 446 420 446C310 446 242 410 237 340'), nut(224, 312, 26, 26)),
    part('inlet', hose('M645 312C645 284 622 300 616 370C604 520 520 552 420 552C250 552 300 392 204 404Q179 408 179 456'), nut(166, 444, 26, 14)),
    part('valve', move(176, 500, valve())),
    part(
      'unit',
      move(628, 322, unitHead() + unitCollar() + unitHousing(), 0.72)
    ),
    part('probe', rect(640, 592, 68, 10, 5, 's'), path('M674 592v-10', 'd')),
    part(
      'power',
      path('M720 352C744 352 736 372 752 372', 'l'),
      rect(752, 350, 40, 48, 6),
      path('M762 350v-14M782 350v-14', 'l'),
      path('M762 366h20', 'd')
    ),
    part('sensor', move(213, 128, rect(0, 0, 44, 50, 12) + circle(22, 20, 12, 'b') + circle(22, 20, 7) + rect(14, 37, 16, 6, 3, 's')))
  ].join(''),
  parts: {
    tap: { at: [322, 70], pin: [400, 44] },
    sensor: { at: [257, 158], pin: [342, 174] },
    supply: { at: [230, 280], pin: [130, 296] },
    valve: { at: [150, 512], pin: [112, 566] },
    inlet: { at: [420, 552], pin: [372, 584] },
    outlet: { at: [420, 446], pin: [378, 402] },
    unit: { at: [716, 490], pin: [772, 516] },
    power: { at: [772, 398], pin: [772, 446] },
    probe: { at: [642, 597], pin: [580, 580] }
  }
};

/* 2. The filter unit, taken apart. */
drawings['filter-unit'] = {
  title: 'The filter unit, taken apart',
  width: 880,
  height: 640,
  svg: [
    part(
      'bracket',
      rect(84, 60, 96, 150, 8),
      hatch(90, 184, 84, 20, 6),
      circle(132, 88, 7),
      circle(132, 168, 7),
      path('M127 88h10M127 168h10', 'd'),
      path('M100 112h64v24h-64z', 'l')
    ),
    path('M196 128H262', 'g'),
    move(280, 90, unitHead(), 1.35),
    part('port', rect(424, 144, 18, 24, 4, 's'), path('M442 156h30', 'l')),
    part(
      'pre-filter',
      move(556, 62, rect(0, 0, 58, 20, 4) + ribs(0, 2, 58, 16, 9) + rect(7, 20, 44, 54, 4) + path('M9 32h40M9 44h40M9 56h40M17 22v50M29 22v50M41 22v50', 'h'))
    ),
    path('M546 92C520 60 420 34 330 34V48', 'g'),
    path('M366 212V252M366 292V322M366 540V566', 'g'),
    part('oring', ellipse(366, 272, 74, 15), ellipse(366, 272, 62, 9)),
    part('cartridge', move(318, 340, cartridge(96, 200))),
    part(
      'housing',
      move(560, 232, rect(-3, 0, 154, 28, 4) + ribs(-3, 2, 154, 24, 24) + path('M8 28H140V322Q140 352 110 352H38Q8 352 8 322Z') + round(8, 38, 132, 296) + path('M24 58V310', 'd'))
    ),
    path('M430 440C480 440 500 420 546 400', 'g'),
    part('probe', rect(92, 556, 110, 18, 9, 's'), path('M108 565h12M174 565h12', 'd'), path('M202 565C250 565 250 610 300 610', 'l')),
    part('wrench', move(120, 360, ringWrench()))
  ].join(''),
  parts: {
    bracket: { at: [180, 96], pin: [216, 62] },
    head: { at: [280, 160], pin: [240, 186] },
    inlet: { at: [294, 66], pin: [252, 26] },
    outlet: { at: [438, 66], pin: [478, 26] },
    port: { at: [450, 156], pin: [506, 176] },
    'pre-filter': { at: [612, 100], pin: [672, 100] },
    oring: { at: [296, 272], pin: [246, 272] },
    cartridge: { at: [316, 440], pin: [262, 440] },
    housing: { at: [702, 400], pin: [772, 400] },
    wrench: { at: [146, 446], pin: [200, 420] },
    probe: { at: [110, 560], pin: [70, 520] }
  }
};

/* 3. The Tap Sensor on a tap neck. */
drawings['tap-sensor'] = {
  title: 'The Tap Sensor on a tap neck',
  width: 880,
  height: 620,
  svg: [
    // The neck, front view.
    path('M196 620V96C196 -6 500 -6 500 60', 'l'),
    path('M284 620V112C284 70 412 70 412 90', 'l'),
    path('M272 612V118M262 612V108', 'h'),
    part('liner', rect(180, 270, 120, 118, 6, 's'), hatch(184, 274, 112, 110, 8)),
    move(150, 238, sensorFace(), 1.5),
    path('M176 566H304', 'd'),
    part('base', path('M168 578H312V620H168Z'), ribs(168, 580, 144, 38, 0)),
    dimension(118, 436, 118, 578, '2 in', -1),
    // The back, to the right.
    path('M396 336H508', 'g'),
    move(
      530,
      206,
      part('back', path('M30 0H210Q240 0 240 30V234Q240 264 210 264H30Q0 264 0 234V30Q0 0 30 0Z'), round(10, 20, 226, 220)) +
        part('door', circle(120, 116, 74), circle(120, 116, 64, 'd'), path('M88 116h64M120 84v64', 'l'), path('M120 42v12', 'l')) +
        part('screw', circle(36, 230, 12), path('M28 230h16', 'l'), circle(204, 230, 12), path('M196 230h16', 'l')) +
        part('label', rect(74, 214, 92, 28, 3, 's'), text(120, 233, 'TS-1', 'middle', 16))
    ),
    text(650, 510, 'Back')
  ].join(''),
  parts: {
    light: { at: [292, 306], pin: [402, 236] },
    button: { at: [262, 402], pin: [398, 440] },
    clamp: { at: [128, 336], pin: [70, 290] },
    liner: { at: [240, 252], pin: [96, 176] },
    door: { at: [716, 296], pin: [812, 250] },
    screw: { at: [734, 436], pin: [812, 460] },
    label: { at: [606, 440], pin: [560, 540] },
    base: { at: [300, 600], pin: [386, 584] },
    neck: { at: [240, 160], pin: [330, 160] }
  }
};

/* 4. Hoses: where each end goes. */
drawings.hoses = {
  title: 'Where each hose connects',
  width: 880,
  height: 600,
  svg: [
    path('M40 40V560', 'l'),
    hatch(22, 40, 18, 520, 9),
    // Tap supply line coming down.
    part('supply', path('M196 0V120M216 0V120', 'l'), nut(188, 112, 36, 30)),
    part('connector', rect(192, 156, 28, 40, 3), ribs(192, 156, 28, 13, 5), ribs(192, 183, 28, 13, 5)),
    path('M206 142V156M206 196V214', 'g'),
    part('outlet', hose('M206 250C206 330 470 330 590 236C640 196 706 120 706 188', 20), nut(188, 212, 36, 34), nut(688, 178, 36, 30)),
    part('inlet', hose('M150 398C160 330 300 420 420 410C540 400 560 150 604 184', 20), nut(586, 178, 36, 30), rect(582, 202, 44, 9, 3, 'b'), nut(126, 384, 40, 34), rect(122, 378, 48, 9, 3, 'b')),
    part('valve', move(134, 470, valve(false), 1.35)),
    // The top of the filter unit.
    part(
      'unit',
      path('M560 250Q560 234 576 234H736Q752 234 752 250V396H560Z'),
      round(560, 240, 192, 150),
      rect(590, 208, 28, 28, 2),
      rect(692, 208, 28, 28, 2),
      rect(552, 396, 208, 32, 5),
      ribs(552, 399, 208, 26, 26),
      path('M568 428V560M744 428V560', 'l'),
      round(568, 428, 176, 130),
      text(640, 316, 'tidewell', 'middle', 26),
      text(604, 262, 'in', 'middle', 16),
      text(706, 262, 'out', 'middle', 16)
    ),
    part(
      'wrench',
      move(306, 496, path('M0 0L150 -26Q168 -44 192 -40L176 -20L184 -4L208 -4Q200 18 176 20L156 6L4 32Q-12 32 -14 16Q-14 2 0 0Z') + path('M20 14L138 -7', 'd'))
    )
  ].join(''),
  parts: {
    supply: { at: [216, 70], pin: [290, 62] },
    connector: { at: [220, 176], pin: [296, 158] },
    outlet: { at: [420, 304], pin: [420, 240] },
    inlet: { at: [400, 411], pin: [452, 452] },
    valve: { at: [198, 470], pin: [240, 540] },
    unit: { at: [752, 340], pin: [816, 340] },
    wrench: { at: [420, 478], pin: [396, 548] }
  }
};

/* 5. Changing the main cartridge. */
drawings['change-cartridge'] = {
  title: 'Changing the main cartridge',
  width: 880,
  height: 640,
  svg: [
    move(150, 92, unitHead(), 1.35),
    part('release', circle(236, 74, 0), rect(222, 74, 28, 18, 5, 's'), path('M228 82h16', 'd')),
    part('oring', ellipse(236, 236, 80, 14), ellipse(236, 236, 68, 8)),
    path('M236 206V222M236 252V276', 'g'),
    part(
      'housing',
      move(162, 290, rect(-3, 0, 154, 28, 4) + ribs(-3, 2, 154, 24, 24) + path('M8 28H140V270Q140 300 110 300H38Q8 300 8 270Z') + round(8, 38, 132, 246) + path('M24 58V262', 'd'))
    ),
    part('wrench', move(236, 306, path('M-88 -14H88Q96 -14 96 -6V10Q96 18 88 18H-88Q-96 18 -96 10V-6Q-96 -14 -88 -14Z') + path('M94 -8L236 -20Q252 -20 252 -5Q252 9 238 9L94 14Z') + path('M112 0L228 -6', 'd'))),
    arrow('M96 356C52 392 60 452 116 470', [116, 470], 20),
    text(70, 500, 'left to', 'middle'),
    text(70, 520, 'loosen', 'middle'),
    // The cartridge on its own.
    part('cartridge', move(590, 168, cartridge(120, 280), 1), rect(612, 288, 76, 40, 3), text(650, 314, 'TW-C1', 'middle', 18)),
    arrow('M560 470C470 500 420 440 400 400', [400, 400], -112),
    part('cap', move(770, 176, rect(-34, 0, 68, 26, 5) + ribs(-34, 2, 68, 22, 9))),
    path('M650 152C690 120 770 120 770 164', 'g'),
    part('towel', path('M96 606Q150 588 232 602T392 600L420 626H70Z'), path('M110 616Q190 602 260 614T400 612', 'd')),
    part('valve', move(700, 548, valve(false), 1))
  ].join(''),
  parts: {
    valve: { at: [744, 540], pin: [800, 500] },
    release: { at: [236, 76], pin: [236, 34] },
    wrench: { at: [430, 298], pin: [470, 250] },
    housing: { at: [302, 470], pin: [372, 500] },
    cartridge: { at: [712, 240], pin: [780, 262] },
    cap: { at: [770, 178], pin: [830, 150] },
    oring: { at: [316, 236], pin: [376, 214] },
    towel: { at: [140, 604], pin: [70, 566] }
  }
};

/* 6. Changing the sensor battery. */
drawings['change-battery'] = {
  title: 'Changing the battery in the Tap Sensor',
  width: 880,
  height: 520,
  svg: [
    move(
      70,
      96,
      part('back', path('M36 0H252Q288 0 288 36V282Q288 318 252 318H36Q0 318 0 282V36Q0 0 36 0Z'), round(12, 24, 270, 266)) +
        part('seal', circle(144, 140, 94), circle(144, 140, 86, 'd')) +
        part('bay', circle(144, 140, 76, 's'), path('M144 64v24M130 208h28v10h-28z', 'l'), text(144, 146, '+ up', 'middle', 18))
    ),
    path('M376 236H430M576 236H626', 'g'),
    part('battery', ellipse(504, 244, 62, 62), ellipse(500, 238, 62, 62), circle(500, 238, 52, 'd'), text(500, 226, '+', 'middle', 34), text(500, 258, 'CR2032', 'middle', 18)),
    part('door', circle(724, 240, 92), circle(720, 234, 92), circle(720, 234, 80, 'd'), path('M676 234h88M720 142v14', 'l'), path('M676 228h88v12h-88z', 's')),
    arrow('M806 112C850 150 858 200 842 240', [842, 240], 108),
    part('coin', move(724, 398, ellipse(4, 5, 34, 34) + circle(0, 0, 34) + circle(0, 0, 26, 'd'))),
    path('M722 350V336', 'g'),
    text(650, 468, 'Use any coin')
  ].join(''),
  parts: {
    door: { at: [640, 190], pin: [610, 120] },
    battery: { at: [500, 178], pin: [500, 110] },
    seal: { at: [298, 188], pin: [398, 130] },
    coin: { at: [756, 404], pin: [816, 420] },
    bay: { at: [214, 300], pin: [214, 464] }
  }
};

/* 7. Where the bracket goes. */
drawings.bracket = {
  title: 'Mounting the bracket on the cabinet wall',
  width: 880,
  height: 600,
  svg: [
    path('M110 20V540H860', 'l'),
    path('M110 540L30 586M110 20L30 0', 'l'),
    hatch(112, 542, 740, 16, 9),
    part('template', path('M330 116H550V360H330Z'), path('M330 116L340 128M550 116L540 128', 'd'), path('M346 132H534V344H346Z', 'g')),
    part('level', rect(350, 72, 180, 28, 5), rect(418, 78, 44, 16, 8, 's'), circle(440, 86, 5, 'l')),
    part(
      'bracket',
      rect(380, 150, 120, 180, 9),
      hatch(388, 298, 104, 24, 7),
      path('M400 214h80v30h-80z', 'l')
    ),
    part('screws', circle(440, 182, 11), path('M433 182h14M440 175v14', 'l'), circle(440, 276, 11), path('M433 276h14M440 269v14', 'l')),
    `<g class="ghost">${move(362, 214, path('M0 14Q0 0 14 0H142Q156 0 156 14V276Q156 300 132 300H24Q0 300 0 276Z', 'g'))}</g>`,
    dimension(612, 150, 612, 540, '18 in', 1),
    dimension(300, 514, 300, 540, '3 in', -1),
    path('M300 514H362', 'g'),
    part('screwdriver', move(690, 182, path('M0 -4H92V4H0Z') + rect(92, -14, 96, 28, 10) + path('M106 -6h68M106 6h68', 'd'))),
    path('M466 182H676', 'g')
  ].join(''),
  parts: {
    template: { at: [334, 230], pin: [258, 230] },
    level: { at: [352, 86], pin: [276, 86] },
    screws: { at: [450, 274], pin: [576, 300] },
    bracket: { at: [498, 206], pin: [576, 226] },
    screwdriver: { at: [830, 170], pin: [830, 118] },
    clearance: { at: [300, 527], pin: [210, 500] }
  }
};

/* 8. What is in the box. */
drawings.box = {
  title: 'Everything in the box',
  width: 880,
  height: 640,
  svg: [
    part('unit', move(80, 74, unitHead() + unitCollar() + unitHousing(), 1.2)),
    part('sensor', move(330, 60, sensorFace(), 1.05)),
    part('hoses', hose('M552 70C640 40 760 60 780 120C800 190 640 200 580 160', 16), nut(536, 62, 22, 22), nut(566, 146, 24, 24), hose('M560 260C650 220 790 236 796 292C800 340 690 350 610 318', 16), nut(546, 250, 22, 22), rect(544, 270, 26, 7, 2, 'b'), nut(596, 306, 24, 24), rect(594, 326, 28, 7, 2, 'b')),
    part('bracket', rect(330, 270, 74, 116, 7), circle(367, 294, 6), circle(367, 356, 6), path('M344 312h46v20h-46z', 'l'), move(424, 300, rect(0, 0, 9, 40, 1) + rect(-4, -7, 17, 8, 2) + path('M0 10l9 4M0 20l9 4M0 30l9 4', 'd')), move(446, 300, rect(0, 0, 9, 40, 1) + rect(-4, -7, 17, 8, 2) + path('M0 10l9 4M0 20l9 4M0 30l9 4', 'd'))),
    part('power', rect(330, 440, 62, 74, 8), path('M346 440v-20M376 440v-20', 'l'), path('M392 480C450 480 430 550 380 550C330 550 340 590 420 590H446', 'l'), rect(446, 583, 24, 14, 4, 's')),
    part('connector', rect(560, 420, 30, 52, 3), ribs(560, 420, 30, 16, 5), ribs(560, 456, 30, 16, 5)),
    part('liners', rect(652, 416, 58, 58, 6, 's'), hatch(655, 419, 52, 52, 7), rect(728, 422, 46, 46, 6, 's')),
    part('wrench', move(600, 570, ringWrench(), 0.9, -80)),
    part('probe', rect(96, 556, 120, 20, 10, 's'), path('M112 566h14M186 566h14', 'd'), path('M216 566C250 566 254 600 286 600', 'l'))
  ].join(''),
  parts: {
    unit: { at: [82, 300], pin: [42, 330] },
    sensor: { at: [440, 80], pin: [492, 44] },
    hoses: { at: [782, 160], pin: [836, 190] },
    bracket: { at: [332, 330], pin: [282, 356] },
    power: { at: [390, 456], pin: [446, 436] },
    connector: { at: [560, 440], pin: [512, 420] },
    liners: { at: [772, 440], pin: [828, 430] },
    wrench: { at: [716, 574], pin: [786, 560] },
    probe: { at: [100, 562], pin: [48, 540] }
  }
};

/* 9. The app's home screen. */
drawings['app-home'] = {
  title: 'The home screen of the Tidewell app',
  width: 880,
  height: 640,
  svg: [
    rect(290, 16, 300, 608, 40),
    rect(302, 28, 276, 584, 30, 'd'),
    rect(400, 40, 80, 16, 8, 's'),
    text(328, 98, 'Kitchen', 'start', 24),
    part('settings', circle(546, 90, 13, 'l'), circle(546, 90, 4, 'l')),
    part(
      'filter',
      rect(322, 120, 236, 150, 10),
      text(340, 150, 'Main cartridge', 'start', 15),
      text(340, 206, '64%', 'start', 46),
      rect(340, 226, 200, 12, 6),
      rect(340, 226, 128, 12, 6, 'b'),
      text(340, 260, 'About 7 months left', 'start', 13)
    ),
    part(
      'use',
      rect(322, 284, 236, 128, 10),
      text(340, 312, 'This week', 'start', 15),
      ...[34, 48, 28, 56, 44, 66, 38].map((h, i) => rect(342 + i * 29, 396 - h, 20, h, 2, i === 5 ? 'b' : 's'))
    ),
    part('sensor', rect(322, 426, 236, 58, 10), circle(348, 455, 11, 'b'), text(370, 460, 'Tap Sensor connected', 'start', 14)),
    part('flush', rect(322, 498, 236, 46, 23, 'k'), `<text x="440" y="527" text-anchor="middle" font-size="16" class="ti">Start a flush</text>`),
    path('M322 562H558', 'd'),
    part('tabs', circle(362, 586, 8, 'l'), circle(440, 586, 8, 'l'), circle(518, 586, 8, 'l'))
  ].join(''),
  parts: {
    settings: { at: [560, 90], pin: [664, 76] },
    filter: { at: [558, 190], pin: [664, 190] },
    use: { at: [322, 348], pin: [216, 348] },
    sensor: { at: [558, 455], pin: [664, 440] },
    flush: { at: [322, 521], pin: [216, 521] },
    tabs: { at: [530, 586], pin: [664, 586] }
  }
};

/* 10. The pre-filter. */
drawings['change-pre-filter'] = {
  title: 'Changing the pre-filter',
  width: 880,
  height: 560,
  svg: [
    move(170, 300, path('M0 24Q0 0 24 0H296Q320 0 320 24V260H0Z') + round(0, 10, 320, 250) + text(170, 150, 'tidewell', 'middle', 34)),
    part('cup', rect(206, 218, 104, 84, 5), ribs(206, 222, 104, 22, 14), ellipse(258, 218, 52, 11, 's')),
    part('outlet', rect(376, 240, 70, 62, 4), ribs(376, 244, 70, 22, 9)),
    path('M258 202V182M258 98V84', 'g'),
    part(
      'pre-filter',
      rect(222, 104, 72, 76, 5),
      path('M226 118h64M226 132h64M226 146h64M226 160h64M236 108v68M248 108v68M260 108v68M272 108v68M284 108v68', 'h'),
      rect(216, 98, 84, 12, 4)
    ),
    part('cap', rect(200, 30, 116, 46, 7), ribs(200, 34, 116, 38, 15), rect(236, 14, 44, 18, 4)),
    arrow('M188 66C160 40 178 8 216 6', [188, 66], 128),
    // A used one next to a new one.
    part('old', rect(600, 160, 90, 110, 6, 's'), hatch(604, 176, 82, 90, 4), rect(592, 152, 106, 16, 5)),
    text(645, 300, 'Used'),
    part('new', rect(740, 160, 90, 110, 6), path('M744 184h82M744 204h82M744 224h82M744 244h82M762 170v98M785 170v98M808 170v98', 'h'), rect(732, 152, 106, 16, 5)),
    text(785, 300, 'New'),
    part('valve', move(640, 430, valve(false), 1.2))
  ].join(''),
  parts: {
    valve: { at: [694, 420], pin: [770, 400] },
    cap: { at: [314, 52], pin: [380, 44] },
    'pre-filter': { at: [298, 140], pin: [380, 132] },
    cup: { at: [208, 270], pin: [130, 250] },
    old: { at: [602, 220], pin: [552, 200] },
    new: { at: [786, 154], pin: [786, 100] }
  }
};

/* 11. The half-inch adapter. */
drawings.adapter = {
  title: 'Adding the 1/2-inch adapter',
  width: 880,
  height: 420,
  svg: [
    path('M40 20V400', 'l'),
    hatch(22, 20, 18, 380, 9),
    part('valve', move(170, 250, valve(false), 1.6)),
    part('tape', path('M154 152h46v28h-46z', 's'), path('M154 160h46M154 168h46M154 175h46', 'd')),
    path('M176 146V120', 'g'),
    part('adapter', move(320, 60, path('M0 70H92V104H0Z') + ribs(0, 72, 92, 30, 8) + path('M22 26H70V70H22Z') + ribs(22, 28, 48, 24, 8) + text(46, 134, 'TW-A12', 'middle', 17))),
    arrow('M300 140C250 150 220 130 196 100', [196, 100], -128),
    part('hose', hose('M640 130C740 130 700 330 820 330', 24), sideNut(596, 110, 44, 40), rect(588, 108, 9, 44, 3, 'b')),
    path('M430 130H580', 'g'),
    text(510, 112, '3/8 in end'),
    text(366, 40, '')
  ].join(''),
  parts: {
    valve: { at: [246, 260], pin: [320, 300] },
    tape: { at: [156, 164], pin: [96, 130] },
    adapter: { at: [410, 146], pin: [466, 170] },
    hose: { at: [722, 220], pin: [668, 250] }
  }
};

export { drawings };
export const drawingNames = Object.keys(drawings);
