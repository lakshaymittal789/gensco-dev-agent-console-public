import { useRef, useState } from 'react'
import { AnswerCard } from './AnswerCard'
import { getSuggestedQuestions, getSuggestedAnswer, answerQuestion, type AnswerResult } from '../../api/ask'

export function PromptBar() {
  const questions = useRef(getSuggestedQuestions()).current
  const [activeChip, setActiveChip] = useState<number | null>(0)
  const [result, setResult] = useState<AnswerResult>(() => getSuggestedAnswer(0))
  const [value, setValue] = useState('')

  const chooseChip = (index: number) => {
    setValue('')
    setActiveChip(index)
    setResult(getSuggestedAnswer(index))
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const text = value.trim()
    if (!text) return
    setActiveChip(null)
    setResult(await answerQuestion(text))
  }

  return <div className="kd-ask">
    <form onSubmit={event => void submit(event)} autoComplete="off">
      <label htmlFor="askInput" className="sr-only">Ask a question about your data</label>
      <input id="askInput" type="text" placeholder="Ask about part numbers, regions, open requests or trends" value={value} onChange={event => setValue(event.target.value)} />
      <button className="kd-go" type="submit">Ask</button>
    </form>
    <div className="kd-chips">
      {questions.map((question, index) => <button key={question} type="button" className="kd-qchip" aria-pressed={activeChip === index} onClick={() => chooseChip(index)}>{question}</button>)}
    </div>
    <AnswerCard result={result} />
  </div>
}
