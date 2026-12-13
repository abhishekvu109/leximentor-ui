import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
    Map as MapIcon, RefreshCcw, Camera, Loader2, PieChart as PieIcon, LayoutGrid, LineChart, Droplets,
    ShieldCheck, CalendarClock, Target, Lightbulb, PiggyBank, TrendingUp, Percent, Wallet, UserCog, CreditCard, ArrowRight,
} from "lucide-react";
import Layout from "@/components/layout/Layout";
import WealthShell, { Card, GhostButton, PrimaryLink } from "@/components/wealth/WealthShell";
import { Notice } from "@/components/wealth/RecordManager";
import {
    NetWorthHero, StatTile, AllocationDonut, TargetBars, HoldingsMap, NetWorthChart,
    LiquidityLadder, EmergencyFund, Maturities, GoalCard, Recommendations, SurplusPlanView,
} from "@/components/wealth/MapWidgets";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import wealthService from "../../services/wealth.service";
import { formatINR, formatPct, formatDate, unwrap, apiError } from "@/components/wealth/wealthKit";

const HORIZONS = [10, 20, 30];

const Onboarding = () => {
    const steps = [
        { href: "/wealth/profile", icon: UserCog, title: "Set up your profile", text: "Age, risk appetite and monthly expenses." },
        { href: "/wealth/income", icon: TrendingUp, title: "Add income sources", text: "Salary, rent, freelance, dividends." },
        { href: "/wealth/assets", icon: Wallet, title: "Add what you own", text: "Savings, FDs, mutual funds, PPF/EPF/NPS, gold." },
        { href: "/wealth/liabilities", icon: CreditCard, title: "Add loans and cards", text: "For a true net worth." },
        { href: "/wealth/goals", icon: Target, title: "Add goals", text: "House, education, retirement." },
    ];
    return (
        <div className="rounded-3xl border-2 border-dashed border-indigo-100 dark:border-indigo-500/20 p-6 md:p-10">
            <h2 className="text-2xl font-black text-gray-900 dark:text-white">Build your wealth map</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
                Add a few records and this page will show your net worth, where your money sits, whether your mix matches your age and goals,
                and where to put next month&apos;s savings.
            </p>
            <ol className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 mt-6">
                {steps.map(({ href, icon: Icon, title, text }, i) => (
                    <li key={href}>
                        <Link href={href} className="group h-full flex flex-col gap-2 p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 hover:border-indigo-300 dark:hover:border-indigo-500/50 transition-all">
                            <span className="flex items-center gap-2 text-[11px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest"><Icon size={16} /> Step {i + 1}</span>
                            <span className="font-black text-gray-900 dark:text-white">{title}</span>
                            <span className="text-xs text-gray-500 dark:text-gray-400 flex-1">{text}</span>
                            <ArrowRight size={16} className="text-gray-300 group-hover:text-indigo-500 group-hover:translate-x-1 transition-all" />
                        </Link>
                    </li>
                ))}
            </ol>
        </div>
    );
};

