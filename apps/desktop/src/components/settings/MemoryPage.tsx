// 设置面板：记忆页。对齐原型 new-ui.html:4291-4315 —— 四个 .setGroup
// （记忆系统 / 整理与导出 / 检索与容量 / 最近记忆），行是「标签左 · 控件右」。
import React from 'react';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import type { Locale, RunConfig } from '../../config/config.js';
import type { MemoryRecord } from '../../shared/types.js';
import {
  SetActions,
  SetGhostButton,
  SetGroup,
  SetNote,
  SetNumberRow,
  SetSwitchRow,
} from './SetPrimitives.js';

export interface MemoryPageProps {
  locale: Locale;
  config: RunConfig;
  memoryRecords: MemoryRecord[];
  memoryNotice: string;
  saveMemorySettings: (patch: Partial<RunConfig>) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;
  exportMemories: () => Promise<void>;
}

function text(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

const MEMORY_TYPE_LABEL: Record<MemoryRecord['type'], { zh: string; en: string }> = {
  preference: { zh: '偏好', en: 'Preference' },
  project_fact: { zh: '项目事实', en: 'Project fact' },
  workflow_pattern: { zh: '工作流习惯', en: 'Workflow' },
  failure_lesson: { zh: '失败教训', en: 'Lesson' },
  environment_note: { zh: '环境记录', en: 'Environment' },
};

function formatTime(value: string, locale: Locale): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MemoryPage({
  locale,
  config,
  memoryRecords,
  memoryNotice,
  saveMemorySettings,
  deleteMemory,
  exportMemories,
}: MemoryPageProps) {
  const episodeOff = !config.memoryEnabled || !config.episodeMemoryEnabled;

  return (
    <section className="setMain" id="settings-memory">
      <SettingsPageHeader
        title={text(locale, '记忆', '记忆')}
        hint={text(locale, '开关 · 检索参数 · 整理与导出', '开关 · 检索参数 · 整理与导出')}
      />
      <div className="setMainScroll">
        <SetGroup
          title={text(locale, '记忆系统', 'Memory system')}
          iconPath="M12 5c3 3 6 5.5 6 9a6 6 0 0 1-12 0c0-3.5 3-6 6-9Z"
        >
          <SetSwitchRow
            label={text(locale, '启用记忆系统', 'Enable memory')}
            on={config.memoryEnabled}
            onChange={(next) => void saveMemorySettings({ memoryEnabled: next })}
          />
          <SetSwitchRow
            label={text(locale, '为此线程生成记忆', 'Generate memory for this thread')}
            sub={text(locale, '把当前任务片段打包成可检索的情景记忆', 'Pack the current task into a retrievable episode')}
            disabled={!config.memoryEnabled}
            on={config.episodeMemoryEnabled}
            onChange={(next) => void saveMemorySettings({ episodeMemoryEnabled: next })}
          />
          <SetSwitchRow
            label={text(locale, '自动提取事实', 'Auto extract facts')}
            sub={text(locale, '从对话里抽取人物、地点与偏好', 'Extract people, places and preferences from chats')}
            disabled={!config.memoryEnabled}
            on={config.autoExtractMemories}
            onChange={(next) => void saveMemorySettings({ autoExtractMemories: next })}
          />
          <SetSwitchRow
            label={text(locale, '检索相关旧记忆', 'Retrieve related memories')}
            sub={text(locale, '生成回答时检索相关旧记忆', 'Retrieve related memories when answering')}
            disabled={!config.memoryEnabled}
            on={config.useColdMemories}
            onChange={(next) => void saveMemorySettings({ useColdMemories: next })}
          />
        </SetGroup>

        <SetGroup
          title={text(locale, '整理与导出', 'Tidy and export')}
          iconPath="M4 7h16M7 7V5h10v2M6 7l1 13h10l1-13"
        >
          <SetActions>
            <SetGhostButton
              label={text(locale, '导出记忆审计镜像', 'Export audit mirror')}
              onClick={() => void exportMemories()}
            />
          </SetActions>
          {memoryNotice ? <SetNote>{memoryNotice}</SetNote> : null}
        </SetGroup>

        <SetGroup
          title={text(locale, '检索与容量', 'Retrieval and capacity')}
          iconPath="M4 6h16M4 12h10M4 18h6"
        >
          <SetNumberRow
            label={text(locale, '最多参考条数', 'Inject limit')}
            unit={text(locale, '条', 'items')}
            min={1}
            max={20}
            value={config.memoryInjectLimit}
            onChange={(v) => void saveMemorySettings({ memoryInjectLimit: Number(v) })}
          />
          <SetNumberRow
            label={text(locale, '记忆 Token 上限', 'Memory token budget')}
            unit="token"
            min={200}
            max={4000}
            step={100}
            value={config.memoryTokenBudget}
            onChange={(v) => void saveMemorySettings({ memoryTokenBudget: Number(v) })}
          />
          <SetNumberRow
            label={text(locale, '最多参考情景数', 'Episode inject limit')}
            unit={text(locale, '条', 'items')}
            min={0}
            max={10}
            disabled={episodeOff}
            value={config.episodeInjectLimit}
            onChange={(v) => void saveMemorySettings({ episodeInjectLimit: Number(v) })}
          />
          <SetNumberRow
            label={text(locale, '情景 Token 上限', 'Episode token budget')}
            unit="token"
            min={200}
            max={4000}
            step={100}
            disabled={episodeOff}
            value={config.episodeTokenBudget}
            onChange={(v) => void saveMemorySettings({ episodeTokenBudget: Number(v) })}
          />
          <SetNumberRow
            label={text(locale, '温记忆保存天数', 'Warm memory days')}
            unit={text(locale, '天', 'days')}
            min={1}
            max={365}
            disabled={episodeOff}
            value={config.episodeColdAfterDays}
            onChange={(v) => void saveMemorySettings({ episodeColdAfterDays: Number(v) })}
          />
          <SetNumberRow
            label={text(locale, '切换冷却回合数', 'Switch cooldown turns')}
            unit={text(locale, '回合', 'turns')}
            min={0}
            max={20}
            disabled={episodeOff}
            value={config.episodeSwitchCooldownTurns}
            onChange={(v) => void saveMemorySettings({ episodeSwitchCooldownTurns: Number(v) })}
          />
          <SetNumberRow
            label={text(locale, '空闲封存分钟数', 'Seal idle minutes')}
            unit={text(locale, '分钟', 'min')}
            min={1}
            max={1440}
            disabled={episodeOff}
            value={config.episodeSealIdleMinutes}
            onChange={(v) => void saveMemorySettings({ episodeSealIdleMinutes: Number(v) })}
          />
          <SetNumberRow
            label={text(locale, '搜索候选数量', 'Search candidates')}
            unit={text(locale, '条', 'items')}
            min={10}
            max={200}
            disabled={episodeOff}
            value={config.episodeFtsCandidateLimit}
            onChange={(v) => void saveMemorySettings({ episodeFtsCandidateLimit: Number(v) })}
          />
          <SetSwitchRow
            label={text(locale, '候选重排序', 'Rerank candidates')}
            sub={text(locale, '用嵌入相似度对候选二次排序', 'Rerank candidates by embedding similarity')}
            disabled={episodeOff}
            on={config.episodeRerankEnabled}
            onChange={(next) => void saveMemorySettings({ episodeRerankEnabled: next })}
          />
        </SetGroup>

        <SetGroup
          title={text(locale, '最近记忆', 'Recent memories')}
          iconPath="M12 8v4l3 2"
        >
          {memoryRecords.length === 0 ? (
            <SetNote>{text(locale, '暂无记忆条目', 'No memory records yet')}</SetNote>
          ) : (
            <div className="memList">
              {memoryRecords.map((record) => (
                <div className="memRow" key={record.id}>
                  <p title={record.text}>{record.text}</p>
                  <span className="memMeta">
                    <span className="setTag setTag--on">
                      <i aria-hidden="true" />
                      {text(locale, MEMORY_TYPE_LABEL[record.type].zh, MEMORY_TYPE_LABEL[record.type].en)}
                    </span>
                    <time>{formatTime(record.createdAt, locale)}</time>
                    <button
                      className="setItemDel"
                      type="button"
                      title={text(locale, '删除', 'Delete')}
                      aria-label={text(locale, '删除', 'Delete')}
                      onClick={() => void deleteMemory(record.id)}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" />
                      </svg>
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </SetGroup>
      </div>
    </section>
  );
}
