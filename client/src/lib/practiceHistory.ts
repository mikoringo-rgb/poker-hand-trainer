export type PracticeModule = 'dealer-skills' | 'hand-strength' | (string & {});

export type PracticeQuestionRecord = {
  counts?: Record<string, number>;
  prompt?: string;
  expectedAnswer: number | string;
  submittedAnswer: number | string;
  correct: boolean;
  responseMs: number;
  metadata?: Record<string, unknown>;
  features?: string[];
  errorType?: 'single-chip' | 'stack-count' | 'loose-remainder' | 'cross-denomination' | 'arithmetic' | 'unclassified';
  errorExplanation?: string;
};

export type PracticeSessionRecord = {
  id: string;
  module: PracticeModule;
  mode?: string;
  completedAt: number;
  durationMs: number;
  questionCount: number;
  correctCount: number;
  questions: PracticeQuestionRecord[];
  settings?: Record<string, unknown>;
};

const STORAGE_KEY = 'poker-trainer.practice-history.v1';
export const MAX_PRACTICE_SESSIONS = 10;

export function readPracticeHistory(): PracticeSessionRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is PracticeSessionRecord =>
        !!item && typeof item.id === 'string' && typeof item.module === 'string' &&
        Array.isArray(item.questions) && typeof item.completedAt === 'number'
      )
      .sort((a, b) => b.completedAt - a.completedAt)
      .slice(0, MAX_PRACTICE_SESSIONS);
  } catch {
    return [];
  }
}

export function savePracticeSession(session: PracticeSessionRecord): PracticeSessionRecord[] {
  if (typeof window === 'undefined') return [];
  const next = [
    session,
    ...readPracticeHistory().filter((item) => item.id !== session.id),
  ].sort((a, b) => b.completedAt - a.completedAt).slice(0, MAX_PRACTICE_SESSIONS);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage may be unavailable or full; the current practice session still works.
  }
  return next;
}

export function getModuleHistory(module: PracticeModule): PracticeSessionRecord[] {
  return readPracticeHistory().filter((session) => session.module === module);
}
