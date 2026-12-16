// 设置面板：运行时参数。对齐原型 new-ui.html:4317-4330 —— 两个 .setGroup
// （回合与并发 / 超时与压缩）+ 底部 .setActions「保存运行参数」，行是「标签左 · 控件右」。
import React from 'react';
import { RUNTIME_TIMEOUT_LIMITS } from '@suanlizi/protocol';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import type { Locale, RunConfig } from '../../config/config.js';
import {
  SetActions,
  SetGhostButton,
  SetGroup,
  SetNumberRow,
} from './SetPrimitives.js';

export interface RuntimePageProps {
  locale: Locale;
  config: RunConfig;
  setConfig: React.Dispatch<React.SetStateAction<RunConfig>>;
  markDirty: (field: string, dirty: boolean) => void;
  onSave?: () => void;
}

function text(locale: Locale, zh: string, en: string): string { return locale === 'zh' ? zh : en; }

export function RuntimePage({ locale, config, setConfig, markDirty, onSave }: RuntimePageProps) {
  function update<K extends keyof RunConfig>(field: K, value: RunConfig[K]) {
    setConfig((current) => ({ ...current, [field]: value }));
    markDirty(String(field), true);
  }

  const compactionPct = Math.round((config.compactionThreshold ?? 0.8) * 100);

  return (
    <section className="setMain" id="settings-runtime">
      <SettingsPageHeader
        title={text(locale, '运行参数', '运行参数')}
        hint={text(locale, '循环 · 并发 · 超时', '循环 · 并发 · 超时')}
      />
      <div className="setMainScroll">
        <SetGroup
          title={text(locale, '回合与并发', 'Rounds and concurrency')}
          iconPath="M4 12h16M12 4v16"
        >
          <SetNumberRow
            label={text(locale, '每回合循环上限', 'Max iterations')}
            unit={text(locale, '次', 'steps')}
            min={1}
            max={1000}
            value={config.maxIterations}
            onChange={(v) => update('maxIterations', Number(v))}
          />
          <SetNumberRow
            label={text(locale, '全局活动任务', 'Active top-level tasks')}
            unit={text(locale, '个', 'tasks')}
            min={1}
            max={64}
            value={config.maxActiveTasks}
            onChange={(v) => update('maxActiveTasks', Number(v))}
          />
          <SetNumberRow
            label={text(locale, '只读工具并发', 'Readonly tools per step')}
            unit={text(locale, '个', 'tools')}
            min={1}
            max={16}
            value={config.maxParallelReadonlyTools}
            onChange={(v) => update('maxParallelReadonlyTools', Number(v))}
          />
          <SetNumberRow
            label={text(locale, '子 Agent 最大深度', 'Max subagent depth')}
            sub={text(locale, '服务端硬上限为 2；同一线程仍保持串行。', 'Server hard cap is 2; each thread remains serial.')}
            unit={text(locale, '层', 'levels')}
            min={1}
            max={2}
            value={config.maxSubagentDepth}
            onChange={(v) => update('maxSubagentDepth', Number(v))}
          />
        </SetGroup>

        <SetGroup
          title={text(locale, '超时与压缩', 'Timeouts and compaction')}
          iconPath="M12 8v4l3 2"
        >
          <SetNumberRow
            label={text(locale, '单次工具超时', 'Tool timeout')}
            sub={text(locale, '只影响单次工具执行（含 MCP 工具），不影响模型输出时长。', 'Applies to one tool execution (including MCP tools), not to model output duration.')}
            unit={text(locale, '秒', 's')}
            min={RUNTIME_TIMEOUT_LIMITS.toolTimeoutSeconds.min}
            max={RUNTIME_TIMEOUT_LIMITS.toolTimeoutSeconds.max}
            value={config.toolTimeoutSeconds}
            onChange={(v) => update('toolTimeoutSeconds', Number(v))}
          />
          <SetNumberRow
            label={text(locale, '模型响应超时', 'Model response timeout')}
            sub={text(locale, '等待模型开始响应（响应头）的时间；长流式回复不再被它截断。', 'Time allowed for the model to start responding (headers); long streams are no longer cut by it.')}
            unit={text(locale, '秒', 's')}
            min={RUNTIME_TIMEOUT_LIMITS.modelTimeoutSeconds.min}
            max={RUNTIME_TIMEOUT_LIMITS.modelTimeoutSeconds.max}
            value={config.modelTimeoutSeconds}
            onChange={(v) => update('modelTimeoutSeconds', Number(v))}
          />
          <SetNumberRow
            label={text(locale, '流空闲超时', 'Stream idle timeout')}
            sub={text(locale, '多久没收到新的流式内容判定为卡死；每个增量都会重置，长思考模型建议调大。', 'How long without a new streamed chunk before the call is considered stuck; every chunk resets it. Raise it for long-thinking models.')}
            unit={text(locale, '秒', 's')}
            min={RUNTIME_TIMEOUT_LIMITS.streamIdleTimeoutSeconds.min}
            max={RUNTIME_TIMEOUT_LIMITS.streamIdleTimeoutSeconds.max}
            value={config.streamIdleTimeoutSeconds}
            onChange={(v) => update('streamIdleTimeoutSeconds', Number(v))}
          />
          <SetNumberRow
            label={text(locale, '上下文压缩阈值', 'Compaction threshold')}
            sub={text(locale, '占模型上下文窗口的比例，达到即压缩。', 'Share of the model context window; compaction triggers at this level.')}
            unit="%"
            min={30}
            max={95}
            value={compactionPct}
            onChange={(v) => {
              const pct = Number(v);
              const ratio = Number.isFinite(pct) ? Math.min(0.95, Math.max(0.3, pct / 100)) : 0.8;
              update('compactionThreshold', ratio);
            }}
          />
        </SetGroup>

        <SetActions>
          <SetGhostButton label={text(locale, '保存运行参数', 'Save runtime')} onClick={() => onSave?.()} />
        </SetActions>
      </div>
    </section>
  );
}
