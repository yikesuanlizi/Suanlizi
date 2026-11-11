// 设置面板：插件中心。对齐原型 new-ui.html:4370-4386 ——
// 内层 tab：推荐 / Skills / MCP / 联网工具。每个 tab 内是 .setGroup + .setList 条目行，
// 避免插件数量增长后整页无限拉长。
import React, { useState } from 'react';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import type { Locale, RunConfig } from '../../config/config.js';
import type { McpConfig, McpServerStatus, SkillEntry, WebProviderPublicConfig } from '../../shared/types.js';
import { t } from '../../shared/i18n.js';
import { recommendedPluginCatalog, type RecommendedMcp, type RecommendedSkill } from '../../features/settings/pluginCatalog.js';
import { localizedSkillDescription } from '../../features/settings/skillDescriptions.js';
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
  const [activeTab, setActiveTab] = useState<'recommended' | 'skills' | 'mcp' | 'web'>('recommended');
  const firecrawlMasked = webProviderState?.firecrawl.masked ?? '';
  const firecrawlHasPreview = /[.•·]/.test(firecrawlMasked);
  const firecrawlConfigured = Boolean(webProviderState?.firecrawl.configured && firecrawlHasPreview);
  const firecrawlEnabled = config.webProvider === 'firecrawl';

  function handleToggleMcpEnabled(id: string) {
    setMcps((current) => current.map((item) => (
      item.id === id ? { ...item, enabled: !item.enabled } : item
    )));
  }

  function handleDeleteMcp(id: string) {
    setMcps((current) => current.filter((item) => item.id !== id));
  }

  return (
    <section className="setMain" id="settings-plugins">
      <SettingsPageHeader
        title={text(locale, '插件中心', '插件中心')}
        hint={text(locale, '推荐 · Skills · MCP · 联网工具', 'Recommended · Skills · MCP · Web tools')}
      />
      <div className="setMainScroll">
        <div className="pluginTabBar">
          <SetSegment
            value={activeTab}
            ariaLabel={text(locale, '插件分类', 'Plugin category')}
            options={[
              { value: 'recommended', label: text(locale, '推荐', 'Recommended') },
              { value: 'skills', label: `Skills${skillsList.length ? ` ${skillsList.length}` : ''}` },
              { value: 'mcp', label: `MCP${mcps.length ? ` ${mcps.length}` : ''}` },
              { value: 'web', label: text(locale, '联网工具', 'Web tools') },
            ]}
            onChange={(next) => setActiveTab(next as typeof activeTab)}
          />
        </div>

        <SetGroup
          className={activeTab === 'skills' ? undefined : 'pluginTabPanelHidden'}
          title={text(locale, 'Skills 根目录', 'Skills root')}
          iconPath="M4 6h16M6 10h12M6 14h12"
        >
          <SetTextRow
            label={text(locale, 'Skills 根目录', 'Skills root')}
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

        {pluginNotice ? <SetNote>{pluginNotice}</SetNote> : null}

        <SetGroup
          className={activeTab === 'recommended' ? undefined : 'pluginTabPanelHidden'}
          title={text(locale, '推荐', 'Recommended')}
          meta={String(recommendedPluginCatalog.length)}
          iconPath="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2"
        >
          <div className="setList">
            {recommendedPluginCatalog.map((item) => {
              const installed = item.type === 'skill'
                ? skillsList.some((skill) => skill.name === item.name)
                : mcps.some((mcp) => mcp.name === item.name);
              const name = locale === 'zh' ? item.titleZh : item.titleEn;
              const description = locale === 'zh' ? item.descriptionZh : item.descriptionEn;
              return (
                <div className="setItem" key={item.id}>
                  <span className="setItemN">
                    <span>
                      <b>{name}</b>
                      <span className="setItemMeta">{description}</span>
                    </span>
                  </span>
                  <span className="setItemActs">
                    <StateTag
                      label={item.type === 'skill' ? 'Skill' : 'MCP'}
                      kind="info"
                    />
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
        </SetGroup>

        <SetGroup
          className={activeTab === 'mcp' ? undefined : 'pluginTabPanelHidden'}
          title="MCP"
          meta={String(mcps.length)}
          iconPath="M4 6h16M6 10h12M6 14h12"
        >
          {mcps.length === 0 ? (
            <SetNote>{text(locale, '暂无 MCP 服务器', 'No MCP servers')}</SetNote>
          ) : (
            <div className="setList">
              {mcps.map((mcp) => {
                const status = mcpStatuses.find((item) => item.id === mcp.id);
                const isOnline = isMcpOnline(status);
                const toolCount = countTools(status);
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
                          { value: 'on', label: '开' },
                          { value: 'off', label: '关' },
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

        <SetGroup
          className={activeTab === 'skills' ? undefined : 'pluginTabPanelHidden'}
          title={t(locale, 'skills')}
          meta={String(skillsList.length)}
          iconPath="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2"
        >
          {skillsList.length === 0 ? (
            <SetNote>{t(locale, 'noSkills')}</SetNote>
          ) : (
            <div className="setList">
              {skillsList.map((skill) => (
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

        <SetGroup
          className={activeTab === 'web' ? undefined : 'pluginTabPanelHidden'}
          title={text(locale, '联网工具', 'Web tools')}
          meta="2"
          iconPath="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20Z"
        >
          <div className="setList">
            <div className="setItem">
              <span className="setItemN">
                <span>
                  <b>{text(locale, '本地读取', 'Local fetch')}</b>
                  <span className="setItemMeta">{text(locale, '在简单页面优先使用，将页面正文转为可读取文本', 'Prefer on simple pages; convert the body to readable text')}</span>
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
                    { value: 'on', label: '开' },
                    { value: 'off', label: '关' },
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
                  <span className="setItemMeta">{text(locale, '遇到动态页面时使用，通过专用 API 读取渲染后的内容', 'Use on dynamic pages; read rendered content via a dedicated API')}</span>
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
                    { value: 'on', label: '开' },
                    { value: 'off', label: '关' },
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
    </section>
  );
}
