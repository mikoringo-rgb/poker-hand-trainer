// client/src/components/GameBoard.tsx

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  ChevronLeft,
  Check,
  RotateCcw,
} from 'lucide-react';

import PlayingCard from './PlayingCard';
import Timer from './Timer';

import {
  createDeck,
  evaluateHand,
  evaluateOmahaHand,
  determineWinners,
  evaluateLowHand,
  determineLowWinners,
  isValidBestHoleSelection,
} from '@/lib/poker-logic';

import type { Card } from '@shared/schema';

type GameMode = 'holdem' | 'omaha' | 'big-o';
type BigOMode = 'high' | 'low';

interface GameBoardProps {
  playerCount: number;
  gameMode: GameMode;
  onBack: () => void;
}

interface HighEvaluation {
  playerId: number;
  rank: number;
  name: string;
  usedCards: Card[];
  handScore?: number[];
  allBestHoleCardCombos?: Card[][];
}

interface LowEvaluation {
  playerId: number;
  hasLow: boolean;
  lowScore?: number[];
  usedCards?: Card[];
  allBestHoleCardCombos?: Card[][];
}

type CardSelections = Record<number, Card[]>;

interface BigOResult {
  overallCorrect: boolean;

  highWinnerCorrect: boolean;
  highUsedCardsCorrect: boolean;

  lowWinnerCorrect: boolean;
  lowUsedCardsCorrect: boolean;

  actualHighWinners: number[];
  actualLowWinners: number[];
}

function sameCard(a: Card, b: Card): boolean {
  return a.rank === b.rank && a.suit === b.suit;
}

function includesCard(cards: Card[], card: Card): boolean {
  return cards.some((item) => sameCard(item, card));
}

function sameNumberSet(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;

  return a.every((value) => b.includes(value));
}

