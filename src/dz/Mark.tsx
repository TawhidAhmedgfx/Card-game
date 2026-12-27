import art from './art/dz-cover.webp'; import logo from './art/logo.webp'; import { getLang } from '../i18n'; import { T } from './words'; import { cx } from '../ui'; import { RATIO } from './logo-way';
export const cover = art; export const dzName = () => T[getLang()].title;
/** The logo of the game, everywhere. To change it: tools/dz/logo.py with another picture. size: how high the letters are, as the name in words was before. */
export const DzMark = ({ size = 56, className }: { size?: number; className?: string }) => <img src={logo} alt={dzName()} draggable={false} className={cx('inline-block shrink-0', className)} style={{ height: size * 2.2, width: size * 2.2 * RATIO, filter: 'drop-shadow(0 2px 6px rgb(0 0 0 / .55))' }} />;
