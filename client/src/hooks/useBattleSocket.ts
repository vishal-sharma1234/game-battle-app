import { useCallback, useEffect, useRef, useState } from 'react'

export type BattleAction = 'attack' | 'defend' | 'heal'

export interface PlayerState {
  id: string
  name: string
  hp: number
  defending: boolean
}

export interface GameState {
  room_id: string
  status: 'playing' | 'ended'
  current_turn: string
  players: Record<string, PlayerState>
  battle_log: string[]
  winner_id?: string
  updated_at: number
}

export interface MatchPayload {
  room_id: string
  player_id: string
  opponent_id: string
  opponent_name: string
}

export interface SocketEnvelope {
  type: 'MATCH_FOUND' | 'STATE_UPDATE' | 'MATCH_END' | 'OPPONENT_DISCONNECTED' | 'ERROR'
  payload: unknown
}

export function useBattleSocket() {
  const socketRef = useRef<WebSocket | null>(null)
  const reconnectTimer = useRef<number | null>(null)
  const playerNameRef = useRef('Fighter')
  const shouldReconnect = useRef(true)
  const [connected, setConnected] = useState(false)
  const [searching, setSearching] = useState(false)
  const [match, setMatch] = useState<MatchPayload | null>(null)
  const [gameState, setGameState] = useState<GameState | null>(null)
  const [result, setResult] = useState<'victory' | 'defeat' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [opponentDisconnected, setOpponentDisconnected] = useState(false)

  const connect = useCallback((playerName: string, joinQueue = false) => {
    playerNameRef.current = playerName
    shouldReconnect.current = true
    const configuredUrl = (import.meta as ImportMeta & { env: Record<string, string> }).env.VITE_WS_URL
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const defaultUrl = `${protocol}//${window.location.hostname}:8080/ws`
    const url = configuredUrl || defaultUrl
    const socket = new WebSocket(url)
    socketRef.current = socket

    socket.onopen = () => {
      setConnected(true)
      setError(null)
      if (joinQueue) {
        socket.send(JSON.stringify({ type: 'JOIN_QUEUE', payload: { player_name: playerName } }))
        setSearching(true)
      }
    }

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as SocketEnvelope
        if (message.type === 'MATCH_FOUND') {
          setMatch(message.payload as MatchPayload)
          setSearching(false)
          setOpponentDisconnected(false)
          setResult(null)
        } else if (message.type === 'STATE_UPDATE') {
          setGameState(message.payload as GameState)
        } else if (message.type === 'MATCH_END') {
          const payload = message.payload as { result: 'victory' | 'defeat' }
          setResult(payload.result)
        } else if (message.type === 'OPPONENT_DISCONNECTED') {
          setOpponentDisconnected(true)
        } else if (message.type === 'ERROR') {
          setError((message.payload as { message: string }).message)
        }
      } catch {
        setError('Received an invalid server message')
      }
    }

    socket.onclose = () => {
      setConnected(false)
      socketRef.current = null
      if (shouldReconnect.current) {
        reconnectTimer.current = window.setTimeout(() => connect(playerNameRef.current, false), 2000)
      }
    }

    socket.onerror = () => setError('Could not connect to the battle server')
  }, [])

  useEffect(() => () => {
    shouldReconnect.current = false
    if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current)
    socketRef.current?.close()
  }, [])

  const findMatch = useCallback((playerName: string) => {
    setMatch(null)
    setGameState(null)
    setResult(null)
    setSearching(true)
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'JOIN_QUEUE', payload: { player_name: playerName } }))
    } else {
      connect(playerName, true)
    }
  }, [connect])

  const leaveQueue = useCallback(() => {
    setSearching(false)
    socketRef.current?.send(JSON.stringify({ type: 'LEAVE_QUEUE', payload: {} }))
  }, [])

  const sendAction = useCallback((action: BattleAction) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return
    socketRef.current.send(JSON.stringify({ type: 'PLAYER_ACTION', payload: { action } }))
  }, [])

  const disconnect = useCallback(() => {
    shouldReconnect.current = false
    socketRef.current?.close()
  }, [])

  return { connected, searching, match, gameState, result, error, opponentDisconnected, findMatch, leaveQueue, sendAction, disconnect }
}
