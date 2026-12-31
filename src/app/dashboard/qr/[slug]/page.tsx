'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

interface QRRecord {
  id: string;
  mode: string;
  label: string | null;
  target_url: string;
  fg_color: string;
  bg_color: string;
  scans: number;
  created_at: string;
  qr_url?: string;
}

const MODES = [
  { value: 'table', label: 'Table' },
  { value: 'unified', label: 'Unified' },
  { value: 'hotel_room', label: 'Hotel / Room' },
  { value: 'tablet_kiosk', label: 'Tablet / Kiosk' },
  { value: 'self_select', label: 'Self-Select' },
  { value: 'display_only', label: 'Display Only' },
];

export default function QRPage() {
  const params = useParams();
  const slug = params.slug as string;
  const router = useRouter();

  const [qrCodes, setQrCodes] = useState<QRRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState('table');
  const [targetUrl, setTargetUrl] = useState('');
  const [label, setLabel] = useState('');
  const [genError, setGenError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [scanCount, setScanCount] = useState<Record<string, number>>({});

  useEffect(() => {
    async function load() {
      try {
        const restRes = await fetch(`/api/restaurants/${slug}`);
        const restData = await restRes.json();
        if (!restData.restaurant) throw new Error('Restaurant not found');

        const res = await fetch(`/api/qr-codes/${slug}`);
        const data = await res.json();
        setQrCodes(data.qr_codes || []);
      } catch (err) {
        setError((err as unknown as Error).message || 'Failed to load QR codes');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug]);

  async function generateQr() {
    if (!targetUrl.trim()) {
      setGenError('Target URL is required');
      return;
    }
    setGenerating(true);
    setGenError(null);
    try {
      const res = await fetch(`/api/qr-codes/${slug}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, target_url: targetUrl.trim() }),
      });
      if (!res.ok) {
        const data = await res.json();
        setGenError(data.error || 'Failed to generate QR code');
        return;
      }
      const data = await res.json();
      // Refresh list
      const listRes = await fetch(`/api/qr-codes/${slug}`);
      const listData = await listRes.json();
      setQrCodes(listData.qr_codes || []);
      // Store generated data URL
      data.qr_url = data.qr_url || '';
      setScanCount(prev => ({ ...prev, [data.id]: 0 }));
      // Add to list if not present
      if (data.qr_url) {
        setQrCodes(prev => [
          ...prev,
          { id: data.id, mode: data.mode, label: null, target_url: data.target_url, fg_color: '#000000', bg_color: '#ffffff', scans: 0, created_at: new Date().toISOString() },
          ...prev.filter(q => q.id !== data.id),
        ]);
      }
      setTargetUrl('');
      setLabel('');
    } catch (err) {
      setGenError((err as unknown as Error).message || 'Network error');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center gap-4">
              <button onClick={() => router.back()} className="btn-ghost">
                ← Back
              </button>
              <div>
                <h1 className="text-xl font-bold text-foreground">QR Codes</h1>
                <p className="text-sm text-gray-500">Restaurant: {slug}</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 p-3 bg-red-50 border border-red-200 text-red-700 rounded-md text-sm">
            {error}
          </div>
        )}

        {/* Generator */}
        <div className="card p-4 sm:p-6 mb-8">
          <h2 className="text-lg font-bold text-foreground mb-4">Generate QR Code</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label htmlFor="qr-mode" className="label">QR Type</label>
              <select
                id="qr-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="input-field"
              >
                {MODES.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="qr-url" className="label">Target URL</label>
              <input
                id="qr-url"
                type="text"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://your-menu-url.com"
                className="input-field"
              />
            </div>
          </div>
          {genError && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-md text-sm">
              {genError}
            </div>
          )}
          <button onClick={generateQr} disabled={generating || !targetUrl.trim()} className="btn-primary">
            {generating ? 'Generating...' : 'Generate'}
          </button>
        </div>

        {/* QR Code List */}
        <div className="card overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-gray-200">
            <h2 className="text-lg font-bold text-foreground">Your QR Codes</h2>
          </div>
          {loading ? (
            <div className="text-center py-8">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-green-500"></div>
            </div>
          ) : qrCodes.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-500">No QR codes yet</p>
              <p className="mt-2 text-gray-600">Generate a QR code above to get started</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {qrCodes.map(qr => (
                <div key={qr.id} className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="px-2 py-0.5 rounded-lg text-xs font-medium bg-green-100 text-green-800">
                        {MODES.find(m => m.value === qr.mode)?.label || qr.mode}
                      </span>
                      <span className="font-medium text-foreground truncate">{qr.target_url}</span>
                    </div>
                    <span className="text-sm text-gray-500">
                      {qr.scans || scanCount[qr.id] || 0} scans · {new Date(qr.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  {qr.qr_url && (
                    <div className="flex items-center gap-2">
                      <a
                        href={qr.qr_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-outline px-4 py-2 text-sm"
                      >
                        View QR Code
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
