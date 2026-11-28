import Svg, { G, Path, Rect } from 'react-native-svg';

/** Logo de STABL: paraguas con signo de pesos (mismo dibujo que el ícono de la app). */
export function Logo({
  size = 96,
  withBackground = true,
}: {
  size?: number;
  withBackground?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024" accessibilityLabel="STABL">
      {withBackground ? <Rect width={1024} height={1024} rx={224} fill="#4FB3E8" /> : null}
      <Path
        d="M192 520 C192 330 340 200 512 200 C684 200 832 330 832 520 C790 488 742 488 700 520 C658 488 596 488 554 520 C534 506 490 506 470 520 C428 488 366 488 324 520 C282 488 234 488 192 520 Z"
        fill="#FFFFFF"
      />
      <Path
        d="M512 520 L512 760 C512 812 472 844 428 844 C384 844 352 812 352 776"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={44}
        strokeLinecap="round"
      />
      <G fill="none" stroke="#14232E" strokeWidth={30} strokeLinecap="round">
        <Path d="M556 300 C540 282 520 276 500 276 C470 276 448 294 448 320 C448 376 572 352 572 410 C572 438 548 456 516 456 C490 456 466 446 452 426" />
        <Path d="M510 250 L510 480" />
      </G>
    </Svg>
  );
}
