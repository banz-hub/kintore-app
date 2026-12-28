import type { Exercise, LoggedSet, WorkoutSession } from '../types'

/**
 * メニューを組まずに記録したぶんを、その日の記録に足す。
 * 記録中のトレーニングがあればそこへ、無ければ「すぐ記録」用の記録へまとめる。
 */
export function appendSets(
  sessions: WorkoutSession[],
  date: string,
  isToday: boolean,
  exercise: Exercise,
  sets: LoggedSet[],
  now = new Date(),
): WorkoutSession {
  const sameDay = sessions.filter((s) => s.date === date)
  const target =
    sameDay.find((s) => !s.finishedAt) ?? sameDay.find((s) => s.finishedAt && !s.planId)
  if (!target) {
    const at = isToday ? now.toISOString() : new Date(`${date}T12:00:00`).toISOString()
    return {
      id: `qs_${now.getTime()}`,
      date,
      startedAt: at,
      finishedAt: at,
      targetMuscles: exercise.primary,
      exercises: [{ exerciseId: exercise.id, sets }],
      cardioMinutes: 0,
      note: '',
    }
  }
  const known = target.exercises.some((e) => e.exerciseId === exercise.id)
  return {
    ...target,
    targetMuscles: [...new Set([...target.targetMuscles, ...exercise.primary])],
    exercises: known
      ? target.exercises.map((e) =>
          e.exerciseId === exercise.id ? { ...e, sets: [...e.sets, ...sets] } : e,
        )
      : [...target.exercises, { exerciseId: exercise.id, sets }],
  }
}
