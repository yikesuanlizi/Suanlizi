/**
 * 文件用途：模型显示名的动态派生。
 *
 * 为什么需要它：界面里模型出现在十几处（输入框芯片、设置页、监控、子代理
 * 目录），每处都想要一个「短名字」，而模型 id 的形态千奇百怪 ——
 * `zhipu/glm-5.3-flash`、`openai/gpt-4o-mini`、`glm-5.3-flash:featherless-ai`。
 * 以前 ComposerBar 里有一个私有函数做这件事，别处要么重复实现要么直接显示
 * 原始 id。现在收成协议层的纯函数，渲染层与 agent 工具共用同一份派生规则。
 *
 * 派生规则（与 ComposerBar 原有行为逐值一致，不改变任何现有观感）：
 *   1) 取最后一个 `/` 分段（网关式 id 的厂商前缀丢掉）；
 *   2) 去掉 `:featherless-ai` 这类路由后缀；
 *   3) 空值回退 'model'。
 * — English: one shared pure derivation for model display names — last path
 *   segment, routing suffixes stripped, 'model' as the empty fallback. Kept
 *   value-identical to the former ComposerBar-private implementation.
 */

/** 空值时的占位名。 */
export const EMPTY_MODEL_DISPLAY_NAME = 'model';

/** 从模型 id 派生短显示名（纯函数，无副作用）。 */
export function deriveModelDisplayName(model?: string | null): string {
  const value = (model ?? '').trim();
  if (!value) return EMPTY_MODEL_DISPLAY_NAME;
  const segments = value.split(/\s*\/\s*/).filter(Boolean);
  return (segments.at(-1) ?? value).replace(/:(?:featherless-ai)$/i, '');
}

/** 预设里记录的模型配置（只需要 model 与 name 两个字段）。 */
export interface ModelPresetNameSource {
  name?: string;
  config?: { model?: string };
}

/**
 * 带预设解析的显示名：预设名优先（用户自己起的名字最可读），
 * 否则退回 id 派生。预设列表由调用方提供 —— 本函数不做任何 IO。
 * — English: prefer a matching preset's own name, else fall back to the
 *   id-derived short name. The caller supplies presets; no IO here.
 */
export function resolveModelDisplayName(
  model: string | null | undefined,
  presets?: readonly ModelPresetNameSource[],
): string {
  const value = (model ?? '').trim();
  if (!value) return EMPTY_MODEL_DISPLAY_NAME;
  const exact = presets?.find((preset) => preset.config?.model?.trim() === value);
  if (exact?.name?.trim()) return exact.name.trim();
  const derived = deriveModelDisplayName(value);
  const byDerived = presets?.find((preset) => preset.config?.model?.trim() === derived);
  if (byDerived?.name?.trim()) return byDerived.name.trim();
  return derived;
}
