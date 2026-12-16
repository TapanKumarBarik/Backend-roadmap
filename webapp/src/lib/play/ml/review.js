// The numbers behind the review lab: four ways to score the 111 held-out diabetes patients, judged by the error of their numbers and by how well their order finds the
// patients whose progression is high. Pure functions.
import { BMI, CUTS, PROGRESSION, RIDGE, TRAIN_MEAN } from './reviewData.js';

export const N = PROGRESSION.length;
export const SCORERS = ['average', 'bmi', 'ridge', 'shifted'];
export { CUTS };

/** The score of every patient, in the order of the list. */
export function scores(name) {
  if (name === 'average') return PROGRESSION.map(() => TRAIN_MEAN);
  if (name === 'bmi') return BMI.slice();
  if (name === 'ridge') return RIDGE.slice();
  return RIDGE.map((v) => v + 100);
}

/** The root mean squared error of the scores taken as predictions of the progression. */
export function rmse(score) {
  return Math.sqrt(score.reduce((a, v, i) => a + (v - PROGRESSION[i]) ** 2, 0) / score.length);
}

/** Patients from the highest score down; equal scores keep the order of the list. */
export function ranking(score) {
  return score.map((_, i) => i).sort((a, b) => score[b] - score[a] || a - b);
}

/** Which patients are high: progression above the cut. */
export const isHigh = (cut) => PROGRESSION.map((v) => v > cut);

/** The share of (high, not high) pairs that the scores put in the right order; a tie counts as half. */
export function pairShare(score, high) {
  let right = 0;
  let pairs = 0;
  for (let a = 0; a < N; a++) {
    if (!high[a]) continue;
    for (let b = 0; b < N; b++) {
      if (high[b]) continue;
      pairs++;
      right += score[a] > score[b] ? 1 : score[a] === score[b] ? 0.5 : 0;
    }
  }
  return pairs ? right / pairs : 0;
}

/** How many of the first k patients of the ranking are high. */
export function hitsAt(score, high, k) {
  return ranking(score).slice(0, k).filter((i) => high[i]).length;
}
