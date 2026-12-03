import { _decorator, Component, Node, Label, Prefab, instantiate, Color, Button, Sprite, tween, v3 } from 'cc';
import { Card, createDeck, shuffle, formatRank, evaluateHand, calcHandScore, RELICS } from './Cards';
import { initShareMenu, wxLogin, shareScore, showRewardedAd, vibrateShort } from './WxSdk';
const { ccclass, property } = _decorator;

@ccclass('Game')
export class Game extends Component {
    @property(Prefab) cardPrefab: Prefab = null!;
    @property(Node) handArea: Node = null!;
    @property(Label) scoreLabel: Label = null!;
    @property(Label) handLabel: Label = null!;
    @property(Label) tipLabel: Label = null!;
    @property(Node) resultPanel: Node = null!;
    @property(Label) finalScoreLabel: Label = null!;
    @property(Label) rerollLabel: Label = null!;

    deck: Card[] = [];
    hand: Card[] = [];
    selectedIds = new Set<number>();

    targetScore = 0;   // 实际累计总分
    displayScore = 0;  // 屏幕上滚动逼近的显示分
    handsLeft = 3;     // 一局 3 手
    rerollsLeft = 3;   // 每局限制重抽 3 次

    start() {
        initShareMenu();
        wxLogin()
            .then((code) => console.log('[WxSdk] 登录 code =', code))
            .catch((err) => console.warn('[WxSdk] 登录失败:', err));
        this.startGame();
    }

    startGame() {
        this.targetScore = 0;
        this.displayScore = 0;
        this.handsLeft = 3;
        this.rerollsLeft = 3;
        this.resultPanel.active = false;
        this.scoreLabel.string = '总分: 0';
        this.handLabel.string = '剩余手数: 3';
        this.updateRerollLabel();
        this.tipLabel.string = '从 7 张牌中选 5 张出牌（自带构筑：对子×2 / 同花+60 / 尾手×1.5）';
        this.deck = shuffle(createDeck());
        this.dealHand();
    }

    dealHand() {
        this.handArea.removeAllChildren();
        this.selectedIds.clear();
        if (this.deck.length < 7) {
            this.deck = shuffle(createDeck());
        }
        this.hand = this.deck.splice(0, 7);

        for (const card of this.hand) {
            const node = instantiate(this.cardPrefab);
            const rankLabel = node.getChildByName('RankLabel')?.getComponent(Label);
            const suitLabel = node.getChildByName('SuitLabel')?.getComponent(Label);
            if (rankLabel) rankLabel.string = formatRank(card.rank);
            if (suitLabel) suitLabel.string = card.suit;

            // 红桃/方块用红色，黑桃/梅花用黑色
            const isRed = card.suit === '♥' || card.suit === '♦';
            const col = isRed ? new Color(200, 35, 35, 255) : new Color(30, 30, 30, 255);
            if (rankLabel) rankLabel.color = col;
            if (suitLabel) suitLabel.color = col;

            node.on(Button.EventType.CLICK, () => {
                this.onCardTap(card.id, node);
            }, this);

            this.handArea.addChild(node);
        }
    }

    onCardTap(cardId: number, cardNode: Node) {
        if (this.handsLeft <= 0) return;

        const isSelected = !this.selectedIds.has(cardId);
        if (isSelected && this.selectedIds.size >= 5) {
            this.tipLabel.string = '最多只能选 5 张牌，请先取消一张再选';
            return;
        }
        if (isSelected) {
            this.selectedIds.add(cardId);
        } else {
            this.selectedIds.delete(cardId);
        }

        // 手感细节：选中上浮而不只变色，因为手机上手指会挡住牌下半部分
        tween(cardNode).stop();
        tween(cardNode)
            .to(0.08, { position: v3(cardNode.position.x, isSelected ? 26 : 0, 0) })
            .start();

        const bg = cardNode.getComponent(Sprite);
        if (bg) {
            bg.color = isSelected ? new Color(255, 245, 195, 255) : new Color(255, 255, 255, 255);
        }
        vibrateShort();
        this.updateSelectionPreview();
    }

    private updateSelectionPreview() {
        if (this.selectedIds.size !== 5) {
            this.tipLabel.string = `已选 ${this.selectedIds.size}/5 张牌（选满 5 张预览牌型与得分）`;
            return;
        }
        const picked = this.hand.filter((c) => this.selectedIds.has(c.id));
        const handRes = evaluateHand(picked);
        const breakdown = calcHandScore(handRes, RELICS, this.handsLeft);
        const relicText = breakdown.appliedRelics.length > 0
            ? ` | 触发: ${breakdown.appliedRelics.join(' + ')}`
            : '';
        this.tipLabel.string = `预览: ${handRes.label} | 预计 +${breakdown.finalScore}${relicText}`;
    }

    onPlay() {
        if (this.handsLeft <= 0) return;
        if (this.selectedIds.size !== 5) {
            this.tipLabel.string = `请先选满 5 张牌再出牌（已选 ${this.selectedIds.size}/5）`;
            return;
        }

        const picked = this.hand.filter((c) => this.selectedIds.has(c.id));
        const handRes = evaluateHand(picked);
        const breakdown = calcHandScore(handRes, RELICS, this.handsLeft);

        this.targetScore += breakdown.finalScore;
        this.handsLeft -= 1;
        this.handLabel.string = `剩余手数: ${this.handsLeft}`;
        vibrateShort();

        const relicText = breakdown.appliedRelics.length > 0
            ? ` | 触发: ${breakdown.appliedRelics.join(' + ')}`
            : '';
        this.tipLabel.string = `${handRes.label} +${breakdown.finalScore}${relicText}`;

        if (this.handsLeft <= 0) {
            this.handArea.removeAllChildren();
            this.finalScoreLabel.string = `本局最终得分: ${this.targetScore}`;
            this.resultPanel.active = true;
        } else {
            this.dealHand();
        }
    }

    onReroll() {
        if (this.handsLeft <= 0) return;
        if (this.rerollsLeft <= 0) {
            this.tipLabel.string = '本局重抽次数已用完！';
            return;
        }

        this.rerollsLeft -= 1;
        this.updateRerollLabel();
        this.dealHand();
        this.tipLabel.string = `已重抽一手新牌（剩余重抽: ${this.rerollsLeft} 次）`;
    }

    private updateRerollLabel() {
        if (this.rerollLabel) {
            this.rerollLabel.string = `重抽 (${this.rerollsLeft})`;
        }
    }

    /** 结算面板「炫耀战绩 / 分享」按钮可绑此方法 */
    onShareScore() {
        shareScore(this.targetScore);
    }

    /** 激励视频换 +1 次重抽（按钮可绑此方法） */
    async onAdAddReroll() {
        this.tipLabel.string = '正在拉起激励视频...';
        const isEnded = await showRewardedAd();
        // 异步回来前如果节点已被销毁/切场景，必须拦截，防止空引用报错
        if (!this.isValid) return;

        if (!isEnded) {
            this.tipLabel.string = '未完整观看广告，未能获得额外重抽次数';
            return;
        }
        this.rerollsLeft += 1;
        this.updateRerollLabel();
        this.tipLabel.string = `广告奖励到账！重抽次数 +1（当前 ${this.rerollsLeft} 次）`;
    }

    update(dt: number) {
        if (this.displayScore >= this.targetScore) return;
        const diff = this.targetScore - this.displayScore;
        const step = Math.max(1, Math.ceil(diff * Math.min(1, dt * 8)));
        this.displayScore = Math.min(this.targetScore, this.displayScore + step);
        this.scoreLabel.string = `总分: ${this.displayScore}`;
    }
}
