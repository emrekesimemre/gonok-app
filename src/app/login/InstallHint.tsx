"use client";

import { X } from "lucide-react";
import { useEffect, useState } from "react";

type InstallPrompt = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const dismissalKey = "gonok-install-hint-dismissed";

function wasDismissed() {
  try {
    return (
      localStorage.getItem(dismissalKey) === "1" ||
      localStorage.getItem("gonok-ios-hint-dismissed") === "1"
    );
  } catch {
    return false;
  }
}

export default function InstallHint() {
  const [hint, setHint] = useState<"ios" | "android" | InstallPrompt | null>(
    null,
  );
  const [hidden, setHidden] = useState(false);
  const [prompting, setPrompting] = useState(false);

  function dismiss() {
    setHidden(true);
    setHint(null);
    try {
      localStorage.setItem(dismissalKey, "1");
    } catch {
      // Storage may be disabled. Keep the hint closed for this visit.
    }
  }

  useEffect(() => {
    const mode = window.matchMedia("(display-mode: standalone)");
    const standalone = (navigator as Navigator & { standalone?: boolean })
      .standalone;
    const ios =
      /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(navigator.userAgent);
    if (
      hidden ||
      mode.matches ||
      standalone ||
      (!ios && !android) ||
      wasDismissed()
    )
      return;

    const timer = window.setTimeout(() => setHint(ios ? "ios" : "android"), 0);
    function capture(event: Event) {
      event.preventDefault();
      window.clearTimeout(timer);
      setHint(event as InstallPrompt);
    }
    function modeChanged() {
      if (mode.matches) dismiss();
    }
    if (android) window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", dismiss);
    mode.addEventListener?.("change", modeChanged);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", dismiss);
      mode.removeEventListener?.("change", modeChanged);
    };
  }, [hidden]);

  async function install(event: InstallPrompt) {
    setPrompting(true);
    try {
      await event.prompt();
      if ((await event.userChoice).outcome === "accepted") {
        dismiss();
        return;
      }
    } catch {
      // A browser can withdraw the prompt before the user clicks.
    } finally {
      setPrompting(false);
    }
    setHint((current) => (current === event ? "android" : current));
  }

  if (hidden || !hint) return null;
  return (
    <aside className="install-hint" aria-label="Ana ekrana ekleme">
      <button
        type="button"
        className="btn-ghost hint-close"
        aria-label="Kurulum ipucunu kapat"
        onClick={dismiss}
      >
        <X size={17} aria-hidden="true" />
      </button>
      {hint === "ios" ? (
        <p>
          Safari’de Paylaş menüsünden <strong>Ana Ekrana Ekle</strong>{" "}
          seçeneğine dokunun.
        </p>
      ) : hint === "android" ? (
        <p>
          Tarayıcı menüsünden (⋮){" "}
          <strong>Ana ekrana ekle / Uygulamayı yükle</strong> seçeneğine
          dokunun.
        </p>
      ) : (
        <>
          <p>Gönok’u ana ekrana ekleyip uygulama gibi kullanabilirsiniz.</p>
          <button
            type="button"
            className="btn-primary"
            disabled={prompting}
            onClick={() => install(hint)}
          >
            Uygulamayı Yükle
          </button>
        </>
      )}
    </aside>
  );
}
