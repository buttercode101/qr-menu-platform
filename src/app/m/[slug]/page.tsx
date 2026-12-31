'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

export default function MenuPage() {
  const searchParams = useSearchParams();
  const slug = searchParams.get('restaurant') || '';
  const mode = searchParams.get('mode') || 'unified';
  const lang = searchParams.get('lang') || 'en';
  
  const [menu, setMenu] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<any>(null);
  const [cart, setCart] = useState<any[]>([]);
  const [orderType, setOrderType] = useState<'dine_in' | 'pickup' | 'delivery'>('dine_in');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [orderPlaced, setOrderPlaced] = useState(false);

  // Fetch menu data based on slug
  useEffect(() => {
    async function loadMenu() {
      try {
        // Load restaurant by slug
        const restaurant = await fetch(`/api/restaurants/${slug}`).then(r => r.json()).catch(() => null);
        
        if (restaurant && restaurant.restaurant) {
          const restaurantData = restaurant.restaurant;
          setMenu(restaurantData);
          
          // Load menu
          const menus = await fetch(`/api/restaurants/${slug}/menus`).then(r => r.json()).catch(() => null);
          if (menus && menus.menus && menus.menus.length > 0) {
            const menuId = menus.menus[0].id;
            setMenu(menus.menus[0]);
            
            // Load categories
            const cats = await fetch(`/api/restaurants/${slug}/menu/${menuId}/categories`).then(r => r.json()).catch(() => null);
            if (cats && cats.categories) {
              setCategories(cats.categories);
            }
            
            // Load items
            const itemsData = await fetch(`/api/restaurants/${slug}/menu/${menuId}/items`).then(r => r.json()).catch(() => null);
            if (itemsData && itemsData.items) {
              setItems(itemsData.items);
            }
          }
        }
        setLoading(false);
      } catch (err) {
        console.error('Failed to load menu:', err);
        setLoading(false);
      }
    }
    loadMenu();
  }, [slug]);

  // Get items for selected category
  const displayedItems = selectedCategory 
    ? items.filter(item => item.category_id === selectedCategory.id)
    : items;

  // Filter items by search term
  const filteredItems = displayedItems.filter(item => 
    item.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    (item.description && item.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  // Add item to cart
  const addToCart = (item: any) => {
    const existing = cart.find(c => c.item_id === item.id);
    if (existing) {
      setCart(cart.map(c => c.item_id === item.id ? { ...c, quantity: c.quantity + 1 } : c));
    } else {
      setCart([...cart, { ...item, quantity: 1 }]);
    }
  };

  // Remove item from cart
  const removeFromCart = (itemId: string) => {
    setCart(cart.filter(c => c.item_id !== itemId));
  };

  // Place order
  const handlePlaceOrder = async () => {
    if (cart.length === 0) return;
    
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurant_id: menu?.restaurant_id || slug,
          order_type: orderType,
          table_number: mode === 'table' ? 'Table' : undefined,
          room_number: mode === 'hotel' ? 'Room' : undefined,
          customer_name: customerName || undefined,
          customer_phone: customerPhone || undefined,
          customer_email: customerEmail || undefined,
          notes: `Order via QR mode: ${mode}`,
          items: cart.map(item => ({
            item_id: item.id,
            quantity: item.quantity,
            unit_price: item.price,
          })),
        }),
      });
      
      if (response.ok) {
        setOrderPlaced(true);
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to place order');
      }
    } catch (err) {
      alert('Error placing order');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="loading-spinner mx-auto mb-4"></div>
          <p>Loading menu...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* Header */}
      <header className="border-b border-gray-200 bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              {menu?.name ? (
                <span className="text-xl font-bold text-gray-900">{menu.name}</span>
              ) : (
                <span className="text-gray-600 text-sm">QR Menu</span>
              )}

              {/* Mode indicator */}
              <span className="text-sm px-2 py-1 rounded bg-green-100 text-green-800">
                {mode === 'table' ? 'Table Ordering' : mode === 'hotel' ? 'Room Service' : mode === 'self_select' ? 'Self-Select' : 'View Only'}
              </span>
            </div>

            {/* Language selector */}
            <div className="flex items-center gap-1">
              <span className="text-xs text-gray-500">Lang:</span>
              <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700">EN</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Menu title */}
        {menu && (
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-bold text-gray-900">{menu.title}</h1>
            {menu.description && (
              <p className="text-gray-600 mt-2">{menu.description}</p>
            )}
          </div>
        )}

        <div className="flex lg:flex-grow lg:gap-6">

          {/* Categories */}
          <div className="w-full lg:w-64 space-y-1">
            <button
              onClick={() => setSelectedCategory(null)}
              className={`px-3 py-1.5 rounded text-sm font-medium text-gray-600 border bg-white hover:border-gray-300 hover:text-gray-900 transition ${!selectedCategory ? 'border-green-500 text-green-500' : ''}`}
            >
              All Items
            </button>
            
            {categories.map((cat: any) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded text-sm font-medium text-gray-600 border bg-white hover:border-gray-300 hover:text-gray-900 transition ${selectedCategory?.id === cat.id ? 'border-green-500 text-green-500' : ''}`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Items grid */}
          <div className="flex-1 space-y-4">
            {filteredItems.map((item: any) => {
              const itemPrice = item.price || 0;
              const displayedName = item.name;
              
              return (
                <div key={item.id} className="border rounded-lg p-4 hover:shadow-md transition">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-gray-900 text-sm truncate max-w-xs line-clamp-1">
                      {displayedName}
                    </span>
                    {item.allergens && item.allergens.length > 0 && (
                      <span className="text-xs font-medium text-red-600">
                        {item.allergens.join(', ')}
                      </span>
                    )}
                  </div>
                  
                  <p className="text-sm text-gray-500 line-clamp-2 mb-3">
                    {item.description || 'No description available'}
                  </p>
                  
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-green-600">${itemPrice.toFixed(2)}</span>
                    
                    <button
                      onClick={() => addToCart(item)}
                      className="px-3 py-1.5 text-sm font-medium rounded bg-green-600 text-white hover:bg-green-700 transition"
                    >
                      Add to Order
                    </button>
                  </div>
                </div>
              );
            })}

            {filteredItems.length === 0 && (
              <div className="text-center py-12">
                <p className="text-gray-600">No items found</p>
              </div>
            )}
          </div>
        </div>

        {/* Right side: Cart & Order Summary */}
        <div className="w-full lg:w-80 bg-white rounded-lg shadow p-6 border border-gray-200">
          <h3 className="text-lg font-bold mb-6">Your Order</h3>

          {/* Order Type Selector */}
          <div className="mb-6">
            <h4 className="text-sm font-medium text-gray-600 mb-3">Order Type</h4>
            <div className="flex space-x-2">
              <button
                onClick={() => setOrderType('dine_in')}
                className={`px-3 py-1.5 rounded border-2 text-sm ${orderType === 'dine_in' ? 'border-green-600 text-green-600' : 'border-transparent text-gray-600'}`}
              >
                Dine In
              </button>
              <button
                onClick={() => setOrderType('pickup')}
                className={`px-3 py-1.5 rounded border-2 text-sm ${orderType === 'pickup' ? 'border-green-600 text-green-600' : 'border-transparent text-gray-600'}`}
              >
                Pickup
              </button>
              <button
                onClick={() => setOrderType('delivery')}
                className={`px-3 py-1.5 rounded border-2 text-sm ${orderType === 'delivery' ? 'border-green-600 text-green-600' : 'border-transparent text-gray-600'}`}
              >
                Delivery
              </button>
            </div>
          </div>

          {/* Cart Items Summary */}
          <div className="mb-6">
            {cart.length === 0 ? (
              <p className="text-gray-500 text-sm text-center">No items in order</p>
            ) : (
              <div className="space-y-2">
                {cart.map((item: any) => (
                  <div key={item.item_id} className="flex items-center justify-between text-sm">
                    <span className="font-medium">{item.name}</span>
                    <span className="text-gray-500">${(item.price * item.quantity).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Order Summary */}
          <div className="pt-4 border-t border-gray-200">
            <div className="flex justify-between text-sm text-gray-600 mb-2">
              <span>Subtotal</span>
              <span>${(cart.reduce((sum: number, item: any) => sum + item.price * item.quantity, 0)).toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-medium text-gray-900">
              <span>Total (incl. 10% tax)</span>
              <span>${(cart.reduce((sum: number, item: any) => sum + item.price * item.quantity, 0) * 1.1).toFixed(2)}</span>
            </div>
          </div>

          {/* Place Order Button */}
          <button
            onClick={handlePlaceOrder}
            disabled={cart.length === 0}
            className="w-full py-3 bg-green-600 text-white rounded-md text-lg font-medium hover:bg-green-700 transition disabled:opacity-50 mt-6"
          >
            {cart.length === 0 ? 'Add items first' : 'Place Order'}
          </button>

          {orderPlaced && (
            <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-md text-center">
              <p className="text-green-700 font-medium">Order placed!</p>
              <p className="text-sm text-green-600 mt-1">Check dashboard for details.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}