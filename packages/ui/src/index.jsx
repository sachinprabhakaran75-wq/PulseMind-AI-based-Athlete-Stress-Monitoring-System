import React from "react";

export function GlassCard({ children, className = "" }) {
  return <article className={`glass-card ${className}`}>{children}</article>;
}

export function Metric({ label, value, unit, trend }) {
  return (
    <div className="metric">
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value} <span className="metric-unit">{unit}</span></div>
      <div className="metric-trend">{trend} from last reading</div>
    </div>
  );
}
