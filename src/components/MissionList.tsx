import { ALL_CLEAR_XP, MISSION_XP, missionLabel, missionProgress } from '../lib/missions'
import type { DaySummary } from '../lib/daily'
import { useApp } from '../state/AppContext'
import type { MissionRecord } from '../types'

export default function MissionList({
  missions,
  day,
}: {
  missions: MissionRecord[]
  day: DaySummary | undefined
}) {
  const { exerciseMap } = useApp()
  const cleared = missions.every((m) => m.done)
  return (
    <>
      <ul className="mission-list">
        {missions.map((m) => {
          const value = missionProgress(m, day, exerciseMap)
          return (
            <li key={m.kind} className={`mission${m.done ? ' is-done' : ''}`}>
              <span className="mission-check" aria-hidden>
                {m.done ? '✓' : ''}
              </span>
              <span className="mission-label">
                {missionLabel(m)}
                {m.target > 1 && (
                  <span className="mission-hint">
                    {value.toLocaleString()} / {m.target.toLocaleString()}
                  </span>
                )}
                <span className="sr-only">{m.done ? '（達成）' : '（未達成）'}</span>
              </span>
              <span className="mission-xp">+{MISSION_XP} XP</span>
            </li>
          )
        })}
      </ul>
      <p className={cleared ? 'mission-complete' : 'muted'}>
        {cleared
          ? `全部クリアしました。ボーナス +${ALL_CLEAR_XP} XP`
          : `3つそろえるとボーナス +${ALL_CLEAR_XP} XP`}
      </p>
    </>
  )
}
