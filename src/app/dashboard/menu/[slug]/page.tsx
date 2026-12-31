'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { showSuccess } from '@/lib/toast';

interface Category {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
}

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category_id: string | null;
  allergens: string[];
  dietary_tags: string[];
  is_available: boolean;
  is_featured: boolean;
  sort_order: number;
}

interface Menu {
  id: string;
  title: string;
  description: string | null;
  is_published: boolean;
}

export default function MenuEditorPage() {
  const params = useParams();
  const slug = params.slug as string;
  const router = useRouter();

  const [menu, setMenu] = useState<Menu | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // New category form
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');

  // New item form
  const [newItemName, setNewItemName] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemAllergens, setNewItemAllergens] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const restRes = await fetch(`/api/restaurants/${slug}`);
        const restData = await restRes.json();
        if (!restData.restaurant) throw new Error('Restaurant not found');

        const menusRes = await fetch(`/api/restaurants/${slug}/menus`);
        const menusData = await menusRes.json();
        if (!menusData.menus?.length) throw new Error('No menu found');

        const menuId = menusData.menus[0].id;
        setMenu(menusData.menus[0]);

        const catRes = await fetch(`/api/restaurants/${slug}/menu/${menuId}/categories`);
        const catData = await catRes.json();
        setCategories(catData.categories || []);
        if (catData.categories?.length) {
          setActiveCategory(catData.categories[0].id);
        }

        const itemsRes = await fetch(`/api/restaurants/${slug}/menu/${menuId}/items`);
        const itemsData = await itemsRes.json();
        setItems(itemsData.items || []);
      } catch (err: any) {
        setError(err.message || 'Failed to load menu');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug]);

  const menuId = menu?.id;

  // Category actions
  async function createCategory() {
    if (!menuId || !newCategoryName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/menus/${menuId}/categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newCategoryName.trim(), description: newCategoryDesc.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        setCategories([...categories, { id: data.id, name: data.name, description: newCategoryDesc.trim(), sort_order: categories.length }]);
        setActiveCategory(data.id);
        setNewCategoryName('');
        setNewCategoryDesc('');
        showSuccess(`"${data.name}" category added.`);
      }
    } finally {
      setSaving(false);
    }
  }

  // Item actions
  async function createItem() {
    if (!menuId || !activeCategory || !newItemName.trim() || !newItemPrice) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/menus/${menuId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newItemName.trim(),
          description: newItemDesc.trim(),
          price: parseFloat(newItemPrice),
          category_id: activeCategory,
          allergens: newItemAllergens.split(',').map(s => s.trim()).filter(Boolean),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setItems([...items, {
          id: data.id,
          name: data.name,
          description: newItemDesc.trim(),
          price: data.price,
          category_id: activeCategory,
          allergens: newItemAllergens.split(',').map(s => s.trim()).filter(Boolean),
          dietary_tags: [],
          is_available: true,
          is_featured: false,
          sort_order: items.length,
        }]);
        setNewItemName('');
        setNewItemDesc('');
        setNewItemPrice('');
        setNewItemAllergens('');
        showSuccess(`"${data.name}" is on the menu. Bon appétit!`);
      }
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(itemId: string) {
    if (!confirm('Delete this item?')) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/menus/${menuId}/items/${itemId}`, { method: 'DELETE' });
      if (res.ok) {
        setItems(items.filter(i => i.id !== itemId));
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleAvailability(item: MenuItem) {
    setItems(items.map(i => i.id === item.id ? { ...i, is_available: !i.is_available } : i));
  }

  const activeItems = items.filter(i => i.category_id === activeCategory);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-green-600 mx-auto" />
          <p className="mt-4 text-gray-600">Loading menu...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="p-6 bg-red-50 border border-red-200 rounded-xl max-w-md mx-auto text-center">
          <p className="text-red-700">{error}</p>
          <button onClick={() => router.back()} className="mt-4 btn-outline inline-block">
            Back to dashboard
          </button>
        </div>
      </div>
    );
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
                <h1 className="text-xl font-bold text-foreground">{menu?.title || 'Menu Editor'}</h1>
                <p className="text-sm text-gray-500">Restaurant: {slug}</p>
              </div>
            </div>
            <button className="btn-primary">
              Save & Publish
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex gap-6 lg:flex-grow">

          {/* Left: Categories & Items */}
          <div className="flex-1 lg:w-2/3 space-y-6">

            {/* Add Category */}
            <div className="card p-4 sm:p-6">
              <h2 className="text-lg font-bold mb-4">Add Category</h2>
              <div className="flex gap-2 flex-wrap items-end">
                <div className="flex-1 min-w-[200px]">
                  <label htmlFor="cat-name" className="label">Name</label>
                  <input
                    id="cat-name"
                    type="text"
                    value={newCategoryName}
                    onChange={e => setNewCategoryName(e.target.value)}
                    placeholder="e.g., Appetizers, Mains"
                    className="input-field"
                  />
                </div>
                <div className="flex-1 min-w-[200px]">
                  <label htmlFor="cat-desc" className="label">Description (optional)</label>
                  <input
                    id="cat-desc"
                    type="text"
                    value={newCategoryDesc}
                    onChange={e => setNewCategoryDesc(e.target.value)}
                    placeholder="Brief description"
                    className="input-field"
                  />
                </div>
                <button
                  onClick={createCategory}
                  disabled={saving || !newCategoryName.trim()}
                  className="btn-primary h-10"
                >
                  Add Category
                </button>
              </div>
            </div>

            {/* Category tabs + items */}
            {categories.length === 0 ? (
              <div className="card p-12 text-center text-gray-500">
                No categories yet. Add your first category above.
              </div>
            ) : (
              <>
                {/* Category tabs */}
                <div className="card p-2" style={{ overflow: 'auto' }}>
                  <div className="flex gap-2 whitespace-nowrap">
                    {categories.map(cat => (
                      <button
                        key={cat.id}
                        onClick={() => setActiveCategory(cat.id)}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition whitespace-nowrap ${
                          activeCategory === cat.id
                            ? 'bg-green-600 text-white'
                            : 'bg-white text-gray-700 border border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Add Item Form */}
                <div className="card p-4 sm:p-6">
                  <h2 className="text-lg font-bold mb-4">Add Item</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div>
                      <label htmlFor="item-name" className="label">Name</label>
                      <input
                        id="item-name"
                        type="text"
                        value={newItemName}
                        onChange={e => setNewItemName(e.target.value)}
                        placeholder="e.g., Margherita Pizza"
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label htmlFor="item-price" className="label">Price</label>
                      <input
                        id="item-price"
                        type="number"
                        step="0.01"
                        value={newItemPrice}
                        onChange={e => setNewItemPrice(e.target.value)}
                        placeholder="e.g., 12.99"
                        className="input-field"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div>
                      <label htmlFor="item-desc" className="label">Description (optional)</label>
                      <input
                        id="item-desc"
                        type="text"
                        value={newItemDesc}
                        onChange={e => setNewItemDesc(e.target.value)}
                        placeholder="Brief description"
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label htmlFor="item-allergens" className="label">Allergens (comma-separated)</label>
                      <input
                        id="item-allergens"
                        type="text"
                        value={newItemAllergens}
                        onChange={e => setNewItemAllergens(e.target.value)}
                        placeholder="gluten, dairy, nuts"
                        className="input-field"
                      />
                    </div>
                  </div>
                  <button
                    onClick={createItem}
                    disabled={saving || !newItemName.trim() || !newItemPrice || !activeCategory}
                    className="btn-primary w-full sm:w-auto"
                  >
                    Add Item
                  </button>
                </div>

                {/* Items List */}
                <div className="card overflow-hidden">
                  <div className="p-4 sm:p-6 border-b border-gray-200">
                    <h2 className="text-lg font-bold">Items ({activeItems.length})</h2>
                  </div>
                  <div className="divide-y divide-gray-100">
                    {activeItems.length === 0 ? (
                      <div className="p-8 text-center text-gray-500">
                        No items in this category yet. Add your first item above.
                      </div>
                    ) : (
                      activeItems.map(item => (
                        <div key={item.id} className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 hover:bg-gray-50 transition-colors">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-foreground">{item.name}</span>
                              <span className="text-xl font-bold text-primary">${item.price.toFixed(2)}</span>
                              {item.is_featured && <span className="px-2 py-0.5 text-xs bg-yellow-100 text-yellow-800 rounded">⭐ Featured</span>}
                              {!item.is_available && <span className="px-2 py-0.5 text-xs bg-gray-100 text-gray-600 rounded">Unavailable</span>}
                            </div>
                            {item.description && <p className="text-sm text-gray-500 mt-1">{item.description}</p>}
                            {item.allergens.length > 0 && (
                              <p className="text-xs text-red-600 mt-1">Allergens: {item.allergens.join(', ')}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              onClick={() => toggleAvailability(item)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${item.is_available ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}
                            >
                              {item.is_available ? 'Available' : 'Unavailable'}
                            </button>
                            <button
                              onClick={() => deleteItem(item.id)}
                              className="px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition text-sm"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right: Menu Preview */}
          <div className="lg:w-1/3 space-y-4">
            <div className="card p-4 sm:p-6 sticky top-24 h-fit">
              <h2 className="font-bold text-foreground mb-4">Menu Preview</h2>
              <div className="space-y-4">
                {categories.map(cat => {
                  const catItems = items.filter(i => i.category_id === cat.id);
                  return (
                    <div key={cat.id} className="border-l-4 border-primary pl-4">
                      <h3 className="font-medium text-foreground">{cat.name}</h3>
                      <div className="space-y-2 mt-2">
                        {catItems.map(item => (
                          <div key={item.id} className="flex justify-between text-sm">
                            <span className="text-gray-700">{item.name}</span>
                            <span className="font-medium text-primary">${item.price.toFixed(2)}</span>
                          </div>
                        ))}
                        {catItems.length === 0 && <p className="text-xs text-gray-400 italic">(empty)</p>}
                      </div>
                    </div>
                  );
                })}
                {categories.length === 0 && <p className="text-gray-400 text-center py-4">No categories yet</p>}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}