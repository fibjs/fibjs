// Static ESM import of the builtin console module. Its enumerable width/height
// getters throw ENOTTY when stdout/stderr is not a terminal; the import must
// still work and expose the normal properties.
import cons, { log } from 'console';

export const hasLog = typeof cons.log === 'function';
export const hasNamedLog = typeof log === 'function';
