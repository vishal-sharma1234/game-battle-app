import { useCallback, useEffect, useRef, useState } from "react";

export interface RunnerPlayer {
  id: string;
  name: string;
  progress: number;
  action: "run" | "jump" | "slide";
  finished: boolean;
}
export interface RunnerState {
  room_id: string;
  status: "countdown" | "racing" | "ended";
  players: Record<string, RunnerPlayer>;
  winner_id?: string;
  updated_at: number;
}
interface RunnerMatch {
  room_id: string;
  player_id: string;
  opponent_id: string;
  opponent_name: string;
}
interface Envelope { type: string; payload: unknown }

export function useRunnerSocket() {
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<number | null>(null);
  const reconnectAllowed = useRef(true);
  const nameRef = useRef("Runner");
  const [connected, setConnected] = useState(false);
  const [searching, setSearching] = useState(false);
  const [match, setMatch] = useState<RunnerMatch | null>(null);
  const [state, setState] = useState<RunnerState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opponentDisconnected, setOpponentDisconnected] = useState(false);

  const connect = useCallback((name: string, join = false) => {
    nameRef.current = name;
    const env = (import.meta as ImportMeta & { env: Record<string, string> }).env;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = env.VITE_WS_URL || `${protocol}//${window.location.hostname}:8080/ws`;
    const socket = new WebSocket(url);
    socketRef.current = socket;
    socket.onopen = () => {
      setConnected(true);
      setError(null);
      if (join) {
        socket.send(JSON.stringify({ type: "JOIN_RUNNER_QUEUE", payload: { player_name: name } }));
        setSearching(true);
      }
    };
    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as Envelope;
        if (message.type === "RUNNER_MATCH_FOUND") {
          setMatch(message.payload as RunnerMatch);
          setSearching(false);
          setState(null);
          setOpponentDisconnected(false);
        } else if (message.type === "RUNNER_STATE_UPDATE") {
          setState(message.payload as RunnerState);
        } else if (message.type === "OPPONENT_DISCONNECTED") {
          setOpponentDisconnected(true);
        } else if (message.type === "ERROR") {
          setError((message.payload as { message: string }).message);
        }
      } catch {
        setError("Received an invalid server message");
      }
    };
    socket.onclose = () => {
      setConnected(false);
      socketRef.current = null;
      if (reconnectAllowed.current) {
        reconnectTimer.current = window.setTimeout(() => connect(nameRef.current), 2000);
      }
    };
    socket.onerror = () => setError("Could not connect to the race server");
  }, []);

  useEffect(() => () => {
    reconnectAllowed.current = false;
    if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current);
    socketRef.current?.close();
  }, []);

  const findRace = useCallback((name: string) => {
    setMatch(null); setState(null); setError(null); setSearching(true);
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "JOIN_RUNNER_QUEUE", payload: { player_name: name } }));
    } else {
      connect(name, true);
    }
  }, [connect]);

  const sendInput = useCallback((action: "run" | "jump" | "slide") => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "RUNNER_INPUT", payload: { action } }));
    }
  }, []);

  const leaveQueue = useCallback(() => {
    setSearching(false);
    socketRef.current?.send(JSON.stringify({ type: "LEAVE_RUNNER_QUEUE", payload: {} }));
  }, []);

  const reset = useCallback(() => {
    setMatch(null); setState(null); setSearching(false);
  }, []);

  return { connected, searching, match, state, error, opponentDisconnected, findRace, sendInput, leaveQueue, reset };
}
