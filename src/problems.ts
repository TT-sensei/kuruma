// 問題バンク：旧「くるまスタディ・サーキット」の問題データをそのまま使う。
// js/questions.js（321問）と js/easy-questions.js（231問）は index.html で
// 先に読み込まれ、window.GAME_DATA / window.EASY_QUESTIONS に入る。
// 出題プールの作り方は旧 game.js と同じ：
//   ・算数・理科・社会はやさしい専用問題（EASY_QUESTIONS）を使う
//   ・国語は questions.js の100問を使う
//   ・レベル（きほん／ふつう／ちょうせん）は国語にだけ適用する
// 1レースはシャッフルしたプールから5問（重複なし）。
import { MathProblem } from './types';

export type SubjectFilter = 'both' | '国語' | '算数' | '理科' | '社会';
export type GradeFilter = 'all' | '1' | '2' | '3';

export interface BankQuestion {
  id: string;
  subject: string;
  grade: number;
  topic: string;
  prompt: string;
  choices: { value: string | number; label: string }[];
  correctValue: string | number;
  explanation: string;
}

interface GameData {
  game?: { questionsPerRace?: number };
  questions?: BankQuestion[];
}

declare global {
  interface Window {
    GAME_DATA?: GameData;
    EASY_QUESTIONS?: BankQuestion[];
  }
}

function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getRacePool(subject: SubjectFilter, grade: GradeFilter): BankQuestion[] {
  const main: BankQuestion[] = window.GAME_DATA?.questions ?? [];
  const easy: BankQuestion[] = window.EASY_QUESTIONS ?? [];
  const source = [...easy, ...main.filter((q) => q.subject === '国語')];
  const pool = source.filter(
    (q) =>
      q.choices &&
      q.choices.length === 2 &&
      (subject === 'both' || q.subject === subject) &&
      (q.subject !== '国語' || grade === 'all' || String(q.grade) === grade)
  );
  // 条件に合う問題がないときは、条件を外した全体から出す（旧ゲームは
  // 「もんだいがないよ」で止まっていたが、新しいレースでは空振りさせない）。
  return pool.length > 0 ? pool : source.filter((q) => q.choices && q.choices.length === 2);
}

export function countRacePool(subject: SubjectFilter, grade: GradeFilter): number {
  return getRacePool(subject, grade).length;
}

function toMathProblem(q: BankQuestion, questionNumber: number): MathProblem {
  const correctLabel = q.choices.find(
    (c) => String(c.value) === String(q.correctValue)
  )?.label;
  const labels = shuffled(q.choices.map((c) => String(c.label)));
  const answer = correctLabel ?? labels[0];
  const correctLane = (labels[0] === answer ? 0 : 1) as 0 | 1;
  return {
    subject: q.subject,
    topic: q.topic ?? '',
    explanation: q.explanation ?? '',
    answer,
    choices: [labels[0], labels[1]],
    correctLane,
    displayText: q.prompt,
    opName: q.subject,
    questionNumber,
  };
}

export function pickRaceQuestions(
  subject: SubjectFilter,
  grade: GradeFilter,
  count: number
): MathProblem[] {
  const pool = getRacePool(subject, grade);
  return shuffled(pool)
    .slice(0, Math.min(count, pool.length))
    .map((q, i) => toMathProblem(q, i + 1));
}
