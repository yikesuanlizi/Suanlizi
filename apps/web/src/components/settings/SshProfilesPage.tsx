// 设置面板：SSH 配置。对齐原型 new-ui.html:4332-4353 —— 两张 .setGroup
// （保存配置 / 已保存主机），字段是「标签左 · 控件右」，保存动作落在分组底部的 .setActions。
import React, { useEffect, useState } from 'react';
import type { Locale } from '../../config/config.js';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import { SetActions, SetGhostButton, SetGroup, SetNote, SetNumberRow, SetSelectRow, SetTextRow } from './SetPrimitives.js';

type SshProfile = { profileId: string; name: string; host: string; port: number; user: string; auth: { method: 'agent' | 'password' | 'private_key' | 'credential_store'; credentialRef?: string }; hostFingerprint?: string };
const blank = (): SshProfile => ({ profileId: '', name: '', host: '', port: 22, user: '', auth: { method: 'credential_store' } });
const label = (locale: Locale, zh: string, en: string) => locale === 'zh' ? zh : en;

export function SshProfilesPage({ locale }: { locale: Locale }) {
  const [profiles, setProfiles] = useState<SshProfile[]>([]);
  const [draft, setDraft] = useState<SshProfile>(blank);
  const [notice, setNotice] = useState('');
  useEffect(() => { void fetch('/api/ops/ssh-profiles').then((r) => r.ok ? r.json() as Promise<{ profiles?: SshProfile[] }> : null).then((data) => setProfiles(data?.profiles ?? [])).catch(() => setNotice(label(locale, '无法读取 SSH 配置。', 'SSH profiles unavailable.'))); }, [locale]);
  function patch(next: Partial<SshProfile>) { setDraft((current) => ({ ...current, ...next })); }
  async function save() { if (!draft.name.trim() || !draft.host.trim() || !draft.user.trim()) return; const data = await fetch('/api/ops/ssh-profiles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...draft, profileId: draft.profileId || undefined }) }).then((r) => r.ok ? r.json() as Promise<{ profile?: SshProfile }> : null).catch(() => null); if (!data?.profile) { setNotice(label(locale, '保存失败。', 'Save failed.')); return; } setProfiles((current) => [...current.filter((item) => item.profileId !== data.profile!.profileId), data.profile!]); setDraft(blank()); setNotice(label(locale, '已保存。', 'Saved.')); }
  async function test(profile: SshProfile) { const data = await fetch('/api/ops/ssh-profiles/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profile }) }).then((r) => r.ok ? r.json() as Promise<{ diagnostics?: { message?: string; status?: string } }> : null).catch(() => null); setNotice(data?.diagnostics ? `${data.diagnostics.status}: ${data.diagnostics.message ?? ''}` : label(locale, '连接测试失败。', 'Connection test failed.')); }
  async function remove(profileId: string) { await fetch(`/api/ops/ssh-profiles/${encodeURIComponent(profileId)}`, { method: 'DELETE' }); setProfiles((current) => current.filter((item) => item.profileId !== profileId)); }
  const authOptions = [
    { value: 'credential_store', label: 'credential store' },
    { value: 'agent', label: 'SSH agent' },
    { value: 'password', label: 'password via store' },
    { value: 'private_key', label: 'private key via store' },
  ];
  return (
    <section className="setMain" id="settings-ssh-profiles">
      <SettingsPageHeader
        title={label(locale, 'SSH 配置', 'SSH profiles')}
        hint={label(locale, '主机 · 凭据 · 测试', 'Hosts · credentials · test')}
      />
      <div className="setMainScroll">
        <SetGroup
          title={label(locale, '保存配置', 'Saved profiles')}
          iconPath="M4 12h16M12 4v16"
        >
          <SetTextRow
            label={label(locale, '名称', 'Name')}
            value={draft.name}
            onChange={(value) => patch({ name: value })}
          />
          <SetTextRow
            label={label(locale, '主机', 'Host')}
            value={draft.host}
            onChange={(value) => patch({ host: value })}
          />
          <SetNumberRow
            label={label(locale, '端口', 'Port')}
            min={1}
            max={65535}
            value={draft.port}
            onChange={(value) => patch({ port: Number(value) })}
          />
          <SetTextRow
            label={label(locale, '用户', 'User')}
            value={draft.user}
            onChange={(value) => patch({ user: value })}
          />
          <SetSelectRow
            label={label(locale, '认证方式', 'Auth method')}
            value={draft.auth.method}
            options={authOptions}
            onChange={(value) => patch({ auth: { ...draft.auth, method: value as SshProfile['auth']['method'] } })}
          />
          <SetTextRow
            label={label(locale, '凭据引用', 'Credential reference')}
            value={draft.auth.credentialRef ?? ''}
            placeholder="OS credential-store ref"
            onChange={(value) => patch({ auth: { ...draft.auth, credentialRef: value } })}
          />
          <SetTextRow
            label={label(locale, '主机指纹', 'Host fingerprint')}
            value={draft.hostFingerprint ?? ''}
            onChange={(value) => patch({ hostFingerprint: value })}
          />
          <SetActions>
            <SetGhostButton label={label(locale, '保存配置', 'Save profile')} onClick={() => void save()} />
          </SetActions>
        </SetGroup>

        <SetGroup
          title={label(locale, '已保存主机', 'Saved hosts')}
          iconPath="M4 6h16M4 12h16M4 18h16"
        >
          {profiles.length === 0 ? (
            <SetNote>{label(locale, '暂无 SSH 配置。', 'No SSH profiles.')}</SetNote>
          ) : profiles.map((profile) => (
            <div className="setItem" key={profile.profileId}>
              <span className="setItemN">
                <span>
                  <b>{profile.name}</b>
                  <span className="setItemMeta">{profile.user}@{profile.host}:{profile.port}</span>
                </span>
              </span>
              <span className="setItemActs">
                <SetGhostButton label={label(locale, '测试', 'Test')} onClick={() => void test(profile)} />
                <SetGhostButton label={label(locale, '删除', 'Delete')} onClick={() => void remove(profile.profileId)} />
              </span>
            </div>
          ))}
        </SetGroup>

        {notice ? <p className="setNote" role="status">{notice}</p> : null}
      </div>
    </section>
  );
}
