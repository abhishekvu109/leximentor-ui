import { useMemo, useState } from "react";
import {
    PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Treemap,
    ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid,
} from "recharts";
import {
    AlertOctagon, AlertTriangle, AlertCircle, Info, CheckCircle2, ArrowDownRight, ArrowUpRight, Minus,
    CalendarClock, ChevronDown, ChevronUp, ShieldCheck,
} from "lucide-react";
import {
    ASSET_CLASSES, CLASS_LABELS, LIQUIDITY_ORDER, LIQUIDITY_LABELS, LIQUIDITY_HINTS, SEVERITY,
    classColor, chartChrome, dominantClass, formatINR, formatPct, formatDate, humanize,
} from "./wealthKit";

// ---------------------------------------------------------------- shared bits

const TooltipBox = ({ children }) => (
    <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-700 rounded-xl shadow-xl px-3 py-2 text-xs">
        {children}
    </div>
);

const Dot = ({ color, size = 10 }) => (
    <span className="inline-block rounded-full shrink-0" style={{ width: size, height: size, background: color }} aria-hidden />
);

const Empty = ({ children }) => (
    <p className="text-sm text-gray-400 dark:text-gray-500 py-6 text-center">{children}</p>
);

// ---------------------------------------------------------------- hero + tiles

export const NetWorthHero = ({ summary }) => {
    const change = summary.netWorthChangeSinceLastSnapshot;
    const up = change > 0;
    return (
        <div className="relative overflow-hidden rounded-3xl p-6 md:p-8 bg-gradient-to-br from-indigo-600 to-indigo-800 text-white shadow-xl shadow-indigo-100 dark:shadow-none">
            <p className="text-[11px] font-black uppercase tracking-[0.2em] text-indigo-200">Net worth</p>
            <p className="mt-2 text-4xl sm:text-5xl 2xl:text-6xl font-black tracking-tight break-words">{formatINR(summary.netWorth)}</p>
            {change != null && (
                <p className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-indigo-100">
                    {up ? <ArrowUpRight size={16} /> : change < 0 ? <ArrowDownRight size={16} /> : <Minus size={16} />}
                    {formatINR(Math.abs(change), { compact: true })} {up ? "up" : change < 0 ? "down" : ""} since {formatDate(summary.lastSnapshotDate)}
                </p>
            )}
            <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-white/15 pt-5">
                {[
                    ["Assets", formatINR(summary.totalAssets, { compact: true })],
                    ["Liabilities", formatINR(summary.totalLiabilities, { compact: true })],
                    ["Unrealised gain", formatINR(summary.unrealizedGain, { compact: true }),
                        summary.unrealizedGainPercent != null ? `${summary.unrealizedGainPercent >= 0 ? "+" : ""}${formatPct(summary.unrealizedGainPercent)} on cost` : null],
                ].map(([k, v, sub]) => (
                    <div key={k} className="min-w-0">
                        <dt className="text-[10px] font-black uppercase tracking-widest text-indigo-200">{k}</dt>
                        <dd className="text-base md:text-lg font-black truncate">{v}</dd>
                        {sub && <dd className="text-[11px] font-bold text-indigo-200">{sub}</dd>}
                    </div>
                ))}
            </dl>
        </div>
    );
};

