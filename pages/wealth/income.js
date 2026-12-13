import { TrendingUp } from "lucide-react";
import Layout from "@/components/layout/Layout";
import WealthShell from "@/components/wealth/WealthShell";
import RecordManager from "@/components/wealth/RecordManager";
import wealthService from "../../services/wealth.service";
import { INCOME_TYPES, FREQUENCIES, formatINR, formatDate, humanize } from "@/components/wealth/wealthKit";

const fields = [
    { name: "name", label: "Name", required: true, placeholder: "e.g. Salary, Rent from flat" },
    { name: "incomeType", label: "Type", type: "select", required: true, options: INCOME_TYPES },
    { name: "amount", label: "Amount per payment", type: "number", required: true, min: 0, placeholder: "₹", help: "Use take-home (after tax) where you can." },
    { name: "frequency", label: "How often", type: "select", required: true, options: FREQUENCIES },
    { name: "expectedAnnualGrowthPercent", label: "Expected yearly growth (%)", type: "number", min: 0, max: 100, help: "Typical hike. Optional." },
    { name: "postTax", label: "Take-home", type: "checkbox", checkboxLabel: "This amount is after tax", default: true },
    { name: "startDate", label: "Started on", type: "date" },
    { name: "endDate", label: "Ends on", type: "date", help: "Leave empty if ongoing." },
    { name: "notes", label: "Notes", type: "textarea", span: 2 },
];

const columns = [
    { key: "name", label: "Source", render: (i) => (
        <div>
            <p className="font-bold text-gray-900 dark:text-white">{i.name}</p>
            <p className="text-[11px] font-semibold text-gray-400">{humanize(i.incomeType)}{i.postTax === false ? " · before tax" : ""}</p>
        </div>
    ) },
    { key: "amount", label: "Amount", align: "right", render: (i) => `${formatINR(i.amount)} / ${humanize(i.frequency).toLowerCase()}` },
    { key: "monthlyEquivalent", label: "Per month", align: "right", render: (i) => <span className="font-black text-emerald-600 dark:text-emerald-400">{formatINR(i.monthlyEquivalent)}</span> },
    { key: "dates", label: "Period", render: (i) => <span className="text-xs text-gray-500 dark:text-gray-400">{i.startDate ? formatDate(i.startDate) : "—"} → {i.endDate ? formatDate(i.endDate) : "ongoing"}</span> },
];

const summary = (incomes) => {
    const monthly = incomes.filter((i) => i.status !== "Inactive").reduce((s, i) => s + (i.monthlyEquivalent || 0), 0);
    return (
        <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800 rounded-2xl p-5 flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <span className="text-[11px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-300">Recurring income</span>
            <span className="text-3xl font-black text-emerald-700 dark:text-emerald-300">{formatINR(monthly)}<span className="text-sm font-bold"> / month</span></span>
            <span className="text-sm font-semibold text-emerald-700/70 dark:text-emerald-300/70">{formatINR(monthly * 12, { compact: true })} a year</span>
        </div>
    );
};

const IncomeLogic = () => (
    <WealthShell title="Income" icon={TrendingUp} subtitle="Standing income sources used for planning">
        <RecordManager entityLabel="income source" api={wealthService.incomes} fields={fields} columns={columns}
            defaults={{ incomeType: "SALARY", frequency: "MONTHLY", postTax: true }}
            summary={summary} emptyIcon={TrendingUp} emptyTitle="No income sources"
            emptyText="Add your salary and any rent, freelance or dividend income. Individual credits still go in Cashflow → Earnings." />
    </WealthShell>
);

const IncomePage = () => <Layout content={<IncomeLogic />} />;
export default IncomePage;
