"use client";
import InstallHint from "./InstallHint";
import { useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
export default function LoginForm() {
  const [error, setError] = useState("");
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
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
            ref={passwordRef}
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            inputMode="text"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            autoComplete="current-password"
          />
          <button
            type="button"
            className="btn-ghost"
            aria-label={visible ? "Şifreyi gizle" : "Şifreyi göster"}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              setVisible(!visible);
              if (event.detail > 0) passwordRef.current?.focus();
            }}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
        <button className="primary">Giriş Yap</button>
      </form>
      <InstallHint />
    </>
  );
}
