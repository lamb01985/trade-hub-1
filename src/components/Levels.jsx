import { THEME } from '../lib/theme.js'
import { isLocalServicePreview, LOCAL_MARKET_LIMITATION } from '../lib/localPreview.js'
import { useState, useMemo } from 'react'
import { marketDateStr } from '../lib/massive.js'
import { filterRegularSession } from '../lib/premarket.js'
import { Card, SLabel, Heading, Fld, Btn, Pill, Tip } from './ui.jsx'
import { buildLevelMap, calcFibs } from '../lib/levels.js'
import { requestNotificationPermission, Sounds } from '../lib/alerts.js'
import { LIME, RED, YELLOW, BLUE, PURPLE, ORANGE, MONO, BORDER, LEVEL_COLORS, f2, getETMins, getSession } from '../constants.js'

const TYPE_COLORS = {
  'pivot': THEME.colors.secondary,
  'pivot-r': THEME.colors.negative,
  'pivot-s': THEME.colors.blue,
  'structure': THEME.colors.secondary,
  'vwap': THEME.colors.purple,
  'vwap-band': THEME.colors.purple,
  'orb': LIME,
  'fib': THEME.colors.caution,
  'supply': THEME.colors.negative,
  'demand': THEME.colors.blue,
  'weekly': THEME.colors.caution,
  'custom': THEME.colors.secondary,
  'poc': THEME.colors.text,
  'vah': THEME.colors.text,
  'val': THEME.colors.text,
  'hvn': THEME.colors.blue,
  'lvn': THEME.colors.border,
  'premarket-high': LIME,
  'premarket-low': RED,
  'round': THEME.colors.secondary,
  'target': THEME.colors.caution,
}

function LevelRow({ level, currentPrice }) {
  if (!level?.price) return null
  const dist = currentPrice ? level.price - currentPrice : null
  const absDist = dist ? Math.abs(dist) : null
  const isAbove = dist > 0
  const isVeryNear = absDist < 0.25
  const isNear = absDist < 0.75
  const color = TYPE_COLORS[level.type] || THEME.colors.secondary
  const isCurrentLevel = absDist < 0.08
  const isPOC = level.type === 'poc'

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      padding: '8px 16px',
      borderBottom: `1px solid ${THEME.colors.surface}`,
      background: isCurrentLevel ? THEME.colors.positiveSurface : isVeryNear ? THEME.colors.surface : 'transparent',
      borderLeft: isCurrentLevel ? `3px solid ${LIME}` : isVeryNear ? `3px solid ${color}88` : isPOC ? `3px solid ${THEME.colors.border}` : '3px solid transparent',
    }}>
      <div style={{ width: 8, height: 8, borderRadius: isPOC ? 2 : '50%', background: color, flexShrink: 0, marginRight: 10, boxShadow: isNear ? `0 0 6px ${color}88` : 'none' }} />

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 12, fontFamily: MONO, color: isNear ? color : isPOC ? THEME.colors.secondary : THEME.colors.secondary, fontWeight: isPOC ? 900 : isNear ? 700 : 400 }}>{level.label}</span>
          {level.confluence > 0 && (
            <span style={{ fontSize: 8, background: `${YELLOW}22`, color: YELLOW, border: `1px solid ${YELLOW}44`, borderRadius: 2, padding: '1px 5px', fontFamily: MONO, letterSpacing: '0.08em' }}>
              CONFLUENCE ×{level.confluence + 1}
            </span>
          )}
        </div>
        {level.sublabel && <div style={{ fontSize: 9, color: THEME.colors.secondary, fontFamily: MONO, marginTop: 2 }}>{level.sublabel}</div>}
      </div>

      <div style={{ textAlign: 'right', marginLeft: 12 }}>
        <div style={{ fontSize: 14, fontFamily: MONO, fontWeight: isPOC ? 900 : 700, color: isNear ? color : isPOC ? THEME.colors.secondary : THEME.colors.secondary }}>${f2(level.price)}</div>
        {dist !== null && (
          <div style={{ fontSize: 9, fontFamily: MONO, color: isAbove ? THEME.colors.positive : THEME.colors.negative, marginTop: 1 }}>
            {isAbove ? '+' : ''}{f2(dist)} {isAbove ? '▲' : '▼'}
          </div>
        )}
      </div>
    </div>
  )
}

