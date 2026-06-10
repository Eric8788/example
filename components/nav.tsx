import Link from "next/link";
import { BarChart3, ClipboardList, FileQuestion, Files, Home, ListChecks, Search, ScrollText } from "lucide-react";

const items = [
  { href: "/", label: "工作台", icon: Home },
  { href: "/find-questions", label: "题库检索", icon: Search },
  { href: "/coverage", label: "占比分析", icon: BarChart3 },
  { href: "/build-assignment", label: "出作业", icon: ListChecks },
  { href: "/build-paper", label: "出卷子", icon: ScrollText },
  { href: "/papers", label: "原卷", icon: Files },
  { href: "/review", label: "Review", icon: FileQuestion },
  { href: "/questions", label: "高级检索", icon: ClipboardList },
];

export function Nav() {
  return (
    <header className="top-nav">
      <Link className="brand" href="/">
        <span className="brand-mark">0478</span>
        <span>
          <strong>面板 v3.0</strong>
          <small>出题 · 组卷 · 占比分析</small>
        </span>
      </Link>
      <nav aria-label="主导航">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link href={item.href} key={item.href}>
              <Icon aria-hidden="true" size={17} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
