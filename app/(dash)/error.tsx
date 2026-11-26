'use client';
export default function DashError({ reset }: { error: Error; reset: () => void }) {
  return <div className="card card-body col"><h1 style={{ fontSize: 20 }}>Something went wrong</h1><p className="muted">This page couldn’t load. Please try again. If it keeps happening, message Vecho support on WhatsApp.</p><div className="row"><button className="btn btn-primary" onClick={reset}>Try again</button><a className="btn btn-secondary" href="/">Go home</a></div></div>;
}
