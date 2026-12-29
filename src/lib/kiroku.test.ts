import { describe, expect, it } from 'vitest'
import { BUILTIN_EXERCISE_MAP as MAP, EXERCISES } from '../data/exercises'
import { GROUP_IDS, groupShare, MOODS, readParts, togglePart, writeChoice } from '../data/groups'
import type { DailyLog, Goal, MuscleGroupId, PartSelection, Profile, WorkoutSession } from '../types'
import { shiftDateKey } from './calc'
import { dayStreak, parseSteps, stageOf, summarizeDays } from './daily'
import { netKcal, stepsKcal } from './energy'
import { buildLoadout, levelFromXp, personalRecords, playerLevel, xpForNext } from './game'
import { daySeries, exerciseSeries, isWeekly, xpSeries } from './growth'
import { checkMissions, createMissions, missionXp } from './missions'
import { groupStatuses, recommend } from './recommend'

const TODAY = '2026-12-27'
const profile: Profile = {
  heightCm: 170,
  weightKg: 60,
  sex: 'male',
  age: 21,
  activityLevel: 'light',
  experience: 'beginner',
  dailyMinutes: 45,
  daysPerWeek: 3,
  equipment: [{ id: 'dumbbell', weights: [5, 10, 15] }],
  updatedAt: '',
}

function session(
  date: string,
  items: Array<[id: string, sets: Array<[number | null, number]>]>,
  extra: Partial<WorkoutSession> = {},
): WorkoutSession {
  return {
    id: `${date}-${Math.random()}`,
    date,
    startedAt: `${date}T10:00:00`,
    finishedAt: `${date}T10:30:00`,
    targetMuscles: [],
    exercises: items.map(([exerciseId, sets]) => ({
      exerciseId,
      sets: sets.map(([weightKg, reps]) => ({ weightKg, reps, done: true })),
    })),
    cardioMinutes: 0,
    note: '',
    ...extra,
  }
}
const pushups = (date: string, n = 3, reps = 10) =>
  session(date, [['pushup', Array.from({ length: n }, (): [null, number] => [null, reps])]])
const days = (sessions: WorkoutSession[], daily: DailyLog[] = [], p: Profile | null = profile) =>
  summarizeDays({ profile: p, sessions, daily, weights: [], exerciseMap: MAP })

describe('歩数の読み取り', () => {
  it('数字だけ・カンマ・全角・単位つきを今日の歩数として読む', () => {
    for (const t of ['8234', '8,234歩', '８２３４', ' 8234.0 ', '8234 steps'])
      expect(parseSteps(t, TODAY)).toEqual([{ date: TODAY, steps: 8234 }])
  })
  it('日付つきの複数行を読む', () => {
    expect(parseSteps('2026-12-26 5000\n2026/12/27, 6,100', TODAY)).toEqual([
      { date: '2026-12-26', steps: 5000 },
      { date: '2026-12-27', steps: 6100 },
    ])
  })
  it('歩数ではないもの・未来・ありえない日付は捨てる', () => {
    for (const t of ['こんにちは', '2026-12-28 100', '2026-02-31 100', '999999999', '090-1234-5678', ''])
      expect(parseSteps(t, TODAY)).toEqual([])
  })
})

describe('3段階と継続', () => {
  it('ポイントで段階が決まる', () => {
    expect([0, 4, 5, 29, 30, 69, 70].map(stageOf)).toEqual([0, 0, 1, 1, 2, 2, 3])
  })
  it('完了していないセットは数えない', () => {
    const s = pushups(TODAY)
    s.exercises[0].sets.forEach((x) => (x.done = false))
    expect(days([s]).size).toBe(0)
  })
  it('1日の休みでは途切れず、2日空くと途切れる', () => {
    const one = days(['2026-12-22', '2026-12-24', '2026-12-26'].map((d) => pushups(d)))
    expect(dayStreak(one, TODAY)).toEqual({ current: 3, longest: 3, atRisk: false })
    const two = days(['2026-12-20', '2026-12-21', '2026-12-24', '2026-12-25'].map((d) => pushups(d)))
    expect(dayStreak(two, TODAY)).toEqual({ current: 2, longest: 2, atRisk: true })
    expect(dayStreak(two, '2026-12-28').current).toBe(0)
  })
  it('ウォーキングを別に記録したら、そのぶんの歩数は二重に数えない', () => {
    const log: DailyLog = {
      date: TODAY,
      steps: 6000,
      activities: [{ id: 'a', kind: 'walk', minutes: 30 }],
    }
    // 30分 + (6000 - 3000) / 300
    expect(days([], [log]).get(TODAY)!.points).toBe(40)
  })
})

