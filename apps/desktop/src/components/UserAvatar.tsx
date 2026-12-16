import type { ReactNode } from 'react';
import type { Locale, UserAvatarId } from '../config/config.js';

export const DEFAULT_USER_AVATAR_ID: UserAvatarId = 'asteroid';
export const CUSTOM_USER_AVATAR_ID: UserAvatarId = 'custom';

export const USER_AVATAR_OPTIONS: Array<{ id: UserAvatarId; labelZh: string; labelEn: string }> = [
  { id: 'asteroid', labelZh: '小行星', labelEn: 'Asteroid' },
  { id: 'rocket', labelZh: '小火箭', labelEn: 'Rocket' },
  { id: 'owl', labelZh: '猫头鹰', labelEn: 'Owl' },
  { id: 'crystal', labelZh: '能量水晶', labelEn: 'Crystal' },
  { id: 'paper-plane', labelZh: '纸飞机', labelEn: 'Paper plane' },
  { id: 'fox', labelZh: '小狐狸', labelEn: 'Fox' },
  { id: 'lightning', labelZh: '闪电球', labelEn: 'Lightning' },
  { id: 'mushroom', labelZh: '小蘑菇', labelEn: 'Mushroom' },
  { id: 'jellyfish', labelZh: '水母', labelEn: 'Jellyfish' },
  { id: 'penguin', labelZh: '小企鹅', labelEn: 'Penguin' },
  { id: 'cactus', labelZh: '小仙人掌', labelEn: 'Cactus' },
  { id: 'whale', labelZh: '小鲸鱼', labelEn: 'Whale' },
  { id: 'snail', labelZh: '小蜗牛', labelEn: 'Snail' },
  { id: 'firefly', labelZh: '萤火虫', labelEn: 'Firefly' },
];

/**
 * 头像配色：浅底 + 一枚低饱和主色 + 深灰描边。
 * 旧版是深底（#0f172a / #1e1b4b）+ 4px 纯黑描边 + 十几处 animate，
 * 在纯白界面里像贴纸，也把「头像」这一列变成了页面上最重的一块色。
 * 现在统一成 120×120、3.2 描边、无动画，靠浅底和形状辨识。
 */
type AvatarTone = 'sand' | 'coral' | 'plum' | 'azure' | 'sky' | 'rose' | 'slate' | 'sage';

const TONES: Record<AvatarTone, { bg: string; fill: string; accent: string; line: string }> = {
  sand: { bg: '#F8F3E7', fill: '#E7D5AC', accent: '#C09A55', line: '#4C4335' },
  coral: { bg: '#FBF0EC', fill: '#EFC7B8', accent: '#CF8064', line: '#543A32' },
  plum: { bg: '#F4F0F8', fill: '#D2C1E2', accent: '#8B6FA8', line: '#443B52' },
  azure: { bg: '#EEF3FA', fill: '#BED3EC', accent: '#5B8DD6', line: '#35465C' },
  sky: { bg: '#EEF5FA', fill: '#C3DCEA', accent: '#6F9FBE', line: '#354A58' },
  rose: { bg: '#FAEFF1', fill: '#EEC6CC', accent: '#C47884', line: '#533840' },
  slate: { bg: '#EFF2F7', fill: '#C6D0DD', accent: '#6C819B', line: '#333F4E' },
  sage: { bg: '#EFF5F1', fill: '#BFD8C9', accent: '#6E9C86', line: '#34483E' },
};

function Frame({ tone, children }: { tone: AvatarTone; children: ReactNode }) {
  const t = TONES[tone];
  return (
    <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <rect width="120" height="120" fill={t.bg} />
      {/* 不铺底色光晕：34px 下那层浅色圆会读成第二个圆环，和图案打架。 */}
      <g stroke={t.line} strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round">
        {children}
      </g>
    </svg>
  );
}

