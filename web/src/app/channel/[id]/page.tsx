"use client";

import { use, useState, useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { CheckCircle2, Bell, Loader2, Settings } from "lucide-react";
import { canalService, type Canal } from "@/lib/canal-service";
import { useAuth } from "@/context/AuthContext";
import VideosPage from "@/components/modulos/channel/videos/page";

const tabs = ["Videos", "Shorts", "Live", "Playlists", "Community", "About"];


export default function ChannelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: slug } = use(params);
  const router = useRouter();
  const { activeChannel, isLoggedIn } = useAuth();
  const [canal, setCanal] = useState<Canal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("Videos");
  const [subscribed, setSubscribed] = useState(false);

  const isOwnChannel = isLoggedIn && activeChannel?.id === slug;

  useEffect(() => {
    loadCanalCompleto();
  }, [slug]);

  const loadCanalCompleto = async () => {
    setLoading(true);
    setError("");
    try {
      const canalResponse = await canalService.getCanalBySlug(slug);

      if (canalResponse.success && canalResponse.canal) {
        const canal = canalResponse.canal;
        setCanal(canal);
      } else {
        setError(canalResponse.message || "Canal no encontrado");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar el canal");
      console.error("Error cargando canal completo:", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[80vh]">
        <Loader2 className="animate-spin text-text-secondary" size={32} />
      </div>
    );
  }

  if (error || !canal) {
    return (
      <div className="flex flex-col items-center justify-center h-[80vh] gap-4 px-4 text-center">
        <p className="text-lg sm:text-xl text-text-secondary">{error || "Canal no encontrado"}</p>
        <button onClick={() => router.push("/")} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
          Volver al inicio
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1284px] mx-auto px-3 sm:px-4">
      <div className="relative w-full h-[110px] sm:h-[180px] rounded-xl overflow-hidden mt-2 bg-gradient-to-r from-blue-600 to-purple-600">
        {canal.bannerUrl && <Image src={canal.bannerUrl} alt={`Banner de ${canal.nombre}`} fill className="object-cover" priority unoptimized />}
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 mt-4 pb-4">
        {canal.avatarUrl ? (
          <Image src={canal.avatarUrl} alt={canal.nombre} width={80} height={80} className="rounded-full" priority unoptimized />
        ) : (
          <div className="w-20 h-20 rounded-full bg-blue-600 flex items-center justify-center text-white text-2xl font-bold">
            {canal.nombre.charAt(0).toUpperCase()}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold line-clamp-1">{canal.nombre}</h1>
            {canal.verificado && <CheckCircle2 size={18} className="text-blue-500 shrink-0" />}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-secondary mt-1">
            <span>{canal.slug}</span>
            <span>·</span>
            <span>{canal.suscriptoresCount?.toLocaleString() ?? "0"} suscriptores</span>
            <span>·</span>
            <span>{canal.videoCount ?? 0} videos</span>
          </div>
          {canal.descripcion && <p className="text-sm text-text-secondary mt-1 line-clamp-2 sm:line-clamp-1">{canal.descripcion}</p>}
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          {isOwnChannel ? (
            <>
              <button
                onClick={() => router.push(`/studio/${slug}/customize`)}
                className="px-4 py-2 rounded-full text-sm font-medium bg-surface-hover hover:bg-[#353535] transition-colors flex items-center gap-2"
              >
                <Settings size={16} />
                Personalizar canal
              </button>
              <button
                onClick={() => router.push("/studio")}
                className="px-4 py-2 rounded-full text-sm font-medium bg-blue-600 hover:bg-blue-700 transition-colors"
              >
                Administrar videos
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setSubscribed(!subscribed)}
                className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                  subscribed ? "bg-surface-hover text-foreground" : "bg-white text-black hover:bg-gray-200"
                }`}
              >
                {subscribed ? "Suscrito" : "Suscribirse"}
              </button>
              {subscribed && (
                <button className="p-2 rounded-full bg-surface-hover hover:bg-[#353535] transition-colors">
                  <Bell size={18} />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="flex gap-0 border-b border-border overflow-x-auto hide-scrollbar">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 sm:px-6 py-3 text-sm font-medium whitespace-nowrap transition-colors ${
              activeTab === tab ? "text-foreground border-b-2 border-foreground" : "text-text-secondary hover:text-foreground"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="mt-5 sm:mt-6 pb-8">
        {activeTab === "Videos" &&
          <VideosPage slug={slug} canal={canal} />}

        {activeTab === "About" && (
          <div className="max-w-2xl">
            <h2 className="text-lg font-medium mb-4">Descripcion</h2>
            <p className="text-sm text-text-secondary">{canal.descripcion || "Este canal no tiene descripcion."}</p>
            <h2 className="text-lg font-medium mt-6 mb-4">Estadisticas</h2>
            <div className="text-sm text-text-secondary space-y-2">
              <p>{canal.suscriptoresCount?.toLocaleString() ?? "0"} suscriptores</p>
              <p>{canal.videoCount ?? 0} videos</p>
              <p>{canal.totalViews?.toLocaleString() ?? "0"} visualizaciones totales</p>
              <p>
                Creado: {new Date(canal.creadoEn).toLocaleDateString("es-ES", { year: "numeric", month: "long", day: "numeric" })}
              </p>
            </div>
          </div>
        )}

        {activeTab !== "Videos" && activeTab !== "About" && (
          <div className="flex flex-col items-center justify-center py-20 text-text-secondary text-center px-4">
            <p className="text-base sm:text-lg">This channel doesn&apos;t have any {activeTab.toLowerCase()} yet</p>
          </div>
        )}
      </div>
    </div>
  );
}
