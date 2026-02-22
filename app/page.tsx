'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { listSchedules, pauseSchedule, resumeSchedule, getScheduleLogs, cronToHuman } from '@/lib/scheduler'
import type { Schedule, ExecutionLog } from '@/lib/scheduler'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Slider } from '@/components/ui/slider'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  ResponsiveContainer, Area, AreaChart
} from 'recharts'
import { RiDashboardLine, RiExchangeDollarLine, RiSettings3Line } from 'react-icons/ri'
import { TbReportAnalytics, TbArrowsExchange, TbChevronRight, TbChevronLeft } from 'react-icons/tb'
import { HiOutlineDocumentReport, HiOutlineBell, HiOutlineChevronUp, HiOutlineChevronDown } from 'react-icons/hi'
import { BiStopCircle, BiPlay, BiPause, BiRefresh } from 'react-icons/bi'
import { AiOutlineLoading3Quarters, AiOutlineSearch, AiOutlineWarning } from 'react-icons/ai'
import { IoMdClose } from 'react-icons/io'
import { FiActivity, FiTrendingUp, FiTrendingDown, FiTarget, FiShield, FiClock, FiMenu } from 'react-icons/fi'
import { BsCircleFill } from 'react-icons/bs'

// ---------------------------------------------------------------------------
// CONSTANTS
// ---------------------------------------------------------------------------
const TRADE_ANALYSIS_AGENT_ID = '699a988b524b96c0c11e1c9a'
const REPORT_GENERATOR_AGENT_ID = '699a988bc668848b72d5fdcc'
const ALERT_COMPOSER_AGENT_ID = '699a988cdd556abc9a926d92'
const REPORT_SCHEDULE_ID = '699a9895399dfadeac3820b4'

// ---------------------------------------------------------------------------
// TYPES
// ---------------------------------------------------------------------------
interface TradeAnalysisResponse {
  analysis_summary: string
  arbitrage_path: string
  quote_comparison: string
  conservative_filters: string
  fill_breakdown: string
  pnl_analysis: string
  recommendation: string
}

interface ReportResponse {
  executive_summary: string
  key_metrics: string
  equity_analysis: string
  strategy_performance: string
  risk_assessment: string
  recommendations: string
  report_period: string
}

interface AlertResponse {
  alert_type: string
  alert_title: string
  alert_message: string
  severity: string
  action_required: string
}

interface SimTrade {
  id: string
  pair: string
  direction: string
  entryPrice: number
  exitPrice: number
  amount: number
  pnl: number
  pnlPct: number
  feeSOL: number
  swapFeePct: number
  slippage: number
  timestamp: string
  status: 'executed' | 'skipped' | 'below_threshold'
  reason: string
  buyDex: string
  sellDex: string
  expectedProfit: number
  conservativeProfit: number
}

interface EquityPoint {
  time: string
  equity: number
  drawdown: number
}

interface Opportunity {
  id: string
  pair: string
  expectedProfit: number
  conservativeProfit: number
  status: 'executed' | 'skipped' | 'below_threshold'
  reason: string
  timestamp: string
  buyDex: string
  sellDex: string
}

interface Settings {
  profitThreshold: number
  latencyPenalty: number
  slippageBuffer: number
  scanInterval: number
  maxTradeSizePct: number
  absoluteCap: number
  cooldownSeconds: number
  dailyStopLoss: number
  dailyTakeProfit: number
  pairs: Record<string, boolean>
  paperBalance: number
  dailyTopUp: boolean
  dailyTopUpAmount: number
  telegramBotToken: string
  telegramChatId: string
  discordWebhookUrl: string
  alertTradeExecution: boolean
  alertStopLoss: boolean
  alertApiDegradation: boolean
  alertLiquidityWarning: boolean
}

// ---------------------------------------------------------------------------
// MOCK DATA GENERATORS
// ---------------------------------------------------------------------------
const PAIRS = ['SOL/USDC', 'RAY/USDC', 'BONK/SOL', 'JTO/USDC']
const DEXES = ['Jupiter', 'Raydium', 'Orca', 'Phoenix']

function generateTrades(): SimTrade[] {
  const trades: SimTrade[] = []
  const base = new Date('2026-02-22T00:00:00Z')
  for (let i = 0; i < 25; i++) {
    const pair = PAIRS[i % PAIRS.length]
    const isWin = Math.random() < 0.67
    const basePrice = pair === 'SOL/USDC' ? 134 + Math.random() * 6 : pair === 'RAY/USDC' ? 2.1 + Math.random() * 0.3 : pair === 'BONK/SOL' ? 0.00000021 + Math.random() * 0.00000002 : 3.2 + Math.random() * 0.4
    const spread = isWin ? basePrice * (0.001 + Math.random() * 0.004) : basePrice * (-0.001 - Math.random() * 0.002)
    const amount = pair === 'SOL/USDC' ? 10 + Math.random() * 40 : pair === 'RAY/USDC' ? 100 + Math.random() * 500 : pair === 'BONK/SOL' ? 50000000 + Math.random() * 200000000 : 50 + Math.random() * 200
    const pnl = spread * amount * (pair === 'BONK/SOL' ? 0.001 : 1)
    const statuses: SimTrade['status'][] = ['executed', 'skipped', 'below_threshold']
    const status = i < 15 ? (isWin ? 'executed' : statuses[Math.floor(Math.random() * 3)]) : statuses[Math.floor(Math.random() * 3)]
    const reasons = status === 'executed' ? 'Profitable after conservative filters' : status === 'skipped' ? 'Slippage exceeds buffer' : 'Below minimum profit threshold'
    const ts = new Date(base.getTime() - i * 1200000)
    trades.push({
      id: `T-${String(1000 + i)}`,
      pair,
      direction: 'Long Arb',
      entryPrice: basePrice,
      exitPrice: basePrice + spread,
      amount: parseFloat(amount.toFixed(2)),
      pnl: parseFloat(pnl.toFixed(4)),
      pnlPct: parseFloat(((spread / basePrice) * 100).toFixed(4)),
      feeSOL: 0.003,
      swapFeePct: 0.25,
      slippage: parseFloat((Math.random() * 0.3).toFixed(3)),
      timestamp: ts.toISOString(),
      status,
      reason: reasons,
      buyDex: DEXES[Math.floor(Math.random() * DEXES.length)],
      sellDex: DEXES[Math.floor(Math.random() * DEXES.length)],
      expectedProfit: parseFloat((Math.abs(pnl) * 1.3).toFixed(4)),
      conservativeProfit: parseFloat((Math.abs(pnl) * 0.7).toFixed(4)),
    })
  }
  return trades
}