export const StatTile = ({ label, value, sub, icon: Icon, tone = "indigo" }) => {
    const tones = {
        indigo: "text-indigo-600 bg-indigo-50 dark:bg-indigo-500/10 dark:text-indigo-400",
        emerald: "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400",
        amber: "text-amber-600 bg-amber-50 dark:bg-amber-500/10 dark:text-amber-400",
        rose: "text-rose-600 bg-rose-50 dark:bg-rose-500/10 dark:text-rose-400",
    };
    return (
        <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400">{label}</span>
                {Icon && <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${tones[tone]}`}><Icon size={16} /></span>}
            </div>
            <p className="text-2xl font-black text-gray-900 dark:text-white">{value}</p>
            {sub && <p className="text-xs font-semibold text-gray-400 dark:text-gray-500 -mt-2">{sub}</p>}
        </div>
    );
};

// ---------------------------------------------------------------- allocation

export const AllocationDonut = ({ allocation, total, theme }) => {
    const chrome = chartChrome(theme);
    const data = ASSET_CLASSES
        .map((c) => allocation.find((a) => a.assetClass === c))
        .filter((a) => a && a.amount > 0)
        .map((a) => ({ key: a.assetClass, name: CLASS_LABELS[a.assetClass], value: a.amount, pct: a.percentOfTotal }));
    if (!data.length) return <Empty>Add assets to see your allocation.</Empty>;
    return (
        <div className="flex flex-col items-center gap-5">
            <div className="relative w-44 h-44 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie data={data} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="100%" startAngle={90} endAngle={-270}
                            stroke={chrome.surface} strokeWidth={2} isAnimationActive={false}>
                            {data.map((d) => <Cell key={d.key} fill={classColor(d.key, theme)} />)}
                        </Pie>
                        <Tooltip content={({ active, payload }) => active && payload?.[0] ? (
                            <TooltipBox>
                                <p className="font-black text-gray-900 dark:text-white">{payload[0].payload.name}</p>
                                <p className="text-gray-600 dark:text-gray-300">{formatINR(payload[0].value)} · {formatPct(payload[0].payload.pct)}</p>
                            </TooltipBox>
                        ) : null} />
                    </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Assets</span>
                    <span className="text-lg font-black text-gray-900 dark:text-white">{formatINR(total, { compact: true })}</span>
                </div>
            </div>
            <ul className="flex-1 w-full space-y-2">
                {data.map((d) => (
                    <li key={d.key} className="flex items-center gap-3 text-sm">
                        <Dot color={classColor(d.key, theme)} />
                        <span className="flex-1 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">{d.name}</span>
                        <span className="tabular-nums text-gray-500 dark:text-gray-400 whitespace-nowrap">{formatINR(d.value, { compact: true })}</span>
                        <span className="tabular-nums w-14 text-right font-black text-gray-900 dark:text-white">{formatPct(d.pct)}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
};

/** Actual share of the core portfolio vs target, with a marker for the target. */
export const TargetBars = ({ allocation, target, rebalance, theme, band = 5 }) => {
    const core = allocation.filter((a) => ["EQUITY", "DEBT", "GOLD"].includes(a.assetClass));
    return (
        <div className="space-y-5">
            {core.map((a) => {
                const action = rebalance?.find((r) => r.assetClass === a.assetClass);
                const drift = a.driftPercent ?? 0;
                const inBand = Math.abs(drift) <= band;
                return (
                    <div key={a.assetClass}>
                        <div className="flex items-baseline justify-between gap-2 text-sm">
                            <span className="flex items-center gap-2 font-bold text-gray-800 dark:text-gray-100">
                                <Dot color={classColor(a.assetClass, theme)} /> {CLASS_LABELS[a.assetClass]}
                            </span>
                            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 tabular-nums">
                                <span className="font-black text-gray-900 dark:text-white">{formatPct(a.percentOfPortfolio, 0)}</span> vs {formatPct(a.targetPercent, 0)} target
                            </span>
                        </div>
                        <div className="relative mt-2 h-3 rounded-full bg-gray-100 dark:bg-gray-700/70">
                            <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, a.percentOfPortfolio || 0)}%`, background: classColor(a.assetClass, theme) }} />
                            <div className="absolute -top-1 -bottom-1 w-0.5 bg-gray-900 dark:bg-white rounded" style={{ left: `${Math.min(100, a.targetPercent || 0)}%` }}
                                title={`Target ${formatPct(a.targetPercent, 0)}`} aria-hidden />
                        </div>
                        <p className="mt-1.5 text-[11px] font-semibold flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
                            {inBand
                                ? <><CheckCircle2 size={12} className="text-[#0ca30c]" /> On target (within ±{band} pts)</>
                                : drift < 0
                                    ? <><ArrowUpRight size={12} className="text-indigo-500" /> Under by {formatPct(Math.abs(drift), 0)} — add {formatINR(Math.abs(action?.delta || 0), { compact: true })}</>
                                    : <><ArrowDownRight size={12} className="text-amber-500" /> Over by {formatPct(drift, 0)} ({formatINR(Math.abs(action?.delta || 0), { compact: true })})</>}
                        </p>
                    </div>
                );
            })}
            {target?.basis && <p className="text-[11px] text-gray-400 dark:text-gray-500 leading-snug pt-1 border-t border-gray-50 dark:border-gray-700">{target.basis}</p>}
        </div>
    );
};

// ---------------------------------------------------------------- holdings map

