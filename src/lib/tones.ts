/** Default avatar colours stay inside the brand: cobalt, soft blue and neutrals.
 *  The stored value is still the original "hue" number, so no data changes. */
export const HUES = [265, 330, 200, 150, 30, 0];
const TONES: Record<number, string> = { 265: '#245bdb', 330: '#5a8fe8', 200: '#17398c', 150: '#4b5563', 30: '#27282c', 0: '#8a8d94' };
export const tone = (hue: number) => TONES[hue] ?? TONES[265];
