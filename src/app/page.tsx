import Link from 'next/link';

export default function Home() {
  return (
    <div className="min-h-screen bg-white text-gray-900">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold">QR Menu</span>
              <span className="text-sm text-green-600 font-medium">Free Forever</span>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/login" className="text-sm font-medium text-gray-600 hover:text-gray-900">
                Sign In
              </Link>
              <Link href="/signup" className="px-4 py-2 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700 transition">
                Get Started Free
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-center mb-16">
          <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">
            Create a Free QR Code Menu for Your Restaurant
          </h1>
          <p className="text-lg text-gray-600 mb-8 max-w-2xl mx-auto leading-relaxed">
            Turn your menu into a scannable QR code that customers can view on their phones. 
            Unlimited items, multilingual support, allergen labels, and online ordering—all free.
          </p>
          <div className="flex justify-center gap-4">
            <Link href="/signup" className="px-6 py-3 bg-green-600 text-white rounded-lg text-lg font-medium hover:bg-green-700 transition shadow-lg">
              Start for Free
            </Link>
            <Link href="#features" className="px-6 py-3 border border-gray-300 rounded-lg text-lg font-medium text-gray-700 hover:bg-gray-50 transition">
              See Demo
            </Link>
          </div>
        </div>

        <section id="features" className="mb-16">
          <h2 className="text-2xl font-bold text-gray-900 mb-8 text-center">Everything you need</h2>
          <div className="grid md:grid-cols-3 gap-6">
            <div className="p-6 rounded-lg border border-gray-200 bg-gray-50 hover:shadow-md transition">
              <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                <span className="text-2xl">📋</span>
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">Unlimited Items</h3>
              <p className="text-gray-600 text-sm">Add as many menu items as you want—no limits on the free plan.</p>
            </div>
            <div className="p-6 rounded-lg border border-gray-200 bg-gray-50 hover:shadow-md transition">
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                <span className="text-2xl">🌐</span>
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">Multilingual</h3>
              <p className="text-gray-600 text-sm">Serve international guests with automatic translation into 70+ languages.</p>
            </div>
            <div className="p-6 rounded-lg border border-gray-200 bg-gray-50 hover:shadow-md transition">
              <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                <span className="text-2xl">⚠️</span>
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">Allergen Labels</h3>
              <p className="text-gray-600 text-sm">EU-compliant allergen and dietary tags for safety and transparency.</p>
            </div>
            <div className="p-6 rounded-lg border border-gray-200 bg-gray-50 hover:shadow-md transition">
              <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4">
                <span className="text-2xl">🍽️</span>
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">QR Modes</h3>
              <p className="text-gray-600 text-sm">Table ordering, hotel room service, self-select, display-only.</p>
            </div>
            <div className="p-6 rounded-lg border border-gray-200 bg-gray-50 hover:shadow-md transition">
              <div className="w-12 h-12 bg-pink-100 rounded-lg flex items-center justify-center mb-4">
                <span className="text-2xl">📊</span>
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">Analytics</h3>
              <p className="text-gray-600 text-sm">Track views, scans, orders, and top items.</p>
            </div>
            <div className="p-6 rounded-lg border border-gray-200 bg-gray-50 hover:shadow-md transition">
              <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center mb-4">
                <span className="text-2xl">⭐</span>
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">Google Reviews</h3>
              <p className="text-gray-600 text-sm">Boost your Google ratings with review QR codes.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-gray-900 text-white mt-auto py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-gray-400 text-sm">&copy; 2026 QR Menu Platform. Built for restaurants.</p>
        </div>
      </footer>
    </div>
  );
}