import { useMemo, useState } from 'react'
import { GROUPS } from '../data/groups'
import { lastPerformance } from '../lib/progression'
import { appendSets } from '../lib/quicklog'
import { useApp } from '../state/AppContext'

function Stepper({
  label,
  value,
  step,
  min,
  onChange,
}: {
  label: string
  value: number
  step: number
  min: number
  onChange: (v: number) => void
}) {
  return (
    <div className="stepper">
      <span className="stepper-label">{label}</span>
      <div className="stepper-row">
        <button type="button" aria-label={`${label}を減らす`} onClick={() => onChange(Math.max(min, value - step))}>
          −
        </button>
        <input
          type="number"
          inputMode="decimal"
          aria-label={label}
          min={min}
          value={value || ''}
          placeholder="0"
          onChange={(e) => onChange(Math.max(0, Number(e.target.value)))}
        />
        <button type="button" aria-label={`${label}を増やす`} onClick={() => onChange(value + step)}>
          ＋
        </button>
      </div>
    </div>
  )
}

/** 種目と回数だけをその場で記録する */
export default function QuickLog({ date, isToday }: { date: string; isToday: boolean }) {
  const { sessions, exercises, exerciseMap, profile, upsertSession } = useApp()

  // 最近やった順。よくやる種目を1タップで選べるようにする
  const recent = useMemo(() => {
    const ids: string[] = []
    for (const s of sessions)
      for (const e of s.exercises)
        if (exerciseMap[e.exerciseId] && !ids.includes(e.exerciseId)) ids.push(e.exerciseId)
    for (const id of ['pushup', 'bw_squat', 'crunch', 'plank'])
      if (exerciseMap[id] && !ids.includes(id)) ids.push(id)
    return ids.slice(0, 6)
  }, [sessions, exerciseMap])

  const [id, setId] = useState(recent[0] ?? exercises[0].id)
  const initial = defaultsFor(id)
  const [reps, setReps] = useState(initial.reps)
  const [weight, setWeight] = useState(initial.weight)
  const [sets, setSets] = useState(1)
  const [message, setMessage] = useState('')

  function defaultsFor(exerciseId: string) {
    const last = lastPerformance(sessions, exerciseId)
    const ex = exerciseMap[exerciseId]
    return {
      reps: last?.sets.at(-1)?.reps ?? (ex?.timed ? 30 : 10),
      weight: last?.sets.at(-1)?.weightKg ?? 0,
    }
  }

  function choose(next: string) {
    const d = defaultsFor(next)
    setId(next)
    setReps(d.reps)
    setWeight(d.weight)
    setSets(1)
    setMessage('')
  }

  const ex = exerciseMap[id]
  const unit = ex?.timed ? '秒' : '回'
  const hidden = new Set(profile?.hiddenExerciseIds ?? [])

  function save() {
    if (!ex || reps <= 0 || sets <= 0) return
    const list = Array.from({ length: Math.min(20, Math.round(sets)) }, () => ({
      weightKg: weight > 0 ? weight : null,
      reps: Math.round(reps),
      done: true,
    }))
    void upsertSession(appendSets(sessions, date, isToday, ex, list))
    setMessage(
      `${ex.name} ${weight > 0 ? `${weight}kg × ` : ''}${Math.round(reps)}${unit} × ${list.length}セットを記録しました`,
    )
  }

  return (
    <form
      className="quicklog"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <div className="preset-row">
        {recent.map((r) => (
          <button
            key={r}
            type="button"
            className={`chip-button${r === id ? ' is-on' : ''}`}
            aria-pressed={r === id}
            onClick={() => choose(r)}
          >
            {exerciseMap[r].name}
          </button>
        ))}
      </div>
      <label>
        種目
        <select value={id} onChange={(e) => choose(e.target.value)}>
          {GROUPS.map((g) => (
            <optgroup key={g.id} label={g.name}>
              {exercises
                .filter((e) => g.muscles.includes(e.primary[0]) && (!hidden.has(e.id) || e.id === id))
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="stepper-group">
        <Stepper label={ex?.timed ? '秒数' : '回数'} value={reps} step={ex?.timed ? 5 : 1} min={1} onChange={setReps} />
        <Stepper label="セット" value={sets} step={1} min={1} onChange={setSets} />
        <Stepper label="重さ (kg)" value={weight} step={2.5} min={0} onChange={setWeight} />
      </div>
      <p className="muted">自重の種目は、重さを0のままにしてください。</p>
      <div className="form-actions">
        <button type="submit" className="primary" disabled={reps <= 0 || sets <= 0}>
          記録する
        </button>
        <span className="saved-note" role="status">
          {message}
        </span>
      </div>
    </form>
  )
}
