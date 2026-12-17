import { useCallback, useEffect, useMemo, useState } from 'react'
import { Crown, Medal, RefreshCw, Sparkles, Trophy } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Lang } from '../lib/modules'

type Period = 'today' | 'week' | 'month'
type TeamRank = { id: string; name: string; sales: number }
type SellerRank = { id: string; name: string; team: string; sales: number }
type Championship = { period: Period; period_start: string; period_end: string; teams: TeamRank[]; salespeople: SellerRank[] }

const number = (value: number, lang: Lang) => new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'zh-CN').format(value)
const medal = (rank: number) => rank === 0 ? '🥇' : rank === 1 ? '🥈' : rank === 2 ? '🥉' : String(rank + 1)

export default function SalesChampionship({ lang }: { lang: Lang }) {
  const [period, setPeriod] = useState<Period>('month')
  const [data, setData] = useState<Championship | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    setError('')
    const { data: result, error: requestError } = await supabase.rpc('get_sales_championship', { p_period: period })
    if (requestError) {
      setError(requestError.message)
      setData(null)
    } else {
      setData(result as Championship)
    }
    setLoading(false)
  }, [period])

  useEffect(() => { void load() }, [load])

  const teams = useMemo(() => data?.teams || [], [data])
  const sellers = useMemo(() => data?.salespeople || [], [data])
  const teamChampion = teams[0]
  const salesChampion = sellers[0]
  const labels = lang === 'fr'
    ? { eyebrow: 'GF AUTO · SALES CHAMPIONSHIP', title: 'LE PANTHÉON DES CHAMPIONS', subtitle: 'Chaque acompte compte. Chaque vente fait la différence.', team: 'ÉQUIPE CHAMPIONNE', seller: 'CHAMPION DES VENTES', teams: 'CLASSEMENT DES ÉQUIPES', people: 'CLASSEMENT INDIVIDUEL', today: "Aujourd'hui", week: 'Cette semaine', month: 'Ce mois', cars: 'VENTES', empty: 'Aucun résultat pour cette période.', refresh: 'Actualiser', period: 'Période', rank: 'Rang', name: 'Commercial', group: 'Équipe' }
    : { eyebrow: 'GF AUTO · SALES CHAMPIONSHIP', title: '销售冠军荣誉殿堂', subtitle: '每一笔定金都算数，每一台成交都是荣誉。', team: '冠军团队', seller: '个人销售冠军', teams: '团队排行榜', people: '个人销售排行榜', today: '今日', week: '本周', month: '本月', cars: '台成交', empty: '本周期暂无成交记录。', refresh: '刷新数据', period: '统计周期', rank: '排名', name: '销售员', group: '团队' }

  return <section className="championship">
    <div className="championship-hero">
      <div className="championship-hero-copy">
        <span className="championship-eyebrow"><Sparkles size={13} /> {labels.eyebrow}</span>
        <h2>{labels.title}</h2>
        <p>{labels.subtitle}</p>
        <div className="championship-periods" aria-label={labels.period}>
          {(['today', 'week', 'month'] as Period[]).map(key => <button key={key} className={period === key ? 'selected' : ''} onClick={() => setPeriod(key)}>{labels[key]}</button>)}
        </div>
      </div>
      <div className="championship-hero-trophy"><Trophy size={76} strokeWidth={1.2} /></div>
      <button className="championship-refresh" onClick={() => void load()} disabled={loading} aria-label={labels.refresh}><RefreshCw size={16} className={loading ? 'spin' : ''} /></button>
    </div>

    {error && <div className="error-banner">{error}</div>}

    <div className="championship-awards">
      <article className="championship-award team-award">
        <div className="award-icon"><Trophy size={25} /></div>
        <div className="award-label">{labels.team}</div>
        <strong>{loading ? '…' : teamChampion?.name || '—'}</strong>
        <div className="award-count">{loading ? '—' : number(teamChampion?.sales || 0, lang)} <small>{labels.cars}</small></div>
        <span className="award-ribbon">🏆 TEAM CHAMPION</span>
      </article>
      <article className="championship-award seller-award">
        <div className="award-icon"><Crown size={25} /></div>
        <div className="award-label">{labels.seller}</div>
        <strong>{loading ? '…' : salesChampion?.name || '—'}</strong>
        <div className="award-count">{loading ? '—' : number(salesChampion?.sales || 0, lang)} <small>{labels.cars}</small></div>
        <span className="award-ribbon">🥇 TOP SALES</span>
      </article>
    </div>

    <div className="championship-rankings">
      <article className="championship-panel">
        <div className="championship-panel-head"><div><span className="panel-kicker">🏆 TEAM RANKING</span><h3>{labels.teams}</h3></div><span className="panel-period">{labels[period]}</span></div>
        {loading ? <div className="championship-empty">…</div> : teams.length ? teams.map((team, index) => <div className={index === 0 ? 'team-rank first' : 'team-rank'} key={team.id}>
          <span className="rank-medal">{medal(index)}</span><strong>{team.name}</strong><div className="rank-track"><i style={{ width: `${Math.max(0, team.sales / Math.max(1, teams[0]?.sales || 1) * 100)}%` }} /></div><b>{number(team.sales, lang)}</b>
        </div>) : <div className="championship-empty">{labels.empty}</div>}
      </article>

      <article className="championship-panel">
        <div className="championship-panel-head"><div><span className="panel-kicker">⭐ SALES LEADERBOARD</span><h3>{labels.people}</h3></div><span className="panel-period">{labels[period]}</span></div>
        {loading ? <div className="championship-empty">…</div> : sellers.length ? <div className="seller-rank-list">{sellers.map((seller, index) => <div className={index === 0 ? 'seller-rank first' : 'seller-rank'} key={seller.id}>
          <span className="rank-medal">{medal(index)}</span><div className="seller-rank-person"><strong>{seller.name}</strong><small>{seller.team}</small></div><b>{number(seller.sales, lang)} <small>{labels.cars}</small></b>
        </div>)}</div> : <div className="championship-empty">{labels.empty}</div>}
      </article>
    </div>
    {data && <div className="championship-footnote">{lang === 'fr' ? 'Statistiques CRM · Acompte et vente signée comptés une seule fois par client.' : '数据来自 CRM：已付定金和正式成交均计 1 台，同一客户只计一次。'} · {data.period_start} — {data.period_end}</div>}
  </section>
}
