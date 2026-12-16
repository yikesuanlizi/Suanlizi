// Agent 头像：一个 32×32 的极简机器人头。
// 旧版是 140×160 的全身机器人（5px 黑描边 + 十几个 animate），
// 缩到 12px 时只剩一团黑点。现在只保留「天线 + 圆角头 + 两眼 + 嘴」，
// 用 CSS 变量取色，深色主题自动跟随；动效交给 CSS，可被 prefers-reduced-motion 关掉。

export type RobotMoodVariant = 'idle' | 'working' | 'thinking';

export function RobotMoodIcon({ variant }: { variant: RobotMoodVariant }) {
  const working = variant === 'working';
  return (
    <svg className={`robotMoodSvg robot-${variant}`} viewBox="0 0 32 32" aria-hidden="true">
      <path className="robotAntenna" d="M16 8.2V5.6" />
      <circle className="robotBulb" cx="16" cy="4.2" r="1.9" />
      <rect className="robotHead" x="5.5" y="8.4" width="21" height="17" rx="6.4" />
      {working ? (
        <>
          <path className="robotEyeLine" d="M10.4 16.4h3.4" />
          <path className="robotEyeLine" d="M18.2 16.4h3.4" />
        </>
      ) : (
        <>
          <circle className="robotEye" cx="12.1" cy="16.4" r="1.95" />
          <circle className="robotEye" cx="19.9" cy="16.4" r="1.95" />
        </>
      )}
      <path className="robotMouth" d={working ? 'M13.4 21.6h5.2' : 'M13.6 21c1.5 1.3 3.3 1.3 4.8 0'} />
    </svg>
  );
}