const TreemapCell = (props) => {
    const { x, y, width, height, name, value, cls, theme, surface } = props;
    if (width <= 0 || height <= 0 || !cls) return null;
    const showName = width > 70 && height > 34;
    const showValue = width > 70 && height > 52;
    return (
        <g>
            <rect x={x} y={y} width={width} height={height} rx={6} fill={classColor(cls, theme)} stroke={surface} strokeWidth={2} />
            {showName && (
                <text x={x + 10} y={y + 20} fill="#fff" fontSize={12} fontWeight={800} style={{ pointerEvents: "none" }}>
                    {name.length > Math.floor(width / 7.5) ? `${name.slice(0, Math.max(3, Math.floor(width / 7.5) - 1))}…` : name}
                </text>
            )}
            {showValue && (
                <text x={x + 10} y={y + 38} fill="#fff" fillOpacity={0.85} fontSize={11} fontWeight={600} style={{ pointerEvents: "none" }}>
                    {formatINR(value, { compact: true })}
                </text>
            )}
        </g>
    );
};

export const HoldingsMap = ({ assets, theme }) => {
    const chrome = chartChrome(theme);
    const data = useMemo(() => assets
        .filter((a) => (a.effectiveValue || 0) > 0)
        .sort((a, b) => b.effectiveValue - a.effectiveValue)
        .map((a) => ({ name: a.name, size: a.effectiveValue, cls: dominantClass(a.exposure), type: humanize(a.assetType), institution: a.institution })),
    [assets]);
    if (!data.length) return <Empty>Your holdings will appear here, sized by value.</Empty>;
    const present = ASSET_CLASSES.filter((c) => data.some((d) => d.cls === c));
    return (
        <div>
            <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                    <Treemap data={data} dataKey="size" nameKey="name" aspectRatio={4 / 3} isAnimationActive={false}
                        content={<TreemapCell theme={theme} surface={chrome.surface} />}>
                        <Tooltip content={({ active, payload }) => active && payload?.[0] ? (
                            <TooltipBox>
                                <p className="font-black text-gray-900 dark:text-white">{payload[0].payload.name}</p>
                                <p className="text-gray-500 dark:text-gray-400">{[payload[0].payload.type, payload[0].payload.institution].filter(Boolean).join(" · ")}</p>
                                <p className="text-gray-700 dark:text-gray-200 font-bold mt-0.5">{formatINR(payload[0].value)}</p>
                            </TooltipBox>
                        ) : null} />
                    </Treemap>
                </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3">
                {present.map((c) => (
                    <span key={c} className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                        <Dot color={classColor(c, theme)} size={8} /> {CLASS_LABELS[c]}
                    </span>
                ))}
                <span className="text-[11px] text-gray-400 dark:text-gray-500 ml-auto">Coloured by main exposure</span>
            </div>
        </div>
    );
};

// ---------------------------------------------------------------- trend + projection

