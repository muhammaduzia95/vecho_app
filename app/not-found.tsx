import Link from 'next/link';
export default function NotFound() {
  return <main className="login-wrap"><div className="card login-card"><span className="logo-word">vech<i>o</i></span><h1 style={{ fontSize: 22 }}>Page not found</h1><p className="muted">That page doesn’t exist or was removed.</p><Link className="btn btn-primary" href="/">Go to dashboard</Link></div></main>;
}
