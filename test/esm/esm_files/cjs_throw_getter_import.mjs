import def, { good } from './cjs_throw_getter.cjs';
import * as ns from './cjs_throw_getter.cjs';

export const goodNamed = good;
export const goodDefault = def.good;
export const hasBomb = Object.prototype.hasOwnProperty.call(def, 'bomb');
export const bombExported = 'bomb' in ns;