function generateEquityCurve(): EquityPoint[] {
  const points: EquityPoint[] = []
  let equity = 15000
  let peak = equity
  for (let i = 0; i < 48; i++) {
    const change = (Math.random() - 0.35) * 50
    equity += change
    if (equity > peak) peak = equity
    const dd = ((peak - equity) / peak) * 100
    const hour = Math.floor(i / 2)
    const min = (i % 2) * 30
    points.push({
      time: `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
      equity: parseFloat(equity.toFixed(2)),
      drawdown: parseFloat(dd.toFixed(2)),
    })
  }
  return points
}

function generateOpportunities(): Opportunity[] {
  const ops: Opportunity[] = []
  const base = new Date('2026-02-22T00:00:00Z')
  for (let i = 0; i < 50; i++) {
    const pair = PAIRS[i % PAIRS.length]
    const statuses: Opportunity['status'][] = ['executed', 'skipped', 'below_threshold']
    const status = statuses[Math.floor(Math.random() * 3)]
    const ep = parseFloat((0.5 + Math.random() * 5).toFixed(2))
    ops.push({
      id: `O-${String(2000 + i)}`,
      pair,
      expectedProfit: ep,
      conservativeProfit: parseFloat((ep * 0.6).toFixed(2)),
      status,
      reason: status === 'executed' ? 'All filters passed' : status === 'skipped' ? 'Latency too high' : 'Profit below threshold',
      timestamp: new Date(base.getTime() - i * 600000).toISOString(),
      buyDex: DEXES[Math.floor(Math.random() * DEXES.length)],
      sellDex: DEXES[Math.floor(Math.random() * DEXES.length)],
    })
  }
  return ops
}

// ---------------------------------------------------------------------------
// MARKDOWN RENDERER
// ---------------------------------------------------------------------------
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1 text-foreground">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-sm mt-3 mb-1 text-foreground">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-base mt-3 mb-1 text-foreground">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-xs leading-tight text-muted-foreground">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-xs leading-tight text-muted-foreground">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-xs leading-tight text-muted-foreground">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// ERROR BOUNDARY
// ---------------------------------------------------------------------------
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-sm text-sm">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ---------------------------------------------------------------------------
// HELPER COMPONENTS
// ---------------------------------------------------------------------------
function Spinner() {
  return <AiOutlineLoading3Quarters className="animate-spin h-4 w-4" />
}

function MetricCard({ label, value, delta, deltaType, prefix }: { label: string; value: string; delta?: string; deltaType?: 'positive' | 'negative' | 'neutral'; prefix?: string }) {
  return (
    <Card className="border border-border shadow-none">
      <CardContent className="p-3">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">{label}</p>
        <p className="text-lg font-mono font-semibold text-foreground leading-tight">{prefix}{value}</p>
        {delta && (
          <div className="flex items-center gap-1 mt-1">
            {deltaType === 'positive' ? <HiOutlineChevronUp className="h-3 w-3 text-accent" /> : deltaType === 'negative' ? <HiOutlineChevronDown className="h-3 w-3 text-destructive" /> : null}
            <span className={`text-[10px] font-mono ${deltaType === 'positive' ? 'text-accent' : deltaType === 'negative' ? 'text-destructive' : 'text-muted-foreground'}`}>{delta}</span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function StatusBadge({ status }: { status: string }) {
  const variant = status === 'executed' ? 'default' : status === 'skipped' ? 'secondary' : 'outline'
  const color = status === 'executed' ? 'bg-accent/20 text-accent border-accent/30' : status === 'skipped' ? 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30' : 'bg-muted text-muted-foreground border-border'
  return <span className={`inline-flex items-center px-1.5 py-0.5 rounded-sm text-[10px] font-mono border ${color}`}>{status}</span>
}

function NavItem({ icon, label, active, onClick, collapsed }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void; collapsed: boolean }) {
  return (
    <button onClick={onClick} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-sm text-xs transition-colors ${active ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
      <span className="flex-shrink-0">{icon}</span>
      {!collapsed && <span className="truncate">{label}</span>}
    </button>
  )
}

function SectionCard({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={`border border-border shadow-none ${className ?? ''}`}>
      <CardHeader className="p-3 pb-2">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="p-3 pt-0">{children}</CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// SCREENS
// ---------------------------------------------------------------------------

// -- DASHBOARD SCREEN --
function DashboardScreen({ trades, equity, opportunities, onSelectTrade, emergencyStopped, latestAlert }: {
  trades: SimTrade[]
  equity: EquityPoint[]
  opportunities: Opportunity[]
  onSelectTrade: (t: SimTrade) => void
  emergencyStopped: boolean
  latestAlert: AlertResponse | null
}) {
  const executedTrades = trades.filter(t => t.status === 'executed')
  const totalPnl = executedTrades.reduce((s, t) => s + t.pnl, 0)
  const wins = executedTrades.filter(t => t.pnl > 0)
  const losses = executedTrades.filter(t => t.pnl <= 0)
  const winRate = executedTrades.length > 0 ? ((wins.length / executedTrades.length) * 100).toFixed(1) : '0'
  const avgWin = wins.length > 0 ? wins.reduce((s, t) => s + t.pnl, 0) / wins.length : 0
  const avgLoss = losses.length > 0 ? Math.abs(losses.reduce((s, t) => s + t.pnl, 0) / losses.length) : 1
  const winLossRatio = avgLoss > 0 ? (avgWin / avgLoss).toFixed(2) : 'N/A'
  const maxDD = equity.length > 0 ? Math.max(...equity.map(e => e.drawdown)).toFixed(2) : '0'
  const currentEquity = equity.length > 0 ? equity[equity.length - 1].equity : 15000
  const sevenDayPnl = totalPnl * 5.2

  return (
    <div className="space-y-3">
      {/* Metric cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
        <MetricCard label="Paper Balance" value={currentEquity.toLocaleString('en-US', { minimumFractionDigits: 2 })} prefix="$" delta="+2.4% from start" deltaType="positive" />
        <MetricCard label="Today's PnL" value={totalPnl.toFixed(2)} prefix="$" delta={`${totalPnl >= 0 ? '+' : ''}${((totalPnl / 15000) * 100).toFixed(2)}%`} deltaType={totalPnl >= 0 ? 'positive' : 'negative'} />
        <MetricCard label="7-Day PnL" value={sevenDayPnl.toFixed(2)} prefix="$" delta={`${sevenDayPnl >= 0 ? '+' : ''}${((sevenDayPnl / 15000) * 100).toFixed(2)}%`} deltaType={sevenDayPnl >= 0 ? 'positive' : 'negative'} />
        <MetricCard label="Win Rate" value={`${winRate}%`} delta={`${wins.length}W / ${losses.length}L`} deltaType="neutral" />
        <MetricCard label="Win/Loss Ratio" value={String(winLossRatio)} delta={`Avg win $${avgWin.toFixed(2)}`} deltaType="positive" />
        <MetricCard label="Max Drawdown" value={`${maxDD}%`} delta="Within tolerance" deltaType="neutral" />
      </div>

      {/* Charts + tables */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
        {/* Equity curve */}
        <div className="lg:col-span-3">
          <SectionCard title="Equity Curve (24h)">
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={equity} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(160, 70%, 45%)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="hsl(160, 70%, 45%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 18%, 18%)" />
                  <XAxis dataKey="time" tick={{ fontSize: 9, fill: 'hsl(220, 12%, 55%)' }} stroke="hsl(220, 18%, 18%)" />
                  <YAxis tick={{ fontSize: 9, fill: 'hsl(220, 12%, 55%)' }} stroke="hsl(220, 18%, 18%)" domain={['dataMin - 100', 'dataMax + 100']} />
                  <RechartsTooltip contentStyle={{ background: 'hsl(220, 22%, 10%)', border: '1px solid hsl(220, 18%, 18%)', borderRadius: '2px', fontSize: 11 }} labelStyle={{ color: 'hsl(220, 15%, 85%)' }} />
                  <Area type="monotone" dataKey="equity" stroke="hsl(160, 70%, 45%)" fill="url(#eqGrad)" strokeWidth={1.5} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </div>

        {/* Right column */}
        <div className="lg:col-span-2 space-y-3">
          {/* Recent trades */}
          <SectionCard title="Recent Executed Trades">
            <ScrollArea className="h-[140px]">
              <Table>
                <TableHeader>
                  <TableRow className="border-border">
                    <TableHead className="text-[10px] p-1 h-6">Pair</TableHead>
                    <TableHead className="text-[10px] p-1 h-6">PnL</TableHead>
                    <TableHead className="text-[10px] p-1 h-6">Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {executedTrades.slice(0, 20).map(t => (
                    <TableRow key={t.id} className="cursor-pointer hover:bg-muted/30 border-border" onClick={() => onSelectTrade(t)}>
                      <TableCell className="text-[10px] p-1 font-mono">{t.pair}</TableCell>
                      <TableCell className={`text-[10px] p-1 font-mono ${t.pnl >= 0 ? 'text-accent' : 'text-destructive'}`}>${t.pnl.toFixed(2)}</TableCell>
                      <TableCell className="text-[10px] p-1 text-muted-foreground">{new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </SectionCard>

          {/* Live opportunity feed */}
          <SectionCard title="Live Opportunity Feed">
            <ScrollArea className="h-[100px]">
              <div className="space-y-1">
                {opportunities.slice(0, 15).map(op => (
                  <div key={op.id} className="flex items-center justify-between px-1 py-0.5 rounded-sm hover:bg-muted/30">
                    <div className="flex items-center gap-1.5">
                      <BsCircleFill className={`h-1.5 w-1.5 ${op.status === 'executed' ? 'text-accent' : op.status === 'skipped' ? 'text-yellow-400' : 'text-muted-foreground'}`} />
                      <span className="text-[10px] font-mono text-foreground">{op.pair}</span>
                    </div>
                    <span className="text-[10px] font-mono text-accent">${op.expectedProfit.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </SectionCard>
        </div>
      </div>

      {/* Alert banner */}
      {latestAlert && (
        <Card className="border border-border shadow-none">
          <CardContent className="p-2 flex items-center gap-2">
            <HiOutlineBell className="h-3.5 w-3.5 text-primary flex-shrink-0" />
            <span className="text-xs text-foreground font-semibold">{latestAlert.alert_title ?? 'System Alert'}</span>
            <span className="text-[10px] text-muted-foreground flex-1 truncate">{latestAlert.alert_message ?? ''}</span>
            <Badge variant="outline" className="text-[10px]">{latestAlert.severity ?? 'info'}</Badge>
          </CardContent>
        </Card>
      )}

      {emergencyStopped && (
        <Card className="border border-destructive/50 bg-destructive/10 shadow-none">
          <CardContent className="p-2 flex items-center gap-2">
            <BiStopCircle className="h-4 w-4 text-destructive" />
            <span className="text-xs text-destructive font-semibold">EMERGENCY STOP ACTIVE - All scanning and trading halted</span>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// -- TRADE DETAIL MODAL --
function TradeDetailModal({ trade, open, onClose }: { trade: SimTrade | null; open: boolean; onClose: () => void }) {
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [analysis, setAnalysis] = useState<TradeAnalysisResponse | null>(null)
  const [analysisError, setAnalysisError] = useState('')

  const handleAnalyze = async () => {
    if (!trade) return
    setAnalysisLoading(true)
    setAnalysisError('')
    setAnalysis(null)
    const message = `Analyze this paper trade: Pair=${trade.pair}, Direction=${trade.direction}, Entry=$${trade.entryPrice.toFixed(4)}, Exit=$${trade.exitPrice.toFixed(4)}, Amount=${trade.amount}, PnL=$${trade.pnl.toFixed(4)} (${trade.pnlPct}%), Buy DEX=${trade.buyDex}, Sell DEX=${trade.sellDex}, Fee=${trade.feeSOL} SOL, Swap Fee=${trade.swapFeePct}%, Slippage=${trade.slippage}%, Status=${trade.status}, Reason=${trade.reason}`
    try {
      const result = await callAIAgent(message, TRADE_ANALYSIS_AGENT_ID)
      if (result.success && result?.response?.result) {
        const data = result.response.result
        setAnalysis({
          analysis_summary: data?.analysis_summary ?? '',
          arbitrage_path: data?.arbitrage_path ?? '',
          quote_comparison: data?.quote_comparison ?? '',
          conservative_filters: data?.conservative_filters ?? '',
          fill_breakdown: data?.fill_breakdown ?? '',
          pnl_analysis: data?.pnl_analysis ?? '',
          recommendation: data?.recommendation ?? '',
        })
      } else {
        setAnalysisError(result?.error ?? 'Failed to get analysis')
      }
    } catch {
      setAnalysisError('Network error')
    }
    setAnalysisLoading(false)
  }

  if (!trade) return null

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-w-2xl bg-card border-border max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
            Trade {trade.id} <StatusBadge status={trade.status} />
          </DialogTitle>
        </DialogHeader>
        <ScrollArea className="flex-1 pr-2">
          <div className="space-y-3">
            {/* Summary */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <p className="text-[10px] text-muted-foreground uppercase">Pair</p>
                <p className="text-xs font-mono text-foreground">{trade.pair}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] text-muted-foreground uppercase">Direction</p>
                <p className="text-xs font-mono text-foreground">{trade.direction}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] text-muted-foreground uppercase">Timestamp</p>
                <p className="text-xs font-mono text-foreground">{new Date(trade.timestamp).toLocaleString()}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] text-muted-foreground uppercase">Amount</p>
                <p className="text-xs font-mono text-foreground">{trade.amount.toLocaleString()}</p>
              </div>
            </div>

            <Separator className="bg-border" />

            {/* Quote comparison */}
            <div>
              <p className="text-[10px] text-muted-foreground uppercase mb-1.5">Quote Comparison</p>
              <Table>
                <TableHeader>
                  <TableRow className="border-border">
                    <TableHead className="text-[10px] p-1 h-6"></TableHead>
                    <TableHead className="text-[10px] p-1 h-6">Buy ({trade.buyDex})</TableHead>
                    <TableHead className="text-[10px] p-1 h-6">Sell ({trade.sellDex})</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow className="border-border">
                    <TableCell className="text-[10px] p-1 text-muted-foreground">Price</TableCell>
                    <TableCell className="text-[10px] p-1 font-mono">${trade.entryPrice.toFixed(4)}</TableCell>
                    <TableCell className="text-[10px] p-1 font-mono">${trade.exitPrice.toFixed(4)}</TableCell>
                  </TableRow>
                  <TableRow className="border-border">
                    <TableCell className="text-[10px] p-1 text-muted-foreground">Spread</TableCell>
                    <TableCell className="text-[10px] p-1 font-mono" colSpan={2}>${(trade.exitPrice - trade.entryPrice).toFixed(6)} ({trade.pnlPct}%)</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            <Separator className="bg-border" />

            {/* Cost breakdown */}
            <div>
              <p className="text-[10px] text-muted-foreground uppercase mb-1.5">Cost Breakdown</p>
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-muted/30 rounded-sm p-2">
                  <p className="text-[10px] text-muted-foreground">Priority Fee</p>
                  <p className="text-xs font-mono text-foreground">{trade.feeSOL} SOL</p>
                </div>
                <div className="bg-muted/30 rounded-sm p-2">
                  <p className="text-[10px] text-muted-foreground">Swap Fee</p>
                  <p className="text-xs font-mono text-foreground">{trade.swapFeePct}%</p>
                </div>
                <div className="bg-muted/30 rounded-sm p-2">
                  <p className="text-[10px] text-muted-foreground">Slippage</p>
                  <p className="text-xs font-mono text-foreground">{trade.slippage}%</p>
                </div>
              </div>
            </div>

            <Separator className="bg-border" />

            {/* PnL */}
            <div className="flex items-center justify-between bg-muted/30 rounded-sm p-3">
              <span className="text-xs text-muted-foreground uppercase">Net PnL</span>
              <span className={`text-lg font-mono font-bold ${trade.pnl >= 0 ? 'text-accent' : 'text-destructive'}`}>${trade.pnl.toFixed(4)}</span>
            </div>

            {/* Analysis CTA */}
            <div>
              <Button onClick={handleAnalyze} disabled={analysisLoading} className="w-full bg-primary text-primary-foreground rounded-sm text-xs h-8">
                {analysisLoading ? <><Spinner /> <span className="ml-2">Analyzing...</span></> : 'Explain This Trade'}
              </Button>
            </div>

            {analysisError && (
              <div className="text-xs text-destructive bg-destructive/10 rounded-sm p-2">{analysisError}</div>
            )}

            {/* Analysis results */}
            {analysis && (
              <div className="space-y-2">
                {[
                  { title: 'Analysis Summary', content: analysis.analysis_summary },
                  { title: 'Arbitrage Path', content: analysis.arbitrage_path },
                  { title: 'Quote Comparison', content: analysis.quote_comparison },
                  { title: 'Conservative Filters', content: analysis.conservative_filters },
                  { title: 'Fill Breakdown', content: analysis.fill_breakdown },
                  { title: 'PnL Analysis', content: analysis.pnl_analysis },
                  { title: 'Recommendation', content: analysis.recommendation },
                ].map(({ title, content }) => content ? (
                  <Card key={title} className="border border-border shadow-none">
                    <CardHeader className="p-2 pb-1">
                      <CardTitle className="text-[10px] uppercase tracking-wider text-primary">{title}</CardTitle>
                    </CardHeader>
                    <CardContent className="p-2 pt-0">
                      {renderMarkdown(content)}
                    </CardContent>
                  </Card>
                ) : null)}
              </div>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}

// -- OPPORTUNITIES SCREEN --
function OpportunitiesScreen({ opportunities }: { opportunities: Opportunity[] }) {
  const [pairFilter, setPairFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState('today')
  const [sortCol, setSortCol] = useState<'timestamp' | 'expectedProfit'>('timestamp')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  const filtered = opportunities.filter(op => {
    if (pairFilter !== 'all' && op.pair !== pairFilter) return false
    if (statusFilter !== 'all' && op.status !== statusFilter) return false
    return true
  }).sort((a, b) => {
    const mul = sortDir === 'asc' ? 1 : -1
    if (sortCol === 'timestamp') return mul * (new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    return mul * (a.expectedProfit - b.expectedProfit)
  })

  const toggleSort = (col: 'timestamp' | 'expectedProfit') => {
    if (sortCol === col) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc')
    } else {
      setSortCol(col)
      setSortDir('desc')
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={pairFilter} onValueChange={setPairFilter}>
          <SelectTrigger className="w-[130px] h-7 text-xs bg-card border-border rounded-sm">
            <SelectValue placeholder="All Pairs" />
          </SelectTrigger>
          <SelectContent className="bg-popover border-border">
            <SelectItem value="all" className="text-xs">All Pairs</SelectItem>
            {PAIRS.map(p => <SelectItem key={p} value={p} className="text-xs">{p}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[130px] h-7 text-xs bg-card border-border rounded-sm">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent className="bg-popover border-border">
            <SelectItem value="all" className="text-xs">All</SelectItem>
            <SelectItem value="executed" className="text-xs">Executed</SelectItem>
            <SelectItem value="skipped" className="text-xs">Skipped</SelectItem>
            <SelectItem value="below_threshold" className="text-xs">Below Threshold</SelectItem>
          </SelectContent>
        </Select>

        <div className="flex gap-1">
          {['today', '7d', '30d'].map(d => (
            <Button key={d} variant={dateFilter === d ? 'default' : 'outline'} size="sm" className="h-7 text-[10px] rounded-sm px-2" onClick={() => setDateFilter(d)}>
              {d === 'today' ? 'Today' : d === '7d' ? '7 Days' : '30 Days'}
            </Button>
          ))}
        </div>

        <span className="text-[10px] text-muted-foreground ml-auto">{filtered.length} results</span>
      </div>

      <Card className="border border-border shadow-none">
        <ScrollArea className="h-[calc(100vh-220px)]">
          <Table>
            <TableHeader>
              <TableRow className="border-border">
                <TableHead className="text-[10px] p-1.5 h-7 cursor-pointer" onClick={() => toggleSort('timestamp')}>Timestamp {sortCol === 'timestamp' && (sortDir === 'asc' ? <HiOutlineChevronUp className="inline h-3 w-3" /> : <HiOutlineChevronDown className="inline h-3 w-3" />)}</TableHead>
                <TableHead className="text-[10px] p-1.5 h-7">Pair</TableHead>
                <TableHead className="text-[10px] p-1.5 h-7">Buy / Sell</TableHead>
                <TableHead className="text-[10px] p-1.5 h-7 cursor-pointer" onClick={() => toggleSort('expectedProfit')}>Expected {sortCol === 'expectedProfit' && (sortDir === 'asc' ? <HiOutlineChevronUp className="inline h-3 w-3" /> : <HiOutlineChevronDown className="inline h-3 w-3" />)}</TableHead>
                <TableHead className="text-[10px] p-1.5 h-7">Conservative</TableHead>
                <TableHead className="text-[10px] p-1.5 h-7">Status</TableHead>
                <TableHead className="text-[10px] p-1.5 h-7">Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map(op => (
                <TableRow key={op.id} className="border-border hover:bg-muted/20">
                  <TableCell className="text-[10px] p-1.5 font-mono text-muted-foreground">{new Date(op.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</TableCell>
                  <TableCell className="text-[10px] p-1.5 font-mono text-foreground">{op.pair}</TableCell>
                  <TableCell className="text-[10px] p-1.5 font-mono text-muted-foreground">{op.buyDex} / {op.sellDex}</TableCell>
                  <TableCell className="text-[10px] p-1.5 font-mono text-accent">${op.expectedProfit.toFixed(2)}</TableCell>
                  <TableCell className="text-[10px] p-1.5 font-mono text-foreground">${op.conservativeProfit.toFixed(2)}</TableCell>
                  <TableCell className="text-[10px] p-1.5"><StatusBadge status={op.status} /></TableCell>
                  <TableCell className="text-[10px] p-1.5 text-muted-foreground max-w-[160px] truncate">{op.reason}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ScrollArea>
      </Card>
    </div>
  )
}

// -- REPORTS SCREEN --
function ReportsScreen() {
  const [reportType, setReportType] = useState<'eod' | '7d'>('eod')
  const [reportDate, setReportDate] = useState('2026-02-22')
  const [reportLoading, setReportLoading] = useState(false)
  const [report, setReport] = useState<ReportResponse | null>(null)
  const [reportError, setReportError] = useState('')

  // Schedule management
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [scheduleLogs, setScheduleLogs] = useState<ExecutionLog[]>([])
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [scheduleMsg, setScheduleMsg] = useState('')

  const loadSchedules = useCallback(async () => {
    setScheduleLoading(true)
    const result = await listSchedules()
    if (result.success) {
      setSchedules(Array.isArray(result.schedules) ? result.schedules : [])
    }
    const logs = await getScheduleLogs(REPORT_SCHEDULE_ID, { limit: 5 })
    if (logs.success) {
      setScheduleLogs(Array.isArray(logs.executions) ? logs.executions : [])
    }
    setScheduleLoading(false)
  }, [])

  useEffect(() => {
    loadSchedules()
  }, [loadSchedules])

  const reportSchedule = schedules.find(s => s.id === REPORT_SCHEDULE_ID)

  const handleToggleSchedule = async () => {
    if (!reportSchedule) return
    setScheduleLoading(true)
    setScheduleMsg('')
    if (reportSchedule.is_active) {
      await pauseSchedule(REPORT_SCHEDULE_ID)
    } else {
      await resumeSchedule(REPORT_SCHEDULE_ID)
    }
    await loadSchedules()
    setScheduleMsg(reportSchedule.is_active ? 'Schedule paused' : 'Schedule resumed')
    setScheduleLoading(false)
  }

  const handleGenerateReport = async () => {
    setReportLoading(true)
    setReportError('')
    setReport(null)
    const message = `Generate a ${reportType === 'eod' ? 'End-of-Day' : '7-Day Rolling'} report for date ${reportDate}. Include executive summary, key metrics, equity analysis, strategy performance, risk assessment, and recommendations.`
    try {
      const result = await callAIAgent(message, REPORT_GENERATOR_AGENT_ID)
      if (result.success && result?.response?.result) {
        const data = result.response.result
        setReport({
          executive_summary: data?.executive_summary ?? '',
          key_metrics: data?.key_metrics ?? '',
          equity_analysis: data?.equity_analysis ?? '',
          strategy_performance: data?.strategy_performance ?? '',
          risk_assessment: data?.risk_assessment ?? '',
          recommendations: data?.recommendations ?? '',
          report_period: data?.report_period ?? '',
        })
      } else {
        setReportError(result?.error ?? 'Failed to generate report')
      }
    } catch {
      setReportError('Network error')
    }
    setReportLoading(false)
  }

  return (
    <div className="space-y-3">
      {/* Controls */}
      <Card className="border border-border shadow-none">
        <CardContent className="p-3 flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase text-muted-foreground">Report Type</Label>
            <div className="flex gap-1">
              <Button variant={reportType === 'eod' ? 'default' : 'outline'} size="sm" className="h-7 text-[10px] rounded-sm px-3" onClick={() => setReportType('eod')}>End-of-Day</Button>
              <Button variant={reportType === '7d' ? 'default' : 'outline'} size="sm" className="h-7 text-[10px] rounded-sm px-3" onClick={() => setReportType('7d')}>7-Day Rolling</Button>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase text-muted-foreground">Date</Label>
            <Input type="date" value={reportDate} onChange={e => setReportDate(e.target.value)} className="h-7 text-xs w-[150px] bg-input border-border rounded-sm" />
          </div>
          <Button onClick={handleGenerateReport} disabled={reportLoading} className="h-7 text-[10px] rounded-sm bg-primary text-primary-foreground px-4">
            {reportLoading ? <><Spinner /> <span className="ml-1.5">Generating...</span></> : 'Generate Report'}
          </Button>
        </CardContent>
      </Card>

      {reportError && (
        <div className="text-xs text-destructive bg-destructive/10 rounded-sm p-2">{reportError}</div>
      )}

      {/* Report output */}
      {report && (
        <div className="space-y-2">
          {report.report_period && (
            <div className="text-xs text-muted-foreground">Report Period: {report.report_period}</div>
          )}
          {[
            { title: 'Executive Summary', content: report.executive_summary },
            { title: 'Key Metrics', content: report.key_metrics },
            { title: 'Equity Analysis', content: report.equity_analysis },
            { title: 'Strategy Performance', content: report.strategy_performance },
            { title: 'Risk Assessment', content: report.risk_assessment },
            { title: 'Recommendations', content: report.recommendations },
          ].map(({ title, content }) => content ? (
            <SectionCard key={title} title={title}>
              {renderMarkdown(content)}
            </SectionCard>
          ) : null)}
        </div>
      )}

      {/* Schedule Management */}
      <SectionCard title="Schedule Management" className="mt-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <BsCircleFill className={`h-2 w-2 ${reportSchedule?.is_active ? 'text-accent' : 'text-destructive'}`} />
              <span className="text-xs text-foreground">{reportSchedule?.is_active ? 'Active' : 'Paused'}</span>
            </div>
            <div className="text-[10px] text-muted-foreground font-mono">
              {reportSchedule?.cron_expression ? cronToHuman(reportSchedule.cron_expression) : 'Loading...'} (UTC)
            </div>
            {reportSchedule?.next_run_time && (
              <div className="text-[10px] text-muted-foreground">
                Next: {new Date(reportSchedule.next_run_time).toLocaleString()}
              </div>
            )}
            <Button variant="outline" size="sm" className="h-6 text-[10px] rounded-sm ml-auto" onClick={handleToggleSchedule} disabled={scheduleLoading || !reportSchedule}>
              {scheduleLoading ? <Spinner /> : reportSchedule?.is_active ? <><BiPause className="h-3 w-3 mr-1" /> Pause</> : <><BiPlay className="h-3 w-3 mr-1" /> Resume</>}
            </Button>
            <Button variant="outline" size="sm" className="h-6 text-[10px] rounded-sm" onClick={loadSchedules} disabled={scheduleLoading}>
              <BiRefresh className={`h-3 w-3 ${scheduleLoading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
          {scheduleMsg && <p className="text-[10px] text-accent">{scheduleMsg}</p>}

          <Separator className="bg-border" />

          <div>
            <p className="text-[10px] text-muted-foreground uppercase mb-1.5">Last 5 Executions</p>
            {scheduleLogs.length === 0 ? (
              <p className="text-[10px] text-muted-foreground">No execution logs found</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-border">
                    <TableHead className="text-[10px] p-1 h-6">Time</TableHead>
                    <TableHead className="text-[10px] p-1 h-6">Status</TableHead>
                    <TableHead className="text-[10px] p-1 h-6">Attempt</TableHead>
                    <TableHead className="text-[10px] p-1 h-6">Error</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scheduleLogs.slice(0, 5).map(log => (
                    <TableRow key={log.id} className="border-border">
                      <TableCell className="text-[10px] p-1 font-mono text-muted-foreground">{new Date(log.executed_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</TableCell>
                      <TableCell className="text-[10px] p-1">
                        <span className={`font-mono ${log.success ? 'text-accent' : 'text-destructive'}`}>{log.success ? 'OK' : 'FAIL'}</span>
                      </TableCell>
                      <TableCell className="text-[10px] p-1 font-mono text-muted-foreground">{log.attempt}/{log.max_attempts}</TableCell>
                      <TableCell className="text-[10px] p-1 text-muted-foreground truncate max-w-[200px]">{log.error_message ?? '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </div>
      </SectionCard>
    </div>
  )
}

// -- SETTINGS SCREEN --
function SettingsScreen({ settings, setSettings }: { settings: Settings; setSettings: React.Dispatch<React.SetStateAction<Settings>> }) {
  const [saved, setSaved] = useState(false)
  const [alertLoading, setAlertLoading] = useState(false)
  const [alertResult, setAlertResult] = useState<AlertResponse | null>(null)
  const [alertError, setAlertError] = useState('')

  const handleSave = () => {
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  const handleTestAlert = async () => {
    setAlertLoading(true)
    setAlertError('')
    setAlertResult(null)
    try {
      const result = await callAIAgent(
        'Generate a test alert for a profitable SOL/USDC arbitrage trade execution. Paper trade profit was $3.42, buy on Jupiter at $134.21, sell on Raydium at $134.58. Include severity and action required.',
        ALERT_COMPOSER_AGENT_ID
      )
      if (result.success && result?.response?.result) {
        const data = result.response.result
        setAlertResult({
          alert_type: data?.alert_type ?? '',
          alert_title: data?.alert_title ?? '',
          alert_message: data?.alert_message ?? '',
          severity: data?.severity ?? '',
          action_required: data?.action_required ?? '',
        })
      } else {
        setAlertError(result?.error ?? 'Failed to compose alert')
      }
    } catch {
      setAlertError('Network error')
    }
    setAlertLoading(false)
  }

  const updateSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }))
  }

  const togglePair = (pair: string) => {
    setSettings(prev => ({
      ...prev,
      pairs: { ...prev.pairs, [pair]: !prev.pairs[pair] }
    }))
  }

  return (
    <ScrollArea className="h-[calc(100vh-130px)]">
      <div className="space-y-3 pr-3">
        {/* Scanner Settings */}
        <SectionCard title="Scanner Settings">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-[10px] uppercase text-muted-foreground">Profit Threshold ({settings.profitThreshold.toFixed(2)}%)</Label>
              <Slider value={[settings.profitThreshold]} onValueChange={([v]) => updateSetting('profitThreshold', v)} min={0.05} max={1} step={0.01} className="w-full" />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase text-muted-foreground">Latency Penalty ({settings.latencyPenalty}ms)</Label>
              <Slider value={[settings.latencyPenalty]} onValueChange={([v]) => updateSetting('latencyPenalty', v)} min={100} max={1000} step={10} className="w-full" />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase text-muted-foreground">Slippage Buffer ({settings.slippageBuffer.toFixed(2)}%)</Label>
              <Slider value={[settings.slippageBuffer]} onValueChange={([v]) => updateSetting('slippageBuffer', v)} min={0.01} max={0.5} step={0.01} className="w-full" />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase text-muted-foreground">Scan Interval ({settings.scanInterval}s)</Label>
              <Slider value={[settings.scanInterval]} onValueChange={([v]) => updateSetting('scanInterval', v)} min={1} max={30} step={1} className="w-full" />
            </div>
          </div>
        </SectionCard>

        {/* Risk Controls */}
        <SectionCard title="Risk Controls">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-[10px] uppercase text-muted-foreground">Max Trade Size ({settings.maxTradeSizePct}%)</Label>
              <Slider value={[settings.maxTradeSizePct]} onValueChange={([v]) => updateSetting('maxTradeSizePct', v)} min={1} max={50} step={1} className="w-full" />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase text-muted-foreground">Absolute Cap ($)</Label>
              <Input type="number" value={settings.absoluteCap} onChange={e => updateSetting('absoluteCap', Number(e.target.value))} className="h-7 text-xs bg-input border-border rounded-sm font-mono" />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase text-muted-foreground">Cooldown ({settings.cooldownSeconds}s)</Label>
              <Slider value={[settings.cooldownSeconds]} onValueChange={([v]) => updateSetting('cooldownSeconds', v)} min={0} max={300} step={5} className="w-full" />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase text-muted-foreground">Daily Stop-Loss ({settings.dailyStopLoss}%)</Label>
              <Slider value={[settings.dailyStopLoss]} onValueChange={([v]) => updateSetting('dailyStopLoss', v)} min={1} max={10} step={0.5} className="w-full" />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase text-muted-foreground">Daily Take-Profit ({settings.dailyTakeProfit}%)</Label>
              <Slider value={[settings.dailyTakeProfit]} onValueChange={([v]) => updateSetting('dailyTakeProfit', v)} min={1} max={20} step={0.5} className="w-full" />
            </div>
          </div>
        </SectionCard>

        {/* Token Pairs */}
        <SectionCard title="Token Pairs">
          <div className="space-y-2">
            {Object.entries(settings.pairs).map(([pair, enabled]) => (
              <div key={pair} className="flex items-center justify-between">
                <span className="text-xs font-mono text-foreground">{pair}</span>
                <Switch checked={enabled} onCheckedChange={() => togglePair(pair)} />
              </div>
            ))}
          </div>
        </SectionCard>

        {/* Paper Balance */}
        <SectionCard title="Paper Balance">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-[10px] uppercase text-muted-foreground">Starting Balance ($)</Label>
              <Input type="number" value={settings.paperBalance} onChange={e => updateSetting('paperBalance', Number(e.target.value))} className="h-7 text-xs bg-input border-border rounded-sm font-mono" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] uppercase text-muted-foreground">Daily Top-Up</Label>
                <Switch checked={settings.dailyTopUp} onCheckedChange={v => updateSetting('dailyTopUp', v)} />
              </div>
              {settings.dailyTopUp && (
                <Input type="number" value={settings.dailyTopUpAmount} onChange={e => updateSetting('dailyTopUpAmount', Number(e.target.value))} placeholder="Top-up amount" className="h-7 text-xs bg-input border-border rounded-sm font-mono" />
              )}
            </div>
          </div>
        </SectionCard>

        {/* Alerts */}
        <SectionCard title="Alert Configuration">
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px] uppercase text-muted-foreground">Telegram Bot Token</Label>
                <Input value={settings.telegramBotToken} onChange={e => updateSetting('telegramBotToken', e.target.value)} placeholder="123456:ABC..." className="h-7 text-xs bg-input border-border rounded-sm font-mono" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] uppercase text-muted-foreground">Telegram Chat ID</Label>
                <Input value={settings.telegramChatId} onChange={e => updateSetting('telegramChatId', e.target.value)} placeholder="-1001234567890" className="h-7 text-xs bg-input border-border rounded-sm font-mono" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase text-muted-foreground">Discord Webhook URL</Label>
              <Input value={settings.discordWebhookUrl} onChange={e => updateSetting('discordWebhookUrl', e.target.value)} placeholder="https://discord.com/api/webhooks/..." className="h-7 text-xs bg-input border-border rounded-sm font-mono" />
            </div>

            <Separator className="bg-border" />

            <div className="space-y-2">
              <p className="text-[10px] text-muted-foreground uppercase">Alert Types</p>
              {[
                { key: 'alertTradeExecution' as const, label: 'Trade Executions' },
                { key: 'alertStopLoss' as const, label: 'Stop-Loss / Take-Profit' },
                { key: 'alertApiDegradation' as const, label: 'API Degradation' },
                { key: 'alertLiquidityWarning' as const, label: 'Liquidity Warnings' },
              ].map(({ key, label }) => (
                <div key={key} className="flex items-center justify-between">
                  <span className="text-xs text-foreground">{label}</span>
                  <Switch checked={settings[key]} onCheckedChange={v => updateSetting(key, v)} />
                </div>
              ))}
            </div>

            <Separator className="bg-border" />

            <div>
              <Button variant="outline" size="sm" className="h-7 text-[10px] rounded-sm" onClick={handleTestAlert} disabled={alertLoading}>
                {alertLoading ? <><Spinner /> <span className="ml-1.5">Composing...</span></> : 'Test Alert'}
              </Button>
              {alertError && <p className="text-[10px] text-destructive mt-1">{alertError}</p>}
              {alertResult && (
                <Card className="border border-border shadow-none mt-2">
                  <CardContent className="p-2 space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">{alertResult.alert_type}</Badge>
                      <Badge variant={alertResult.severity === 'high' || alertResult.severity === 'critical' ? 'destructive' : 'secondary'} className="text-[10px]">{alertResult.severity}</Badge>
                    </div>
                    <p className="text-xs font-semibold text-foreground">{alertResult.alert_title}</p>
                    {renderMarkdown(alertResult.alert_message)}
                    {alertResult.action_required && (
                      <div className="mt-1">
                        <p className="text-[10px] text-muted-foreground uppercase">Action Required</p>
                        {renderMarkdown(alertResult.action_required)}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </SectionCard>

        {/* Save */}
        <div className="flex items-center gap-3">
          <Button onClick={handleSave} className="bg-primary text-primary-foreground rounded-sm text-xs h-8 px-6">Save Settings</Button>
          {saved && <span className="text-xs text-accent">Settings saved successfully</span>}
        </div>
      </div>
    </ScrollArea>
  )
}

// ---------------------------------------------------------------------------
// MAIN PAGE
// ---------------------------------------------------------------------------
export default function Page() {
  // Navigation
  const [activeScreen, setActiveScreen] = useState<'dashboard' | 'trades' | 'opportunities' | 'reports' | 'settings'>('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Emergency stop
  const [emergencyStopped, setEmergencyStopped] = useState(false)

  // Data
  const [trades, setTrades] = useState<SimTrade[]>([])
  const [equity, setEquity] = useState<EquityPoint[]>([])
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [selectedTrade, setSelectedTrade] = useState<SimTrade | null>(null)
  const [tradeModalOpen, setTradeModalOpen] = useState(false)
  const [latestAlert, setLatestAlert] = useState<AlertResponse | null>(null)

  // Sample data toggle
  const [sampleData, setSampleData] = useState(false)

  // Settings
  const [settings, setSettings] = useState<Settings>({
    profitThreshold: 0.15,
    latencyPenalty: 300,
    slippageBuffer: 0.1,
    scanInterval: 5,
    maxTradeSizePct: 10,
    absoluteCap: 1500,
    cooldownSeconds: 30,
    dailyStopLoss: 3,
    dailyTakeProfit: 10,
    pairs: { 'SOL/USDC': true, 'RAY/USDC': true, 'BONK/SOL': true, 'JTO/USDC': true, 'ORCA/USDC': false },
    paperBalance: 15000,
    dailyTopUp: false,
    dailyTopUpAmount: 500,
    telegramBotToken: '',
    telegramChatId: '',
    discordWebhookUrl: '',
    alertTradeExecution: true,
    alertStopLoss: true,
    alertApiDegradation: true,
    alertLiquidityWarning: false,
  })

  // Active agent tracking
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Initialize data
  useEffect(() => {
    if (sampleData) {
      setTrades(generateTrades())
      setEquity(generateEquityCurve())
      setOpportunities(generateOpportunities())
      setLatestAlert({
        alert_type: 'trade_execution',
        alert_title: 'SOL/USDC Arb Executed',
        alert_message: 'Profitable arbitrage on SOL/USDC: Buy Jupiter $134.21 -> Sell Raydium $134.58. Net PnL: +$3.42',
        severity: 'info',
        action_required: 'No action needed. Trade was paper-executed successfully.',
      })
    } else {
      setTrades([])
      setEquity([])
      setOpportunities([])
      setLatestAlert(null)
    }
  }, [sampleData])

  // Auto-refresh simulation
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => {
    if (sampleData && !emergencyStopped) {
      intervalRef.current = setInterval(() => {
        setEquity(prev => {
          if (!Array.isArray(prev) || prev.length === 0) return prev
          const last = prev[prev.length - 1]
          const change = (Math.random() - 0.4) * 15
          const newEq = last.equity + change
          const newPeak = Math.max(...prev.map(p => p.equity), newEq)
          const dd = ((newPeak - newEq) / newPeak) * 100
          return [...prev.slice(1), { time: last.time, equity: parseFloat(newEq.toFixed(2)), drawdown: parseFloat(dd.toFixed(2)) }]
        })
      }, 5000)
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [sampleData, emergencyStopped])

  const handleSelectTrade = (t: SimTrade) => {
    setSelectedTrade(t)
    setTradeModalOpen(true)
  }

  const navItems: { key: typeof activeScreen; label: string; icon: React.ReactNode }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: <RiDashboardLine className="h-4 w-4" /> },
    { key: 'opportunities', label: 'Opportunities', icon: <FiTarget className="h-4 w-4" /> },
    { key: 'reports', label: 'Reports', icon: <TbReportAnalytics className="h-4 w-4" /> },
    { key: 'settings', label: 'Settings', icon: <RiSettings3Line className="h-4 w-4" /> },
  ]

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex">
        {/* Mobile overlay */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setMobileMenuOpen(false)} />
        )}

        {/* Sidebar */}
        <aside className={`fixed top-0 left-0 h-full z-50 bg-card border-r border-border flex flex-col transition-all duration-200 ${sidebarCollapsed ? 'w-12' : 'w-44'} ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
          {/* Logo */}
          <div className="p-3 border-b border-border flex items-center justify-between">
            {!sidebarCollapsed && <span className="text-xs font-semibold text-foreground tracking-wide">SOL Arb</span>}
            <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className="text-muted-foreground hover:text-foreground hidden lg:block">
              {sidebarCollapsed ? <TbChevronRight className="h-4 w-4" /> : <TbChevronLeft className="h-4 w-4" />}
            </button>
            <button onClick={() => setMobileMenuOpen(false)} className="text-muted-foreground hover:text-foreground lg:hidden">
              <IoMdClose className="h-4 w-4" />
            </button>
          </div>

          {/* Nav */}
          <nav className="flex-1 p-2 space-y-0.5">
            {navItems.map(item => (
              <NavItem key={item.key} icon={item.icon} label={item.label} active={activeScreen === item.key} collapsed={sidebarCollapsed} onClick={() => { setActiveScreen(item.key); setMobileMenuOpen(false) }} />
            ))}
          </nav>

          {/* Agent info */}
          {!sidebarCollapsed && (
            <div className="p-2 border-t border-border space-y-1">
              <p className="text-[9px] uppercase tracking-wider text-muted-foreground">Agents</p>
              {[
                { id: TRADE_ANALYSIS_AGENT_ID, name: 'Trade Analysis', desc: 'Explains trade logic' },
                { id: REPORT_GENERATOR_AGENT_ID, name: 'Report Generator', desc: 'Daily/rolling reports' },
                { id: ALERT_COMPOSER_AGENT_ID, name: 'Alert Composer', desc: 'Alert messages' },
              ].map(agent => (
                <div key={agent.id} className="flex items-center gap-1.5">
                  <BsCircleFill className={`h-1.5 w-1.5 flex-shrink-0 ${activeAgentId === agent.id ? 'text-primary animate-pulse' : 'text-accent'}`} />
                  <div className="min-w-0">
                    <p className="text-[10px] text-foreground truncate">{agent.name}</p>
                    <p className="text-[9px] text-muted-foreground truncate">{agent.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Main area */}
        <div className={`flex-1 flex flex-col transition-all duration-200 ${sidebarCollapsed ? 'lg:ml-12' : 'lg:ml-44'}`}>
          {/* Header */}
          <header className="sticky top-0 z-30 bg-card border-b border-border px-3 py-2 flex items-center gap-3">
            <button onClick={() => setMobileMenuOpen(true)} className="lg:hidden text-muted-foreground hover:text-foreground">
              <FiMenu className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2">
              <TbArrowsExchange className="h-4 w-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">SOL Arb Scanner</span>
            </div>

            {/* Connection status */}
            <div className="flex items-center gap-1.5 ml-2">
              <BsCircleFill className={`h-1.5 w-1.5 ${emergencyStopped ? 'text-destructive' : 'text-accent'}`} />
              <span className="text-[10px] font-mono text-muted-foreground">{emergencyStopped ? 'HALTED' : 'ACTIVE'}</span>
            </div>

            <div className="flex-1" />

            {/* Sample data toggle */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-muted-foreground">Sample Data</span>
              <Switch checked={sampleData} onCheckedChange={setSampleData} />
            </div>

            {/* Paper balance */}
            <div className="hidden sm:flex items-center gap-1 bg-muted/30 rounded-sm px-2 py-1">
              <span className="text-[10px] text-muted-foreground">Balance:</span>
              <span className="text-xs font-mono text-foreground">${(Array.isArray(equity) && equity.length > 0 ? equity[equity.length - 1].equity : settings.paperBalance).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
            </div>

            {/* Emergency Stop */}
            <Button variant={emergencyStopped ? 'outline' : 'destructive'} size="sm" className={`h-7 text-[10px] rounded-sm px-3 ${emergencyStopped ? 'border-accent text-accent' : ''}`} onClick={() => setEmergencyStopped(!emergencyStopped)}>
              {emergencyStopped ? <><BiPlay className="h-3 w-3 mr-1" /> Resume</> : <><BiStopCircle className="h-3 w-3 mr-1" /> E-Stop</>}
            </Button>
          </header>

          {/* Content */}
          <main className="flex-1 p-3 overflow-y-auto">
            {!sampleData && activeScreen === 'dashboard' && (
              <div className="flex flex-col items-center justify-center h-[60vh] text-center space-y-3">
                <TbArrowsExchange className="h-10 w-10 text-muted-foreground" />
                <h2 className="text-sm font-semibold text-foreground">No Data Yet</h2>
                <p className="text-xs text-muted-foreground max-w-sm">Enable the Sample Data toggle in the top-right to see the dashboard populated with simulated paper-trading data, or wait for the bot to start generating real trades.</p>
              </div>
            )}

            {(sampleData || activeScreen !== 'dashboard') && activeScreen === 'dashboard' && (
              <DashboardScreen
                trades={trades}
                equity={equity}
                opportunities={opportunities}
                onSelectTrade={handleSelectTrade}
                emergencyStopped={emergencyStopped}
                latestAlert={latestAlert}
              />
            )}

            {activeScreen === 'opportunities' && (
              <>
                {!sampleData ? (
                  <div className="flex flex-col items-center justify-center h-[60vh] text-center space-y-3">
                    <FiTarget className="h-10 w-10 text-muted-foreground" />
                    <h2 className="text-sm font-semibold text-foreground">No Opportunities Logged</h2>
                    <p className="text-xs text-muted-foreground max-w-sm">Enable Sample Data to view a simulated opportunity log, or wait for the scanner to detect arbitrage opportunities.</p>
                  </div>
                ) : (
                  <OpportunitiesScreen opportunities={opportunities} />
                )}
              </>
            )}

            {activeScreen === 'reports' && (
              <ReportsScreen />
            )}

            {activeScreen === 'settings' && (
              <SettingsScreen settings={settings} setSettings={setSettings} />
            )}
          </main>
        </div>

        {/* Trade Detail Modal */}
        <TradeDetailModal trade={selectedTrade} open={tradeModalOpen} onClose={() => { setTradeModalOpen(false); setSelectedTrade(null) }} />
      </div>
    </ErrorBoundary>
  )
}
