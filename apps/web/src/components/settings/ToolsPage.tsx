// 设置面板：工具/插件中心页（recommended / mcp / skills / web 四个 tab）
// 对齐原型 new-ui.html:4370-4386 —— 每个分类一个 .setGroup，组内是 .setList / .setItem 条目行。
import React, { useState } from 'react';
import type { Locale, RunConfig } from '../../config/config.js';
import type { ApiKeyState, McpConfig, McpServerStatus, ProviderEntry, SkillEntry, WebProviderPublicConfig } from '../../shared/types.js';
import { t } from '../../shared/i18n.js';
import { Icon } from '../Icon.js';
import { recommendedPluginCatalog, type RecommendedMcp, type RecommendedSkill } from '../../features/settings/pluginCatalog.js';
import { localizedSkillDescription } from '../../features/settings/skillDescriptions.js';
import { pluginNavIcon } from './shared.js';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import {
  SetActions,
  SetGhostButton,
  SetGroup,
  SetIconButton,
  SetNote,
  SetSegment,
  SetTextRow,
} from './SetPrimitives.js';

export interface ToolsPageProps {
  locale: Locale;
  // 配置
  config: RunConfig;
  setConfig: React.Dispatch<React.SetStateAction<RunConfig>>;
  // MCP
  mcps: McpConfig[];
  setMcps: React.Dispatch<React.SetStateAction<McpConfig[]>>;
  mcpStatuses: McpServerStatus[];
  refreshMcpStatus: (detail?: 'light' | 'full') => Promise<void>;
  openAddMcpPanel: () => void;
  openEditMcpPanel: (item: McpConfig) => void;
  // Skills
  skillsList: SkillEntry[];
  skillsRootDraft: string;
  setSkillsRootDraft: (value: string) => void;
  saveSkillsRoot: () => void;
  refreshSkills: (options?: { forceReload?: boolean }) => Promise<void>;
  deleteSkill: (name: string) => Promise<void>;
  installRecommendedSkill: (item: RecommendedSkill) => Promise<void>;
  addRecommendedMcp: (item: RecommendedMcp) => void;
  // 联网工具
  webProviderState: WebProviderPublicConfig | null;
  setFirecrawlDialogOpen: (open: boolean) => void;
  handleFirecrawlToggle: (nextEnabled: boolean) => Promise<void>;
  // 全局插件提示
  pluginNotice: string;
  setPluginNotice: (value: string) => void;
  // P2.2 dirty 跟踪
  dirtyFields: Record<string, boolean>;
}

