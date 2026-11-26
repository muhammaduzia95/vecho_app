'use client';
import { useEffect } from 'react';
export default function PrintNow() {
  useEffect(() => { const t = setTimeout(() => window.print(), 400); return () => clearTimeout(t); }, []);
  return <p className="noprint" style={{ textAlign: 'center', padding: 12 }}><button onClick={() => window.print()} style={{ padding: '8px 16px' }}>Print</button></p>;
}
