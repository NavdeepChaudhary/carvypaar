import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { getAccessToken, refreshSession } from "@/lib/api";
import { WEB_URL, WS_URL } from "@/lib/config";

export type SocketStatus = "connecting" | "open" | "reconnecting" | "closed";

export interface SocketMessage {
  type: string;
  [key: string]: unknown;
}

interface Options {
  /** Send {"type":"auth"} as the first message when a token is available. */
  authenticate?: boolean;
  /** Re-run auth when this changes (e.g. the signed-in user id). */
  authKey?: unknown;
  /** Called after an auth attempt succeeds. */
  onAuthenticated?: () => void;
  enabled?: boolean;
}

const MAX_BACKOFF_MS = 15_000;
const HEARTBEAT_MS = 25_000;

/**
 * React Native's WebSocket sends an Origin header set to the socket's own host, which the API's
 * origin check (meant to stop cross-site hijacking from browsers) would reject. The app is
 * CarVypaar's own client, so it presents the website's origin instead.
 */
const SOCKET_OPTIONS = { headers: { origin: WEB_URL } };

// React Native's WebSocket takes a third `options` argument that the DOM typings don't declare.
const NativeWebSocket = WebSocket as unknown as new (url: string, protocols: undefined, options: typeof SOCKET_OPTIONS) => WebSocket;

/**
 * Resilient WebSocket (port of the web hook): exponential-backoff reconnects, heartbeat pings,
 * first-message auth (tokens never go in the URL), and a reconnect when the app returns to the
 * foreground. If auth fails because the access token expired, it refreshes once and retries.
 */
export function useSocket(path: string, onMessage: (msg: SocketMessage) => void, options: Options = {}) {
  const { authenticate = false, authKey, onAuthenticated, enabled = true } = options;
  const [status, setStatus] = useState<SocketStatus>("connecting");
  const wsRef = useRef<WebSocket | null>(null);
  const handlerRef = useRef(onMessage);
  const authedRef = useRef(onAuthenticated);
  handlerRef.current = onMessage;
  authedRef.current = onAuthenticated;

  const sendAuth = (ws: WebSocket) => {
    const token = getAccessToken();
    if (authenticate && token && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "auth", token }));
    }
  };

  useEffect(() => {
    if (!enabled) return;
    let attempt = 0;
    let stopped = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    let refreshedForAuth = false;

    const connect = () => {
      clearTimeout(retryTimer);
      const ws = new NativeWebSocket(`${WS_URL}${path}`, undefined, SOCKET_OPTIONS);
      wsRef.current = ws;
      setStatus(attempt === 0 ? "connecting" : "reconnecting");

      ws.onopen = () => {
        attempt = 0;
        setStatus("open");
        sendAuth(ws);
        clearInterval(heartbeat);
        heartbeat = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "ping" }));
        }, HEARTBEAT_MS);
      };

      ws.onmessage = (event) => {
        let msg: SocketMessage;
        try {
          msg = JSON.parse(String(event.data)) as SocketMessage;
        } catch {
          return;
        }
        if (msg.type === "pong") return;
        if (msg.type === "auth_ok") {
          refreshedForAuth = false;
          authedRef.current?.();
        }
        if (msg.type === "error" && msg.code === "auth_failed" && authenticate && !refreshedForAuth) {
          refreshedForAuth = true;
          void refreshSession().then((session) => {
            if (session && wsRef.current === ws) sendAuth(ws);
          });
          return;
        }
        handlerRef.current(msg);
      };

      ws.onclose = (event) => {
        clearInterval(heartbeat);
        if (stopped || wsRef.current !== ws) return;
        // 4401/4403/4404 are permanent (auth/origin/not found): don't hammer the server.
        if (event.code >= 4400 && event.code < 4500) {
          setStatus("closed");
          return;
        }
        const delay = Math.min(MAX_BACKOFF_MS, 500 * 2 ** attempt) + Math.random() * 300;
        attempt += 1;
        setStatus("reconnecting");
        retryTimer = setTimeout(connect, delay);
      };
    };

    connect();

    // Phones drop sockets in the background; reconnect straight away on return.
    const sub = AppState.addEventListener("change", (state) => {
      const ws = wsRef.current;
      if (state === "active" && !stopped && (!ws || ws.readyState === WebSocket.CLOSED)) {
        attempt = 0;
        connect();
      }
    });

    return () => {
      stopped = true;
      sub.remove();
      clearTimeout(retryTimer);
      clearInterval(heartbeat);
      wsRef.current?.close();
      wsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, enabled]);

  // Re-authenticate when the signed-in user changes.
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) sendAuth(ws);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authKey]);

  const send = (msg: Record<string, unknown>): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(msg));
    return true;
  };

  return { status, send };
}
