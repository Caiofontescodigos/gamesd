import { useState, useEffect, useRef, useCallback } from 'react'

// ??? Constantes do jogo ???????????????????????????????????????????????????????
const CANVAS_WIDTH  = 800
const CANVAS_HEIGHT = 600
const PADDLE_WIDTH  = 100
const PADDLE_HEIGHT = 16
const BALL_SIZE     = 12
const PADDLE_SPEED  = 7
const BALL_SPEED_INITIAL = 3.5
const BLOCK_WIDTH   = 60
const BLOCK_HEIGHT  = 20
const BLOCK_COLS    = 12
const BLOCK_ROWS    = 4
const BLOCK_PADDING = 8
const BLOCK_OFFSET_TOP = 40

// ??? Tipos ????????????????????????????????????????????????????????????????????
interface Vec2 { x: number; y: number }

interface Block {
  x: number
  y: number
  active: boolean
  color: string
}

interface GameState {
  ball:           Vec2 & { vx: number; vy: number }
  paddle:         number
  blocks:         Block[]
  score:          number
  lives:          number
  running:        boolean
  gameOver:       boolean
  won:            boolean
  paused:         boolean
  blocksDestroyed: number
}

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val))
}

function createBlocks(): Block[] {
  const blocks: Block[] = []
  const colors = ['#06b6d4', '#0ea5e9', '#3b82f6', '#8b5cf6', '#d946ef', '#ec4899']
  
  for (let row = 0; row < BLOCK_ROWS; row++) {
    for (let col = 0; col < BLOCK_COLS; col++) {
      blocks.push({
        x: col * (BLOCK_WIDTH + BLOCK_PADDING) + BLOCK_PADDING,
        y: BLOCK_OFFSET_TOP + row * (BLOCK_HEIGHT + BLOCK_PADDING),
        active: true,
        color: colors[row % colors.length],
      })
    }
  }
  
  return blocks
}

function getSpeedMultiplier(blocksDestroyed: number): number {
  return 1 + blocksDestroyed * 0.05
}

function initialState(): GameState {
  return {
    ball:            { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT - 80, vx: 2, vy: -BALL_SPEED_INITIAL },
    paddle:          CANVAS_WIDTH / 2,
    blocks:          createBlocks(),
    score:           0,
    lives:           3,
    running:         false,
    gameOver:        false,
    won:             false,
    paused:          false,
    blocksDestroyed: 0,
  }
}

