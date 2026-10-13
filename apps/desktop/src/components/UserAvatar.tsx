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

function UserAvatarSvg({ id }: { id: UserAvatarId }) {
  switch (id) {
    case 'rocket':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#e0f2fe" />
          <ellipse cx="25" cy="85" rx="10" ry="4" fill="#bae6fd" opacity="0.6" />
          <ellipse cx="95" cy="30" rx="8" ry="3" fill="#bae6fd" opacity="0.5" />
          <g transform="rotate(-35 60 55)">
            <path d="M52 78 Q54 95 56 78 Q58 92 60 78 Q62 95 64 78 Q66 92 68 78 Z" fill="#f43f5e">
              <animate attributeName="d" values="M52 78 Q54 95 56 78 Q58 92 60 78 Q62 95 64 78 Q66 92 68 78 Z;M52 78 Q54 88 56 78 Q58 98 60 78 Q62 88 64 78 Q66 98 68 78 Z;M52 78 Q54 95 56 78 Q58 92 60 78 Q62 95 64 78 Q66 92 68 78 Z" dur="0.3s" repeatCount="indefinite" />
            </path>
            <path d="M50 30 Q50 20 60 15 Q70 20 70 30 L70 75 L50 75 Z" fill="#fff" stroke="#0f172a" strokeWidth="4" strokeLinejoin="round" />
            <path d="M50 30 Q60 15 70 30" fill="#f43f5e" stroke="#0f172a" strokeWidth="4" strokeLinejoin="round" />
            <circle cx="60" cy="42" r="7" fill="#38bdf8" stroke="#0f172a" strokeWidth="3" />
            <circle cx="58" cy="40" r="2" fill="#fff" opacity="0.6" />
            <path d="M50 60 L40 78 L50 72 Z" fill="#f43f5e" stroke="#0f172a" strokeWidth="3" strokeLinejoin="round" />
            <path d="M70 60 L80 78 L70 72 Z" fill="#f43f5e" stroke="#0f172a" strokeWidth="3" strokeLinejoin="round" />
            <rect x="52" y="73" width="16" height="6" rx="2" fill="#0f172a" />
          </g>
        </svg>
      );
    case 'owl':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#fef3c7" />
          <path d="M20 100 Q60 96 100 100" stroke="#92400e" strokeWidth="5" fill="none" strokeLinecap="round" />
          <ellipse cx="60" cy="60" rx="30" ry="35" fill="#6366f1" stroke="#0f172a" strokeWidth="4" />
          <ellipse cx="60" cy="68" rx="18" ry="22" fill="#a5b4fc" stroke="#0f172a" strokeWidth="3" />
          <path d="M38 32 L34 18 L46 28 Z" fill="#6366f1" stroke="#0f172a" strokeWidth="3" strokeLinejoin="round" />
          <path d="M82 32 L86 18 L74 28 Z" fill="#6366f1" stroke="#0f172a" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="48" cy="48" r="11" fill="#fff" stroke="#0f172a" strokeWidth="3.5" />
          <circle cx="72" cy="48" r="11" fill="#fff" stroke="#0f172a" strokeWidth="3.5" />
          <circle cx="48" cy="48" r="5" fill="#0f172a" />
          <circle cx="72" cy="48" r="5" fill="#0f172a" />
          <circle cx="50" cy="46" r="1.5" fill="#fff" />
          <circle cx="74" cy="46" r="1.5" fill="#fff" />
          <path d="M56 56 L60 62 L64 56 Z" fill="#fbbf24" stroke="#0f172a" strokeWidth="2.5" strokeLinejoin="round" />
        </svg>
      );
    case 'crystal':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#1e1b4b" />
          <g opacity="0.3">
            <line x1="60" y1="60" x2="60" y2="8" stroke="#22d3ee" strokeWidth="2"><animate attributeName="opacity" values="0.3;0.6;0.3" dur="2s" repeatCount="indefinite" /></line>
            <line x1="60" y1="60" x2="60" y2="112" stroke="#22d3ee" strokeWidth="2" />
            <line x1="60" y1="60" x2="10" y2="60" stroke="#22d3ee" strokeWidth="2" />
            <line x1="60" y1="60" x2="110" y2="60" stroke="#22d3ee" strokeWidth="2" />
          </g>
          <path d="M60 20 L85 50 L72 95 L48 95 L35 50 Z" fill="#22d3ee" stroke="#0f172a" strokeWidth="4" strokeLinejoin="round">
            <animate attributeName="fill" values="#22d3ee;#06b6d4;#22d3ee" dur="2s" repeatCount="indefinite" />
          </path>
          <path d="M60 20 L60 95" stroke="#0f172a" strokeWidth="3" opacity="0.4" />
          <path d="M35 50 L85 50" stroke="#0f172a" strokeWidth="3" opacity="0.4" />
          <path d="M60 20 L48 50 L60 50 Z" fill="#cffafe" opacity="0.6" />
          <circle cx="60" cy="55" r="4" fill="#fff" opacity="0.8"><animate attributeName="opacity" values="0.8;0.3;0.8" dur="1.5s" repeatCount="indefinite" /></circle>
        </svg>
      );
    case 'paper-plane':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#dbeafe" />
          <path d="M15 95 Q40 70 55 55 Q70 40 90 25" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="4 4" opacity="0.5" />
          <circle cx="30" cy="80" r="2" fill="#38bdf8" opacity="0.3" />
          <circle cx="50" cy="60" r="2" fill="#38bdf8" opacity="0.4" />
          <g transform="translate(50 28) rotate(25)">
            <path d="M0 0 L45 8 L15 22 L8 30 L5 14 Z" fill="#fff" stroke="#0f172a" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M0 0 L15 22" stroke="#0f172a" strokeWidth="2.5" fill="none" />
            <path d="M8 30 L5 14 L15 22 Z" fill="#e2e8f0" stroke="none" />
          </g>
          <line x1="95" y1="35" x2="95" y2="50" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M95 35 L105 38 L95 41 Z" fill="#f43f5e" stroke="#0f172a" strokeWidth="2" />
        </svg>
      );
    case 'fox':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#fed7aa" />
          <path d="M85 65 Q105 60 102 82 Q98 90 88 82 Z" fill="#f97316" stroke="#0f172a" strokeWidth="4" strokeLinejoin="round" />
          <path d="M95 78 Q102 75 102 82 Q98 88 92 82 Z" fill="#fff" stroke="#0f172a" strokeWidth="3" strokeLinejoin="round" />
          <ellipse cx="55" cy="72" rx="28" ry="26" fill="#f97316" stroke="#0f172a" strokeWidth="4" />
          <ellipse cx="55" cy="80" rx="14" ry="14" fill="#fff" stroke="#0f172a" strokeWidth="3" />
          <path d="M32 48 L28 28 L44 40 Z" fill="#f97316" stroke="#0f172a" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M78 48 L82 28 L66 40 Z" fill="#f97316" stroke="#0f172a" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M40 55 Q55 48 70 55 Q65 70 55 68 Q45 70 40 55 Z" fill="#fff" stroke="#0f172a" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="46" cy="56" r="3.5" fill="#0f172a" />
          <circle cx="64" cy="56" r="3.5" fill="#0f172a" />
          <ellipse cx="55" cy="64" rx="3" ry="2.5" fill="#0f172a" />
        </svg>
      );
    case 'lightning':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#0f172a" />
          <circle cx="60" cy="60" r="42" fill="none" stroke="#fbbf24" strokeWidth="2" opacity="0.3" />
          <circle cx="60" cy="60" r="28" fill="#fbbf24" stroke="#0f172a" strokeWidth="4">
            <animate attributeName="r" values="28;30;28" dur="2s" repeatCount="indefinite" />
          </circle>
          <ellipse cx="52" cy="50" rx="10" ry="6" fill="#fef08a" opacity="0.5" />
          <path d="M62 42 L48 62 L58 62 L54 80 L72 56 L62 56 Z" fill="#0f172a" stroke="#0f172a" strokeWidth="2" strokeLinejoin="round">
            <animate attributeName="opacity" values="1;0.6;1" dur="0.8s" repeatCount="indefinite" />
          </path>
          <path d="M30 50 L25 48" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round"><animate attributeName="opacity" values="1;0;1" dur="0.5s" repeatCount="indefinite" /></path>
          <path d="M90 70 L95 72" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round"><animate attributeName="opacity" values="0;1;0" dur="0.5s" repeatCount="indefinite" /></path>
        </svg>
      );
    case 'mushroom':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#d1fae5" />
          <path d="M0 100 Q30 95 60 100 Q90 105 120 100 L120 120 L0 120 Z" fill="#6ee7b7" stroke="#0f172a" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M48 70 Q48 95 44 100 L76 100 Q72 95 72 70 Z" fill="#fef3c7" stroke="#0f172a" strokeWidth="4" strokeLinejoin="round" />
          <path d="M25 70 Q25 30 60 25 Q95 30 95 70 Z" fill="#f43f5e" stroke="#0f172a" strokeWidth="4" strokeLinejoin="round" />
          <path d="M25 70 Q60 76 95 70" fill="none" stroke="#0f172a" strokeWidth="3.5" />
          <ellipse cx="42" cy="50" rx="6" ry="5" fill="#fff" stroke="#0f172a" strokeWidth="2.5" />
          <ellipse cx="68" cy="42" rx="5" ry="4" fill="#fff" stroke="#0f172a" strokeWidth="2.5" />
          <ellipse cx="78" cy="58" rx="4" ry="3.5" fill="#fff" stroke="#0f172a" strokeWidth="2.5" />
          <ellipse cx="42" cy="38" rx="8" ry="4" fill="#fff" opacity="0.3" />
        </svg>
      );
    case 'jellyfish':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#e0f2fe" />
          <g stroke="#f472b6" strokeWidth="3.5" strokeLinecap="round" fill="none" opacity="0.85">
            <path d="M48 66 Q44 84 50 96">
              <animate attributeName="d" values="M48 66 Q44 84 50 96;M48 66 Q54 84 48 98;M48 66 Q44 84 50 96" dur="2.4s" repeatCount="indefinite" />
            </path>
            <path d="M60 68 Q58 88 62 102">
              <animate attributeName="d" values="M60 68 Q58 88 62 102;M60 68 Q64 88 58 104;M60 68 Q58 88 62 102" dur="2.8s" repeatCount="indefinite" />
            </path>
            <path d="M72 66 Q76 84 70 96">
              <animate attributeName="d" values="M72 66 Q76 84 70 96;M72 66 Q66 84 74 98;M72 66 Q76 84 70 96" dur="2.2s" repeatCount="indefinite" />
            </path>
          </g>
          <g transform="translate(0 -4)">
            <path d="M28 64 Q28 26 60 24 Q92 26 92 64 Q74 72 60 64 Q46 72 28 64 Z" fill="#f9a8d4" stroke="#0f172a" strokeWidth="4" strokeLinejoin="round" opacity="0.92">
              <animateTransform attributeName="transform" type="translate" values="0 -4;0 3;0 -4" dur="3s" repeatCount="indefinite" />
            </path>
            <ellipse cx="48" cy="42" rx="10" ry="6" fill="#fff" opacity="0.5" transform="rotate(-18 48 42)" />
            <circle cx="46" cy="48" r="4" fill="#0f172a" />
            <circle cx="74" cy="48" r="4" fill="#0f172a" />
            <circle cx="47.5" cy="46.5" r="1.4" fill="#fff" />
            <circle cx="75.5" cy="46.5" r="1.4" fill="#fff" />
            <path d="M54 58 Q60 63 66 58" stroke="#0f172a" strokeWidth="3" fill="none" strokeLinecap="round" />
          </g>
        </svg>
      );
    case 'penguin':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#dbeafe" />
          <ellipse cx="60" cy="108" rx="30" ry="5" fill="#93c5fd" opacity="0.5" />
          <g transform="rotate(-4 60 60)">
            <ellipse cx="60" cy="62" rx="30" ry="36" fill="#1e293b" stroke="#0f172a" strokeWidth="4" />
            <ellipse cx="60" cy="70" rx="20" ry="26" fill="#f8fafc" stroke="#0f172a" strokeWidth="3">
              <animate attributeName="ry" values="26;27.5;26" dur="2.6s" repeatCount="indefinite" />
            </ellipse>
            <ellipse cx="40" cy="96" rx="12" ry="6" fill="#f59e0b" stroke="#0f172a" strokeWidth="3.5" strokeLinejoin="round">
              <animateTransform attributeName="transform" type="rotate" values="-10 40 96;12 40 96;-10 40 96" dur="1.4s" repeatCount="indefinite" />
            </ellipse>
            <ellipse cx="80" cy="96" rx="12" ry="6" fill="#f59e0b" stroke="#0f172a" strokeWidth="3.5" strokeLinejoin="round">
              <animateTransform attributeName="transform" type="rotate" values="10 80 96;-12 80 96;10 80 96" dur="1.4s" repeatCount="indefinite" />
            </ellipse>
            <circle cx="50" cy="54" r="6" fill="#fff" stroke="#0f172a" strokeWidth="3" />
            <circle cx="70" cy="54" r="6" fill="#fff" stroke="#0f172a" strokeWidth="3" />
            <circle cx="50" cy="54" r="3" fill="#0f172a">
              <animate attributeName="cy" values="54;53;54" dur="3.2s" repeatCount="indefinite" />
            </circle>
            <circle cx="70" cy="54" r="3" fill="#0f172a">
              <animate attributeName="cy" values="54;53;54" dur="3.2s" repeatCount="indefinite" />
            </circle>
            <path d="M52 68 L68 68 L60 80 Z" fill="#fb923c" stroke="#0f172a" strokeWidth="3" strokeLinejoin="round" />
          </g>
        </svg>
      );
    case 'cactus':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#fef3c7" />
          <circle cx="96" cy="26" r="12" fill="#fbbf24" opacity="0.8">
            <animate attributeName="opacity" values="0.8;0.45;0.8" dur="3s" repeatCount="indefinite" />
          </circle>
          <ellipse cx="60" cy="106" rx="30" ry="6" fill="#d6d3d1" stroke="#0f172a" strokeWidth="3.5" />
          <path d="M40 102 L40 52 Q40 42 48 42 L48 102 Z" fill="#16a34a" stroke="#0f172a" strokeWidth="4" strokeLinejoin="round" />
          <g transform="translate(0 2)">
            <path d="M48 46 Q48 36 56 36" stroke="#0f172a" strokeWidth="4" fill="none" strokeLinecap="round" />
            <rect x="72" y="54" width="14" height="30" rx="7" fill="#16a34a" stroke="#0f172a" strokeWidth="4" />
            <rect x="34" y="62" width="14" height="26" rx="7" fill="#16a34a" stroke="#0f172a" strokeWidth="4">
              <animate attributeName="height" values="26;29;26" dur="2.8s" repeatCount="indefinite" />
            </rect>
            <circle cx="79" cy="62" r="2.5" fill="#0f172a" />
            <circle cx="41" cy="70" r="2.5" fill="#0f172a" />
          </g>
          <path d="M60 36 Q60 26 66 24" stroke="#22c55e" strokeWidth="5" fill="none" strokeLinecap="round">
            <animateTransform attributeName="transform" type="rotate" values="0 60 36;6 60 36;0 60 36" dur="2.6s" repeatCount="indefinite" />
          </path>
          <circle cx="66" cy="22" r="6" fill="#f472b6" stroke="#0f172a" strokeWidth="3">
            <animate attributeName="r" values="6;7;6" dur="2s" repeatCount="indefinite" />
          </circle>
        </svg>
      );
    case 'whale':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#cffafe" />
          <g fill="#a5f3fc" opacity="0.6">
            <circle cx="24" cy="34" r="7" /><circle cx="34" cy="30" r="4.5" /><circle cx="16" cy="32" r="4" />
          </g>
          <g fill="#bae6fd" opacity="0.5">
            <circle cx="98" cy="86" r="6" /><circle cx="106" cy="84" r="3.5" />
          </g>
          <g transform="translate(0 -6)">
            <path d="M74 20 Q88 30 82 44 L74 40 Z" fill="#38bdf8" stroke="#0f172a" strokeWidth="3.5" strokeLinejoin="round">
              <animateTransform attributeName="transform" type="rotate" values="0 74 20;-10 74 20;0 74 20" dur="2.2s" repeatCount="indefinite" />
            </path>
            <ellipse cx="52" cy="66" rx="38" ry="24" fill="#38bdf8" stroke="#0f172a" strokeWidth="4">
              <animate attributeName="ry" values="24;26;24" dur="3s" repeatCount="indefinite" />
            </ellipse>
            <path d="M20 62 Q30 40 44 46 Q34 54 32 66 Z" fill="#38bdf8" stroke="#0f172a" strokeWidth="4" strokeLinejoin="round" />
            <ellipse cx="30" cy="76" rx="20" ry="10" fill="#e0f2fe" opacity="0.85" />
            <circle cx="30" cy="60" r="4.5" fill="#0f172a" />
            <circle cx="31.5" cy="58.5" r="1.6" fill="#fff" />
            <path d="M18 66 Q24 70 30 66" stroke="#0f172a" strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M62 42 Q66 30 62 22" stroke="#38bdf8" strokeWidth="5" fill="none" strokeLinecap="round">
              <animate attributeName="d" values="M62 42 Q66 30 62 22;M62 42 Q70 32 66 22;M62 42 Q66 30 62 22" dur="2.4s" repeatCount="indefinite" />
            </path>
          </g>
        </svg>
      );
    case 'snail':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#dcfce7" />
          <path d="M0 100 Q30 94 60 99 Q90 104 120 98 L120 120 L0 120 Z" fill="#86efac" stroke="#0f172a" strokeWidth="3.5" strokeLinejoin="round" />
          <g>
            <path d="M38 96 Q34 76 42 62" stroke="#f472b6" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M42 62 Q46 56 42 50" stroke="#f472b6" strokeWidth="3" fill="none" strokeLinecap="round" />
            <circle cx="42" cy="48" r="3" fill="#0f172a" />
            <path d="M36 96 Q36 84 40 74 Q46 80 48 96 Z" fill="#fbcfe8" stroke="#0f172a" strokeWidth="3.5" strokeLinejoin="round" />
            <g>
              <path d="M70 94 L70 52" stroke="#0f172a" strokeWidth="5" fill="none" strokeLinecap="round" />
              <path d="M78 88 Q94 88 96 74" stroke="#0f172a" strokeWidth="5" fill="none" strokeLinecap="round" />
              <circle cx="72" cy="48" r="15" fill="#fbbf24" stroke="#0f172a" strokeWidth="4">
                <animateTransform attributeName="transform" type="rotate" values="0 72 48;360 72 48" dur="6s" repeatCount="indefinite" />
              </circle>
              <path d="M72 42 Q80 48 72 54 Q64 48 72 42 Z" fill="#f59e0b" />
              <circle cx="70" cy="42" r="3.4" fill="#fff">
                <animate attributeName="opacity" values="0;0.9;0" dur="2s" repeatCount="indefinite" />
              </circle>
            </g>
          </g>
        </svg>
      );
    case 'firefly':
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#1e1b4b" />
          <circle cx="60" cy="58" r="46" fill="#fbbf24" opacity="0.07" />
          <g fill="#fef08a">
            <circle cx="26" cy="34" r="2"><animate attributeName="opacity" values="0.2;1;0.2" dur="2.6s" repeatCount="indefinite" /></circle>
            <circle cx="96" cy="42" r="1.8"><animate attributeName="opacity" values="1;0.2;1" dur="3.2s" repeatCount="indefinite" /></circle>
            <circle cx="34" cy="92" r="1.6"><animate attributeName="opacity" values="0.3;1;0.3" dur="2s" repeatCount="indefinite" /></circle>
            <circle cx="92" cy="88" r="2.2"><animate attributeName="opacity" values="1;0.3;1" dur="2.9s" repeatCount="indefinite" /></circle>
          </g>
          <g transform="translate(0 -2)">
            <ellipse cx="60" cy="58" rx="9" ry="7" fill="#22c55e" stroke="#0f172a" strokeWidth="3.5" />
            <ellipse cx="42" cy="52" rx="16" ry="7" fill="#fef08a" opacity="0.32" stroke="#0f172a" strokeWidth="3" transform="rotate(-24 42 52)">
              <animateTransform attributeName="transform" type="rotate" values="-24 42 52;-38 42 52;-24 42 52" dur="0.7s" repeatCount="indefinite" additive="sum" />
            </ellipse>
            <ellipse cx="78" cy="52" rx="16" ry="7" fill="#fef08a" opacity="0.32" stroke="#0f172a" strokeWidth="3" transform="rotate(24 78 52)">
              <animateTransform attributeName="transform" type="rotate" values="24 78 52;38 78 52;24 78 52" dur="0.7s" repeatCount="indefinite" additive="sum" />
            </ellipse>
            <circle cx="60" cy="58" r="26" fill="#fef08a" opacity="0.13">
              <animate attributeName="r" values="22;32;22" dur="2.4s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.18;0.05;0.18" dur="2.4s" repeatCount="indefinite" />
            </circle>
            <circle cx="54" cy="55" r="2.6" fill="#0f172a" />
            <circle cx="66" cy="55" r="2.6" fill="#0f172a" />
          </g>
        </svg>
      );
    case 'asteroid':
    case 'custom':
    default:
      return (
        <svg className="userAvatarSvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#0f172a" />
          <circle cx="20" cy="25" r="1.5" fill="#fbbf24"><animate attributeName="opacity" values="1;0.2;1" dur="2s" repeatCount="indefinite" /></circle>
          <circle cx="100" cy="30" r="1" fill="#fbbf24"><animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" repeatCount="indefinite" /></circle>
          <circle cx="95" cy="90" r="1.5" fill="#fbbf24"><animate attributeName="opacity" values="1;0.3;1" dur="2.5s" repeatCount="indefinite" /></circle>
          <circle cx="18" cy="85" r="1" fill="#fbbf24" opacity="0.6" />
          <ellipse cx="60" cy="60" rx="48" ry="16" fill="none" stroke="#fbbf24" strokeWidth="2.5" opacity="0.4" transform="rotate(-20 60 60)" />
          <circle cx="60" cy="60" r="24" fill="#fbbf24" />
          <circle cx="60" cy="60" r="24" fill="none" stroke="#0f172a" strokeWidth="4" />
          <ellipse cx="52" cy="52" rx="6" ry="4" fill="#f59e0b" opacity="0.6" />
          <ellipse cx="66" cy="64" rx="5" ry="3" fill="#f59e0b" opacity="0.5" />
          <circle cx="56" cy="68" r="2" fill="#f59e0b" opacity="0.5" />
          <ellipse cx="52" cy="50" rx="8" ry="5" fill="#fef08a" opacity="0.5" />
        </svg>
      );
  }
}
