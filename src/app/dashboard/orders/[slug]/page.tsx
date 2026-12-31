'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

interface Order {
  id: string;
  order_number: string;
  status: string;
  total_amount: number;
  order_type: string;
  created_at: string;
  customer_name: string | null;
  item_count?: number;
}

export default function OrdersPage() {
  const params = useParams();
  const slug = params.slug as string;
  const router = useRouter();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const ordersRes = await fetch(`/api/orders/${slug}`);
        const ordersData = await ordersRes.json();
        setOrders(ordersData.orders || []);
      } catch (err) {
        setError((err as unknown as Error).message || 'Failed to load orders');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug]);

  async function updateStatus(orderId: string, status: string) {
    const res = await fetch(`/api/orders/${slug}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_id: orderId, status }),
    });
    if (res.ok) {
      setOrders(orders.map(o => o.id === orderId ? { ...o, status } : o));
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-600">Loading orders...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="p-6 bg-red-50 border border-red-200 rounded-lg max-w-md mx-auto text-center">
          <p className="text-red-600">{error}</p>
          <button 
            onClick={() => router.back()}
            className="mt-4 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center gap-4">
              <button onClick={() => router.back()} className="text-gray-500 hover:text-gray-700">
                ← Back
              </button>
              <h1 className="text-xl font-bold text-gray-900">Orders</h1>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-900">All Orders ({orders.length})</h2>
          </div>
          {orders.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-gray-500 text-lg">No orders yet</p>
              <p className="text-gray-400 mt-2">Share your QR code to start receiving orders!</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Order #</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Type</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Customer</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600">Total</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Status</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Time</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map(order => (
                  <tr key={order.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono">#{order.order_number}</td>
                    <td className="px-4 py-3 capitalize">{order.order_type}</td>
                    <td className="px-4 py-3">{order.customer_name || 'Guest'}</td>
                    <td className="px-4 py-3 text-right font-medium">${(order.total_amount || 0).toFixed(2)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        order.status === 'PENDING' ? 'bg-orange-100 text-orange-800' :
                        order.status === 'PREPARING' ? 'bg-blue-100 text-blue-800' :
                        order.status === 'COMPLETED' ? 'bg-green-100 text-green-800' :
                        order.status === 'CANCELLED' ? 'bg-red-100 text-red-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500">{order.created_at}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1 justify-end">
                        {order.status === 'PENDING' && (
                          <>
                            <button
                              onClick={() => updateStatus(order.id, 'PREPARING')}
                              className="px-2 py-1 bg-blue-50 text-blue-600 rounded text-xs font-medium hover:bg-blue-100"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => updateStatus(order.id, 'CANCELLED')}
                              className="px-2 py-1 bg-red-50 text-red-600 rounded text-xs font-medium hover:bg-red-100"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                        {order.status === 'PREPARING' && (
                          <button
                            onClick={() => updateStatus(order.id, 'COMPLETED')}
                            className="px-2 py-1 bg-green-50 text-green-600 rounded text-xs font-medium hover:bg-green-100"
                          >
                            Complete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  );
}