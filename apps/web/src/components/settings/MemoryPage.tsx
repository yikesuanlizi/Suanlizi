// 设置面板：记忆页（长期/情景记忆开关与参数、记忆列表管理）
// 对齐原型 new-ui.html：四个 setGroup（自动记忆 / 整理与导出 / 记忆参数 / 最近记忆），
// 行是「标签左 · 控件右」：开关用两档 seg，数值用 setField--n，列表用 setList / setItem。
import React, { useState } from 'react';
import type { Locale, RunConfig } from '../../config/config.js';
import type { MemoryRecord } from '../../shared/types.js';
import { Icon } from '../Icon.js';
import { SettingsPageHeader } from './SettingsPageHeader.js';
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

export function MemoryPage({
  locale,
  config,
  memoryRecords,
  memoryNotice,
  saveMemorySettings,
  deleteMemory,
  exportMemories,
}: MemoryPageProps) {
  const [memoryAdvancedExpanded, setMemoryAdvancedExpanded] = useState(false);
  // 情景记忆的数值项在总开关或情景开关关闭时不可编辑。
  const episodeOff = !config.memoryEnabled || !config.episodeMemoryEnabled;

  return (
    <section className="setMain" id="settings-memory">
      <SettingsPageHeader
        title={text(locale, '记忆', 'Memory')}
        hint={text(locale, '开关 · 检索参数 · 整理与导出', '开关 · 检索参数 · 整理与导出')}
      />

      <div className="setMainScroll">
        <SetGroup
          title={text(locale, '自动记忆', 'Auto memory')}
          iconPath="M12 5c3 3 6 5.5 6 9a6 6 0 0 1-12 0c0-3.5 3-6 6-9Z"
        >
          <SetSwitchRow
            label={text(locale, '为此线程生成记忆', 'Generate memory for this thread')}
            on={config.memoryEnabled}
            onChange={(next) => void saveMemorySettings({ memoryEnabled: next })}
            locale={locale}
          />
          <SetSwitchRow
            label={text(locale, '自动提取事实', 'Auto-extract facts')}
            on={config.autoExtractMemories ?? true}
            disabled={!config.memoryEnabled}
            onChange={(next) => void saveMemorySettings({ autoExtractMemories: next })}
            locale={locale}
          />
          <SetSwitchRow
            label={text(locale, '允许引用相关历史', 'Allow referencing related history')}
            sub={text(locale, '生成回答时检索相关旧记忆', 'Retrieve relevant past memories when generating')}
            on={config.useColdMemories}
            disabled={!config.memoryEnabled}
            onChange={(next) => void saveMemorySettings({ useColdMemories: next })}
            locale={locale}
          />
        </SetGroup>

        <SetGroup
          title={text(locale, '整理与导出', 'Tidy and export')}
          iconPath="M4 7h16M7 7V5h10v2M6 7l1 13h10l1-13"
        >
          <SetActions>
            <SetGhostButton
              label={text(locale, '整理记忆', 'Organize memories')}
              title={text(locale, '导出记忆审计镜像', 'Export memory audit mirror')}
              onClick={() => void exportMemories()}
            />
          </SetActions>
          {memoryNotice ? <SetNote>{memoryNotice}</SetNote> : null}
        </SetGroup>

        <SetGroup
          title={text(locale, '记忆参数', 'Memory parameters')}
          iconPath="M4 6h16M4 12h10M4 18h6"
        >
          <SetNumberRow
            label={text(locale, '最多参考条数', 'Inject limit')}
            min={1}
            max={20}
            value={config.memoryInjectLimit}
            onChange={(value) => void saveMemorySettings({ memoryInjectLimit: Number(value) })}
          />
          <SetNumberRow
            label={text(locale, 'Token 上限', 'Token budget')}
            min={200}
            max={4000}
            step={100}
            value={config.memoryTokenBudget}
            onChange={(value) => void saveMemorySettings({ memoryTokenBudget: Number(value) })}
          />
          <SetSwitchRow
            label={text(locale, '情景记忆', 'Episode memory')}
            on={config.episodeMemoryEnabled}
            disabled={!config.memoryEnabled}
            onChange={(next) => void saveMemorySettings({ episodeMemoryEnabled: next })}
            locale={locale}
          />

          <button
            className={['setGhost', 'memoryAdvancedToggle', memoryAdvancedExpanded ? 'expanded' : ''].filter(Boolean).join(' ')}
            type="button"
            aria-expanded={memoryAdvancedExpanded}
            onClick={() => setMemoryAdvancedExpanded((v) => !v)}
          >
            <Icon name="chevronDown" />
            {text(locale, '高级设置', 'Advanced settings')}
          </button>
          <div className={['memoryAdvancedPanel', memoryAdvancedExpanded ? 'expanded' : ''].filter(Boolean).join(' ')}>
            <SetNumberRow
              label={text(locale, '最多参考情景数', 'Episode inject limit')}
              min={0}
              max={10}
              disabled={episodeOff}
              value={config.episodeInjectLimit}
              onChange={(value) => void saveMemorySettings({ episodeInjectLimit: Number(value) })}
            />
            <SetNumberRow
              label={text(locale, '情景 Token 上限', 'Episode token budget')}
              min={200}
              max={4000}
              step={100}
              disabled={episodeOff}
              value={config.episodeTokenBudget}
              onChange={(value) => void saveMemorySettings({ episodeTokenBudget: Number(value) })}
            />
            <SetNumberRow
              label={text(locale, '温记忆保存天数', 'Cold after days')}
              min={1}
              max={365}
              disabled={episodeOff}
              value={config.episodeColdAfterDays}
              onChange={(value) => void saveMemorySettings({ episodeColdAfterDays: Number(value) })}
            />
            <SetNumberRow
              label={text(locale, '切换冷却回合数', 'Switch cooldown')}
              min={0}
              max={20}
              disabled={episodeOff}
              value={config.episodeSwitchCooldownTurns}
              onChange={(value) => void saveMemorySettings({ episodeSwitchCooldownTurns: Number(value) })}
            />
            <SetNumberRow
              label={text(locale, '空闲封存分钟数', 'Seal idle minutes')}
              min={1}
              max={1440}
              disabled={episodeOff}
              value={config.episodeSealIdleMinutes}
              onChange={(value) => void saveMemorySettings({ episodeSealIdleMinutes: Number(value) })}
            />
            <SetNumberRow
              label={text(locale, '搜索候选数量', 'FTS candidates')}
              min={10}
              max={200}
              disabled={episodeOff}
              value={config.episodeFtsCandidateLimit}
              onChange={(value) => void saveMemorySettings({ episodeFtsCandidateLimit: Number(value) })}
            />
            <SetSwitchRow
              label={text(locale, '候选重排序', 'Re-rank candidates')}
              on={config.episodeRerankEnabled ?? false}
              disabled={episodeOff}
              onChange={(next) => void saveMemorySettings({ episodeRerankEnabled: next })}
              locale={locale}
            />
          </div>
        </SetGroup>

        <SetGroup
          title={text(locale, '最近记忆', 'Recent memories')}
          iconPath="M12 8v4l3 2"
        >
          {memoryRecords.length === 0 ? (
            <SetNote>{text(locale, '暂无长期记忆。', 'No cold memories yet.')}</SetNote>
          ) : (
            <div className="setList">
              {memoryRecords.map((record) => (
                <div className="setItem" key={record.id}>
                  <span className="setItemN">
                    <span>
                      <b>{record.text}</b>
                      <span className="setItemMeta">
                        <span className="setTag setTag--on"><i aria-hidden="true" />{record.type}</span>
                        <span className="dim">{text(locale, '使用', 'used')} {record.usageCount}</span>
                      </span>
                    </span>
                  </span>
                  <span className="setItemActs">
                    <button
                      className="setItemDel"
                      type="button"
                      title={text(locale, '删除', 'Delete')}
                      aria-label={text(locale, '删除', 'Delete')}
                      onClick={() => void deleteMemory(record.id)}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" /></svg>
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