function CurrentPriceMarker({ price }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', padding: '10px 16px', background: THEME.colors.positiveSurface, borderLeft: `3px solid ${LIME}`, borderTop: `1px solid ${LIME}33`, borderBottom: `1px solid ${LIME}33` }}>
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: LIME, boxShadow: `0 0 10px ${LIME}`, flexShrink: 0, marginRight: 10, animation: 'pulse 1.5s infinite' }} />
      <div style={{ flex: 1 }}>
        <span style={{ fontSize: 9, fontFamily: MONO, color: THEME.colors.positive, letterSpacing: '0.12em', textTransform: 'uppercase' }}>Last recorded trade (see header timestamp)</span>
      </div>
      <div style={{ fontSize: 18, fontFamily: MONO, fontWeight: 900, color: LIME, letterSpacing: '-0.02em' }}>${f2(price)}</div>
    </div>
  )
}

function buildSetupMsg(quality, nearestAbove, nearestBelow, price, atr, vwapData, volProfile, alignment) {
  const gapAbove = nearestAbove ? nearestAbove.price - price : null
  const gapBelow = nearestBelow ? price - nearestBelow.price : null
  const closestIsAbove = gapAbove !== null && gapBelow !== null ? gapAbove <= gapBelow : gapAbove !== null
  const stopOff = atr ? atr * 0.5 : 0.25
  const vwapRel = vwapData
    ? (price > vwapData.vwap
      ? ` Above VWAP ($${f2(vwapData.vwap)}) — bullish structure.`
      : ` Below VWAP ($${f2(vwapData.vwap)}) — bearish structure.`)
    : ''
  const pocRel = volProfile?.poc != null
    ? (Math.abs(price - volProfile.poc) < 0.10
      ? ` At POC ($${f2(volProfile.poc)}) — contested, wait for direction.`
      : price > volProfile.poc
      ? ` Above POC ($${f2(volProfile.poc)}) — buyers in control.`
      : ` Below POC ($${f2(volProfile.poc)}) — sellers in control.`)
    : ''
  const oneH = alignment?.mtf?.['1h']?.state
  const oneHText = oneH === 'BULLISH' ? ' 1H structure: BULLISH — higher TF confirms long bias.'
    : oneH === 'BEARISH' ? ' 1H structure: BEARISH — caution on longs, prefer puts.'
    : oneH === 'RANGING' || oneH === 'TRANSITION' ? ` 1H structure: ${oneH} — no clear higher TF bias.`
    : ''
  const alignRel = alignment?.score >= 85 ? `${oneHText} HIGH CONVICTION — all 4 timeframes aligned.`
    : alignment?.score >= 70 ? `${oneHText} ${alignment.label} (${alignment.score}/100) — normal size.`
    : alignment?.score >= 55 ? `${oneHText} MIXED SIGNALS — reduce size 50%.`
    : alignment?.score > 0 ? `${oneHText} LOW CONVICTION (${alignment.score}/100) — stand aside.`
    : ''

  if (quality === 'ON LEVEL') {
    const lvl = closestIsAbove ? nearestAbove : nearestBelow
    if (!lvl) return 'On a level. Wait for the candle close to confirm direction.'
    const callStop = f2(lvl.price - stopOff)
    const putStop = f2(lvl.price + stopOff)
    const callTgt = !closestIsAbove && nearestAbove ? ` target $${f2(nearestAbove.price)} (${nearestAbove.label})` : ''
    const putTgt = closestIsAbove && nearestBelow ? ` target $${f2(nearestBelow.price)} (${nearestBelow.label})` : ''
    return `${vwapRel}${pocRel}${alignRel} CALLS if price holds above ${lvl.label} ($${f2(lvl.price)}) on 5-min close — stop $${callStop}${callTgt}. PUTS if price rejects and closes below it — stop $${putStop}${putTgt}. Wait for the candle close, not the wick.`
  }
  if (quality === 'APPROACHING') {
    const lvl = closestIsAbove ? nearestAbove : nearestBelow
    if (!lvl) return 'Approaching a level. Get ready.'
    return `${vwapRel}${pocRel}${alignRel} Approaching ${lvl.label} at $${f2(lvl.price)}. Get ready. Watch for rejection or breakout on the next 5-min candle close. Do not enter until the candle confirms direction.`
  }
  if (quality === 'TIGHT RANGE') {
    if (!nearestAbove || !nearestBelow) return 'Tight range between levels. Watch for breakout.'
    return `${vwapRel} Price compressed between ${nearestAbove.label} ($${f2(nearestAbove.price)}) and ${nearestBelow.label} ($${f2(nearestBelow.price)}). Wait for a breakout candle close. The tighter the range, the bigger the move — but direction unknown until it breaks.`
  }
  if (quality === 'BETWEEN LEVELS') {
    if (!nearestAbove || !nearestBelow) return 'Between levels. No setup. Wait for a touch.'
    return `Between ${nearestAbove.label} ($${f2(nearestAbove.price)}, +$${f2(gapAbove)} away) and ${nearestBelow.label} ($${f2(nearestBelow.price)}, -$${f2(gapBelow)} away). No edge here — wait for price to reach a level.`
  }
  return null
}

