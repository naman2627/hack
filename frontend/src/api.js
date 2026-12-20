/**
 * Every backend call lives here. Nothing else in the app talks to the network.
 *
 * The UI uses the VoiceCRM visit shape (see mockData.js). The backend currently
 * returns the shape in ../../CONTRACT.md, so toVisit() accepts either one.
 */
import { SAMPLE_VISIT } from './mockData'
import { clockTime, toDateKey } from './format'

const BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'

/** The backend could not be reached at all, as opposed to returning an error. */
export class OfflineError extends Error {}

async function request(path, options = {}, timeoutMs = 4000) {
  let res
  try {
    res = await fetch(`${BASE}${path}`, { ...options, signal: AbortSignal.timeout(timeoutMs) })
  } catch (err) {
    if (err.name === 'TimeoutError') throw new Error('The server took too long to respond.')
    throw new OfflineError('Backend is not reachable.')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(
      body?.error?.message ?? `The server could not process this (error ${res.status}).`
    )
  }
  return res.json()
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

/** Resolves "today", "tomorrow" or a weekday name to its next date. */
function dateFromText(text) {
  const lower = text.toLowerCase()
  const date = new Date()
  if (/\btoday\b/.test(lower)) return toDateKey(date)
  if (/\btomorrow\b/.test(lower)) {
    date.setDate(date.getDate() + 1)
    return toDateKey(date)
  }
  const weekday = WEEKDAYS.findIndex((name) => lower.includes(name))
  if (weekday === -1) return null
  date.setDate(date.getDate() + ((weekday - date.getDay() + 7) % 7))
  return toDateKey(date)
}

/** CONTRACT.md shape -> VoiceCRM shape. Fields the backend lacks stay empty. */
function fromContract(v) {
  const promises = v.promises ?? []
  // The amount and the date can sit in different promises, e.g. "Payment to be
  // cleared today" and "Pending dues of Rs 15000 to be cleared".
  const payments = promises.filter((p) => /\b(pay\w*|paid|dues?|pending|clear\w*)\b/i.test(p))
  const amount = payments.map((p) => /(?:₹|\brs\.?)\s*(\d[\d,]*)/i.exec(p)).find(Boolean)
  const orderItems = (v.order_summary ?? '').replace(/\s*requested$/i, '') || null
  const paymentDate = payments.map(dateFromText).find(Boolean) ?? null

  const missing = []
  if (!orderItems) missing.push('Order not mentioned')
  if (!amount) missing.push('Payment amount not mentioned')
  if (!paymentDate) missing.push('Payment date not mentioned')
  if (!v.follow_up_date) missing.push('Next follow-up date not mentioned')

  const nextSteps = (v.next_steps ?? []).map((action) => ({ action, due_date: null }))
  if (v.follow_up_date) {
    nextSteps.push({ action: 'Follow up with the shop', due_date: v.follow_up_date })
  }

  return {
    id: v.id,
    timestamp: v.timestamp,
    client_name: v.shop_name,
    visit_summary: [v.order_summary, ...promises].filter(Boolean).join('; '),
    discussed: v.products_discussed,
    promised: {
      order_items: orderItems,
      payment_amount: amount ? Number(amount[1].replace(/,/g, '')) : null,
      payment_due_date: paymentDate,
    },
    next_steps: nextSteps,
    missing_info: missing,
    risk_alert: null,
    sentiment: null,
    is_due_today: v.is_due_today,
    whatsapp_draft: v.whatsapp_draft,
  }
}

/** Accepts either shape and guarantees arrays and `promised` are never null. */
export function toVisit(raw) {
  const v = 'client_name' in raw ? raw : fromContract(raw)
  return {
    id: String(v.id),
    timestamp: v.timestamp ?? null,
    client_name: v.client_name || 'Unknown shop',
    visit_summary: v.visit_summary || 'No order or payment discussed.',
    discussed: v.discussed ?? [],
    promised: {
      order_items: v.promised?.order_items || null,
      payment_amount: v.promised?.payment_amount ?? null,
      payment_due_date: v.promised?.payment_due_date || null,
    },
    next_steps: v.next_steps ?? [],
    missing_info: v.missing_info ?? [],
    risk_alert: v.risk_alert || null,
    sentiment: v.sentiment ?? null,
    is_due_today: Boolean(v.is_due_today),
    whatsapp_draft: v.whatsapp_draft ?? '',
  }
}

/** GET /api/health: 'live', or 'mock' when recordings get a canned transcript. */
export async function getMode() {
  const health = await request('/api/health')
  return health.stt === 'mock' ? 'mock' : 'live'
}

/** GET /api/visits. The backend already sends newest first. */
export async function getVisits() {
  const data = await request('/api/visits')
  return data.map(toVisit)
}

/** POST /api/visits/process with an audio file. */
export async function processAudio(blob, filename) {
  const form = new FormData()
  form.append('file', blob, filename)
  const visit = toVisit(await request('/api/visits/process', { method: 'POST', body: form }, 90000))
  return { ...visit, timestamp: visit.timestamp ?? clockTime() }
}

let sampleIndex = 0

/** Sends the backend's next sample transcript (GET /api/samples) through the real pipeline. */
export async function processSample() {
  const samples = await request('/api/samples')
  if (samples.length === 0) throw new Error('The backend has no sample notes.')
  const { transcript } = samples[sampleIndex++ % samples.length]
  const raw = await request(
    '/api/visits/process',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript }),
    },
    90000
  )
  const visit = toVisit(raw)
  return { ...visit, timestamp: visit.timestamp ?? clockTime() }
}

/** Offline stand-in for processSample, after a pause that stands in for the AI. */
export async function simulateVisit() {
  await new Promise((resolve) => setTimeout(resolve, 1100))
  return { ...SAMPLE_VISIT, id: `sample_${Date.now()}`, timestamp: clockTime() }
}
