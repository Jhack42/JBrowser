declare module "sockjs-client" {
  interface SockJSOptions {
    transports?: string[];
    timeout?: number;
  }

  class SockJS {
    constructor(url: string, protocols?: string | string[], options?: SockJSOptions);
    close(code?: number, reason?: string): void;
    send(data: string): void;
    readyState: number;
    onopen: ((event: Event) => void) | null;
    onclose: ((event: CloseEvent) => void) | null;
    onerror: ((event: Event) => void) | null;
    onmessage: ((event: MessageEvent) => void) | null;
  }

  export default SockJS;
}
