// 设置面板：远程助手页（微信桥接、钉钉机器人、dws CLI、飞书/QQ 预留）
// 对齐原型 new-ui.html:4388-4408 —— 每个平台一个 .setGroup，组内是「标签左 · 控件右」的行，
// 操作按钮落在组尾的 .setActions，状态用 .setTag。
import type React from 'react';
import type { Locale } from '../../config/config.js';
import type { BotConfig, BotStatus } from '../../shared/types.js';
import { t } from '../../shared/i18n.js';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import {
  SetActions,
  SetGhostButton,
  SetGroup,
  SetNote,
  SetRow,
  SetSelectRow,
  SetSubHead,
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
  // patch / save 委托给父组件，让 web 与 desktop 共用同一份 page
  patchWeixin: (patch: Partial<BotConfig['weixin']>) => void;
  patchDingtalk: (patch: Partial<BotConfig['dingtalk']>) => void;
  patchDwsCli: (patch: Partial<BotConfig['dwsCli']>) => void;
  patchFeishu: (patch: Partial<BotConfig['feishu']>) => void;
  patchQq: (patch: Partial<BotConfig['qq']>) => void;
  saveWeixinConfig: () => Promise<void>;
  saveDingtalkConfig: () => Promise<void>;
  saveDwsCliConfig: () => Promise<void>;
  handleStartDingtalk: () => Promise<void>;
  handleStopDingtalk: () => Promise<void>;
  handleTestDingtalk: () => Promise<void>;
  refreshBotStatus: () => Promise<void>;
  // desktop 特有：注入额外的微信桥接说明区块（可选）
  extraWeixinNotice?: React.ReactNode;
}

