"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

export function PullToRefresh({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (pending) return;
    let origin: Touch | undefined;
    let armed = false;
    let scrollArea: Element | null = null;

    function cancel() {
      origin = undefined;
      scrollArea = null;
      armed = false;
      setReady(false);
    }

    function start(event: TouchEvent) {
      cancel();
      if (!(event.target instanceof Element)) return;
      scrollArea = event.target.closest(".app-scroll");
      if (
        event.touches.length !== 1 ||
        !scrollArea ||
        scrollArea.scrollTop > 0 ||
        window.scrollY > 0 ||
        !matchMedia("(max-width: 767.98px), (pointer: coarse), (display-mode: standalone)").matches ||
        document.querySelector('dialog[open], .modal-backdrop, [role="dialog"]') ||
        event.target.closest("input, textarea, select, [contenteditable]")
      ) return;
      origin = event.touches[0];
    }

    function move(event: TouchEvent) {
      if (!origin) return;
      const touch = event.touches[0];
      const dx = Math.abs(touch.clientX - origin.clientX);
      const dy = touch.clientY - origin.clientY;
      if (Math.max(dx, Math.abs(dy)) < 6 && !armed) return;
      if (!scrollArea || scrollArea.scrollTop > 0 || window.scrollY > 0 || dy <= dx * 1.5)
        return cancel();
      armed = dy >= 70;
      setReady(armed);
    }

    function end() {
      if (armed) {
        // The workspace pages fetch their own data on mount.
        startTransition(() => {
          setRevision((value) => value + 1);
          router.refresh();
        });
      }
      cancel();
    }

    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", cancel);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", cancel);
    };
  }, [router, pending]);

  return (
    <>
      {(ready || pending) && (
        <div className="pull-indicator" role="status">Yenileniyor...</div>
      )}
      <main key={revision} className="app-content">{children}</main>
    </>
  );
}
