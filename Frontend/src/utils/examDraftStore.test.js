import { describe, expect, test } from 'vitest';
import {
  clearExamDraft,
  computeBackoffMs,
  computeReconnectJitterMs,
  loadExamDraft,
  saveExamDraft,
} from './examDraftStore';

describe('examDraftStore', () => {
  test('persists, reloads, and clears drafts cleanly via fallback/IndexedDB', async () => {
    await saveExamDraft(42, {
      answers: {
        1: { selectedOption: 'B', textAnswer: '', isFlagged: true, updatedAt: '2026-01-01T00:00:00.000Z' },
      },
      dirtyQuestionIds: [1],
      pendingBlurEvents: [{ eventType: 'TAB_HIDDEN', at: '2026-01-01T00:00:05.000Z' }],
    });

    const loaded = await loadExamDraft(42);
    expect(loaded.answers[1].selectedOption).toBe('B');
    expect(loaded.dirtyQuestionIds).toEqual([1]);
    expect(loaded.pendingBlurEvents).toHaveLength(1);

    await clearExamDraft(42);
    const cleared = await loadExamDraft(42);
    expect(cleared.dirtyQuestionIds).toEqual([]);
    expect(Object.keys(cleared.answers)).toHaveLength(0);
  });

  test('computes bounded jitter and exponential backoff', () => {
    expect(computeReconnectJitterMs(4000, () => 0)).toBe(0);
    expect(computeReconnectJitterMs(4000, () => 0.5)).toBe(2000);
    expect(computeBackoffMs(1, 2000, 30000, () => 0.5)).toBe(2000);
    expect(computeBackoffMs(3, 2000, 30000, () => 0.5)).toBe(8000);
    expect(computeBackoffMs(10, 2000, 30000, () => 1)).toBe(30000);
  });
});
