import { useState } from 'react';
import { ArrowLeft, Check, Users } from 'lucide-react';

type GameMode = 'holdem' | 'omaha' | 'big-o';

interface PlayerSetupProps {
  onStart: (playerCount: number, gameMode: GameMode) => void;
  onBack?: () => void;
}

export default function PlayerSetup({ onStart, onBack }: PlayerSetupProps) {
  const [playerCount, setPlayerCount] = useState(4);
  const [gameMode, setGameMode] = useState<GameMode>('big-o');

  const gameModes: { value: GameMode; title: string; description: string; tag: string }[] = [
    { value: 'holdem', title: "Texas Hold'em", description: '2 hole cards', tag: 'HOLDEM' },
    { value: 'omaha', title: 'Omaha', description: '4 hole cards · Exactly 2 + 3', tag: 'OMAHA' },
    { value: 'big-o', title: 'Big O', description: '5 hole cards · Hi-Lo 8 or Better', tag: 'HI-LO' },
  ];

  return (
    <main className="dealer-shell hand-strength-setup">
      <header className="dealer-header">
        <button className="dealer-icon-button" onClick={onBack} aria-label="返回訓練首頁">
          <ArrowLeft size={20} />
        </button>
        <div className="dealer-brand">
          <span className="dealer-brand-mark">P</span>
          <div><strong>HAND STRENGTH</strong><small>牌力判斷練習</small></div>
        </div>
        <span className="dealer-level">POKER TRAINING</span>
      </header>

      <div className="dealer-content hand-strength-content">
        <section className="dealer-intro">
          <div>
            <p className="dealer-eyebrow">PRACTICE MODULE 01</p>
            <h1>牌力判斷練習</h1>
            <p>選擇遊戲模式與玩家人數，開始判斷牌力。</p>
          </div>
        </section>

        <section className="dealer-settings hand-strength-settings">
          <div className="dealer-section-heading">
            <div><span className="dealer-step">01</span><h2>選擇遊戲模式</h2></div>
            <span>GAME MODE</span>
          </div>
          <div className="hand-strength-mode-list">
            {gameModes.map((mode) => {
              const selected = gameMode === mode.value;
              return (
                <button
                  key={mode.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setGameMode(mode.value)}
                  className={`hand-strength-mode-card ${selected ? 'selected' : ''}`}
                >
                  <span className="hand-strength-mode-check">{selected ? <Check size={16} /> : null}</span>
                  <span className="hand-strength-mode-copy">
                    <strong>{mode.title}</strong>
                    <small>{mode.description}</small>
                  </span>
                  <span className="hand-strength-mode-tag">{mode.tag}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="dealer-settings hand-strength-settings">
          <div className="dealer-section-heading">
            <div><span className="dealer-step">02</span><h2>玩家人數</h2></div>
            <span><Users size={13} /> PLAYERS</span>
          </div>
          <div className="hand-strength-player-count">
            {[2, 3, 4].map((count) => (
              <button
                key={count}
                type="button"
                aria-pressed={playerCount === count}
                onClick={() => setPlayerCount(count)}
                className={playerCount === count ? 'selected' : ''}
              >
                <strong>{count}</strong><small>{count === 2 ? 'Heads-up' : 'Players'}</small>
              </button>
            ))}
          </div>
        </section>

        <button className="hand-strength-start" type="button" onClick={() => onStart(playerCount, gameMode)}>
          開始牌力練習 <span>→</span>
        </button>
      </div>
    </main>
  );
}
