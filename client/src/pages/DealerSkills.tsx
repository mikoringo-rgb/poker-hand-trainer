import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { ChevronDown, ChevronLeft, Clock3, Menu, RotateCcw, Trophy } from 'lucide-react';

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

function makeQuestion(enabled: Denomination[], maxCount: number): Question {
  const counts = {} as Record<Denomination, number>;
  let total = 0;
  enabled.forEach((denom) => {
    const count = Math.floor(Math.random() * maxCount) + 1;
    counts[denom] = count;
    total += denom * count;
  });
  return { counts, total };
}

function Chip({ config, index }: { config: DenominationConfig; index: number }) {
  const isPlaque = config.kind === 'plaque';
  return (
    <div className={isPlaque ? 'dealer-object dealer-plaque-3d' : `dealer-object dealer-chip-3d dealer-chip-3d-${config.color}`}
      style={{ '--chip-index': index, transform: `translateY(${index % 2 ? 3 : 0}px) rotate(${index % 2 ? 7 : -5}deg)`, zIndex: index + 1 } as React.CSSProperties}>
      <div className="dealer-object-side" />
      <div className="dealer-object-top">
        {isPlaque ? <><span className="dealer-plaque-spade">♠</span><strong>500K</strong></> : <><span className="dealer-chip-edge-marks" /><strong>{config.label}</strong></>}
      </div>
    </div>
  );
}

function ChipDisplay({ config, count }: { config: DenominationConfig; count: number }) {
  const fullStacks = Math.floor(count / config.stackSize);
  const loose = count % config.stackSize;
  return (
    <div className={`dealer-chip-cluster dealer-cluster-${config.color}`} aria-label={`${config.label} ${count}顆`}>
      {Array.from({ length: fullStacks }, (_, i) => (
        <div className={`dealer-3d-stack dealer-3d-stack-${config.color}`} key={`stack-${i}`} aria-label={`${config.stackSize}顆一疊`}>
          {Array.from({ length: config.stackSize }, (_, j) => (
            <div className={`dealer-object ${config.kind === 'plaque' ? 'dealer-plaque-3d' : `dealer-chip-3d dealer-chip-3d-${config.color}`}`} key={j}
              style={{ bottom: j * (config.kind === 'plaque' ? 7 : 8), zIndex: j + 1 }}>
              <div className="dealer-object-side" />
              <div className="dealer-object-top">
                {j === config.stackSize - 1 ? (config.kind === 'plaque' ? <><span className="dealer-plaque-spade">♠</span><strong>500K</strong></> : <><span className="dealer-chip-edge-marks" /><strong>{config.label}</strong></>) : null}
              </div>
            </div>
          ))}
        </div>
      ))}
      {loose > 0 && <div className="dealer-loose-row">{Array.from({ length: loose }, (_, i) => <Chip config={config} index={i} key={i} />)}</div>}
    </div>
  );
}

function ChipDisplayArea({ enabled, question }: { enabled: Denomination[]; question: Question }) {
  return (
    <div className="dealer-chip-display">
      {DENOMINATIONS.filter((item) => enabled.includes(item.value)).map((item) => (
        <ChipDisplay key={item.value} config={item} count={question.counts[item.value] ?? 0} />
      ))}
    </div>
  );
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
    const isCorrect = Number(answer.replace(/,/g, '')) === question.total;
    setAnswered((value) => value + 1);
    if (isCorrect) setCorrect((value) => value + 1);
    setTotalResponseMs((value) => value + (now - started));
    setFeedback(isCorrect ? 'correct' : 'incorrect');
    setQuestionStartedAt(null);
    if (answered + 1 >= 20) setSessionComplete(true);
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
          {menuOpen && <div className="dealer-menu"><button onClick={() => { setMenuOpen(false); navigate('/'); }}>訓練首頁</button><button onClick={() => { setMenuOpen(false); navigate('/'); }}>牌力判斷練習</button><button className="active">點碼練習</button></div>}
        </div>
      </header>

      <div className="dealer-content">
        <section className="dealer-intro">
          <div><p className="dealer-eyebrow">PRACTICE MODULE 01</p><h1>點碼練習</h1><p>看清籌碼配置，快速且準確地完成點算。</p></div>
          <span className="dealer-level">DEALER TRAINING</span>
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
            <div><label className="dealer-setting-label" htmlFor="chip-limit">每種面額約有幾顆</label><div className="dealer-select-wrap"><select id="chip-limit" value={maxCount} onChange={(event) => { const next = Number(event.target.value); setMaxCount(next); setQuestion(makeQuestion(enabled, next)); setAnswer(''); setFeedback(null); setQuestionStartedAt(null); }}><option value={20}>20 顆以下</option><option value={50}>50 顆以下</option><option value={80}>80 顆以下</option></select><ChevronDown size={17} /></div></div>
          </div>
        </details>

        <section className="dealer-practice">
          <div className="dealer-section-heading"><div><span className="dealer-step">02</span><h2>計算籌碼總額</h2></div><span>請輸入總金額</span></div>
          <div className="dealer-table dealer-table-felt">
            {enabled.length ? <ChipDisplayArea enabled={enabled} question={question} /> : <div className="dealer-empty">請至少選擇一種面額</div>}
          </div>
          <div className="dealer-answer">
            <label htmlFor="dealer-answer">籌碼總額</label>
            <div className="dealer-answer-row"><span className="dealer-currency">$</span><input id="dealer-answer" inputMode="numeric" type="text" placeholder="輸入總金額" value={answer} onFocus={startQuestion} onChange={(event) => { setAnswer(event.target.value.replace(/[^0-9,]/g, '')); startQuestion(); }} onKeyDown={(event) => { if (event.key === 'Enter') feedback ? nextQuestion() : submitAnswer(); }} disabled={!!feedback || sessionComplete} /><button onClick={feedback ? nextQuestion : submitAnswer} disabled={!answer.trim() || enabled.length === 0 || sessionComplete}>{feedback ? '下一題' : '確認答案'}</button></div>
            {feedback && <div className={`dealer-feedback ${feedback}`}>{feedback === 'correct' ? '回答正確' : `答案不正確，正確金額為 $${formatMoney(question.total)}`}</div>}
            {!feedback && <p className="dealer-hint">確認金額後送出答案。每次練習共 20 題。</p>}
          </div>
        </section>

        {sessionComplete && <section className="dealer-complete"><div><strong>本次練習完成</strong><span>正確 {correct} / 20 題 · 正確率 {accuracy}% · 平均 {averageSeconds} 秒</span></div><button onClick={restart}><RotateCcw size={16} />重新開始</button></section>}
      </div>
    </main>
  );
}
