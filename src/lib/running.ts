/**
 * 走ったほうがよい日と時間帯を決める。
 *
 * 日: 脚の回復・前に走った日からの間隔・この7日の回数・気分
 * 時間帯: 季節と今の時刻。天気は見ていない（位置情報を外に送らないため）
 *
 * 数値はどれも一般的な目安で、個人の体力を測ったものではない。
 */

import type { ExerciseMap } from '../data/exercises'
import type { ExperienceLevel, Goal, GoalType, MoodId, Profile, WorkoutSession } from '../types'
import { clamp, cutoffOf, maxHeartRate, parseDateKey, shiftDateKey, shortDateLabel } from './calc'
import type { DaySummary } from './daily'
import { groupStatuses } from './recommend'

/** これより短いものは「走った日」に数えない */
const MIN_RUN_MINUTES = 10
/** この時刻を過ぎたら、眠りに響くので翌日にまわす */
const LATE_HOUR = 21

const WEEKLY_RUNS: Record<GoalType, number> = { hypertrophy: 2, strength: 1, fatloss: 3, endurance: 3 }
const FIRST_MINUTES: Record<ExperienceLevel, number> = { beginner: 15, intermediate: 25, advanced: 35 }

export type RunVerdict = 'go' | 'easy' | 'rest' | 'late' | 'done'

export interface RunAdvice {
  verdict: RunVerdict
  headline: string
  /** 走るときの時間 (分)。休む日は null */
  minutes: number | null
  heartRate: [number, number] | null
  /** いつ走るとよいか。休む日は null */
  when: string | null
  reasons: string[]
  weekRuns: number
  weekTarget: number
  /** 今日から7日ぶんの見通し */
  week: Array<{ date: string; run: boolean }>
}

/** その日に走った時間。メニューの有酸素も脚への負担は同じなので含める */
export function runMinutes(day: DaySummary | undefined): number {
  if (!day) return 0
  return (
    (day.log?.activities ?? []).filter((a) => a.kind === 'run').reduce((a, x) => a + x.minutes, 0) +
    day.sessions.reduce((a, s) => a + s.cardioMinutes, 0)
  )
}

/** 季節ごとの走りやすい時間帯 [開始, 終了) */
function windowsOf(month: number): { list: Array<[number, number]>; reason: string } {
  if (month >= 6 && month <= 9)
    return { list: [[5, 8], [18, 21]], reason: '暑い時期なので、日中を避けて涼しい時間にします。' }
  if (month === 12 || month <= 2)
    return { list: [[10, 16]], reason: '寒い時期なので、体が温まりやすい日中が向いています。' }
  return { list: [[7, 10], [16, 20]], reason: '暑すぎず明るさもある、朝か夕方が向いています。' }
}

function timing(now: Date): { when: string; reason: string } {
  const { list, reason } = windowsOf(now.getMonth() + 1)
  const h = now.getHours()
  const label = ([a, b]: [number, number]) => `${a}〜${b}時`
  if (list.some(([a, b]) => h >= a && h < b)) return { when: '今がちょうどよい時間帯です', reason }
  const next = list.find(([a]) => h < a)
  if (next) return { when: `今日の${label(next)}ごろ`, reason }
  return {
    when: `今日走るなら${LATE_HOUR}時までに`,
    reason: `走りやすい時間帯（${list.map(label).join('か')}）は過ぎました。暗いので明るい道を選んでください。`,
  }
}

interface Input {
  profile: Profile
  goal: Goal | null
  sessions: WorkoutSession[]
  days: Map<string, DaySummary>
  exerciseMap: ExerciseMap
  today: string
  mood: MoodId
  now: Date
}

