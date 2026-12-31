'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { showSuccess } from '@/lib/toast';

export default function OnboardingPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/restaurants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, address, city, phone }),
      });

      if (response.ok) {
        const data = await response.json();
        showSuccess(`🎉 "${data.name}" is live! Let's build that menu.`);
        router.push(`/dashboard/menu/${data.slug}`);
      } else {
        const data = await response.json();
        setError(data.error || 'Failed to create restaurant');
      }
    } catch (err) {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <span className="text-lg font-bold text-foreground"><span className="text-green-600">QR</span>Menu</span>
          <span className="text-xs font-medium text-green-700 bg-green-50 border border-green-200 rounded-full px-2.5 py-1">
            No account needed
          </span>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-10 sm:py-12">
        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Set up your restaurant</h1>
          <p className="text-gray-600 mt-2">Just a name to start — the rest is optional. No signup, no credit card, free forever.</p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="card p-6 sm:p-8 space-y-5">
          <div>
            <label htmlFor="restaurant-name" className="label">
              Restaurant name <span className="text-red-500">*</span>
            </label>
            <input
              id="restaurant-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
              placeholder="e.g., Mario's Pizzeria"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="restaurant-desc" className="label">
              Description <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <textarea
              id="restaurant-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Authentic Italian cuisine in the heart of the city"
              className="input-field resize-none"
            />
          </div>

          <div>
            <label htmlFor="restaurant-address" className="label">
              Address <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <input
              id="restaurant-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="123 Main Street"
              className="input-field"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="restaurant-city" className="label">
                City <span className="font-normal text-gray-400">(optional)</span>
              </label>
              <input
                id="restaurant-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="New York"
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="restaurant-phone" className="label">
                Phone <span className="font-normal text-gray-400">(optional)</span>
              </label>
              <input
                id="restaurant-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(555) 123-4567"
                className="input-field"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !name.trim()}
            className="btn-primary w-full py-3 text-base"
          >
            {loading ? 'Setting things up…' : 'Create my free menu →'}
          </button>
          <p className="text-xs text-center text-gray-400">
            We'll remember this browser so you can come back anytime — no login required.
          </p>
        </form>
      </div>
    </div>
  );
}