describe('カロリー', () => {
  it('歩数: 170cm・60kg で1万歩は約210kcalの上乗せ', () => {
    expect(stepsKcal(10000, 170, 60)).toBeCloseTo(211.65, 1)
  })
  it('運動は安静時を差し引く', () => {
    expect(netKcal(8, 60, 30)).toBeCloseTo(220.5, 1)
    expect(netKcal(1, 60, 30)).toBe(0)
  })
  it('内訳の合計が総消費になる', () => {
    const e = days([pushups(TODAY)], [{ date: TODAY, steps: 5000 }]).get(TODAY)!.energy!
    // 基礎代謝 10*60 + 6.25*170 - 5*21 + 5 = 1562.5
    expect(e.living).toBe(1875)
    expect(e.exercise).toBe(e.steps + e.workout + e.activity)
    expect(e.total).toBe(e.living + e.exercise)
  })
  it('過去の日は当時の体重で計算する', () => {
    const map = summarizeDays({
      profile,
      sessions: [pushups('2026-12-01'), pushups(TODAY)],
      daily: [],
      weights: [
        { date: '2026-12-01', weightKg: 80 },
        { date: '2026-12-20', weightKg: 60 },
      ],
      exerciseMap: MAP,
    })
    expect(map.get('2026-12-01')!.energy!.living - map.get(TODAY)!.energy!.living).toBe(240)
  })
  it('プロフィールが無ければ出さない', () => {
    expect(days([pushups(TODAY)], [], null).get(TODAY)!.energy).toBeNull()
  })
})

describe('レベルとロードアウト', () => {
  it('経験値からレベルを出す', () => {
    expect(levelFromXp(0)).toMatchObject({ level: 1, into: 0, need: 80 })
    expect(levelFromXp(80)).toMatchObject({ level: 2, into: 0, need: xpForNext(2) })
    expect(levelFromXp(189).level).toBe(2)
  })
  it('自己ベストは2回目以降の更新だけ。自重は回数で見る', () => {
    const r = personalRecords([
      pushups('2026-12-20', 3, 10),
      pushups('2026-12-22', 3, 10),
      pushups('2026-12-24', 3, 12),
    ])
    expect([...r]).toEqual([['2026-12-24', ['pushup']]])
  })
  it('経験値 = 活動 + ミッション + 自己ベスト', () => {
    const s = [pushups('2026-12-24', 3, 10), pushups('2026-12-26', 3, 12)]
    expect(playerLevel(days(s), personalRecords(s)).totalXp).toBe(12 + 12 + 30)
  })
  it('部位レベルは累計セットで上がり、補助は0.5で数える', () => {
    const slots = buildLoadout([pushups('2026-12-26', 4, 10)], MAP, TODAY)
    expect(slots.find((s) => s.id === 'chest')).toMatchObject({
      totalSets: 4,
      level: 2,
      ratio: 0,
      tier: 'bronze',
      mainExerciseId: 'pushup',
      best: { weightKg: null, reps: 10 },
    })
    expect(slots.find((s) => s.id === 'arms')).toMatchObject({ totalSets: 2, mainExerciseId: null })
    expect(slots.find((s) => s.id === 'legs')!.tier).toBe('none')
    expect(slots.find((s) => s.id === 'chest')!.weekly).toEqual([0, 0, 0, 0, 0, 0, 0, 4])
  })
})

