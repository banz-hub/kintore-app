import { useEffect, useReducer } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { loadReminder, scheduleWhileOpen, showReminderNow } from './lib/reminders'
import GameWatcher from './components/GameWatcher'
import AchievementsPage from './pages/AchievementsPage'
import CalendarPage from './pages/CalendarPage'
import ExercisesPage from './pages/ExercisesPage'
import GoalPage from './pages/GoalPage'
import GrowthPage from './pages/GrowthPage'
import HistoryPage from './pages/HistoryPage'
import HomePage from './pages/HomePage'
import LoadoutPage from './pages/LoadoutPage'
import ProfilePage from './pages/ProfilePage'
import StatsPage from './pages/StatsPage'
import StepsPage from './pages/StepsPage'
import WorkoutPage from './pages/WorkoutPage'
import { useApp } from './state/AppContext'

const NAV = [
  { to: '/', label: 'ホーム', icon: '🏠', match: ['/'] },
  { to: '/workout', label: 'メニュー', icon: '🏋️', match: ['/workout'] },
  { to: '/calendar', label: '記録', icon: '📅', match: ['/calendar', '/history'] },
  {
    to: '/loadout',
    label: '成長',
    icon: '📈',
    match: ['/loadout', '/growth', '/stats', '/achievements'],
  },
  { to: '/profile', label: '設定', icon: '⚙️', match: ['/profile', '/exercises', '/goal', '/steps'] },
]

/** PCの左メニュー。下タブでは2段階だった画面へ直接行けるようにする */
const SIDE_NAV = [
  {
    title: '今日',
    items: [
      { to: '/', label: 'ホーム', icon: '🏠' },
      { to: '/workout', label: 'メニュー', icon: '🏋️' },
    ],
  },
  {
    title: '記録',
    items: [
      { to: '/calendar', label: 'カレンダー', icon: '📅' },
      { to: '/history', label: '履歴', icon: '📖' },
    ],
  },
  {
    title: '成長',
    items: [
      { to: '/loadout', label: 'ロードアウト', icon: '🛡️' },
      { to: '/growth', label: 'グラフ', icon: '📈' },
      { to: '/stats', label: '統計', icon: '📊' },
      { to: '/achievements', label: '実績', icon: '🏅' },
    ],
  },
  {
    title: '設定',
    items: [
      { to: '/profile', label: 'プロフィール', icon: '⚙️' },
      { to: '/goal', label: '目標', icon: '🎯' },
      { to: '/exercises', label: '種目の管理', icon: '📝' },
      { to: '/steps', label: '歩数の取り込み', icon: '👟' },
    ],
  },
]

export default function App() {
  const { ready } = useApp()
  const { pathname } = useLocation()

  // 開いたまま日付をまたぐと「今日」が古いままになるので、戻ってきたときに描き直す
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // アプリを開いている間は、予定時刻ちょうどに通知を出す
  useEffect(() => scheduleWhileOpen(loadReminder(), () => void showReminderNow()), [])

  return (
    <div className="app">
      <header className="app-header">
        <span className="app-title">筋トレログ</span>
      </header>

      <nav className="side-nav" aria-label="メニュー">
        <span className="app-title">筋トレログ</span>
        {SIDE_NAV.map((group) => (
          <div key={group.title} className="side-group">
            <span className="side-title">{group.title}</span>
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end
                className={({ isActive }) => `side-item${isActive ? ' is-active' : ''}`}
              >
                <span aria-hidden>{item.icon}</span>
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <main className="app-main">
        {!ready ? (
          <div className="page">
            <p className="muted">読み込み中…</p>
          </div>
        ) : (
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/goal" element={<GoalPage />} />
            <Route path="/workout" element={<WorkoutPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/loadout" element={<LoadoutPage />} />
            <Route path="/growth" element={<GrowthPage />} />
            <Route path="/steps" element={<StepsPage />} />
            <Route path="/stats" element={<StatsPage />} />
            <Route path="/achievements" element={<AchievementsPage />} />
            <Route path="/exercises" element={<ExercisesPage />} />
            <Route path="*" element={<HomePage />} />
          </Routes>
        )}
      </main>

      {ready && <GameWatcher />}

      <nav className="app-nav">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={`nav-item${item.match.includes(pathname) ? ' is-active' : ''}`}
          >
            <span className="nav-icon" aria-hidden>
              {item.icon}
            </span>
            <span className="nav-label">{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
