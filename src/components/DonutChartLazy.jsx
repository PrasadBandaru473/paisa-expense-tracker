import { lazy, Suspense } from "react";

// keeps the heavy chart library out of the initial bundle —
// the donut streams in a moment later with a soft placeholder
const DonutChart = lazy(() => import("./DonutChart.jsx"));

export default function DonutChartLazy(props) {
  return (
    <Suspense
      fallback={
        <div
          style={{ height: props.height || 240 }}
          className="animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/50"
        />
      }
    >
      <DonutChart {...props} />
    </Suspense>
  );
}
