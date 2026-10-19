// 设置面板：监控。对齐原型 new-ui.html:4355-4368 —— 两个 .setGroup
// （监控面板 / 性能阈值保护），开关用 .setSeg 两档段控件，不是 iOS 滑动开关。
import React from 'react';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import type { Locale, RunConfig } from '../../config/config.js';
import {
  SetGroup,
  SetNote,
  SetNumberRow,
  SetSwitchRow,
} from './SetPrimitives.js';

export interface MonitorPageProps {
  locale: Locale;
  config: RunConfig;
  setConfig: React.Dispatch<React.SetStateAction<RunConfig>>;
  markDirty: (field: string, dirty: boolean) => void;
  // P2.2 dirty 跟踪
  dirtyFields: Record<string, boolean>;
  onSave?: (patch?: MonitorSettingsPatch) => void | Promise<void>;
}

export type MonitorSettingsPatch = Partial<Pick<RunConfig,
  'monitorPanelVisible'
  | 'systemMonitorSamplingEnabled'
  | 'systemMonitorLogRecordingEnabled'
  | 'systemMonitorGuardEnabled'
  | 'systemMonitorThresholds'>>;

function text(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

const thresholdLabels = {
  cpuLight: ['CPU 提醒', 'CPU notice'],
  cpuModerate: ['CPU 限制', 'CPU limit'],
  cpuSevere: ['CPU 严重', 'CPU severe'],
  memLight: ['内存提醒', 'Memory notice'],
  memModerate: ['内存限制', 'Memory limit'],
  memSevere: ['内存严重', 'Memory severe'],
} as const;

export function MonitorPage({ locale, config, setConfig, markDirty, onSave }: MonitorPageProps) {
  function updateField<K extends keyof RunConfig>(field: K, value: RunConfig[K]) {
    setConfig((current) => ({ ...current, [field]: value }));
    markDirty(field as string, true);
    if (field === 'monitorPanelVisible'
      || field === 'systemMonitorSamplingEnabled'
      || field === 'systemMonitorLogRecordingEnabled'
      || field === 'systemMonitorGuardEnabled') {
      void onSave?.({ [field]: value } as MonitorSettingsPatch);
    }
  }

  const sampling = config.systemMonitorSamplingEnabled === true;

  return (
    <section className="setMain" id="settings-monitor">
      <SettingsPageHeader
        title={text(locale, '监控', '监控')}
        hint={text(locale, '面板 · 采样 · 阈值保护', '面板 · 采样 · 阈值保护')}
      />
      <div className="setMainScroll">
        <SetGroup
          title={text(locale, '监控面板', 'Monitor panel')}
          iconPath="M3 12h4l3-8 4 16 3-8h4"
        >
          <SetSwitchRow
            label={text(locale, '监控面板显示', 'Monitor panel')}
            on={config.monitorPanelVisible !== false}
            onChange={(next) => updateField('monitorPanelVisible', next)}
          />
          <SetSwitchRow
            label={text(locale, '系统性能采样', 'System performance sampling')}
            sub={text(locale, '顶栏挂件显示 CPU 与内存', 'Shows CPU and memory in the top bar')}
            on={sampling}
            onChange={(next) => updateField('systemMonitorSamplingEnabled', next)}
          />
          <SetSwitchRow
            label={text(locale, '运行日志记录', 'Runtime log recording')}
            on={config.systemMonitorLogRecordingEnabled === true}
            onChange={(next) => updateField('systemMonitorLogRecordingEnabled', next)}
          />
          <SetSwitchRow
            label={text(locale, '性能阈值保护', 'Performance threshold guard')}
            on={config.systemMonitorGuardEnabled === true}
            onChange={(next) => updateField('systemMonitorGuardEnabled', next)}
          />
          {sampling ? (
            <SetNote>{text(locale, '后台每 2 秒采样一次 CPU 与内存。', 'CPU and memory are sampled every 2 seconds in the background.')}</SetNote>
          ) : null}
        </SetGroup>

        <SetGroup
          title={text(locale, '性能阈值保护', 'Performance thresholds')}
          iconPath="M12 3v18M5 8l14 8M19 8 5 16"
        >
          <SetNumberRow
            label={text(locale, thresholdLabels.cpuLight[0], thresholdLabels.cpuLight[1])}
            unit="%"
            min={1}
            max={100}
            value={config.systemMonitorThresholds.cpuLight}
            onChange={(v) => updateField('systemMonitorThresholds', { ...config.systemMonitorThresholds, cpuLight: Number(v) })}
          />
          <SetNumberRow
            label={text(locale, thresholdLabels.cpuSevere[0], thresholdLabels.cpuSevere[1])}
            unit="%"
            min={1}
            max={100}
            value={config.systemMonitorThresholds.cpuSevere}
            onChange={(v) => updateField('systemMonitorThresholds', { ...config.systemMonitorThresholds, cpuSevere: Number(v) })}
          />
          <SetNumberRow
            label={text(locale, thresholdLabels.cpuModerate[0], thresholdLabels.cpuModerate[1])}
            unit="%"
            min={1}
            max={100}
            value={config.systemMonitorThresholds.cpuModerate}
            onChange={(v) => updateField('systemMonitorThresholds', { ...config.systemMonitorThresholds, cpuModerate: Number(v) })}
          />
          <SetNumberRow
            label={text(locale, thresholdLabels.memLight[0], thresholdLabels.memLight[1])}
            unit="%"
            min={1}
            max={100}
            value={config.systemMonitorThresholds.memLight}
            onChange={(v) => updateField('systemMonitorThresholds', { ...config.systemMonitorThresholds, memLight: Number(v) })}
          />
          <SetNumberRow
            label={text(locale, thresholdLabels.memSevere[0], thresholdLabels.memSevere[1])}
            unit="%"
            min={1}
            max={100}
            value={config.systemMonitorThresholds.memSevere}
            onChange={(v) => updateField('systemMonitorThresholds', { ...config.systemMonitorThresholds, memSevere: Number(v) })}
          />
          <SetNumberRow
            label={text(locale, thresholdLabels.memModerate[0], thresholdLabels.memModerate[1])}
            unit="%"
            min={1}
            max={100}
            value={config.systemMonitorThresholds.memModerate}
            onChange={(v) => updateField('systemMonitorThresholds', { ...config.systemMonitorThresholds, memModerate: Number(v) })}
          />
        </SetGroup>
      </div>
    </section>
  );
}
