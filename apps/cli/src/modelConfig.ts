// 从环境变量、SQLite 里的默认运行配置与 provider-config.json 解析模型配置。
// 只读取凭据引用，绝不把 key 写入模型上下文、日志或输出。
//
// 关键事实：桌面/Web 端保存的 provider/model/baseUrl 不在 provider-config.json 里，
// 而是存在 SQLite settings 表的 `runConfig.default`
// （apps/api 的 DEFAULT_RUN_CONFIG_KEY 与 publicRunConfig）。
// provider-config.json 只保存 apiKeys（packages/model-gateway/src/providers.ts 的 saveApiKey）。
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createStore } from '@suanlizi/storage';
import { getProvider } from '@suanlizi/model-gateway';
import type { ModelConfigInput } from './run.js';

/** 与 apps/api 的 DEFAULT_RUN_CONFIG_KEY 保持一致；settings key 会加租户前缀，由 storage 处理。 */
const DEFAULT_RUN_CONFIG_KEY = 'runConfig.default';

/** provider-config.json 的形状（与 model-gateway 内部一致，只取需要的字段）。 */
interface ProviderConfigFile {
  apiKeys?: Record<string, string>;
}

/** 已保存的运行配置里我们关心的三个字段。 */
interface SavedRunConfig {
  provider: string;
  model: string;
  baseUrl: string;
  apiKey: string;
}

const EMPTY_SAVED: SavedRunConfig = { provider: '', model: '', baseUrl: '', apiKey: '' };

/**
 * 解析模型配置。优先级：环境变量 > SQLite 默认运行配置 > provider 注册表的默认端点。
 * 缺少 model 或 API key 时返回 null，由调用方给出可操作提示。
 */
export async function resolveModelConfig(
  dataDir: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<ModelConfigInput | null> {
  const file = readProviderConfig(dataDir);
  const saved = await readSavedRunConfig(dataDir);
  const provider = env.SUANLIZI_PROVIDER?.trim() || saved.provider || 'openai';
  const model = env.SUANLIZI_MODEL?.trim() || saved.model || '';
  const apiKey =
    env.SUANLIZI_API_KEY?.trim() ||
    env.OPENAI_API_KEY?.trim() ||
    env.ANTHROPIC_API_KEY?.trim() ||
    saved.apiKey ||
    file.apiKeys?.[provider]?.trim() ||
    '';

  if (!model || !apiKey) return null;
  // ModelGateway 直接拼 `${baseUrl}/chat/completions`，空 baseUrl 会退化成相对 URL 并报
  // "Failed to parse URL"，因此必须落到 provider 注册表里的默认端点。
  const baseUrl = env.SUANLIZI_BASE_URL?.trim() || saved.baseUrl || getProvider(provider)?.baseUrl || '';
  return { provider, baseUrl, model, apiKey };
}

function readProviderConfig(dataDir: string): ProviderConfigFile {
  const file = path.join(dataDir, 'provider-config.json');
  try {
    if (!fs.existsSync(file)) return {};
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as ProviderConfigFile;
  } catch {
    return {};
  }
}

/** 读取桌面/Web 保存的默认运行配置（provider/model/baseUrl/apiKey）。 */
async function readSavedRunConfig(dataDir: string): Promise<SavedRunConfig> {
  try {
    const { store } = createStore(dataDir);
    const stored = await store.getSetting<Record<string, unknown>>(DEFAULT_RUN_CONFIG_KEY);
    if (!stored || typeof stored !== 'object') return EMPTY_SAVED;
    return {
      provider: asText(stored.provider),
      model: asText(stored.model),
      baseUrl: asText(stored.baseUrl),
      apiKey: asText(stored.apiKey),
    };
  } catch {
    return EMPTY_SAVED;
  }
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
