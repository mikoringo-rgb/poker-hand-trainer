import { useEffect, useMemo, useState } from 'react';
import ChipScene from '../components/ChipScene';
import { useLocation } from 'wouter';
import { ChevronDown, ChevronLeft, Clock3, Menu, RotateCcw, Trophy, BarChart3, Calculator } from 'lucide-react';
import { readPracticeHistory, savePracticeSession, type PracticeQuestionRecord, type PracticeSessionRecord } from '../lib/practiceHistory';
import { buildAdaptiveQuestion, classifyError, getAdaptiveTargets, getQuestionFeatures, summarizeErrorPatterns, summarizeErrorContexts } from '../lib/practiceAnalysis';

type Denomination = 500000 | 100000 | 25000 | 5000;
type DenominationConfig = { value: Denomination; label: string; color: string; stackSize: number; kind: 'plaque' | 'chip' };

const DENOMINATIONS: DenominationConfig[] = [
  { value: 500000, label: '500K', color: 'plaque', stackSize: 4, kind: 'plaque' },
  { value: 100000, label: '100K', color: 'gold', stackSize: 10, kind: 'chip' },
  { value: 25000, label: '25K', color: 'wine', stackSize: 4, kind: 'chip' },
  { value: 5000, label: '5K', color: 'blue', stackSize: 4, kind: 'chip' },
];

type Question = { counts: Record<Denomination, number>; total: number };
const formatMoney = (value: number) => value.toLocaleString('en-US');

function calculateTotal(counts: Partial<Record<Denomination, number>>, enabled: Denomination[]): number {
  // Calculate from the same denomination counts passed to the 3D renderer.
  // Do not maintain a separate running total that could drift from the display.
  return enabled.reduce((sum, denomination) => {
    const count = counts[denomination] ?? 0;
    return sum + denomination * count;
  }, 0);
}

function makeQuestion(enabled: Denomination[], maxCount: number): Question {
  const counts = {} as Record<Denomination, number>;
  enabled.forEach((denom) => {
    // Keep the count unrestricted so the exercise includes full stacks,
    // small stacks, and loose remainder plaques/chips.
    counts[denom] = Math.floor(Math.random() * maxCount) + 1;
  });
  return { counts, total: calculateTotal(counts, enabled) };
}


