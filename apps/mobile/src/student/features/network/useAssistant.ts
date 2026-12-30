// Quản lý câu hỏi, lịch sử hội thoại và phản hồi của trợ lý AI.
import { useEffect, useState } from 'react';
import type { AiTurn, Page } from '../../models';
import type { Api } from '../../../services/api';

export function useAssistant(api: Api, token: string, page: Page, currentToken: { current: string },
  busy: boolean, run: (task: () => Promise<void>) => Promise<void>) {
  const [threads, setThreads] = useState<AiTurn[][]>([[]]);
  const [threadIndex, setThreadIndex] = useState(0);
  const turns = threads[threadIndex];
  const [assistantPending, setAssistantPending] = useState('');
  const [assistantBalance, setAssistantBalance] = useState<number>();
  const [question, setQuestion] = useState('');
  useEffect(() => {
    if (page !== 'assistant' || !token) return;
    let active = true;
    void api<{ balance: number }>('/points').then(({ balance }) => {
      if (active) setAssistantBalance(balance);
    }).catch(() => {});
    return () => { active = false; };
  }, [page, token, api]);
  function askAssistant(value: string) {
    const input = value.trim();
    if (!input || busy || assistantPending) return;
    setAssistantPending(input);
    setQuestion('');
    const session = token;
    void run(async () => {
      try {
        const reply = await api<Omit<AiTurn, 'question'> & { balance?: number }>('/ai/chat', 'POST', {
          question: input, history: turns.slice(-4).map(({ question, answer }) => ({ question, answer })),
        });
        if (currentToken.current !== session) return;
        setThreads(current => current.map((thread,i) => i === threadIndex ? [...thread, { question: input, ...reply }] : thread));
        if (reply.balance !== undefined) setAssistantBalance(reply.balance);
      } catch (error) {
        if (currentToken.current === session) setQuestion(input);
        throw error;
      } finally {
        if (currentToken.current === session) setAssistantPending('');
      }
    });
  }
  function resetAssistant() {
    setThreads([[]]);
    setThreadIndex(0);
    setAssistantPending('');
    setAssistantBalance(undefined);
    setQuestion('');
  }
  return { threads, setThreads, threadIndex, setThreadIndex, turns, assistantPending,
    assistantBalance, question, setQuestion, askAssistant, resetAssistant };
}
