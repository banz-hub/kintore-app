import type {
  ActivityKind,
  DailyLog,
  Exercise,
  MoodId,
  MuscleGroupId,
  MuscleId,
  PartSelection,
} from '../types'

/** 14部位を選びやすい6つにまとめる。ロードアウトの枠もこの6つ */
export const GROUPS: Array<{ id: MuscleGroupId; name: string; icon: string; muscles: MuscleId[] }> = [
  { id: 'chest', name: '胸', icon: '🛡️', muscles: ['chest'] },
  { id: 'back', name: '背中', icon: '🪽', muscles: ['lats', 'traps', 'lowerback'] },
  { id: 'shoulders', name: '肩', icon: '⛰️', muscles: ['shoulders'] },
  { id: 'arms', name: '腕', icon: '💪', muscles: ['biceps', 'triceps', 'forearms'] },
  { id: 'core', name: '腹・体幹', icon: '🧱', muscles: ['abs', 'obliques'] },
  { id: 'legs', name: '脚・お尻', icon: '🦵', muscles: ['quads', 'hamstrings', 'glutes', 'calves'] },
]

export const GROUP_IDS = GROUPS.map((g) => g.id)

export function groupOf(id: MuscleGroupId) {
  return GROUPS.find((g) => g.id === id)!
}

/** 保存してある選択を読む。1つしか選べなかった頃の記録もそのまま読める */
export function readParts(choice: DailyLog['choice']): PartSelection {
  if (!choice) return 'auto'
  if (choice.parts?.length) return choice.parts
  return choice.part === 'auto' || choice.part === 'full' ? choice.part : [choice.part]
}

export function writeChoice(parts: PartSelection, minutes: number): NonNullable<DailyLog['choice']> {
  return Array.isArray(parts) ? { part: parts[0] ?? 'auto', parts, minutes } : { part: parts, minutes }
}

/** 部位を押したとき。選んでいなければ足し、選んでいれば外す。全部外したら「おまかせ」に戻る */
export function togglePart(parts: PartSelection, id: MuscleGroupId): PartSelection {
  const current = Array.isArray(parts) ? parts : []
  const next = GROUP_IDS.filter((g) => (g === id ? !current.includes(g) : current.includes(g)))
  return next.length > 0 ? next : 'auto'
}

/** その種目の1セットが、部位にとって何セットぶんか。主働筋なら1、補助なら0.5 */
export function groupShare(ex: Exercise, id: MuscleGroupId): number {
  const { muscles } = groupOf(id)
  if (ex.primary.some((m) => muscles.includes(m))) return 1
  if (ex.secondary.some((m) => muscles.includes(m))) return 0.5
  return 0
}

export const MOODS: Array<{ id: MoodId; icon: string; label: string }> = [
  { id: 'great', icon: '🤩', label: '絶好調' },
  { id: 'normal', icon: '🙂', label: 'ふつう' },
  { id: 'tired', icon: '🥱', label: '疲れ気味' },
  { id: 'stressed', icon: '😤', label: 'イライラ' },
  { id: 'low', icon: '😔', label: 'だるい' },
]

/**
 * 筋トレ以外の運動。met は安静時の何倍のエネルギーを使うか。
 * stepsPerMin は歩数計にも数えられる運動の目安で、歩数と二重に数えないために使う。
 */
export const ACTIVITIES: Record<
  ActivityKind,
  { label: string; icon: string; met: number; stepsPerMin: number }
> = {
  walk: { label: 'ウォーキング', icon: '🚶', met: 3.5, stepsPerMin: 100 },
  run: { label: 'ランニング', icon: '🏃', met: 8, stepsPerMin: 160 },
  bike: { label: '自転車', icon: '🚴', met: 6, stepsPerMin: 0 },
  swim: { label: '水泳', icon: '🏊', met: 6, stepsPerMin: 0 },
  stretch: { label: 'ストレッチ', icon: '🧘', met: 2.3, stepsPerMin: 0 },
  sports: { label: 'スポーツ', icon: '⚽', met: 6, stepsPerMin: 0 },
  other: { label: 'その他', icon: '✨', met: 4, stepsPerMin: 0 },
}
