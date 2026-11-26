import { redirect } from 'next/navigation';
import { currentStore } from '@/lib/auth';
import { waLink } from '@/lib/format';
import LoginForm from './LoginForm';

export const metadata = { title: 'Log in' };

export default async function LoginPage() {
  if (await currentStore()) redirect('/');
  const site = process.env.WEBSITE_URL || 'https://vecho.pk';
  return (
    <main className="login-wrap">
      <div className="card login-card">
        <a className="logo" href={site} aria-label="Vecho"><span className="logo-word">vech<i>o</i></span></a>
        <div><h1 style={{ fontSize: 22 }}>Log in to your store</h1><p className="muted">Use the email and password you signed up with.</p></div>
        <LoginForm />
        <p className="small muted">Forgot your password? <a href={waLink('923358324675', 'Hi Vecho, I forgot my dashboard password.')} target="_blank" rel="noopener">Message us on WhatsApp</a></p>
        <p className="small muted">New to Vecho? <a href={site + '/signup'}>Create your store</a></p>
      </div>
    </main>
  );
}
