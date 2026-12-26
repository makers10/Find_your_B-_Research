"use client";

import { useEffect, useRef, useState } from "react";
import * as echarts from "echarts";
import { BarChart3 } from "lucide-react";

interface EChartBoxProps {
  option: echarts.EChartsOption;
  height?: number;
  isEmpty?: boolean;
  emptyText?: string;
}

export function EChartBox({
  option,
  height = 300,
  isEmpty = false,
  emptyText = "No data yet — sync sources to populate this chart.",
}: EChartBoxProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const check = () => setIsDark(document.documentElement.classList.contains("dark"));
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!ref.current || isEmpty) return;

    const chart = echarts.init(ref.current, undefined, { renderer: "canvas" });

    const textColor = isDark ? "#a1a1aa" : "#52525b";
    const strongText = isDark ? "#fafafa" : "#18181b";
    const splitColor = isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.07)";
    const tooltipBg = isDark ? "#18181b" : "#ffffff";
    const tooltipBorder = isDark ? "#27272a" : "#e4e4e7";

    const merged: echarts.EChartsOption = {
      backgroundColor: "transparent",
      color: ["#ea580c", "#10b981", "#3b82f6", "#8b5cf6", "#f59e0b"],
      textStyle: {
        fontFamily: '"Google Sans", ui-sans-serif, system-ui, sans-serif',
        color: textColor,
      },
      tooltip: {
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        borderWidth: 1,
        padding: [8, 12],
        textStyle: { color: strongText, fontSize: 12 },
        ...(typeof option.tooltip === "object" ? option.tooltip : {}),
      },
      ...option,
    };

    // Apply crisp axis defaults when cartesian axes exist
    if (merged.xAxis && !Array.isArray(merged.xAxis)) {
      merged.xAxis = {
        axisLine: { lineStyle: { color: splitColor } },
        axisTick: { show: false },
        axisLabel: { color: textColor, fontSize: 11 },
        ...merged.xAxis,
      };
    }
    if (merged.yAxis && !Array.isArray(merged.yAxis)) {
      merged.yAxis = {
        splitLine: { lineStyle: { color: splitColor, type: "dashed" } },
        axisLabel: { color: textColor, fontSize: 11 },
        ...merged.yAxis,
      };
    }
    if (merged.legend && !Array.isArray(merged.legend)) {
      merged.legend = {
        textStyle: { color: textColor, fontSize: 11 },
        icon: "circle",
        itemWidth: 8,
        itemHeight: 8,
        ...merged.legend,
      };
    }

    chart.setOption(merged, true);

    const onResize = () => chart.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.dispose();
    };
  }, [option, isDark, isEmpty]);

  if (isEmpty) {
    return (
      <div
        style={{ height }}
        className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 px-4 text-center"
      >
        <BarChart3 className="h-6 w-6 text-muted-foreground/60" />
        <p className="text-xs text-muted-foreground">{emptyText}</p>
      </div>
    );
  }

  return <div ref={ref} style={{ width: "100%", height }} />;
}
