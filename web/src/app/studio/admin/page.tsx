"use client";

import Link from "next/link";
import {
  Shield,
  Users,
  Video,
  Flag,
  Activity,
  ArrowRight,
  Tv,
  Globe,
  Home,
  ArrowUpRight,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export default function StudioAdminDashboard() {
  const { account } = useAuth();

  const stats = [
    {
      label: "Roles activos",
      value: account?.roles?.length?.toString() ?? "0",
      icon: Shield,
      color: "text-red-400",
      bg: "bg-red-400/10",
    },
    {
      label: "Usuarios monitoreados",
      value: "1,284",
      icon: Users,
      color: "text-blue-400",
      bg: "bg-blue-400/10",
    },
    {
      label: "Videos auditados",
      value: "3,912",
      icon: Video,
      color: "text-green-400",
      bg: "bg-green-400/10",
    },
    {
      label: "Reportes abiertos",
      value: "27",
      icon: Flag,
      color: "text-yellow-400",
      bg: "bg-yellow-400/10",
    },
  ];

  const quickActions = [
    {
      title: "Gestionar usuarios",
      description: "Revisa cuentas, permisos y roles de la plataforma.",
      href: "/studio/admin/users",
    },
    {
      title: "Ver canales",
      description: "Administra y supervisa todos los canales de la plataforma.",
      href: "/studio/admin/canales",
    },
    {
      title: "Gestionar plataformas",
      description: "Crea, edita y elimina plataformas de contenido (YouTube, Instagram, etc.).",
      href: "/studio/admin/plataformas",
    },
    {
      title: "Supervisar contenido",
      description: "Audita videos, estados y operacion general del proyecto.",
      href: "/studio/admin/content",
    },
    {
      title: "Centro de moderacion",
      description: "Atiende reportes y contenido que requiere intervencion.",
      href: "/studio/admin/moderation",
    },
    {
      title: "Cola de descarga",
      description: "Revisa videos pendientes y administra sus estados.",
      href: "/studio/admin/cola",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1600px] p-3 sm:p-6 lg:p-8">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-medium">Panel administrativo</h1>
          <p className="text-sm text-text-secondary mt-1">
            Espacio reservado para usuarios con el rol <span className="font-medium text-foreground">Admin YouTube</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/" className="inline-flex items-center gap-2 rounded-lg border border-border/70 bg-studio-input px-3 py-2 text-sm text-text-secondary transition-colors hover:border-yt-blue hover:text-foreground">
            <Home size={16} />
            Página principal
            <ArrowUpRight size={14} />
          </Link>
          <div className="flex items-center gap-2 rounded-full bg-red-500/10 px-4 py-2 text-sm font-medium text-red-300">
            <Shield size={16} />
            Admin YouTube
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-studio-card rounded-xl p-4 flex items-center gap-4">
            <div className={`${stat.bg} p-3 rounded-full`}>
              <stat.icon size={20} className={stat.color} />
            </div>
            <div>
              <p className="text-2xl font-bold">{stat.value}</p>
              <p className="text-xs text-text-secondary">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        <div className="lg:col-span-2 bg-studio-card rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <h2 className="text-base font-medium">Accesos rapidos</h2>
            <span className="text-xs text-text-secondary">Control total del proyecto</span>
          </div>

          <div className="divide-y divide-border">
            {quickActions.map((action) => (
              <Link key={action.title} href={action.href} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-surface-hover transition-colors">
                <div>
                  <p className="text-sm font-medium">{action.title}</p>
                  <p className="text-xs text-text-secondary mt-1">{action.description}</p>
                </div>
                <ArrowRight size={16} className="shrink-0 text-text-secondary" />
              </Link>
            ))}
          </div>
        </div>

        <div className="bg-studio-card rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="text-base font-medium">Resumen de sesion</h2>
          </div>
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center">
                <Activity size={18} className="text-red-300" />
              </div>
              <div>
                <p className="text-sm font-medium">{account?.name}</p>
                <p className="text-xs text-text-secondary">{account?.email}</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-text-secondary">Rol principal</span>
                <span className="font-medium">Admin YouTube</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-text-secondary">Roles asignados</span>
                <span className="font-medium">{account?.roles?.length ?? 0}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-text-secondary">Alcance</span>
                <span className="font-medium">Proyecto completo</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

