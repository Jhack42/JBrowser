"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  type GoogleAccount,
  type UserChannel,
  type AuthState,
} from "@/lib/auth-types";
import { authService, type LoginRequest } from "@/lib/auth-service";
import { canalService, type Canal } from "@/lib/canal-service";
import { getDeviceData } from "@/lib/device-fingerprint";

interface AuthContextValue extends AuthState {
  login: (email: string, password: string, remember?: boolean) => Promise<{ needsChannelSelection: boolean; redirectUrl?: string }>;
  loginWithGoogle: () => Promise<{ needsChannelSelection: boolean }>;
  logout: () => void;
  selectChannel: (channel: UserChannel) => void;
  createChannel: (name: string, handle: string) => Promise<UserChannel>;
  switchChannel: (channelId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY = "yt_clone_auth";
const buildInitialsAvatar = (seed: string) =>
  `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(seed)}&backgroundColor=6366f1`;

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<AuthState>({
    account: null,
    activeChannel: null,
    isLoggedIn: false,
    isLoading: true,
    needsChannelSelection: false,
  });

  useEffect(() => {
    const checkAuthStatus = async () => {
      try {
        const response = await authService.checkAuth();
        
        if (response.authenticated && response.user) {
          // Cargar canales del usuario desde el backend
          const canalesResponse = await canalService.getMisCanales();
          const canales = canalesResponse.success ? canalesResponse.canales : [];
          
          // Convertir canales del backend a formato UserChannel
          const channels: UserChannel[] = canales.map((canal: Canal) => ({
            id: canal.slug,
            canalId: canal.id, // ID numérico para APIs
            accountId: response.user!.id.toString(),
            name: canal.nombre,
            handle: canal.slug,
            avatar: canal.avatarUrl?.trim() || buildInitialsAvatar(canal.nombre),
            subscribersCount: canal.suscriptoresCount ?? null,
            videosCount: canal.videoCount ?? null,
            totalViews: canal.totalViews ?? null,
            createdAt: canal.creadoEn,
          }));
          
          const account: GoogleAccount = {
            id: response.user!.id.toString(),
            email: response.user!.correo,
            name: response.user!.nombre || response.user!.nombreUsuario,
            avatar: response.user!.picture || buildInitialsAvatar(response.user!.nombreUsuario),
            roles: response.user!.roles ?? [],
            channels,
            watchHistory: [],
          };
          
          // Buscar el canal seleccionado
          const canalSeleccionado = canales.find((c: Canal) => c.seleccionado);
          const activeChannel = canalSeleccionado 
            ? channels.find(ch => ch.id === canalSeleccionado.slug) || null
            : channels[0] || null;
          
          // Si no tiene canales, redirigir a crear canal
          if (channels.length === 0) {
            setState({
              account,
              activeChannel: null,
              isLoggedIn: true,
              isLoading: false,
              needsChannelSelection: false,
            });
            // Solo redirigir si no estamos ya en /create-channel
            if (pathname !== '/create-channel') {
              router.push('/create-channel');
            }
            return;
          }
          
          // Guardar canalId en sessionStorage para acceso rápido
          if (activeChannel) {
            persistSession(account.id, activeChannel.id, activeChannel.canalId);
          }
          
          setState({
            account,
            activeChannel,
            isLoggedIn: true,
            isLoading: false,
            needsChannelSelection: false, // Solo true si tiene múltiples canales y no ha seleccionado
          });
          return;
        }
      } catch (error) {
        console.error('Error checking auth status:', error);
      }
      
      setState((s) => ({ ...s, isLoading: false }));
    };
    
    checkAuthStatus();
  }, [router, pathname]);

  const persistSession = (accountId: string, channelId: string, canalId?: number) => {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ accountId, channelId, canalId })
    );
  };

  const doLogin = useCallback(
    (account: GoogleAccount): { needsChannelSelection: boolean } => {
      const hasMultipleChannels = account.channels.length > 1;
      const skipSelection =
        typeof sessionStorage !== "undefined" &&
        sessionStorage.getItem(`yt_no_ask_${account.id}`) === "1";

      if (hasMultipleChannels && !skipSelection) {
        setState({
          account,
          activeChannel: null,
          isLoggedIn: true,
          isLoading: false,
          needsChannelSelection: true,
        });
        return { needsChannelSelection: true };
      }

      const activeChannel = account.channels[0];
      persistSession(account.id, activeChannel.id, activeChannel.canalId);
      setState({
        account,
        activeChannel,
        isLoggedIn: true,
        isLoading: false,
        needsChannelSelection: false,
      });
      return { needsChannelSelection: false };
    },
    []
  );

  const login = useCallback(
    async (email: string, password: string, remember: boolean = false) => {
      try {
        const deviceData = await getDeviceData();
        
        const loginRequest: LoginRequest = {
          email,
          password,
          remember,
          deviceFingerprint: deviceData.deviceFingerprint,
          deviceInfo: deviceData.deviceInfo,
        };
        
        const response = await authService.login(loginRequest);
        
        if (!response.success) {
          throw new Error(response.message);
        }
        
        if (!response.user) {
          throw new Error('No se recibió información del usuario');
        }
        
        // Cargar canales del usuario desde el backend
        const canalesResponse = await canalService.getMisCanales();
        const canales = canalesResponse.success ? canalesResponse.canales : [];
        
        // Convertir canales del backend a formato UserChannel
        const channels: UserChannel[] = canales.map((canal: Canal) => ({
          id: canal.slug,
          canalId: canal.id, // ID numérico para APIs
          accountId: response.user!.id.toString(),
          name: canal.nombre,
          handle: canal.slug,
          avatar: canal.avatarUrl?.trim() || buildInitialsAvatar(canal.nombre),
          subscribersCount: canal.suscriptoresCount ?? null,
          videosCount: canal.videoCount ?? null,
          totalViews: canal.totalViews ?? null,
          createdAt: canal.creadoEn,
        }));
        
        const account: GoogleAccount = {
          id: response.user.id.toString(),
          email: response.user.correo,
          name: response.user.nombre || response.user.nombreUsuario,
          avatar: response.user.picture || buildInitialsAvatar(response.user.nombreUsuario),
          roles: response.user.roles ?? [],
          channels,
          watchHistory: [],
        };
        
        // Si no tiene canales, redirigir a crear canal
        if (channels.length === 0) {
          setState({
            account,
            activeChannel: null,
            isLoggedIn: true,
            isLoading: false,
            needsChannelSelection: false,
          });
          
          return { 
            needsChannelSelection: false,
            redirectUrl: '/create-channel'
          };
        }
        
        // Buscar el canal seleccionado
        const canalSeleccionado = canales.find((c: Canal) => c.seleccionado);
        const activeChannel = canalSeleccionado 
          ? channels.find(ch => ch.id === canalSeleccionado.slug) || null
          : channels[0] || null;
        
        setState({
          account,
          activeChannel,
          isLoggedIn: true,
          isLoading: false,
          needsChannelSelection: false,
        });
        
        return { 
          needsChannelSelection: false,
          redirectUrl: response.redirectUrl 
        };
      } catch (error) {
        throw error;
      }
    },
    []
  );

  const loginWithGoogle = useCallback(async () => {
    try {
      const deviceData = await getDeviceData();
      
      await authService.prepareGoogleLogin({
        deviceFingerprint: deviceData.deviceFingerprint,
        deviceInfo: deviceData.deviceInfo,
      });
      
      const frontendUrl = window.location.origin;
      const response = await authService.getGoogleAuthUrl(frontendUrl);
      
      if (response.success && response.redirect_url) {
        window.location.href = response.redirect_url;
      } else {
        throw new Error(response.message || 'Error al obtener URL de Google');
      }
      
      return { needsChannelSelection: false };
    } catch (error) {
      throw error;
    }
  }, []);

  const selectChannel = useCallback(
    (channel: UserChannel) => {
      if (!state.account) return;
      persistSession(state.account.id, channel.id, channel.canalId);
      setState((s) => ({
        ...s,
        activeChannel: channel,
        needsChannelSelection: false,
      }));
    },
    [state.account]
  );

  const switchChannel = useCallback(
    async (channelId: string) => {
      if (!state.account) return;
      const ch = state.account.channels.find((c) => c.id === channelId);
      if (!ch) return;

      // Llamar al backend para marcar el canal como seleccionado
      if (ch.canalId) {
        try {
          await canalService.seleccionarCanal(ch.canalId);
        } catch (error) {
          console.error('Error al seleccionar canal en backend:', error);
          // Continuar con el cambio local aunque falle el backend
        }
      }

      persistSession(state.account.id, ch.id, ch.canalId);
      setState((s) => ({ ...s, activeChannel: ch }));
    },
    [state.account]
  );

  const createChannel = useCallback(
    async (name: string, handle: string): Promise<UserChannel> => {
      if (!state.account) throw new Error("No hay cuenta activa");

      // Llamar al backend para crear el canal real
      const response = await canalService.createCanal({
        nombre: name,
        descripcion: `Canal de ${name}`,
      });

      if (!response.success || !response.canal) {
        throw new Error(response.message || "Error al crear canal");
      }

      const canal = response.canal;

      // Crear el canal en el formato del frontend
      const newChannel: UserChannel = {
        id: canal.slug,
        canalId: canal.id,
        accountId: state.account.id,
        name: canal.nombre,
        handle: handle.startsWith("@") ? handle : `@${handle}`,
        avatar: canal.avatarUrl?.trim() || buildInitialsAvatar(canal.nombre),
        subscribersCount: canal.suscriptoresCount ?? 0,
        videosCount: canal.videoCount ?? 0,
        totalViews: canal.totalViews ?? 0,
        createdAt: canal.creadoEn,
      };

      setState((s) => {
        if (!s.account) return s;
        return {
          ...s,
          account: {
            ...s.account,
            channels: [...s.account.channels, newChannel],
          },
        };
      });

      return newChannel;
    },
    [state.account]
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.error('Error during logout:', error);
    } finally {
      sessionStorage.removeItem(STORAGE_KEY);
      setState({
        account: null,
        activeChannel: null,
        isLoggedIn: false,
        isLoading: false,
        needsChannelSelection: false,
      });
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        ...state,
        login,
        loginWithGoogle,
        logout,
        selectChannel,
        createChannel,
        switchChannel,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
