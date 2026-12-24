import { useCallback, useEffect, useRef, useState } from 'react'

export type BattleAction = 'attack' | 'defend' | 'heal'
export type GameMode = 'combat' | 'runner' | 'ludo'

export interface RunnerPlayerState {
  id: string
  name: string
  distance: number
  finished: boolean
}

export interface RunnerGameState {
  room_id: string
  status: 'playing' | 'ended'
  target_distance: number
  players: Record<string, RunnerPlayerState>
  winner_id?: string
  updated_at: number
}

export interface LudoPlayer {
  id: string
  name: string
  start_position: number
  tokens: { progress: number }[]
}

export interface LudoGameState {
  room_id: string
  status: 'playing' | 'ended'
  players: Record<string, LudoPlayer>
  turn_id: string
  dice: number
  has_rolled: boolean
  winner_id?: string
  updated_at: number
}

export interface LeaderboardEntry {
  user_id: string
  name: string
  coins: number
}

export interface MatchReward {
  coinsAwarded: number
  balance: number | null
}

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
  game_mode?: GameMode
}

export interface SocketEnvelope {
  type: 'MATCH_FOUND' | 'STATE_UPDATE' | 'RUNNER_STATE' | 'LUDO_STATE' | 'MATCH_END' | 'OPPONENT_DISCONNECTED' | 'ERROR'
  payload: unknown
}

export interface GuestSession {
  user_id: string
  token: string
  name: string
  wallet_enabled: boolean
}

export function apiBaseUrl() {
  const configuredUrl = (import.meta as ImportMeta & { env: Record<string, string> }).env.VITE_API_URL
  if (configuredUrl) return configuredUrl.replace(/\/$/, '')
  const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:'
  return `${protocol}//${window.location.hostname}:8080`
}

export async function ensureGuestSession(name: string, renew = false): Promise<GuestSession> {
  const savedToken = localStorage.getItem('battle-arena-session-token')
  const savedUserID = localStorage.getItem('battle-arena-user-id')
  if (!renew && savedToken && savedUserID) {
    return {
      user_id: savedUserID,
      token: savedToken,
      name: localStorage.getItem('battle-arena-name') || name,
      wallet_enabled: localStorage.getItem('battle-arena-wallet-enabled') === 'true',
    }
  }
  const response = await fetch(`${apiBaseUrl()}/api/guest-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
  const payload = await response.json() as GuestSession & { error?: string }
  if (!response.ok) throw new Error(payload.error || 'Could not create a player session')
  localStorage.setItem('battle-arena-session-token', payload.token)
  localStorage.setItem('battle-arena-user-id', payload.user_id)
  localStorage.setItem('battle-arena-wallet-enabled', String(payload.wallet_enabled))
  return payload
}

export function useBattleSocket() {
  const socketRef = useRef<WebSocket | null>(null)
  const reconnectTimer = useRef<number | null>(null)
  const playerNameRef = useRef('Fighter')
  const gameModeRef = useRef<GameMode>('runner')
  const accessTokenRef = useRef(localStorage.getItem('battle-arena-session-token') || '')
  const shouldReconnect = useRef(true)
  const [connected, setConnected] = useState(false)
  const [searching, setSearching] = useState(false)
  const [match, setMatch] = useState<MatchPayload | null>(null)
  const [gameState, setGameState] = useState<GameState | null>(null)
  const [result, setResult] = useState<'victory' | 'defeat' | null>(null)
  const [matchReward, setMatchReward] = useState<MatchReward | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [opponentDisconnected, setOpponentDisconnected] = useState(false)
  const [runnerState, setRunnerState] = useState<RunnerGameState | null>(null)
  const [ludoState, setLudoState] = useState<LudoGameState | null>(null)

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
        socket.send(JSON.stringify({
          type: 'JOIN_QUEUE',
          payload: { player_name: playerName, game_mode: gameModeRef.current, access_token: accessTokenRef.current },
        }))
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
          setRunnerState(null)
          setLudoState(null)
        } else if (message.type === 'STATE_UPDATE') {
          setGameState(message.payload as GameState)
        } else if (message.type === 'RUNNER_STATE') {
          setRunnerState(message.payload as RunnerGameState)
        } else if (message.type === 'LUDO_STATE') {
          setLudoState(message.payload as LudoGameState)
        } else if (message.type === 'MATCH_END') {
          const payload = message.payload as {
            result: 'victory' | 'defeat'
            coins_awarded?: number
            coin_balance?: number
          }
          setResult(payload.result)
          setMatchReward({
            coinsAwarded: payload.coins_awarded || 0,
            balance: payload.coin_balance ?? null,
          })
        } else if (message.type === 'OPPONENT_DISCONNECTED') {
          setOpponentDisconnected(true)
        } else if (message.type === 'ERROR') {
          const errorMessage = (message.payload as { message: string }).message
          if (errorMessage.includes('guest session')) {
            localStorage.removeItem('battle-arena-session-token')
            localStorage.removeItem('battle-arena-user-id')
            accessTokenRef.current = ''
          }
          setError(errorMessage)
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

  const findMatch = useCallback(async (playerName: string, gameMode: GameMode = 'runner') => {
    playerNameRef.current = playerName
    gameModeRef.current = gameMode
    setMatch(null)
    setGameState(null)
    setRunnerState(null)
    setLudoState(null)
    setResult(null)
    setMatchReward(null)
    setError(null)
    setSearching(true)
    try {
      const session = await ensureGuestSession(playerName)
      accessTokenRef.current = session.token
      if (socketRef.current?.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({
          type: 'JOIN_QUEUE',
          payload: { player_name: playerName, game_mode: gameMode, access_token: session.token },
        }))
      } else {
        connect(playerName, true)
      }
    } catch (sessionError) {
      setSearching(false)
      setError(sessionError instanceof Error ? sessionError.message : 'Could not create a player session')
    }
  }, [connect])

  const leaveQueue = useCallback(() => {
    setSearching(false)
    socketRef.current?.send(JSON.stringify({ type: 'LEAVE_QUEUE', payload: {} }))
  }, [])

  const leaveGame = useCallback(() => {
    socketRef.current?.send(JSON.stringify({ type: 'LEAVE_QUEUE', payload: {} }))
    setSearching(false)
    setMatch(null)
    setGameState(null)
    setRunnerState(null)
    setLudoState(null)
    setResult(null)
    setMatchReward(null)
  }, [])

  const sendAction = useCallback((action: BattleAction) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return
    socketRef.current.send(JSON.stringify({ type: 'PLAYER_ACTION', payload: { action } }))
  }, [])

  const sendRunnerProgress = useCallback((distance: number, finished = false) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return
    socketRef.current.send(JSON.stringify({
      type: 'RUNNER_PROGRESS',
      payload: { distance: Math.floor(distance), finished },
    }))
  }, [])

  const sendLudoRoll = useCallback(() => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return
    socketRef.current.send(JSON.stringify({ type: 'LUDO_ROLL', payload: {} }))
  }, [])

  const sendLudoMove = useCallback((token: number) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return
    socketRef.current.send(JSON.stringify({ type: 'LUDO_MOVE', payload: { token } }))
  }, [])

  const disconnect = useCallback(() => {
    shouldReconnect.current = false
    socketRef.current?.close()
  }, [])

  return {
    connected,
    searching,
    match,
    gameState,
    runnerState,
    ludoState,
    result,
    matchReward,
    error,
    opponentDisconnected,
    findMatch,
    leaveQueue,
    leaveGame,
    sendAction,
    sendRunnerProgress,
    sendLudoRoll,
    sendLudoMove,
    disconnect,
  }
}
