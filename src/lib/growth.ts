/** 折れ線グラフ用の系列を作る */

import type { WorkoutSession } from '../types'
import { parseDateKey, round1, shiftDateKey } from './calc'
import type { DaySummary } from './daily'
import { estimate1RM } from './progression'

export type DayMetric = 'reps' | 'sets' | 'volume' | 'steps' | 'kcal' | 'weight'
export type ExerciseMetric = 'reps' | 'maxReps' | 'weight' | 'oneRm'

export interface GrowthPoint {
  label: string
  sub: string
  value: number
  /** 横位置。日付の間隔をそのまま幅にするための通し日数 */
  x: number
}

export const DAY_METRICS: Record<DayMetric, { label: string; unit: string }> = {
  reps: { label: '合計回数', unit: '回' },
  sets: { label: 'セット数', unit: 'セット' },
  volume: { label: '総挙上量', unit: 'kg' },
  steps: { label: '歩数', unit: '歩' },
  kcal: { label: '消費カロリー', unit: 'kcal' },
  weight: { label: '体重', unit: 'kg' },
}

function point(date: string, value: number, sub = date): GrowthPoint {
  const [, m, d] = date.split('-').map(Number)
  return {
    label: `${m}/${d}`,
    sub,
    value: round1(value),
    x: Math.round(parseDateKey(date).getTime() / 86400000),
  }
}

function valueOf(day: DaySummary, metric: DayMetric): number | null {
  switch (metric) {
    case 'reps':
      return day.reps
    case 'sets':
      return day.sets
    case 'volume':
      return day.volumeKg
    case 'steps':
      return day.steps
    case 'kcal':
      return day.energy?.total ?? null
    case 'weight':
      return day.weightKg
  }
}

/**
 * 日ごとの推移。rangeDays が 60 を超えるときは週ごとにまとめる。
 * 回数・セット・挙上量は休んだ日を0として並べ、歩数・カロリー・体重は記録のある日だけをつなぐ。
 */
export function daySeries(
  days: Map<string, DaySummary>,
  metric: DayMetric,
  rangeDays: number | null,
  today: string,
): GrowthPoint[] {
  const summed = metric === 'reps' || metric === 'sets' || metric === 'volume'
  const recorded = [...days.values()]
    .filter((d) => d.date <= today)
    .filter((d) =>
      metric === 'kcal' ? d.stage > 0 : summed ? d.sets > 0 : valueOf(d, metric) != null,
    )
    .map((d) => d.date)
    .sort()
  if (recorded.length === 0) return []
  const from = rangeDays == null ? recorded[0] : shiftDateKey(today, -(rangeDays - 1))
  // 使い始める前を0で埋めない
  const start = recorded[0] > from ? recorded[0] : from
  const span = parseDateKey(today).getTime() - parseDateKey(start).getTime()
  const inRange = new Set(recorded.filter((d) => d >= start))
  if (inRange.size === 0) return []

  const values: Array<[string, number]> = []
  for (let d = start; d <= today; d = shiftDateKey(d, 1)) {
    if (inRange.has(d)) values.push([d, valueOf(days.get(d)!, metric) ?? 0])
    else if (summed) values.push([d, 0])
  }
  if (span / 86400000 <= 60 || metric === 'weight') return values.map(([d, v]) => point(d, v))

  // 週ごと: 今日を末尾にして7日ずつ
  const out: GrowthPoint[] = []
  for (let end = today; end >= start; end = shiftDateKey(end, -7)) {
    const begin = shiftDateKey(end, -6)
    const chunk = values.filter(([d]) => d >= begin && d <= end).map(([, v]) => v)
    if (chunk.length === 0) continue
    const sum = chunk.reduce((a, b) => a + b, 0)
    out.unshift(point(end, summed ? sum : Math.round(sum / chunk.length), `${begin} 〜 ${end}`))
  }
  return out
}

/** 経験値の累計。動いた日も休んだ日も並べるので、線は下がらない */
export function xpSeries(
  xpByDate: Map<string, number>,
  rangeDays: number | null,
  today: string,
): GrowthPoint[] {
  const dates = [...xpByDate.keys()].filter((d) => d <= today && xpByDate.get(d)! > 0).sort()
  if (dates.length === 0) return []
  const from = rangeDays == null ? dates[0] : shiftDateKey(today, -(rangeDays - 1))
  const start = dates[0] > from ? dates[0] : from
  let total = dates.filter((d) => d < start).reduce((a, d) => a + xpByDate.get(d)!, 0)
  const out: GrowthPoint[] = []
  for (let d = start; d <= today; d = shiftDateKey(d, 1)) {
    total += xpByDate.get(d) ?? 0
    out.push(point(d, total))
  }
  return out
}

/** 週ごとにまとめて表示しているか */
export function isWeekly(points: GrowthPoint[]): boolean {
  return points.some((p) => p.sub.includes('〜'))
}

export function exerciseSeries(
  sessions: WorkoutSession[],
  exerciseId: string,
  metric: ExerciseMetric,
  rangeDays: number | null,
  today: string,
): GrowthPoint[] {
  const from = rangeDays == null ? '' : shiftDateKey(today, -(rangeDays - 1))
  const byDate = new Map<string, number>()
  for (const s of sessions) {
    if (s.date < from || s.date > today) continue
    for (const logged of s.exercises) {
      if (logged.exerciseId !== exerciseId) continue
      for (const set of logged.sets) {
        if (!set.done) continue
        const v =
          metric === 'weight'
            ? set.weightKg
            : metric === 'oneRm'
              ? estimate1RM(set.weightKg, set.reps)
              : set.reps
        if (v == null) continue
        const prev = byDate.get(s.date) ?? 0
        byDate.set(s.date, metric === 'reps' ? prev + v : Math.max(prev, v))
      }
    }
  }
  return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([d, v]) => point(d, v))
}
