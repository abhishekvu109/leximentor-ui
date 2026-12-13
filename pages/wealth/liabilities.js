import { CreditCard } from "lucide-react";
import Layout from "@/components/layout/Layout";
import WealthShell from "@/components/wealth/WealthShell";
import RecordManager from "@/components/wealth/RecordManager";
import wealthService from "../../services/wealth.service";
import { LIABILITY_TYPES, formatINR, formatPct, formatDate, humanize } from "@/components/wealth/wealthKit";

const fields = [
    { name: "name", label: "Name", required: true, placeholder: "e.g. Home loan, HDFC credit card" },
    { name: "liabilityType", label: "Type", type: "select", required: true, options: LIABILITY_TYPES },
    { name: "lender", label: "Lender", placeholder: "e.g. SBI" },
    { name: "outstandingAmount", label: "Outstanding now", type: "number", required: true, min: 0, placeholder: "₹" },
    { name: "interestRate", label: "Interest rate (% p.a.)", type: "number", min: 0, max: 60, help: "Credit cards are usually 36–42%." },
    { name: "emi", label: "EMI per month", type: "number", min: 0, placeholder: "₹" },
    { name: "principal", label: "Original loan amount", type: "number", min: 0 },
    { name: "startDate", label: "Start date", type: "date" },
    { name: "endDate", label: "End date", type: "date" },
    { name: "notes", label: "Notes", type: "textarea", span: 2 },
];

const columns = [
    { key: "name", label: "Liability", render: (l) => (
        <div>
            <p className="font-bold text-gray-900 dark:text-white">{l.name}</p>
            <p className="text-[11px] font-semibold text-gray-400">{[humanize(l.liabilityType), l.lender].filter(Boolean).join(" · ")}</p>
        </div>
    ) },
    { key: "outstandingAmount", label: "Outstanding", align: "right", render: (l) => <span className="font-black text-rose-600 dark:text-rose-400">{formatINR(l.outstandingAmount)}</span> },
    { key: "interestRate", label: "Rate", align: "right", render: (l) => (
        <span className={l.interestRate >= 12 ? "font-bold text-rose-600 dark:text-rose-400" : ""}>{formatPct(l.interestRate)}</span>
    ) },
    { key: "emi", label: "EMI", align: "right", render: (l) => formatINR(l.emi) },
    { key: "endDate", label: "Ends", render: (l) => <span className="text-xs text-gray-500 dark:text-gray-400">{formatDate(l.endDate)}</span> },
];

const summary = (items) => {
    const owed = items.reduce((s, l) => s + (l.outstandingAmount || 0), 0);
    const emi = items.reduce((s, l) => s + (l.emi || 0), 0);
    return (
        <div className="bg-rose-50 dark:bg-rose-900/20 border border-rose-100 dark:border-rose-800 rounded-2xl p-5 flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <span className="text-[11px] font-black uppercase tracking-widest text-rose-700 dark:text-rose-300">You owe</span>
            <span className="text-3xl font-black text-rose-700 dark:text-rose-300">{formatINR(owed)}</span>
            <span className="text-sm font-semibold text-rose-700/70 dark:text-rose-300/70">{formatINR(emi)} a month in EMIs</span>
        </div>
    );
};

const LiabilitiesLogic = () => (
    <WealthShell title="Liabilities" icon={CreditCard} subtitle="Loans and card balances, for a true net worth">
        <RecordManager entityLabel="liability" api={wealthService.liabilities} fields={fields} columns={columns}
            defaults={{ liabilityType: "HOME_LOAN" }} searchKeys={["name", "lender"]}
            summary={summary} emptyIcon={CreditCard} emptyTitle="No liabilities"
            emptyText="Debt-free, or not added yet? Loans and card balances are subtracted from your net worth." />
    </WealthShell>
);

const LiabilitiesPage = () => <Layout content={<LiabilitiesLogic />} />;
export default LiabilitiesPage;
