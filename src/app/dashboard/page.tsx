'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface Restaurant {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  city: string | null;
  phone: string | null;
}

interface Order {
  id: string;
  order_number: string;
  status: string;
  total_amount: number;
  order_type: string;
  created_at: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeTab, setActiveTab] = useState('overview');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        // Get current user
        const meRes = await fetch('/api/auth/me');
        const meData = await meRes.json();
        if (!meData.user) {
          router.push('/login');
          return;
        }
        setUser(meData.user);

        // Get restaurants
        const restRes = await fetch('/api/restaurants');
        const restData = await restRes.json();
        const list: Restaurant[] = restData.restaurants || [];
        setRestaurants(list);
        if (list.length > 0) {
          setSelectedRestaurant(list[0]);
        }
      } catch (err) {
        setError('Failed to load dashboard');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [router]);

  // Load orders when selected restaurant changes
  useEffect(() => {
    async function loadOrders() {
      if (!selectedRestaurant) return;
      try {
        const res = await fetch(`/api/orders/${selectedRestaurant.slug}`);
        const data = await res.json();
        setOrders(data.orders || []);
      } catch (err) {
        console.error(err);
      }
    }
    loadOrders();
  }, [selectedRestaurant]);

  async function handleSignOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-600">Loading dashboard...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold text-gray-900">🍽️ QR Menu Platform</span>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">{user?.name || user?.email}</span>
              <button
                onClick={handleSignOut}
                className="text-sm text-gray-500 hover:text-gray-700"
              >
                Sign Out
              </button>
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

        {/* No restaurants: show onboarding */}
        {restaurants.length === 0 ? (
          <div className="text-center py-16">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Welcome! 👋</h2>
            <p className="text-gray-600 mb-6">
              Create your first restaurant to start building your QR menu.
            </p>
            <Link
              href="/dashboard/onboarding"
              className="px-6 py-3 bg-green-600 text-white rounded-md font-medium hover:bg-green-700 transition inline-block"
            >
              Create Restaurant
            </Link>
          </div>
        ) : (
          <>
            {/* Restaurant selector */}
            <div className="mb-6 flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-3">
                <label className="text-sm font-medium text-gray-700">Restaurant:</label>
                <select
                  value={selectedRestaurant?.id || ''}
                  onChange={(e) => {
                    const r = restaurants.find(r => r.id === e.target.value);
                    setSelectedRestaurant(r || null);
                  }}
                  className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                >
                  {restaurants.map(r => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </div>
              <Link
                href="/dashboard/onboarding"
                className="px-4 py-2 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700 transition"
              >
                + New Restaurant
              </Link>
            </div>

            {/* Tabs */}
            <div className="mb-6">
              <nav className="flex space-x-1 bg-white rounded-lg border border-gray-200 p-1">
                {(['overview', 'menus', 'orders', 'qr'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`flex-1 px-4 py-2 text-sm font-medium rounded-md transition ${
                      activeTab === tab
                        ? 'bg-green-600 text-white'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    }`}
                  >
                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </button>
                ))}
              </nav>
            </div>

            {/* Tab content */}
            {selectedRestaurant && activeTab === 'overview' && (
              <div className="grid gap-6">
                {/* Quick stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-white rounded-lg shadow border border-gray-200 p-4">
                    <p className="text-sm text-gray-500">Total Orders</p>
                    <p className="text-2xl font-bold text-gray-900">{orders.length}</p>
                  </div>
                  <div className="bg-white rounded-lg shadow border border-gray-200 p-4">
                    <p className="text-sm text-gray-500">Pending</p>
                    <p className="text-2xl font-bold text-orange-600">
                      {orders.filter(o => o.status === 'PENDING').length}
                    </p>
                  </div>
                  <div className="bg-white rounded-lg shadow border border-gray-200 p-4">
                    <p className="text-sm text-gray-500">Completed</p>
                    <p className="text-2xl font-bold text-green-600">
                      {orders.filter(o => o.status === 'COMPLETED').length}
                    </p>
                  </div>
                  <div className="bg-white rounded-lg shadow border border-gray-200 p-4">
                    <p className="text-sm text-gray-500">Revenue</p>
                    <p className="text-2xl font-bold text-gray-900">
                      ${orders.filter(o => o.status === 'COMPLETED').reduce((s, o) => s + (o.total_amount || 0), 0).toFixed(2)}
                    </p>
                  </div>
                </div>

                {/* Quick links */}
                <div className="grid md:grid-cols-3 gap-4">
                  <Link
                    href={`/dashboard/menu/${selectedRestaurant.slug}`}
                    className="bg-white rounded-lg shadow border border-gray-200 p-6 hover:shadow-md transition"
                  >
                    <h3 className="font-bold text-gray-900">📝 Manage Menu</h3>
                    <p className="text-sm text-gray-500 mt-2">Add categories and items to your menu.</p>
                  </Link>
                  <Link
                    href={`/dashboard/qr/${selectedRestaurant.slug}`}
                    className="bg-white rounded-lg shadow border border-gray-200 p-6 hover:shadow-md transition"
                  >
                    <h3 className="font-bold text-gray-900">📱 QR Codes</h3>
                    <p className="text-sm text-gray-500 mt-2">Generate QR codes for tables, rooms, and more.</p>
                  </Link>
                  <Link
                    href={`/m/${selectedRestaurant.slug}`}
                    target="_blank"
                    className="bg-white rounded-lg shadow border border-gray-200 p-6 hover:shadow-md transition"
                  >
                    <h3 className="font-bold text-gray-900">👀 View Menu</h3>
                    <p className="text-sm text-gray-500 mt-2">See what your customers see.</p>
                  </Link>
                </div>
              </div>
            )}

            {selectedRestaurant && activeTab === 'menus' && (
              <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-bold text-gray-900">Menu Management</h2>
                </div>
                <p className="text-gray-600 mb-4">
                  Manage categories, items, prices, and availability.
                </p>
                <Link
                  href={`/dashboard/menu/${selectedRestaurant.slug}`}
                  className="px-4 py-2 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700 transition inline-block"
                >
                  Open Menu Editor
                </Link>
              </div>
            )}

            {selectedRestaurant && activeTab === 'orders' && (
              <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200">
                  <h2 className="text-lg font-bold text-gray-900">Recent Orders</h2>
                </div>
                {orders.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <p className="text-gray-500">No orders yet. Share your QR code to get started!</p>
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-2 text-left font-medium text-gray-600">Order #</th>
                        <th className="px-4 py-2 text-left font-medium text-gray-600">Type</th>
                        <th className="px-4 py-2 text-left font-medium text-gray-600">Status</th>
                        <th className="px-4 py-2 text-right font-medium text-gray-600">Total</th>
                        <th className="px-4 py-2 text-left font-medium text-gray-600">Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.slice(0, 10).map(o => (
                        <tr key={o.id} className="border-t border-gray-100">
                          <td className="px-4 py-2 font-mono">#{o.order_number}</td>
                          <td className="px-4 py-2 capitalize">{o.order_type}</td>
                          <td className="px-4 py-2">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              o.status === 'PENDING' ? 'bg-orange-100 text-orange-800' :
                              o.status === 'COMPLETED' ? 'bg-green-100 text-green-800' :
                              'bg-gray-100 text-gray-800'
                            }`}>
                              {o.status}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-right">${(o.total_amount || 0).toFixed(2)}</td>
                          <td className="px-4 py-2 text-gray-500">{o.created_at}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {selectedRestaurant && activeTab === 'qr' && (
              <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                <h2 className="text-lg font-bold text-gray-900 mb-4">QR Codes</h2>
                <p className="text-gray-600 mb-4">
                  Generate QR codes for tables, rooms, kiosks, and pickup counters.
                </p>
                <Link
                  href={`/dashboard/qr/${selectedRestaurant.slug}`}
                  className="px-4 py-2 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700 transition inline-block"
                >
                  Open QR Generator
                </Link>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}