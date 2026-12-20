import type { LevelInfo, UserProfile } from '../domain/types';
import { AvatarHead, useAvatar } from './Avatar';
import { PixelFrame } from './pixel/PixelFrame';
import { PixelIcon } from './pixel/PixelIcon';
import { SegmentedXpBar } from './pixel/SegmentedXpBar';

export type SyncState = 'LIVE' | 'SYNCING' | 'OFFLINE' | 'DEMO';

const SYNC_STYLES: Record<SyncState, { label: string; dot: string }> = {
  LIVE: { label: 'Live', dot: 'bg-progress' },
  SYNCING: { label: 'Syncing', dot: 'bg-[#d98e1f]' },
  OFFLINE: { label: 'Offline', dot: 'bg-[#b23a2b]' },
  DEMO: { label: 'Demo', dot: 'bg-[#8c6239]' },
};

export function SyncBadge({ state }: { state: SyncState }) {
  const s = SYNC_STYLES[state];
  return (
    <span
      aria-label={`Sync status: ${s.label}`}
      className="flex items-center gap-1.5 border-2 border-frame bg-page px-2 py-1 font-pixel text-[11px] text-ink"
    >
      <span className={`h-2 w-2 shrink-0 ${s.dot}`} aria-hidden />
      {/* Very narrow phones show only the colored dot. */}
      <span className="max-[400px]:hidden">{s.label}</span>
    </span>
  );
}

export interface PlayerCardProps {
  profile: UserProfile;
  level: LevelInfo;
  totalXp: number;
  currentStreak: number;
  longestStreak: number;
}

export function PlayerCard({ profile, level, totalXp, currentStreak, longestStreak }: PlayerCardProps) {
  const [skin] = useAvatar();
  return (
    <PixelFrame variant="wood" className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <AvatarHead skin={skin} size={44} />
        <div className="min-w-0">
          <p className="truncate font-pixel text-sm text-ink">{profile.playerName}</p>
          <span className="mt-1 inline-block border-2 border-frame bg-progress px-2 py-1 font-pixel text-[12px] text-card">
            LV {level.level}
          </span>
        </div>
      </div>
      <SegmentedXpBar value={level.intoLevel} max={level.requiredForLevel} showValue label="Level progress" />
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat label="Streak" value={`${currentStreak}d`} icon="flame" />
        <Stat label="Best" value={`${longestStreak}d`} icon="star" />
        <Stat label="Total XP" value={totalXp.toLocaleString('en-US')} icon="lotus" />
      </div>
    </PixelFrame>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="flex flex-col items-center gap-1 border-2 border-frame bg-page px-1 py-2">
      <PixelIcon icon={icon} size={22} />
      <span className="font-pixel text-[12px] text-ink">{value}</span>
      <span className="text-sm opacity-75">{label}</span>
    </div>
  );
}
