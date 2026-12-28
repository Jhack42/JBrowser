import { config, getApiUrl } from './config';

const APP_SLUG = config.appSlug;


export interface LoginRequest {
  email: string;
  password: string;
  remember?: boolean;
  deviceFingerprint?: string;
  deviceInfo?: Record<string, any>;
  appSlug?: string;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  redirectUrl?: string;
  user?: {
    id: number;
    nombreUsuario: string;
    correo: string;
    nombre?: string;
    apellido?: string;
    correoVerificado: boolean;
    roles: string[];
    picture?: string;
  };
}

export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
  terms: boolean;
}

export interface RegisterResponse {
  success: boolean;
  message: string;
  errors?: Record<string, string>;
}

export interface CheckAuthResponse {
  authenticated: boolean;
  user?: {
    id: number;
    nombreUsuario: string;
    correo: string;
    nombre?: string;
    apellido?: string;
    correoVerificado: boolean;
    roles: string[];
    picture?: string;
  };
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  password: string;
  confirmPassword: string;
}

class AuthService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = config.apiUrl;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    try {
      const response = await fetch(`${getApiUrl()}${endpoint}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        credentials: 'include', // Important for cookies (LUNA_SESSION)
      });

      const data = await response.json() as any;

      if (!response.ok) {
        throw new Error(data.message || `API Error: ${response.status}`);
      }

      return data as T;
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Unknown error occurred');
    }
  }

  /**
   * Login with email and password
   * Endpoint: POST /api/auth/login
   */
  async login(request: LoginRequest): Promise<LoginResponse> {
    return this.request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ ...request, appSlug: APP_SLUG }),
    });
  }

  /**
   * Register new user
   * Endpoint: POST /api/auth/register
   */
  async register(request: RegisterRequest): Promise<RegisterResponse> {
    return this.request<RegisterResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  /**
   * Check current authentication status
   * Endpoint: GET /api/auth/check
   */
  async checkAuth(): Promise<CheckAuthResponse> {
    try {
      return await this.request<CheckAuthResponse>('/auth/check', {
        method: 'GET',
      });
    } catch (error) {
      return { authenticated: false };
    }
  }

  /**
   * Logout
   * Endpoint: POST /api/auth/logout
   */
  async logout(): Promise<{ success: boolean; message: string }> {
    return this.request('/auth/logout', {
      method: 'POST',
    });
  }

  /**
   * Resend verification email
   * Endpoint: POST /api/auth/resend-verification
   */
  async resendVerification(email: string): Promise<{ success: boolean; message: string }> {
    return this.request('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  /**
   * Verify email with token
   * Endpoint: GET /api/auth/verify-email?token=xxx
   */
  async verifyEmail(token: string): Promise<{ success: boolean; message: string }> {
    return this.request(`/auth/verify-email?token=${encodeURIComponent(token)}`, {
      method: 'GET',
    });
  }

  /**
   * Request password reset
   * Endpoint: POST /api/auth/forgot-password
   */
  async forgotPassword(request: ForgotPasswordRequest): Promise<{ success: boolean; message: string }> {
    return this.request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  /**
   * Reset password with token
   * Endpoint: POST /api/auth/reset-password
   */
  async resetPassword(request: ResetPasswordRequest): Promise<{ success: boolean; message: string }> {
    return this.request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  /**
   * Validate reset token
   * Endpoint: GET /api/auth/validate-reset-token?token=xxx
   */
  async validateResetToken(token: string): Promise<{ success: boolean; valid: boolean; message: string }> {
    return this.request(`/auth/validate-reset-token?token=${encodeURIComponent(token)}`, {
      method: 'GET',
    });
  }

  /**
   * Get Google OAuth2 redirect URL
   * Endpoint: GET /api/auth/google/redirect
   */
  async getGoogleAuthUrl(frontendUrl: string, appSource: string = 'luna_market'): Promise<{ success: boolean; redirect_url: string; message: string }> {
    return this.request(`/auth/google/redirect?frontend_url=${encodeURIComponent(frontendUrl)}&app_source=${encodeURIComponent(appSource)}`, {
      method: 'GET',
    });
  }

  /**
   * Prepare OAuth2 login with device info
   * Endpoint: POST /api/auth/google/prepare
   */
  async prepareGoogleLogin(deviceData: { deviceFingerprint?: string; deviceInfo?: Record<string, any> }): Promise<{ success: boolean; message: string }> {
    return this.request('/auth/google/prepare', {
      method: 'POST',
      body: JSON.stringify(deviceData),
    });
  }

  /**
   * Set password for OAuth2 account
   * Endpoint: POST /api/auth/set-password
   */
  async setPassword(password: string, confirmPassword: string): Promise<{ success: boolean; message: string }> {
    return this.request('/auth/set-password', {
      method: 'POST',
      body: JSON.stringify({ password, confirmPassword }),
    });
  }
}

export const authService = new AuthService();
