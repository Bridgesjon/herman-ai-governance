import { useMemo } from 'react'
import { useStore } from './store'
import { useGrc } from './grcStore'
import { PENDING_UPDATES, REG_UPDATES, obligationStatus, relevance, type RegState, type RegUpdate } from './regintel'

export function useReg() {
  const gov = useStore()
  const grc = useGrc()
  return useMemo(() => {
    const pulled = grc.state.regPulled.map((p) => ({ u: PENDING_UPDATES.find((x) => x.id === p.id)!, at: p.at })).filter((x) => x.u).reverse()
    const feed: { u: RegUpdate; published: string }[] = [
      ...pulled.map((p) => ({ u: p.u, published: p.at })),
      ...REG_UPDATES.map((u) => ({ u, published: new Date(Date.now() - u.publishedDaysAgo * 86400_000).toISOString() })),
    ]
    return feed.map(({ u, published }) => {
      const a: RegState = grc.state.regAssess[u.id] ?? { assessment: 'New', owner: '', due: '', note: '' }
      const applicable = a.assessment === 'Applicable'
      const obligations = u.obligations.map((o) => ({ o, ...obligationStatus(o, grc.state.regMap[o.id] ?? [], grc.current, gov.state.policies, applicable || a.assessment === 'New') }))
      const rel = relevance(u, gov.state.assets)
      const covered = obligations.filter((x) => x.status === 'Covered').length
      return { u, published, a, applicable, obligations, rel, covered, total: obligations.length }
    })
  }, [grc.state.regPulled, grc.state.regAssess, grc.state.regMap, grc.current, gov.state.policies, gov.state.assets])
}

export type RegView = ReturnType<typeof useReg>[number]
