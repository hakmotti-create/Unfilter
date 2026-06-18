import { useState } from 'react'
import './index.css'

// ── Types ──────────────────────────────────────────────────────────────────

type Stage = 'input' | 'loading' | 'result'

interface DiagnosisResult {
  pattern: string
  intensity: 1 | 2 | 3
  poem: string
  summary: string
  cbt: string[]
  reframe: string
}

// ── Constants ──────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `너는 심리 상담사이자 시인이야. 사용자의 한 줄 입력을 분석해서 반드시 아래 JSON 형식으로만 응답해:
{
  "pattern": string,
  "intensity": 1 | 2 | 3,
  "poem": string,
  "summary": string,
  "cbt": [string, string, string],
  "reframe": string
}

- pattern: 감지된 심리 패턴 (예: 외모 집착, 비교 강박, 피해의식, 자기혐오, 완벽주의)
- intensity: 강도 (1=낮음, 2=보통, 3=높음)
- poem: 시적인 위로 문장 2~3줄 (줄바꿈 \\n 사용)
- summary: 지금 심리 상태 2문장 요약
- cbt: 지금 당장 할 수 있는 CBT 행동 3가지 (구체적으로, 배열로)
- reframe: 왜곡된 생각을 재프레이밍한 문장 1개

JSON만 출력하고 다른 말은 하지 마.`

const INTENSITY_LABEL: Record<number, string> = {
  1: '낮음',
  2: '보통',
  3: '높음',
}

const INTENSITY_COLOR: Record<number, string> = {
  1: '#4ade80',
  2: '#facc15',
  3: '#f87171',
}

// ── Sub-components ─────────────────────────────────────────────────────────

function IntensityBar({ intensity }: { intensity: 1 | 2 | 3 }) {
  const color = INTENSITY_COLOR[intensity]
  return (
    <div className="flex items-center gap-3 mt-2">
      <span className="text-xs" style={{ color: '#a89fc4' }}>강도</span>
      <div className="flex gap-1.5">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-2 rounded-full transition-all duration-500"
            style={{
              width: '32px',
              backgroundColor: i <= intensity ? color : '#2a2040',
            }}
          />
        ))}
      </div>
      <span className="text-xs font-medium" style={{ color }}>
        {INTENSITY_LABEL[intensity]}
      </span>
    </div>
  )
}

function PatternBadge({ pattern }: { pattern: string }) {
  return (
    <span
      className="inline-block text-xs font-medium px-3 py-1.5 rounded-full"
      style={{
        background: 'rgba(124, 92, 204, 0.2)',
        border: '1px solid rgba(124, 92, 204, 0.4)',
        color: '#9b7de8',
        letterSpacing: '0.05em',
      }}
    >
      {pattern}
    </span>
  )
}

function Card({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
}) {
  return (
    <div
      className={`rounded-2xl p-6 animate-fadeInUp ${className}`}
      style={{
        background: '#16112a',
        border: '1px solid #2a2040',
        animationDelay: `${delay}s`,
        animationFillMode: 'both',
      }}
    >
      {children}
    </div>
  )
}

function LoadingPulse() {
  return (
    <div
      className="flex flex-col items-center justify-center gap-8 px-6"
      style={{ minHeight: '100svh' }}
    >
      <div className="relative" style={{ width: '64px', height: '64px' }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            background: 'rgba(124, 92, 204, 0.15)',
            border: '1px solid rgba(124, 92, 204, 0.3)',
            animation: 'miroirPulse 2s ease-in-out infinite',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: '2px solid transparent',
            borderTopColor: '#7c5ccc',
            animation: 'miroirSpin 1s linear infinite',
          }}
        />
      </div>
      <div className="text-center" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <p className="text-sm" style={{ color: '#a89fc4' }}>
          당신의 마음을 읽고 있어요
        </p>
        <p className="text-xs" style={{ color: '#2a2040' }}>
          잠시만 기다려 주세요
        </p>
      </div>
    </div>
  )
}

// ── Main App ───────────────────────────────────────────────────────────────

export default function App() {
  const [stage, setStage] = useState<Stage>('input')
  const [input, setInput] = useState('')
  const [result, setResult] = useState<DiagnosisResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showCbt, setShowCbt] = useState(false)
  const [showReframe, setShowReframe] = useState(false)

  async function handleSubmit() {
    if (!input.trim()) return
    setStage('loading')
    setError(null)
    setShowCbt(false)
    setShowReframe(false)

    const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY
    if (!apiKey || apiKey === 'your_api_key_here') {
      setError('API 키가 설정되지 않았어요. .env 파일에 VITE_ANTHROPIC_API_KEY를 입력해 주세요.')
      setStage('input')
      return
    }

    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-6',
          max_tokens: 1024,
          system: SYSTEM_PROMPT,
          messages: [{ role: 'user', content: input.trim() }],
        }),
      })

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}))
        throw new Error((errData as { error?: { message?: string } })?.error?.message || `API 오류 (${response.status})`)
      }

      const data = await response.json()
      const rawText = (data.content?.[0]?.text ?? '') as string

      const jsonText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
      const parsed: DiagnosisResult = JSON.parse(jsonText)

      setResult(parsed)
      setStage('result')
    } catch (e) {
      const msg = e instanceof Error ? e.message : '알 수 없는 오류가 발생했어요.'
      setError(msg)
      setStage('input')
    }
  }

  function handleReset() {
    setInput('')
    setResult(null)
    setError(null)
    setShowCbt(false)
    setShowReframe(false)
    setStage('input')
  }

  if (stage === 'loading') return <LoadingPulse />

  return (
    <div style={{ minHeight: '100svh', width: '100%', background: '#0e0c1a' }}>

      {/* Header */}
      <header
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          paddingTop: '40px',
          paddingBottom: '8px',
          opacity: 0.7,
        }}
      >
        <span
          style={{
            fontSize: '11px',
            letterSpacing: '0.25em',
            textTransform: 'uppercase',
            color: '#7c5ccc',
          }}
        >
          Miroir
        </span>
      </header>

      <main style={{ maxWidth: '560px', margin: '0 auto', padding: '0 20px 96px' }}>

        {/* ── Input Stage ── */}
        {stage === 'input' && (
          <section
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              paddingTop: '64px',
              gap: '40px',
            }}
          >
            {/* Headline */}
            <div
              className="animate-fadeInUp"
              style={{ textAlign: 'center', animationFillMode: 'both' }}
            >
              <h1
                style={{
                  fontSize: '28px',
                  fontWeight: 300,
                  color: '#f0eaff',
                  letterSpacing: '-0.02em',
                  marginBottom: '12px',
                  lineHeight: 1.3,
                }}
              >
                지금 이 순간, 솔직하게
              </h1>
              <p style={{ fontSize: '13px', color: '#a89fc4' }}>
                판단하지 않아요. 그냥 들을게요.
              </p>
            </div>

            {/* Textarea container */}
            <div
              className="animate-fadeInUp animate-delay-2"
              style={{
                width: '100%',
                borderRadius: '20px',
                padding: '1px',
                background: 'linear-gradient(135deg, rgba(124,92,204,0.4), rgba(42,32,64,0.6))',
                animationFillMode: 'both',
              }}
            >
              <div
                style={{
                  width: '100%',
                  borderRadius: '19px',
                  padding: '20px',
                  background: '#16112a',
                }}
              >
                <textarea
                  style={{
                    width: '100%',
                    background: 'transparent',
                    resize: 'none',
                    fontSize: '14px',
                    lineHeight: '1.8',
                    color: '#f0eaff',
                    minHeight: '140px',
                    caretColor: '#9b7de8',
                    fontFamily: "'Noto Sans KR', system-ui, sans-serif",
                    border: 'none',
                    outline: 'none',
                  }}
                  placeholder="오늘 거울 앞에서 어떤 생각이 들었어?"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSubmit()
                  }}
                />
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: '12px',
                    paddingTop: '12px',
                    borderTop: '1px solid #2a2040',
                  }}
                >
                  <span style={{ fontSize: '11px', color: '#a89fc4', opacity: 0.5 }}>
                    {input.length > 0 ? `${input.length}자` : 'Cmd+Enter로 전송'}
                  </span>
                  <button
                    onClick={handleSubmit}
                    disabled={!input.trim()}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '13px',
                      fontWeight: 500,
                      padding: '10px 20px',
                      borderRadius: '12px',
                      border: 'none',
                      cursor: input.trim() ? 'pointer' : 'not-allowed',
                      background: input.trim()
                        ? 'linear-gradient(135deg, #7c5ccc, #9b7de8)'
                        : '#2a2040',
                      color: input.trim() ? '#fff' : '#a89fc4',
                      transition: 'all 0.3s ease',
                      fontFamily: "'Noto Sans KR', system-ui, sans-serif",
                    }}
                  >
                    <span>분석하기</span>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="M5 12h14M12 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            {/* Error message */}
            {error && (
              <div
                className="animate-fadeIn"
                style={{
                  width: '100%',
                  borderRadius: '12px',
                  padding: '16px',
                  fontSize: '13px',
                  background: 'rgba(248, 113, 113, 0.1)',
                  border: '1px solid rgba(248, 113, 113, 0.3)',
                  color: '#fca5a5',
                }}
              >
                {error}
              </div>
            )}

            {/* Decoration */}
            <div
              className="animate-fadeInUp animate-delay-3"
              style={{ textAlign: 'center', animationFillMode: 'both' }}
            >
              <p style={{ fontSize: '11px', color: '#2a2040' }}>
                ✦ 당신의 기록은 저장되지 않아요 ✦
              </p>
            </div>
          </section>
        )}

        {/* ── Result Stage ── */}
        {stage === 'result' && result && (
          <section
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              paddingTop: '40px',
            }}
          >
            {/* Echo */}
            <div
              className="animate-fadeInUp animate-delay-1"
              style={{
                borderRadius: '14px',
                padding: '16px 20px',
                background: 'rgba(124, 92, 204, 0.07)',
                border: '1px solid rgba(124, 92, 204, 0.15)',
                animationFillMode: 'both',
              }}
            >
              <p style={{ fontSize: '11px', marginBottom: '6px', color: '#7c5ccc', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                당신이 말한 것
              </p>
              <p style={{ fontSize: '13px', fontStyle: 'italic', lineHeight: 1.7, color: '#a89fc4' }}>
                "{input}"
              </p>
            </div>

            {/* Diagnosis */}
            <Card delay={0.1}>
              <p style={{ fontSize: '11px', marginBottom: '12px', color: '#7c5ccc', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                심리 패턴
              </p>
              <PatternBadge pattern={result.pattern} />
              <IntensityBar intensity={result.intensity} />
            </Card>

            {/* Poem */}
            <Card delay={0.2}>
              <p style={{ fontSize: '11px', marginBottom: '16px', color: '#7c5ccc', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                당신에게
              </p>
              <p
                style={{
                  fontFamily: "'Noto Serif KR', Georgia, serif",
                  fontSize: '15px',
                  lineHeight: '2.1',
                  whiteSpace: 'pre-line',
                  color: '#f0eaff',
                }}
              >
                {result.poem}
              </p>
            </Card>

            {/* Summary */}
            <Card delay={0.3}>
              <p style={{ fontSize: '11px', marginBottom: '12px', color: '#7c5ccc', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                지금의 당신
              </p>
              <p style={{ fontSize: '14px', lineHeight: '1.85', color: '#f0eaff' }}>
                {result.summary}
              </p>
            </Card>

            {/* CBT Accordion */}
            <Card delay={0.4}>
              <button
                onClick={() => setShowCbt((v) => !v)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  textAlign: 'left',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 0,
                  color: 'inherit',
                  fontFamily: "'Noto Sans KR', system-ui, sans-serif",
                }}
              >
                <div>
                  <p style={{ fontSize: '11px', marginBottom: '4px', color: '#7c5ccc', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                    지금 할 수 있는 것
                  </p>
                  <p style={{ fontSize: '13px', color: '#a89fc4' }}>
                    {showCbt ? '접기' : '3가지 행동 보기'}
                  </p>
                </div>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#7c5ccc"
                  strokeWidth="2"
                  style={{
                    transform: showCbt ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.3s ease',
                    flexShrink: 0,
                  }}
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>

              {showCbt && (
                <div
                  className="animate-fadeIn"
                  style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '10px' }}
                >
                  {result.cbt.map((action, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        gap: '12px',
                        padding: '12px',
                        borderRadius: '12px',
                        background: 'rgba(124, 92, 204, 0.08)',
                      }}
                    >
                      <span
                        style={{
                          flexShrink: 0,
                          width: '24px',
                          height: '24px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '11px',
                          fontWeight: 600,
                          background: 'rgba(124, 92, 204, 0.3)',
                          color: '#9b7de8',
                        }}
                      >
                        {i + 1}
                      </span>
                      <p style={{ fontSize: '13px', lineHeight: '1.75', color: '#f0eaff' }}>
                        {action}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Reframe Accordion */}
            <Card delay={0.5}>
              <button
                onClick={() => setShowReframe((v) => !v)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  textAlign: 'left',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 0,
                  color: 'inherit',
                  fontFamily: "'Noto Sans KR', system-ui, sans-serif",
                }}
              >
                <div>
                  <p style={{ fontSize: '11px', marginBottom: '4px', color: '#7c5ccc', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                    다시 생각해보기
                  </p>
                  <p style={{ fontSize: '13px', color: '#a89fc4' }}>
                    {showReframe ? '접기' : '새로운 시선 보기'}
                  </p>
                </div>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#7c5ccc"
                  strokeWidth="2"
                  style={{
                    transform: showReframe ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.3s ease',
                    flexShrink: 0,
                  }}
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>

              {showReframe && (
                <div className="animate-fadeIn" style={{ marginTop: '20px' }}>
                  <div
                    style={{
                      padding: '16px',
                      borderRadius: '12px',
                      background: 'linear-gradient(135deg, rgba(124,92,204,0.12), rgba(155,125,232,0.08))',
                      border: '1px solid rgba(124, 92, 204, 0.2)',
                    }}
                  >
                    <p
                      style={{
                        fontFamily: "'Noto Serif KR', Georgia, serif",
                        fontSize: '14px',
                        lineHeight: '1.85',
                        color: '#f0eaff',
                      }}
                    >
                      {result.reframe}
                    </p>
                  </div>
                </div>
              )}
            </Card>

            {/* Reset button */}
            <div
              className="animate-fadeInUp"
              style={{
                paddingTop: '16px',
                paddingBottom: '32px',
                display: 'flex',
                justifyContent: 'center',
                animationDelay: '0.7s',
                animationFillMode: 'both',
              }}
            >
              <button
                onClick={handleReset}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '13px',
                  padding: '12px 24px',
                  borderRadius: '12px',
                  background: 'transparent',
                  border: '1px solid #2a2040',
                  color: '#a89fc4',
                  cursor: 'pointer',
                  transition: 'all 0.3s ease',
                  fontFamily: "'Noto Sans KR', system-ui, sans-serif",
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget
                  el.style.borderColor = '#7c5ccc'
                  el.style.color = '#f0eaff'
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget
                  el.style.borderColor = '#2a2040'
                  el.style.color = '#a89fc4'
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
                다시 기록하기
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
