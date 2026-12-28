import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import BadgeCard from '../components/BadgeCard'
import { ActivityInput, StepsInput, WeightInput } from '../components/DayInputs'
import EnergyBreakdown from '../components/EnergyBreakdown'
import MissionList from '../components/MissionList'
import RunCard from '../components/RunCard'
import QuickLog from '../components/QuickLog'
import {
  computeStats,
  evaluateBadges,
  loadSeenBadges,
  nextBadges,
  saveSeenBadges,
  type BadgeProgress,
} from '../lib/achievements'
import { parseDateKey, shiftDateKey } from '../lib/calc'
import { STAGES, toNextStage } from '../lib/daily'
import { isMissedToday, loadReminder } from '../lib/reminders'
import { useApp } from '../state/AppContext'
import { useRecords } from '../state/useRecords'

export default function HomePage() {
  const { profile, sessions } = useApp()
  const { today, days, level, streak } = useRecords()
  const [missedDismissed, setMissedDismissed] = useState(false)

  const stats = useMemo(
    () => computeStats(sessions, profile, parseDateKey(today)),
    [sessions, profile, today],
  )
  const badges = useMemo(() => evaluateBadges(stats), [stats])
  const [newBadges, setNewBadges] = useState<BadgeProgress[]>([])

  // 前回の訪問以降に新しく獲得したバッジを知らせる
  useEffect(() => {
    const unlockedIds = badges.filter((b) => b.unlocked).map((b) => b.badge.id)
    const seen = loadSeenBadges()
    if (seen === null) {
      // 初回起動やバックアップ復元直後は、既存ぶんをまとめて通知しない
      saveSeenBadges(unlockedIds)
      return
    }
    const fresh = unlockedIds.filter((id) => !seen.includes(id))
    if (fresh.length === 0) return
    setNewBadges(badges.filter((b) => fresh.includes(b.badge.id)))
    saveSeenBadges(unlockedIds)
  }, [badges])

  if (!profile) {
    return (
      <div className="page">
        <h1>ようこそ</h1>
        <p>
          身長・体重などを登録すると、消費カロリーを計算し、気分と時間に合わせた筋トレメニューを提案します。
        </p>
        <Link className="button primary" to="/profile">
          はじめる
        </Link>
      </div>
    )
  }

  const day = days.get(today)!
  const next = toNextStage(day.points)
  const missions = day.log?.missions ?? []
  const active = sessions.find((s) => s.date === today && !s.finishedAt)
  const missedReminder = !missedDismissed && isMissedToday(loadReminder(), day.sets > 0)
  const upcoming = nextBadges(badges, 2)
  const week = Array.from({ length: 7 }, (_, i) => shiftDateKey(today, i - 6))

  return (
    <div className="page">
      <h1 className="sr-only">ホーム</h1>

      <section className="card player">
        <div className="player-head">
          <div className="player-level">
            <span className="player-lv">Lv</span>
            <span className="player-num">{level.level}</span>
          </div>
          <div className="player-main">
            <span className="player-title">{level.title}</span>
            <span className="week-bar" aria-hidden>
              <span className="week-bar-fill" style={{ width: `${(level.into / level.need) * 100}%` }} />
            </span>
            <span className="muted">
              次のレベルまで {(level.need - level.into).toLocaleString()} XP
            </span>
          </div>
          <div className="player-streak">
            <span className="player-num">{streak.current}</span>
            <span className="muted">日継続</span>
          </div>
        </div>

        <ol className="week-strip">
          {week.map((d) => {
            const stage = days.get(d)?.stage ?? 0
            return (
              <li key={d} className={d === today ? 'is-today' : ''}>
                <span className="week-strip-icon" aria-hidden>
                  {STAGES[stage].icon || '・'}
                </span>
                <span className="muted">
                  {'日月火水木金土'[parseDateKey(d).getDay()]}
                  <span className="sr-only">曜日 {STAGES[stage].label}</span>
                </span>
              </li>
            )
          })}
        </ol>

        <p className="stage-note">
          {next
            ? `今日は${day.points}ポイント。あと${next.remaining}で ${STAGES[next.next].icon}${STAGES[next.next].label}`
            : `今日は${day.points}ポイント。${STAGES[3].icon}${STAGES[3].label}`}
        </p>
        <p className="muted">
          {streak.atRisk && day.stage === 0
            ? '昨日はお休みでした。今日なにか動けば継続がつながります。'
            : '1日の休みでは継続は途切れません。最長は' + streak.longest + '日です。'}
        </p>
      </section>

      {newBadges.length > 0 && (
        <section className="card celebrate">
          <h2>🎉 新しいバッジを獲得しました</h2>
          <ul className="badge-grid">
            {newBadges.map((b) => (
              <BadgeCard key={b.badge.id} progress={b} isNew />
            ))}
          </ul>
          <div className="form-actions">
            <button type="button" onClick={() => setNewBadges([])}>
              閉じる
            </button>
          </div>
        </section>
      )}

      {missedReminder && (
        <section className="card celebrate">
          <h2>⏰ 今日のトレーニングがまだです</h2>
          <p>設定した時刻を過ぎています。1セットだけでも始めると、案外そのまま続きます。</p>
          <div className="form-actions">
            <button type="button" onClick={() => setMissedDismissed(true)}>
              今日は休む
            </button>
          </div>
        </section>
      )}

      <div className="cols cols-home">
      <div className="col">
      {missions.length > 0 && (
        <section className="card">
          <h2>
            今日のミッション{' '}
            <span className="muted">
              {missions.filter((m) => m.done).length} / {missions.length}
            </span>
          </h2>
          <MissionList missions={missions} day={day} />
        </section>
      )}

      <section className="card">
        <h2>今日のメニュー</h2>
        <p>
          {active
            ? '記録中のトレーニングがあります。'
            : '気分・部位・時間を選ぶと、これまでの記録と目標からメニューを組みます。'}
        </p>
        <div className="form-actions">
          <Link className="button primary" to="/workout">
            {active ? '記録を再開する' : 'メニューを決める'}
          </Link>
        </div>
      </section>

      <section className="card home-quicklog">
        <h2>すぐ記録</h2>
        <QuickLog date={today} isToday />
      </section>

      </div>
      <div className="col">
      <RunCard />

      <section className="card home-body">
        <h2>体の記録</h2>
        <StepsInput date={today} today={today} />
        <ActivityInput date={today} />
        <WeightInput date={today} placeholder={profile.weightKg} />
      </section>

      {day.energy && (
        <section className="card">
          <h2>今日の消費カロリー（見込み）</h2>
          <EnergyBreakdown energy={day.energy} />
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="card">
          <h2>もうすぐ取れるバッジ</h2>
          <ul className="badge-grid">
            {upcoming.map((b) => (
              <BadgeCard key={b.badge.id} progress={b} />
            ))}
          </ul>
          <div className="form-actions">
            <Link className="button" to="/achievements">
              すべての実績を見る
            </Link>
          </div>
        </section>
      )}
      </div>
      </div>
    </div>
  )
}
