import { config, getApiUrl } from './config';
import type { Video, Channel, Comment } from './data';

class ApiClient {
  private baseUrl: string;
  private timeout: number;

  constructor() {
    this.baseUrl = config.apiUrl;
    this.timeout = config.apiTimeout;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(`${getApiUrl()}${endpoint}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`API Error: ${response.status} ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          throw new Error('Request timeout');
        }
        throw error;
      }
      throw new Error('Unknown error occurred');
    }
  }

  async getVideos(params?: {
    category?: string;
    limit?: number;
    offset?: number;
  }): Promise<Video[]> {
    const queryParams = new URLSearchParams();
    if (params?.category) queryParams.set('category', params.category);
    if (params?.limit) queryParams.set('limit', params.limit.toString());
    if (params?.offset) queryParams.set('offset', params.offset.toString());

    const query = queryParams.toString();
    return this.request<Video[]>(`/videos${query ? `?${query}` : ''}`);
  }

  async getVideoById(id: string): Promise<Video> {
    return this.request<Video>(`/videos/${id}`);
  }

  async searchVideos(query: string): Promise<Video[]> {
    return this.request<Video[]>(`/videos/search?q=${encodeURIComponent(query)}`);
  }

  async getChannelById(id: string): Promise<Channel> {
    return this.request<Channel>(`/channels/${id}`);
  }

  async getChannelVideos(channelId: string): Promise<Video[]> {
    return this.request<Video[]>(`/channels/${channelId}/videos`);
  }

  async getComments(videoId: string): Promise<Comment[]> {
    return this.request<Comment[]>(`/videos/${videoId}/comments`);
  }

  async postComment(videoId: string, text: string): Promise<Comment> {
    return this.request<Comment>(`/videos/${videoId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
  }

  async likeVideo(videoId: string): Promise<void> {
    await this.request(`/videos/${videoId}/like`, { method: 'POST' });
  }

  async dislikeVideo(videoId: string): Promise<void> {
    await this.request(`/videos/${videoId}/dislike`, { method: 'POST' });
  }

  async subscribeChannel(channelId: string): Promise<void> {
    await this.request(`/channels/${channelId}/subscribe`, { method: 'POST' });
  }

  async unsubscribeChannel(channelId: string): Promise<void> {
    await this.request(`/channels/${channelId}/unsubscribe`, { method: 'POST' });
  }
}

export const api = new ApiClient();