function SetupBadge({ quality, nearestAbove, nearestBelow, price, atr, vwapData, volProfile, alignment }) {
  const configs = {
    'ON LEVEL': { color: LIME, bg: THEME.colors.positiveSurface, border: THEME.colors.positiveSurface },
    'APPROACHING': { color: YELLOW, bg: THEME.colors.surface, border: THEME.colors.negativeSurface },
    'TIGHT RANGE': { color: ORANGE, bg: THEME.colors.negativeSurface, border: THEME.colors.negativeSurface },
    'BETWEEN LEVELS': { color: THEME.colors.secondary, bg: THEME.colors.background, border: THEME.colors.surface },
  }
  const c = configs[quality] || configs['BETWEEN LEVELS']
  const gapAbove = nearestAbove ? nearestAbove.price - price : null
  const gapBelow = nearestBelow ? price - nearestBelow.price : null
  const msg = buildSetupMsg(quality, nearestAbove, nearestBelow, price, atr, vwapData, volProfile, alignment)

  return (
    <div style={{ background: c.bg, border: `1px solid ${c.border}`, borderRadius: 5, padding: '14px 18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
        <div>
          <div style={{ fontSize: 9, color: THEME.colors.secondary, fontFamily: MONO, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 4, display: 'flex', alignItems: 'center' }}>Setup Quality<Tip tip="How close price is to a tradeable level right now. ON LEVEL means a potential entry exists at a known institutional level. APPROACHING means get ready. TIGHT RANGE means price is coiling. BETWEEN LEVELS means no edge — wait for price to reach a level." /></div>
          <div style={{ fontSize: 16, fontWeight: 700, fontFamily: MONO, color: c.color }}>{quality || 'NO DATA'}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          {gapAbove !== null && gapBelow !== null && (
            <div style={{ fontSize: 10, fontFamily: MONO }}>
              <div style={{ color: THEME.colors.negative }}>▲ +${f2(gapAbove)} to {nearestAbove?.label}</div>
              <div style={{ color: THEME.colors.positive, marginTop: 3 }}>▼ -${f2(gapBelow)} to {nearestBelow?.label}</div>
            </div>
          )}
          {atr && <div style={{ fontSize: 9, color: THEME.colors.secondary, fontFamily: MONO, marginTop: 4, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 2 }}>ATR ${f2(atr)}<Tip tip="Average True Range — average daily price movement over 14 bars. Used to set stops that aren't too tight (noise) or too wide (too much loss). Stop offset = 0.5× ATR from your trigger level." /></div>}
        </div>
      </div>
      {msg && <div style={{ fontSize: 11, color: c.color === THEME.colors.secondary ? THEME.colors.secondary : c.color, fontFamily: MONO, opacity: 0.8, lineHeight: 1.6 }}>{msg}</div>}
    </div>
  )
}

export default function Levels({ liveData, ticker, settings, onSettingsChange, mtfAlignment, putThesis }) {
  const [customLabel, setCustomLabel] = useState('')
  const [customPrice, setCustomPrice] = useState('')
  const [customLevelsByTicker, setCustomLevelsByTicker] = useState({})
  const customLevels = useMemo(() => customLevelsByTicker[ticker] || [], [customLevelsByTicker, ticker])
  const setCustomLevels = update => setCustomLevelsByTicker(prev => ({
    ...prev, [ticker]: update(prev[ticker] || []),
  }))
  const [notifGranted, setNotifGranted] = useState(typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted')
  const notifSupported = typeof window !== 'undefined' && 'Notification' in window
  const [filter, setFilter] = useState('all')

  const contextMatches = liveData?.dataTicker === ticker
  const { price, vwapData, prevDay, weeklyData, pivots, sdZones } = contextMatches ? liveData : {}

  const marketDate = marketDateStr()
  const openingRangeComplete = getETMins() >= 585
  const sessionBars = contextMatches && !liveData.isHistoricalFallback ? liveData.intradayBars : null
  const openingRange = useMemo(() => {
    if (!openingRangeComplete || !sessionBars?.length) return null
    const openingBars = filterRegularSession(sessionBars)
      .filter(bar => marketDateStr(new Date(bar.t)) === marketDate)
      .slice(0, 15)
    if (openingBars.length !== 15) return null
    const first = openingBars[0].t
    const openTime = new Date(first).toLocaleTimeString('en-GB', {
      timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit',
    })
    if (openTime !== '09:30' || !openingBars.every((bar, index) =>
      bar.t === first + index * 60_000 && Number.isFinite(bar.h) && Number.isFinite(bar.l)
    )) return null
    return {
      high: Math.max(...openingBars.map(bar => bar.h)),
      low: Math.min(...openingBars.map(bar => bar.l)),
    }
  }, [marketDate, openingRangeComplete, sessionBars])
  const orbHigh = openingRange?.high ?? null
  const orbLow = openingRange?.low ?? null

  // Auto-compute Fibonacci from best available range: OR high/low → prev day → none
  const autoFibs = useMemo(() => {
    if (orbHigh !== null && orbLow !== null && orbHigh > orbLow) {
      return { fibs: calcFibs(orbHigh, orbLow), source: `15-minute opening range ($${f2(orbLow)} — $${f2(orbHigh)})` }
    }
    if (prevDay?.high && prevDay?.low && prevDay.high > prevDay.low) {
      return { fibs: calcFibs(prevDay.high, prevDay.low), source: `prior day range ($${f2(prevDay.low)} — $${f2(prevDay.high)})` }
    }
    return null
  }, [orbHigh, orbLow, prevDay])

  const session = getSession()
  const levelMap = useMemo(() => buildLevelMap(price, {
    pivots,
    fibs: autoFibs?.fibs ?? null,
    vwapData,
    prevDay,
    weeklyData,
    orbHigh,
    orbLow,
    sdZones,
    customLevels,
    volProfile: liveData?.volProfile,
    atr: liveData?.atr,
    session,
  }), [price, pivots, autoFibs, vwapData, prevDay, weeklyData, orbHigh, orbLow, sdZones, customLevels, liveData?.volProfile, liveData?.atr, session])

  const { levels, nearestAbove, nearestBelow, setupQuality, blueSkyUp, blueSkyDown } = levelMap

  // Filter levels for display
  const filteredLevels = filter === 'all' ? levels : levels.filter(l => {
    if (filter === 'pivot') return l.type.startsWith('pivot')
    if (filter === 'vwap') return l.type.startsWith('vwap')
    if (filter === 'structure') return ['structure', 'weekly', 'orb'].includes(l.type)
    if (filter === 'fib') return l.type === 'fib'
    if (filter === 'zone') return ['supply', 'demand'].includes(l.type)
    if (filter === 'vol') return ['poc', 'vah', 'val', 'hvn', 'lvn'].includes(l.type)
    return true
  })

  // Split into above/below current price for display
  const above = price ? filteredLevels.filter(l => l.price > price) : filteredLevels
  const below = price ? filteredLevels.filter(l => l.price <= price) : []

  const handleEnableAlerts = async () => {
    const granted = await requestNotificationPermission()
    setNotifGranted(granted)
    if (granted) {
      Sounds.clear()
      onSettingsChange?.({ ...settings, alertsEnabled: true })
    }
  }

  const addCustomLevel = () => {
    const p = parseFloat(customPrice)
    if (isNaN(p) || !customLabel) return
    setCustomLevels(prev => [...prev, { price: p, label: customLabel }])
    setCustomLabel('')
    setCustomPrice('')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <style>{`@keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:0.4; } }`}</style>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <SLabel>Real-Time Trading Intelligence</SLabel>
          <Heading>Level Map</Heading>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {!notifSupported ? (
            <span style={{ fontSize: 9, fontFamily: MONO, color: THEME.colors.secondary }}>Alerts not supported on this browser</span>
          ) : !settings?.alertsEnabled ? (
            <Btn small variant="lime" onClick={handleEnableAlerts}>Enable Alerts + Sound</Btn>
          ) : (
            <span style={{ fontSize: 9, fontFamily: MONO, color: LIME }}>✓ ALERTS ON</span>
          )}
        </div>
      </div>

      {putThesis?.trigger != null && (() => {
        const triggered = price != null && price <= putThesis.trigger
        return (
          <div style={{ background: triggered ? THEME.colors.negativeSurface : THEME.colors.negativeSurface, border: `1px solid ${RED}55`, borderRadius: 5, padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, animation: triggered ? 'hdrpulse 1.5s infinite' : 'none' }}>
            <div style={{ fontSize: 12, fontFamily: MONO, color: RED, fontWeight: 700, letterSpacing: '0.06em' }}>
              {triggered ? '⚠ PUT THESIS TRIGGERED' : '⚠ PUT THESIS ACTIVE'} — entry below ${f2(putThesis.trigger)}
            </div>
            <div style={{ fontSize: 10, fontFamily: MONO, color: THEME.colors.negative }}>
              {price != null && `Current $${f2(price)} · ${triggered ? 'BREAK CONFIRMED' : `$${f2(price - putThesis.trigger)} above trigger`}`}
            </div>
          </div>
        )
      })()}

      {/* Setup quality banner */}
      {price && (
        <SetupBadge
          quality={setupQuality}
          nearestAbove={nearestAbove}
          nearestBelow={nearestBelow}
          price={price}
          atr={liveData?.atr}
          vwapData={vwapData}
          volProfile={liveData?.volProfile}
          alignment={mtfAlignment}
        />
      )}

      {/* MTF Alignment badges */}
      {mtfAlignment?.score > 0 && (() => {
        const a = mtfAlignment
        const c = a.score >= 70 ? LIME : a.score >= 55 ? YELLOW : a.score >= 40 ? ORANGE : RED
        const stateColor = s => s === 'BULLISH' ? LIME : s === 'BEARISH' ? RED : s === 'TRANSITION' ? ORANGE : YELLOW
        const arrow = s => s === 'BULLISH' ? '▲' : s === 'BEARISH' ? '▼' : '◆'
        return (
          <div style={{ background: THEME.colors.background, border: `1px solid ${c}33`, borderRadius: 4, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {['1h', '15m', '5m', '1m'].map(tf => {
                const s = a.mtf?.[tf]?.state
                const sc = stateColor(s)
                return (
                  <span key={tf} style={{ fontSize: 9, fontFamily: MONO, color: sc, border: `1px solid ${sc}33`, borderRadius: 3, padding: '2px 7px', letterSpacing: '0.06em' }}>
                    {tf.toUpperCase()} {arrow(s)} {s || '—'}
                  </span>
                )
              })}
            </div>
            <span style={{ fontSize: 11, fontFamily: MONO, fontWeight: 700, color: c, letterSpacing: '0.06em' }}>
              Alignment: {a.score} — {a.label}
            </span>
          </div>
        )
      })()}

      {/* Value Area auction context */}
      {price && liveData?.volProfile?.vah != null && liveData?.volProfile?.val != null && (() => {
        const { vah, val, poc } = liveData.volProfile
        const above = price > vah
        const below = price < val
        const inside = !above && !below
        const aboveColor = above ? LIME : below ? RED : YELLOW
        const auctionMsg = above ? 'Bullish auction — buyers in control, expect continuation higher.'
          : below ? 'Bearish auction — sellers in control, expect continuation lower.'
          : 'Balanced market — price inside value area, expect rotation between VAH and VAL.'
        const pocRel = price > poc + 0.05 ? 'above POC' : price < poc - 0.05 ? 'below POC' : 'at POC'
        return (
          <div style={{ background: THEME.colors.background, border: `1px solid ${aboveColor}33`, borderRadius: 4, padding: '11px 14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
              <span style={{ fontSize: 9, fontFamily: MONO, color: THEME.colors.secondary, letterSpacing: '0.14em', textTransform: 'uppercase' }}>Value Area</span>
              <span style={{ fontSize: 10, fontFamily: MONO, color: aboveColor, fontWeight: 700, letterSpacing: '0.06em' }}>
                {above ? 'ABOVE VAH' : below ? 'BELOW VAL' : 'INSIDE VA'} · {pocRel.toUpperCase()}
              </span>
            </div>
            <div style={{ fontSize: 11, fontFamily: MONO, color: THEME.colors.secondary, lineHeight: 1.55 }}>
              POC <strong style={{ color: THEME.colors.text }}>${f2(poc)}</strong> · VAH <strong style={{ color: THEME.colors.text }}>${f2(vah)}</strong> · VAL <strong style={{ color: THEME.colors.text }}>${f2(val)}</strong>
            </div>
            <div style={{ fontSize: 10, fontFamily: MONO, color: aboveColor, lineHeight: 1.55, marginTop: 4, opacity: 0.85 }}>
              {auctionMsg}
            </div>
          </div>
        )
      })()}

      {!price && (
        <div style={{ background: THEME.colors.background, border: `1px solid ${BORDER}`, borderRadius: 5, padding: '28px 24px' }}>
          <div role="status" style={{ fontSize: 12, fontFamily: MONO, color: YELLOW, marginBottom: 10 }}>Live levels unavailable</div>
          <p style={{ fontSize: 11, fontFamily: MONO, color: THEME.colors.secondary, lineHeight: 1.7 }}>{isLocalServicePreview() ? LOCAL_MARKET_LIMITATION : liveData?.loadingContext ? 'Loading server market-data context. No live price has been returned yet.' : liveData?.contextError ? 'The server market-data context could not be loaded. Check the server connection and retry.' : 'No current market-data price has been returned. A server-side Massive connection is required; browser key entry does not configure the server.'}</p>
          <p style={{fontSize:11,color:THEME.colors.secondary}}>No current VWAP or live price confirmation is inferred. You can still enter manual reference levels below.</p>
        </div>
      )}

      {price && liveData?.isHistoricalFallback && <p role="status" style={{color:YELLOW,fontSize:11}}>Historical minute-bar fallback is in use. These levels are not live intraday confirmation.</p>}
      {/* Stats row */}
      {price && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
          {[
            { label: 'Live Price', value: `$${f2(price)}`, color: LIME },
            { label: 'VWAP', value: vwapData ? `$${f2(vwapData.vwap)}` : '—', color: PURPLE, tip: "Volume Weighted Average Price — the average price weighted by volume. Institutions use VWAP as their primary anchor. Price above VWAP favors longs, below favors shorts." },
            { label: 'vs VWAP', value: vwapData ? `${price > vwapData.vwap ? '+' : ''}$${f2(price - vwapData.vwap)}` : '—', color: vwapData ? (price > vwapData.vwap ? LIME : RED) : THEME.colors.secondary },
            { label: 'Active Levels', value: levels.length, color: THEME.colors.secondary },
          ].map(({ label, value, color, tip }) => (
            <Card key={label} style={{ padding: '12px 14px' }}>
              <div style={{ fontSize: 9, color: THEME.colors.secondary, fontFamily: MONO, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 4, display: 'flex', alignItems: 'center' }}>{label}{tip && <Tip tip={tip} />}</div>
              <div style={{ fontSize: 18, fontWeight: 700, fontFamily: MONO, color }}>{value}</div>
            </Card>
          ))}
        </div>
      )}

      {/* Filter pills */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {[
          { id: 'all', label: 'All Levels' },
          { id: 'structure', label: 'Structure' },
          { id: 'pivot', label: 'Pivots' },
          { id: 'vwap', label: 'VWAP' },
          { id: 'fib', label: 'Fibonacci' },
          { id: 'zone', label: 'S/D Zones' },
          { id: 'vol', label: 'Vol Profile' },
        ].map(f => (
          <Pill key={f.id} label={f.label} active={filter === f.id} onClick={() => setFilter(f.id)} />
        ))}
      </div>

      {/* Fib source label */}
      {autoFibs && (
        <div style={{ fontSize: 9, fontFamily: MONO, color: THEME.colors.secondary, paddingLeft: 2, letterSpacing: '0.06em' }}>
          Fibonacci drawn from {autoFibs.source}
        </div>
      )}

      {/* The level map */}
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {/* Blue-sky flag: nothing structural overhead */}
        {price && blueSkyUp && above.length === 0 && (
          <div style={{ padding: '12px 20px', background: THEME.colors.positiveSurface, borderBottom: `1px solid ${THEME.colors.positiveSurface}`, fontFamily: MONO, fontSize: 11, color: LIME, fontWeight: 700, letterSpacing: '0.04em' }}>
            ▲ BLUE SKY — no resistance overhead. Price has cleared every structural level. Breaking into open space; use whole-dollar levels and the measured-move target as guides, and watch for momentum exhaustion.
          </div>
        )}

        {/* Levels ABOVE price */}
        {above.length > 0 && above.map((level, i) => (
          <LevelRow key={`${level.label}-${level.price}`} level={level} currentPrice={price} />
        ))}

        {/* Current price marker */}
        {price && <CurrentPriceMarker price={price} />}

        {/* Levels BELOW price */}
        {below.length > 0 && below.map((level, i) => (
          <LevelRow key={`${level.label}-${level.price}`} level={level} currentPrice={price} />
        ))}

        {/* Blue-sky flag: nothing structural below */}
        {price && blueSkyDown && below.length === 0 && (
          <div style={{ padding: '12px 20px', background: THEME.colors.negativeSurface, borderTop: `1px solid ${THEME.colors.negativeSurface}`, fontFamily: MONO, fontSize: 11, color: THEME.colors.negative, fontWeight: 700, letterSpacing: '0.04em' }}>
            ▼ NO SUPPORT BELOW — price has broken under every structural level. Free-fall risk; use whole-dollar levels and the measured-move target as guides.
          </div>
        )}

        {filteredLevels.length === 0 && (
          <div style={{ padding: '40px 20px', textAlign: 'center', color: THEME.colors.secondary, fontFamily: MONO, fontSize: 11 }}>
            No levels loaded yet. Add your API key in Command to load market context.
          </div>
        )}
      </Card>

      {/* Custom level input */}
      <Card>
        <SLabel>Add Custom Level</SLabel>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 10, alignItems: 'flex-end' }}>
          <Fld label="Label" value={customLabel} onChange={setCustomLabel} type="text" placeholder="Key resistance" />
          <Fld label="Price" value={customPrice} onChange={setCustomPrice} prefix="$" placeholder="715.00" />
          <Btn small onClick={addCustomLevel} disabled={!customLabel || !customPrice}>Add</Btn>
        </div>
        {customLevels.length > 0 && (
          <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {customLevels.map((l, i) => (
              <div key={i} style={{ background: THEME.colors.background, border: `1px solid ${BORDER}`, borderRadius: 3, padding: '4px 10px', display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ fontSize: 10, fontFamily: MONO, color: THEME.colors.secondary }}>{l.label} ${f2(l.price)}</span>
                <span onClick={() => setCustomLevels(prev => prev.filter((_, j) => j !== i))} style={{ fontSize: 9, color: RED, cursor: 'pointer' }}>✕</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Level type legend */}
      <Card>
        <SLabel>Level Key</SLabel>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
          {[
            { type: 'pivot-r', label: 'Resistance Pivots (R1-R3)' },
            { type: 'pivot-s', label: 'Support Pivots (S1-S3)' },
            { type: 'pivot', label: 'Pivot Point (PP)' },
            { type: 'structure', label: 'Prev Day H/L/C' },
            { type: 'weekly', label: 'Weekly H/L' },
            { type: 'orb', label: 'Opening Range' },
            { type: 'vwap', label: 'VWAP' },
            { type: 'vwap-band', label: 'VWAP ±1σ / ±2σ' },
            { type: 'fib', label: 'Fibonacci' },
            { type: 'supply', label: 'Supply Zone' },
            { type: 'demand', label: 'Demand Zone' },
            { type: 'poc', label: 'Point of Control (POC)' },
            { type: 'hvn', label: 'High Volume Node (HVN)' },
            { type: 'lvn', label: 'Low Volume Node (LVN)' },
          ].map(({ type, label }) => (
            <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: TYPE_COLORS[type], flexShrink: 0 }} />
              <span style={{ fontSize: 9, fontFamily: MONO, color: THEME.colors.secondary }}>{label}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* Alert log */}
      {liveData?.lastAlerts?.length > 0 && (
        <Card>
          <SLabel>Alert Log</SLabel>
          {liveData.lastAlerts.slice(0, 5).map((alert, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: i < 4 ? `1px solid ${THEME.colors.surface}` : 'none' }}>
              <span style={{ fontSize: 11, fontFamily: MONO, color: alert.type === 'break' ? LIME : YELLOW }}>
                {alert.type === 'break' ? alert.direction : alert.type === 'confluence' ? '⊕ CONFLUENCE' : '◈ APPROACHING'} {alert.level?.label}
              </span>
              <span style={{ fontSize: 10, fontFamily: MONO, color: THEME.colors.secondary }}>${f2(alert.price)}</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
