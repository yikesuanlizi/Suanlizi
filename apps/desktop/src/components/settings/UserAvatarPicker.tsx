// 内置头像选择器：14 款手绘头像平铺成小圆片，点一下即切换。
//
// 历史：UI 对齐原型时（b1cd9e3）把这段 map 从外观页删了，理由是「原型这一组
// 只有一行」。结果用户只剩「当前头像 + 上传 + 恢复默认」，内置头像一个都选不了，
// 而 .userAvatarGrid / .userAvatarOption 的样式还留在 CSS 里成了死代码。
// 现在拆成独立组件：外观页只挂一行 <UserAvatarPicker />，不再膨胀。
// — English: the built-in avatar grid was dropped during prototype alignment,
// leaving only the current avatar + upload. This component restores it without
// growing the appearance page again.
import type { Locale, UserAvatarId } from '../../config/config.js';
import { CUSTOM_USER_AVATAR_ID, USER_AVATAR_OPTIONS, UserAvatar, userAvatarLabel } from '../UserAvatar.js';

export interface UserAvatarPickerProps {
  avatarId: UserAvatarId;
  /** 有自定义上传图时，末尾多一枚「自定义」瓦片，切回去不用重新上传。 */
  customDataUrl?: string;
  locale: Locale;
  onSelect: (id: UserAvatarId) => void;
}

export function UserAvatarPicker({ avatarId, customDataUrl = '', locale, onSelect }: UserAvatarPickerProps) {
  const options: UserAvatarId[] = USER_AVATAR_OPTIONS.map((option) => option.id);
  // 自定义瓦片放最后：内置 14 款位置固定，用户靠肌肉记忆点第几个不会错位。
  if (customDataUrl) options.push(CUSTOM_USER_AVATAR_ID);

  return (
    <div
      className="userAvatarGrid"
      role="radiogroup"
      aria-label={locale === 'zh' ? '选择用户头像' : 'Choose user avatar'}
    >
      {options.map((id) => {
        const active = avatarId === id;
        const label = userAvatarLabel(id, locale);
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            title={label}
            className={active ? 'userAvatarOption active' : 'userAvatarOption'}
            onClick={() => onSelect(id)}
          >
            <UserAvatar avatarId={id} customDataUrl={customDataUrl} size="sm" />
            <span className="userAvatarOptionLabel">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