function text(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

type PluginTab = 'recommended' | 'mcp' | 'skills' | 'web';

function isMcpOnline(status: McpServerStatus | undefined): boolean {
  return status?.status === 'running';
}

function countTools(mcpStatus: McpServerStatus | undefined): number {
  return mcpStatus?.tools?.length ?? 0;
}

/** 状态标签：原型 setTag 的 on / off / wait / info 四态。 */
function StateTag(props: { label: string; kind?: 'on' | 'off' | 'wait' | 'info' }) {
  const { label, kind } = props;
  return (
    <span className={['setTag', kind ? 'setTag--' + kind : ''].filter(Boolean).join(' ')}>
      <i aria-hidden="true" />
      {label}
    </span>
  );
}

export function ToolsPage({
  locale,
  config,
  setConfig,
  mcps,
  setMcps,
  mcpStatuses,
  refreshMcpStatus,
  openAddMcpPanel,
  openEditMcpPanel,
  skillsList,
  skillsRootDraft,
  setSkillsRootDraft,
  saveSkillsRoot,
  refreshSkills,
  deleteSkill,
  installRecommendedSkill,
  addRecommendedMcp,
  webProviderState,
  setFirecrawlDialogOpen,
  handleFirecrawlToggle,
  pluginNotice,
}: ToolsPageProps) {
  const [activeTab, setActiveTab] = useState<'recommended' | 'mcp' | 'skills' | 'web'>('recommended');
  const [search, setSearch] = useState('');

  const firecrawlMasked = webProviderState?.firecrawl.masked ?? '';
  const firecrawlHasPreview = /[.•·]/.test(firecrawlMasked);
  const firecrawlConfigured = Boolean(webProviderState?.firecrawl.configured && firecrawlHasPreview);
  const firecrawlEnabled = config.webProvider === 'firecrawl';

  const query = search.trim().toLowerCase();
  const filteredRecommended = recommendedPluginCatalog.filter((item) => {
    if (!query) return true;
    return [
      item.name,
      item.titleZh,
      item.titleEn,
      item.descriptionZh,
      item.descriptionEn,
      item.type,
    ].some((value) => value.toLowerCase().includes(query));
  });
  const filteredMcps = mcps.filter((item) => {
    if (!query) return true;
    return [item.name, item.command, item.args].some((value) => value.toLowerCase().includes(query));
  });
  const filteredSkills = skillsList.filter((skill) => {
    if (!query) return true;
    return [
      skill.name,
      localizedSkillDescription(skill, locale),
      skill.sourcePath ?? '',
    ].some((value) => value.toLowerCase().includes(query));
  });

  const onlineMcpCount = filteredMcps.filter((mcp) => {
    const status = mcpStatuses.find((s) => s.id === mcp.id);
    return isMcpOnline(status);
  }).length;

  const tabs = [
    { id: 'recommended' as const, label: text(locale, '推荐', 'Recommended'), count: filteredRecommended.length, total: recommendedPluginCatalog.length },
    { id: 'mcp' as const, label: 'MCP', count: filteredMcps.length, total: mcps.length },
    { id: 'skills' as const, label: t(locale, 'skills'), count: filteredSkills.length, total: skillsList.length },
    { id: 'web' as const, label: text(locale, '联网工具', 'Web tools'), count: 2, total: 2 },
  ];

  function handleToggleMcpEnabled(id: string) {
    setMcps((current) => current.map((item) => (
      item.id === id ? { ...item, enabled: !item.enabled } : item
    )));
  }

  function handleDeleteMcp(id: string) {
    setMcps((current) => current.filter((item) => item.id !== id));
  }

  function renderEmpty() {
    return <SetNote>{text(locale, '暂无内容', 'No items')}</SetNote>;
  }

  return (
    <section className="setMain" id="settings-plugins">
      <SettingsPageHeader
        title={locale === 'zh' ? '插件中心' : 'Plugins'}
        hint={locale === 'zh'
          ? '推荐 · MCP · Skills · 联网工具'
          : 'Recommended · MCP · Skills · Web tools'}
      />

      <div className="setMainScroll">
        <div className="pluginCatalogToolbar">
          <div className="pluginCatalogTabs" role="tablist" aria-label={text(locale, '插件分类', 'Categories')}>
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                className={activeTab === tab.id ? 'active' : ''}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon name={pluginNavIcon(tab.id)} />
                {tab.label}
                <span className="pluginCatalogTabCount">{tab.count}</span>
              </button>
            ))}
          </div>
          <input
            className="pluginSearchField"
            placeholder={text(locale, '搜索插件、MCP 或 Skill', 'Search plugins, MCP or Skill')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {pluginNotice ? <SetNote>{pluginNotice}</SetNote> : null}

        {activeTab === 'recommended' && (
          <div className="pluginCatalogSubpane" role="tabpanel">
            <SetGroup
              title={text(locale, '推荐', 'Recommended')}
              meta={String(filteredRecommended.length)}
              iconPath="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2"
            >
              <SetNote>
                {text(locale, '按本机可用能力推荐，不会自动修改配置。', 'Recommended by local capabilities, will not auto-modify config.')}
              </SetNote>
              {filteredRecommended.length === 0 ? renderEmpty() : (
                <div className="setList">
                  {filteredRecommended.map((item) => {
                    const installed = item.type === 'skill'
                      ? skillsList.some((skill) => skill.name === item.name)
                      : mcps.some((mcp) => mcp.name === item.name);
                    return (
                      <div className="setItem" key={item.id}>
                        <span className="setItemN">
                          <span>
                            <b>{locale === 'zh' ? item.titleZh : item.titleEn}</b>
                            <span className="setItemMeta">
                              {locale === 'zh' ? item.descriptionZh : item.descriptionEn}
                            </span>
                          </span>
                        </span>
                        <span className="setItemActs">
                          <StateTag label={item.type === 'skill' ? 'Skill' : 'MCP'} kind="info" />
                          {installed ? (
                            <StateTag label={text(locale, '已添加', 'Added')} kind="on" />
                          ) : item.type === 'skill' ? (
                            <SetGhostButton
                              label={text(locale, '安装', 'Install')}
                              onClick={() => void installRecommendedSkill(item)}
                            />
                          ) : (
                            <SetGhostButton
                              label={text(locale, '添加', 'Add')}
                              onClick={() => addRecommendedMcp(item)}
                            />
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </SetGroup>
          </div>
        )}

        {activeTab === 'mcp' && (
          <div className="pluginCatalogSubpane" role="tabpanel">
            <SetGroup
              title="MCP"
              meta={String(filteredMcps.length)}
              iconPath="M4 6h16M6 10h12M6 14h12"
            >
              <SetNote>
                {text(locale, '所有 MCP 的状态、命令、工具数量与启用开关都在这里。', 'All MCP status, commands, tool counts and enable switches.')}
                {' · '}
                <b>{onlineMcpCount} / {filteredMcps.length}</b> {text(locale, '在线', 'online')}
              </SetNote>
              {filteredMcps.length === 0 ? renderEmpty() : (
                <div className="setList">
                  {filteredMcps.map((mcp) => {
                    const status = mcpStatuses.find((s) => s.id === mcp.id);
                    const toolCount = countTools(status);
                    const isOnline = isMcpOnline(status);
                    return (
                      <div className="setItem" key={mcp.id}>
                        <span className="setItemN">
                          <span>
                            <b>{mcp.name}</b>
                            <span className="setItemMeta">{mcp.command} {mcp.args}</span>
                          </span>
                        </span>
                        <span className="setItemActs">
                          <StateTag
                            label={isOnline
                              ? text(locale, '在线', 'Online')
                              : mcp.enabled
                                ? text(locale, '已启用', 'Enabled')
                                : text(locale, '已禁用', 'Disabled')}
                            kind={isOnline ? 'on' : mcp.enabled ? 'wait' : 'off'}
                          />
                          <span className="setRowNote">{toolCount} {text(locale, '个工具', 'tools')}</span>
                          <SetSegment
                            value={mcp.enabled ? 'on' : 'off'}
                            ariaLabel={text(locale, '启用', 'Enable')}
                            options={[
                              { value: 'on', label: text(locale, '开', 'On') },
                              { value: 'off', label: text(locale, '关', 'Off') },
                            ]}
                            onChange={() => handleToggleMcpEnabled(mcp.id)}
                          />
                          <SetGhostButton
                            label={t(locale, 'edit')}
                            onClick={() => openEditMcpPanel(mcp)}
                          />
                          <SetIconButton
                            label={t(locale, 'remove')}
                            path="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"
                            onClick={() => handleDeleteMcp(mcp.id)}
                          />
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
              <SetActions>
                <SetGhostButton label={t(locale, 'addMcp')} onClick={openAddMcpPanel} />
                <SetGhostButton
                  label={t(locale, 'refresh')}
                  onClick={() => void refreshMcpStatus('full')}
                />
              </SetActions>
            </SetGroup>
          </div>
        )}

        {activeTab === 'skills' && (
          <div className="pluginCatalogSubpane" role="tabpanel">
            <SetGroup
              title={t(locale, 'skillsRoot')}
              iconPath="M4 6h16M6 10h12M6 14h12"
            >
              <SetTextRow
                label={t(locale, 'skillsRoot')}
                sub={text(locale, '扫描并加载工作区中可用的技能定义。', 'Scan and load available skill definitions in the workspace.')}
                value={skillsRootDraft}
                onChange={setSkillsRootDraft}
              />
              <SetActions>
                <SetGhostButton
                  label={t(locale, 'saveSkillsRoot')}
                  onClick={saveSkillsRoot}
                  disabled={skillsRootDraft === config.skillsRoot}
                />
                <SetGhostButton
                  label={t(locale, 'refresh')}
                  onClick={() => void refreshSkills({ forceReload: true })}
                />
              </SetActions>
            </SetGroup>

            <SetGroup
              title={t(locale, 'skills')}
              meta={String(filteredSkills.length)}
              iconPath="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2"
            >
              {filteredSkills.length === 0 ? (
                <SetNote>{t(locale, 'noSkills')}</SetNote>
              ) : (
                <div className="setList">
                  {filteredSkills.map((skill) => (
                    <div className="setItem" key={skill.sourcePath || skill.name}>
                      <span className="setItemN">
                        <span>
                          <b>{skill.name}</b>
                          <span className="setItemMeta">{localizedSkillDescription(skill, locale)}</span>
                        </span>
                      </span>
                      <span className="setItemActs">
                        <StateTag label="Skill" kind="info" />
                        <SetIconButton
                          label={t(locale, 'remove')}
                          path="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"
                          onClick={() => void deleteSkill(skill.name)}
                        />
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </SetGroup>
          </div>
        )}

        {activeTab === 'web' && (
          <div className="pluginCatalogSubpane" role="tabpanel">
            <SetGroup
              title={text(locale, '联网工具', 'Web tools')}
              meta="2"
              iconPath="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20Z"
            >
              <SetNote>
                {text(locale, '网页读取方式按任务选择，密钥状态不展示明文。', 'Choose web reading method per task; key status is masked.')}
                {' · '}
                <b>{firecrawlConfigured ? 1 : 0}</b> {text(locale, '个已配置', 'configured')}
              </SetNote>
              <div className="setList">
                <div className="setItem">
                  <span className="setItemN">
                    <span>
                      <b>{text(locale, '本地读取', 'Local fetch')}</b>
                      <span className="setItemMeta">
                        {text(locale, '在简单页面优先使用', 'Prefer on simple pages')}
                      </span>
                    </span>
                  </span>
                  <span className="setItemActs">
                    <StateTag
                      label={firecrawlEnabled ? text(locale, '未选用', 'Inactive') : text(locale, '使用中', 'In use')}
                      kind={firecrawlEnabled ? 'off' : 'on'}
                    />
                    <SetSegment
                      value={firecrawlEnabled ? 'off' : 'on'}
                      ariaLabel={text(locale, '本地读取', 'Local fetch')}
                      options={[
                        { value: 'on', label: text(locale, '开', 'On') },
                        { value: 'off', label: text(locale, '关', 'Off') },
                      ]}
                      onChange={(next) => {
                        if (next === 'on') void handleFirecrawlToggle(false);
                      }}
                    />
                  </span>
                </div>
                <div className="setItem">
                  <span className="setItemN">
                    <span>
                      <b>Firecrawl</b>
                      <span className="setItemMeta">
                        {text(locale, '遇到动态页面时使用', 'Use on dynamic pages')}
                      </span>
                    </span>
                  </span>
                  <span className="setItemActs">
                    <StateTag
                      label={firecrawlConfigured
                        ? text(locale, '密钥已配置', 'Key configured')
                        : text(locale, '缺少密钥', 'Missing key')}
                      kind={firecrawlConfigured ? 'on' : 'off'}
                    />
                    <SetSegment
                      value={firecrawlEnabled ? 'on' : 'off'}
                      ariaLabel="Firecrawl"
                      options={[
                        { value: 'on', label: text(locale, '开', 'On') },
                        { value: 'off', label: text(locale, '关', 'Off') },
                      ]}
                      onChange={(next) => void handleFirecrawlToggle(next === 'on')}
                    />
                    <SetGhostButton
                      label={firecrawlConfigured ? text(locale, '管理密钥', 'Manage key') : text(locale, '填写密钥', 'Enter key')}
                      onClick={() => {
                        setConfig((current) => ({ ...current, webProviderKeySource: 'config' }));
                        setFirecrawlDialogOpen(true);
                      }}
                    />
                    <SetGhostButton
                      label={text(locale, '测试连接', 'Test connection')}
                      onClick={() => void refreshMcpStatus('light')}
                    />
                  </span>
                </div>
              </div>
            </SetGroup>
          </div>
        )}
      </div>
    </section>
  );
}

// 抑制未使用类型告警（保留以便后续 P2.3 接线）
export type { RecommendedMcp, RecommendedSkill, ApiKeyState, ProviderEntry };
