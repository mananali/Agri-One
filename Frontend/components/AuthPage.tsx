import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { PublicHeader } from "@/components/PublicSite";

function LoginPage() {
  return <main className="login-page">
    <section className="login-form-side" aria-label="Account sign in">
      <aside className="contact-card login-card"><Link href="/cart" className="login-back-link" aria-label="Back to cart" title="Back to cart" style={{ width: 44, height: 42, minWidth: 44, minHeight: 42, display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 14, border: "2px solid #94c9a0", borderRadius: 11, background: "#e8f5ea", color: "#05652f", boxShadow: "0 5px 13px #0877432b" }}><svg className="login-back-icon" viewBox="0 0 24 24" aria-hidden="true" style={{ width: 23, height: 23, display: "block", flex: "none", fill: "none", stroke: "currentColor", strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round" }}><path d="M14.5 5.5 8 12l6.5 6.5M8 12h12"/></svg></Link><h1>Sign in to your account</h1><AuthForm mode="login"/><p className="auth-switch">New to Agri-One? <Link href="/register">Create an account</Link></p></aside>
    </section>
  </main>;
}

function RegisterPage() {
  return <><PublicHeader/><main className="info-page"><div className="eyebrow"><span/> AGRI-ONE / REGISTER</div><div className="info-layout"><div><h1>Join the Agri-One network</h1><p className="info-intro">Create a retailer or supplier account to get started. Your business will be reviewed before ordering is enabled.</p><div className="info-list">{["Retailer and supplier business accounts", "Secure password based sign in", "Organizations are reviewed before ordering"].map((item, index) => <div key={item}><span>{String(index + 1).padStart(2, "0")}</span>{item}</div>)}</div></div><aside className="contact-card"><div className="eyebrow">SECURE BUSINESS ACCESS</div><h2>Create your business account</h2><AuthForm mode="register"/><p className="auth-switch">Already registered? <Link href="/login">Sign in</Link></p></aside></div></main></>;
}

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  return mode === "login" ? <LoginPage/> : <RegisterPage/>;
}
