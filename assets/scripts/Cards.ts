// 纯逻辑层：零 cc / wx 导入，既可在 Node 单测，也可直接复用到权威服务端做防作弊校验

export type Suit = '♠' | '♥' | '♦' | '♣';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
    id: number;
    suit: Suit;
    rank: Rank;
}

export type HandType =
    | 'ROYAL_FLUSH'
    | 'STRAIGHT_FLUSH'
    | 'FOUR_OF_A_KIND'
    | 'FULL_HOUSE'
    | 'FLUSH'
    | 'STRAIGHT'
    | 'THREE_OF_A_KIND'
    | 'TWO_PAIR'
    | 'ONE_PAIR'
    | 'HIGH_CARD';

export interface HandResult {
    type: HandType;
    label: string;
    baseScore: number;
}

export interface Relic {
    id: string;
    name: string;
    description: string;
}

export interface ScoreBreakdown {
    baseScore: number;
    bonusAdded: number;
    multiplier: number;
    finalScore: number;
    appliedRelics: string[];
}

const SUITS: readonly Suit[] = ['♠', '♥', '♦', '♣'];
const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export const RELICS: readonly Relic[] = [
    { id: 'pair_x2', name: '成双成对', description: '对子或两对时，倍率 ×2' },
    { id: 'flush_plus60', name: '同花染色', description: '同花 / 同花顺 / 皇家同花顺基础分 +60' },
    { id: 'last_hand_x1_5', name: '背水一战', description: '最后一手（剩余 1 手）倍率 ×1.5' },
];

export function createDeck(): Card[] {
    const deck: Card[] = [];
    let id = 1;
    for (const suit of SUITS) {
        for (const rank of RANKS) {
            deck.push({ id: id++, suit, rank });
        }
    }
    return deck;
}

/**
 * Fisher-Yates 洗牌；传入 seed 时退化为确定性伪随机（LCG）。
 * 对应 JD 帧同步考点：同种子 + 同算法 => 跨端发牌序列完全一致。
 */
export function shuffle(deck: readonly Card[], seed?: number): Card[] {
    const copy = deck.map((c) => ({ ...c }));
    let state = seed === undefined ? Math.floor(Math.random() * 0x7fffffff) : (seed >>> 0) || 1;
    const nextRand = () => {
        if (seed === undefined) return Math.random();
        state = (1664525 * state + 1013904223) >>> 0;
        return state / 0x100000000;
    };

    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(nextRand() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

export function formatRank(rank: Rank): string {
    const map: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
    return map[rank] ?? String(rank);
}

export function formatCard(card: Card): string {
    return `${card.suit}${formatRank(card.rank)}`;
}

/**
 * 5 张牌牌型判定。
 * 面试三大易错点：
 * 1) 必须先对点数去重且长度等于 5，再判顺子（防 AA234 误判）；
 * 2) 必须同时支持 A2345（A 当 1）与 10JQKA（A 当 14）；
 * 3) 判定顺序必须从强到弱，保证皇家同花顺 / 同花顺不被同花或顺子抢先命中。
 */
export function evaluateHand(cards: readonly Card[]): HandResult {
    if (cards.length !== 5) {
        throw new Error(`evaluateHand 需要恰好 5 张牌，当前收到 ${cards.length} 张`);
    }

    const rankCounts = new Map<Rank, number>();
    for (const card of cards) {
        rankCounts.set(card.rank, (rankCounts.get(card.rank) ?? 0) + 1);
    }

    const counts = Array.from(rankCounts.values()).sort((a, b) => b - a);
    const isFlush = cards.every((c) => c.suit === cards[0].suit);

    const uniqueRanks = Array.from(rankCounts.keys()).sort((a, b) => a - b);
    const isNormalStraight = uniqueRanks.length === 5 && uniqueRanks[4] - uniqueRanks[0] === 4;
    const isWheelStraight =
        uniqueRanks.length === 5 &&
        uniqueRanks[0] === 2 &&
        uniqueRanks[1] === 3 &&
        uniqueRanks[2] === 4 &&
        uniqueRanks[3] === 5 &&
        uniqueRanks[4] === 14;
    const isStraight = isNormalStraight || isWheelStraight;
    const isRoyal = isFlush && isNormalStraight && uniqueRanks[0] === 10;

    if (isRoyal) return { type: 'ROYAL_FLUSH', label: '皇家同花顺', baseScore: 300 };
    if (isFlush && isStraight) return { type: 'STRAIGHT_FLUSH', label: '同花顺', baseScore: 220 };
    if (counts[0] === 4) return { type: 'FOUR_OF_A_KIND', label: '四条', baseScore: 160 };
    if (counts[0] === 3 && counts[1] === 2) return { type: 'FULL_HOUSE', label: '葫芦', baseScore: 120 };
    if (isFlush) return { type: 'FLUSH', label: '同花', baseScore: 90 };
    if (isStraight) return { type: 'STRAIGHT', label: '顺子', baseScore: 75 };
    if (counts[0] === 3) return { type: 'THREE_OF_A_KIND', label: '三条', baseScore: 55 };
    if (counts[0] === 2 && counts[1] === 2) return { type: 'TWO_PAIR', label: '两对', baseScore: 35 };
    if (counts[0] === 2) return { type: 'ONE_PAIR', label: '一对', baseScore: 20 };
    return { type: 'HIGH_CARD', label: '高牌', baseScore: 10 };
}

export function calcHandScore(
    hand: HandResult,
    ownedRelics: readonly Relic[],
    handsLeft: number,
): ScoreBreakdown {
    let bonusAdded = 0;
    let multiplier = 1;
    const appliedRelics: string[] = [];
    const has = (id: string) => ownedRelics.some((r) => r.id === id);

    if (has('flush_plus60') && (hand.type === 'FLUSH' || hand.type === 'STRAIGHT_FLUSH' || hand.type === 'ROYAL_FLUSH')) {
        bonusAdded += 60;
        appliedRelics.push('同花染色(+60)');
    }
    if (has('pair_x2') && (hand.type === 'ONE_PAIR' || hand.type === 'TWO_PAIR')) {
        multiplier *= 2;
        appliedRelics.push('成双成对(×2)');
    }
    if (has('last_hand_x1_5') && handsLeft === 1) {
        multiplier *= 1.5;
        appliedRelics.push('背水一战(×1.5)');
    }

    const finalScore = Math.round((hand.baseScore + bonusAdded) * multiplier);
    return {
        baseScore: hand.baseScore,
        bonusAdded,
        multiplier,
        finalScore,
        appliedRelics,
    };
}
