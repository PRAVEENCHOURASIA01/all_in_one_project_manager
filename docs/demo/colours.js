export const valid = hex => /^#[0-9a-f]{6}$/i.test(hex);
const parts = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
const join = rgb => `#${rgb.map(n => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')).join('')}`;
export const blend = (from, to, part) => { const a = parts(from), b = parts(to); return join(a.map((n, i) => n + (b[i] - n) * part)); };

export function bright(hex) {
  const [r, g, b] = parts(hex).map(n => n / 255).map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
}
export function contrast(a, b) {
  const [high, low] = [bright(a), bright(b)].sort((x, y) => y - x);
  return (high + .05) / (low + .05);
}

export function toHsl(hex) {
  const [r, g, b] = parts(hex).map(n => n / 255), high = Math.max(r, g, b), low = Math.min(r, g, b), gap = high - low, light = (high + low) / 2;
  const hue = !gap ? 0 : high === r ? ((g - b) / gap + 6) % 6 : high === g ? (b - r) / gap + 2 : (r - g) / gap + 4;
  return { hue: Math.round(hue * 60), strength: Math.round(!gap ? 0 : gap / (1 - Math.abs(2 * light - 1)) * 100), light: Math.round(light * 100) };
}
export function fromHsl({ hue, strength, light }) {
  const l = light / 100, a = strength / 100 * Math.min(l, 1 - l), at = n => { const k = (n + hue / 30) % 12; return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; };
  return join([at(0), at(8), at(4)]);
}

const INK = { dark: '#f4f4f7', light: '#15161c' };
function until(colour, towards, fits) {
  for (let part = 0; part < 1; part += .04) { const next = blend(colour, towards, part); if (fits(next)) return next; }
  return towards;
}
export const isDark = colours => {
  const worst = ink => Math.min(...colours.map(colour => contrast(colour, ink))), sum = colours.reduce((all, colour) => all + bright(colour), 0) / colours.length;
  return colours.length === 1 ? worst('#ffffff') > worst('#000000') : sum < .22;
};

export function shade(colours) {
  const dark = isDark(colours), ink = dark ? INK.dark : INK.light;
  return { dark, shades: colours.map(colour => until(colour, dark ? '#000000' : '#ffffff', next => contrast(next, ink) >= 8)) };
}

export function paint({ dark, shades }, accents) {
  const ink = dark ? INK.dark : INK.light, away = dark ? '#ffffff' : '#000000';
  const raised = shades.flatMap(colour => dark ? [colour, blend(colour, '#ffffff', .13)] : [colour, blend(colour, '#ffffff', .6)]);
  const reads = (colour, much) => until(colour, away, next => raised.every(under => contrast(next, under) >= much));
  const accent = reads(accents.accent, dark ? 4.5 : 6), event = reads(accents.event, 4.5), base = shades[0];
  const wash = colour => { for (let part = dark ? .3 : .16; part > .03; part -= .02) { const tint = blend(dark ? blend(base, '#ffffff', .06) : blend(base, '#ffffff', .55), colour, part); if (contrast(tint, colour) >= 4.5 && contrast(tint, ink) >= 4.5) return tint; } return dark ? blend(base, '#ffffff', .04) : blend(base, '#ffffff', .7); };
  const at = n => shades[n % shades.length];
  return {
    'color-scheme': dark ? 'dark' : 'light',
    '--bg': base, '--s1': at(0), '--s2': at(1), '--s3': at(2), '--s4': at(3),
    '--text': ink, '--soft': reads(blend(ink, base, .32), 4.5),
    '--accent': accent, '--on-accent': contrast(accent, '#ffffff') >= 4.5 ? '#ffffff' : '#121214', '--liquid': blend(accent, '#ffffff', .3),
    '--tint': wash(accent), '--event': event, '--event-tint': wash(event),
    '--note': reads(accents.note, dark ? 3 : 1.6), '--file': reads(accents.file, 3),
    '--shadow': dark ? '0 0 0' : '30 32 44',
    '--glass': dark ? 'rgb(255 255 255 / .055)' : 'rgb(255 255 255 / .5)', '--glass-end': dark ? 'rgb(255 255 255 / .035)' : 'rgb(255 255 255 / .34)',
    '--tile': dark ? 'rgb(255 255 255 / .07)' : 'rgb(255 255 255 / .58)', '--up': dark ? 'rgb(255 255 255 / .13)' : 'rgb(255 255 255 / .94)',
    '--float': dark ? `${blend(base, '#ffffff', .11)}eb` : `${blend(base, '#ffffff', .7)}eb`,
    '--rim': dark ? 'rgb(255 255 255 / .2)' : 'rgb(255 255 255 / .95)', '--rim-low': dark ? 'rgb(255 255 255 / .06)' : 'rgb(255 255 255 / .45)',
    '--edge': dark ? 'rgb(255 255 255 / .11)' : 'rgb(30 32 44 / .15)', '--shine': dark ? 'rgb(255 255 255 / .85)' : 'rgb(255 255 255)',
    '--cut': dark ? 'rgb(255 255 255 / .05)' : 'rgb(30 32 44 / .05)',
  };
}
