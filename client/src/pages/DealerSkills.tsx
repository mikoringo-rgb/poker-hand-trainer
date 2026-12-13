import { useLocation } from 'wouter';
import { Calculator, ChevronLeft, Coins, ArrowRight } from 'lucide-react';

export default function DealerSkills() {
  const [, navigate] = useLocation();
  return (
    <main className="dealer-shell">
      <header className="dealer-header">
        <button className="dealer-icon-button" onClick={() => navigate('/')} aria-label="返回訓練首頁"><ChevronLeft size={21} /></button>
        <div className="dealer-brand"><span className="dealer-brand-mark">D</span><div><strong>DEALER SKILLS</strong><small>荷官技能訓練</small></div></div>
      </header>
      <div className="dealer-content">
        <section className="dealer-intro">
          <div><p className="dealer-eyebrow">DEALER TRAINING</p><h1>荷官技能訓練</h1><p>選擇訓練項目，開始練習。</p></div>
          <span className="dealer-level">DEALER TRAINING</span>
        </section>
        <section className="dealer-skill-hub" aria-label="荷官技能練習項目">
          <button className="dealer-skill-hub-card" onClick={() => navigate('/dealer-skills/chip-counting')}>
            <span className="dealer-skill-hub-icon"><Coins size={25}/></span>
            <span className="dealer-skill-hub-copy"><strong>點碼練習</strong><small>籌碼辨識、面額加總與點算速度</small></span>
            <ArrowRight size={21}/>
          </button>
          <button className="dealer-skill-hub-card" onClick={() => navigate('/pot-practice')}>
            <span className="dealer-skill-hub-icon"><Calculator size={25}/></span>
            <span className="dealer-skill-hub-copy"><strong>Pot Limit 計算練習</strong><small>倍數心算、混合加總與 Pot Raise</small></span>
            <ArrowRight size={21}/>
          </button>
        </section>
      </div>
    </main>
  );
}
