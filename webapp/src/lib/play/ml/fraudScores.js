// The scores of the logistic regression of Track 03 module 06 on its 56,962 held-out credit-card transactions (Dal Pozzolo et al., ULB, via OpenML; split random_state 0,
// plain logistic regression on V1 to V28 and log(1 + Amount)). The scores are binned by their logit (log odds) in steps of 0.5 from -24, as counts: 56,863 legitimate and 99 fraud.
export const LOW = -24.0;
export const STEP = 0.5;
export const LEGIT = [0, 0, 0, 0, 0, 0, 0, 1, 0, 2, 6, 5, 8, 10, 14, 14, 25, 23, 28, 36, 48, 61, 94, 149, 228, 471, 1026, 2339, 4915, 7871, 9782, 10225, 8127, 5571, 3031, 1446, 723, 333, 157, 40, 18, 12, 4, 4, 2, 5, 2, 1, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
export const FRAUD = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 3, 4, 5, 0, 3, 2, 0, 0, 1, 1, 3, 2, 5, 3, 5, 4, 2, 3, 1, 5, 2, 4, 2, 4, 5, 1, 1, 3, 2, 0, 3, 2, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 3, 0, 1, 1, 2, 1, 0, 2, 1, 0, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
