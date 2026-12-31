'use client';

import { useEffect, useState } from 'react';
import { useSearchParams, useParams } from 'next/navigation';
import { showSuccess } from '@/lib/toast';

interface Category {
  id: string;
  name: string;
}

interface Item {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category_id: string | null;
  allergens: string;
  is_available: number;
  is_featured: number;
}

const MODE_LABEL: Record<string, string> = {
  table: 'Table Ordering',
  unified: 'View Menu',
  hotel_room: 'Room Service',
  hotel: 'Room Service',
  self_select: 'Self-Select',
  display_only: 'View Only',
  tablet_kiosk: 'Kiosk Ordering',
};

export default function MenuPage() {
  const searchParams = useSearchParams();
  const routeParams = useParams();
  const slug = searchParams.get('restaurant') || (routeParams.slug as string) || '';
  const mode = searchParams.get('mode') || 'unified';

  const [restaurant, setRestaurant] = useState<any>(null);
  const [menu, setMenu] = useState<any>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<any[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderType, setOrderType] = useState<'dine_in' | 'pickup' | 'delivery'>('dine_in');
  const [customerName, setCustomerName] = useState('');
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    async function loadMenu() {
      try {
        const rest = await fetch(`/api/restaurants/${slug}`).then(r => r.json()).catch(() => null);
        if (rest?.restaurant) {
          setRestaurant(rest.restaurant);
        }
        const menus = await fetch(`/api/restaurants/${slug}/menus`).then(r => r.json()).catch(() => null);
        if (menus?.menus?.length) {
          setMenu(menus.menus[0]);
          const menuId = menus.menus[0].id;
          const cats = await fetch(`/api/restaurants/${slug}/menu/${menuId}/categories`).then(r => r.json()).catch(() => null);
          if (cats?.categories) setCategories(cats.categories);
          const itemsData = await fetch(`/api/restaurants/${slug}/menu/${menuId}/items`).then(r => r.json()).catch(() => null);
          if (itemsData?.items) setItems(itemsData.items);
        }
      } catch (err) {
        console.error('Failed to load menu:', err);
      } finally {
        setLoading(false);
      }
    }
    loadMenu();
  }, [slug]);

  const displayedItems = selectedCategory ? items.filter(i => i.category_id === selectedCategory) : items;
  const filteredItems = displayedItems.filter(i =>
    i.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (i.description || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const addToCart = (item: Item) => {
    setCart(prev => {
      const existing = prev.find(c => c.item_id === item.id);
      if (existing) {
        return prev.map(c => c.item_id === item.id ? { ...c, quantity: c.quantity + 1 } : c);
      }
      return [...prev, { ...item, item_id: item.id, quantity: 1 }];
    });
    showSuccess(`${item.name} added to your order.`, 1800);
  };

  const decrement = (itemId: string) => {
    setCart(prev => prev.flatMap(c => {
      if (c.item_id !== itemId) return [c];
      if (c.quantity <= 1) return [];
      return [{ ...c, quantity: c.quantity - 1 }];
    }));
  };

  const increment = (itemId: string) => {
    setCart(prev => prev.map(c => c.item_id === itemId ? { ...c, quantity: c.quantity + 1 } : c));
  };

  const subtotal = cart.reduce((sum: number, c: any) => sum + c.price * c.quantity, 0);
  const cartCount = cart.reduce((sum: number, c: any) => sum + c.quantity, 0);

  async function handlePlaceOrder() {
    if (cart.length === 0) return;
    setPlacing(true);
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurant_id: restaurant?.id || slug,
          order_type: orderType,
          table_number: mode === 'table' ? 'Table' : undefined,
          room_number: mode === 'hotel_room' ? 'Room' : undefined,
          customer_name: customerName || undefined,
          notes: `Order via QR mode: ${mode}`,
          items: cart.map(item => ({
            item_id: item.item_id,
            quantity: item.quantity,
            unit_price: item.price,
          })),
        }),
      });
      if (response.ok) {
        setOrderPlaced(true);
        setCart([]);
        setCartOpen(false);
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to place order');
      }
    } catch (err) {
      alert('Error placing order');
    } finally {
      setPlacing(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-green-200 border-t-green-600 rounded-full animate-spin-slow mx-auto" />
          <p className="mt-4 text-gray-500 text-sm">Plating your menu…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      {/* Sticky header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="min-w-0">
            <h1 className="font-bold text-base truncate">{restaurant?.name || 'Menu'}</h1>
            <p className="text-[11px] text-gray-500 -mt-0.5">{MODE_LABEL[mode] || 'View Menu'}</p>
          </div>
          <button
            onClick={() => setCartOpen(true)}
            className="relative inline-flex items-center gap-1.5 rounded-full bg-green-600 text-white px-3.5 py-2 text-sm font-medium active:scale-95 transition"
          >
            <span>🛒</span>
            <span>Cart</span>
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 h-5 min-w-5 px-1 rounded-full bg-orange-500 text-white text-[11px] font-bold flex items-center justify-center animate-pop-in">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Order confirmation */}
      {orderPlaced && (
        <div className="max-w-3xl mx-auto px-4 pt-4">
          <div className="rounded-xl bg-green-50 border border-green-200 p-4 text-center animate-fade-in-up">
            <div className="text-3xl mb-1">🎉</div>
            <p className="font-bold text-green-800">Order placed!</p>
            <p className="text-sm text-green-700 mt-1">We've sent it to the kitchen. Hang tight, deliciousness incoming.</p>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="max-w-3xl mx-auto px-4 pt-4">
        <input
          type="search"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search the menu…"
          className="input-field"
        />
      </div>

      {/* Category chips */}
      {categories.length > 0 && (
        <div className="max-w-3xl mx-auto px-4 pt-3">
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
            <button
              onClick={() => setSelectedCategory(null)}
              className={`shrink-0 px-4 py-1.5 rounded-full text-sm font-medium border transition ${
                !selectedCategory ? 'bg-green-600 border-green-600 text-white' : 'bg-white border-gray-200 text-gray-700'
              }`}
            >
              All
            </button>
            {categories.map(cat => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`shrink-0 px-4 py-1.5 rounded-full text-sm font-medium border transition ${
                  selectedCategory === cat.id ? 'bg-green-600 border-green-600 text-white' : 'bg-white border-gray-200 text-gray-700'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Items */}
      <main className="max-w-3xl mx-auto px-4 py-4 pb-28 space-y-3">
        {filteredItems.length === 0 && (
          <div className="text-center py-16 text-gray-500">
            <div className="text-4xl mb-2">🍳</div>
            <p>Nothing here yet — try another search.</p>
          </div>
        )}
        {filteredItems.map((item, idx) => {
          const inCart = cart.find(c => c.item_id === item.id);
          const allergens: string[] = (() => {
            try { return JSON.parse(item.allergens || '[]'); } catch { return []; }
          })();
          return (
            <div
              key={item.id}
              className="bg-white rounded-xl border border-gray-200 p-3.5 flex gap-3 animate-fade-in-up"
              style={{ animationDelay: `${Math.min(idx * 30, 300)}ms` }}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-[15px] leading-tight">{item.name}</h3>
                  {item.is_featured === 1 && <span className="text-xs">⭐</span>}
                </div>
                {item.description && (
                  <p className="text-sm text-gray-500 mt-0.5 line-clamp-2">{item.description}</p>
                )}
                {allergens.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {allergens.map(a => (
                      <span key={a} className="text-[10px] px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-100">{a}</span>
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between mt-2.5">
                  <span className="font-bold text-green-600 text-lg">${(item.price || 0).toFixed(2)}</span>
                  {inCart ? (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => decrement(item.id)}
                        className="w-8 h-8 rounded-full bg-gray-100 text-gray-700 font-bold active:scale-90 transition"
                        aria-label="Remove one"
                      >−</button>
                      <span className="w-6 text-center font-semibold">{inCart.quantity}</span>
                      <button
                        onClick={() => increment(item.id)}
                        className="w-8 h-8 rounded-full bg-green-600 text-white font-bold active:scale-90 transition"
                        aria-label="Add one"
                      >+</button>
                    </div>
                  ) : (
                    <button
                      onClick={() => addToCart(item)}
                      className="px-3.5 py-1.5 rounded-full bg-green-600 text-white text-sm font-medium active:scale-95 transition"
                    >
                      Add
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </main>

      {/* Sticky cart bar */}
      {cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-0 left-0 right-0 z-30 p-3 bg-gradient-to-t from-white via-white/95 to-transparent">
          <div className="max-w-3xl mx-auto">
            <button
              onClick={() => setCartOpen(true)}
              className="w-full flex items-center justify-between rounded-xl bg-green-600 text-white px-4 py-3.5 shadow-lg active:scale-[0.99] transition animate-fade-in-up"
            >
              <span className="font-semibold">View cart · {cartCount} item{cartCount > 1 ? 's' : ''}</span>
              <span className="font-bold">${subtotal.toFixed(2)}</span>
            </button>
          </div>
        </div>
      )}

      {/* Cart drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-40 flex justify-end">
          <div className="absolute inset-0 bg-black/40 animate-in" onClick={() => setCartOpen(false)} />
          <div className="relative w-full max-w-md bg-white h-full flex flex-col animate-fade-in-up shadow-2xl">
            <div className="flex items-center justify-between px-4 h-14 border-b border-gray-200">
              <h2 className="font-bold">Your order</h2>
              <button onClick={() => setCartOpen(false)} className="text-gray-500 text-2xl leading-none px-2">×</button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              {cart.length === 0 ? (
                <div className="text-center py-16 text-gray-500">
                  <p>Your cart is empty. Let's fix that.</p>
                </div>
              ) : (
                <>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-600 mb-2">Order type</h3>
                    <div className="grid grid-cols-3 gap-2">
                      {(['dine_in', 'pickup', 'delivery'] as const).map(t => (
                        <button
                          key={t}
                          onClick={() => setOrderType(t)}
                          className={`py-2 rounded-lg border-2 text-sm font-medium capitalize transition ${
                            orderType === t ? 'border-green-600 text-green-700 bg-green-50' : 'border-gray-200 text-gray-600'
                          }`}
                        >
                          {t.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {cart.map(c => (
                      <div key={c.item_id} className="flex items-center gap-3 bg-gray-50 rounded-lg p-2.5">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{c.name}</p>
                          <p className="text-xs text-gray-500">${c.price.toFixed(2)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => decrement(c.item_id)} className="w-7 h-7 rounded-full bg-white border border-gray-200 font-bold active:scale-90">−</button>
                          <span className="w-5 text-center text-sm font-semibold">{c.quantity}</span>
                          <button onClick={() => increment(c.item_id)} className="w-7 h-7 rounded-full bg-green-600 text-white font-bold active:scale-90">+</button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div>
                    <label htmlFor="cust-name" className="block text-sm font-semibold text-gray-600 mb-1">Name (optional)</label>
                    <input
                      id="cust-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="So we know who to call"
                      className="input-field"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="border-t border-gray-200 p-4 space-y-3">
              <div className="flex justify-between text-sm text-gray-600">
                <span>Subtotal</span>
                <span>${subtotal.toFixed(2)}</span>
              </div>
              <button
                onClick={handlePlaceOrder}
                disabled={cart.length === 0 || placing}
                className="w-full py-3.5 rounded-xl bg-green-600 text-white font-semibold text-base disabled:opacity-50 active:scale-[0.99] transition"
              >
                {placing ? 'Sending to kitchen…' : cart.length === 0 ? 'Add something tasty first' : `Place order · $${subtotal.toFixed(2)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}