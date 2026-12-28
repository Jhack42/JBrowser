"use client";

import { use } from "react";
import { Eye, Users, Clock, TrendingUp, ArrowUp, ArrowDown } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { MOCK_STUDIO_VIDEOS } from "@/lib/auth-types";

const PERIODS = ["ultimos 28 di­as", "ultimos 7 di­as", "ultimos 90 di­as", "ultimo año"];

export default function StudioAnalyticsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { account } = useAuth();
  const channel = account?.channels.find((c) => c.id === slug);
  const videos = MOCK_STUDIO_VIDEOS[slug] ?? [];
  const totalViews = videos.reduce((s, v) => s + v.views, 0);

  const metrics = [
    {
      label: "Vistas",
      value: totalViews.toLocaleString(),
      change: "+12%",
      up: true,
      icon: Eye,
      color: "text-blue-400",
      bg: "bg-blue-400/10",
    },
    {
      label: "Tiempo de reproduccion (horas)",
      value: "â€”",
      change: "â€”",
      up: true,
      icon: Clock,
      color: "text-green-400",
      bg: "bg-green-400/10",
    },
    {
      label: "Suscriptores",
      value: (channel?.subscribersCount ?? 0).toString(),
      change: "+2",
      up: true,
      icon: Users,
      color: "text-purple-400",
      bg: "bg-purple-400/10",
    },
    {
      label: "Ingresos estimados",
      value: "$0.00",
      change: "â€”",
      up: true,
      icon: TrendingUp,
      color: "text-yellow-400",
      bg: "bg-yellow-400/10",
    },
  ];

  return (
    <div className="p-3 sm:p-6 max-w-[1200px]">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-medium">Anali­ticas del canal</h1>
        <select className="bg-surface-hover border border-border rounded-lg px-3 py-2 text-sm outline-none">
          {PERIODS.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {metrics.map((m) => (
          <div key={m.label} className="bg-studio-card rounded-xl p-5">
            <div className={`inline-flex p-2 rounded-full ${m.bg} mb-3`}>
              <m.icon size={18} className={m.color} />
            </div>
            <p className="text-2xl font-bold mb-1">{m.value}</p>
            <p className="text-xs text-text-secondary mb-2">{m.label}</p>
            {m.change !== "â€”" && (
              <div
                className={`flex items-center gap-1 text-xs ${
                  m.up ? "text-green-400" : "text-red-400"
                }`}
              >
                {m.up ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
                {m.change} vs. peri­odo anterior
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Top videos */}
      <div className="bg-studio-card rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-border">
          <h2 className="text-base font-medium">Videos con mas vistas</h2>
        </div>
        <div className="divide-y divide-border">
          {videos
            .sort((a, b) => b.views - a.views)
            .slice(0, 5)
            .map((video, i) => (
              <div key={video.id} className="flex items-center gap-4 px-5 py-3">
                <span className="text-sm text-text-secondary w-5 shrink-0">
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm truncate">{video.title}</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {video.publishedAt}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-medium">{video.views}</p>
                  <p className="text-xs text-text-secondary">vistas</p>
                </div>
              </div>
            ))}
          {videos.length === 0 && (
            <div className="px-5 py-10 text-center text-text-secondary text-sm">
              No hay datos disponibles aun
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

