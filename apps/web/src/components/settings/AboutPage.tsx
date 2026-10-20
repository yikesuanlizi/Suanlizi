// 设置面板：关于。对齐原型 new-ui.html:4410-4420 —— 一张 .setGroup
// （关于 Suanlizi），键值对是「标签左 · 右对齐灰字」（.setRowNote）。
import type { Locale } from '../../config/config.js';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import { SetGroup, SetRow } from './SetPrimitives.js';

export function AboutPage({ locale }: { locale: Locale }) {
  return (
    <section className="setMain" id="settings-about">
      <SettingsPageHeader
        title={locale === 'zh' ? '关于' : 'About'}
        hint={locale === 'zh' ? '版本与构建' : 'Version and build'}
      />
      <div className="setMainScroll">
        <SetGroup
          title={locale === 'zh' ? '关于 Suanlizi' : 'About Suanlizi'}
          iconPath="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 0ZM12 11v5M12 8h.01"
        >
          <SetRow label={locale === 'zh' ? '版本' : 'Version'}>
            <span className="setRowNote">Suanlizi</span>
          </SetRow>
          <SetRow label={locale === 'zh' ? '构建' : 'Build'}>
            <span className="setRowNote">local-dev</span>
          </SetRow>
        </SetGroup>
      </div>
    </section>
  );
}
