// 设置面板：监控。对齐原型 new-ui.html:4355-4368 —— 两张 .setGroup
// （监控策略 / 阈值），开关用 .setSeg 两档段控件，不是 iOS 滑动开关。
import React from 'react';
import type { Locale, RunConfig } from '../../config/config.js';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import { SetActions, SetGhostButton, SetGroup, SetNumberRow, SetSwitchRow } from './SetPrimitives.js';

export interface MonitorPageProps {
  locale: Locale;
  config: RunConfig;
  setConfig: React.Dispatch<React.SetStateAction<RunConfig>>;
  markDirty: (field: string, dirty: boolean) => void;
  dirtyFields: Record<string, boolean>;
  onSave?: (patch?: MonitorSettingsPatch) => void | Promise<void>;
}

export type MonitorSettingsPatch = Partial<Pick<RunConfig,
  'monitorPanelVisible'
  | 'systemMonitorSamplingEnabled'
  | 'systemMonitorLogRecordingEnabled'
  | 'systemMonitorGuardEnabled'
  | 'systemMonitorThresholds'>>;

function text(locale: Locale, zh: string, en: string): string { return locale === 'zh' ? zh : en; }

const thresholdLabels = {
  cpuLight: ['CPU 提醒', 'CPU notice'],
  cpuModerate: ['CPU 限制', 'CPU limit'],
  cpuSevere: ['CPU 严重', 'CPU severe'],
  memLight: ['内存提醒', 'Memory notice'],
  memModerate: ['内存限制', 'Memory limit'],
  memSevere: ['内存严重', 'Memory severe'],
} as const;

export function MonitorPage({ locale, config, setConfig, markDirty, onSave }: MonitorPageProps) {
  function update<K extends keyof RunConfig>(field: K, value: RunConfig[K]) {
    setConfig((current) => ({ ...current, [field]: value }));
    markDirty(String(field), true);
    if (field === 'monitorPanelVisible'
      || field === 'systemMonitorSamplingEnabled'
      || field === 'systemMonitorLogRecordingEnabled'
      || field === 'systemMonitorGuardEnabled') {
      void onSave?.({ [field]: value } as MonitorSettingsPatch);
    }
  }
  return (
    <section className="setMain" id="settings-monitor">
      <SettingsPageHeader
        title={text(locale, '监控', 'Monitor')}
        hint={text(locale, '面板 · 采样 · 阈值保护', 'Panel · sampling · thresholds')}
      />
      <div className="setMainScroll">
        <SetGroup
          title={text(locale, '监控策略', 'Monitoring policy')}
          meta={text(locale, '控制监控入口与后台采样行为。', 'Controls the monitor entry and background sampling.')}
          iconPath="M3 12h4l3-8 4 16 3-8h4"
        >
          <SetSwitchRow
            locale={locale}
            label={text(locale, '监控面板显示', 'Monitor panel')}
            sub={text(locale, '显示或隐藏顶部监控入口。', 'Show or hide the monitor entry.')}
            on={config.monitorPanelVisible !== false}
            onChange={(value) => update('monitorPanelVisible', value)}
          />
          <SetSwitchRow
            locale={locale}
            label={text(locale, '系统性能采样', 'System performance sampling')}
            sub={text(locale, '在后台定时读取 CPU、内存和磁盘状态。', 'Periodically reads CPU, memory, and disk usage in the runtime.')}
            on={config.systemMonitorSamplingEnabled === true}
            onChange={(value) => update('systemMonitorSamplingEnabled', value)}
          />
          <SetSwitchRow
            locale={locale}
            label={text(locale, '运行日志记录', 'Runtime log recording')}
            sub={text(locale, '记录系统监控通知；普通运行轨迹始终单独记录。', 'Records system monitor notices; normal run traces are recorded separately.')}
            on={config.systemMonitorLogRecordingEnabled === true}
            onChange={(value) => update('systemMonitorLogRecordingEnabled', value)}
          />
          <SetSwitchRow
            locale={locale}
            label={text(locale, '性能阈值保护', 'Performance threshold guard')}
            sub={text(locale, '超过阈值时降低并发或限制高风险操作。', 'Reduces concurrency or restricts risky actions above thresholds.')}
            on={config.systemMonitorGuardEnabled === true}
            disabled={!config.systemMonitorSamplingEnabled}
            onChange={(value) => update('systemMonitorGuardEnabled', value)}
          />
        </SetGroup>

        <SetGroup
          title={text(locale, '阈值', 'Thresholds')}
          meta={text(locale, '仅在性能阈值保护开启时生效。', 'Used only when threshold protection is enabled.')}
          iconPath="M12 3v18M5 8l14 8M19 8 5 16"
        >
          {(['cpuLight', 'cpuModerate', 'cpuSevere', 'memLight', 'memModerate', 'memSevere'] as const).map((field) => (
            <SetNumberRow
              key={field}
              label={text(locale, thresholdLabels[field][0], thresholdLabels[field][1])}
              unit="%"
              min={1}
              max={100}
              value={config.systemMonitorThresholds[field]}
              onChange={(v) => update('systemMonitorThresholds', { ...config.systemMonitorThresholds, [field]: Number(v) })}
            />
          ))}
          <SetActions>
            <SetGhostButton label={text(locale, '保存监控设置', 'Save monitor settings')} onClick={() => onSave?.()} />
          </SetActions>
        </SetGroup>
      </div>
    </section>
  );
}
