import type { PracticeQuestionRecord, PracticeSessionRecord } from './practiceHistory';

export type ErrorType =
  | 'single-chip'
  | 'stack-count'
  | 'loose-remainder'
  | 'cross-denomination'
  | 'arithmetic'
  | 'unclassified';

export type QuestionFeature =
  | '500000:plaque-remainder'
  | '100000:middle-stack-plus-loose'
  | '100000:big-stack-plus-loose'
  | '100000:loose-chips'
  | '25000:small-stack-plus-loose'
  | '5000:small-stack-plus-loose'
  | 'many-denominations'
  | 'high-chip-count';

const DENOMS = [500000, 100000, 25000, 5000] as const;

export function getQuestionFeatures(
  counts: Record<string, number>,
  enabledCount = DENOMS.filter((d) => (counts[String(d)] ?? 0) > 0).length,
): QuestionFeature[] {
  const features: QuestionFeature[] = [];
  const plaque = counts['500000'] ?? 0;
  const oneHundred = counts['100000'] ?? 0;
  const twentyFive = counts['25000'] ?? 0;
  const five = counts['5000'] ?? 0;

  if (plaque > 0 && plaque % 4 !== 0) features.push('500000:plaque-remainder');
  if (oneHundred >= 11 && oneHundred <= 19) features.push('100000:middle-stack-plus-loose');
  else if (oneHundred >= 21 && oneHundred % 10 !== 0) features.push('100000:big-stack-plus-loose');
  else if (oneHundred > 0 && oneHundred < 10) features.push('100000:loose-chips');
  if (twentyFive >= 5 && twentyFive % 4 !== 0) features.push('25000:small-stack-plus-loose');
  if (five >= 5 && five % 4 !== 0) features.push('5000:small-stack-plus-loose');
  if (enabledCount >= 3) features.push('many-denominations');
  const totalPieces = DENOMS.reduce((sum, denom) => sum + (counts[String(denom)] ?? 0), 0);
  if (totalPieces >= 45) features.push('high-chip-count');
  return features;
}

export function classifyError(
  question: PracticeQuestionRecord,
): { type: ErrorType; explanation: string; confidence: 'possible' | 'weak' } {
  const difference = Math.abs(Number(question.submittedAnswer) - Number(question.expectedAnswer));
  if (!Number.isFinite(difference) || difference === 0) {
    return { type: 'unclassified', explanation: '無法從答案差額判斷', confidence: 'weak' };
  }
  const entries = DENOMS.map((denom) => ({
    denom,
    count: question.counts?.[String(denom)] ?? 0,
    stackSize: denom === 500000 ? 4 : denom === 100000 ? 10 : 4,
  })).filter((item) => item.count > 0);

  if (entries.some((item) => difference === item.denom)) {
    return { type: 'single-chip', explanation: '差額等於一顆籌碼面額，可能是單顆漏算或多算', confidence: 'possible' };
  }
  if (entries.some((item) => difference === item.denom * item.stackSize ||
    (item.denom === 100000 && difference === item.denom * 20) ||
    (item.denom !== 100000 && difference === item.denom * 20))) {
    return { type: 'stack-count', explanation: '差額等於一疊籌碼的價值，可能與疊數計算有關', confidence: 'possible' };
  }
  const distinct = entries.filter((item) => item.count > 0).length;
  if (distinct >= 2) {
    return { type: 'cross-denomination', explanation: '多種面額同時出現，差額不像單一面額或整疊價值，可能與合計有關', confidence: 'weak' };
  }
  if (entries.some((item) => item.count % item.stackSize !== 0)) {
    return { type: 'loose-remainder', explanation: '題目含有未湊成完整小疊的籌碼，可能與零頭計算有關', confidence: 'weak' };
  }
  return { type: 'arithmetic', explanation: '差額未對應常見單顆或整疊價值，可能與總額運算有關', confidence: 'weak' };
}

export function getAdaptiveTargets(sessions: PracticeSessionRecord[]): QuestionFeature[] {
  const attempts = sessions.flatMap((session) => session.questions);
  const scores = new Map<QuestionFeature, number>();
  for (const question of attempts) {
    const features = question.features ?? getQuestionFeatures(question.counts ?? {});
    const weight = !question.correct ? 3 : question.responseMs >= 6000 ? 1 : 0;
    if (!weight) continue;
    for (const feature of features) scores.set(feature, (scores.get(feature) ?? 0) + weight);
  }
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([feature]) => feature);
}

