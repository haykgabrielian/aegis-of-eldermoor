/**
 * Time Challenge: the realm's classic road under an attack that never stops. The player calls the first
 * wave; every later one comes by itself a few seconds after the one before it has marched out, for as long
 * as the citadel stands. The score is how long that is. The clock counts battle time, so pausing stops it
 * and the 2x button does not change the result.
 */

/** Seconds between the last enemy of one wave leaving the portal and the next wave. */
export const TRIAL_GAP = 3;
/** With this many enemies on the road the portal holds the rest back. Keeps an endless battle inside the drawing budget. */
export const TRIAL_MAX_FOES = 60;

export type Medal = 'gold' | 'silver' | 'bronze';
export const MEDALS: Medal[] = ['bronze', 'silver', 'gold'];

/**
 * Seconds to hold out for [bronze, silver, gold]. Set from four scripted runs on
 * each realm: silver is their average, bronze 60% of it, gold 25% past the best of them.
 */
export const TRIAL_TIMES: Record<string, [number, number, number]> = {
  greenvale: [195, 315, 450],
  orchard: [195, 315, 450],
  frostmere: [240, 405, 585],
  emberfall: [255, 420, 570],
  canyon: [180, 285, 390],
  graveyard: [180, 300, 405],
  sky: [180, 300, 450],
  ark: [210, 360, 480],
  storm: [240, 390, 510],
  volcano: [210, 360, 510],
  cave: [225, 390, 555],
  coast: [210, 345, 465],
  salt: [210, 360, 540],
  forest: [195, 330, 435],
  void: [210, 345, 450],
};

/** The best medal earned by holding out this long, if any. */
export function medalFor(id: string, seconds: number): Medal | null {
  return MEDALS[TRIAL_TIMES[id].filter((t) => seconds >= t).length - 1] ?? null;
}

/** The next medal to earn and the time it takes; null once gold is won. */
export function nextMedal(id: string, seconds: number): { medal: Medal; at: number } | null {
  const i = TRIAL_TIMES[id].findIndex((t) => seconds < t);
  return i < 0 ? null : { medal: MEDALS[i], at: TRIAL_TIMES[id][i] };
}

export const clockText = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
