/**
 * 1日の消費カロリーの見積もり。
 *
 * 合計 = 生活ぶん (基礎代謝 × 1.2) + 歩数 + 筋トレ + その他の運動
 *
 * 1.2 は座って過ごす日の係数。普段の活動量の係数 (1.55 など) には運動が含まれているので、
 * それを使うと歩数や筋トレを二重に数えてしまう。
 * 運動のぶんは安静時を差し引いた「上乗せ」だけを足す。
 */

import { ACTIVITIES } from '../data/groups'
import type { ExerciseMap } from '../data/exercises'
import type { ActivityEntry, Profile, WorkoutSession } from '../types'
import { bmr } from './calc'

const LIVING_FACTOR = 1.2
/** 休憩込みで1セットにかかる時間(分) */
const MINUTES_PER_SET = 2
/** 多関節種目 / 単関節種目の強度 */
const MET_COMPOUND = 5
const MET_ISOLATION = 3.5
const MET_CARDIO = 6

export interface DayEnergy {
  living: number
  steps: number
  workout: number
  activity: number
  /** 歩数 + 筋トレ + その他の運動 */
  exercise: number
  total: number
}

/** 安静時を差し引いた消費カロリー */
export function netKcal(met: number, weightKg: number, minutes: number): number {
  return ((met - 1) * 3.5 * weightKg * minutes) / 200
}

/** 歩いたぶんの上乗せ。歩幅は身長の0.415倍、1kgを1km運ぶのに約0.5kcal */
export function stepsKcal(steps: number, heightCm: number, weightKg: number): number {
  const km = (steps * heightCm * 0.415) / 100000
  return km * weightKg * 0.5
}

export function dayEnergy(input: {
  profile: Profile
  weightKg: number
  sessions: WorkoutSession[]
  activities: ActivityEntry[]
  /** 別に記録した運動のぶんを除いた歩数 */
  extraSteps: number
  exerciseMap: ExerciseMap
}): DayEnergy {
  const { profile, weightKg, sessions, activities, extraSteps, exerciseMap } = input
  let workout = 0
  for (const s of sessions) {
    for (const ex of s.exercises) {
      const done = ex.sets.filter((x) => x.done).length
      const met = exerciseMap[ex.exerciseId]?.compound ? MET_COMPOUND : MET_ISOLATION
      workout += netKcal(met, weightKg, done * MINUTES_PER_SET)
    }
    workout += netKcal(MET_CARDIO, weightKg, s.cardioMinutes)
  }
  const activity = activities.reduce(
    (a, x) => a + netKcal(ACTIVITIES[x.kind].met, weightKg, x.minutes),
    0,
  )
  const r = Math.round
  const living = r(bmr({ ...profile, weightKg }) * LIVING_FACTOR)
  const steps = r(stepsKcal(extraSteps, profile.heightCm, weightKg))
  const exercise = steps + r(workout) + r(activity)
  return {
    living,
    steps,
    workout: r(workout),
    activity: r(activity),
    exercise,
    total: living + exercise,
  }
}
