// lib/reasoning-effort.ts
// 「思考强度」的单一事实源：档位定义、配置读取、各家协议的换算表。
// 约定：配置里未设置（或值非法）时一律返回 null —— 调用方不向服务商发送任何推理字段，
// 保证老配置的请求体与加这个功能前完全一致（不会把不支持该参数的模型打成 400）。

import type { ApiConfig, ReasoningEffortLevel } from "./settings-types";

export const REASONING_EFFORT_LEVELS: readonly ReasoningEffortLevel[] = [
    "minimal",
    "low",
    "medium",
    "high",
];

export const REASONING_EFFORT_LABELS: Record<ReasoningEffortLevel, string> = {
    minimal: "极低 (minimal)",
    low: "低 (low)",
    medium: "中 (medium)",
    high: "高 (high)",
};

export function isReasoningEffortLevel(value: unknown): value is ReasoningEffortLevel {
    return typeof value === "string"
        && (REASONING_EFFORT_LEVELS as readonly string[]).includes(value);
}

/** 读取配置里的思考强度；未设置 / 非法值返回 null（= 不发送）。 */
export function resolveReasoningEffort(config: ApiConfig | null | undefined): ReasoningEffortLevel | null {
    const value = config?.reasoningEffort;
    return isReasoningEffortLevel(value) ? value : null;
}

/**
 * Anthropic 扩展思考的 thinking.budget_tokens：协议要求 >= 1024，
 * 且必须严格小于 max_tokens（所以下面还有 MIN_OUTPUT_TOKENS 用来抬高 max_tokens）。
 */
export const ANTHROPIC_THINKING_BUDGET: Record<ReasoningEffortLevel, number> = {
    minimal: 1024,
    low: 1024,
    medium: 4096,
    high: 8192,
};

/** 抬高 Anthropic max_tokens 时给正文留的余量（budget 之外还要能写正文）。 */
export const ANTHROPIC_THINKING_MIN_OUTPUT_TOKENS = 1024;

/** Gemini thinkingConfig.thinkingBudget：Pro 系下限 128，Flash 系可以更小，取 128 当最低档。 */
export const GEMINI_THINKING_BUDGET: Record<ReasoningEffortLevel, number> = {
    minimal: 128,
    low: 1024,
    medium: 4096,
    high: 16384,
};
