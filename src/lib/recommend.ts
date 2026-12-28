/**
 * 気分・部位・時間から、今日のメニューを決める。
 *
 * 1. これまでの記録から、部位ごとの回復具合と今週の量を出す
 * 2. 「おまかせ」なら、回復していて・今週足りていなくて・目標にしている部位を選ぶ
 * 3. 気分で量と攻め方を変え、時間に収まるように組む (planner.ts)
 * 4. 前回の実績から重量と回数を決める (progression.ts)
 *
 * なぜその内容になったかを必ず reasons で返す。
 */

import { GROUPS, groupOf, groupShare } from '../data/groups'
import type { ExerciseMap } from '../data/exercises'
import type {
  Exercise,
  Goal,
  GoalType,
  MoodId,
  MuscleGroupId,
  PartChoice,
  PlannedExercise,
  Profile,
  WorkoutPlan,
  WorkoutSession,
} from '../types'
import { clamp, parseDateKey } from './calc'
import { availableEquipment, generateWorkoutPlan } from './planner'
import { applyProgression, lastPerformance } from './progression'

/** 1週間に部位ごとにやりたいセット数の目安 */
export const WEEKLY_SETS = 10
/** 完全に回復するまでの日数 */
const RECOVERY_DAYS = 3

export interface GroupStatus {
  id: MuscleGroupId
  /** 0〜100。100なら疲れは残っていない見込み */
  recovery: number
  /** 直近7日 (今日を含む) のセット数。補助で使ったぶんは0.5 */
  weekSets: number
  /** 主働筋として最後に鍛えてからの日数。記録が無ければ null */
  daysSince: number | null
}

function daysBetween(from: string, to: string): number {
  return Math.round((parseDateKey(to).getTime() - parseDateKey(from).getTime()) / 86400000)
}

export function groupStatuses(
  sessions: WorkoutSession[],
  exerciseMap: ExerciseMap,
  today: string,
): GroupStatus[] {
  return GROUPS.map(({ id }) => {
    let fatigue = 0
    let weekSets = 0
    let daysSince: number | null = null
    for (const s of sessions) {
      const ago = daysBetween(s.date, today)
      if (ago < 0) continue
      for (const logged of s.exercises) {
        const ex = exerciseMap[logged.exerciseId]
        const done = logged.sets.filter((x) => x.done).length
        if (!ex || done === 0) continue
        const share = groupShare(ex, id)
        if (share === 0) continue
        if (share === 1 && (daysSince == null || ago < daysSince)) daysSince = ago
        if (ago < 7) weekSets += done * share
        // 8セットで疲労100%。3日かけて抜けていく
        fatigue += done * share * 12.5 * Math.max(0, 1 - ago / RECOVERY_DAYS)
      }
    }
    return { id, recovery: Math.round(100 - clamp(fatigue, 0, 100)), weekSets, daysSince }
  })
}

interface MoodRule {
  setDelta: number
  /** 前回より伸ばすか、前回と同じで止めるか */
  push: boolean
  /** 使える時間のうち、どれだけ使うか */
  timeRatio: number
  reason: string
}

const MOOD_RULES: Record<MoodId, MoodRule> = {
  great: { setDelta: 1, push: true, timeRatio: 1, reason: '絶好調なので、各種目を1セット増やしました。' },
  normal: { setDelta: 0, push: true, timeRatio: 1, reason: 'いつもの量で、前回より少しだけ伸ばします。' },
  tired: {
    setDelta: -1,
    push: false,
    timeRatio: 0.8,
    reason: '疲れ気味なのでセットを減らし、重さと回数は前回どまりにしました。',
  },
  stressed: {
    setDelta: 0,
    push: true,
    timeRatio: 1,
    reason: 'すっきり発散できるよう、全身を大きく使う種目を優先しました。',
  },
  low: {
    setDelta: -1,
    push: false,
    timeRatio: 0.6,
    reason: 'だるい日は始めることが勝ちです。準備がいらない種目を中心に短くしました。',
  },
}