function text(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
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
  patchWeixin,
  patchDingtalk,
  patchDwsCli,
  patchFeishu,
  patchQq,
  saveWeixinConfig,
  saveDingtalkConfig,
  saveDwsCliConfig,
  handleStartDingtalk,
  handleStopDingtalk,
  handleTestDingtalk,
  refreshBotStatus,
  extraWeixinNotice,
}: AgentsPageProps) {
  const weixinOnline = botStatus?.weixin?.bridge === 'online';
  const weixinConnected = botStatus?.weixin?.connected;

  const dingtalkStreamRunning = botStatus?.dingtalk?.streamRunning ?? false;
  const dingtalkConfigured = botStatus?.dingtalk?.configured ?? false;

  return (
    <section className="setMain" id="settings-remote">
      <SettingsPageHeader
        title={text(locale, '远程助手', 'Remote bots')}
        hint={text(locale, '桥接平台 · 连接状态', 'Bridge platform · Connection status')}
      />

      <div className="setMainScroll">
        {/* 个人微信桥接 */}
        <SetGroup
          title={text(locale, '个人微信桥接', 'Personal WeChat bridge')}
          meta={weixinConnected
            ? text(locale, '已登录 · 桥接在线', 'Signed in · Bridge online')
            : text(locale, '未登录 · 桥接未连接', 'Not signed in · Bridge offline')}
          iconPath="M4 4h16v12H7l-3 3Z"
        >
          <SetSwitchRow
            label={text(locale, '启用微信桥接', 'Enable WeChat bridge')}
            on={botDraft.weixin.enabled}
            onChange={(checked) => patchWeixin({ enabled: checked })}
            locale={locale}
          />
          <SetTextRow
            label={text(locale, '桥接地址', 'Bridge URL')}
            value={botDraft.weixin.bridgeUrl}
            onChange={(value) => patchWeixin({ bridgeUrl: value })}
            placeholder="http://127.0.0.1:18790/api/v1/admin/rpc"
          />
          <SetRow label={text(locale, '已登录账号', 'Account')}>
            <span className="setRowNote">
              {botDraft.weixin.accountId || text(locale, '未登录', 'Not signed in')}
            </span>
          </SetRow>
          <SetSelectRow
            label={text(locale, '关联对话', 'Linked thread')}
            value={botDraft.weixin.activeThreadId}
            options={[{ value: '', label: text(locale, '当前工作区 · 项目设计', 'Current workspace · project design') }]}
            onChange={(value) => patchWeixin({ activeThreadId: value })}
          />
          <SetSwitchRow
            label={text(locale, '连接时同步微信历史消息', 'Sync WeChat history on connect')}
            on={botDraft.weixin.syncHistoryOnConnect}
            onChange={(checked) => patchWeixin({ syncHistoryOnConnect: checked })}
            locale={locale}
          />

          <SetSubHead>{text(locale, '运行状态', 'Runtime status')}</SetSubHead>
          <SetRow label={text(locale, '桥接服务', 'Bridge service')}>
            <span className={['setTag', weixinOnline ? 'setTag--on' : 'setTag--off'].join(' ')}>
              <i aria-hidden="true" />
              {weixinOnline ? text(locale, '在线', 'Online') : text(locale, '离线', 'Offline')}
            </span>
          </SetRow>
          <SetRow label={text(locale, '桥接模式', 'Bridge mode')}>
            <span className="setRowNote">{botDraft.weixin.bridgeMode}</span>
          </SetRow>
          <SetRow label={text(locale, '活跃对话', 'Active thread')}>
            <span className="setRowNote">{botDraft.weixin.activeThreadId || '-'}</span>
          </SetRow>
          <SetRow label={text(locale, '自动监听', 'Auto monitor')}>
            <span className="setRowNote">
              {botDraft.weixin.autoStartMonitor ? text(locale, '开启', 'On') : text(locale, '关闭', 'Off')}
            </span>
          </SetRow>

          <SetActions>
            <SetGhostButton
              label={text(locale, '保存配置', 'Save config')}
              onClick={() => void saveWeixinConfig()}
            />
            <SetGhostButton label={text(locale, '重新扫码', 'Re-scan QR')} />
            <SetGhostButton label={text(locale, '退出登录', 'Sign out')} />
            <SetGhostButton
              label={t(locale, 'refresh')}
              onClick={() => void refreshBotStatus()}
            />
          </SetActions>
          {extraWeixinNotice}
          {weixinNotice || botStatus?.weixin?.error ? (
            <SetNote>{weixinNotice || botStatus?.weixin?.error}</SetNote>
          ) : null}
        </SetGroup>

        {/* 钉钉机器人 */}
        <SetGroup
          title={text(locale, '钉钉机器人', 'DingTalk Bot')}
          meta={dingtalkStreamRunning
            ? text(locale, 'Stream 已连接', 'Stream connected')
            : dingtalkConfigured
              ? text(locale, '已配置未连接', 'Configured, not connected')
              : text(locale, '未配置', 'Not configured')}
          iconPath="M12 8v4l3 2"
        >
          <SetSwitchRow
            label={text(locale, '启用钉钉机器人', 'Enable DingTalk bot')}
            on={botDraft.dingtalk.enabled}
            onChange={(checked) => patchDingtalk({ enabled: checked })}
            locale={locale}
          />
          <SetSelectRow
            label={text(locale, '连接模式', 'Connection mode')}
            value={botDraft.dingtalk.connectionMode}
            options={[
              { value: 'stream', label: text(locale, 'Stream Push（无需公网）', 'Stream Push (no public IP)') },
              { value: 'webhook', label: text(locale, 'Webhook（需公网回调）', 'Webhook (public callback)') },
            ]}
            onChange={(value) => patchDingtalk({ connectionMode: value as 'stream' | 'webhook' })}
          />
          <SetTextRow
            label={text(locale, '机器人 Code（可选）', 'Robot Code (optional)')}
            value={botDraft.dingtalk.robotCode}
            onChange={(value) => patchDingtalk({ robotCode: value })}
            placeholder="robotCode"
          />
          <SetTextRow
            label={text(locale, 'AI 卡片模板 ID（可选）', 'AI Card template ID (optional)')}
            value={botDraft.dingtalk.cardTemplateId}
            onChange={(value) => patchDingtalk({ cardTemplateId: value })}
          />
          <SetTextRow
            label="Client ID (AppKey)"
            value={botDraft.dingtalk.clientId}
            onChange={(value) => patchDingtalk({ clientId: value })}
            placeholder="dingxxxxxxxxxx"
          />
          <SetTextRow
            label="Client Secret (AppSecret)"
            secret
            value={botDraft.dingtalk.clientSecret}
            onChange={(value) => patchDingtalk({ clientSecret: value })}
            placeholder="••••••••"
          />
          <SetTextRow
            label={text(locale, 'Webhook 签名密钥', 'Webhook secret')}
            secret
            value={botDraft.dingtalk.webhookSecret}
            onChange={(value) => patchDingtalk({ webhookSecret: value })}
          />
          <SetActions>
            <SetGhostButton
              label={text(locale, '保存钉钉配置', 'Save DingTalk config')}
              onClick={() => void saveDingtalkConfig()}
            />
            {botDraft.dingtalk.enabled && botDraft.dingtalk.clientId && botDraft.dingtalk.clientSecret ? (
              dingtalkStreamRunning ? (
                <SetGhostButton
                  label={text(locale, '停止 Stream', 'Stop stream')}
                  onClick={() => void handleStopDingtalk()}
                />
              ) : (
                <SetGhostButton
                  label={text(locale, '启动 Stream', 'Start stream')}
                  onClick={() => void handleStartDingtalk()}
                />
              )
            ) : null}
          </SetActions>
          {dingtalkNotice || botStatus?.dingtalk?.error ? (
            <SetNote>{dingtalkNotice || botStatus?.dingtalk?.error}</SetNote>
          ) : null}
        </SetGroup>

        <SetGroup
          title={text(locale, '群与白名单', 'Group & allowlist')}
          iconPath="M4 6h16M6 10h12M6 14h12"
        >
          <SetTextRow
            label={text(locale, '目标群名称', 'Target group name')}
            value={botDraft.dingtalk.targetGroupName}
            onChange={(value) => patchDingtalk({ targetGroupName: value })}
            placeholder={text(locale, '可选', 'Optional')}
          />
          <SetTextRow
            label={text(locale, '群 conversationId', 'Group conversationId')}
            value={botDraft.dingtalk.targetGroupConversationId}
            onChange={(value) => patchDingtalk({ targetGroupConversationId: value })}
            placeholder="cidxxxx"
          />
          <SetTextRow
            label={text(locale, '允许用户 staffId', 'Allowed staffIds')}
            value={botDraft.dingtalk.allowedUsers.join(',')}
            onChange={(value) => patchDingtalk({
              allowedUsers: value.split(',').map((item) => item.trim()).filter(Boolean),
            })}
            placeholder="manager123, dev456"
          />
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
            onChange={(value) => setDingtalkTestConvType(value as 'dm' | 'group')}
          />
          <SetSwitchRow
            label={text(locale, '服务启动时自动连接', 'Auto-connect on startup')}
            on={botDraft.dingtalk.autoStart}
            onChange={(checked) => patchDingtalk({ autoStart: checked })}
            locale={locale}
          />
          <SetActions>
            <SetGhostButton
              label={text(locale, '发送测试消息', 'Send test')}
              onClick={() => void handleTestDingtalk()}
            />
          </SetActions>
        </SetGroup>

        {/* 钉钉 CLI 与其他平台 */}
        <SetGroup
          title={text(locale, '钉钉 CLI (dws)', 'DingTalk CLI (dws)')}
          meta={botDraft.dwsCli.enabled ? text(locale, '已启用', 'Enabled') : text(locale, '未启用', 'Disabled')}
          iconPath="M4 6h16M6 10h12M6 14h12"
        >
          <SetTextRow
            label={text(locale, '二进制路径', 'Binary path')}
            value={botDraft.dwsCli.binaryPath}
            onChange={(value) => patchDwsCli({ binaryPath: value })}
            placeholder="dws.exe"
          />
          <SetTextRow
            label="Client ID (AppKey)"
            value={botDraft.dwsCli.clientId}
            onChange={(value) => patchDwsCli({ clientId: value })}
            placeholder="dingxxxxxxxxxx"
          />
          <SetTextRow
            label="Client Secret (AppSecret)"
            secret
            value={botDraft.dwsCli.clientSecret}
            onChange={(value) => patchDwsCli({ clientSecret: value })}
            placeholder="••••••••"
          />
          <SetActions>
            <SetGhostButton
              label={text(locale, '保存 CLI 配置', 'Save CLI config')}
              onClick={() => void saveDwsCliConfig()}
            />
          </SetActions>
        </SetGroup>

        <SetGroup
          title={text(locale, '飞书与 QQ', 'Feishu & QQ')}
          iconPath="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"
        >
          <SetSwitchRow
            label={text(locale, '飞书', 'Feishu')}
            on={botDraft.feishu.enabled}
            onChange={(checked) => patchFeishu({ enabled: checked })}
            locale={locale}
          />
          <SetSwitchRow
            label="QQ"
            on={botDraft.qq.enabled}
            onChange={(checked) => patchQq({ enabled: checked })}
            locale={locale}
          />
        </SetGroup>
      </div>
    </section>
  );
}
