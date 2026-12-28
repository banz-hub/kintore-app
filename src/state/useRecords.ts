import { useMemo } from 'react'
import { appToday, cutoffOf } from '../lib/calc'
import { dayStreak, summarizeDays } from '../lib/daily'
import { personalRecords, playerLevel } from '../lib/game'
import { useApp } from './AppContext'

/** 記録から計算する値をまとめて返す。画面はここから読むだけにする */
export function useRecords() {
  const { profile, sessions, daily, weights, exerciseMap } = useApp()
  const today = appToday(cutoffOf(profile))
  const days = useMemo(
    () => summarizeDays({ profile, sessions, daily, weights, exerciseMap }, [today]),
    [profile, sessions, daily, weights, exerciseMap, today],
  )
  const records = useMemo(() => personalRecords(sessions), [sessions])
  const level = useMemo(() => playerLevel(days, records), [days, records])
  const streak = useMemo(() => dayStreak(days, today), [days, today])
  return { today, days, records, level, streak }
}
