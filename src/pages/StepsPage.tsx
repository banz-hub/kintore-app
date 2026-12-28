import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { StepsInput } from '../components/DayInputs'
import { appToday, cutoffOf } from '../lib/calc'
import { parseSteps } from '../lib/daily'
import { useApp } from '../state/AppContext'

/**
 * 歩数の取り込み。ブラウザのアプリはヘルスケアの歩数を直接読めないので、
 * iPhone のショートカットに読んでもらい、コピー経由か URL (#/steps?v=8234) で受け取る。
 */
export default function StepsPage() {
  const { profile, updateDaily } = useApp()
  const today = appToday(cutoffOf(profile))
  const [params, setParams] = useSearchParams()
  const [received, setReceived] = useState('')
  const value = params.get('v')

  useEffect(() => {
    if (value == null) return
    const found = parseSteps(value, today)
    for (const f of found) updateDaily(f.date, { steps: f.steps })
    setReceived(
      found.length > 0
        ? found.map((f) => `${f.date}: ${f.steps.toLocaleString()}歩を記録しました`).join('、')
        : '受け取った内容から歩数を読み取れませんでした',
    )
    // 読み込み直したときに同じ値で上書きしない
    setParams({}, { replace: true })
  }, [value, today, updateDaily, setParams])

  return (
    <div className="page">
      <h1>歩数の取り込み</h1>
      {received && <p className="saved-note">{received}</p>}

      <div className="cols cols-menu">
      <section className="card">
        <StepsInput date={today} today={today} />
      </section>

      <div className="col">
      <section className="card">
        <h2>iPhoneで自動コピーする</h2>
        <p>
          このアプリはヘルスケアの歩数を直接は読めません。代わりに「ショートカット」アプリが歩数をコピーし、ここで「貼り付け」を押すと記録されます。
        </p>
        <ol className="steps-guide">
          <li>「ショートカット」アプリで新しいショートカットを作る</li>
          <li>
            「ヘルスケアサンプルを検索」を追加し、種類を「歩数」、開始日を「今日」にする
          </li>
          <li>「統計を計算」を追加し、「合計」にする</li>
          <li>「クリップボードにコピー」を追加する</li>
          <li>
            「オートメーション」で、このアプリを開いたときか毎晩決まった時刻に、確認なしで実行するようにする
          </li>
        </ol>
        <p className="muted">
          Apple
          Watchも使っている場合、iPhoneとの重複で多めに出ることがあります。ヘルスケアの数字と見比べてください。
        </p>
      </section>

      <section className="card">
        <h2>Safariで使っている場合</h2>
        <p>
          4の代わりに「URLを開く」で、このページのアドレスの最後に <code>?v=歩数</code>{' '}
          を付けて開くと、貼り付けなしで記録されます。
        </p>
        <p className="muted">
          ホーム画面に追加したアプリでは使えません。iPhoneではSafariと記録の置き場所が別になるためです。
        </p>
      </section>
      </div>
      </div>

      <div className="form-actions">
        <Link className="button" to="/">
          ホームに戻る
        </Link>
      </div>
    </div>
  )
}
