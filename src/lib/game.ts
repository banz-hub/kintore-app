/** レベル・経験値と、部位ごとのロードアウト。すべて記録から計算し、値そのものは保存しない */

import { GROUPS, groupShare } from '../data/groups'
import type { ExerciseMap } from '../data/exercises'
import type { MuscleGroupId, WorkoutSession } from '../types'
import { shiftDateKey } from './calc'
import type { DaySummary } from './daily'
import { missionXp } from './missions'
import { estimate1RM } from './progression'
import { groupStatuses } from './recommend'

/** 1日の活動から入る経験値の上限。やりすぎを得にしない */
const DAILY_POINT_CAP = 150
export const PR_XP = 30

// ---------- 自己ベスト ----------

/** 日付ごとの、自己ベストを更新した種目。初めてやった日は数えない */
export function personalRecords(sessions: WorkoutSession[]): Map<string, string[]> {
  const best = new Map<string, number>()
  const out = new Map<string, string[]>()
  const byDate = new Map<string, Map<string, number>>()
  for (const s of sessions) {
    const day = byDate.get(s.date) ?? new Map<string, number>()
    for (const logged of s.exercises) {
      for (const set of logged.sets) {
        if (!set.done || set.reps <= 0) continue
        // 自重と加重は比べられないので別々に覚える
        const weighted = estimate1RM(set.weightKg, set.reps)
        const key = `${logged.exerciseId}|${weighted == null ? 'reps' : 'rm'}`
        day.set(key, Math.max(day.get(key) ?? 0, weighted ?? set.reps))
      }
    }
    byDate.set(s.date, day)
  }
  for (const date of [...byDate.keys()].sort()) {
    for (const [key, value] of byDate.get(date)!) {
      const prev = best.get(key)
      if (prev != null && value > prev) {
        const id = key.split('|')[0]
        const list = out.get(date) ?? []
        if (!list.includes(id)) out.set(date, [...list, id])
      }
      best.set(key, Math.max(prev ?? 0, value))
    }
  }
  return out
}

// ---------- レベル ----------

export interface PlayerLevel {
  level: number
  title: string
  totalXp: number
  /** 今のレベルに入ってからの経験値 */
  into: number
  /** 次のレベルまでに必要な経験値 */
  need: number
}

const TITLES: Array<[number, string]> = [
  [60, '伝説'],
  [45, '達人'],
  [30, '猛者'],
  [20, '熟練者'],
  [10, '鍛錬者'],
  [5, '継続の見習い'],
  [1, 'はじめの一歩'],
]

/** レベルが上がるほど少しずつ多く必要になる */
export function xpForNext(level: number): number {
  return 80 + (level - 1) * 30
}

export function levelFromXp(totalXp: number): PlayerLevel {
  let level = 1
  let into = totalXp
  while (into >= xpForNext(level)) {
    into -= xpForNext(level)
    level++
  }
  return {
    level,
    title: TITLES.find(([min]) => level >= min)![1],
    totalXp,
    into,
    need: xpForNext(level),
  }
}

export function dayXp(day: DaySummary, records: Map<string, string[]>): number {
  return (
    Math.min(DAILY_POINT_CAP, day.points) +
    missionXp(day.log?.missions) +
    (records.get(day.date)?.length ?? 0) * PR_XP
  )
}

export function playerLevel(
  days: Map<string, DaySummary>,
  records: Map<string, string[]>,
): PlayerLevel {
  let xp = 0
  for (const d of days.values()) xp += dayXp(d, records)
  return levelFromXp(xp)
}

// ---------- ロードアウト ----------

export type Tier = 'none' | 'bronze' | 'silver' | 'gold' | 'platinum'

export const TIER_LABEL: Record<Tier, string> = {
  none: '未装備',
  bronze: 'ブロンズ',
  silver: 'シルバー',
  gold: 'ゴールド',
  platinum: 'プラチナ',
}