export const NetWorthChart = ({ trend = [], projection = [], theme }) => {
    const chrome = chartChrome(theme);
    const accent = classColor("EQUITY", theme);
    const data = useMemo(() => {
        const day = (iso) => { const d = new Date(iso); d.setHours(0, 0, 0, 0); return d.getTime(); };
        const rows = new Map();
        const put = (t, patch) => rows.set(t, { t, ...(rows.get(t) || {}), ...patch });
        trend.forEach((s) => put(day(s.snapshotDate), { recorded: s.netWorth }));
        projection.forEach((p) => put(day(p.date), { projected: p.projectedNetWorth }));
        // Year 0 of the projection is today's live net worth: let the recorded line end there.
        if (projection[0] && trend.length) put(day(projection[0].date), { recorded: projection[0].projectedNetWorth });
        return [...rows.values()].sort((a, b) => a.t - b.t);
    }, [trend, projection]);

    const recordedCount = data.filter((d) => d.recorded != null).length;
    if (data.length < 2) return <Empty>Not enough data yet. Snapshots are recorded on the 1st of each month.</Empty>;
    const yearFmt = (t) => new Date(t).getFullYear();

    return (
        <div>
            <div className="flex flex-wrap gap-4 mb-3 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 rounded" style={{ background: accent }} /> Recorded</span>
                <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed" style={{ borderColor: accent }} /> Projected</span>
            </div>
            <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                        <defs>
                            <linearGradient id="nwFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={accent} stopOpacity={0.25} />
                                <stop offset="100%" stopColor={accent} stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke={chrome.grid} />
                        <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={yearFmt}
                            tick={{ fill: chrome.axis, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
                        <YAxis tickFormatter={(v) => formatINR(v, { compact: true })} tick={{ fill: chrome.axis, fontSize: 11 }}
                            axisLine={false} tickLine={false} width={70} />
                        <Tooltip cursor={{ stroke: chrome.axis, strokeDasharray: "3 3" }}
                            content={({ active, payload, label }) => active && payload?.length ? (
                                <TooltipBox>
                                    <p className="font-black text-gray-900 dark:text-white">{formatDate(label)}</p>
                                    {payload.filter((p) => p.value != null).map((p) => (
                                        <p key={p.dataKey} className="text-gray-600 dark:text-gray-300">
                                            {p.dataKey === "recorded" ? "Recorded" : "Projected"}: <span className="font-bold">{formatINR(p.value, { compact: true })}</span>
                                        </p>
                                    ))}
                                </TooltipBox>
                            ) : null} />
                        <Area type="monotone" dataKey="recorded" stroke={accent} strokeWidth={2} fill="url(#nwFill)" connectNulls
                            dot={recordedCount <= 12 ? { r: 4, fill: accent, stroke: chrome.surface, strokeWidth: 2 } : false} activeDot={{ r: 5, stroke: chrome.surface, strokeWidth: 2 }} isAnimationActive={false} />
                        <Line type="monotone" dataKey="projected" stroke={accent} strokeWidth={2} strokeDasharray="6 5" connectNulls
                            dot={false} activeDot={{ r: 5, stroke: chrome.surface, strokeWidth: 2 }} isAnimationActive={false} />
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
};

// ---------------------------------------------------------------- liquidity + emergency + maturities

export const LiquidityLadder = ({ items, total }) => {
    const byKey = Object.fromEntries((items || []).map((i) => [i.label, i]));
    const max = Math.max(1, ...(items || []).map((i) => i.amount));
    return (
        <ul className="space-y-3.5">
            {LIQUIDITY_ORDER.map((k) => {
                const item = byKey[k];
                const amount = item?.amount || 0;
                return (
                    <li key={k}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="min-w-0">
                                <span className="block font-bold text-gray-800 dark:text-gray-100">{LIQUIDITY_LABELS[k]}</span>
                                <span className="block text-[11px] font-semibold text-gray-400 truncate">{LIQUIDITY_HINTS[k]}</span>
                            </span>
                            <span className="tabular-nums text-xs font-black text-gray-900 dark:text-white whitespace-nowrap">
                                {formatINR(amount, { compact: true })} <span className="font-semibold text-gray-400">{total ? formatPct((amount / total) * 100, 0) : ""}</span>
                            </span>
                        </div>
                        <div className="mt-1.5 h-2 rounded-full bg-gray-100 dark:bg-gray-700/70">
                            <div className="h-full rounded-full bg-indigo-500 dark:bg-indigo-400" style={{ width: `${(amount / max) * 100}%` }} />
                        </div>
                    </li>
                );
            })}
        </ul>
    );
};

const EF_STATUS = {
    UNDERFUNDED: { label: "Underfunded", icon: AlertTriangle, color: SEVERITY.HIGH.color },
    ADEQUATE: { label: "Healthy", icon: ShieldCheck, color: SEVERITY.LOW.color },
    EXCESS: { label: "More than needed", icon: Info, color: SEVERITY.MEDIUM.color },
    NOT_CONFIGURED: { label: "Set expenses in Profile", icon: Info, color: SEVERITY.INFO.color },
};

export const EmergencyFund = ({ ef }) => {
    if (!ef) return null;
    const s = EF_STATUS[ef.status] || EF_STATUS.NOT_CONFIGURED;
    const Icon = s.icon;
    const covered = ef.monthsCovered ?? 0;
    const target = ef.targetMonths || 6;
    const scaleMax = Math.max(target * 1.5, covered, 1);
    return (
        <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-black" style={{ color: s.color }}>
                <Icon size={18} /> <span className="text-gray-800 dark:text-gray-100">{s.label}</span>
            </div>
            {ef.status !== "NOT_CONFIGURED" ? (
                <>
                    <p className="text-4xl font-black text-gray-900 dark:text-white">{covered.toFixed(1)}<span className="text-base font-bold text-gray-400"> / {target} months</span></p>
                    <div className="relative h-3 rounded-full bg-gray-100 dark:bg-gray-700/70">
                        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(Math.min(covered, scaleMax) / scaleMax) * 100}%`, background: s.color }} />
                        <div className="absolute -top-1 -bottom-1 w-0.5 bg-gray-900 dark:bg-white rounded" style={{ left: `${(target / scaleMax) * 100}%` }} aria-hidden />
                    </div>
                    <dl className="grid grid-cols-2 gap-3 text-xs">
                        <div><dt className="text-gray-400 font-semibold">Liquid savings</dt><dd className="font-black text-gray-900 dark:text-white">{formatINR(ef.available, { compact: true })}</dd></div>
                        <div><dt className="text-gray-400 font-semibold">Target</dt><dd className="font-black text-gray-900 dark:text-white">{formatINR(ef.targetAmount, { compact: true })}</dd></div>
                        {ef.gap > 0 && <div className="col-span-2"><dt className="text-gray-400 font-semibold">Gap to fill</dt><dd className="font-black text-rose-600 dark:text-rose-400">{formatINR(ef.gap)}</dd></div>}
                    </dl>
                </>
            ) : (
                <p className="text-sm text-gray-500 dark:text-gray-400">Liquid savings: <span className="font-bold">{formatINR(ef.available)}</span>. Add your monthly expenses to size the fund.</p>
            )}
        </div>
    );
};

export const Maturities = ({ items }) => {
    if (!items?.length) return <Empty>Nothing maturing in the next 12 months.</Empty>;
    return (
        <ul className="divide-y divide-gray-50 dark:divide-gray-700/60 -my-2">
            {items.map((m) => (
                <li key={m.refId} className="py-3 flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex flex-col items-center justify-center shrink-0 ${m.daysToMaturity <= 45 ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" : "bg-gray-50 text-gray-500 dark:bg-white/5 dark:text-gray-400"}`}>
                        <CalendarClock size={16} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{m.name}</p>
                        <p className="text-[11px] font-semibold text-gray-400">{formatDate(m.maturityDate)} · in {m.daysToMaturity} days{m.institution ? ` · ${m.institution}` : ""}</p>
                    </div>
                    <span className="text-sm font-black tabular-nums text-gray-900 dark:text-white">{formatINR(m.maturityValue, { compact: true })}</span>
                </li>
            ))}
        </ul>
    );
};