const GOAL_REASON: Record<GoalType, string> = {
  hypertrophy: '目標が筋肥大なので、8〜12回で限界が来る負荷にします。',
  strength: '目標が筋力アップなので、重めを3〜5回で組みます。',
  fatloss: '目標が減量なので、12〜15回で休憩を短めにします。',
  endurance: '目標が持久力なので、軽めを15〜20回で組みます。',
}

export interface RecommendInput {
  profile: Profile
  goal: Goal | null
  sessions: WorkoutSession[]
  exercises: Exercise[]
  exerciseMap: ExerciseMap
  today: string
  mood: MoodId
  part: PartChoice
  minutes: number
  seed: number
  excludeIds?: string[]
}

export interface Recommendation {
  plan: WorkoutPlan
  groups: MuscleGroupId[]
  reasons: string[]
  /** 選んだ部位がまだ疲れているときの注意 */
  warning?: string
}

/** 回復 × (今週の不足 + 目標) が高い順に部位を選ぶ */
export function pickGroups(statuses: GroupStatus[], goal: Goal | null, count: number): MuscleGroupId[] {
  return statuses
    .map((s, order) => {
      const lack = Math.max(0, 1 - s.weekSets / WEEKLY_SETS)
      const wanted = groupOf(s.id).muscles.some((m) => goal?.targetMuscles.includes(m)) ? 0.6 : 0
      const rested = Math.min(s.daysSince ?? 7, 7) * 0.02
      return { id: s.id, order, score: (s.recovery / 100) * (0.2 + lack + wanted + rested) }
    })
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, count)
    .map((x) => x.id)
}

export function recommend(input: RecommendInput): Recommendation {
  const { profile, goal, sessions, exercises, exerciseMap, today, mood, part, minutes } = input
  const rule = MOOD_RULES[mood]
  const goalType = goal?.type ?? 'hypertrophy'
  const statuses = groupStatuses(sessions, exerciseMap, today)
  const statusOf = (id: MuscleGroupId) => statuses.find((s) => s.id === id)!

  const groups: MuscleGroupId[] =
    part === 'auto'
      ? pickGroups(statuses, goal, minutes <= 15 ? 1 : minutes <= 30 ? 2 : 3)
      : part === 'full'
        ? GROUPS.map((g) => g.id)
        : [part]

  const targets = groups.flatMap((id) => {
    const { muscles } = groupOf(id)
    // おまかせのときだけ、部位の中でも目標にしている筋肉に絞る
    const wanted = muscles.filter((m) => goal?.targetMuscles.includes(m))
    return part === 'auto' && wanted.length > 0 ? wanted : muscles
  })

  // 補助でしか使わない種目が混ざらないよう、狙う部位が主役の種目だけにする
  const owned = availableEquipment(profile)
  const hidden = new Set([...(input.excludeIds ?? []), ...(profile.hiddenExerciseIds ?? [])])
  const main = exercises.filter((e) => e.primary.some((m) => targets.includes(m)))
  const usable = main.filter((e) => !hidden.has(e.id) && e.equipment.every((q) => owned.has(q)))

  const bias = new Map<string, number>()
  for (const e of exercises) {
    let b = 0
    const last = lastPerformance(sessions, e.id, today)
    if (last) {
      const ago = daysBetween(last.date, today)
      // 続けている種目は伸びが見えるので優先。ただし前日と同じものは避ける
      if (ago <= 2) b -= 0.8
      else if (ago <= 30) b += 0.8
    }
    if (mood === 'stressed') b += e.compound ? 1.5 : -1
    if (mood === 'low') b += e.equipment.every((q) => q === 'bodyweight') ? 2 : -0.5
    bias.set(e.id, b)
  }

  const budget = Math.max(10, Math.round(minutes * rule.timeRatio))
  const maxRestSec = budget <= 20 ? 60 : undefined
  const tired = part !== 'auto' && part !== 'full' && statusOf(part).recovery < 50
  const base = generateWorkoutPlan(profile, goalType, targets, {
    seed: input.seed,
    excludeIds: input.excludeIds,
    exercises: usable.length > 0 ? main : exercises,
    minutes: budget,
    setDelta: rule.setDelta - (tired ? 1 : 0),
    maxRestSec,
    bias,
    minCandidates: 2,
  })
  const progressed = applyProgression(base, sessions, profile, today, exerciseMap)
  const push = rule.push && !tired
  const plan = {
    ...progressed,
    exercises: progressed.exercises.map((p) => withReps(p, sessions, today, exerciseMap, push)),
  }

  const reasons: string[] = []
  if (part === 'auto') for (const id of groups) reasons.push(describeGroup(statusOf(id), goal))
  else if (part === 'full') reasons.push('全身をひととおり動かす構成です。')
  else reasons.push(describeGroup(statusOf(part), goal))
  reasons.push(rule.reason, goal ? GOAL_REASON[goalType] : '目標が未設定なので、筋肥大向けの標準的な回数にしています。')
  if (maxRestSec) reasons.push('時間が短いので、休憩は60秒までにしています。')

  let warning: string | undefined
  if (tired) {
    const other = pickGroups(statuses.filter((s) => s.id !== part && s.recovery >= 50), goal, 1)[0]
    warning = `${groupOf(part).name}はまだ回復${statusOf(part).recovery}%の見込みです。量を減らしました。${
      other ? `今日は${groupOf(other).name}にするのもおすすめです。` : ''
    }`
  }
  return { plan, groups, reasons, warning }
}

