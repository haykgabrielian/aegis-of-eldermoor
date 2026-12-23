/**
 * Time Challenge: the realm's classic road and its first ten waves, up to the Dread Warlord, against the
 * clock. (All twenty would take over half an hour, too long to want to try again.) The next wave may be
 * called while others are still on the road, which pays gold, and comes by itself when its countdown ends. The clock counts battle time,
 * so pausing stops it and the 2x button does not change the result.
 */

/** Waves in a run. */
export const TRIAL_WAVES = 10;
/** Most waves on the road at once. Also what keeps a rushed battle inside the drawing budget. */
export const TRIAL_MAX_WAVES = 3;

export type Medal = 'gold' | 'silver' | 'bronze';

/**
 * Time to beat for [gold, silver], in seconds. Any finish earns bronze. Set from scripted runs on each
 * realm: gold needs three waves out nearly all the time, silver about two. One at a time is bronze.
 */
export const TRIAL_TIMES: Record<string, [number, number]> = {
  greenvale: [480, 600],
  frostmere: [540, 750],
  emberfall: [510, 720],
  canyon: [570, 780],
  graveyard: [600, 840],
  sky: [600, 840],
  volcano: [570, 780],
  cave: [660, 1020],
  coast: [570, 750],
  void: [480, 630],
};

export function medalFor(id: string, seconds: number): Medal {
  const [gold, silver] = TRIAL_TIMES[id];
  return seconds <= gold ? 'gold' : seconds <= silver ? 'silver' : 'bronze';
}

/** The best medal still in reach at this point of a run, and its time limit (none for bronze). */
export function medalInReach(id: string, seconds: number): { medal: Medal; limit: number | null } {
  const medal = medalFor(id, seconds), [gold, silver] = TRIAL_TIMES[id];
  return { medal, limit: medal === 'gold' ? gold : medal === 'silver' ? silver : null };
}

/**
 * Seconds from one wave to the next when the player does not call it. A tenth of the silver time, so that
 * letting every wave come by itself finishes just outside silver: medals are for calling early.
 */
export const waveGap = (id: string) => Math.round(TRIAL_TIMES[id][1] / 10);

/** Gold for calling wave `w` (0-based) with `left` of the countdown's `gap` seconds still to run. */
export const rushBonus = (w: number, left: number, gap: number) => Math.round((20 + 2 * w) * Math.min(1, Math.max(0, left / gap)));

export const clockText = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
