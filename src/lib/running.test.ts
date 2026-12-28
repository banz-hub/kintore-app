import { describe, expect, it } from 'vitest'
import { BUILTIN_EXERCISE_MAP as MAP } from '../data/exercises'
import type { DailyLog, Goal, MoodId, Profile, WorkoutSession } from '../types'
import { shiftDateKey } from './calc'
import { summarizeDays } from './daily'
import { runAdvice } from './running'

const TODAY = '2026-12-28'
const profile: Profile = {
  heightCm: 170, weightKg: 60, sex: 'male', age: 20, activityLevel: 'light', experience: 'beginner',
  dailyMinutes: 30, daysPerWeek: 3, equipment: [], updatedAt: '',
}
const run = (ago: number, minutes = 20): DailyLog => ({
  date: shiftDateKey(TODAY, -ago),
  activities: [{ id: `r${ago}`, kind: 'run', minutes }],
})
const squats = (ago: number, sets: number): WorkoutSession => ({
  id: `s${ago}`, date: shiftDateKey(TODAY, -ago), startedAt: '', finishedAt: 'x', targetMuscles: [],
  exercises: [{ exerciseId: 'bw_squat', sets: Array.from({ length: sets }, () => ({ weightKg: null, reps: 10, done: true })) }],
  cardioMinutes: 0, note: '',
})
function advise(o: {
  daily?: DailyLog[]; sessions?: WorkoutSession[]; mood?: MoodId; at?: string
  goal?: Goal['type']; level?: Profile['experience']
} = {}) {
  const p = { ...profile, experience: o.level ?? 'beginner' }
  const sessions = o.sessions ?? []
  return runAdvice({
    profile: p,
    goal: o.goal ? { type: o.goal, targetMuscles: [], updatedAt: '' } : null,
    sessions,
    days: summarizeDays({ profile: p, sessions, daily: o.daily ?? [], weights: [], exerciseMap: MAP }, [TODAY]),
    exerciseMap: MAP, today: TODAY, mood: o.mood ?? 'normal', now: new Date(o.at ?? '2026-12-28T12:00:00'),
  })
}

describe('走るタイミング', () => {
  it('記録が無い初心者には、短い時間をすすめる', () => {
    expect(advise()).toMatchObject({ verdict: 'go', minutes: 15, weekRuns: 0 })
  })
  it('脚を追い込んだ直後は休み、上半身だけなら走ってよい', () => {
    expect(advise({ sessions: [squats(0, 8)] }).verdict).toBe('rest')
    expect(advise({ sessions: [squats(1, 5)] }).verdict).toBe('easy')
    const push = { ...squats(0, 6), exercises: [{ ...squats(0, 6).exercises[0], exerciseId: 'pushup' }] }
    expect(advise({ sessions: [push] }).verdict).toBe('go')
  })
  it('昨日走っていたら、初心者は休み、慣れた人は軽め', () => {
    expect(advise({ daily: [run(1)] }).verdict).toBe('rest')
    expect(advise({ daily: [run(1)], level: 'intermediate' }).verdict).toBe('easy')
  })
  it('週の回数は目標で変わる', () => {
    const daily = [run(5), run(3)]
    expect(advise({ daily }).verdict).toBe('rest')
    expect(advise({ daily, goal: 'fatloss' }).verdict).toBe('go')
  })
  it('気分で強さが変わる', () => {
    expect(advise({ mood: 'low' }).verdict).toBe('rest')
    expect(advise({ mood: 'tired' }).verdict).toBe('easy')
  })
  it('今日走ったら完了になる。短すぎるものは数えない', () => {
    expect(advise({ daily: [run(0)] })).toMatchObject({ verdict: 'done', minutes: null, weekRuns: 1 })
    expect(advise({ daily: [run(0, 5)] }).verdict).toBe('go')
  })
  it('時刻と季節で時間帯が変わる', () => {
    expect(advise().when).toContain('今が')
    expect(advise({ at: '2026-12-28T07:00:00' }).when).toContain('10〜16時')
    expect(advise({ at: '2026-12-28T18:00:00' }).when).toContain('21時まで')
    expect(advise({ at: '2026-08-01T12:00:00' }).when).toContain('18〜21時')
    expect(advise({ at: '2026-12-28T22:00:00' }).verdict).toBe('late')
    expect(advise({ at: '2026-12-29T01:00:00' }).verdict).toBe('late')
  })
  it('時間は直近の平均から1割まで、60分を超えない', () => {
    expect(advise({ daily: [run(4, 30)] }).minutes).toBe(33)
    expect(advise({ daily: [run(4, 90)] }).minutes).toBe(60)
  })
  it('7日の見通しは週の回数を超えず、続けて走らせない', () => {
    for (const goal of ['strength', 'hypertrophy', 'fatloss', 'endurance'] as const)
      for (const daily of [[], [run(0)], [run(1)], [run(2), run(4)]]) {
        const a = advise({ goal, daily })
        expect(a.week).toHaveLength(7)
        expect(a.week.filter((d) => d.run).length).toBeLessThanOrEqual(a.weekTarget)
        a.week.slice(1).forEach((d, i) => expect(d.run && a.week[i].run).toBe(false))
        if (a.verdict === 'rest') expect(a.week[0].run).toBe(false)
      }
  })
})
