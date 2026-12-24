import type { Medal } from '../config/timeTrial';
import { I } from './svg';

const MEDAL: Record<Medal, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
/** A medal is always named as well as coloured. */
export const medalTag = (m: Medal, label = MEDAL[m]) => `<span class="medal m-${m}">${I.medal}${label}</span>`;
