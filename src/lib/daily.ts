/**
 * 1日ぶんの記録をまとめる。
 * カレンダーの絵文字・継続日数・経験値・カロリーは、すべてここで作る DaySummary から出す。
 */

import { ACTIVITIES } from '../data/groups'
import type { ExerciseMap } from '../data/exercises'
import type { BodyWeightEntry, DailyLog, Profile, WorkoutSession } from '../types'
import { sessionDoneSets, sessionVolume } from './achievements'
import { shiftDateKey } from './calc'
import { dayEnergy, type DayEnergy } from './energy'
import { weightSeries } from './stats'

/** 0 = 記録なし。1〜3 がカレンダーの3段階 */
export type Stage = 0 | 1 | 2 | 3

export const STAGES: Record<Stage, { icon: string; label: string; min: number }> = {
  0: { icon: '', label: '記録なし', min: 0 },
  1: { icon: '🌱', label: '動いた', min: 5 },
  2: { icon: '🔥', label: 'がんばった', min: 30 },
  3: { icon: '👑', label: 'やりきった', min: 70 },
}

const POINTS_PER_SET = 4
const STEPS_PER_POINT = 300

export interface DaySummary {
  date: string
  /** 完了したセットがある筋トレ */
  sessions: WorkoutSession[]
  log: DailyLog | null
  sets: number
  /** 回数の合計。秒で数える種目は含めない */
  reps: number
  volumeKg: number
  /** 有酸素とその他の運動の合計 */
  activeMinutes: number
  steps: number | null
  /** 活動ポイント。1セット=4、運動1分=1、300歩=1 */
  points: number
  stage: Stage
  weightKg: number | null
  energy: DayEnergy | null
}

export function stageOf(points: number): Stage {
  if (points >= STAGES[3].min) return 3
  if (points >= STAGES[2].min) return 2
  if (points >= STAGES[1].min) return 1
  return 0
}

/** 次の段階まであと何ポイントか。最上段なら null */
export function toNextStage(points: number): { next: Stage; remaining: number } | null {
  const stage = stageOf(points)
  if (stage === 3) return null
  const next = (stage + 1) as Stage
  return { next, remaining: Math.ceil(STAGES[next].min - points) }
}

interface Source {
  profile: Profile | null
  sessions: WorkoutSession[]
  daily: DailyLog[]
  weights: BodyWeightEntry[]
  exerciseMap: ExerciseMap
}

/** 記録のある日をすべてまとめる。always に渡した日は記録が無くても作る */
export function summarizeDays(src: Source, always: string[] = []): Map<string, DaySummary> {
  const byDate = new Map<string, WorkoutSession[]>()
  for (const s of src.sessions) {
    if (sessionDoneSets(s) === 0 && s.cardioMinutes <= 0) continue
    byDate.set(s.date, [...(byDate.get(s.date) ?? []), s])
  }
  const logs = new Map(src.daily.map((d) => [d.date, d]))
  const series = weightSeries(src.weights, src.sessions)
  const dates = [
    ...new Set([...byDate.keys(), ...logs.keys(), ...series.map((w) => w.date), ...always]),
  ].sort()

  const out = new Map<string, DaySummary>()
  let wi = 0
  // その日の時点の体重で計算する。いまの体重を使うと過去のカロリーまで動いてしまう
  let weight = series[0]?.weightKg ?? src.profile?.weightKg ?? null
  for (const date of dates) {
    let measured: number | null = null
    while (wi < series.length && series[wi].date <= date) {
      weight = series[wi].weightKg
      if (series[wi].date === date) measured = weight
      wi++
    }
    const sessions = byDate.get(date) ?? []
    const log = logs.get(date) ?? null
    const sets = sessions.reduce((a, s) => a + sessionDoneSets(s), 0)
    const activeMinutes =
      sessions.reduce((a, s) => a + s.cardioMinutes, 0) +
      (log?.activities ?? []).reduce((a, x) => a + x.minutes, 0)
    const steps = log?.steps ?? null
    const points = Math.round(
      sets * POINTS_PER_SET + activeMinutes + stepsBeyondActivities(sessions, log) / STEPS_PER_POINT,
    )
    out.set(date, {
      date,
      sessions,
      log,
      sets,
      reps: sessions.reduce((a, s) => a + sessionReps(s, src.exerciseMap), 0),
      volumeKg: sessions.reduce((a, s) => a + sessionVolume(s), 0),
      activeMinutes,
      steps,
      points,
      stage: stageOf(points),
      weightKg: measured,
      energy:
        src.profile && weight != null
          ? dayEnergy({
              profile: src.profile,
              weightKg: weight,
              sessions,
              activities: log?.activities ?? [],
              extraSteps: stepsBeyondActivities(sessions, log),
              exerciseMap: src.exerciseMap,
            })
          : null,
    })
  }
  return out
}

