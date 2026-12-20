"use client";
import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
export default function LoginForm() {
  const [error, setError] = useState(""),
    [hint, setHint] = useState(false);
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const safari =
      /Safari/.test(navigator.userAgent) &&
      !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone;
    const timer = window.setTimeout(
      () =>
        setHint(
          !!(
            ios &&
            safari &&
            !standalone &&
            localStorage.getItem("gonok-ios-hint-dismissed") !== "1"
          ),
        ),
      0,
    );
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const password = new FormData(e.currentTarget).get("password");
          try {
            const r = await fetch("/api/auth/login", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ password }),
            });
            if (r.ok) {
              router.push("/");
              router.refresh();
            } else if (r.status === 429) setError((await r.json()).error);
            else
              setError(
                r.status === 401
                  ? "Şifre hatalı."
                  : "Giriş yapılamadı. Lütfen tekrar deneyin.",
              );
          } catch {
            setError("Bağlantı kurulamadı.");
          }
        }}
      >
        <p className="eyebrow">YÖNETİM GİRİŞİ</p>
        <h1>Hoş geldiniz</h1>
        <p>Devam etmek için yönetici şifrenizi girin.</p>
        <label htmlFor="password">Şifre</label>
        <div className="password-field">
          <input
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            required
            autoComplete="current-password"
          />
          <button
            type="button"
            className="btn-ghost"
            aria-label={visible ? "Şifreyi gizle" : "Şifreyi göster"}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
        <button className="primary">Giriş Yap</button>
      </form>
      {hint && (
        <aside className="ios-hint">
          <p>
            Gönok’u uygulama gibi kullanmak için Safari’de Paylaş menüsünden{" "}
            <strong>Ana Ekrana Ekle</strong> seçeneğine dokunun.
          </p>
          <button
            onClick={() => {
              localStorage.setItem("gonok-ios-hint-dismissed", "1");
              setHint(false);
            }}
          >
            Kapat
          </button>
        </aside>
      )}
    </>
  );
}