const WealthMapLogic = () => {
    const { user } = useAuth();
    const { theme } = useTheme();
    const [dash, setDash] = useState(null);
    const [assets, setAssets] = useState([]);
    const [years, setYears] = useState(10);
    const [loading, setLoading] = useState(true);
    const [snapshotting, setSnapshotting] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const load = useCallback(async () => {
        if (!user?.username) return;
        setLoading(true);
        try {
            const [d, a] = await Promise.all([
                wealthService.getDashboard(user.username, years),
                wealthService.assets.search(user.username, { status: "active" }),
            ]);
            setDash(unwrap(d));
            setAssets(unwrap(a) || []);
            setError("");
        } catch (err) {
            setError(apiError(err, "Could not load your wealth map. Is wealth-service running and routed through the gateway?"));
        } finally {
            setLoading(false);
        }
    }, [user?.username, years]);

    useEffect(() => { load(); }, [load]);

    const snapshot = async () => {
        setSnapshotting(true);
        try {
            await wealthService.captureSnapshot(user.username);
            setNotice("Today's net worth recorded.");
            setTimeout(() => setNotice(""), 3500);
            load();
        } catch (err) {
            setError(apiError(err, "Could not record snapshot."));
        } finally {
            setSnapshotting(false);
        }
    };

    const s = dash?.summary;
    const hasData = assets.length > 0 || (s && (s.totalAssets > 0 || s.totalLiabilities > 0));

    return (
        <WealthShell title="Wealth Map" icon={MapIcon}
            subtitle={dash?.asOf ? `Where your money is, as of ${formatDate(dash.asOf)}` : "Where your money is and where it should go"}
            actions={<>
                <GhostButton onClick={load} aria-label="Refresh" title="Refresh"><RefreshCcw size={18} className={loading ? "animate-spin" : ""} /></GhostButton>
                <GhostButton onClick={snapshot} disabled={snapshotting || !hasData} title="Record today's net worth for the trend line">
                    {snapshotting ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />} <span className="hidden sm:inline">Record snapshot</span>
                </GhostButton>
                <PrimaryLink href="/wealth/assets"><Wallet size={18} /> Manage assets</PrimaryLink>
            </>}>

            {error && <Notice onClose={() => setError("")}>{error}</Notice>}
            {notice && <Notice kind="success">{notice}</Notice>}

            {loading && !dash ? (
                <div className="py-32 flex flex-col items-center gap-3">
                    <Loader2 size={40} className="animate-spin text-indigo-500" />
                    <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Mapping your wealth…</p>
                </div>
            ) : dash && !hasData ? (
                <Onboarding />
            ) : dash && (
                <div className="space-y-6">
                    {/* Headline */}
                    <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
                        <div className="xl:col-span-2"><NetWorthHero summary={s} /></div>
                        <div className="xl:col-span-3 grid grid-cols-2 gap-4">
                            <StatTile label="Monthly income" icon={TrendingUp} tone="emerald" value={formatINR(s.monthlyIncome, { compact: true })}
                                sub={s.monthlyExpenses != null ? `Spend ${formatINR(s.monthlyExpenses, { compact: true })} · EMIs ${formatINR(s.monthlyEmi, { compact: true })}` : "Add expenses in Profile"} />
                            <StatTile label="Savings rate" icon={Percent} tone="indigo" value={s.savingsRatePercent != null ? formatPct(s.savingsRatePercent, 0) : "—"}
                                sub="Of income left after spend and EMIs" />
                            <StatTile label="To invest monthly" icon={PiggyBank} tone="amber" value={formatINR(s.monthlyInvestableSurplus, { compact: true })}
                                sub={`On top of ${formatINR(s.monthlyCommittedInvestments, { compact: true })} in existing SIPs`} />
                            <StatTile label="Emergency fund" icon={ShieldCheck} tone={dash.emergencyFund?.status === "UNDERFUNDED" ? "rose" : "emerald"}
                                value={dash.emergencyFund?.monthsCovered != null ? `${dash.emergencyFund.monthsCovered.toFixed(1)} mo` : "—"}
                                sub={`Target ${dash.emergencyFund?.targetMonths ?? 6} months`} />
                        </div>
                    </div>

                    {/* Advice first: what to do */}
                    <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
                        <Card className="xl:col-span-3" title="What to do next" icon={Lightbulb}>
                            <Recommendations items={dash.recommendations} />
                        </Card>
                        <Card className="xl:col-span-2" title="This month's surplus plan" icon={PiggyBank}>
                            <SurplusPlanView plan={dash.surplusPlan} summary={s} />
                        </Card>
                    </div>

                    {/* Where it is */}
                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                        <Card title="Allocation by exposure" icon={PieIcon}>
                            <AllocationDonut allocation={dash.allocation || []} total={s.totalAssets} theme={theme} />
                        </Card>
                        <Card title="Actual vs target mix" icon={Target}>
                            <TargetBars allocation={dash.allocation || []} target={dash.targetAllocation} rebalance={dash.rebalance} theme={theme} />
                        </Card>
                        <Card title="Liquidity ladder" icon={Droplets}>
                            <LiquidityLadder items={dash.liquidityLadder} total={s.totalAssets} />
                        </Card>
                    </div>

                    <Card title="Holdings map" icon={LayoutGrid}>
                        <HoldingsMap assets={assets} theme={theme} />
                    </Card>

                    {/* Over time */}
                    <Card title="Net worth over time" icon={LineChart}
                        action={(
                            <div className="flex rounded-xl bg-gray-50 dark:bg-gray-900 p-1" role="group" aria-label="Projection horizon">
                                {HORIZONS.map((y) => (
                                    <button key={y} onClick={() => setYears(y)} aria-pressed={years === y}
                                        className={`px-3 py-1 rounded-lg text-[11px] font-black transition-all ${years === y ? "bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-300 shadow-sm" : "text-gray-400"}`}>
                                        {y}Y
                                    </button>
                                ))}
                            </div>
                        )}>
                        <NetWorthChart trend={dash.netWorthTrend} projection={dash.projection} theme={theme} />
                        {dash.projection?.length > 1 && (
                            <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-3">
                                Projection: {formatINR(dash.projection[dash.projection.length - 1].projectedNetWorth, { compact: true })} in {years} years if
                                current SIPs continue and the monthly surplus is invested per your target mix. Income held flat; goal spending not deducted.
                            </p>
                        )}
                    </Card>

                    {/* Safety + calendar */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <Card title="Emergency fund" icon={ShieldCheck}><EmergencyFund ef={dash.emergencyFund} /></Card>
                        <Card title="Maturing in 12 months" icon={CalendarClock}><Maturities items={dash.upcomingMaturities} /></Card>
                    </div>

                    {/* Goals */}
                    <Card title="Goals" icon={Target}
                        action={<Link href="/wealth/goals" className="text-[11px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">Manage</Link>}>
                        {dash.goals?.length ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                {dash.goals.map((g) => <GoalCard key={g.refId} goal={g} />)}
                            </div>
                        ) : (
                            <p className="text-sm text-gray-400 dark:text-gray-500 py-4 text-center">
                                No goals yet. <Link href="/wealth/goals" className="font-bold text-indigo-600 dark:text-indigo-400">Add one</Link> to see the SIP it needs.
                            </p>
                        )}
                    </Card>

                    <p className="text-[11px] text-gray-400 dark:text-gray-500 text-center max-w-3xl mx-auto">{dash.disclaimer}</p>
                </div>
            )}
        </WealthShell>
    );
};

const WealthMapPage = () => <Layout content={<WealthMapLogic />} />;
export default WealthMapPage;
