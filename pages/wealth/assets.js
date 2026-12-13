import { useEffect, useMemo, useState } from "react";
import { Wallet, RefreshCw, Loader2 } from "lucide-react";
import Layout from "@/components/layout/Layout";
import WealthShell, { PrimaryButton } from "@/components/wealth/WealthShell";
import RecordManager, { FormGrid, Modal, toPayload } from "@/components/wealth/RecordManager";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import wealthService from "../../services/wealth.service";
import {
    ASSET_TYPES, MF_CATEGORIES, COMPOUNDING, ASSET_CLASSES, CLASS_LABELS, LIQUIDITY_LABELS,
    assetFieldRules as R, classColor, dominantClass, formatINR, formatPct, formatDate, humanize, unwrap, apiError,
} from "@/components/wealth/wealthKit";

const typeLabel = (v) => ASSET_TYPES.find((t) => t.value === v)?.label || humanize(v);

const buildFields = (goals) => [
    { name: "name", label: "Name", required: true, placeholder: "e.g. HDFC Savings, Parag Parikh Flexi Cap" },
    { name: "assetType", label: "Type", type: "select", required: true, options: ASSET_TYPES },
    { name: "mutualFundCategory", label: "Fund category", type: "select", required: true, options: MF_CATEGORIES, show: R.mutualFund,
        help: "Decides how the fund counts toward equity / debt / gold." },
    { name: "institution", label: "Bank / AMC / broker", placeholder: "e.g. SBI, Zerodha" },
    { name: "investedAmount", label: "Invested (cost)", type: "number", min: 0, placeholder: "₹" },
    { name: "currentValue", label: "Current value", type: "number", min: 0, placeholder: "₹",
        help: (f) => (R.interest(f) ? "Leave empty to compute from rate and dates." : R.market(f) ? "Or fill units and NAV/price below." : "Latest statement balance.") },
    { name: "units", label: "Units / grams", type: "number", min: 0, show: R.market },
    { name: "unitPrice", label: "NAV / price per unit", type: "number", min: 0, show: R.market },
    { name: "interestRate", label: "Interest rate (% p.a.)", type: "number", min: 0, max: 50, show: R.interest },
    { name: "compounding", label: "Compounding", type: "select", options: COMPOUNDING, show: R.interest, help: "Default: quarterly for FD/RD, yearly otherwise." },
    { name: "startDate", label: "Start date", type: "date", show: (f) => R.interest(f) || R.mutualFund(f) },
    { name: "maturityDate", label: "Maturity date", type: "date", show: R.maturity },
    { name: "monthlyContribution", label: "Monthly SIP / instalment", type: "number", min: 0, show: R.contribution },
    { name: "equityPercent", label: "Equity share (%)", type: "number", min: 0, max: 100, show: R.equitySplit,
        help: "Your actual equity split; NPS defaults to 50%." },
    { name: "goalRefId", label: "Earmarked for goal", type: "select", options: goals.map((g) => ({ value: g.refId, label: g.name })) },
    { name: "notes", label: "Notes", type: "textarea", span: 2 },
];

const ClassDot = ({ cls, theme }) => (
    <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ background: classColor(cls, theme) }} aria-hidden />
);

