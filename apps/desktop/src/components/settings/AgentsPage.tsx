// 设置面板：远程助手页。对齐原型 new-ui.html:4388-4408 ——
// 「桥接平台」分组用 .provList--pick 选平台，「连接配置」分组是「标签左 · 控件右」的行。
// 桌面端特有：微信桥接诊断、钉钉 Stream 启停、dws CLI 配置。
import React, { useState } from 'react';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import { formatSuanliziErrorMessage } from '@suanlizi/protocol';
import type { Locale } from '../../config/config.js';
import type { BotConfig, BotStatus } from '../../shared/types.js';
import type { DesktopCapabilities } from '../../api/desktopBridge.js';
import { t } from '../../shared/i18n.js';
import {
  SetActions,
  SetGhostButton,
  SetGroup,
  SetNote,
  SetRow,
  SetSegmentRow,
  SetSelectRow,
  SetSwitchRow,
  SetTextRow,
} from './SetPrimitives.js';

export interface AgentsPageProps {
  locale: Locale;
  botConfig: BotConfig | null;
  botStatus: BotStatus | null;
  botDraft: BotConfig;
  weixinNotice: string;
  dingtalkNotice: string;
  dingtalkTestConvId: string;
  setDingtalkTestConvId: (value: string) => void;
  dingtalkTestConvType: 'dm' | 'group';
  setDingtalkTestConvType: (value: 'dm' | 'group') => void;
  // desktop 特有：桥接能力描述
  desktopCapabilities: DesktopCapabilities | null;
  // desktop 钉钉状态
  dingtalkConfigured: boolean;
  dingtalkStatus: BotStatus['dingtalk'] | undefined;
  // patch 直接调用 updateXxxConfig 完成 patch+save 一体
  updateWeixinConfig: (patch: Partial<BotConfig['weixin']>) => Promise<void>;
  updateDingtalkConfig: (patch: Partial<BotConfig['dingtalk']>) => Promise<void>;
  updateDwsCliConfig: (patch: Partial<BotConfig['dwsCli']>) => Promise<void>;
  patchDingtalk: (patch: Partial<BotConfig['dingtalk']>) => void;
  patchDwsCli: (patch: Partial<BotConfig['dwsCli']>) => void;
  handleWeixinLogout: () => Promise<void>;
  handleStartDingtalk: () => Promise<void>;
  handleStopDingtalk: () => Promise<void>;
  handleTestDingtalk: () => Promise<void>;
  refreshBotStatus: () => Promise<void>;
}