export interface LoadoutSlot {
  id: MuscleGroupId
  level: number
  tier: Tier
  /** 累計セット数 */
  totalSets: number
  /** 次のレベルになる累計セット数 */
  nextAt: number
  /** 0〜1 */
  ratio: number
  /** いちばん多くこなしている種目 */
  mainExerciseId: string | null
  /** その種目の最高。加重なら「重量×回数」、自重なら回数 */
  best: { weightKg: number | null; reps: number } | null
  /** 直近8週の週ごとのセット数。古い順 */
  weekly: number[]
  recovery: number
  weekSets: number
}

/** 部位レベル n になる累計セット数: 0, 4, 16, 36, 64, 100 … */
function setsForLevel(level: number): number {
  return 4 * (level - 1) ** 2
}

function tierOf(level: number, sets: number): Tier {
  if (sets === 0) return 'none'
  if (level >= 11) return 'platinum'
  if (level >= 7) return 'gold'
  if (level >= 4) return 'silver'
  return 'bronze'
}

export function buildLoadout(
  sessions: WorkoutSession[],
  exerciseMap: ExerciseMap,
  today: string,
): LoadoutSlot[] {
  const statuses = groupStatuses(sessions, exerciseMap, today)
  return GROUPS.map(({ id }) => {
    let totalSets = 0
    const weekly = Array.from({ length: 8 }, () => 0)
    const counts = new Map<string, number>()
    for (const s of sessions) {
      for (const logged of s.exercises) {
        const ex = exerciseMap[logged.exerciseId]
        const done = logged.sets.filter((x) => x.done).length
        const share = ex ? groupShare(ex, id) : 0
        if (done === 0 || share === 0) continue
        totalSets += done * share
        if (share === 1) counts.set(ex.id, (counts.get(ex.id) ?? 0) + done)
        for (let w = 0; w < 8; w++) {
          // w=0 が直近7日
          if (s.date <= shiftDateKey(today, -7 * w) && s.date > shiftDateKey(today, -7 * (w + 1))) {
            weekly[7 - w] += done * share
          }
        }
      }
    }
    const level = Math.floor(Math.sqrt(totalSets / 4)) + 1
    const from = setsForLevel(level)
    const nextAt = setsForLevel(level + 1)
    const mainExerciseId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
    const status = statuses.find((s) => s.id === id)!
    return {
      id,
      level,
      tier: tierOf(level, totalSets),
      totalSets,
      nextAt,
      ratio: (totalSets - from) / (nextAt - from),
      mainExerciseId,
      best: mainExerciseId ? bestSet(sessions, mainExerciseId) : null,
      weekly,
      recovery: status.recovery,
      weekSets: status.weekSets,
    }
  })
}

function bestSet(sessions: WorkoutSession[], exerciseId: string): LoadoutSlot['best'] {
  let best: LoadoutSlot['best'] = null
  for (const s of sessions) {
    for (const logged of s.exercises) {
      if (logged.exerciseId !== exerciseId) continue
      for (const set of logged.sets) {
        if (!set.done) continue
        const w = set.weightKg ?? 0
        const bw = best?.weightKg ?? 0
        if (!best || w > bw || (w === bw && set.reps > best.reps)) {
          best = { weightKg: set.weightKg, reps: set.reps }
        }
      }
    }
  }
  return best
}

// ---------- レベルアップを知らせるための記憶 ----------

const SEEN_LEVEL_KEY = 'kintore.seenLevel'

export function loadSeenLevel(): number | null {
  try {
    const raw = localStorage.getItem(SEEN_LEVEL_KEY)
    return raw ? Number(raw) : null
  } catch {
    return null
  }
}

export function saveSeenLevel(level: number): void {
  try {
    localStorage.setItem(SEEN_LEVEL_KEY, String(level))
  } catch {
    // 保存できない環境ではお知らせを諦めるだけ
  }
}