// ??? Componente principal ?????????????????????????????????????????????????????
export default function App() {
  const canvasRef  = useRef<HTMLCanvasElement>(null)
  const stateRef   = useRef<GameState>(initialState())
  const keysRef    = useRef<Set<string>>(new Set())
  const rafRef     = useRef<number>(0)
  const [display, setDisplay] = useState<GameState>(stateRef.current)

  const sync = useCallback(() => setDisplay({ ...stateRef.current }), [])

  const loop = useCallback(() => {
    const s = stateRef.current
    if (!s.running || s.paused) { rafRef.current = requestAnimationFrame(loop); return }

    if (keysRef.current.has('a') || keysRef.current.has('arrowleft'))
      s.paddle = clamp(s.paddle - PADDLE_SPEED, PADDLE_WIDTH / 2, CANVAS_WIDTH - PADDLE_WIDTH / 2)
    if (keysRef.current.has('d') || keysRef.current.has('arrowright'))
      s.paddle = clamp(s.paddle + PADDLE_SPEED, PADDLE_WIDTH / 2, CANVAS_WIDTH - PADDLE_WIDTH / 2)

    s.ball.x += s.ball.vx
    s.ball.y += s.ball.vy

    if (s.ball.x - BALL_SIZE / 2 <= 0) {
      s.ball.x  = BALL_SIZE / 2
      s.ball.vx = Math.abs(s.ball.vx)
    }
    if (s.ball.x + BALL_SIZE / 2 >= CANVAS_WIDTH) {
      s.ball.x  = CANVAS_WIDTH - BALL_SIZE / 2
      s.ball.vx = -Math.abs(s.ball.vx)
    }

    if (s.ball.y - BALL_SIZE / 2 <= 0) {
      s.ball.y  = BALL_SIZE / 2
      s.ball.vy = Math.abs(s.ball.vy)
    }

    const paddleY = CANVAS_HEIGHT - 30
    if (
      s.ball.y + BALL_SIZE / 2 >= paddleY &&
      s.ball.y + BALL_SIZE / 2 <= paddleY + PADDLE_HEIGHT &&
      s.ball.x >= s.paddle - PADDLE_WIDTH / 2 &&
      s.ball.x <= s.paddle + PADDLE_WIDTH / 2
    ) {
      const rel   = (s.ball.x - s.paddle) / (PADDLE_WIDTH / 2)
      const angle = rel * 60 * (Math.PI / 180)
      const speed = Math.hypot(s.ball.vx, s.ball.vy)
      s.ball.vx   = Math.sin(angle) * speed
      s.ball.vy   = -Math.abs(Math.cos(angle) * speed)
      s.ball.y    = paddleY - BALL_SIZE / 2
    }

    for (const block of s.blocks) {
      if (!block.active) continue

      const bx = block.x
      const by = block.y
      const bw = BLOCK_WIDTH
      const bh = BLOCK_HEIGHT

      if (
        s.ball.x >= bx &&
        s.ball.x <= bx + bw &&
        s.ball.y >= by &&
        s.ball.y <= by + bh
      ) {
        block.active = false
        s.score += 10
        s.blocksDestroyed++

        const speedMult = getSpeedMultiplier(s.blocksDestroyed)
        const currentSpeed = Math.hypot(s.ball.vx, s.ball.vy)
        const newSpeed = BALL_SPEED_INITIAL * speedMult

        if (currentSpeed > 0) {
          s.ball.vx = (s.ball.vx / currentSpeed) * newSpeed
          s.ball.vy = (s.ball.vy / currentSpeed) * newSpeed
        }

        const overlapLeft   = s.ball.x - bx
        const overlapRight  = bx + bw - s.ball.x
        const overlapTop    = s.ball.y - by
        const overlapBottom = by + bh - s.ball.y

        const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom)

        if (minOverlap === overlapTop || minOverlap === overlapBottom) {
          s.ball.vy = -s.ball.vy
        } else {
          s.ball.vx = -s.ball.vx
        }

        break
      }
    }

    if (s.ball.y > CANVAS_HEIGHT) {
      s.lives--
      if (s.lives <= 0) {
        s.gameOver = true
        s.running  = false
      } else {
        s.ball = { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT - 80, vx: 2, vy: -BALL_SPEED_INITIAL }
      }
    }

    const allBlocksDestroyed = s.blocks.every(b => !b.active)
    if (allBlocksDestroyed) {
      s.won = true
      s.running = false
    }

    draw(canvasRef.current, s)
    sync()

    rafRef.current = requestAnimationFrame(loop)
  }, [sync])

  const startGame = useCallback(() => {
    stateRef.current = initialState()
    stateRef.current.running = true
    sync()
  }, [sync])

  const togglePause = useCallback(() => {
    stateRef.current.paused = !stateRef.current.paused
    sync()
  }, [sync])

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      keysRef.current.add(e.key.toLowerCase())
      if (e.key === ' ') { e.preventDefault(); togglePause() }
    }
    const onUp   = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase())
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup',   onUp)
    return () => { window.removeEventListener('keydown', onDown); window.removeEventListener('keyup', onUp) }
  }, [togglePause])

  useEffect(() => {
    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [loop])

  useEffect(() => {
    draw(canvasRef.current, stateRef.current)
  }, [])

  return (
    <div className="min-h-screen w-screen bg-gray-950 flex flex-col items-center justify-center gap-8 p-4 select-none">
      <h1 className="text-5xl font-extrabold tracking-widest text-white uppercase">
        <span className="text-cyan-400">B</span>REAKOUT
      </h1>

      <div className="flex gap-16 text-center">
        <div>
          <p className="text-xs uppercase tracking-widest text-cyan-400 font-semibold mb-2">Pontuacao</p>
          <p className="text-5xl font-bold text-white tabular-nums">{display.score}</p>
        </div>
        <div className="w-px h-16 bg-white/20" />
        <div>
          <p className="text-xs uppercase tracking-widest text-rose-400 font-semibold mb-2">Vidas</p>
          <p className="text-5xl font-bold text-white tabular-nums">{display.lives}</p>
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden ring-2 ring-white/10 shadow-2xl shadow-cyan-900/30">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className="block"
        />

        {!display.running && !display.gameOver && !display.won && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 gap-6">
            <p className="text-white/60 text-sm tracking-widest uppercase">Quebre todos os blocos!</p>
            <button
              onClick={startGame}
              className="px-10 py-3 rounded-full bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-black font-bold text-lg tracking-wide transition-all"
            >
              Iniciar Jogo
            </button>
            <p className="text-white/40 text-xs mt-2">A / D ou setas para mover - Espaco para pausar</p>
          </div>
        )}

        {display.running && display.paused && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 gap-4">
            <p className="text-white text-4xl font-bold tracking-widest uppercase">Pausado</p>
            <button
              onClick={togglePause}
              className="px-8 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold transition-all"
            >
              Continuar
            </button>
          </div>
        )}

        {display.gameOver && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 gap-6">
            <p className="text-5xl font-extrabold tracking-wide text-rose-400">
              Game Over!
            </p>
            <p className="text-2xl text-white">Pontuacao Final: {display.score}</p>
            <button
              onClick={startGame}
              className="px-10 py-3 rounded-full bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-black font-bold text-lg tracking-wide transition-all"
            >
              Tentar Novamente
            </button>
          </div>
        )}

        {display.won && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 gap-6">
            <p className="text-5xl font-extrabold tracking-wide text-cyan-400">
              Voce Venceu!
            </p>
            <p className="text-2xl text-white">Pontuacao Final: {display.score}</p>
            <button
              onClick={startGame}
              className="px-10 py-3 rounded-full bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-black font-bold text-lg tracking-wide transition-all"
            >
              Jogar Novamente
            </button>
          </div>
        )}
      </div>

      <div className="flex gap-4">
        {display.running && !display.gameOver && !display.won && (
          <button
            onClick={togglePause}
            className="px-6 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-sm font-medium transition-all"
          >
            {display.paused ? 'Continuar' : 'Pausar'}
          </button>
        )}
        {(display.running || display.gameOver || display.won) && (
          <button
            onClick={startGame}
            className="px-6 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-sm font-medium transition-all"
          >
            Reiniciar
          </button>
        )}
      </div>

      <p className="text-white/20 text-xs">A / D ou setas para mover - Espaco para pausar</p>
    </div>
  )
}

function draw(canvas: HTMLCanvasElement | null, s: GameState) {
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.fillStyle = '#030712'
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

  for (const block of s.blocks) {
    if (!block.active) continue
    roundRect(ctx, block.x, block.y, BLOCK_WIDTH, BLOCK_HEIGHT, 4, block.color)
  }

  const paddleY = CANVAS_HEIGHT - 30
  roundRect(ctx, s.paddle - PADDLE_WIDTH / 2, paddleY, PADDLE_WIDTH, PADDLE_HEIGHT, 6, '#22d3ee')

  ctx.save()
  ctx.shadowColor = '#22d3ee'
  ctx.shadowBlur  = 18
  ctx.fillStyle   = '#ffffff'
  ctx.beginPath()
  ctx.arc(s.ball.x, s.ball.y, BALL_SIZE / 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  r: number, color: string
) {
  ctx.save()
  ctx.shadowColor = color
  ctx.shadowBlur  = 14
  ctx.fillStyle   = color
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
  ctx.restore()
}
