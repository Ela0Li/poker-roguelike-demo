// 微信小游戏平台能力封装层（零 cc 依赖，浏览器/Node 预览安全降级不报错）

interface WxCloseRes {
    isEnded: boolean;
}

interface WxRewardedVideoAd {
    show(): Promise<void>;
    load(): Promise<void>;
    onClose(cb: (res: WxCloseRes) => void): void;
    offClose(cb: (res: WxCloseRes) => void): void;
    onError(cb: (err: unknown) => void): void;
    offError(cb: (err: unknown) => void): void;
}

interface WxMiniGameApi {
    showShareMenu?(opts: { withShareTicket?: boolean; menus?: string[] }): void;
    shareAppMessage?(opts: { title: string; query?: string }): void;
    login?(opts: { success: (res: { code: string }) => void; fail: (err: unknown) => void }): void;
    createRewardedVideoAd?(opts: { adUnitId: string }): WxRewardedVideoAd;
    vibrateShort?(opts: { type: 'light' | 'medium' | 'heavy' }): void;
}

function getWx(): WxMiniGameApi | undefined {
    const g = globalThis as Record<string, unknown>;
    return typeof g.wx !== 'undefined' ? (g.wx as WxMiniGameApi) : undefined;
}

/** 开启右上角「转发」菜单 */
export function initShareMenu(): void {
    const wxApi = getWx();
    wxApi?.showShareMenu?.({
        withShareTicket: true,
        menus: ['shareAppMessage', 'shareTimeline'],
    });
}

/** 把回调式 wx.login 包成 Promise：拿 code 后在真实项目里发给服务端换 openid */
export function wxLogin(): Promise<string> {
    const wxApi = getWx();
    if (!wxApi?.login) {
        console.log('[WxSdk] 浏览器预览模式，返回模拟登录 code');
        return Promise.resolve('mock_browser_code');
    }
    return new Promise((resolve, reject) => {
        wxApi.login!({
            success: (res) => resolve(res.code),
            fail: (err) => reject(err),
        });
    });
}

/** 主动拉起微信转发卡片 */
export function shareScore(score: number): void {
    const title = `我在牌型构筑里打出了 ${score} 分，来试试你的手气！`;
    const wxApi = getWx();
    if (!wxApi?.shareAppMessage) {
        console.log('[WxSdk] 模拟分享卡片:', title);
        return;
    }
    wxApi.shareAppMessage({ title, query: `fromScore=${score}` });
}

/**
 * 拉起激励视频广告：
 * - 每次绑定前先 offClose/offError，防止重复注册导致关闭一次发多次奖（微信 SDK 常见坑）
 * - 依据 res.isEnded 判断是否完整看完；真上线时还需由服务端校验后再发奖
 */
export function showRewardedAd(adUnitId = 'adunit-demo-placeholder'): Promise<boolean> {
    const wxApi = getWx();
    if (!wxApi?.createRewardedVideoAd) {
        console.log('[WxSdk] 浏览器预览模式，模拟完整看完激励视频 (isEnded=true)');
        return new Promise((resolve) => setTimeout(() => resolve(true), 200));
    }

    const ad = wxApi.createRewardedVideoAd({ adUnitId });
    return new Promise((resolve) => {
        const onClose = (res: WxCloseRes) => {
            cleanup();
            resolve(Boolean(res && res.isEnded));
        };
        const onError = (err: unknown) => {
            console.warn('[WxSdk] 激励视频加载/播放失败:', err);
            cleanup();
            resolve(false);
        };
        const cleanup = () => {
            ad.offClose(onClose);
            ad.offError(onError);
        };

        ad.onClose(onClose);
        ad.onError(onError);
        ad.show().catch(() => {
            ad.load().then(() => ad.show()).catch(onError);
        });
    });
}

/** 真机轻震动反馈（浏览器环境自动忽略） */
export function vibrateShort(): void {
    const wxApi = getWx();
    wxApi?.vibrateShort?.({ type: 'light' });
}