export function buildAdaptiveQuestion(
  enabled: number[],
  maxCount: number,
  targets: QuestionFeature[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const denom of enabled) counts[String(denom)] = Math.floor(Math.random() * maxCount) + 1;
  if (!targets.length) return counts;

  const validTargets = targets.filter((target) => {
    if (target === 'many-denominations') return enabled.length >= 3;
    if (target === 'high-chip-count') return true;
    const denom = Number(target.split(':')[0]);
    return enabled.includes(denom);
  });
  if (!validTargets.length) return counts;
  const target = validTargets[Math.floor(Math.random() * validTargets.length)];
  const setCount = (denom: number, predicate: (n: number) => boolean, fallback: number) => {
    const candidates = Array.from({ length: maxCount }, (_, index) => index + 1).filter(predicate);
    counts[String(denom)] = candidates.length
      ? candidates[Math.floor(Math.random() * candidates.length)]
      : Math.min(maxCount, fallback);
  };

  switch (target) {
    case '500000:plaque-remainder':
      if (enabled.includes(500000)) setCount(500000, (n) => n % 4 !== 0, 3);
      break;
    case '100000:middle-stack-plus-loose':
      if (enabled.includes(100000)) setCount(100000, (n) => n >= 11 && n % 10 !== 0, 13);
      break;
    case '100000:big-stack-plus-loose':
      if (enabled.includes(100000)) setCount(100000, (n) => n >= 21 && n % 10 !== 0, 23);
      break;
    case '100000:loose-chips':
      if (enabled.includes(100000)) setCount(100000, (n) => n >= 1 && n < 10, 6);
      break;
    case '25000:small-stack-plus-loose':
      if (enabled.includes(25000)) setCount(25000, (n) => n >= 5 && n % 4 !== 0, 7);
      break;
    case '5000:small-stack-plus-loose':
      if (enabled.includes(5000)) setCount(5000, (n) => n >= 5 && n % 4 !== 0, 7);
      break;
    case 'many-denominations':
      // The existing generator already includes every selected denomination.
      break;
    case 'high-chip-count':
      for (const denom of enabled) counts[String(denom)] = Math.max(1, Math.ceil(maxCount * 0.7));
      break;
  }
  return counts;
}

export function summarizeErrorPatterns(sessions: PracticeSessionRecord[]) {
  const wrong = sessions.flatMap((session) => session.questions).filter((question) => !question.correct);
  const labels: Record<ErrorType, string> = {
    'single-chip': '單顆籌碼漏算／多算',
    'stack-count': '整疊籌碼數量錯誤',
    'loose-remainder': '零頭籌碼計算疑慮',
    'cross-denomination': '多面額加總疑慮',
    arithmetic: '總額運算疑慮',
    unclassified: '目前無法分類',
  };
  const totals = new Map<ErrorType, number>();
  for (const question of wrong) {
    const type = question.errorType ?? classifyError(question).type;
    totals.set(type, (totals.get(type) ?? 0) + 1);
  }
  return [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([type, count]) => ({
    type, label: labels[type], count,
  }));
}

export function summarizeErrorContexts(sessions: PracticeSessionRecord[]) {
  const wrong = sessions.flatMap((session) => session.questions).filter((question) => !question.correct);
  const labels: Record<QuestionFeature, string> = {
    '500000:plaque-remainder': '500K 片狀籌碼有零頭',
    '100000:middle-stack-plus-loose': '100K 中疊加零頭',
    '100000:big-stack-plus-loose': '100K 大疊加零頭',
    '100000:loose-chips': '100K 零散籌碼',
    '25000:small-stack-plus-loose': '25K 小疊加零頭',
    '5000:small-stack-plus-loose': '5K 小疊加零頭',
    'many-denominations': '三種以上面額混合',
    'high-chip-count': '籌碼總顆數偏多',
  };
  const totals = new Map<QuestionFeature, number>();
  for (const question of wrong) {
    const features = question.features ?? getQuestionFeatures(question.counts ?? {});
    for (const feature of features) totals.set(feature, (totals.get(feature) ?? 0) + 1);
  }
  return [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([feature, count]) => ({
    feature, label: labels[feature], count,
  }));
}
