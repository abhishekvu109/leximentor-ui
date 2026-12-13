import { Target } from "lucide-react";
import Layout from "@/components/layout/Layout";
import WealthShell from "@/components/wealth/WealthShell";
import RecordManager from "@/components/wealth/RecordManager";
import wealthService from "../../services/wealth.service";
import { GOAL_PRIORITIES, formatINR, formatDate, humanize } from "@/components/wealth/wealthKit";

const fields = [
    { name: "name", label: "Goal", required: true, placeholder: "e.g. House down payment, Retirement" },
    { name: "priority", label: "Priority", type: "select", options: GOAL_PRIORITIES },
    { name: "targetAmount", label: "Target (today's money)", type: "number", required: true, min: 0, placeholder: "₹",
        help: "What it would cost today. Inflation is added automatically." },
    { name: "targetDate", label: "Target date", type: "date", required: true },
    { name: "inflationPercent", label: "Inflation (% p.a.)", type: "number", min: 0, max: 30, help: "Default 6%. Education often runs 8–10%." },
    { name: "expectedReturnPercent", label: "Expected return (% p.a.)", type: "number", min: 0, max: 30, help: "Leave empty to use a return based on how far away the goal is." },
    { name: "notes", label: "Notes", type: "textarea", span: 2 },
];

const PRIORITY_STYLE = {
    ESSENTIAL: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300",
    IMPORTANT: "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300",
    ASPIRATIONAL: "bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300",
};

const columns = [
    { key: "name", label: "Goal", render: (g) => <p className="font-bold text-gray-900 dark:text-white">{g.name}</p> },
    { key: "priority", label: "Priority", render: (g) => g.priority
        ? <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${PRIORITY_STYLE[g.priority]}`}>{humanize(g.priority)}</span> : "—" },
    { key: "targetAmount", label: "Target (today)", align: "right", render: (g) => <span className="font-black">{formatINR(g.targetAmount)}</span> },
    { key: "targetDate", label: "By", render: (g) => formatDate(g.targetDate) },
];

const GoalsLogic = () => (
    <WealthShell title="Goals" icon={Target} subtitle="What the money is for. Progress shows on the Wealth Map">
        <p className="text-sm text-gray-500 dark:text-gray-400 -mt-2">
            To count an investment toward a goal, open it in <span className="font-bold">Assets</span> and pick the goal under “Earmarked for goal”.
        </p>
        <RecordManager entityLabel="goal" api={wealthService.goals} fields={fields} columns={columns}
            defaults={{ priority: "IMPORTANT" }} emptyIcon={Target} emptyTitle="No goals yet"
            emptyText="Add a goal and the Wealth Map will show how much to invest each month to reach it." />
    </WealthShell>
);

const GoalsPage = () => <Layout content={<GoalsLogic />} />;
export default GoalsPage;
