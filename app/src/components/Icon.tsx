/** Line icons copied from the design (24×24 viewBox, round caps). */
import { I18nManager } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type Shape =
  | { d: string; filled?: boolean }
  | { cx: number; cy: number; r: number; filled?: boolean }
  | { x: number; y: number; width: number; height: number; rx: number };

const ICONS = {
  // Decisions
  stay: [{ cx: 12, cy: 12, r: 9 }, { d: 'M8 12.5l2.8 2.8L16.2 9.6' }],
  careful: [{ d: 'M12 3.5L2.6 20h18.8z' }, { d: 'M12 10v4.6' }, { d: 'M12 17.4v.1' }],
  leave: [
    { d: 'M13 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h7' },
    { d: 'M10 12h11' },
    { d: 'M17.5 8.5L21 12l-3.5 3.5' },
  ],
  // Pollution types
  clean: [{ d: 'M5 19c0-8.3 5.7-14 14-14 0 8.3-5.7 14-14 14z' }, { d: 'M5 19l7.5-7.5' }],
  dust: [
    { cx: 5, cy: 6, r: 1.4, filled: true },
    { cx: 11, cy: 4.5, r: 1.4, filled: true },
    { cx: 17, cy: 7, r: 1.4, filled: true },
    { cx: 8, cy: 10.5, r: 1.4, filled: true },
    { cx: 14, cy: 11, r: 1.4, filled: true },
    { cx: 20, cy: 12, r: 1.2, filled: true },
    { d: 'M3 16h12.5a2.5 2.5 0 1 0-2.5-2.5' },
    { d: 'M3 20h8' },
  ],
  smoke: [
    { d: 'M7 21c-2-2-2-4 0-6s2-4 0-6-2-3 0-5' },
    { d: 'M12.5 21c-2-2-2-4 0-6s2-4 0-6-2-3 0-5' },
    { d: 'M18 21c-2-2-2-4 0-6s2-4 0-6' },
  ],
  smell: [
    { cx: 8, cy: 16.5, r: 3.5 },
    { cx: 16, cy: 11.5, r: 2.6 },
    { cx: 10.5, cy: 6, r: 1.8 },
    { cx: 17.5, cy: 4, r: 1 },
  ],
  stuffy: [
    { d: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z' },
    { d: 'M7.5 15c1.5-1.2 3 1.2 4.5 0s3 1.2 4.5 0' },
  ],
  // UI
  sparkle: [
    { d: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z' },
    { d: 'M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z' },
  ],
  flask: [
    { d: 'M9.5 3.5h5' },
    { d: 'M10.5 3.5v6L5 19a1 1 0 0 0 .9 1.5h12.2A1 1 0 0 0 19 19l-5.5-9.5v-6' },
    { d: 'M7.5 15h9' },
  ],
  arrowUp: [{ d: 'M12 19V5' }, { d: 'M6 11l6-6 6 6' }],
  arrowDown: [{ d: 'M12 5v14' }, { d: 'M6 13l6 6 6-6' }],
  sun: [
    { cx: 12, cy: 12, r: 4 },
    { d: 'M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4' },
  ],
  calendar: [{ x: 4, y: 5, width: 16, height: 15, rx: 2 }, { d: 'M4 10h16' }, { d: 'M8.5 3v4M15.5 3v4' }],
  document: [
    { d: 'M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z' },
    { d: 'M14 3v4h4' },
    { d: 'M9 12.5h6M9 16.5h6' },
  ],
  download: [{ d: 'M12 4v11' }, { d: 'M7 10.5l5 5 5-5' }, { d: 'M5 20h14' }],
  share: [
    { d: 'M12 15V3.5' },
    { d: 'M7.5 8L12 3.5 16.5 8' },
    { d: 'M8.5 11H6a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2.5' },
  ],
  refresh: [{ d: 'M19.5 12a7.5 7.5 0 0 1-13.4 4.6' }, { d: 'M4.5 12a7.5 7.5 0 0 1 13.4-4.6' }, { d: 'M18.5 3.5v4h-4' }, { d: 'M5.5 20.5v-4h4' }],
  check: [{ d: 'M5 12.5l4.5 4.5L19 7.5' }],
  clock: [{ cx: 12, cy: 12, r: 8.5 }, { d: 'M12 7.5V12l3 2' }],
  eye: [
    { d: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z' },
    { cx: 12, cy: 12, r: 3 },
  ],
  phone: [
    {
      d: 'M5 3.5h3.5l1.8 4.5-2.3 1.5a11 11 0 0 0 6.5 6.5l1.5-2.3 4.5 1.8V19a1.5 1.5 0 0 1-1.6 1.5C10.8 20 4 13.2 3.5 5.1A1.5 1.5 0 0 1 5 3.5z',
    },
  ],
  // Home header, "What to do" tile, tab bar
  device: [
    { d: 'M10 3h4a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z' },
    { cx: 12, cy: 9, r: 2.2 },
    { d: 'M9.5 15h5M10.5 17.5h3' },
  ],
  settings: [
    { d: 'M4 7h9' },
    { d: 'M17 7h3' },
    { cx: 15, cy: 7, r: 2 },
    { d: 'M4 17h3' },
    { d: 'M11 17h9' },
    { cx: 9, cy: 17, r: 2 },
  ],
  window: [
    { d: 'M5.5 3.5h13a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19V5a1.5 1.5 0 0 1 1.5-1.5z' },
    { d: 'M12 3.5v17M4 12h16' },
  ],
  inhaler: [
    { d: 'M9 3.5h5a1 1 0 0 1 1 1V13H8V4.5a1 1 0 0 1 1-1z' },
    { d: 'M6 13h12v4a3.5 3.5 0 0 1-3.5 3.5h-5A3.5 3.5 0 0 1 6 17z' },
  ],
  home: [{ d: 'M4 11l8-6.5 8 6.5v8.5a1 1 0 0 1-1 1h-4.5v-5.5h-5V20.5H5a1 1 0 0 1-1-1z' }],
  people: [
    { cx: 9, cy: 8.5, r: 3.2 },
    { d: 'M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5' },
    { d: 'M15.5 5.6a3 3 0 0 1 0 5.8' },
    { d: 'M17.5 14.8c1.8.6 3 2.2 3.4 4.7' },
  ],
  sos: [
    { d: 'M12 3.5a6 6 0 0 1 6 6v4l1.8 3H4.2L6 13.5v-4a6 6 0 0 1 6-6z' },
    { d: 'M10 19.5a2 2 0 0 0 4 0' },
    { d: 'M2.5 7.5a10 10 0 0 1 2.3-3.6' },
    { d: 'M21.5 7.5a10 10 0 0 0-2.3-3.6' },
  ],
  // Onboarding, forms, lists
  chevronBack: [{ d: 'M15 5l-7 7 7 7' }],
  chevronForward: [{ d: 'M9 5l7 7-7 7' }],
  globe: [
    { cx: 12, cy: 12, r: 8.5 },
    { d: 'M3.5 12h17' },
    { d: 'M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.3-3.5-8.5s1.1-6.1 3.5-8.5z' },
  ],
  mail: [{ x: 3, y: 5.5, width: 18, height: 13, rx: 2 }, { d: 'M3.5 7l8.5 6 8.5-6' }],
  lock: [{ x: 4.5, y: 10.5, width: 15, height: 10, rx: 2 }, { d: 'M8 10.5V7.5a4 4 0 0 1 8 0v3' }],
  bell: [{ d: 'M12 3.5a6 6 0 0 1 6 6v4l1.8 3H4.2L6 13.5v-4a6 6 0 0 1 6-6z' }, { d: 'M10 19.5a2 2 0 0 0 4 0' }],
  qr: [
    { x: 3.5, y: 3.5, width: 6.5, height: 6.5, rx: 1 },
    { x: 14, y: 3.5, width: 6.5, height: 6.5, rx: 1 },
    { x: 3.5, y: 14, width: 6.5, height: 6.5, rx: 1 },
    { d: 'M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 19h1.5M19 14h1.5' },
  ],
  close: [{ d: 'M6 6l12 12M18 6L6 18' }],
  nothing: [{ cx: 12, cy: 12, r: 9 }, { d: 'M8.5 12h7' }],
  unsure: [{ cx: 12, cy: 12, r: 9 }, { d: 'M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.3-2.4 3.6' }, { d: 'M12 17v.1' }],
  message: [{ d: 'M4 5.5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-4.5 3.5v-3.5H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z' }],
  plus: [{ d: 'M12 5v14M5 12h14' }],
  moon: [{ d: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z' }],
  signOut: [{ d: 'M10 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4' }, { d: 'M15 8l4 4-4 4' }, { d: 'M19 12H9.5' }],
  logo: [
    { d: 'M3 8.5c3-2.5 6 2.5 9 0s6-2.5 9 0' },
    { d: 'M3 13c3-2.5 6 2.5 9 0s6-2.5 9 0' },
    { d: 'M6 17.5c2-1.5 4 1.5 6 0s4-1.5 6 0' },
  ],
} satisfies Record<string, Shape[]>;

export type IconName = keyof typeof ICONS;

type Props = {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
  /** Mirror in right-to-left layouts (arrows and chevrons that point "forward" or "back"). */
  flipRTL?: boolean;
};

/** Decorative by default: put the meaning in nearby text or an accessibilityLabel. */
export function Icon({ name, size = 24, color, strokeWidth = 2, flipRTL = false }: Props) {
  return (
    <Svg
      style={flipRTL && I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {(ICONS[name] as Shape[]).map((s, i) =>
        'd' in s ? (
          <Path key={i} d={s.d} />
        ) : 'width' in s ? (
          <Rect key={i} x={s.x} y={s.y} width={s.width} height={s.height} rx={s.rx} />
        ) : (
          <Circle
            key={i}
            cx={s.cx}
            cy={s.cy}
            r={s.r}
            fill={s.filled ? color : 'none'}
            stroke={s.filled ? 'none' : color}
          />
        ),
      )}
    </Svg>
  );
}

/** The same icon as SVG markup, for HTML (the doctor report PDF). */
export function iconSvg(name: IconName, color: string, size = 14, strokeWidth = 2): string {
  const body = (ICONS[name] as Shape[])
    .map((s) =>
      'd' in s
        ? `<path d="${s.d}"/>`
        : 'width' in s
          ? `<rect x="${s.x}" y="${s.y}" width="${s.width}" height="${s.height}" rx="${s.rx}"/>`
          : `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="${s.filled ? color : 'none'}" stroke="${s.filled ? 'none' : color}"/>`,
    )
    .join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
