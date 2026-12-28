/** 毎日のミッション。その日の状況に合わせて3つ出す */

import { groupOf, groupShare } from '../data/groups'
import type { ExerciseMap } from '../data/exercises'
import type { DailyLog, Goal, MissionRecord, Profile, WorkoutSession } from '../types'
import { clamp, shiftDateKey } from './calc'
import type { DaySummary } from './daily'
import { groupStatuses, pickGroups } from './recommend'

/** 1つ達成したときの経験値と、3つ全部そろえたときの追加ぶん */
export const MISSION_XP = 30
export const ALL_CLEAR_XP = 50

/** 直近の平均より1割多い歩数。記録が無ければ6000歩から */
export function stepsTarget(daily: DailyLog[], today: string): number {
  const from = shiftDateKey(today, -7)
  const recent = daily.filter((d) => d.date >= from && d.date < today && d.steps != null)
  if (recent.length === 0) return 6000
  const avg = recent.reduce((a, d) => a + d.steps!, 0) / recent.length
  return clamp(Math.round((avg * 1.1) / 500) * 500, 3000, 12000)
}

export function createMissions(input: {
  profile: Profile
  goal: Goal | null
  sessions: WorkoutSession[]
  daily: DailyLog[]
  days: Map<string, DaySummary>
  exerciseMap: ExerciseMap
  today: string
}): MissionRecord[] {
  const { profile, goal, daily, days, exerciseMap, today } = input
  const past = input.sessions.filter((s) => s.date < today)
  const yesterday = days.get(shiftDateKey(today, -1))
  let trained = 0
  for (let i = 1; i <= 6; i++) if ((days.get(shiftDateKey(today, -i))?.sets ?? 0) > 0) trained++
  // きのうしっかりやった日と、週の目標を終えた日は軽めにする
  const light = (yesterday?.sets ?? 0) >= 12 || trained >= profile.daysPerWeek

  const main: MissionRecord = light
    ? { kind: 'stretch', target: 10, done: false }
    : {
        kind: 'group_sets',
        target: 3,
        group: pickGroups(groupStatuses(past, exerciseMap, today), goal, 1)[0],
        done: false,
      }

  // 日付で順番に回す。減量・持久力が目標の日は体を動かす時間を優先
  const rotation: MissionRecord[] = [
    { kind: 'weight', target: 1, done: false },
    goal?.type === 'fatloss' || goal?.type === 'endurance'
      ? { kind: 'active_minutes', target: 15, done: false }
      : light
        ? { kind: 'any_exercise', target: 1, done: false }
        : { kind: 'sets', target: 10, done: false },
  ]
  const day = Number(today.slice(8))
  return [main, { kind: 'steps', target: stepsTarget(daily, today), done: false }, rotation[day % 2]]
}

export function missionLabel(m: MissionRecord): string {
  switch (m.kind) {
    case 'any_exercise':
      return '運動をなにか1つ記録する'
    case 'sets':
      return `筋トレを合計${m.target}セットやる`
    case 'group_sets':
      return `${groupOf(m.group!).name}を${m.target}セット鍛える`
    case 'steps':
      return `${m.target.toLocaleString()}歩あるく`
    case 'stretch':
      return `ストレッチを${m.target}分する（回復の日）`
    case 'weight':
      return '体重を記録する'
    case 'active_minutes':
      return `有酸素やスポーツを${m.target}分する`
  }
}

/** いまの達成量。target 以上で達成 */
export function missionProgress(
  m: MissionRecord,
  day: DaySummary | undefined,
  exerciseMap: ExerciseMap,
): number {
  if (!day) return 0
  const activities = day.log?.activities ?? []
  switch (m.kind) {
    case 'any_exercise':
      return day.sets > 0 || day.activeMinutes > 0 ? 1 : 0
    case 'sets':
      return day.sets
    case 'group_sets':
      return day.sessions.reduce(
        (acc, s) =>
          acc +
          s.exercises.reduce((a, logged) => {
            const ex = exerciseMap[logged.exerciseId]
            // 補助で使っただけの種目は数えない
            if (!ex || groupShare(ex, m.group!) < 1) return a
            return a + logged.sets.filter((x) => x.done).length
          }, 0),
        0,
      )
    case 'steps':
      return day.steps ?? 0
    case 'stretch':
      return activities.filter((a) => a.kind === 'stretch').reduce((a, x) => a + x.minutes, 0)
    case 'weight':
      return day.weightKg != null ? 1 : 0
    case 'active_minutes':
      return (
        day.activeMinutes -
        activities.filter((a) => a.kind === 'stretch').reduce((a, x) => a + x.minutes, 0)
      )
  }
}

export function checkMissions(
  missions: MissionRecord[],
  day: DaySummary | undefined,
  exerciseMap: ExerciseMap,
): MissionRecord[] {
  return missions.map((m) => ({ ...m, done: missionProgress(m, day, exerciseMap) >= m.target }))
}

export function missionXp(missions: MissionRecord[] | undefined): number {
  if (!missions || missions.length === 0) return 0
  const done = missions.filter((m) => m.done).length
  return done * MISSION_XP + (done === missions.length ? ALL_CLEAR_XP : 0)
}
