"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Check, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import type { UserChannel } from "@/lib/auth-types";

export default function ChannelSelectorModal() {
  const { account, needsChannelSelection, selectChannel } = useAuth();
  const router = useRouter();
  const [noAsk, setNoAsk] = useState(false);

  if (!needsChannelSelection || !account) return null;

  const handleSelect = (channel: UserChannel) => {
    if (noAsk && typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(`yt_no_ask_${account.id}`, "1");
    }
    selectChannel(channel);
    router.push("/");
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-[#212121] rounded-2xl w-[400px] max-w-[95vw] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-base font-medium">Selecciona un canal</h2>
          <button
            onClick={() => handleSelect(account.channels[0])}
            className="text-text-secondary hover:text-foreground transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Channel list */}
        <div className="py-2">
          {account.channels.map((channel) => (
            <button
              key={channel.id}
              onClick={() => handleSelect(channel)}
              className="w-full flex items-center gap-4 px-5 py-3 hover:bg-surface-hover transition-colors group"
            >
              <Image
                src={channel.avatar}
                alt={channel.name}
                width={40}
                height={40}
                className="rounded-full shrink-0"
              />
              <div className="flex-1 text-left">
                <p className="text-sm font-medium">{channel.name}</p>
                <p className="text-xs text-text-secondary">
                  {(channel.subscribersCount ?? 0) > 0
                    ? `${channel.subscribersCount ?? 0} suscriptores`
                    : "Sin suscriptores"}
                </p>
              </div>
              <Check
                size={18}
                className="text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
              />
            </button>
          ))}
        </div>

        {/* No ask checkbox */}
        <div className="flex items-center gap-3 px-5 py-4 border-t border-border">
          <button
            onClick={() => setNoAsk(!noAsk)}
            className={`w-5 h-5 rounded border transition-colors shrink-0 flex items-center justify-center ${
              noAsk
                ? "bg-yt-blue border-yt-blue"
                : "border-text-secondary bg-transparent"
            }`}
          >
            {noAsk && <Check size={12} className="text-black" />}
          </button>
          <span className="text-sm">No volver a preguntar</span>
        </div>
      </div>
    </div>
  );
}

