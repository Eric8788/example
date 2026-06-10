type MetricCardProps = {
  label: string;
  value: number | string;
  note: string;
};

export function MetricCard({ label, value, note }: MetricCardProps) {
  return (
    <section className="panel panel-pad metric">
      <p className="eyebrow">{label}</p>
      <p className="metric-value">{value}</p>
      <p className="muted">{note}</p>
    </section>
  );
}
