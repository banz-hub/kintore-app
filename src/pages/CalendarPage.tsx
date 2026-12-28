import { useRef, useState } from 'react'
import { ActivityInput, StepsInput, WeightInput } from '../components/DayInputs'
import EnergyBreakdown from '../components/EnergyBreakdown'
import QuickLog from '../components/QuickLog'
import SectionTabs from '../components/SectionTabs'
import { exerciseNameFrom } from '../data/exercises'
import { ACTIVITIES, MOODS } from '../data/groups'
import { WEEKDAY_LABELS } from '../lib/achievements'
import { shortDateLabel, toDateKey } from '../lib/calc'
import { STAGES, type DaySummary, type Stage } from '../lib/daily'
import { dayXp } from '../lib/game'
import { missionLabel } from '../lib/missions'
import { useApp } from '../state/AppContext'
import { useRecords } from '../state/useRecords'

/** 月曜はじまりで、その月のマスを作る。月の外は null */
function monthCells(year: number, month: number): Array<string | null> {
  const first = new Date(year, month, 1)
  const lead = (first.getDay() + 6) % 7
  const count = new Date(year, month + 1, 0).getDate()
  return [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: count }, (_, i) => toDateKey(new Date(year, month, i + 1))),
  ]
}

export default function CalendarPage() {
  const { today, days, records } = useRecords()
  const [selected, setSelected] = useState(today)
  const [ym, setYm] = useState(() => {
    const [y, m] = today.split('-').map(Number)
    return { y, m: m - 1 }
  })
  const [editing, setEditing] = useState(false)
  const { profile } = useApp()
  const detailRef = useRef<HTMLElement>(null)

  function move(delta: number) {
    const d = new Date(ym.y, ym.m + delta, 1)
    setYm({ y: d.getFullYear(), m: d.getMonth() })
  }

  const cells = monthCells(ym.y, ym.m)
  const counts = [1, 2, 3].map(
    (s) => cells.filter((c) => c && c <= today && days.get(c)?.stage === s).length,
  )
  const atCurrentMonth = today.startsWith(`${ym.y}-${String(ym.m + 1).padStart(2, '0')}`)
  const day = days.get(selected)

  return (
    <div className="page">
      <h1>
        <span className="only-narrow">記録</span>
        <span className="only-wide">カレンダー</span>
      </h1>
      <SectionTabs group="log" />

      <div className="cols cols-calendar">
      <section className="card">
        <div className="month-head">
          <button type="button" aria-label="前の月" onClick={() => move(-1)}>
            ‹
          </button>
          <h2>
            {ym.y}年{ym.m + 1}月
          </h2>
          <button type="button" aria-label="次の月" disabled={atCurrentMonth} onClick={() => move(1)}>
            ›
          </button>
        </div>
        <div className="month">
          {WEEKDAY_LABELS.map((w) => (
            <span key={w} className="calendar-head" aria-hidden>
              {w}
            </span>
          ))}
          {cells.map((c, i) => {
            if (!c) return <span key={`e${i}`} />
            const d = days.get(c)
            const stage = d?.stage ?? 0
            return (
              <button
                key={c}
                type="button"
                className={`month-day${c === today ? ' is-today' : ''}${c === selected ? ' is-selected' : ''}`}
                disabled={c > today}
                aria-pressed={c === selected}
                aria-label={`${shortDateLabel(c)} ${STAGES[stage].label}`}
                onClick={() => {
                  setSelected(c)
                  setEditing(false)
                  // スマホでは詳細がカレンダーの下に隠れるので、見える所まで動かす
                  if (!window.matchMedia('(min-width: 960px)').matches)
                    detailRef.current?.scrollIntoView({ block: 'start' })
                }}
              >
                <span className="month-num">{Number(c.slice(8))}</span>
                <span className="month-icon">{STAGES[stage].icon}</span>
                {/* 幅のあるPCだけで見せる */}
                <span className="month-sum">
                  {d && d.sets > 0 && <span>{d.sets}セット</span>}
                  {d?.steps != null && <span>{d.steps.toLocaleString()}歩</span>}
                </span>
              </button>
            )
          })}
        </div>
        <ul className="stage-legend">
          {([1, 2, 3] as Stage[]).map((s) => (
            <li key={s}>
              {STAGES[s].icon} {STAGES[s].label}（{STAGES[s].min}pt〜） <strong>{counts[s - 1]}日</strong>
            </li>
          ))}
        </ul>
        <p className="muted">ポイントは、筋トレ1セット=4、運動1分=1、300歩=1 で数えます。</p>
      </section>

      <section className="card day-detail" ref={detailRef} aria-live="polite">
        <div className="session-head">
          <h2>
            {shortDateLabel(selected)} {STAGES[day?.stage ?? 0].icon} {STAGES[day?.stage ?? 0].label}
          </h2>
          <button type="button" onClick={() => setEditing((v) => !v)}>
            {editing ? '閉じる' : '追加・修正'}
          </button>
        </div>
        {day ? <DayDetail day={day} xp={dayXp(day, records)} prs={records.get(selected) ?? []} /> : (
          <p className="muted">この日の記録はありません。</p>
        )}
        {editing && (
          // 日付を変えたら入力途中の値を持ち越さない
          <div key={selected} className="edit-area">
            <h3>筋トレを足す</h3>
            <QuickLog date={selected} isToday={selected === today} />
            <StepsInput date={selected} today={today} />
            <ActivityInput date={selected} />
            {profile && <WeightInput date={selected} placeholder={profile.weightKg} />}
            <p className="muted">筋トレのセットを直す・消すのは「履歴」からできます。</p>
          </div>
        )}
      </section>
      </div>
    </div>
  )
}