function text(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

/** 平台选择：原型 .provList--pick 里的 .prov 条目。 */
type RemotePlatform = 'weixin' | 'dingtalk' | 'dws';

// 桌面桥接状态文案
export function desktopBridgeStatusLabel(capabilities: DesktopCapabilities | null, locale: Locale): string {
  if (capabilities?.weixinBridge.managedAvailable) return locale === 'zh' ? '可用' : 'Available';
  if (capabilities?.weixinBridge.reason === 'not_bundled') return locale === 'zh' ? '组件未打包' : 'Component not bundled';
  if (capabilities?.weixinBridge.reason === 'unsupported') return locale === 'zh' ? '仅桌面端可用' : 'Desktop only';
  return locale === 'zh' ? '未运行' : 'Not running';
}

// 桥接诊断片段：用于在退登按钮下方展示监听/轮询/消息计数等
export function weixinBridgeDiagnostics(status: BotStatus, locale: Locale): Array<{ label: string; tone?: 'bad' }> {
  const bridgeStatus = status.weixin?.bridgeStatus;
  const monitors = bridgeStatus?.monitors ?? [];
  const activeMonitor = monitors.find((monitor) => monitor.running) ?? monitors[0];
  if (!activeMonitor) {
    return [{
      label: locale === 'zh' ? '监听：未启动' : 'Monitor: not started',
      tone: bridgeStatus?.error ? 'bad' : undefined,
    }];
  }
  const runningLabel = activeMonitor.running
    ? (locale === 'zh' ? '监听中' : 'Monitoring')
    : (locale === 'zh' ? '未监听' : 'Stopped');
  const result = [
    { label: runningLabel, tone: activeMonitor.running ? undefined : 'bad' as const },
    { label: `${locale === 'zh' ? '轮询' : 'Polls'} ${activeMonitor.pollCount ?? 0}` },
    { label: `${locale === 'zh' ? '消息' : 'Messages'} ${activeMonitor.messageCount ?? 0}` },
    { label: `${locale === 'zh' ? '投递' : 'Webhooks'} ${activeMonitor.webhookCount ?? 0}` },
  ];
  if (activeMonitor.lastError) {
    result.push({
      label: `${locale === 'zh' ? '最后错误' : 'Last error'}: ${formatSuanliziErrorMessage(undefined, activeMonitor.lastError, locale)}`,
      tone: 'bad' as const,
    });
  }
  return result;
}

export function AgentsPage({
  locale,
  botStatus,
  botDraft,
  weixinNotice,
  dingtalkNotice,
  dingtalkTestConvId,
  setDingtalkTestConvId,
  dingtalkTestConvType,
  setDingtalkTestConvType,
  desktopCapabilities,
  dingtalkConfigured,
  dingtalkStatus,
  updateWeixinConfig,
  updateDingtalkConfig,
  updateDwsCliConfig,
  patchDingtalk,
  patchDwsCli,
  handleWeixinLogout,
  handleStartDingtalk,
  handleStopDingtalk,
  handleTestDingtalk,
  refreshBotStatus,
}: AgentsPageProps) {
  const [platform, setPlatform] = useState<RemotePlatform>('weixin');
  const weixinOnline = botStatus?.weixin?.bridge === 'online';
  const weixinConnected = botStatus?.weixin?.connected;
  const dingtalkStreamRunning = dingtalkStatus?.streamRunning ?? false;

  const platforms: Array<{ id: RemotePlatform; name: string; desc: string }> = [
    {
      id: 'weixin',
      name: text(locale, '个人微信桥接', 'Personal WeChat bridge'),
      desc: text(locale, '个人号消息桥接到当前线程', 'Bridge personal messages into this thread'),
    },
    {
      id: 'dingtalk',
      name: text(locale, '钉钉机器人', 'DingTalk bot'),
      desc: text(locale, '群机器人 Webhook 推送', 'Group robot webhook push'),
    },
    {
      id: 'dws',
      name: text(locale, '钉钉 CLI (dws)', 'DingTalk CLI (dws)'),
      desc: text(locale, '本地命令行工具接入', 'Local CLI integration'),
    },
  ];

  return (
    <section className="setMain" id="settings-remote">
      <SettingsPageHeader
        title={text(locale, '远程助手', '远程助手')}
        hint={text(locale, '桥接平台 · 连接状态', '桥接平台 · 连接状态')}
      />
      <div className="setMainScroll">
        <SetGroup
          title={text(locale, '桥接平台', 'Bridge platform')}
          iconPath="M4 4h16v12H7l-3 3Z"
        >
          <div className="provList provList--pick">
            {platforms.map((item) => (
              <button
                key={item.id}
                className={['prov', platform === item.id ? 'prov--on' : ''].filter(Boolean).join(' ')}
                type="button"
                aria-pressed={platform === item.id}
                onClick={() => setPlatform(item.id)}
              >
                <span className="provN">{item.name}</span>
                <span className="provM provM--static">{item.desc}</span>
              </button>
            ))}
          </div>
        </SetGroup>

        {platform === 'weixin' ? (
          <>
            <SetGroup
              title={text(locale, '连接配置', 'Connection')}
              iconPath="M12 8v4l3 2"
            >
              <SetSwitchRow
                label={text(locale, '启用微信桥接', 'Enable WeChat bridge')}
                on={botDraft.weixin.enabled}
                onChange={(next) => void updateWeixinConfig({ enabled: next })}
              />
              <SetRow
                label={text(locale, '账号', 'Account')}
                sub={desktopBridgeStatusLabel(desktopCapabilities, locale)}
              >
                <span className="setRowNote">
                  {botDraft.weixin.accountId || text(locale, '未登录', 'Not signed in')}
                </span>
              </SetRow>
              <SetSelectRow
                label={text(locale, '关联对话', 'Linked thread')}
                value={botDraft.weixin.activeThreadId}
                options={[{ value: '', label: text(locale, '当前工作区 · 项目设计', 'Current workspace · project design') }]}
                onChange={(next) => void updateWeixinConfig({ activeThreadId: next })}
              />
              <SetSegmentRow
                label={text(locale, '桥接模式', 'Bridge mode')}
                value={botDraft.weixin.bridgeMode}
                options={[
                  { value: 'desktop_managed', label: text(locale, '桌面托管', 'Desktop managed') },
                  { value: 'external_rpc', label: text(locale, '外部 RPC', 'External RPC') },
                ]}
                onChange={(next) => void updateWeixinConfig({ bridgeMode: next as 'desktop_managed' | 'external_rpc' })}
              />
              <SetTextRow
                label={text(locale, '桥接地址', 'Bridge URL')}
                value={botDraft.weixin.bridgeUrl}
                onChange={(next) => void updateWeixinConfig({ bridgeUrl: next })}
              />
              <SetSwitchRow
                label={text(locale, '自动监听', 'Auto monitor')}
                sub={text(locale, '应用启动后自动拉起桥接', 'Start the bridge when the app launches')}
                on={botDraft.weixin.autoStartMonitor}
                onChange={(next) => void updateWeixinConfig({ autoStartMonitor: next })}
              />
              <SetSwitchRow
                label={text(locale, '连接时同步微信历史消息', 'Sync prior WeChat messages on connect')}
                on={botDraft.weixin.syncHistoryOnConnect}
                onChange={(next) => void updateWeixinConfig({ syncHistoryOnConnect: next })}
              />
              <SetRow label={text(locale, '桥接服务', 'Bridge service')}>
                <span className={['setTag', weixinOnline ? 'setTag--on' : 'setTag--off'].join(' ')}>
                  <i aria-hidden="true" />
                  {weixinOnline ? text(locale, '在线', 'Online') : text(locale, '离线', 'Offline')}
                </span>
              </SetRow>
              <SetActions>
                {weixinConnected ? (
                  <SetGhostButton
                    label={text(locale, '退出登录', 'Log out')}
                    onClick={() => void handleWeixinLogout()}
                  />
                ) : null}
                <SetGhostButton
                  label={t(locale, 'refresh')}
                  onClick={() => void refreshBotStatus()}
                />
              </SetActions>
              {botStatus?.weixin?.bridgeStatus ? (
                <SetNote>
                  {weixinBridgeDiagnostics(botStatus, locale).map((item) => item.label).join(' · ')}
                </SetNote>
              ) : null}
              {weixinNotice || botStatus?.weixin?.error ? (
                <SetNote>{weixinNotice || botStatus?.weixin?.error}</SetNote>
              ) : null}
            </SetGroup>
          </>
        ) : null}

        {platform === 'dingtalk' ? (
          <>
            <SetGroup
              title={text(locale, '连接配置', 'Connection')}
              iconPath="M12 8v4l3 2"
            >
              <SetSwitchRow
                label={text(locale, '启用钉钉机器人', 'Enable DingTalk bot')}
                on={botDraft.dingtalk.enabled}
                onChange={(next) => void updateDingtalkConfig({ enabled: next })}
              />
              <SetSegmentRow
                label={text(locale, '连接模式', 'Connection mode')}
                value={botDraft.dingtalk.connectionMode}
                options={[
                  { value: 'stream', label: text(locale, '长连接', 'Stream') },
                  { value: 'webhook', label: text(locale, 'Webhook', 'Webhook') },
                ]}
                onChange={(next) => {
                  patchDingtalk({ connectionMode: next as 'stream' | 'webhook' });
                  void updateDingtalkConfig({ connectionMode: next as 'stream' | 'webhook' });
                }}
              />
              <SetTextRow
                label="Client ID (AppKey)"
                value={botDraft.dingtalk.clientId}
                onChange={(next) => {
                  patchDingtalk({ clientId: next });
                }}
                onBlur={() => void updateDingtalkConfig({ clientId: botDraft.dingtalk.clientId })}
              />
              <SetTextRow
                label="Client Secret (AppSecret)"
                value={botDraft.dingtalk.clientSecret}
                secret
                onChange={(next) => patchDingtalk({ clientSecret: next })}
                onBlur={() => void updateDingtalkConfig({ clientSecret: botDraft.dingtalk.clientSecret })}
              />
              <SetTextRow
                label={text(locale, '机器人 Code', 'Robot code')}
                sub={text(locale, '可选', 'Optional')}
                value={botDraft.dingtalk.robotCode}
                onChange={(next) => patchDingtalk({ robotCode: next })}
                onBlur={() => void updateDingtalkConfig({ robotCode: botDraft.dingtalk.robotCode })}
              />
              <SetTextRow
                label={text(locale, 'Webhook 签名密钥', 'Webhook secret')}
                value={botDraft.dingtalk.webhookSecret}
                secret
                onChange={(next) => patchDingtalk({ webhookSecret: next })}
                onBlur={() => void updateDingtalkConfig({ webhookSecret: botDraft.dingtalk.webhookSecret })}
              />
              <SetTextRow
                label={text(locale, '默认对话 Thread', 'Default thread')}
                sub={text(locale, '留空则使用默认收件线程', 'Leave empty to use the inbox thread')}
                value={botDraft.dingtalk.activeThreadId}
                onChange={(next) => patchDingtalk({ activeThreadId: next })}
                onBlur={() => void updateDingtalkConfig({ activeThreadId: botDraft.dingtalk.activeThreadId })}
              />
              <SetSwitchRow
                label={text(locale, '服务启动时自动连接', 'Auto-connect on startup')}
                on={botDraft.dingtalk.autoStart}
                onChange={(next) => void updateDingtalkConfig({ autoStart: next })}
              />
              <SetRow label={text(locale, '状态', 'Status')}>
                <span className={['setTag', dingtalkStreamRunning ? 'setTag--on' : dingtalkConfigured ? 'setTag--wait' : 'setTag--off'].join(' ')}>
                  <i aria-hidden="true" />
                  {dingtalkStreamRunning
                    ? text(locale, '已连接', 'Connected')
                    : dingtalkConfigured
                      ? text(locale, '已配置未连接', 'Configured, not connected')
                      : text(locale, '未配置', 'Not configured')}
                </span>
              </SetRow>
              <SetActions>
                {dingtalkStreamRunning ? (
                  <SetGhostButton
                    label={text(locale, '停止 Stream', 'Stop Stream')}
                    onClick={() => void handleStopDingtalk()}
                    disabled={!dingtalkConfigured || !botDraft.dingtalk.enabled}
                  />
                ) : (
                  <SetGhostButton
                    label={text(locale, '启动 Stream', 'Start Stream')}
                    onClick={() => void handleStartDingtalk()}
                    disabled={!dingtalkConfigured || !botDraft.dingtalk.enabled}
                  />
                )}
              </SetActions>
              {dingtalkNotice ? <SetNote>{dingtalkNotice}</SetNote> : null}
            </SetGroup>

            <SetGroup
              title={text(locale, '群与白名单', 'Group and allowlist')}
              iconPath="M4 6h16M6 10h12M6 14h12"
            >
              <SetTextRow
                label={text(locale, '目标群名称', 'Target group name')}
                sub={text(locale, '可选', 'Optional')}
                value={botDraft.dingtalk.targetGroupName}
                onChange={(next) => patchDingtalk({ targetGroupName: next })}
                onBlur={() => void updateDingtalkConfig({ targetGroupName: botDraft.dingtalk.targetGroupName })}
              />
              <SetTextRow
                label={text(locale, '目标群会话 ID', 'Target group conversation ID')}
                value={botDraft.dingtalk.targetGroupConversationId}
                onChange={(next) => patchDingtalk({ targetGroupConversationId: next })}
                onBlur={() => void updateDingtalkConfig({ targetGroupConversationId: botDraft.dingtalk.targetGroupConversationId })}
              />
              <SetTextRow
                label={text(locale, '白名单用户 staffId', 'Allowed staffIds')}
                sub={text(locale, '逗号分隔，留空表示所有用户可访问', 'Comma-separated; empty = open to all')}
                value={botDraft.dingtalk.allowedUsers.join(',')}
                onChange={(next) => patchDingtalk({ allowedUsers: next.split(',').map((item) => item.trim()).filter(Boolean) })}
                onBlur={() => void updateDingtalkConfig({ allowedUsers: botDraft.dingtalk.allowedUsers })}
              />
              {dingtalkStatus?.lastDetectedGroupConversationId ? (
                <SetNote>
                  {text(locale, '最近检测到群 ID：', 'Last detected group ID: ')}
                  {dingtalkStatus.lastDetectedGroupConversationId}
                </SetNote>
              ) : null}
            </SetGroup>

            <SetGroup
              title={text(locale, '发送测试', 'Send test')}
              iconPath="M4 12h16M12 4v16"
            >
              <SetTextRow
                label="conversationId"
                value={dingtalkTestConvId}
                onChange={setDingtalkTestConvId}
                placeholder={text(locale, '填写会话 ID', 'Fill in conversationId')}
              />
              <SetSelectRow
                label={text(locale, '会话类型', 'Conversation type')}
                value={dingtalkTestConvType}
                options={[
                  { value: 'dm', label: text(locale, '单聊', 'DM') },
                  { value: 'group', label: text(locale, '群聊', 'Group') },
                ]}
                onChange={(next) => setDingtalkTestConvType(next as 'dm' | 'group')}
              />
              <SetActions>
                <SetGhostButton
                  label={text(locale, '发送测试消息', 'Send test')}
                  onClick={() => void handleTestDingtalk()}
                  disabled={!dingtalkConfigured || !dingtalkTestConvId.trim()}
                />
              </SetActions>
            </SetGroup>
          </>
        ) : null}

        {platform === 'dws' ? (
          <SetGroup
            title={text(locale, '连接配置', 'Connection')}
            iconPath="M12 8v4l3 2"
          >
            <SetSwitchRow
              label={text(locale, '启用 dws CLI', 'Enable dws CLI')}
              on={botDraft.dwsCli.enabled}
              onChange={(next) => void updateDwsCliConfig({ enabled: next })}
            />
            <SetTextRow
              label={text(locale, '二进制路径', 'Binary path')}
              value={botDraft.dwsCli.binaryPath}
              onChange={(next) => patchDwsCli({ binaryPath: next })}
              onBlur={() => void updateDwsCliConfig({ binaryPath: botDraft.dwsCli.binaryPath })}
              placeholder="/usr/local/bin/dws"
            />
            <SetTextRow
              label="Client ID (AppKey)"
              value={botDraft.dwsCli.clientId}
              onChange={(next) => patchDwsCli({ clientId: next })}
              onBlur={() => void updateDwsCliConfig({ clientId: botDraft.dwsCli.clientId })}
              placeholder="dingxxxxxxxxxx"
            />
            <SetTextRow
              label="Client Secret (AppSecret)"
              value={botDraft.dwsCli.clientSecret}
              secret
              onChange={(next) => patchDwsCli({ clientSecret: next })}
              onBlur={() => void updateDwsCliConfig({ clientSecret: botDraft.dwsCli.clientSecret })}
              placeholder="••••••••"
            />
            <SetActions>
              <SetGhostButton label={t(locale, 'refresh')} onClick={() => void refreshBotStatus()} />
            </SetActions>
          </SetGroup>
        ) : null}
      </div>
    </section>
  );
}
