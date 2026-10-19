import React, { useEffect, useState } from 'react';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import type { Locale } from '../../config/config.js';
import {
  SetActions,
  SetGhostButton,
  SetGroup,
  SetNote,
  SetNumberRow,
  SetSelectRow,
  SetTextRow,
} from './SetPrimitives.js';
import { ConfirmPanel } from './ConfirmPanel.js';

type SshProfile = { profileId: string; name: string; host: string; port: number; user: string; auth: { method: 'agent' | 'password' | 'private_key' | 'credential_store'; credentialRef?: string; keyFingerprint?: string }; hostFingerprint?: string; osCredentialRef?: string };
const blank = (): SshProfile => ({ profileId: '', name: '', host: '', port: 22, user: '', auth: { method: 'credential_store' } });
const label = (locale: Locale, zh: string, en: string) => locale === 'zh' ? zh : en;

export function SshProfilesPage({ locale }: { locale: Locale }) {
  const [profiles, setProfiles] = useState<SshProfile[]>([]);
  const [draft, setDraft] = useState<SshProfile>(blank);
  const [notice, setNotice] = useState('');
  const [pendingDelete, setPendingDelete] = useState<SshProfile | null>(null);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => { void fetch('/api/ops/ssh-profiles').then((r) => r.ok ? r.json() as Promise<{ profiles?: SshProfile[] }> : null).then((data) => setProfiles(data?.profiles ?? [])).catch(() => setNotice(label(locale, '无法读取 SSH 配置。', 'SSH profiles unavailable.'))); }, [locale]);
  function patch(next: Partial<SshProfile>) { setDraft((current) => ({ ...current, ...next })); }
  async function save() {
    if (!draft.name.trim() || !draft.host.trim() || !draft.user.trim()) return;
    const data = await fetch('/api/ops/ssh-profiles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...draft, profileId: draft.profileId || undefined }) }).then((r) => r.ok ? r.json() as Promise<{ profile?: SshProfile }> : null).catch(() => null);
    if (!data?.profile) { setNotice(label(locale, '保存失败。', 'Save failed.')); return; }
    setProfiles((current) => [...current.filter((item) => item.profileId !== data.profile!.profileId), data.profile!]); setDraft(blank()); setNotice(label(locale, '已保存。', 'Saved.'));
  }
  async function test(profile: SshProfile) {
    const data = await fetch('/api/ops/ssh-profiles/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profile }) }).then((r) => r.ok ? r.json() as Promise<{ diagnostics?: { message?: string; status?: string } }> : null).catch(() => null);
    setNotice(data?.diagnostics ? `${data.diagnostics.status}: ${data.diagnostics.message ?? ''}` : label(locale, '连接测试失败。', 'Connection test failed.'));
  }
  async function remove(): Promise<void> {
    if (!pendingDelete || deleting) return;
    const profile = pendingDelete;
    setDeleting(true);
    try {
      const response = await fetch(`/api/ops/ssh-profiles/${encodeURIComponent(profile.profileId)}`, { method: 'DELETE' }).catch(() => null);
      if (!response?.ok) {
        setNotice(label(locale, '删除失败。', 'Delete failed.'));
        return;
      }
      setProfiles((current) => current.filter((item) => item.profileId !== profile.profileId));
      setPendingDelete(null);
      setNotice(label(locale, '已移除连接元数据。', 'Connection metadata removed.'));
    } finally {
      setDeleting(false);
    }
  }
  const authOptions = [
    { value: 'credential_store', label: label(locale, '凭据存储', 'Credential store') },
    { value: 'private_key', label: label(locale, '私钥', 'Private key') },
    { value: 'password', label: label(locale, '密码', 'Password') },
    { value: 'agent', label: label(locale, 'SSH Agent', 'SSH agent') },
  ];

  return (
    <section className="setMain" id="settings-ssh-profiles">
      <SettingsPageHeader
        title={label(locale, 'SSH 配置', 'SSH 配置')}
        hint={label(locale, '主机 · 凭据 · 测试', '主机 · 凭据 · 测试')}
      />
      <div className="setMainScroll">
        <SetGroup
          title={label(locale, '新主机', 'New host')}
          iconPath="M4 12h16M12 4v16"
        >
          <SetTextRow
            label={label(locale, '名称', 'Name')}
            sub={label(locale, '例如 build-box', 'e.g. build-box')}
            value={draft.name}
            onChange={(value) => patch({ name: value })}
          />
          <SetTextRow
            label={label(locale, '主机', 'Host')}
            sub="10.0.0.21"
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
            sub={label(locale, '只填引用，密码与私钥走凭据存储', 'Reference only; secrets stay in the credential store')}
            value={draft.auth.credentialRef ?? ''}
            placeholder="ssh://build-box"
            onChange={(value) => patch({ auth: { ...draft.auth, credentialRef: value } })}
          />
          <SetTextRow
            label={label(locale, '主机指纹', 'Host fingerprint')}
            sub={label(locale, '首次连接后自动记录', 'Recorded after the first connection')}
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
              <span>
                {profile.name}
                <span className="dim"> {profile.user}@{profile.host}:{profile.port}</span>
              </span>
              <span className="setRowCtl">
                <SetGhostButton label={label(locale, '测试', 'Test')} onClick={() => void test(profile)} />
                <SetGhostButton label={label(locale, '删除', 'Delete')} onClick={() => setPendingDelete(profile)} />
              </span>
            </div>
          ))}
        </SetGroup>

        {notice ? <SetNote>{notice}</SetNote> : null}
      </div>

      <ConfirmPanel
        locale={locale}
        open={Boolean(pendingDelete)}
        title={label(locale, '移除这个 SSH 配置？', 'Remove this SSH profile?')}
        description={label(locale, '只移除本地连接元数据和凭据引用，不删除原始文件；取消不会发送网络删除请求。', 'Only local connection metadata and credential references will be removed. Original files are untouched; cancel sends no DELETE request.')}
        confirmLabel={label(locale, '移除配置', 'Remove profile')}
        cancelLabel={label(locale, '取消', 'Cancel')}
        tone="danger"
        busy={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void remove()}
      />
    </section>
  );
}