function DayDetail({ day, xp, prs }: { day: DaySummary; xp: number; prs: string[] }) {
  const { exerciseMap } = useApp()
  const mood = MOODS.find((m) => m.id === day.log?.mood)
  const activities = day.log?.activities ?? []
  const missions = day.log?.missions ?? []
  const cardio = day.sessions.reduce((a, s) => a + s.cardioMinutes, 0)

  return (
    <>
      <div className="stat-row">
        <Stat label="ポイント" value={day.points} sub={`+${xp} XP`} />
        <Stat label="セット" value={day.sets} />
        <Stat label="歩数" value={day.steps?.toLocaleString() ?? '—'} />
        <Stat label="体重" value={day.weightKg ?? '—'} sub={day.weightKg != null ? 'kg' : undefined} />
      </div>
      {mood && (
        <p>
          気分: {mood.icon} {mood.label}
        </p>
      )}

      <h3>やったこと</h3>
      {day.sets === 0 && activities.length === 0 && cardio === 0 && (
        <p className="muted">運動の記録はありません。</p>
      )}
      <ul className="session-exercises">
        {day.sessions.flatMap((s) =>
          s.exercises
            .filter((e) => e.sets.some((x) => x.done))
            .map((e) => (
              <li key={s.id + e.exerciseId}>
                <span className="ex-name">
                  {exerciseNameFrom(exerciseMap, e.exerciseId)}
                  {prs.includes(e.exerciseId) && ' 🏆'}
                </span>
                <span className="ex-sets">
                  {e.sets
                    .filter((x) => x.done)
                    .map(
                      (x) =>
                        `${x.weightKg != null ? `${x.weightKg}kg×` : ''}${x.reps}${exerciseMap[e.exerciseId]?.timed ? '秒' : '回'}`,
                    )
                    .join(' / ')}
                </span>
              </li>
            )),
        )}
        {cardio > 0 && (
          <li>
            <span className="ex-name">有酸素運動</span>
            <span className="ex-sets">{cardio}分</span>
          </li>
        )}
        {activities.map((a) => (
          <li key={a.id}>
            <span className="ex-name">
              {ACTIVITIES[a.kind].icon} {ACTIVITIES[a.kind].label}
            </span>
            <span className="ex-sets">{a.minutes}分</span>
          </li>
        ))}
      </ul>
      {day.sessions
        .filter((s) => s.note)
        .map((s) => (
          <p key={s.id} className="session-note">
            {s.note}
          </p>
        ))}

      {missions.length > 0 && (
        <>
          <h3>ミッション</h3>
          <ul className="plain-list">
            {missions.map((m) => (
              <li key={m.kind} className={m.done ? '' : 'muted'}>
                {m.done ? '✓' : '−'} {missionLabel(m)}
                <span className="sr-only">{m.done ? '（達成）' : '（未達成）'}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {day.energy && (
        <>
          <h3>消費カロリー</h3>
          <EnergyBreakdown energy={day.energy} />
        </>
      )}
    </>
  )
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  )
}
