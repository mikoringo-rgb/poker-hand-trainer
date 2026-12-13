import { useState } from 'react';
import { useLocation } from 'wouter';
import { ArrowRight, Coins, Layers3, Spade } from 'lucide-react';
import PlayerSetup from '@/components/PlayerSetup';
import GameBoard from '@/components/GameBoard';

type GameMode = 'holdem' | 'omaha' | 'big-o';

export default function Home() {
  const [gameStarted, setGameStarted] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [playerCount, setPlayerCount] = useState(2);
  const [gameMode, setGameMode] = useState<GameMode>('holdem');
  const [, navigate] = useLocation();

  const handleStart = (count: number, mode: GameMode) => {
    setPlayerCount(count);
    setGameMode(mode);
    setGameStarted(true);
  };

  const handleBack = () => { setGameStarted(false); setShowSetup(false); };

  if (showSetup && !gameStarted) {
    return <PlayerSetup onStart={handleStart} onBack={() => setShowSetup(false)} />;
  }

  if (gameStarted) {
    return <GameBoard playerCount={playerCount} gameMode={gameMode} onBack={handleBack} />;
  }

  return (
    <main className="trainer-home">
      <header className="trainer-home-header">
        <div className="trainer-home-brand"><span className="trainer-home-mark">P</span><div><strong>POKER TRAINER</strong><small>德州撲克訓練中心</small></div></div>
      </header>
      <section className="trainer-home-hero">
        <p className="dealer-eyebrow">TRAIN · REVIEW · IMPROVE</p>
        <h1>把每一次練習，<br />變成真正的實力。</h1>
        <p>選擇訓練項目，開始提升你的牌桌技能。</p>
      </section>
      <section className="trainer-module-grid">
        <button className="trainer-module-card trainer-module-dealer" onClick={() => navigate('/dealer-skills')}>
          <span className="trainer-module-icon"><Coins size={25} /></span><span className="trainer-module-tag">DEALER SKILLS</span><strong>荷官技能訓練</strong><span className="trainer-module-description">點碼、籌碼辨識與桌面操作練習</span><span className="trainer-module-link">進入練習 <ArrowRight size={17} /></span>
        </button>
        <button className="trainer-module-card trainer-module-hands" onClick={() => setShowSetup(true)}>
          <span className="trainer-module-icon"><Spade size={25} /></span><span className="trainer-module-tag">HAND STRENGTH</span><strong>牌力判斷練習</strong><span className="trainer-module-description">Hold'em、Omaha 與 Big O</span><span className="trainer-module-link">選擇玩法 <ArrowRight size={17} /></span>
        </button>
        <div className="trainer-module-card trainer-module-coming">
          <span className="trainer-module-icon"><Layers3 size={25} /></span><span className="trainer-module-tag">COMING NEXT</span><strong>更多訓練項目</strong><span className="trainer-module-description">持續擴充荷官與牌手訓練內容</span><span className="trainer-module-link">即將推出</span>
        </div>
      </section>
      <footer className="trainer-home-footer">POKER TRAINER · PRACTICE WITH PURPOSE</footer>
    </main>
  );
}