export function runAdvice(input: Input): RunAdvice {
  const { profile, goal, sessions, days, exerciseMap, today, mood, now } = input
  const target = WEEKLY_RUNS[goal?.type ?? 'hypertrophy']
  const ran = [...days.values()]
    .filter((d) => d.date <= today && runMinutes(d) >= MIN_RUN_MINUTES)
    .map((d) => d.date)
    .sort()
  const doneToday = ran.at(-1) === today

  const sinceLast = (date: string, runs: string[]) => {
    const last = runs.at(-1)
    return last ? Math.round((parseDateKey(date).getTime() - parseDateKey(last).getTime()) / 86400000) : null
  }
  const inWeek = (date: string, runs: string[]) => runs.filter((d) => d > shiftDateKey(date, -7)).length
  const legsOn = (date: string) =>
    groupStatuses(sessions, exerciseMap, date).find((s) => s.id === 'legs')!.recovery

  const since = sinceLast(today, ran)
  const legs = legsOn(today)
  const weekRuns = inWeek(today, ran)
  const beginner = profile.experience === 'beginner'

  let verdict: RunVerdict
  const reasons: string[] = []
  if (doneToday) {
    verdict = 'done'
    reasons.push(`今日は${runMinutes(days.get(today))}分走りました。`)
  } else if (weekRuns >= target) {
    verdict = 'rest'
    reasons.push(`この7日で${weekRuns}回走っていて、目標に合う回数（週${target}回）に届いています。`)
  } else if (legs < 40) {
    verdict = 'rest'
    reasons.push(`脚の回復が${legs}%の見込みです。走るより休ませるほうが、筋トレの効果が残ります。`)
  } else if (mood === 'low') {
    verdict = 'rest'
    reasons.push('だるい日です。動きたければ、10分の散歩で十分です。')
  } else if (since === 1 && beginner) {
    verdict = 'rest'
    reasons.push('昨日走りました。慣れるまでは1日空けると、ひざやすねを痛めにくくなります。')
  } else {
    const easy: string[] = []
    if (since === 1) easy.push('昨日も走ったので、軽めにします。')
    if (legs < 70) easy.push(`脚の回復が${legs}%の見込みなので、軽めにします。`)
    if (mood === 'tired') easy.push('疲れ気味なので、短くゆっくりにします。')
    verdict = easy.length > 0 ? 'easy' : 'go'
    reasons.push(...easy)
    if (easy.length === 0) reasons.push(`脚の回復は${legs}%の見込みで、走っても大丈夫そうです。`)
    reasons.push(
      since == null
        ? 'まだ走った記録がないので、短い時間から始めます。'
        : `前に走ったのは${since}日前。この7日で${weekRuns}回（目安は週${target}回）です。`,
    )
  }

  // 深夜0時を過ぎても区切り時刻までは「今日」なので、その間も遅い時間として扱う
  const hour = now.getHours()
  if ((verdict === 'go' || verdict === 'easy') && (hour >= LATE_HOUR || hour < cutoffOf(profile))) {
    verdict = 'late'
    reasons.unshift('寝る前に走ると眠りに響きやすいので、今日はここまでにします。')
  }
  const running = verdict === 'go' || verdict === 'easy'

  // このとおり走ったとして、先の日を順に決める。間隔はなるべく均等にする
  const gap = Math.max(2, Math.ceil(7 / target) - 1)
  const plan = [...ran]
  const week = [{ date: today, run: running || doneToday }]
  if (running) plan.push(today)
  for (let i = 1; i <= 6; i++) {
    const date = shiftDateKey(today, i)
    const run =
      inWeek(date, plan) < target && (sinceLast(date, plan) ?? 99) >= gap && legsOn(date) >= 70
    if (run) plan.push(date)
    week.push({ date, run })
  }
  const next = week.find((d) => d.date > today && d.run)?.date
  const nextText = next ? `次は${shortDateLabel(next)}ごろがよさそうです` : '次は来週にしましょう'

  let minutes: number | null = null
  let heartRate: [number, number] | null = null
  let when: string | null = null
  if (running) {
    const recent = ran.filter((d) => d > shiftDateKey(today, -28)).slice(-3)
    const avg = recent.reduce((a, d) => a + runMinutes(days.get(d)), 0) / recent.length
    // 続いている人は、直近の平均から1割まで伸ばす
    const base = recent.length > 0 ? avg * 1.1 : FIRST_MINUTES[profile.experience]
    minutes = Math.round(clamp(base * (verdict === 'easy' ? 0.7 : 1), MIN_RUN_MINUTES, 60))
    const max = maxHeartRate(profile.age)
    const [lo, hi] = verdict === 'easy' ? [0.55, 0.65] : goal?.type === 'endurance' ? [0.7, 0.8] : [0.6, 0.7]
    heartRate = [Math.round(max * lo), Math.round(max * hi)]
    const t = timing(now)
    when = t.when
    reasons.push(t.reason)
  }

  const headline = {
    go: '今日は走るのに向いています',
    easy: '走るなら軽めにしましょう',
    rest: `今日は走らずに休みましょう。${nextText}`,
    late: `今日はもう遅い時間です。${nextText}`,
    done: `今日はもう走りました。${nextText}`,
  }[verdict]

  return { verdict, headline, minutes, heartRate, when, reasons, weekRuns, weekTarget: target, week }
}