describe('グラフ', () => {
  it('回数は休んだ日を0で埋めるが、使い始める前は埋めない', () => {
    const p = daySeries(days([pushups('2026-12-24'), pushups('2026-12-26')]), 'reps', 30, TODAY)
    expect(p.map((x) => x.value)).toEqual([30, 0, 30, 0])
  })
  it('歩数は記録のある日だけをつなぐ', () => {
    const d = [
      { date: '2026-12-20', steps: 1000 },
      { date: TODAY, steps: 3000 },
    ]
    const p = daySeries(days([], d), 'steps', 30, TODAY)
    expect(p.map((x) => x.value)).toEqual([1000, 3000])
    expect(p[1].x - p[0].x).toBe(7)
  })
  it('長い期間は週ごとにまとめ、合計が変わらない', () => {
    const s = Array.from({ length: 40 }, (_, i) => pushups(shiftDateKey(TODAY, -i * 2)))
    const p = daySeries(days(s), 'reps', null, TODAY)
    expect(isWeekly(p)).toBe(true)
    expect(p.reduce((a, x) => a + x.value, 0)).toBe(40 * 30)
  })
  it('累計経験値は、期間の前に積んだぶんから始まる', () => {
    const xp = new Map([['2026-12-01', 100], ['2026-12-26', 50]])
    const p = xpSeries(xp, 3, TODAY)
    expect(p.map((x) => x.value)).toEqual([100, 150, 150])
  })
  it('種目ごとの推移: 同じ日の2回は合算、最高は大きいほう', () => {
    const s = [pushups(TODAY, 2, 10), pushups(TODAY, 1, 15)]
    expect(exerciseSeries(s, 'pushup', 'reps', 30, TODAY)[0].value).toBe(35)
    expect(exerciseSeries(s, 'pushup', 'maxReps', 30, TODAY)[0].value).toBe(15)
    expect(exerciseSeries(s, 'pushup', 'weight', 30, TODAY)).toEqual([])
  })
})

describe('メニューの提案', () => {
  const goal: Goal = { type: 'hypertrophy', targetMuscles: [], updatedAt: '' }
  const base = {
    profile,
    goal,
    sessions: [] as WorkoutSession[],
    exercises: EXERCISES,
    exerciseMap: MAP,
    today: TODAY,
    mood: 'normal' as const,
    part: 'auto' as PartSelection,
    minutes: 45,
    seed: 1,
  }

  const PAIRS = GROUP_IDS.flatMap((a, i) => GROUP_IDS.slice(i + 1).map((b) => [a, b]))
  const covers = (r: ReturnType<typeof recommend>, id: MuscleGroupId) =>
    r.plan.exercises.some((p) => groupShare(MAP[p.exerciseId], id) === 1)

  it('どの気分・部位・時間・目標でも、時間内で空でないメニューになる', () => {
    for (const mood of MOODS)
      for (const part of ['auto', 'full', ...GROUP_IDS.map((g) => [g]), ...PAIRS, GROUP_IDS] as PartSelection[])
        for (const minutes of [10, 15, 20, 30, 45, 60, 90])
          for (const type of ['hypertrophy', 'strength', 'fatloss', 'endurance'] as const)
            for (const equipment of [[], profile.equipment]) {
              const { plan, reasons } = recommend({
                ...base,
                profile: { ...profile, equipment },
                goal: { ...goal, type },
                mood: mood.id,
                part,
                minutes,
              })
              const at = `${mood.id}/${part}/${minutes}/${type}`
              expect(plan.exercises.length, at).toBeGreaterThan(0)
              expect(plan.totalMinutes, at).toBeLessThanOrEqual(minutes + 2)
              expect(reasons.length, at).toBeGreaterThan(1)
            }
  })
  it('選んだ部位が主役の種目だけになる', () => {
    const { plan } = recommend({ ...base, part: ['chest'] })
    for (const p of plan.exercises) expect(MAP[p.exerciseId].primary).toContain('chest')
  })
  it('おまかせは、きのう鍛えた部位を避ける', () => {
    const { groups } = recommend({ ...base, minutes: 15, sessions: [pushups('2026-12-26', 8)] })
    expect(groups).not.toContain('chest')
  })
  it('おまかせは目標の部位を優先する', () => {
    const { groups } = recommend({ ...base, minutes: 15, goal: { ...goal, targetMuscles: ['quads'] } })
    expect(groups).toEqual(['legs'])
  })
  it('疲れている部位を選ぶと注意が出て、量が減る', () => {
    const r = recommend({ ...base, part: ['chest'], sessions: [pushups('2026-12-26', 8)] })
    expect(r.warning).toContain('胸')
    expect(recommend({ ...base, part: ['chest'] }).warning).toBeUndefined()
  })
  it('複数選ぶと、選んだ部位が全部入り、ほかの部位が主役の種目は混ざらない', () => {
    for (const part of PAIRS)
      for (const minutes of [20, 30, 45, 60])
        for (let seed = 1; seed <= 10; seed++) {
          const r = recommend({ ...base, part, minutes, seed })
          for (const id of part) expect(covers(r, id), `${part}/${minutes}/${seed}`).toBe(true)
          for (const p of r.plan.exercises)
            expect(part.some((id) => groupShare(MAP[p.exerciseId], id) === 1)).toBe(true)
        }
  })
  it('時間に入りきらない部位は、黙って抜かずに知らせる', () => {
    const r = recommend({ ...base, part: GROUP_IDS, minutes: 10 })
    const missing = GROUP_IDS.filter((id) => !covers(r, id))
    expect(missing.length).toBeGreaterThan(0)
    expect(r.warning).toContain('入りませんでした')
    expect(recommend({ ...base, part: GROUP_IDS, minutes: 60 }).warning).toBeUndefined()
  })
  it('片方だけ疲れていれば、その部位の種目だけ減らす', () => {
    const r = (sessions: WorkoutSession[]) =>
      recommend({ ...base, part: ['chest', 'legs'], minutes: 90, sessions })
    const max = (x: ReturnType<typeof r>, id: MuscleGroupId) =>
      Math.max(...x.plan.exercises.filter((p) => groupShare(MAP[p.exerciseId], id) === 1).map((p) => p.sets))
    const tired = r([pushups('2026-12-26', 8)])
    expect(tired.warning).toContain('胸')
    expect(tired.warning).not.toContain('脚')
    expect(max(tired, 'chest')).toBeLessThan(max(r([]), 'chest'))
    expect(max(tired, 'legs')).toBe(max(r([]), 'legs'))
  })
  it('部位は押すたびに足し引きされ、全部外すとおまかせに戻る。前の形の記録も読める', () => {
    expect(togglePart('auto', 'legs')).toEqual(['legs'])
    expect(togglePart(['legs'], 'chest')).toEqual(['chest', 'legs'])
    expect(togglePart(['chest', 'legs'], 'chest')).toEqual(['legs'])
    expect(togglePart(['legs'], 'legs')).toBe('auto')
    expect(readParts({ part: 'chest', minutes: 30 })).toEqual(['chest'])
    expect(readParts(writeChoice(['chest', 'legs'], 30))).toEqual(['chest', 'legs'])
    expect(readParts(writeChoice('full', 30))).toBe('full')
  })
  it('自重は前回より1回多く、気が乗らない日は据え置き', () => {
    const sessions = [pushups('2026-12-20', 3, 10)]
    const find = (mood: 'normal' | 'low') =>
      recommend({ ...base, part: ['chest'], mood, sessions }).plan.exercises.find(
        (e) => e.exerciseId === 'pushup',
      )?.suggestedReps
    expect(find('normal')).toBe(11)
    expect(find('low')).toBe(10)
  })
  it('回復は3日で戻る', () => {
    const at = (d: string) =>
      groupStatuses([pushups(d, 8)], MAP, TODAY).find((s) => s.id === 'chest')!.recovery
    expect([at(TODAY), at('2026-12-24')]).toEqual([0, 100])
    expect(at('2026-12-26')).toBeLessThan(50)
  })
})

