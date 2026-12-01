import { SRSCard, SRSGrade, CardState } from '../types';

/**
 * SuperMemo SM-2 Spaced Repetition Algorithm
 * Computes optimal review interval, repetitions, and ease factor
 */
export function calculateSM2(card: SRSCard, grade: SRSGrade): {
  interval: number;
  repetition: number;
  easeFactor: number;
  dueDate: string;
  state: CardState;
} {
  let { repetition, interval, easeFactor } = card;

  // Grade scale:
  // 1: Again (Incorrect / Complete blackout)
  // 3: Hard (Correct with significant effort)
  // 4: Good (Correct with normal hesitation)
  // 5: Easy (Perfect instant recall)

  if (grade < 3) {
    // Failed recall (lapse): reset repetitions & interval, preserve easeFactor
    repetition = 0;
    interval = 1;
  } else {
    // Successful recall
    if (repetition === 0) {
      interval = 1;
    } else if (repetition === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * easeFactor);
    }
    repetition += 1;

    // Update ease factor only on successful recall (grade >= 3):
    // EF' = EF + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))
    const delta = 0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02);
    easeFactor = Math.max(1.3, Math.min(3.0, easeFactor + delta));
  }

  // Determine card state
  let state: CardState = 'learning';
  if (repetition === 0) {
    state = 'learning';
  } else if (interval >= 21) {
    state = 'mastered';
  } else {
    state = 'review';
  }

  // Calculate next due date
  const now = new Date();
  const nextDue = new Date(now.getTime() + interval * 24 * 60 * 60 * 1000);

  return {
    interval,
    repetition,
    easeFactor: Number(easeFactor.toFixed(2)),
    dueDate: nextDue.toISOString(),
    state,
  };
}

/**
 * Filter cards currently due for review
 */
export function getDueCards(cards: SRSCard[], targetLevel?: string): SRSCard[] {
  const now = new Date();
  return cards
    .filter((card) => {
      if (targetLevel && card.level !== targetLevel) return false;
      const dueDate = new Date(card.dueDate);
      return dueDate <= now || card.state === 'new';
    })
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
}

/**
 * Filter new cards ready for initial learning
 */
export function getNewCards(cards: SRSCard[], targetLevel?: string): SRSCard[] {
  return cards.filter((c) => c.state === 'new' && (!targetLevel || c.level === targetLevel));
}

/**
 * Get distribution metrics across SRS states
 */
export function getSRSMetrics(cards: SRSCard[], targetLevel?: string) {
  const filtered = targetLevel ? cards.filter((c) => c.level === targetLevel) : cards;
  const now = new Date();

  const due = filtered.filter((c) => new Date(c.dueDate) <= now || c.state === 'new').length;
  const learning = filtered.filter((c) => c.state === 'learning').length;
  const review = filtered.filter((c) => c.state === 'review').length;
  const mastered = filtered.filter((c) => c.state === 'mastered').length;
  const total = filtered.length;

  const retentionRate = total > 0 ? Math.round(((mastered + review * 0.7) / total) * 100) : 0;

  return {
    total,
    due,
    learning,
    review,
    mastered,
    retentionRate,
  };
}