export default function DealerSkills() {
  const [, navigate] = useLocation();
  const [enabled, setEnabled] = useState<Denomination[]>([500000, 100000, 25000, 5000]);
  const [maxCount, setMaxCount] = useState(20);
  const [question, setQuestion] = useState<Question>(() => makeQuestion([500000, 100000, 25000, 5000], 20));
  const [answer, setAnswer] = useState('');
  const [answered, setAnswered] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [totalResponseMs, setTotalResponseMs] = useState(0);
  const [questionStartedAt, setQuestionStartedAt] = useState<number | null>(null);
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [feedback, setFeedback] = useState<'correct' | 'incorrect' | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sessionComplete, setSessionComplete] = useState(false);
  const [questionRecords, setQuestionRecords] = useState<PracticeQuestionRecord[]>([]);
  const [historyRecords, setHistoryRecords] = useState<PracticeSessionRecord[]>(() => readPracticeHistory());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [practiceMode, setPracticeMode] = useState<'random' | 'adaptive'>('random');
  const adaptiveTargets = getAdaptiveTargets(historyRecords);
  const availableAdaptiveTargets = adaptiveTargets.filter((target) => {
    if (target === 'many-denominations') return enabled.length >= 3;
    if (target === 'high-chip-count') return true;
    return enabled.includes(Number(target.split(':')[0]) as Denomination);
  });
  const createNextQuestion = (denoms = enabled, limit = maxCount) => {
    if (practiceMode !== 'adaptive' || availableAdaptiveTargets.length === 0) return makeQuestion(denoms, limit);
    const counts = buildAdaptiveQuestion(denoms, limit, availableAdaptiveTargets);
    return { counts: counts as Record<Denomination, number>, total: calculateTotal(counts as Partial<Record<Denomination, number>>, denoms) };
  };

  useEffect(() => {
    if (sessionStartedAt === null) return;
    const timer = window.setInterval(() => setElapsedSeconds(Math.floor((Date.now() - sessionStartedAt) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [sessionStartedAt]);

  const accuracy = answered ? Math.round((correct / answered) * 100) : 0;
  const averageSeconds = answered ? (totalResponseMs / answered / 1000).toFixed(1) : '—';
  const elapsedLabel = useMemo(() => `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(elapsedSeconds % 60).padStart(2, '0')}`, [elapsedSeconds]);

  const toggleDenomination = (value: Denomination) => {
    const next = enabled.includes(value) ? enabled.filter((item) => item !== value) : [...enabled, value];
    setEnabled(next);
    setQuestion(createNextQuestion(next, maxCount));
    setAnswer('');
    setFeedback(null);
    setQuestionStartedAt(null);
  };

  const startQuestion = () => {
    if (sessionStartedAt === null) setSessionStartedAt(Date.now());
    if (questionStartedAt === null) setQuestionStartedAt(Date.now());
  };

  const submitAnswer = () => {
    if (!answer.trim() || enabled.length === 0 || sessionComplete) return;
    const now = Date.now();
    if (sessionStartedAt === null) setSessionStartedAt(now);
    const started = questionStartedAt ?? now;
    const expectedTotal = calculateTotal(question.counts, enabled);
    const isCorrect = Number(answer.replace(/,/g, '')) === expectedTotal;
    const responseMs = now - started;
    const recordedCounts = Object.fromEntries(enabled.map((denom) => [String(denom), question.counts[denom] ?? 0]));
    const baseAttempt: PracticeQuestionRecord = {
      counts: recordedCounts,
      expectedAnswer: expectedTotal,
      submittedAnswer: Number(answer.replace(/,/g, '')),
      correct: isCorrect,
      responseMs,
      features: getQuestionFeatures(recordedCounts, enabled.length),
    };
    const diagnosis = isCorrect ? null : classifyError(baseAttempt);
    const attempt: PracticeQuestionRecord = diagnosis
      ? { ...baseAttempt, errorType: diagnosis.type, errorExplanation: diagnosis.explanation }
      : baseAttempt;
    const nextRecords = [...questionRecords, attempt];
    setQuestionRecords(nextRecords);
    setAnswered((value) => value + 1);
    if (isCorrect) setCorrect((value) => value + 1);
    setTotalResponseMs((value) => value + responseMs);
    setFeedback(isCorrect ? 'correct' : 'incorrect');
    setQuestionStartedAt(null);
    if (answered + 1 >= 20) {
      setSessionComplete(true);
      const sessionStart = sessionStartedAt ?? started;
      const session: PracticeSessionRecord = {
        id: `dealer-skills-${now}-${Math.random().toString(36).slice(2, 8)}`,
        module: 'dealer-skills',
        mode: 'chip-counting',
        completedAt: now,
        durationMs: now - sessionStart,
        questionCount: nextRecords.length,
        correctCount: nextRecords.filter((item) => item.correct).length,
        questions: nextRecords,
        settings: { denominations: enabled, maxCount },
      };
      setHistoryRecords(savePracticeSession(session));
    }
  };

  const nextQuestion = () => {
    if (enabled.length === 0) return;
    setQuestion(createNextQuestion(enabled, maxCount));
    setAnswer('');
    setFeedback(null);
    setQuestionStartedAt(null);
  };

  const restart = () => {
    setQuestion(makeQuestion(enabled, maxCount));
    setAnswer('');
    setAnswered(0);
    setCorrect(0);
    setTotalResponseMs(0);
    setQuestionRecords([]);
    setQuestionStartedAt(null);
    setSessionStartedAt(null);
    setElapsedSeconds(0);
    setFeedback(null);
    setSessionComplete(false);
  };

  return (
    <main className="dealer-shell">
      <header className="dealer-header">
        <button className="dealer-icon-button" onClick={() => navigate('/')} aria-label="返回首頁"><ChevronLeft size={21} /></button>
        <div className="dealer-brand"><span className="dealer-brand-mark">D</span><div><strong>DEALER SKILLS</strong><small>荷官技能訓練</small></div></div>
        <div className="dealer-menu-wrap">
          <button className="dealer-icon-button" onClick={() => setMenuOpen((value) => !value)} aria-label="開啟導覽選單"><Menu size={21} /></button>
          {menuOpen && <div className="dealer-menu"><button onClick={() => { setMenuOpen(false); navigate('/'); }}>訓練首頁</button><button onClick={() => { setMenuOpen(false); navigate('/'); }}>牌力判斷練習</button><button className="active">點碼練習</button><button onClick={() => { setMenuOpen(false); navigate('/pot-practice'); }}>Pot 計算練習</button><button onClick={() => { setHistoryOpen((value) => !value); setMenuOpen(false); }}>練習分析紀錄</button></div>}
        </div>
      </header>

      <div className="dealer-content">
        <section className="dealer-intro">
          <div><p className="dealer-eyebrow">PRACTICE MODULE 01</p><h1>點碼練習</h1><p>看清籌碼配置，快速且準確地完成點算。</p></div>
          <span className="dealer-level">DEALER TRAINING</span>
        </section>

        {historyOpen && <PracticeHistoryPanel records={historyRecords} onClose={() => setHistoryOpen(false)} />}
        <button className="dealer-pot-entry" onClick={() => navigate('/pot-practice')}><Calculator size={18}/><span><strong>Pot 計算練習</strong><small>倍數心算、混合加總與 Pot Raise</small></span><ChevronLeft size={18}/></button>
        <section className="dealer-mode-switch" aria-label="出題模式">
          <div><strong>出題模式</strong><span>{practiceMode === 'adaptive' ? '依照最近練習中的疑似弱點增加題目' : '維持原本隨機出題'}</span></div>
          <div className="dealer-mode-buttons">
            <button className={practiceMode === 'random' ? 'active' : ''} onClick={() => { setPracticeMode('random'); setQuestion(makeQuestion(enabled, maxCount)); setAnswer(''); setFeedback(null); setQuestionStartedAt(null); }}>隨機練習</button>
            <button className={practiceMode === 'adaptive' ? 'active' : ''} disabled={availableAdaptiveTargets.length === 0} onClick={() => { setPracticeMode('adaptive'); const counts = buildAdaptiveQuestion(enabled, maxCount, availableAdaptiveTargets); setQuestion({ counts: counts as Record<Denomination, number>, total: calculateTotal(counts as Partial<Record<Denomination, number>>, enabled) }); setAnswer(''); setFeedback(null); setQuestionStartedAt(null); }}>弱點加強</button>
          </div>
          {availableAdaptiveTargets.length === 0 && <small>完成練習並累積至少 2 次相同配置特徵的錯誤後，即可啟用弱點加強。</small>}
        </section>
        <section className="dealer-stats" aria-label="本次練習統計">
          <div><Clock3 size={16} /><span>練習時間</span><strong>{elapsedLabel}</strong></div>
          <div><Trophy size={16} /><span>正確率</span><strong>{accuracy}%</strong></div>
          <div><span className="dealer-stat-symbol">秒</span><span>平均作答</span><strong>{averageSeconds}{averageSeconds === '—' ? '' : 's'}</strong></div>
          <div><span className="dealer-stat-symbol">題</span><span>已作答</span><strong>{answered} / 20</strong></div>
        </section>

        <details className="dealer-settings">
          <summary className="dealer-settings-summary"><span><span className="dealer-step">01</span><strong>練習設定</strong></span><span>調整面額與顆數 <ChevronDown size={16} /></span></summary>
          <div className="dealer-setting-grid">
            <div><label className="dealer-setting-label">使用面額</label><div className="dealer-denom-options">
              {DENOMINATIONS.map((item) => <label className={`dealer-check ${enabled.includes(item.value) ? 'selected' : ''}`} key={item.value}><input type="checkbox" checked={enabled.includes(item.value)} onChange={() => toggleDenomination(item.value)} /><span className={`dealer-mini-chip dealer-mini-${item.color}`}>{item.label}</span><strong>{item.label}</strong></label>)}
            </div></div>
            <div><label className="dealer-setting-label" htmlFor="chip-limit">每種面額約有幾顆</label><div className="dealer-select-wrap"><select id="chip-limit" value={maxCount} onChange={(event) => { const next = Number(event.target.value); setMaxCount(next); setQuestion(createNextQuestion(enabled, next)); setAnswer(''); setFeedback(null); setQuestionStartedAt(null); }}><option value={20}>20 顆以下</option><option value={50}>50 顆以下</option><option value={80}>80 顆以下</option></select><ChevronDown size={17} /></div></div>
          </div>
        </details>

        <section className="dealer-practice">
          <div className="dealer-section-heading"><div><span className="dealer-step">02</span><h2>計算籌碼總額</h2></div><span>請輸入總金額</span></div>
          <div className="dealer-table dealer-table-felt">
            {enabled.length ? <ChipScene enabled={enabled} counts={question.counts} /> : <div className="dealer-empty">請至少選擇一種面額</div>}
          </div>
          <div className="dealer-answer">
            <label htmlFor="dealer-answer">籌碼總額</label>
            <div className="dealer-answer-row"><span className="dealer-currency">$</span><input id="dealer-answer" inputMode="numeric" type="text" placeholder="輸入總金額" value={answer} onFocus={startQuestion} onChange={(event) => { setAnswer(event.target.value.replace(/[^0-9,]/g, '')); startQuestion(); }} onKeyDown={(event) => { if (event.key === 'Enter') feedback ? nextQuestion() : submitAnswer(); }} disabled={!!feedback || sessionComplete} /><button onClick={feedback ? nextQuestion : submitAnswer} disabled={!answer.trim() || enabled.length === 0 || sessionComplete}>{feedback ? '下一題' : '確認答案'}</button></div>
            {feedback && <div className={`dealer-feedback ${feedback}`}>{feedback === 'correct' ? '回答正確' : `答案不正確，正確金額為 $${formatMoney(calculateTotal(question.counts, enabled))}`}</div>}
            {!feedback && <p className="dealer-hint">確認金額後送出答案。每次練習共 20 題。</p>}
          </div>
        </section>

        {sessionComplete && <>
          <section className="dealer-complete"><div><strong>本次練習完成</strong><span>正確 {correct} / 20 題 · 正確率 {accuracy}% · 平均 {averageSeconds} 秒</span></div><button onClick={restart}><RotateCcw size={16} />重新開始</button></section>
          <DealerSessionAnalysis records={questionRecords} />
        </>}
      </div>
    </main>
  );
}


function DealerSessionAnalysis({ records }: { records: PracticeQuestionRecord[] }) {
  const correct = records.filter((item) => item.correct).length;
  const avg = records.length ? (records.reduce((sum, item) => sum + item.responseMs, 0) / records.length / 1000).toFixed(1) : '—';
  const denominations = [
    { key: '500000', label: '500K' },
    { key: '100000', label: '100K' },
    { key: '25000', label: '25K' },
    { key: '5000', label: '5K' },
  ];
  const bands = [
    { label: '1–4 顆', min: 1, max: 4 },
    { label: '5–9 顆', min: 5, max: 9 },
    { label: '10–19 顆', min: 10, max: 19 },
    { label: '20 顆以上', min: 20, max: Infinity },
  ];
  const statsFor = (items: PracticeQuestionRecord[]) => ({
    count: items.length,
    wrong: items.filter((item) => !item.correct).length,
    accuracy: items.length ? Math.round(items.filter((item) => item.correct).length / items.length * 100) : 0,
    average: items.length ? items.reduce((sum, item) => sum + item.responseMs, 0) / items.length / 1000 : 0,
  });
  const bandRows = denominations.map((denom) => ({
    ...denom,
    bands: bands.map((band) => ({
      ...band,
      ...statsFor(records.filter((item) => {
        const count = item.counts?.[denom.key] ?? 0;
        return count >= band.min && count <= band.max;
      })),
    })),
  }));
  const totalChipStats = bands.map((band) => ({
    ...band,
    ...statsFor(records.filter((item) => {
      const total = Object.values(item.counts ?? {}).reduce((sum, value) => sum + value, 0);
      return total >= band.min && total <= band.max;
    })),
  }));
  const wrongQuestions = records.map((item, index) => ({ ...item, number: index + 1 }))
    .filter((item) => !item.correct);
  const slowQuestions = records.map((item, index) => ({ ...item, number: index + 1 }))
    .sort((a, b) => b.responseMs - a.responseMs).slice(0, 3);
  const formatCounts = (counts?: Record<string, number>) => denominations
    .map((d) => ({ label: d.label, count: counts?.[d.key] ?? 0 }))
    .filter((d) => d.count > 0)
    .map((d) => `${d.label}×${d.count}`).join(' · ');
  const formatAnswer = (value: number | string) => Number(value).toLocaleString('en-US');
  return (
    <section className="dealer-analysis-card">
      <div className="dealer-analysis-title"><BarChart3 size={19} /><div><strong>本次練習分析</strong><span>依照本次完成的 {records.length} 題統計</span></div></div>
      <div className="dealer-analysis-metrics">
        <div><strong>{records.length ? Math.round(correct / records.length * 100) : 0}%</strong><span>正確率</span></div>
        <div><strong>{avg}s</strong><span>平均作答</span></div>
        <div><strong>{records.length - correct}</strong><span>錯誤題數</span></div>
      </div>

      <div className="dealer-analysis-subtitle">疑似錯誤類型</div>
      {summarizeErrorPatterns([{ id: 'current', module: 'dealer-skills', completedAt: Date.now(), durationMs: 0, questionCount: records.length, correctCount: correct, questions: records }]).length
        ? summarizeErrorPatterns([{ id: 'current', module: 'dealer-skills', completedAt: Date.now(), durationMs: 0, questionCount: records.length, correctCount: correct, questions: records }]).map((item) => <div className="dealer-analysis-row" key={item.type}><strong>{item.label}</strong><span>疑似 {item.count} 題</span></div>)
        : <p className="dealer-analysis-note">本次沒有可分類的錯題。</p>}
      <p className="dealer-analysis-note">分類依答案差額推測，並非實際心算步驟的直接紀錄。</p>
      <div className="dealer-analysis-subtitle">容易出錯的籌碼配置</div>
      {summarizeErrorContexts([{ id: 'current', module: 'dealer-skills', completedAt: Date.now(), durationMs: 0, questionCount: records.length, correctCount: correct, questions: records }]).length
        ? summarizeErrorContexts([{ id: 'current', module: 'dealer-skills', completedAt: Date.now(), durationMs: 0, questionCount: records.length, correctCount: correct, questions: records }]).map((item) => <div className="dealer-analysis-row" key={item.feature}><strong>{item.label}</strong><span>錯題出現 {item.count} 次</span></div>)
        : <p className="dealer-analysis-note">目前沒有足夠錯題可辨識特定配置。</p>}
      <div className="dealer-analysis-subtitle">籌碼顆數區間 × 答題表現</div>
      <p className="dealer-analysis-note">比較同一面額在不同顆數下的正確率與作答時間。每個區間至少累積 3 題，才適合初步觀察。</p>
      {bandRows.map((denom) => <div className="dealer-analysis-denom" key={denom.key}>
        <strong>{denom.label}</strong>
        <div className="dealer-analysis-band-grid">
          {denom.bands.map((band) => <div className="dealer-analysis-band" key={band.label}>
            <span>{band.label}</span>
            {band.count >= 3 ? <><b>{band.accuracy}% 正確</b><small>{band.count} 題 · 平均 {band.average.toFixed(1)}s</small></> : <small>樣本不足（{band.count} 題）</small>}
          </div>)}
        </div>
      </div>)}

      <div className="dealer-analysis-subtitle">整題籌碼數量與表現</div>
      <div className="dealer-analysis-table">
        {totalChipStats.map((band) => <div className="dealer-analysis-row" key={band.label}>
          <strong>{band.label}</strong>
          {band.count >= 3 ? <><span>{band.count} 題</span><span>正確率 {band.accuracy}%</span><span>平均 {band.average.toFixed(1)}s</span></> : <span className="muted">樣本不足（{band.count} 題）</span>}
        </div>)}
      </div>

      <div className="dealer-analysis-subtitle">錯題回顧（{wrongQuestions.length} 題）</div>
      {wrongQuestions.length ? wrongQuestions.map((item) => {
        const difference = Number(item.submittedAnswer) - Number(item.expectedAnswer);
        return <div className="dealer-analysis-question" key={item.number}>
          <div><strong>第 {item.number} 題</strong><span>{(item.responseMs / 1000).toFixed(1)} 秒</span></div>
          <p>{formatCounts(item.counts)}</p>
          <small>你的答案：${formatAnswer(item.submittedAnswer)} · 正確答案：${formatAnswer(item.expectedAnswer)}</small>
          <small>差額：{difference > 0 ? '+' : ''}${formatAnswer(difference)}</small>
        </div>;
      }) : <p className="dealer-analysis-note">本次沒有錯題。</p>}

      <div className="dealer-analysis-subtitle">最花時間的 3 題</div>
      {slowQuestions.map((item) => <div className="dealer-analysis-question" key={item.number}>
        <div><strong>第 {item.number} 題</strong><span>{(item.responseMs / 1000).toFixed(1)} 秒 · {item.correct ? '答對' : '答錯'}</span></div>
        <p>{formatCounts(item.counts)}</p>
      </div>)}
      <p className="dealer-analysis-note">分析只呈現這次作答資料中的關聯，不會僅憑 20 題就斷定固定弱點。累積多輪後，才能看出較穩定的趨勢。</p>
    </section>
  );
}

function PracticeHistoryPanel({ records, onClose }: { records: PracticeSessionRecord[]; onClose: () => void }) {
  const history = [...records].sort((a, b) => b.completedAt - a.completedAt);
  return (
    <section className="dealer-history-panel">
      <div className="dealer-history-heading"><div><strong>最近 10 次練習</strong><span>點碼與未來牌力判斷共用紀錄空間</span></div><button onClick={onClose}>收起</button></div>
      {history.length ? history.map((session) => <div className="dealer-history-item" key={session.id}>
        <div><strong>{new Date(session.completedAt).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })} {session.module === 'hand-strength' ? '牌力判斷' : '點碼練習'}</strong><span>{session.questionCount} 題 · {session.durationMs ? Math.round(session.durationMs / 1000) : 0} 秒</span></div>
        <strong>{session.questionCount ? Math.round(session.correctCount / session.questionCount * 100) : 0}%</strong>
      </div>) : <p className="dealer-history-empty">完成一輪 20 題後，紀錄會顯示在這裡。</p>}
    </section>
  );
}