describe('ミッション', () => {
  const make = (sessions: WorkoutSession[], daily: DailyLog[] = []) =>
    createMissions({
      profile,
      goal: null,
      sessions,
      daily,
      days: days(sessions, daily),
      exerciseMap: MAP,
      today: TODAY,
    })
  it('毎日3つ。前日に追い込んだら回復の日になる', () => {
    expect(make([])).toHaveLength(3)
    expect(make([])[0].kind).toBe('group_sets')
    expect(make([pushups('2026-12-26', 12)])[0].kind).toBe('stretch')
  })
  it('歩数の目標は直近の平均から決まる', () => {
    expect(make([])[1].target).toBe(6000)
    expect(make([], [{ date: '2026-12-26', steps: 9000 }])[1].target).toBe(10000)
  })
  it('記録すると達成になり、全部そろうと追加の経験値', () => {
    const missions = [
      { kind: 'group_sets', group: 'chest', target: 3, done: false },
      { kind: 'steps', target: 5000, done: false },
    ] as const
    const day = days([pushups(TODAY)], [{ date: TODAY, steps: 5000 }]).get(TODAY)
    const checked = checkMissions([...missions], day, MAP)
    expect(checked.map((m) => m.done)).toEqual([true, true])
    expect(missionXp(checked)).toBe(30 * 2 + 50)
    expect(missionXp(checkMissions([...missions], undefined, MAP))).toBe(0)
  })
})
