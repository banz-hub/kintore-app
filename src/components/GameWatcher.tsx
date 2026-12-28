import { useEffect, useState } from 'react'
import { loadSeenLevel, saveSeenLevel } from '../lib/game'
import { checkMissions, createMissions } from '../lib/missions'
import { useApp } from '../state/AppContext'
import { useRecords } from '../state/useRecords'

/** 今日のミッションを用意して達成を見張り、レベルが上がったら祝う。どの画面でも動く */
export default function GameWatcher() {
  const { profile, goal, sessions, daily, exerciseMap, updateDaily } = useApp()
  const { today, days, level } = useRecords()
  const [celebrating, setCelebrating] = useState<number | null>(null)

  useEffect(() => {
    if (!profile) return
    const stored = daily.find((d) => d.date === today)?.missions
    const missions =
      stored ?? createMissions({ profile, goal, sessions, daily, days, exerciseMap, today })
    const checked = checkMissions(missions, days.get(today), exerciseMap)
    if (stored && checked.every((m, i) => m.done === stored[i].done)) return
    updateDaily(today, { missions: checked })
  }, [profile, goal, sessions, daily, days, exerciseMap, today, updateDaily])

  useEffect(() => {
    const seen = loadSeenLevel()
    if (seen != null && level.level <= seen) return
    saveSeenLevel(level.level)
    // 初めて開いたときは、これまでの記録ぶんをまとめて祝わない
    if (seen != null) setCelebrating(level.level)
  }, [level.level])

  if (celebrating == null) return null
  return (
    <div className="levelup" role="dialog" aria-modal="true" aria-labelledby="levelup-title">
      <div className="levelup-card">
        <span className="levelup-icon" aria-hidden>
          🎉
        </span>
        <p id="levelup-title" className="levelup-title">
          レベル {celebrating} になりました
        </p>
        <p className="muted">称号: {level.title}</p>
        <button type="button" className="primary" autoFocus onClick={() => setCelebrating(null)}>
          続ける
        </button>
      </div>
    </div>
  )
}
