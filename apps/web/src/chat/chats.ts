import type { Plan, Reference, Translation } from '@ananas/core';
import { useCallback, useEffect, useState } from 'react';

export interface Turn {
  id: string;
  question: string;
  status: 'thinking' | 'searching' | 'reading' | 'writing' | 'done' | 'failed' | 'stopped';
  /** Whether a model wrote it, or only the passages are there. */
  written: boolean;
  plan?: Plan;
  /** How many languages it is asked in. */
  languages: number;
  translations: Translation[];
  /** How many pages were opened. */
  pages: number;
  references: Reference[];
  answer: string;
}
export interface Chat {
  id: string;
  title: string;
  changed: number;
  turns: Turn[];
}

const KEY = 'ananas.chats';
const MOST = 100;

function read(): Chat[] {
  try {
    const chats = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Chat[];
    // Whatever was being written when the page closed will not be finished.
    for (const chat of chats) for (const turn of chat.turns) if (!isOver(turn)) turn.status = 'stopped';
    return chats;
  } catch {
    return [];
  }
}

function save(chats: Chat[]): void {
  for (let keep = Math.min(chats.length, MOST); keep >= 0; keep = keep > 1 ? Math.floor(keep * 0.7) : keep - 1) {
    try {
      localStorage.setItem(KEY, JSON.stringify(chats.slice(0, keep)));
      return;
    } catch {
      // The browser gives us about 5 MB. When they are used up, the oldest chats go.
    }
  }
}

export const isOver = (turn: Turn) => ['done', 'failed', 'stopped'].includes(turn.status);
export const newId = () => Math.random().toString(36).slice(2, 10);

/** All chats, newest first. They live in this browser and nowhere else. */
export function useChats() {
  const [chats, setChats] = useState(read);
  const settled = chats.every((chat) => chat.turns.every(isOver));
  useEffect(() => {
    // An answer changes many times a second while it is written. It is saved when it is finished.
    if (settled) save(chats);
  }, [chats, settled]);

  const addTurn = useCallback((chatId: string, turn: Turn) => {
    setChats((all) => {
      const chat = all.find((item) => item.id === chatId) ?? { id: chatId, title: turn.question, changed: 0, turns: [] };
      const next = { ...chat, changed: Date.now(), turns: [...chat.turns, turn] };
      return [next, ...all.filter((item) => item.id !== chatId)];
    });
  }, []);
  const changeTurn = useCallback((chatId: string, turnId: string, change: Partial<Turn>) => {
    setChats((all) =>
      all.map((chat) =>
        chat.id === chatId ? { ...chat, turns: chat.turns.map((turn) => (turn.id === turnId ? { ...turn, ...change } : turn)) } : chat,
      ),
    );
  }, []);
  const remove = useCallback((chatId: string) => setChats((all) => all.filter((chat) => chat.id !== chatId)), []);
  return { chats, addTurn, changeTurn, remove };
}