function UserAvatarSvg({ id }: { id: UserAvatarId }) {
  switch (id) {
    case 'rocket': {
      const t = TONES.coral;
      return (
        <Frame tone="coral">
          <path d="M60 20c12 10 17 24 17 38v10a6 6 0 0 1-6 6H49a6 6 0 0 1-6-6V58c0-14 5-28 17-38Z" fill={t.fill} />
          <circle cx="60" cy="50" r="8" fill={t.bg} strokeWidth="3" />
          <path d="M43 62 34 80l12-4" fill={t.accent} strokeWidth="3" />
          <path d="M77 62 86 80l-12-4" fill={t.accent} strokeWidth="3" />
          <path d="M54 78h12l-6 12z" fill={t.accent} strokeWidth="3" />
        </Frame>
      );
    }
    case 'owl': {
      const t = TONES.plum;
      return (
        <Frame tone="plum">
          <path d="M36 40 32 22l16 11" fill={t.accent} strokeWidth="3" />
          <path d="M84 40 88 22 72 33" fill={t.accent} strokeWidth="3" />
          <ellipse cx="60" cy="62" rx="32" ry="30" fill={t.fill} />
          <circle cx="48" cy="58" r="12" fill={t.bg} strokeWidth="2.8" />
          <circle cx="72" cy="58" r="12" fill={t.bg} strokeWidth="2.8" />
          <circle cx="48" cy="58" r="5" fill={t.line} stroke="none" />
          <circle cx="72" cy="58" r="5" fill={t.line} stroke="none" />
          <path d="M56 72 60 80l4-8z" fill={t.accent} strokeWidth="2.6" />
        </Frame>
      );
    }
    case 'crystal': {
      const t = TONES.azure;
      return (
        <Frame tone="azure">
          <path d="M60 18 88 44 74 96H46L32 44Z" fill={t.fill} />
          <path d="M60 18v78" strokeWidth="2.4" opacity="0.4" fill="none" />
          <path d="M32 44h56" strokeWidth="2.4" opacity="0.4" fill="none" />
          <path d="M60 18 46 44h14z" fill={t.bg} stroke="none" opacity="0.85" />
          <path d="M60 18 74 44H60z" fill={t.accent} stroke="none" opacity="0.45" />
        </Frame>
      );
    }
    case 'paper-plane': {
      const t = TONES.sky;
      return (
        <Frame tone="sky">
          <path d="M20 62 100 24 66 96 54 70Z" fill={t.fill} />
          <path d="M54 70 100 24" fill="none" strokeWidth="2.4" opacity="0.55" />
          <path d="M54 70 66 96 62 74Z" fill={t.accent} stroke="none" opacity="0.5" />
        </Frame>
      );
    }
    case 'fox': {
      const t = TONES.coral;
      return (
        <Frame tone="coral">
          <path d="M32 48 28 24l20 13" fill={t.accent} strokeWidth="3" />
          <path d="M88 48 92 24 72 37" fill={t.accent} strokeWidth="3" />
          <path d="M60 32c18 0 30 14 30 30 0 16-14 28-30 28S30 78 30 62c0-16 12-30 30-30Z" fill={t.fill} />
          <path d="M60 74c10 0 18 5 18 13-6 4-12 6-18 6s-12-2-18-6c0-8 8-13 18-13Z" fill={t.bg} strokeWidth="2.8" />
          <circle cx="46" cy="58" r="4" fill={t.line} stroke="none" />
          <circle cx="74" cy="58" r="4" fill={t.line} stroke="none" />
          <path d="M60 76v5" strokeWidth="2.8" fill="none" />
        </Frame>
      );
    }
    case 'lightning': {
      const t = TONES.sand;
      return (
        <Frame tone="sand">
          <circle cx="60" cy="60" r="36" fill={t.bg} stroke="none" opacity="0.6" />
          <path d="M66 20 40 64h16l-6 34 30-46H64l6-32Z" fill={t.accent} />
        </Frame>
      );
    }
    case 'mushroom': {
      const t = TONES.rose;
      return (
        <Frame tone="rose">
          <path d="M26 66c0-20 15-34 34-34s34 14 34 34c0 4-3 7-7 7H33c-4 0-7-3-7-7Z" fill={t.fill} />
          <path d="M50 73v14a7 7 0 0 0 7 7h6a7 7 0 0 0 7-7V73" fill={t.bg} strokeWidth="3" />
          <circle cx="46" cy="55" r="6" fill={t.bg} stroke="none" />
          <circle cx="70" cy="48" r="4.5" fill={t.bg} stroke="none" />
          <circle cx="78" cy="62" r="3.5" fill={t.bg} stroke="none" />
        </Frame>
      );
    }
    case 'jellyfish': {
      const t = TONES.plum;
      return (
        <Frame tone="plum">
          <path d="M30 62a30 30 0 0 1 60 0v6H30Z" fill={t.fill} />
          <path d="M40 70c0 10-4 14-4 22" stroke={t.accent} strokeWidth="3.4" fill="none" />
          <path d="M56 70c0 12 3 15 3 24" stroke={t.accent} strokeWidth="3.4" fill="none" />
          <path d="M74 70c0 10 4 14 4 22" stroke={t.accent} strokeWidth="3.4" fill="none" />
          <circle cx="50" cy="54" r="3.4" fill={t.line} stroke="none" />
          <circle cx="70" cy="54" r="3.4" fill={t.line} stroke="none" />
        </Frame>
      );
    }
    case 'penguin': {
      const t = TONES.slate;
      return (
        <Frame tone="slate">
          <ellipse cx="60" cy="60" rx="30" ry="34" fill={t.accent} />
          <ellipse cx="60" cy="68" rx="19" ry="24" fill={t.bg} strokeWidth="2.8" />
          <ellipse cx="33" cy="66" rx="7" ry="13" fill={t.accent} transform="rotate(14 33 66)" />
          <ellipse cx="87" cy="66" rx="7" ry="13" fill={t.accent} transform="rotate(-14 87 66)" />
          <circle cx="50" cy="50" r="4" fill={t.line} stroke="none" />
          <circle cx="70" cy="50" r="4" fill={t.line} stroke="none" />
          <path d="M54 60h12l-6 10z" fill={t.fill} strokeWidth="2.6" />
          <path d="M44 90h10M66 90h10" strokeWidth="3" fill="none" />
        </Frame>
      );
    }
    case 'cactus': {
      const t = TONES.sage;
      return (
        <Frame tone="sage">
          <rect x="50" y="32" width="20" height="62" rx="10" fill={t.fill} />
          <path d="M50 64H42a8 8 0 0 1-8-8V44" fill="none" stroke={t.line} strokeWidth="12" />
          <path d="M50 64H42a8 8 0 0 1-8-8V44" fill="none" stroke={t.fill} strokeWidth="6" />
          <path d="M70 56h8a8 8 0 0 0 8-8V40" fill="none" stroke={t.line} strokeWidth="12" />
          <path d="M70 56h8a8 8 0 0 0 8-8V40" fill="none" stroke={t.fill} strokeWidth="6" />
          <circle cx="60" cy="28" r="6" fill={t.accent} strokeWidth="2.6" />
        </Frame>
      );
    }
    case 'whale': {
      const t = TONES.azure;
      return (
        <Frame tone="azure">
          <path d="M24 68c0-15 15-25 31-25 18 0 30 10 30 25 0 6-4 10-10 10H34c-6 0-10-4-10-10Z" fill={t.fill} />
          <path d="M84 60c6-5 13-5 17 1-6 2-8 6-8 12-4-4-9-6-9-13Z" fill={t.accent} strokeWidth="3" />
          <circle cx="42" cy="66" r="4" fill={t.line} stroke="none" />
          <path d="M62 42c0-8 6-11 6-18" stroke={t.accent} strokeWidth="3.4" fill="none" />
        </Frame>
      );
    }
    case 'snail': {
      const t = TONES.sand;
      return (
        <Frame tone="sand">
          <path d="M22 88h76" strokeWidth="3.4" fill="none" />
          <path d="M44 88V70c0-7 5-12 12-12" strokeWidth="3.2" fill="none" />
          <circle cx="68" cy="58" r="24" fill={t.fill} />
          <path d="M68 58a10 10 0 1 1 10 10 5 5 0 1 0-5-5" fill="none" stroke={t.accent} strokeWidth="3.4" />
          <circle cx="42" cy="52" r="3.6" fill={t.line} stroke="none" />
        </Frame>
      );
    }
    case 'firefly': {
      const t = TONES.sand;
      return (
        <Frame tone="sand">
          <ellipse cx="40" cy="54" rx="18" ry="10" fill={t.accent} opacity="0.45" strokeWidth="2.8" transform="rotate(-26 40 54)" />
          <ellipse cx="80" cy="54" rx="18" ry="10" fill={t.accent} opacity="0.45" strokeWidth="2.8" transform="rotate(26 80 54)" />
          <ellipse cx="60" cy="64" rx="15" ry="19" fill={t.fill} />
          <circle cx="60" cy="88" r="7" fill={t.accent} stroke="none" opacity="0.9" />
          <circle cx="54.5" cy="60" r="2.8" fill={t.line} stroke="none" />
          <circle cx="65.5" cy="60" r="2.8" fill={t.line} stroke="none" />
          <path d="M56 68c1.6 1.4 3.4 1.4 5 0" fill="none" strokeWidth="2.4" />
        </Frame>
      );
    }
    case 'asteroid':
    case 'custom':
    default: {
      const t = TONES.sand;
      return (
        <Frame tone="sand">
          {/* 环画在星球后面：34px 下如果压在正面，星球主体会被环切碎，只剩一个圈。 */}
          <ellipse cx="60" cy="58" rx="40" ry="11" fill="none" stroke={t.accent} strokeWidth="3.4" transform="rotate(-16 60 58)" />
          <circle cx="60" cy="58" r="27" fill={t.fill} />
          <circle cx="51" cy="50" r="6" fill={t.accent} stroke="none" opacity="0.28" />
          <circle cx="70" cy="65" r="4" fill={t.accent} stroke="none" opacity="0.24" />
        </Frame>
      );
    }
  }
}

export function userAvatarLabel(id: string | undefined, locale: Locale): string {
  if (id === CUSTOM_USER_AVATAR_ID) return locale === 'zh' ? '自定义头像' : 'Custom avatar';
  const option = USER_AVATAR_OPTIONS.find((entry) => entry.id === id) ?? USER_AVATAR_OPTIONS[0];
  return locale === 'zh' ? option.labelZh : option.labelEn;
}

export function UserAvatar({
  avatarId = DEFAULT_USER_AVATAR_ID,
  customDataUrl = '',
  size = 'md',
}: {
  avatarId?: string;
  customDataUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const resolvedId = USER_AVATAR_OPTIONS.some((entry) => entry.id === avatarId) ? avatarId as UserAvatarId : DEFAULT_USER_AVATAR_ID;
  if (avatarId === CUSTOM_USER_AVATAR_ID && customDataUrl) {
    return (
      <span className={`userAvatar ${size} custom`} aria-hidden="true">
        <img alt="" src={customDataUrl} />
      </span>
    );
  }
  return (
    <span className={`userAvatar ${size}`} aria-hidden="true">
      <UserAvatarSvg id={resolvedId} />
    </span>
  );
}