function describeGroup(s: GroupStatus, goal: Goal | null): string {
  const g = groupOf(s.id)
  const when =
    s.daysSince == null
      ? s.weekSets > 0
        ? '補助でしか使っていなくて'
        : 'まだ鍛えた記録がなく'
      : s.daysSince === 0
        ? '今日すでに鍛えていて'
        : `${s.daysSince}日前に鍛えていて`
  const wanted = g.muscles.some((m) => goal?.targetMuscles.includes(m)) ? '目標の部位です。' : ''
  return `${g.name}: ${when}、回復${s.recovery}%。この7日で${s.weekSets}セット（目安${WEEKLY_SETS}）。${wanted}`
}

/** 前回の回数から、今日狙う回数を決める */
function withReps(
  p: PlannedExercise,
  sessions: WorkoutSession[],
  today: string,
  exerciseMap: ExerciseMap,
  push: boolean,
): PlannedExercise {
  const last = lastPerformance(sessions, p.exerciseId, today)
  if (!last) return p
  const ex = exerciseMap[p.exerciseId]
  const unit = ex?.timed ? '秒' : '回'
  const step = ex?.timed ? 5 : 1
  const worst = Math.min(...last.sets.map((s) => s.reps))

  // 自重: 重さで調整できないので、回数を伸ばす
  if (last.topWeightKg == null) {
    const reps = push ? worst + step : worst
    return {
      ...p,
      suggestedReps: reps,
      progressionNote: push
        ? `前回は各セット${worst}${unit}以上。今日は${reps}${unit}を狙います${
            reps > (ex?.timed ? 90 : 25) ? '。余裕があれば、ゆっくり下ろすか難しい種目に替えましょう' : ''
          }`
        : `前回と同じ${reps}${unit}で十分です`,
    }
  }
  if (!push) {
    return {
      ...p,
      suggestedWeightKg: last.topWeightKg,
      suggestedReps: worst,
      progressionNote: `前回と同じ ${last.topWeightKg}kg × ${worst}回で十分です`,
    }
  }
  // 重量を上げた日は回数を下限に戻す。据え置きなら1回だけ伸ばす
  const raised = p.suggestedWeightKg != null && p.suggestedWeightKg > last.topWeightKg
  return { ...p, suggestedReps: raised ? p.repRange[0] : Math.max(p.repRange[0], worst + 1) }
}
