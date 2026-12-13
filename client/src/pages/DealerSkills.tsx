import { useEffect, useMemo, useState } from 'react';
import ChipScene from '../components/ChipScene';
import { useLocation } from 'wouter';
import { ChevronDown, ChevronLeft, Clock3, Menu, RotateCcw, Trophy, ChartNoAxesCombined } from 'lucide-react';
import { getModuleHistory, savePracticeSession, type PracticeQuestionRecord, type PracticeSessionRecord } from '../lib/practiceHistory';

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
  const [historyRecords, setHistoryRecords] = useState<PracticeSessionRecord[]>(() => getModuleHistory('dealer-skills'));
  const [historyOpen, setHistoryOpen] = useState(false);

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
    setQuestion(makeQuestion(next, maxCount));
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
    const attempt: PracticeQuestionRecord = {
      counts: Object.fromEntries(enabled.map((denom) => [String(denom), question.counts[denom] ?? 0])),
      expectedAnswer: expectedTotal,
      submittedAnswer: Number(answer.replace(/,/g, '')),
      correct: isCorrect,
      responseMs,
    };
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
      setHistoryRecords(savePracticeSession(session).filter((item) => item.module === 'dealer-skills'));
    }
  };

  const nextQuestion = () => {
    if (enabled.length === 0) return;
    setQuestion(makeQuestion(enabled, maxCount));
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
          {menuOpen && <div className="dealer-menu"><button onClick={() => { setMenuOpen(false); navigate('/'); }}>訓練首頁</button><button onClick={() => { setMenuOpen(false); navigate('/'); }}>牌力判斷練習</button><button className="active">點碼練習</button><button onClick={() => { setHistoryOpen((value) => !value); setMenuOpen(false); }}>練習分析紀錄</button></div>}
        </div>
      </header>

      <div className="dealer-content">
        <section className="dealer-intro">
          <div><p className="dealer-eyebrow">PRACTICE MODULE 01</p><h1>點碼練習</h1><p>看清籌碼配置，快速且準確地完成點算。</p></div>
          <span className="dealer-level">DEALER TRAINING</span>
        </section>

        {historyOpen && <PracticeHistoryPanel records={historyRecords} onClose={() => setHistoryOpen(false)} />}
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
            <div><label className="dealer-setting-label" htmlFor="chip-limit">每種面額約有幾顆</label><div className="dealer-select-wrap"><select id="chip-limit" value={maxCount} onChange={(event) => { const next = Number(event.target.value); setMaxCount(next); setQuestion(makeQuestion(enabled, next)); setAnswer(''); setFeedback(null); setQuestionStartedAt(null); }}><option value={20}>20 顆以下</option><option value={50}>50 顆以下</option><option value={80}>80 顆以下</option></select><ChevronDown size={17} /></div></div>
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
  const breakdown = denominations.map((denom) => {
    const included = records.filter((item) => (item.counts?.[denom.key] ?? 0) > 0);
    const wrong = included.filter((item) => !item.correct).length;
    const average = included.length ? included.reduce((sum, item) => sum + item.responseMs, 0) / included.length / 1000 : 0;
    return { ...denom, count: included.length, wrong, errorRate: included.length ? Math.round(wrong / included.length * 100) : 0, average };
  });
  const available = breakdown.filter((item) => item.count > 0);
  const slowest = [...available].sort((a, b) => b.average - a.average)[0];
  const mostError = [...available].sort((a, b) => b.errorRate - a.errorRate)[0];
  return (
    <section className="dealer-analysis-card">
      <div className="dealer-analysis-title"><ChartNoAxesCombined size={19} /><div><strong>本次練習分析</strong><span>依照本次完成的 {records.length} 題統計</span></div></div>
      <div className="dealer-analysis-metrics">
        <div><strong>{records.length ? Math.round(correct / records.length * 100) : 0}%</strong><span>正確率</span></div>
        <div><strong>{avg}s</strong><span>平均作答</span></div>
        <div><strong>{records.length - correct}</strong><span>錯誤題數</span></div>
      </div>
      <div className="dealer-analysis-subtitle">面額組合觀察</div>
      <div className="dealer-analysis-table">
        {breakdown.map((item) => <div className="dealer-analysis-row" key={item.key}>
          <strong>{item.label}</strong>
          {item.count ? <><span>出現 {item.count} 題</span><span>錯誤率 {item.errorRate}%</span><span>平均 {item.average.toFixed(1)}s</span></> : <span className="muted">本次未出現</span>}
        </div>)}
      </div>
      <p className="dealer-analysis-note">
        {mostError && mostError.count > 0 ? `含有 ${mostError.label} 的題目錯誤率最高（${mostError.errorRate}%）；` : ''}
        {slowest && slowest.count > 0 ? `含有 ${slowest.label} 的題目平均花費時間較長（${slowest.average.toFixed(1)} 秒）。` : ''}
        {' '}這是面額出現時的關聯統計，不代表錯誤一定由該面額造成。
      </p>
    </section>
  );
}

function PracticeHistoryPanel({ records, onClose }: { records: PracticeSessionRecord[]; onClose: () => void }) {
  const history = [...records].sort((a, b) => b.completedAt - a.completedAt);
  return (
    <section className="dealer-history-panel">
      <div className="dealer-history-heading"><div><strong>最近 10 次練習</strong><span>點碼與未來牌力判斷共用紀錄空間</span></div><button onClick={onClose}>收起</button></div>
      {history.length ? history.map((session) => <div className="dealer-history-item" key={session.id}>
        <div><strong>{new Date(session.completedAt).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })} 點碼練習</strong><span>{session.questionCount} 題 · {session.durationMs ? Math.round(session.durationMs / 1000) : 0} 秒</span></div>
        <strong>{session.questionCount ? Math.round(session.correctCount / session.questionCount * 100) : 0}%</strong>
      </div>) : <p className="dealer-history-empty">完成一輪 20 題後，紀錄會顯示在這裡。</p>}
    </section>
  );
}
