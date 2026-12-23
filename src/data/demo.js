import { content } from './content.js';
import { parseDelimited } from '../lib/parse.js';
import { analyse, guessMapping, splitHeader } from '../lib/margin.js';

const { headers, rows } = splitHeader(parseDelimited(content.fr.sample));
/** Marges de l'exemple : la scène 3D dresse ces valeurs, pas des barres décoratives. */
export const demoMargins = analyse(rows, guessMapping(headers, rows)).items.map((i) => i.margin);