const UpdateValue = ({ asset, onDone, onError }) => {
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);
    const market = R.market(asset);
    const fields = market
        ? [{ name: "unitPrice", label: "Latest NAV / price", type: "number", min: 0, required: true },
           { name: "units", label: "Units held", type: "number", min: 0 },
           { name: "additionalInvestment", label: "Added this month (₹)", type: "number", min: 0, help: "Adds to cost, e.g. this month's SIP." }]
        : [{ name: "currentValue", label: "Current balance / value", type: "number", min: 0, required: true },
           { name: "additionalInvestment", label: "Added this month (₹)", type: "number", min: 0 }];

    const submit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await wealthService.assets.updateValuations([{ refId: asset.refId, ...toPayload(fields, form) }]);
            setOpen(false);
            onDone(`${asset.name} value updated.`);
        } catch (err) {
            onError(apiError(err, "Could not update value."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <button onClick={() => { setForm({ units: asset.units ?? "" }); setOpen(true); }} aria-label={`Update value of ${asset.name}`} title="Update value"
                className="p-2 rounded-lg text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10"><RefreshCw size={16} /></button>
            {open && (
                <Modal title={`Update ${asset.name}`} onClose={() => setOpen(false)}
                    footer={<PrimaryButton type="submit" form="valuation-form" disabled={saving}>{saving && <Loader2 size={16} className="animate-spin" />} Save</PrimaryButton>}>
                    <form id="valuation-form" onSubmit={submit} className="space-y-4">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Currently {formatINR(asset.effectiveValue)}{asset.valuationDate ? `, as of ${formatDate(asset.valuationDate)}` : ""}.</p>
                        <FormGrid fields={fields} form={form} onChange={(n, v) => setForm((p) => ({ ...p, [n]: v }))} />
                    </form>
                </Modal>
            )}
        </>
    );
};

const AssetsLogic = () => {
    const { user } = useAuth();
    const { theme } = useTheme();
    const [goals, setGoals] = useState([]);

    useEffect(() => {
        if (!user?.username) return;
        wealthService.goals.search(user.username).then((r) => setGoals(unwrap(r) || [])).catch(() => setGoals([]));
    }, [user?.username]);

    const fields = useMemo(() => buildFields(goals), [goals]);
    const goalName = (refId) => goals.find((g) => g.refId === refId)?.name;

    const columns = [
        { key: "name", label: "Holding", render: (a) => (
            <div className="flex items-center gap-3 min-w-0">
                <ClassDot cls={dominantClass(a.exposure)} theme={theme} />
                <div className="min-w-0">
                    <p className="font-bold text-gray-900 dark:text-white truncate">{a.name}</p>
                    <p className="text-[11px] font-semibold text-gray-400 truncate">
                        {[typeLabel(a.assetType), a.mutualFundCategory && humanize(a.mutualFundCategory), a.institution].filter(Boolean).join(" · ")}
                    </p>
                </div>
            </div>
        ) },
        { key: "investedAmount", label: "Invested", align: "right", render: (a) => formatINR(a.investedAmount) },
        { key: "effectiveValue", label: "Value", align: "right", render: (a) => <span className="font-black text-gray-900 dark:text-white">{formatINR(a.effectiveValue)}</span> },
        { key: "gain", label: "Gain", align: "right", render: (a) => a.unrealizedGainPercent == null ? "—" : (
            <span className={a.unrealizedGainPercent >= 0 ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-rose-600 dark:text-rose-400 font-bold"}>
                {a.unrealizedGainPercent >= 0 ? "+" : ""}{formatPct(a.unrealizedGainPercent)}
            </span>
        ) },
        { key: "liquidity", label: "Liquidity", render: (a) => <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 whitespace-nowrap">{LIQUIDITY_LABELS[a.liquidity] || "—"}</span> },
        { key: "extra", label: "Maturity / goal", render: (a) => (
            <div className="text-xs font-semibold text-gray-500 dark:text-gray-400 space-y-0.5">
                {a.maturityDate && <p>Matures {formatDate(a.maturityDate)}{a.maturityValue ? ` · ${formatINR(a.maturityValue, { compact: true })}` : ""}</p>}
                {a.goalRefId && goalName(a.goalRefId) && <p className="text-indigo-600 dark:text-indigo-400">→ {goalName(a.goalRefId)}</p>}
                {!a.maturityDate && !a.goalRefId && "—"}
            </div>
        ) },
    ];

    const summary = (assets) => {
        const totals = {};
        assets.forEach((a) => Object.entries(a.exposure || {}).forEach(([c, share]) => {
            totals[c] = (totals[c] || 0) + (a.effectiveValue || 0) * share;
        }));
        const total = assets.reduce((s, a) => s + (a.effectiveValue || 0), 0);
        return (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                {ASSET_CLASSES.filter((c) => totals[c] > 0).map((c) => (
                    <div key={c} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4">
                        <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">
                            <ClassDot cls={c} theme={theme} /> {CLASS_LABELS[c]}
                        </div>
                        <p className="text-xl font-black text-gray-900 dark:text-white mt-1">{formatINR(totals[c], { compact: true })}</p>
                        <p className="text-[11px] font-semibold text-gray-400">{formatPct((totals[c] / total) * 100)} of assets</p>
                    </div>
                ))}
            </div>
        );
    };

    return (
        <WealthShell title="Assets" icon={Wallet} subtitle="Savings, deposits, funds, retirement accounts, gold and property">
            <RecordManager
                entityLabel="asset"
                api={wealthService.assets}
                fields={fields}
                columns={columns}
                defaults={{ assetType: "SAVINGS_ACCOUNT" }}
                fromRecord={(a) => ({ ...a, goalRefId: a.goalRefId ?? "" })}
                searchKeys={["name", "institution", "assetType"]}
                filterChips={{
                    values: ASSET_CLASSES,
                    label: (c) => CLASS_LABELS[c],
                    match: (a, c) => (a.exposure?.[c] || 0) > 0,
                }}
                summary={summary}
                rowActions={(a, reload, ok, fail) => (
                    <UpdateValue asset={a} onDone={(m) => { ok(m); reload(); }} onError={fail} />
                )}
                emptyIcon={Wallet}
                emptyTitle="No assets yet"
                emptyText="Add your savings accounts, FDs, mutual funds, PPF/EPF/NPS and gold to see your wealth map."
            />
        </WealthShell>
    );
};

const AssetsPage = () => <Layout content={<AssetsLogic />} />;
export default AssetsPage;
