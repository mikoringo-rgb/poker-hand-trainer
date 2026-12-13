import { useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { ArrowLeft, Clock3, RotateCcw, Trophy } from 'lucide-react';
import { readPracticeHistory, savePracticeSession, type PracticeQuestionRecord, type PracticeSessionRecord } from '../lib/practiceHistory';

type Drill = 'multiply' | 'add' | 'pot';
type Question = { kind: Drill; prompt: string; answer: number; explanation: string; values: number[]; };
const money = (n:number) => n.toLocaleString('en-US');
const rand = (min:number,max:number) => Math.floor(Math.random()*(max-min+1))+min;
function makeQuestion(kind:Drill):Question {
  if(kind==='multiply'){
    const a=rand(12,95), multiplier=rand(2,5);
    return {kind,prompt:`${a.toLocaleString()} × ${multiplier} = ?`,answer:a*multiplier,explanation:`${a} × ${multiplier} = ${a*multiplier}`,values:[a,multiplier]};
  }
  if(kind==='add'){
    const values=[rand(15,95),rand(15,95),rand(10,80),rand(5,45)];
    const answer=values.reduce((s,n)=>s+n,0);
    return {kind,prompt:values.map(money).join(' + ')+' = ?',answer,explanation:values.map(money).join(' + ')+' = '+money(answer),values};
  }
  // Heads-up, one bet faced. P is the pot before the opponent bets.
  const pot=rand(12,90)*5, bet=rand(4,Math.min(35,Math.floor(pot/5)))*5;
  const call=bet, potAfterCall=pot+2*bet, raiseBy=potAfterCall, totalContribution=call+raiseBy;
  return {kind,prompt:`底池 ${money(pot)}；對手下注 ${money(bet)}。你跟注後做最大 Pot Raise，這次總共需要投入多少？`,answer:totalContribution,explanation:`先跟注 ${money(call)}。跟注後底池 = ${money(pot)} + 對手下注 ${money(bet)} + 你的跟注 ${money(call)} = ${money(potAfterCall)}。最大加注額（不含跟注）= ${money(potAfterCall)}。因此你這次總投入 = 跟注 ${money(call)} + 加注 ${money(raiseBy)} = ${money(totalContribution)}。`,values:[pot,bet]};
}
const drills:{id:Drill;label:string;description:string}[]=[
{id:'multiply',label:'倍數心算',description:'練習常見大數字乘法'},
{id:'add',label:'混合加總',description:'練習多筆金額連續進位'},
{id:'pot',label:'Pot Raise',description:'練習面對下注時的最大底池加注'}
];
export default function PotPractice(){
 const [,navigate]=useLocation();
 const [drill,setDrill]=useState<Drill>('pot');
 const [question,setQuestion]=useState(()=>makeQuestion('pot'));
 const [answer,setAnswer]=useState('');
 const [started,setStarted]=useState<number|null>(null);
 const [feedback,setFeedback]=useState<'correct'|'incorrect'|null>(null);
 const [records,setRecords]=useState<PracticeQuestionRecord[]>([]);
 const [complete,setComplete]=useState(false);
 const [sessions,setSessions]=useState<PracticeSessionRecord[]>(()=>readPracticeHistory());
 const [showExplanation,setShowExplanation]=useState(false);
 const next=()=>{setQuestion(makeQuestion(drill));setAnswer('');setStarted(null);setFeedback(null);setShowExplanation(false);};
 const submit=()=>{
  if(!answer.trim()||feedback||complete)return;
  const now=Date.now(),ms=now-(started??now),value=Number(answer.replace(/,/g,''));
  const item:PracticeQuestionRecord={prompt:question.prompt,expectedAnswer:question.answer,submittedAnswer:value,correct:value===question.answer,responseMs:ms,metadata:{drill:question.kind,values:question.values,explanation:question.explanation}};
  const all=[...records,item];setRecords(all);setFeedback(item.correct?'correct':'incorrect');setShowExplanation(true);
  if(all.length===10){
   const session:PracticeSessionRecord={id:`pot-practice-${now}-${Math.random().toString(36).slice(2,7)}`,module:'dealer-skills',mode:`pot-${drill}`,completedAt:now,durationMs:all.reduce((s,q)=>s+q.responseMs,0),questionCount:10,correctCount:all.filter(q=>q.correct).length,questions:all,settings:{drill}};
   const updated=savePracticeSession(session);setSessions(updated);setComplete(true);
  }
 };
 const restart=()=>{setRecords([]);setComplete(false);setStarted(null);setAnswer('');setFeedback(null);setShowExplanation(false);setQuestion(makeQuestion(drill));};
 const changeDrill=(v:Drill)=>{setDrill(v);setRecords([]);setComplete(false);setQuestion(makeQuestion(v));setAnswer('');setFeedback(null);setStarted(null);};
 const accuracy=records.length?Math.round(records.filter(q=>q.correct).length/records.length*100):0;
 const avg=records.length?(records.reduce((s,q)=>s+q.responseMs,0)/records.length/1000).toFixed(1):'—';
 const recentPot=sessions.filter(s=>s.mode?.startsWith('pot-')).slice(0,10);
 return <main className="dealer-shell">
  <header className="dealer-header"><button className="dealer-icon-button" onClick={()=>navigate('/dealer-skills')} aria-label="返回荷官技能"><ArrowLeft size={21}/></button><div className="dealer-brand"><span className="dealer-brand-mark">P</span><div><strong>POT LIMIT</strong><small>底池加注心算訓練</small></div></div><span className="dealer-level">DEALER TRAINING</span></header>
  <div className="dealer-content">
   <section className="dealer-intro"><div><p className="dealer-eyebrow">PRACTICE MODULE 02</p><h1>Pot 計算練習</h1><p>從乘法、連續加總到 Pot Raise，找出心算卡關的位置。</p></div></section>
   <section className="dealer-mode-switch"><div><strong>選擇練習類型</strong><span>每輪 10 題，答題後立即顯示計算拆解</span></div><div className="dealer-mode-buttons">{drills.map(d=><button key={d.id} className={drill===d.id?'active':''} onClick={()=>changeDrill(d.id)}>{d.label}</button>)}</div><small>{drills.find(d=>d.id===drill)?.description}</small></section>
   <section className="dealer-stats"><div><Clock3 size={16}/><span>本輪平均</span><strong>{avg}{avg==='—'?'':'s'}</strong></div><div><Trophy size={16}/><span>正確率</span><strong>{accuracy}%</strong></div><div><span className="dealer-stat-symbol">題</span><span>已作答</span><strong>{records.length} / 10</strong></div></section>
   <section className="dealer-practice"><div className="dealer-section-heading"><div><span className="dealer-step">01</span><h2>{drills.find(d=>d.id===drill)?.label}</h2></div><span>請輸入答案</span></div>
    <div className="dealer-pot-question"><p>{question.prompt}</p><span>金額單位：K（千）</span></div>
    <div className="dealer-answer"><label htmlFor="pot-answer">你的答案（K）</label><div className="dealer-answer-row"><span className="dealer-currency">K</span><input id="pot-answer" inputMode="numeric" type="text" placeholder="輸入數字" value={answer} disabled={!!feedback||complete} onFocus={()=>{if(started===null)setStarted(Date.now())}} onChange={e=>setAnswer(e.target.value.replace(/[^0-9,]/g,''))} onKeyDown={e=>{if(e.key==='Enter'&&!feedback)submit();else if(e.key==='Enter'&&feedback&&!complete)next()}}/><button disabled={!answer.trim()||!!feedback||complete} onClick={submit}>確認</button></div>
    {feedback&&<div className={`dealer-feedback ${feedback}`}>{feedback==='correct'?'回答正確':`答案不正確，正確答案為 ${money(question.answer)}K`}</div>}
    {showExplanation&&<div className="dealer-pot-explanation"><strong>計算拆解</strong><p>{question.explanation}</p></div>}
    {!feedback&&<p className="dealer-hint">先自行心算，不限時；系統會記錄正確率與作答時間。</p>}
    {feedback&&!complete&&<button className="dealer-pot-next" onClick={next}>下一題</button>}
    </div>
   </section>
   {complete&&<><section className="dealer-complete"><div><strong>本輪完成</strong><span>正確 {records.filter(r=>r.correct).length}/10 題 · 正確率 {accuracy}% · 平均 {avg} 秒</span></div><button onClick={restart}><RotateCcw size={16}/>再練一輪</button></section><section className="dealer-analysis-card"><div className="dealer-analysis-title"><Trophy size={19}/><div><strong>本輪結果</strong><span>依練習類型分開保存，最近 10 次紀錄</span></div></div>{records.map((r,i)=><div className="dealer-analysis-row" key={i}><strong>第 {i+1} 題 · {r.correct?'正確':'錯誤'}</strong><span>{(r.responseMs/1000).toFixed(1)} 秒 · {money(Number(r.submittedAnswer))}K / {money(Number(r.expectedAnswer))}K</span></div>)}</section></>}
  </div>
 </main>;
}
