import { PROMPT_ANSWERS, type AnswerChart } from '../data/kpiSample'

export interface AnswerResult {
  questionLabel: string
  title: string
  text: string
  chart: AnswerChart | null
  simulated: boolean
}

const FALLBACK_TITLE = 'This demo answers a few sample questions'
const FALLBACK_TEXT = 'Try one of the suggested questions above, or ask about part numbers, regions, open requests, trends or accounts.'

export function getSuggestedQuestions(): string[] {
  return PROMPT_ANSWERS.map(answer => answer.question)
}

export function getSuggestedAnswer(index: number): AnswerResult {
  const answer = PROMPT_ANSWERS[index]
  return { questionLabel: `Suggested question: ${answer.question}`, title: answer.title, text: answer.text, chart: answer.chart, simulated: true }
}

export async function answerQuestion(text: string): Promise<AnswerResult> {
  const query = text.toLowerCase()
  const match = PROMPT_ANSWERS.find(answer => answer.keywords.some(keyword => query.includes(keyword)))
  const questionLabel = `You asked: ${text}`
  if (!match) return { questionLabel, title: FALLBACK_TITLE, text: FALLBACK_TEXT, chart: null, simulated: false }
  return { questionLabel, title: match.title, text: match.text, chart: match.chart, simulated: true }
}
