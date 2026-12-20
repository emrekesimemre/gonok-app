import { Brand } from "@/components/Brand";
import { getLogo } from "@/lib/logo";
import LoginForm from "./LoginForm";
export default function Login() {
  return (
    <main className="login">
      <section className="login-brand">
        <Brand logo={getLogo()} />
        <h1>GÖNOK</h1>
        <p>OKÇULUK KULÜBÜ</p>
        <div className="stripe" />
        <p>Haftalık atış sonuçları ve sporcu takibi.</p>
      </section>
      <section className="login-form">
        <LoginForm />
      </section>
    </main>
  );
}