function sessionReps(s: WorkoutSession, map: ExerciseMap): number {
  return s.exercises.reduce(
    (acc, ex) =>
      map[ex.exerciseId]?.timed
        ? acc
        : acc + ex.sets.filter((x) => x.done).reduce((a, x) => a + x.reps, 0),
    0,
  )
}

/** 歩数のうち、別に記録したウォーキングやランニングのぶんを除いた残り */
export function stepsBeyondActivities(sessions: WorkoutSession[], log: DailyLog | null): number {
  if (!log?.steps) return 0
  const counted =
    (log.activities ?? []).reduce((a, x) => a + x.minutes * ACTIVITIES[x.kind].stepsPerMin, 0) +
    // メニューの有酸素は早歩き・ジョギングが基本なので、その中間とみなす
    sessions.reduce((a, s) => a + s.cardioMinutes * 130, 0)
  return Math.max(0, log.steps - counted)
}

export interface Streak {
  /** 記録した日数 (休んだ日は数えない) */
  current: number
  longest: number
  /** きのう休んだので、今日動かないと途切れる */
  atRisk: boolean
}

/**
 * 継続日数。筋肉には休養がいるので、**1日だけの休みでは途切れない**。2日続けて空くと途切れる。
 * 今日がまだでも、それだけでは休みに数えない。
 */
export function dayStreak(days: Map<string, DaySummary>, today: string): Streak {
  const active = [...days.values()]
    .filter((d) => d.stage > 0 && d.date <= today)
    .map((d) => d.date)
    .sort()
  let longest = 0
  let run = 0
  let prev = ''
  for (const date of active) {
    run = prev && date <= shiftDateKey(prev, 2) ? run + 1 : 1
    longest = Math.max(longest, run)
    prev = date
  }
  const alive = prev !== '' && prev >= shiftDateKey(today, -2)
  return {
    current: alive ? run : 0,
    longest,
    atRisk: alive && prev === shiftDateKey(today, -2),
  }
}

/**
 * 歩数の文字列を読む。iPhone のショートカットからの貼り付けを想定。
 * 「8234」「8,234歩」のほか、「2026-12-27 8234」のように日付を付けて複数行も読める。
 */
export function parseSteps(text: string, today: string): Array<{ date: string; steps: number }> {
  const out = new Map<string, number>()
  // 全角の数字・記号も読めるようにする
  for (const raw of text.normalize('NFKC').split(/\r?\n/)) {
    let line = raw.trim()
    if (!line) continue
    let date = today
    const m = line.match(/^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})日?(?!\d)/)
    if (m) {
      const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
      const real = new Date(y, mo - 1, d)
      if (real.getMonth() !== mo - 1 || real.getDate() !== d) continue
      date = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      line = line.slice(m[0].length)
    }
    const n = line.match(/^[\s,:、]*(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*(?:歩|steps?|count)?$/i)
    if (!n) continue
    const steps = Number(n[1].replace(/,/g, ''))
    if (steps > 200000 || date > today) continue
    out.set(date, steps)
  }
  return [...out.entries()].map(([date, steps]) => ({ date, steps }))
}
