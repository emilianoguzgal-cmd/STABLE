import Svg, { G, Path, Rect } from 'react-native-svg';

import { brand } from '@/theme/colors';

const SIDE =
  'M401 146C283 148 178 236 155.2 341C152.8 351.4 160.6 356.8 168.2 350C183 336.5 200 326.5 215 323C245 316 270 324 291 338C299 343.5 298.7 343.5 298 336C294 264 329 208 371 174.5C380 167 392 160 403 155L410 146Z';
const PANEL =
  'M403 156C352 200 319 268 310.3 336C309.5 342.5 310 341.6 313.5 338.4C333 321 362 311 387 313Q401 314 401 328L440 328Q440 314 454 313C479 311 508 321 527.5 338.4C531 341.6 531.5 342.5 530.7 336C522 268 489 200 438 156Z';
const SIGN =
  'M440 345.7C480 350 516 372 520.2 399C524.7 425 489.2 435 476 411.5C468.5 398 457 388 440 384L401 383.4C373 388 356.6 407.5 360.9 424.1C364 436 380 448 401 456.3L440 467.2C502.8 484.3 535.3 514 535.3 553.2C535.3 591 498.6 627 451 635.2C436 638 416 638.5 396.9 637.1C348 632.3 310.7 603.7 301.6 563.9C294.5 532.8 340 524.5 350.1 555C356 573 376 589 401 596L440 597C447 596 465 589 472.6 581.4C494.9 559 483 533 440 515.4L401 504C373 497.5 347 485.5 332.7 473.2C277.5 427 316 352.6 398.2 345.9C412 344.6 428 344.6 440 345.7Z';

/** Logo de STABL: paraguas con signo de pesos, trazado del original (docs/design/logo). */
export function Logo({
  size = 96,
  withBackground = true,
  color = '#FFFFFF',
}: {
  size?: number;
  withBackground?: boolean;
  color?: string;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={withBackground ? '10.5 -18.6 820 820' : '110.5 81.4 620 620'}
      accessibilityLabel="STABL"
    >
      {withBackground ? (
        <Rect x={10.5} y={-18.6} width={820} height={820} rx={184} fill={brand.celeste} />
      ) : null}
      <G fill={color}>
        <Path d={SIDE} />
        <Path d={SIDE} transform="matrix(-1 0 0 1 841 0)" />
        <Path d={PANEL} />
        <Rect x={401} y={99} width={39} height={584.7} rx={19.5} />
        <Path d={SIGN} />
      </G>
    </Svg>
  );
}
