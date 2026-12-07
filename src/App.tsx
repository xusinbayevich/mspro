import { useEffect, useState } from 'react';
import { MILLIY_SERTIFIKAT_FANLARI } from './data/milliyFanlar';

type Holat = { api: boolean | null; db: boolean | null };

export function App() {
  const [holat, setHolat] = useState<Holat>({ api: null, db: null });

  useEffect(() => {
    fetch('/api/healthz').then(r => setHolat(h => ({ ...h, api: r.ok }))).catch(() => setHolat(h => ({ ...h, api: false })));
    fetch('/api/readyz').then(r => setHolat(h => ({ ...h, db: r.ok }))).catch(() => setHolat(h => ({ ...h, db: false })));
  }, []);

  const belgi = (v: boolean | null) => (v === null ? '…' : v ? 'ishlayapti' : 'xato');

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
      <div className="max-w-xl w-full space-y-6">
        <h1 className="text-3xl font-bold">MS Pro</h1>
        <p className="text-slate-600">Kimyo va biologiya milliy sertifikat mocklarini tekshirish platformasi. Yangi dizayn tayyorlanmoqda.</p>
        <div className="flex gap-3">
          {MILLIY_SERTIFIKAT_FANLARI.map(fan => (
            <span key={fan} className={`px-3 py-1 rounded-full text-sm font-medium ${fan === 'Kimyo' ? 'bg-sky-100 text-sky-800' : 'bg-emerald-100 text-emerald-800'}`}>{fan}</span>
          ))}
        </div>
        <ul className="rounded-xl border border-slate-200 bg-white divide-y">
          <li className="flex justify-between p-4"><span>API</span><span>{belgi(holat.api)}</span></li>
          <li className="flex justify-between p-4"><span>Baza (PostgreSQL)</span><span>{belgi(holat.db)}</span></li>
        </ul>
      </div>
    </main>
  );
}
