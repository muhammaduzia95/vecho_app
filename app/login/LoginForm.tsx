'use client';
import { useActionState } from 'react';
import { loginAction, type LoginState } from '../actions/auth';

export default function LoginForm() {
  const [state, run, pending] = useActionState<LoginState, FormData>(loginAction, null);
  return (
    <form action={run} className="col" key={state?.at}>
      {state?.error ? <div className="notice err" role="alert"><span>{state.error}</span></div> : null}
      <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" required defaultValue={state?.email || ''} /></div>
      <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required /></div>
      <button className="btn btn-primary btn-lg" disabled={pending}>{pending ? <span className="spinner" /> : null}Log in</button>
    </form>
  );
}
