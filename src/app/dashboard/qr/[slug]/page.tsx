'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

interface QRCode {
  id: string;
  content: string;
  type: 'table' | 'unified' | 'hotel' | 'self_select' | 'display_only';
  restaurant_name: string;
  created_at: string;
  qr_url: string;
}

export default function QRPage() {
  const params = useParams();
  const slug = params.slug as string;
  const router = useRouter();

  const [qrCodes, setQrCodes] = useState<QRCode[]>([]);
  const [newCode, setNewCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<'table' | 'unified' | 'hotel' | 'self_select' | 'display_only'>('table');

  useEffect(() => {
    async function load() {
      try {
        // Get restaurant by slug
        const restRes = await fetch(`/api/restaurants/${slug}`);
        const restData = await restRes.json();
        if (!restData.restaurant) throw new Error('Restaurant not found');

        // Get QR codes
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

  const createQrCode = () => {
    if (!newCode.trim()) return;
    setNewCode('');
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center gap-4">
              <button onClick={() => router.back()} className="text-gray-500 hover:text-gray-700">
                ← Back
              </button>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1">
                  <span className="text-gray-600 text-sm">QR Codes</span>
                </div>
                <button className="px-4 py-2 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700 transition">
                  + New QR Code
                </button>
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

        <div className="flex gap-4 lg:flex-grow">
          {/* Type Selector */}
          <div className="w-full lg:w-1/3">
            <div className="bg-white rounded-lg shadow border border-gray-200 p-4 mb-4">
              <h2 className="text-lg font-bold text-gray-900 mb-3">QR Code Type</h2>
              <div className="flex gap-2">
                {['table', 'unified', 'hotel', 'self_select', 'display_only'].map(type => (
                  <button
                    key={type}
                    onClick={() => setSelectedType(type as 'table' | 'unified' | 'hotel' | 'self_select' | 'display_only')}
                    className={`px-3 py-1 rounded-lg text-sm font-medium transition ${
                      selectedType === type
                        ? 'bg-green-600 text-white border-green-600'
                        : 'bg-white text-gray-700 border-gray-300 hover:border-green-600'
                    }`}
                  >
                    {type.charAt(0).toUpperCase() + type.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* QR Code List */}
          <div className="w-full lg:w-2/3">
            <div className="bg-white rounded-lg shadow border border-gray-200 p-4">
              <h2 className="text-lg font-bold text-gray-900 mb-4">Your QR Codes</h2>
              {loading ? (
                <div className="text-center py-8">
                  <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-green-500"></div>
                </div>
              ) : error ? (
                <div className="text-center py-8">
                  <p className="text-red-600">{error}</p>
                  <button onClick={() => router.back()} className="mt-4 text-green-600 hover:underline">
                    Back to dashboard
                  </button>
                </div>
              ) : qrCodes.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-gray-500">No QR codes yet</p>
                  <p className="mt-2 text-gray-600">Create a new QR code above to get started</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {qrCodes.map(qr => (
                    <div key={qr.id} className="p-4 border-b border-gray-100">
                      <div className="flex items-center gap-4 mb-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-gray-600 text-sm">{qr.type.charAt(0).toUpperCase() + qr.type.slice(1)}</span>
                            <span className="font-medium">{qr.restaurant_name}</span>
                          </div>
                          <span className="text-sm text-gray-500">
                            {new Date(qr.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm text-gray-500">{qr.type}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={qr.qr_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700 transition"
                        >
                          View QR Code
                        </a>
                        <button
                          onClick={() => router.back()}
                          className="px-3 py-1 bg-gray-600 text-white rounded-md text-sm font-medium hover:bg-gray-700 transition"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* QR Code Generator */}
        <div className="bg-white rounded-lg shadow border border-gray-200 p-6 mt-8">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Generate QR Code</h2>
          <p className="text-gray-600 mb-4">
            Choose the type of QR code you want to generate and enter the content.
          </p>
          <div className="flex gap-4 mb-4">
            <div className="w-full lg:w-1/2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                QR Type
              </label>
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value as 'table' | 'unified' | 'hotel' | 'self_select' | 'display_only')}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
              >
                <option value="table">Table</option>
                <option value="unified">Unified</option>
                <option value="hotel">Hotel/Room</option>
                <option value="self_select">Self-Select</option>
                <option value="display_only">Display Only</option>
              </select>
            </div>
            <div className="w-full lg:w-1/2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Content
              </label>
              <textarea
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="Enter the content for your QR code (e.g., URL, text, menu link)"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 min-h-16"
              />
            </div>
          </div>
          <div className="flex items-center gap-2 mb-4">
            <button
              onClick={createQrCode}
              className="px-4 py-2 bg-green-600 text-white rounded-md font-medium hover:bg-green-700 transition disabled:opacity-50"
              disabled={!newCode.trim()}
            >
              Generate
            </button>
            <button
              onClick={() => setNewCode('')}
              className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-400 transition"
            >
              Clear
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}