// ---------------------------------------------------------------- goals

export const GoalCard = ({ goal }) => {
    const target = goal.inflatedTarget || 1;
    const now = Math.min(100, (goal.currentCorpus / target) * 100);
    const projected = Math.min(100, (goal.projectedCorpus / target) * 100);
    const ok = goal.onTrack;
    return (
        <div className="rounded-2xl border border-gray-100 dark:border-gray-700 p-5 space-y-4 bg-white dark:bg-gray-800">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="font-black text-gray-900 dark:text-white truncate">{goal.name}</p>
                    <p className="text-[11px] font-semibold text-gray-400">{humanize(goal.priority)} · by {formatDate(goal.targetDate)} · {goal.yearsLeft} yrs</p>
                </div>
                <span className="flex items-center gap-1 text-[11px] font-black uppercase tracking-wider shrink-0"
                    style={{ color: ok ? SEVERITY.LOW.color : SEVERITY.HIGH.color }}>
                    {ok ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                    <span className="text-gray-700 dark:text-gray-200">{ok ? "On track" : "Off track"}</span>
                </span>
            </div>
            <div>
                <div className="relative h-3 rounded-full bg-gray-100 dark:bg-gray-700/70 overflow-hidden">
                    <div className="absolute inset-y-0 left-0 bg-indigo-200 dark:bg-indigo-500/30" style={{ width: `${projected}%` }} />
                    <div className="absolute inset-y-0 left-0 bg-indigo-600 dark:bg-indigo-400 rounded-full" style={{ width: `${now}%` }} />
                </div>
                <div className="flex justify-between mt-1.5 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                    <span>Saved {formatINR(goal.currentCorpus, { compact: true })} · projected {formatINR(goal.projectedCorpus, { compact: true })}</span>
                    <span className="font-black text-gray-800 dark:text-gray-100">{formatINR(goal.inflatedTarget, { compact: true })}</span>
                </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs">
                <div><dt className="text-gray-400 font-semibold">SIP needed</dt><dd className="font-black text-gray-900 dark:text-white">{formatINR(goal.requiredMonthlyInvestment)}/mo</dd></div>
                <div><dt className="text-gray-400 font-semibold">{ok ? "Investing now" : "Add per month"}</dt>
                    <dd className={`font-black ${ok ? "text-gray-900 dark:text-white" : "text-rose-600 dark:text-rose-400"}`}>
                        {formatINR(ok ? goal.currentMonthlyContribution : goal.additionalMonthlyNeeded)}/mo
                    </dd>
                </div>
            </dl>
            <p className="text-[11px] text-gray-400 dark:text-gray-500 leading-snug">
                {formatINR(goal.targetInTodaysMoney, { compact: true })} today, inflated to the target date · assumes {formatPct(goal.assumedReturnPercent)} return · {goal.suggestedInstruments}
            </p>
        </div>
    );
};

// ---------------------------------------------------------------- recommendations + surplus

const SEVERITY_ICON = { CRITICAL: AlertOctagon, HIGH: AlertTriangle, MEDIUM: AlertCircle, LOW: Info, INFO: Info };

export const Recommendations = ({ items }) => {
    const [expanded, setExpanded] = useState(false);
    if (!items?.length) {
        return (
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-green-50 dark:bg-green-500/10 text-sm font-semibold text-gray-700 dark:text-gray-200">
                <CheckCircle2 size={20} style={{ color: SEVERITY.LOW.color }} /> Nothing needs your attention right now.
            </div>
        );
    }
    const shown = expanded ? items : items.slice(0, 4);
    return (
        <div className="space-y-3">
            {shown.map((r, i) => {
                const s = SEVERITY[r.severity] || SEVERITY.INFO;
                const Icon = SEVERITY_ICON[r.severity] || Info;
                return (
                    <article key={`${r.code}-${i}`} className={`p-4 rounded-2xl border ${s.tint} ${s.ring}`}>
                        <div className="flex items-start gap-3">
                            <Icon size={20} className="shrink-0 mt-0.5" style={{ color: s.color }} aria-hidden />
                            <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400">{s.label}</span>
                                    <h4 className="font-black text-gray-900 dark:text-white">{r.title}</h4>
                                </div>
                                <p className="text-sm text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">{r.message}</p>
                                {r.suggestedInstruments?.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                                        {r.suggestedInstruments.map((x) => (
                                            <span key={x} className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-white/10 border border-gray-100 dark:border-white/10 text-[11px] font-semibold text-gray-600 dark:text-gray-300">{x}</span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </article>
                );
            })}
            {items.length > 4 && (
                <button onClick={() => setExpanded((v) => !v)} className="w-full flex items-center justify-center gap-1 py-2 text-xs font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                    {expanded ? <>Show fewer <ChevronUp size={14} /></> : <>Show all {items.length} <ChevronDown size={14} /></>}
                </button>
            )}
        </div>
    );
};

export const SurplusPlanView = ({ plan, summary }) => {
    if (!plan) return null;
    const total = plan.monthlyInvestableSurplus || 0;
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-baseline gap-x-3">
                <p className="text-3xl font-black text-gray-900 dark:text-white">{formatINR(total)}</p>
                <p className="text-xs font-semibold text-gray-400">a month to invest after expenses, EMIs and existing SIPs ({formatINR(summary?.monthlyCommittedInvestments, { compact: true })})</p>
            </div>
            {plan.allocations?.length ? (
                <ol className="space-y-3">
                    {plan.allocations.map((a, i) => (
                        <li key={a.purpose} className="flex gap-3">
                            <span className="w-6 h-6 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-baseline justify-between gap-2">
                                    <span className="text-sm font-bold text-gray-800 dark:text-gray-100">{a.purpose}</span>
                                    <span className="text-sm font-black tabular-nums text-gray-900 dark:text-white">{formatINR(a.monthlyAmount)}</span>
                                </div>
                                <div className="mt-1 h-1.5 rounded-full bg-gray-100 dark:bg-gray-700/70">
                                    <div className="h-full rounded-full bg-indigo-500 dark:bg-indigo-400" style={{ width: `${a.percent || 0}%` }} />
                                </div>
                                <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">{a.instruments}{a.reason ? ` — ${a.reason}` : ""}</p>
                            </div>
                        </li>
                    ))}
                </ol>
            ) : (
                <Empty>{summary?.monthlyIncome ? "No surplus left this month after expenses and existing investments." : "Add income and expenses to get a monthly plan."}</Empty>
            )}
        </div>
    );
};
