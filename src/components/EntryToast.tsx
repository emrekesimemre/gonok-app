"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CircleCheck, CircleAlert, X } from "lucide-react";

type Question = { title: string; detail: string; action: string; danger?: boolean };
type Notice = { message: string; error: boolean };

export function useEntryToast() {
  const [question, setQuestion] = useState<Question | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const pending = useRef<((value: boolean) => void) | null>(null);

  function ask(prompt: Question) {
    pending.current?.(false);
    setNotice(null);
    setQuestion(prompt);
    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
    });
  }

  const answer = useCallback((value: boolean) => {
    pending.current?.(value);
    pending.current = null;
    setQuestion(null);
  }, []);

  function notify(message: string, error = false) {
    if (!pending.current) setNotice({ message, error });
  }

  useEffect(() => () => pending.current?.(false), []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(
      () => setNotice(null),
      notice.error ? 5500 : 2600,
    );
    return () => window.clearTimeout(timer);
  }, [notice]);

  const toast = question ? (
    <Confirmation question={question} answer={answer} />
  ) : notice ? (
    <aside className="entry-toast" role={notice.error ? "alert" : "status"}>
      {notice.error ? (
        <CircleAlert className="error" size={20} />
      ) : (
        <CircleCheck className="positive" size={20} />
      )}
      <strong>{notice.message}</strong>
      <button
        type="button"
        className="btn-ghost"
        aria-label="Bildirimi kapat"
        onClick={() => setNotice(null)}
      >
        <X size={17} />
      </button>
    </aside>
  ) : null;
  return { ask, notify, toast };
}

export type EntryActions = Pick<
  ReturnType<typeof useEntryToast>,
  "ask" | "notify"
>;

function Confirmation({
  question,
  answer,
}: {
  question: Question;
  answer: (value: boolean) => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const origin = document.activeElement;
    cancel.current?.focus({ preventScroll: true });
    function outside(event: PointerEvent) {
      if (!panel.current?.contains(event.target as Node)) answer(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      if (
        origin instanceof HTMLElement &&
        document.activeElement === document.body
      )
        origin.focus({ preventScroll: true });
    };
  }, [answer]);
  return (
    <aside
      className="entry-toast"
      ref={panel}
      role="dialog"
      aria-labelledby="entry-question"
      aria-describedby="entry-detail"
      onKeyDown={(e) => {
        if (e.key === "Escape") answer(false);
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          answer(false);
      }}
    >
      <CircleAlert size={21} color="var(--gold)" />
      <div>
        <strong id="entry-question">{question.title}</strong>
        <p id="entry-detail">{question.detail}</p>
        <div className="actions">
          <button ref={cancel} type="button" onClick={() => answer(false)}>
            Vazgeç
          </button>
          <button
            type="button"
            className={question.danger ? "btn-danger" : "btn-primary"}
            onClick={() => answer(true)}
          >
            {question.action}
          </button>
        </div>
      </div>
    </aside>
  );
}
