/// <reference types="node" />

type ApiRequest = {
  method?: string
  body?: unknown
}

type ApiResponse = {
  status: (code: number) => ApiResponse
  json: (body: unknown) => void
}

const schema = {
  type: 'OBJECT',
  properties: {
    matches: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          label: { type: 'STRING' },
          confidence: { type: 'NUMBER' },
          box: {
            type: 'OBJECT',
            properties: {
              x: { type: 'NUMBER' },
              y: { type: 'NUMBER' },
              width: { type: 'NUMBER' },
              height: { type: 'NUMBER' },
            },
            required: ['x', 'y', 'width', 'height'],
          },
        },
        required: ['label', 'confidence', 'box'],
      },
    },
  },
  required: ['matches'],
}

function clamp(value: unknown, fallback = 0) {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : fallback
  return Math.min(1, Math.max(0, number))
}

function normalizeCoordinate(value: unknown) {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : 0
  // Some vision responses express normalized coordinates as 0–100 despite
  // the schema asking for 0–1. Normalize both forms before rendering.
  return clamp(number > 1 ? number / 100 : number)
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return res.status(503).json({ error: 'GEMINI_API_KEY is not configured' })

  const body = (req.body ?? {}) as { image?: unknown; target?: unknown }
  const image = typeof body.image === 'string' ? body.image : ''
  const target = typeof body.target === 'string' ? body.target.trim() : ''
  if (!image || !target) return res.status(400).json({ error: 'image and target are required' })

  const imageData = image.includes(',') ? image.split(',')[1] : image
  const configuredModel = process.env.GEMINI_MODEL?.trim()
  const modelCandidates = [...new Set([configuredModel || 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite'])]
  const prompt = [
    `Find every visible instance of: “${target}”.`,
    'This is a physical search task. Match the description by appearance, color, shape, and context.',
    'Do not guess or hallucinate an object that is not visible. Return an empty matches array when unsure.',
    'For each match, return the tightest possible box around only the visible object, excluding surrounding table, floor, or background. Return x, y, width, and height as decimals from 0 to 1 relative to the image, never as percentages from 0 to 100.',
    'Return only the requested JSON structure.',
  ].join(' ')

  try {
    const requestBody = JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          { text: prompt },
          { inline_data: { mime_type: 'image/jpeg', data: imageData } },
        ],
      }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: schema,
      },
    })

    let response: Response | undefined
    let fallbackError = ''
    for (const model of modelCandidates) {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: requestBody,
      })
      if (response.ok || response.status !== 404) break
      fallbackError = await response.text()
    }

    if (!response || !response.ok) {
      const message = fallbackError || (response ? await response.text() : 'No response from Gemini')
      return res.status(502).json({ error: `Gemini request failed: ${message.slice(0, 300)}` })
    }

    const result = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
    const text = result.candidates?.[0]?.content?.parts?.[0]?.text
    if (!text) return res.status(502).json({ error: 'Gemini returned no structured result' })

    const parsed = JSON.parse(text) as { matches?: Array<{ label?: unknown; confidence?: unknown; box?: Record<string, unknown> }> }
    const matches = (parsed.matches ?? []).slice(0, 5).map((match, index) => {
      const left = normalizeCoordinate(match.box?.x)
      const top = normalizeCoordinate(match.box?.y)
      return {
        id: `gemini-${index}`,
        label: typeof match.label === 'string' ? match.label : target,
        score: clamp(match.confidence, 0.6),
        left,
        top,
        width: Math.min(normalizeCoordinate(match.box?.width), 1 - left),
        height: Math.min(normalizeCoordinate(match.box?.height), 1 - top),
        isTarget: true,
        color: '#c7ff4a',
      }
    }).filter((match) => match.width > 0.01 && match.height > 0.01)

    return res.status(200).json({ matches })
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Vision request failed' })
  }
}
