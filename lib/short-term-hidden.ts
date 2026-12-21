// lib/short-term-hidden.ts
// 短期事件（记忆库「短期」时间线 / recent_* 注入块）的单条删除。
//
// 短期时间线是从各来源（聊天、朋友圈、自定义 APP、生活现场……）实时组装的只读视图，
// 宿主没法从来源侧逐条抹掉某一条记录。所以这里存一份「已删除事件」名单：
// loadNativeTimeline 组装时按名单过滤，删掉的事件便不再出现在记忆库、不再注入提示词、
// 也不再参与长期总结；来源数据本身不动，随时可在记忆库设置里恢复。

import { kvGet, kvRemove, kvSet, registerDynamicPrefix } from "./kv-db";

export type HiddenShortTermEvent = {
    /** shortTermEventKey() 生成的复合键 */
    key: string;
    /** 删除时留下的预览（截断后的正文），恢复列表里用来看是哪一条 */
    preview?: string;
    /** 来源标签（如「心意手作工坊」） */
    label?: string;
    hiddenAt: string;
};

/** 每个角色各自一份名单 */
const HIDDEN_PREFIX = "ai_phone_short_term_hidden_v1:";
/** 单个角色的名单上限，防止长期使用后无限膨胀 */
const MAX_HIDDEN_PER_CHARACTER = 2000;

registerDynamicPrefix(HIDDEN_PREFIX);

type TimelineKeySource = {
    sourceApp?: string;
    sourceDetail?: string;
    groupSessionId?: string;
    id?: string;
};

/**
 * 与 NativeTimelineEntry / NativeTimelineEntry 的字段一一对应。
 * 用控制字符做分隔符，避免 id 里自带分隔符时拼出撞键。
 */
export function shortTermEventKey(entry: TimelineKeySource): string {
    return [
        entry.sourceApp || "",
        entry.sourceDetail || "",
        entry.groupSessionId || "",
        entry.id || "",
    ].join("\u0001");
}

function hasWindow(): boolean {
    return typeof window !== "undefined";
}

export function loadHiddenShortTermEvents(characterId: string): HiddenShortTermEvent[] {
    if (!characterId || !hasWindow()) return [];
    try {
        const raw = kvGet(HIDDEN_PREFIX + characterId);
        if (!raw) return [];
        const parsed = JSON.parse(raw) as unknown;
        if (!Array.isArray(parsed)) return [];
        return parsed
            .map(item => {
                if (!item || typeof item !== "object") return null;
                const record = item as Record<string, unknown>;
                const key = typeof record.key === "string" ? record.key : "";
                if (!key) return null;
                const event: HiddenShortTermEvent = {
                    key,
                    hiddenAt: typeof record.hiddenAt === "string" ? record.hiddenAt : "",
                };
                if (typeof record.preview === "string" && record.preview) event.preview = record.preview;
                if (typeof record.label === "string" && record.label) event.label = record.label;
                return event;
            })
            .filter((item): item is HiddenShortTermEvent => item !== null);
    } catch {
        return [];
    }
}

export function hiddenShortTermEventKeySet(characterId: string): Set<string> {
    return new Set(loadHiddenShortTermEvents(characterId).map(item => item.key));
}

function saveHiddenShortTermEvents(characterId: string, list: HiddenShortTermEvent[]): void {
    if (!characterId || !hasWindow()) return;
    const trimmed = list.slice(-MAX_HIDDEN_PER_CHARACTER);
    if (trimmed.length === 0) {
        kvRemove(HIDDEN_PREFIX + characterId);
        return;
    }
    kvSet(HIDDEN_PREFIX + characterId, JSON.stringify(trimmed));
}

/** 记下一条被删除的短期事件（按 key 去重，重复删除只刷新记录）。 */
export function hideShortTermEvent(
    characterId: string,
    input: { key: string; preview?: string; label?: string },
): boolean {
    const key = String(input?.key || "");
    if (!characterId || !key) return false;
    const existing = loadHiddenShortTermEvents(characterId).filter(item => item.key !== key);
    const next: HiddenShortTermEvent = { key, hiddenAt: new Date().toISOString() };
    const preview = input.preview ? String(input.preview).slice(0, 120) : "";
    const label = input.label ? String(input.label).slice(0, 40) : "";
    if (preview) next.preview = preview;
    if (label) next.label = label;
    existing.push(next);
    saveHiddenShortTermEvents(characterId, existing);
    return true;
}

/** 恢复一条被删除的短期事件。 */
export function unhideShortTermEvent(characterId: string, key: string): boolean {
    if (!characterId || !key) return false;
    const list = loadHiddenShortTermEvents(characterId);
    const next = list.filter(item => item.key !== key);
    if (next.length === list.length) return false;
    saveHiddenShortTermEvents(characterId, next);
    return true;
}

/** 清空该角色的整份删除名单（所有被删事件重新出现）。 */
export function clearHiddenShortTermEvents(characterId: string): void {
    if (!characterId || !hasWindow()) return;
    kvRemove(HIDDEN_PREFIX + characterId);
}