export default function GameBoard({
  playerCount,
  gameMode,
  onBack,
}: GameBoardProps) {
  const [playerHands, setPlayerHands] =
    useState<Card[][]>([]);

  const [communityCards, setCommunityCards] =
    useState<Card[]>([]);

  // Omaha / Hold'em card selections
  const [standardSelectedCards, setStandardSelectedCards] =
    useState<CardSelections>({});

  const [standardSelectedBoardCards, setStandardSelectedBoardCards] =
    useState<Card[]>([]);

  const [activeStandardPlayerId, setActiveStandardPlayerId] =
    useState(1);

  const [standardResult, setStandardResult] = useState<{
    winnerCorrect: boolean;
    usedCardsCorrect: boolean;
    actualWinners: number[];
  } | null>(null);

  // Big O
  const [activeBigOMode, setActiveBigOMode] =
    useState<BigOMode>('high');

  const [selectedHighCards, setSelectedHighCards] =
    useState<CardSelections>({});

  const [selectedLowCards, setSelectedLowCards] =
    useState<CardSelections>({});

  const [validationMessage, setValidationMessage] =
    useState('');

  const [showResult, setShowResult] =
    useState(false);

  const [bigOResult, setBigOResult] =
    useState<BigOResult | null>(null);


  const [timerRunning, setTimerRunning] =
    useState(false);

  const [currentTime, setCurrentTime] =
    useState(0);

  const [evaluations, setEvaluations] =
    useState<HighEvaluation[]>([]);

  const [lowEvaluations, setLowEvaluations] =
    useState<LowEvaluation[]>([]);

  type BigOAttempt = {
    timestamp: number;
    time: number;
    highWinnerCorrect: boolean;
    highUsedCardsCorrect: boolean;
    lowWinnerCorrect: boolean;
    lowUsedCardsCorrect: boolean;
    overallCorrect: boolean;
  };

  const [bigOHistory, setBigOHistory] = useState<BigOAttempt[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('poker-hand-trainer-big-o-history') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('poker-hand-trainer-big-o-history', JSON.stringify(bigOHistory));
    } catch {
      // Keep the current session usable when browser storage is unavailable.
    }
  }, [bigOHistory]);

  type StandardAttempt = {
    timestamp: number;
    mode: 'holdem' | 'omaha';
    time: number;
    winnerCorrect: boolean;
    usedCardsCorrect: boolean;
    winningHandRank: number;
    winningHandName: string;
    isChop: boolean;
  };

  const [standardHistory, setStandardHistory] = useState<StandardAttempt[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('poker-hand-trainer-standard-history') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('poker-hand-trainer-standard-history', JSON.stringify(standardHistory));
    } catch {
      // Keep the current session usable when browser storage is unavailable.
    }
  }, [standardHistory]);

  // ─────────────────────────────────────────────
  // Deal
  // ─────────────────────────────────────────────

  const dealCards = () => {
    const cardsPerPlayer =
      gameMode === 'big-o'
        ? 5
        : gameMode === 'omaha'
          ? 4
          : 2;

    const weakCounts = {
      highWinner: bigOHistory.filter((item) => !item.highWinnerCorrect).length,
      highUsed: bigOHistory.filter((item) => !item.highUsedCardsCorrect).length,
      lowWinner: bigOHistory.filter((item) => !item.lowWinnerCorrect).length,
      lowUsed: bigOHistory.filter((item) => !item.lowUsedCardsCorrect).length,
    };
    const modeHistory = standardHistory.filter((item) => item.mode === gameMode);
    const candidateCount = gameMode === 'big-o'
      ? (bigOHistory.length >= 3 ? 12 : 1)
      : (modeHistory.length >= 3 ? 16 : 1);

    let hands: Card[][] = [];
    let board: Card[] = [];
    let bestScore = -1;

    for (let candidate = 0; candidate < candidateCount; candidate++) {
      const deck = createDeck();
      const candidateHands: Card[][] = [];
      let cardIndex = 0;

      for (let playerIndex = 0; playerIndex < playerCount; playerIndex++) {
        const hand: Card[] = [];
        for (let i = 0; i < cardsPerPlayer; i++) {
          hand.push(deck[cardIndex++]);
        }
        candidateHands.push(hand);
      }

      const candidateBoard = deck.slice(cardIndex, cardIndex + 5);
      let score = 0;

      if (gameMode === 'big-o' && bigOHistory.length >= 3) {
        const high = candidateHands.map((hand, index) => {
          const result = evaluateOmahaHand(hand, candidateBoard);
          return { playerId: index + 1, ...result };
        });
        const low = candidateHands.map((hand, index) => ({
          playerId: index + 1,
          ...evaluateLowHand(hand, candidateBoard),
        }));
        const highWinners = determineWinners(high);
        const lowWinners = determineLowWinners(low);
        const hasHighChop = highWinners.length > 1;
        const hasLowChop = lowWinners.length > 1;
        const hasAlternativeHigh = highWinners.some((id) =>
          (high.find((item) => item.playerId === id)?.allBestHoleCardCombos?.length || 0) > 1
        );
        const hasAlternativeLow = lowWinners.some((id) =>
          (low.find((item) => item.playerId === id)?.allBestHoleCardCombos?.length || 0) > 1
        );

        if (lowWinners.length > 0) score += weakCounts.lowWinner * 2;
        if (hasLowChop || hasHighChop) score += weakCounts.highWinner * 2;
        if (hasAlternativeHigh) score += weakCounts.highUsed;
        if (hasAlternativeLow) score += weakCounts.lowUsed;
      }

      if (gameMode !== 'big-o' && modeHistory.length >= 3) {
        const candidateEvaluations = candidateHands.map((hand, index) => {
          const result = gameMode === 'omaha'
            ? evaluateOmahaHand(hand, candidateBoard)
            : evaluateHand(hand, candidateBoard);
          return { playerId: index + 1, ...result };
        });
        const candidateWinners = determineWinners(candidateEvaluations);
        const winningRank = candidateEvaluations.find((item) => item.playerId === candidateWinners[0])?.rank ?? 1;
        const isChop = candidateWinners.length > 1;
        score += modeHistory.filter((item) => !item.winnerCorrect && item.winningHandRank === winningRank).length * 3;
        score += modeHistory.filter((item) => !item.winnerCorrect && item.isChop === isChop).length;
        score += modeHistory.filter((item) => !item.usedCardsCorrect).length * (gameMode === 'omaha'
          ? candidateEvaluations.filter((item) => (item.allBestHoleCardCombos?.length || 0) > 1).length
          : candidateEvaluations.filter((item) => item.rank >= 4).length);
      }

      if (score > bestScore) {
        bestScore = score;
        hands = candidateHands;
        board = candidateBoard;
      }
    }

    setPlayerHands(hands);
    setCommunityCards(board);

    setStandardSelectedCards({});
    setStandardSelectedBoardCards([]);
    setStandardResult(null);
    setActiveStandardPlayerId(1);

    setSelectedHighCards({});
    setSelectedLowCards({});

    setActiveBigOMode('high');

    setValidationMessage('');
    setShowResult(false);
    setBigOResult(null);

    setCurrentTime(0);
    setTimerRunning(true);

    const highEvals: HighEvaluation[] =
      hands.map((hand, index) => {
        const evaluation =
          gameMode === 'omaha' ||
          gameMode === 'big-o'
            ? evaluateOmahaHand(
                hand,
                board,
              )
            : evaluateHand(
                hand,
                board,
              );

        return {
          playerId: index + 1,
          rank: evaluation.rank,
          name: evaluation.name,
          usedCards:
            evaluation.usedCards,
          handScore:
            evaluation.handScore,
          allBestHoleCardCombos:
            evaluation
              .allBestHoleCardCombos,
        };
      });

    setEvaluations(highEvals);

    if (gameMode === 'big-o') {
      const lows: LowEvaluation[] =
        hands.map((hand, index) => {
          const evaluation =
            evaluateLowHand(
              hand,
              board,
            );

          return {
            playerId: index + 1,
            ...evaluation,
          };
        });

      setLowEvaluations(lows);
    } else {
      setLowEvaluations([]);
    }
  };

  useEffect(() => {
    dealCards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerCount, gameMode]);

  // ─────────────────────────────────────────────
  // Omaha / Hold'em card selection
  // ─────────────────────────────────────────────

  const updateStandardSelection = (playerId: number, card: Card) => {
    if (showResult) return;
    // Selecting a player's hole card also makes that player the active
    // Hold'em target for subsequent shared-board selections.
    setActiveStandardPlayerId(playerId);
    // Hole cards are selected per player; the shared board is selected once.
    const maxCards = 2;
    setStandardSelectedCards((previous) => {
      const current = previous[playerId] || [];
      const alreadySelected = includesCard(current, card);
      if (alreadySelected) {
        return { ...previous, [playerId]: current.filter((item) => !sameCard(item, card)) };
      }
      if (current.length >= maxCards) return previous;
      return { ...previous, [playerId]: [...current, card] };
    });
    setValidationMessage('');
  };

  const updateStandardBoardSelection = (card: Card) => {
    if (showResult || gameMode !== 'holdem') return;
    setStandardSelectedBoardCards((previous) => {
      if (includesCard(previous, card)) return previous.filter((item) => !sameCard(item, card));
      if (previous.length >= 5) return previous;
      return [...previous, card];
    });
    setValidationMessage('');
  };

  const getStandardSelectedCards = (playerId: number): Card[] =>
    gameMode === 'holdem'
      ? [...(standardSelectedCards[playerId] || []), ...standardSelectedBoardCards]
      : standardSelectedCards[playerId] || [];

  const selectedWinnerIdsFromCards = (selections: CardSelections, requiredCards: number): number[] =>
    Object.entries(selections)
      .filter(([, cards]) => cards.length === requiredCards)
      .map(([playerId]) => Number(playerId))
      .sort((a, b) => a - b);

  const getStandardCorrectCards = (playerId: number): Card[] => {
    const evaluation = evaluations.find((item) => item.playerId === playerId);
    if (!evaluation) return [];
    if (gameMode === 'omaha') return evaluation.allBestHoleCardCombos?.[0] || [];
    return evaluation.usedCards || [];
  };

  const getStandardCardClass = (playerId: number, card: Card): string => {
    if (!showResult) return '';
    if (!standardResult?.actualWinners.includes(playerId)) return '';
    const selected = getStandardSelectedCards(playerId);
    const correct = getStandardCorrectCards(playerId);
    const selectedThis = includesCard(selected, card);
    const correctThis = includesCard(correct, card);
    if (correctThis) return '!ring-4 !ring-green-500 !border-green-500 !bg-green-50';
    if (selectedThis && !correctThis) return '!ring-4 !ring-red-500 !border-red-500 !bg-red-50';
    return '';
  };

  // ─────────────────────────────────────────────
  // Big O selection
  // ─────────────────────────────────────────────

  const updateSelection = (
    mode: BigOMode,
    playerId: number,
    card: Card,
  ) => {
    if (showResult) return;

    const setter =
      mode === 'high'
        ? setSelectedHighCards
        : setSelectedLowCards;

    setter((previous) => {
      const current =
        previous[playerId] || [];

      const alreadySelected =
        includesCard(
          current,
          card,
        );

      if (alreadySelected) {
        return {
          ...previous,
          [playerId]:
            current.filter(
              (selected) =>
                !sameCard(
                  selected,
                  card,
                ),
            ),
        };
      }

      if (current.length >= 2) {
        return previous;
      }

      return {
        ...previous,
        [playerId]: [
          ...current,
          card,
        ],
      };
    });

    setValidationMessage('');
  };

  const changeBigOMode = (
    mode: BigOMode,
  ) => {
    setActiveBigOMode(mode);
    setValidationMessage('');
  };

  const selectedWinnerIds = (
    selections: CardSelections,
  ): number[] => {
    return Object.entries(selections)
      .filter(
        ([, cards]) =>
          cards.length === 2,
      )
      .map(([playerId]) =>
        Number(playerId),
      )
      .sort((a, b) => a - b);
  };

  const hasIncompleteSelection = (
    selections: CardSelections,
  ): boolean => {
    return Object.values(
      selections,
    ).some(
      (cards) =>
        cards.length === 1,
    );
  };

  const validateUsedCards = (
    winnerIds: number[],
    selections: CardSelections,
    evaluationList:
      | HighEvaluation[]
      | LowEvaluation[],
  ): boolean => {
    return winnerIds.every(
      (playerId) => {
        const evaluation =
          evaluationList.find(
            (item) =>
              item.playerId ===
              playerId,
          );

        if (!evaluation) {
          return false;
        }

        return isValidBestHoleSelection(
          selections[playerId] ||
            [],
          evaluation
            .allBestHoleCardCombos,
        );
      },
    );
  };

  // ─────────────────────────────────────────────
  // Result helpers
  // ─────────────────────────────────────────────

  const getCorrectPair = (
    playerId: number,
    mode: BigOMode,
  ): Card[] => {
    const evaluationList =
      mode === 'high'
        ? evaluations
        : lowEvaluations;

    const evaluation =
      evaluationList.find(
        (item) =>
          item.playerId ===
          playerId,
      );

    const combos =
      evaluation
        ?.allBestHoleCardCombos ||
      [];

    if (combos.length === 0) {
      return [];
    }

    const userSelection =
      mode === 'high'
        ? selectedHighCards[
            playerId
          ] || []
        : selectedLowCards[
            playerId
          ] || [];

    const selectedIsValid =
      isValidBestHoleSelection(
        userSelection,
        combos,
      );

    if (selectedIsValid) {
      return userSelection;
    }

    return combos[0];
  };

  const getCardResultClass = (
    playerId: number,
    card: Card,
  ): string => {
    if (!showResult) {
      return '';
    }

    const mode =
      activeBigOMode;

    const userSelections =
      mode === 'high'
        ? selectedHighCards
        : selectedLowCards;

    const actualWinners =
      mode === 'high'
        ? bigOResult
            ?.actualHighWinners ||
          []
        : bigOResult
            ?.actualLowWinners ||
          [];

    const userPair =
      userSelections[
        playerId
      ] || [];

    const correctPair =
      actualWinners.includes(
        playerId,
      )
        ? getCorrectPair(
            playerId,
            mode,
          )
        : [];

    const userSelected =
      includesCard(
        userPair,
        card,
      );

    const correctSelected =
      includesCard(
        correctPair,
        card,
      );

    if (
      correctSelected
    ) {
      return '!ring-4 !ring-green-500 !border-green-500 !bg-green-50';
    }

    if (
      userSelected &&
      !correctSelected
    ) {
      return '!ring-4 !ring-red-500 !border-red-500 !bg-red-50';
    }

    return '';
  };

  // ─────────────────────────────────────────────
  // Submit
  // ─────────────────────────────────────────────

  const handleSubmit = () => {
    if (gameMode === 'big-o') {
      const userHighWinners = selectedWinnerIds(selectedHighCards);
      const userLowWinners = selectedWinnerIds(selectedLowCards);

      if (hasIncompleteSelection(selectedHighCards) || hasIncompleteSelection(selectedLowCards)) {
        setValidationMessage('每位選中的玩家必須選滿 2 張 Hole Cards。');
        return;
      }
      if (userHighWinners.length === 0) {
        setValidationMessage('HIGH 至少要選一位玩家的 2 張 Hole Cards。');
        return;
      }

      setTimerRunning(false);
      const actualHighWinners = determineWinners(evaluations);
      const actualLowWinners = determineLowWinners(lowEvaluations);
      const highWinnerCorrect = sameNumberSet(userHighWinners, actualHighWinners);
      const lowWinnerCorrect = sameNumberSet(userLowWinners, actualLowWinners);
      const highUsedCardsCorrect = highWinnerCorrect && validateUsedCards(actualHighWinners, selectedHighCards, evaluations);
      const lowUsedCardsCorrect = actualLowWinners.length === 0
        ? lowWinnerCorrect && userLowWinners.length === 0
        : lowWinnerCorrect && validateUsedCards(actualLowWinners, selectedLowCards, lowEvaluations);
      const overallCorrect = highWinnerCorrect && highUsedCardsCorrect && lowWinnerCorrect && lowUsedCardsCorrect;

      setBigOResult({
        overallCorrect, highWinnerCorrect, highUsedCardsCorrect,
        lowWinnerCorrect, lowUsedCardsCorrect, actualHighWinners, actualLowWinners,
      });
      setBigOHistory((previous) => [...previous, {
        timestamp: Date.now(), time: currentTime,
        highWinnerCorrect, highUsedCardsCorrect, lowWinnerCorrect, lowUsedCardsCorrect, overallCorrect,
      }].slice(-100));
      setShowResult(true);
      setActiveBigOMode('high');
      return;
    }

    setTimerRunning(false);
    const actualWinners = determineWinners(evaluations);
    let winnerCorrect = false;
    let usedCardsCorrect = false;

    if (gameMode === 'omaha') {
      const selectedWinnerIds = selectedWinnerIdsFromCards(standardSelectedCards, 2);
      if (selectedWinnerIds.length === 0) {
        setValidationMessage('至少選出一位玩家的 2 張 Hole Cards。');
        setTimerRunning(true);
        return;
      }
      const hasIncompletePair = Object.values(standardSelectedCards).some((cards) => cards.length === 1);
      if (hasIncompletePair) {
        setValidationMessage('每位已選取的玩家必須選滿 2 張 Hole Cards。');
        setTimerRunning(true);
        return;
      }
      winnerCorrect = sameNumberSet(selectedWinnerIds, actualWinners);
      usedCardsCorrect = winnerCorrect && actualWinners.every((playerId) => isValidBestHoleSelection(
        standardSelectedCards[playerId] || [],
        evaluations.find((item) => item.playerId === playerId)?.allBestHoleCardCombos,
      ));
    } else {
      const combinedSelections: CardSelections = Object.fromEntries(
        playerHands.map((_, index) => {
          const playerId = index + 1;
          return [playerId, getStandardSelectedCards(playerId)];
        }),
      );
      const selectedWinnerIds = selectedWinnerIdsFromCards(combinedSelections, 5);
      const hasIncompleteSelection = Object.entries(standardSelectedCards).some(
        ([playerId, cards]) => cards.length > 0 && (combinedSelections[Number(playerId)] || []).length !== 5,
      );
      if (selectedWinnerIds.length === 0 || hasIncompleteSelection || standardSelectedBoardCards.length === 0) {
        setValidationMessage('請選出贏家手牌，並將共用公牌選取一次，讓每位贏家合計選滿 5 張。');
        setTimerRunning(true);
        return;
      }
      winnerCorrect = sameNumberSet(selectedWinnerIds, actualWinners);
      usedCardsCorrect = winnerCorrect && actualWinners.every((playerId) => {
        const selected = combinedSelections[playerId] || [];
        const best = evaluations.find((item) => item.playerId === playerId)?.usedCards || [];
        return selected.length === 5 && best.length === 5 && selected.every((card) => includesCard(best, card));
      });
    }

    const result = { winnerCorrect, usedCardsCorrect, actualWinners };
    setStandardResult(result);
    const winningEvaluation = evaluations.find((item) => item.playerId === actualWinners[0]);
    setStandardHistory((previous) => [...previous, {
      timestamp: Date.now(), mode: gameMode, time: currentTime,
      winnerCorrect, usedCardsCorrect,
      winningHandRank: winningEvaluation?.rank ?? 1,
      winningHandName: winningEvaluation?.name ?? 'Unknown',
      isChop: actualWinners.length > 1,
    }].slice(-100));
    setShowResult(true);
  };

  const winners =
    showResult
      ? determineWinners(
          evaluations,
        )
      : [];

  // ─────────────────────────────────────────────
  // BIG O
  // ─────────────────────────────────────────────

  if (gameMode === 'big-o') {
    const highCorrect =
      Boolean(
        bigOResult?.highWinnerCorrect &&
        bigOResult?.highUsedCardsCorrect,
      );

    const lowCorrect =
      Boolean(
        bigOResult?.lowWinnerCorrect &&
        bigOResult?.lowUsedCardsCorrect,
      );

    return (
      <div className="hand-strength-board hand-strength-board-bigo h-[100svh] overflow-hidden bg-black text-white relative">
        <div className="absolute inset-0 bg-gradient-to-br from-neutral-950 via-black to-neutral-950" />

        <div className="relative z-10 h-full flex flex-col px-2 pt-[max(6px,env(safe-area-inset-top))] pb-[max(6px,env(safe-area-inset-bottom))]">

          {/* HIGH / LOW */}
          <div className="flex items-center gap-2 shrink-0">
            <Button
              data-testid="button-back"
              onClick={onBack}
              size="icon"
              variant="secondary"
              className="h-9 w-9 rounded-full shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </Button>

            <div className="grid grid-cols-2 gap-2 flex-1">
              <Button
                type="button"
                onClick={() =>
                  changeBigOMode(
                    'high',
                  )
                }
                className={
                  activeBigOMode ===
                  'high'
                    ? 'h-9 bg-yellow-500 hover:bg-yellow-500 text-black font-semibold'
                    : 'h-9 bg-white/10 hover:bg-white/15 text-white'
                }
              >
                HIGH
                {showResult &&
                  bigOResult && (
                    <span className="ml-2">
                      {bigOResult.highWinnerCorrect &&
                      bigOResult.highUsedCardsCorrect
                        ? '✓'
                        : '✕'}
                    </span>
                  )}
              </Button>

              <Button
                type="button"
                onClick={() =>
                  changeBigOMode(
                    'low',
                  )
                }
                className={
                  activeBigOMode ===
                  'low'
                    ? 'h-9 bg-blue-500 hover:bg-blue-500 text-white font-semibold'
                    : 'h-9 bg-white/10 hover:bg-white/15 text-white'
                }
              >
                LOW

                {showResult &&
                  bigOResult && (
                    <span className="ml-2">
                      {bigOResult.lowWinnerCorrect &&
                      bigOResult.lowUsedCardsCorrect
                        ? '✓'
                        : '✕'}
                    </span>
                  )}
              </Button>
            </div>

            {showResult ? (
              <Button
                onClick={dealCards}
                size="icon"
                variant="secondary"
                className="h-9 w-9 rounded-full shrink-0"
              >
                <RotateCcw className="w-5 h-5" />
              </Button>
            ) : (
              <div className="h-9 w-9 shrink-0" />
            )}
          </div>

          {/* TIMER */}
          {!showResult && (
            <div className="flex justify-center shrink-0 py-1">
              <Timer
                isRunning={
                  timerRunning
                }
                onTimeUpdate={(time) =>
                  setCurrentTime(
                    time,
                  )
                }
                className="!text-sm !px-3 !py-1"
              />
            </div>
          )}

          {/* RESULT SUMMARY */}
          {showResult &&
            bigOResult && (
              <div className="shrink-0 pt-1 pb-1">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveBigOMode(
                        'high',
                      )
                    }
                    className={[
                      'rounded-lg border-2 px-2 py-1.5 text-left',
                      highCorrect
                        ? 'bg-green-950/80 border-green-500'
                        : 'bg-red-950/80 border-red-500',
                      activeBigOMode ===
                      'high'
                        ? 'ring-2 ring-white/40'
                        : '',
                    ].join(' ')}
                  >
                    <div
                      className={[
                        'text-sm font-bold',
                        highCorrect
                          ? 'text-green-300'
                          : 'text-red-300',
                      ].join(' ')}
                    >
                      HIGH{' '}
                      {highCorrect
                        ? '✓'
                        : '✕'}
                    </div>

                    <div className="mt-0.5 text-[10px] text-white/90">
                      Winner{' '}
                      {bigOResult.highWinnerCorrect
                        ? '✓'
                        : '✕'}

                      <span className="mx-1 text-white/30">
                        |
                      </span>

                      Used{' '}
                      {bigOResult.highUsedCardsCorrect
                        ? '✓'
                        : '✕'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveBigOMode(
                        'low',
                      )
                    }
                    className={[
                      'rounded-lg border-2 px-2 py-1.5 text-left',
                      lowCorrect
                        ? 'bg-green-950/80 border-green-500'
                        : 'bg-red-950/80 border-red-500',
                      activeBigOMode ===
                      'low'
                        ? 'ring-2 ring-white/40'
                        : '',
                    ].join(' ')}
                  >
                    <div
                      className={[
                        'text-sm font-bold',
                        lowCorrect
                          ? 'text-green-300'
                          : 'text-red-300',
                      ].join(' ')}
                    >
                      LOW{' '}
                      {lowCorrect
                        ? '✓'
                        : '✕'}
                    </div>

                    <div className="mt-0.5 text-[10px] text-white/90">
                      Winner{' '}
                      {bigOResult.lowWinnerCorrect
                        ? '✓'
                        : '✕'}

                      <span className="mx-1 text-white/30">
                        |
                      </span>

                      Used{' '}
                      {bigOResult.lowUsedCardsCorrect
                        ? '✓'
                        : '✕'}
                    </div>
                  </button>
                </div>

                <div className="mt-1 flex items-center justify-between px-1 text-[10px]">
                  <div>
                    <span className="text-green-400">
                      綠框＝正確
                    </span>

                    <span className="mx-2 text-white/25">
                      |
                    </span>

                    <span className="text-red-400">
                      紅框＝妳選錯
                    </span>
                  </div>

                  <div className="text-white/45">
                    {currentTime.toFixed(
                      1,
                    )}
                    s
                  </div>
                </div>

                {(() => {
                  const metrics = [
                    { key: 'highWinnerCorrect', label: 'HIGH Winner', correct: bigOHistory.filter((item) => item.highWinnerCorrect).length, errors: bigOHistory.filter((item) => !item.highWinnerCorrect).length },
                    { key: 'highUsedCardsCorrect', label: 'HIGH Used Cards', correct: bigOHistory.filter((item) => item.highUsedCardsCorrect).length, errors: bigOHistory.filter((item) => !item.highUsedCardsCorrect).length },
                    { key: 'lowWinnerCorrect', label: 'LOW Winner', correct: bigOHistory.filter((item) => item.lowWinnerCorrect).length, errors: bigOHistory.filter((item) => !item.lowWinnerCorrect).length },
                    { key: 'lowUsedCardsCorrect', label: 'LOW Used Cards', correct: bigOHistory.filter((item) => item.lowUsedCardsCorrect).length, errors: bigOHistory.filter((item) => !item.lowUsedCardsCorrect).length },
                  ];
                  const weakest = [...metrics].sort((a, b) => b.errors - a.errors)[0];
                  const total = bigOHistory.length;
                  const accuracy = total ? Math.round(bigOHistory.filter((item) => item.overallCorrect).length / total * 100) : 0;
                  return (
                    <div className="mt-2 rounded-lg border border-white/15 bg-black/25 px-2 py-2">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[11px] font-semibold text-amber-200">本次錯誤分析・累積弱點</span>
                        <span className="text-[10px] text-white/55">{total} 題紀錄 · 整題正確率 {accuracy}%</span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                        {metrics.map((metric) => (
                          <div key={metric.key} className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="text-white/70">{metric.label}</span>
                            <span className={metric.errors > 0 ? 'text-red-300' : 'text-green-300'}>
                              {metric.errors} 次錯誤
                            </span>
                          </div>
                        ))}
                      </div>
                      {total > 0 && weakest.errors > 0 && (
                        <div className="mt-2 border-t border-white/10 pt-2 text-[10px] text-amber-100">
                          優先補強：{weakest.label}（累積 {weakest.errors} 次錯誤）。系統已依這項弱點提高相關情境的抽題權重。
                        </div>
                      )}
                      {total === 0 && (
                        <div className="mt-1 text-[10px] text-white/45">完成作答後，系統會累積四項能力指標。</div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

          {/* HANDS */}
          <div className="flex-1 min-h-0 flex flex-col justify-center">

            <div className="flex flex-col gap-[clamp(22px,3.2svh,30px)]">
              {playerHands.map(
                (hand, index) => {
                  const playerId =
                    index + 1;

                  const highSelection =
                    selectedHighCards[
                      playerId
                    ] || [];

                  const lowSelection =
                    selectedLowCards[
                      playerId
                    ] || [];

                  return (
                    <div
                      key={playerId}
                      className="flex items-center gap-2"
                    >
                      <div className="w-10 shrink-0 text-center text-[11px] text-white/60">
                        P{playerId}
                      </div>

                      <div className="flex flex-1 justify-center gap-[clamp(10px,2.6vw,14px)]">
                        {hand.map(
                          (
                            card,
                            cardIndex,
                          ) => (
                            <PlayingCard
                              key={`${playerId}-${cardIndex}`}
                              card={
                                card
                              }
                              size="bigOHand"
                              clickable={
                                !showResult
                              }
                              onClick={() =>
                                updateSelection(
                                  activeBigOMode,
                                  playerId,
                                  card,
                                )
                              }
                              selectedHigh={
                                !showResult &&
                                highSelection.some(
                                  (
                                    selected,
                                  ) =>
                                    sameCard(
                                      selected,
                                      card,
                                    ),
                                )
                              }
                              selectedLow={
                                !showResult &&
                                lowSelection.some(
                                  (
                                    selected,
                                  ) =>
                                    sameCard(
                                      selected,
                                      card,
                                    ),
                                )
                              }
                              className={
                                getCardResultClass(
                                  playerId,
                                  card,
                                )
                              }
                            />
                          ),
                        )}
                      </div>
                    </div>
                  );
                },
              )}
            </div>

            {/* BOARD SEPARATION */}
            <div className="h-[clamp(10px,1.6svh,18px)] shrink-0" />

            {/* BOARD */}
            <div className="border-t border-white/20 pt-[clamp(7px,1.05svh,11px)]">
              <div className="flex items-center gap-2">
                <div className="w-10 shrink-0 text-center text-[9px] font-semibold tracking-wide text-white/65">
                  BOARD
                </div>

                <div className="flex flex-1 justify-center gap-[clamp(9px,2.2vw,14px)]">
                  {communityCards.map(
                    (
                      card,
                      index,
                    ) => (
                      <PlayingCard
                        key={`board-${index}`}
                        card={card}
                        size="board"
                      />
                    ),
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* VALIDATION */}
          {validationMessage &&
            !showResult && (
              <div className="shrink-0 text-center text-[11px] text-red-400 py-1">
                {validationMessage}
              </div>
            )}

          {/* BOTTOM */}
          {!showResult ? (
            <Button
              type="button"
              data-testid="button-submit"
              onClick={
                handleSubmit
              }
              className="shrink-0 h-11 w-full bg-white text-black hover:bg-white/90 font-semibold"
            >
              <Check className="w-4 h-4 mr-2" />
              SUBMIT
            </Button>
          ) : (
            <Button
              type="button"
              onClick={
                dealCards
              }
              className="shrink-0 h-11 w-full bg-green-600 hover:bg-green-700 text-white font-semibold"
            >
              NEXT HAND
            </Button>
          )}
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────
  // HOLD'EM / OMAHA — Big O visual and submit layout
  // ─────────────────────────────────────────  // ─────────────────────────────────────────────
  // HOLD'EM / OMAHA — Big O visual and submit layout
  // ─────────────────────────────────────────────

  const standardAttempts = standardHistory.filter((item) => item.mode === gameMode);
  const standardErrors = standardAttempts.filter((item) => !item.winnerCorrect || !item.usedCardsCorrect);
  const standardAccuracy = standardAttempts.length
    ? Math.round(standardAttempts.filter((item) => item.winnerCorrect && item.usedCardsCorrect).length / standardAttempts.length * 100)
    : 0;
  const winnerErrors = standardAttempts.filter((item) => !item.winnerCorrect).length;
  const usedCardErrors = standardAttempts.filter((item) => !item.usedCardsCorrect).length;
  const chopErrors = standardAttempts.filter((item) => !item.winnerCorrect && item.isChop).length;
  const rankStats = Array.from(new Set(standardErrors.map((item) => item.winningHandName)))
    .map((name) => ({ name, errors: standardErrors.filter((item) => item.winningHandName === name).length }))
    .sort((a, b) => b.errors - a.errors);

  return (
    <div className="hand-strength-board hand-strength-board-bigo h-[100svh] overflow-hidden bg-black text-white relative">
      <div className="absolute inset-0 bg-gradient-to-br from-neutral-950 via-black to-neutral-950" />
      <div className="relative z-10 h-full flex flex-col px-2 pt-[max(6px,env(safe-area-inset-top))] pb-[max(6px,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2 shrink-0">
          <Button data-testid="button-back" onClick={onBack} size="icon" variant="secondary" className="h-9 w-9 rounded-full shrink-0">
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <div className="flex-1 text-center text-sm font-semibold tracking-wide">
            {gameMode === 'omaha' ? 'OMAHA' : "HOLD’EM"}
          </div>
          {showResult ? (
            <Button onClick={dealCards} size="icon" variant="secondary" className="h-9 w-9 rounded-full shrink-0">
              <RotateCcw className="w-5 h-5" />
            </Button>
          ) : <div className="h-9 w-9 shrink-0" />}
        </div>

        {!showResult && (
          <div className="flex justify-center shrink-0 py-1">
            <Timer isRunning={timerRunning} onTimeUpdate={setCurrentTime} className="!text-sm !px-3 !py-1" />
          </div>
        )}

        {showResult && standardResult && (
          <div className="shrink-0 pt-2 pb-1">
            <div className="grid grid-cols-2 gap-2">
              <div className={standardResult.winnerCorrect ? 'rounded-lg border border-green-500 bg-green-950/70 px-2 py-1.5' : 'rounded-lg border border-red-500 bg-red-950/70 px-2 py-1.5'}>
                <div className="text-sm font-bold">WINNER {standardResult.winnerCorrect ? '✓' : '✕'}</div>
                <div className="text-[10px] text-white/75">勝負判斷</div>
              </div>
              <div className={standardResult.usedCardsCorrect ? 'rounded-lg border border-green-500 bg-green-950/70 px-2 py-1.5' : 'rounded-lg border border-red-500 bg-red-950/70 px-2 py-1.5'}>
                <div className="text-sm font-bold">USED CARDS {standardResult.usedCardsCorrect ? '✓' : '✕'}</div>
                <div className="text-[10px] text-white/75">選牌正確性</div>
              </div>
            </div>
            <div className="mt-1 flex items-center justify-between px-1 text-[10px] text-white/55">
              <span>綠框＝正確　|　紅框＝選錯</span>
              <span>{currentTime.toFixed(1)}s</span>
            </div>
            <div className="mt-2 rounded-lg border border-white/15 bg-black/25 px-2 py-2">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-semibold text-amber-200">錯誤分析・累積弱點</span>
                <span className="text-[10px] text-white/55">{standardAttempts.length} 題紀錄 · 正確率 {standardAccuracy}%</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
                <div className="flex justify-between"><span className="text-white/70">Winner 判斷</span><span className="text-red-300">{winnerErrors} 次錯誤</span></div>
                <div className="flex justify-between"><span className="text-white/70">Used Cards 選牌</span><span className="text-red-300">{usedCardErrors} 次錯誤</span></div>
                <div className="flex justify-between"><span className="text-white/70">Chop 情境</span><span className="text-red-300">{chopErrors} 次錯誤</span></div>
              </div>
              {rankStats.length > 0 && (
                <div className="mt-2 border-t border-white/10 pt-2 text-[10px]">
                  <div className="mb-1 text-white/55">常出錯的獲勝牌型</div>
                  {rankStats.slice(0, 3).map((item) => (
                    <div key={item.name} className="flex justify-between py-0.5"><span>{item.name}</span><span className="text-red-300">{item.errors} 次</span></div>
                  ))}
                  <div className="mt-1 text-amber-100">下一手會提高相關牌型、Winner 與選牌弱點情境的出題比重。</div>
                </div>
              )}
              {standardAttempts.length === 0 && <div className="mt-1 text-[10px] text-white/45">完成作答後，系統會累積 Winner 與 Used Cards 兩項能力指標。</div>}
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 flex flex-col justify-center overflow-y-auto py-2">
          {/* PLAYER HOLE CARDS — same row arrangement as Big O */}
          <div className="flex flex-col gap-[clamp(22px,3.2svh,30px)]">
            {playerHands.map((hand, index) => {
              const playerId = index + 1;
              const selected = standardSelectedCards[playerId] || [];
              const isActive = activeStandardPlayerId === playerId;
              return (
                <div key={playerId} className={`flex items-center gap-2 rounded-lg px-1 py-1 ${isActive && gameMode === 'holdem' && !showResult ? 'bg-white/[0.06]' : ''}`}>
                  <button
                    type="button"
                    disabled={showResult}
                    onClick={() => setActiveStandardPlayerId(playerId)}
                    className={`w-10 shrink-0 text-center text-[11px] font-semibold ${isActive ? 'text-amber-200' : 'text-white/60'}`}
                  >
                    P{playerId}
                  </button>
                  <div className="flex flex-1 justify-center gap-[clamp(14px,3.5vw,18px)]">
                    {hand.map((card, cardIndex) => (
                      <PlayingCard
                        key={`p${playerId}-hole-${cardIndex}`}
                        card={card}
                        size="bigOHand"
                        clickable={!showResult}
                        onClick={() => updateStandardSelection(playerId, card)}
                        selectedHigh={!showResult && selected.some((item) => sameCard(item, card))}
                        className={getStandardCardClass(playerId, card)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* BOARD — shared bottom row, matching Big O */}
          <div className="h-[clamp(10px,1.6svh,18px)] shrink-0" />
          <div className="border-t border-white/20 pt-[clamp(7px,1.05svh,11px)]">
            <div className="flex items-center gap-2">
              <div className="w-10 shrink-0 text-center text-[9px] font-semibold tracking-wide text-white/65">
                BOARD
              </div>
              <div className="flex flex-1 justify-center gap-[clamp(9px,2.2vw,14px)]">
                {communityCards.map((card, cardIndex) => (
                  <div key={`shared-board-hit-${cardIndex}`} className="relative z-10 shrink-0 p-0.5">
                    <PlayingCard
                      card={card}
                      size="board"
                      clickable={!showResult && gameMode === 'holdem'}
                      onClick={() => updateStandardBoardSelection(card)}
                      selectedHigh={!showResult && gameMode === 'holdem' && standardSelectedBoardCards.some((item) => sameCard(item, card))}
                      className={showResult ? getStandardCardClass(standardResult?.actualWinners[0] || 1, card) : ''}
                    />
                  </div>
                ))}
              </div>
            </div>
            {gameMode === 'holdem' && (
              <div className="mt-1 text-center text-[9px] text-white/45">
                共用公牌：{standardSelectedBoardCards.length}/5
              </div>
            )}
          </div>
          <div className="mt-2 flex justify-center gap-4 text-[9px] text-white/40">
            {playerHands.map((_, index) => {
              const playerId = index + 1;
              return (
                <span key={playerId}>
                  P{playerId}: {getStandardSelectedCards(playerId).length}/{gameMode === 'omaha' ? 2 : 5}
                  {showResult && standardResult?.actualWinners.includes(playerId) ? ' · WINNER' : ''}
                </span>
              );
            })}
          </div>
        </div>

        {validationMessage && !showResult && (
          <div className="shrink-0 text-center text-[11px] text-red-400 py-1">{validationMessage}</div>
        )}

        {!showResult ? (
          <Button
            type="button"
            data-testid="button-submit"
            onClick={handleSubmit}
            className="shrink-0 h-11 w-full bg-white text-black hover:bg-white/90 font-semibold"
          >
            <Check className="w-4 h-4 mr-2" /> SUBMIT
          </Button>
        ) : (
          <Button onClick={dealCards} className="shrink-0 h-11 w-full bg-green-600 hover:bg-green-700 text-white font-semibold">
            NEXT HAND
          </Button>
        )}
      </div>
    </div>
  );
}
