import Link from 'next/link';
export default function DashNotFound() {
  return <div className="card card-body col"><h1 style={{ fontSize: 20 }}>Not found</h1><p className="muted">This item doesn’t exist or was deleted.</p><div className="row"><Link className="btn btn-primary" href="/">Go home</Link></div></div>;
}
