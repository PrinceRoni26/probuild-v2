"use client";

import { useSyncExternalStore } from "react";
import { lessonById, type LessonId } from "@/features/tutorial/utils/tourSteps";

/**
 * Where the estimator is in the tutorial (D-139). Kept in this browser only (a light per-viewer
 * convenience): the lesson, the step and the practice project the tour works on.
 */
export type TourState = { lesson: LessonId; step: number; practiceId: string | null };

const KEY = "probuild.tour";
const DONE_KEY = "probuild.tour.done";
const listeners = new Set<() => void>();
let cache: { raw: string | null; state: TourState | null } = { raw: null, state: null };
let doneCache: { raw: string | null; done: LessonId[] } = { raw: null, done: [] };
// Fallback when storage is blocked.
const memory: Record<string, string | null> = {};

function read(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch { /* storage blocked: the tour still runs until the page reloads */ }
  memory[key] = value;
  listeners.forEach((listener) => listener());
}
const raw = (key: string) => read(key) ?? memory[key] ?? null;

function snapshot(): TourState | null {
  const value = raw(KEY);
  if (value !== cache.raw) {
    let state: TourState | null = null;
    try { state = value ? (JSON.parse(value) as TourState) : null; } catch { state = null; }
    cache = { raw: value, state };
  }
  return cache.state;
}
function doneSnapshot(): LessonId[] {
  const value = raw(DONE_KEY);
  if (value !== doneCache.raw) {
    let done: LessonId[] = [];
    try { done = value ? (JSON.parse(value) as LessonId[]) : []; } catch { done = []; }
    doneCache = { raw: value, done };
  }
  return doneCache.done;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === KEY || event.key === DONE_KEY) listener(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}
const set = (state: TourState | null) => write(KEY, state ? JSON.stringify(state) : null);
const EMPTY: LessonId[] = [];

export const tour = {
  start(lesson: LessonId, practiceId: string | null) { set({ lesson, step: 0, practiceId }); },
  next() {
    const state = snapshot();
    if (!state) return;
    const steps = lessonById(state.lesson).steps.length;
    if (state.step + 1 >= steps) tour.finish();
    else set({ ...state, step: state.step + 1 });
  },
  back() {
    const state = snapshot();
    if (state && state.step > 0) set({ ...state, step: state.step - 1 });
  },
  setPractice(practiceId: string) {
    const state = snapshot();
    if (state) set({ ...state, practiceId });
  },
  finish() {
    const state = snapshot();
    if (state) write(DONE_KEY, JSON.stringify([...new Set([...doneSnapshot(), state.lesson])]));
    set(null);
  },
  exit() { set(null); },
};

/** The running tour, or null. Null on the server, so nothing flashes before the page loads. */
export function useTour() {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** Lessons this browser has finished. */
export function useDoneLessons() {
  return useSyncExternalStore(subscribe, doneSnapshot, () => EMPTY);
}
