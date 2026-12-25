import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { QUESTIONS, SUGGESTIONS, bestFit, type FitId } from '../data/bestFit';

export function BestFit({ onOpen }: { onOpen: (id: FitId) => void }) {
  const [answers, setAnswers] = useState<number[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(0);
  const step = answers.length;
  // Each tap replaces the buttons, so keyboard and screen reader users are taken to the new question.
  useEffect(() => {
    if (shown.current !== step) {
      heading.current?.closest('.scroll-content')?.scrollTo({ top: 0, behavior: 'instant' });
      heading.current?.focus();
    }
    shown.current = step;
  }, [step]);

  if (step === QUESTIONS.length) return <div className="unni-fit" key="result">
    <h3 ref={heading} tabIndex={-1}>Here is what I would suggest</h3>
    <ol className="fit-results">
      {bestFit(answers).map(id => <li key={id}>
        <button type="button" onClick={() => onOpen(id)}>
          <span><strong>{SUGGESTIONS[id].title}</strong> <small>{SUGGESTIONS[id].note}</small></span>
          <ArrowRight aria-hidden="true" />
        </button>
      </li>)}
    </ol>
    <button type="button" className="unni-minor" onClick={() => setAnswers([])}><RotateCcw aria-hidden="true" /> Start again</button>
  </div>;

  const question = QUESTIONS[step];
  return <div className="unni-fit" key={step}>
    <div className="fit-progress" aria-hidden="true">{QUESTIONS.map((q, i) => <i key={q.ask} data-done={i <= step || undefined} />)}</div>
    <h3 ref={heading} tabIndex={-1}><small>Question {step + 1} of {QUESTIONS.length}</small> {question.ask}</h3>
    <div className="fit-options">
      {question.options.map((option, i) => <button type="button" key={option.label} onClick={() => setAnswers([...answers, i])}>
        {option.label}<ArrowRight aria-hidden="true" />
      </button>)}
    </div>
    {step > 0 && <button type="button" className="unni-minor" onClick={() => setAnswers(answers.slice(0, -1))}>
      <ArrowLeft aria-hidden="true" /> Previous question
    </button>}
  </div>;
}
