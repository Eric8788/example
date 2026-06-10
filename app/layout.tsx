import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/nav";

export const metadata: Metadata = {
  title: "0478 面板 v3.0",
  description: "0478 出题、组卷与占比分析数据库系统",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>
        <div className="app-frame">
          <Nav />
          <main className="main-shell">{children}</main>
        </div>
      </body>
    </html>
  );
}
