import Link from 'next/link';

export default function Home() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold text-foreground">
                <span className="text-green-600">QR</span>Menu
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/login" className="text-sm font-medium text-gray-600 hover:text-foreground transition hidden sm:inline">
                Sign in
              </Link>
              <Link href="/dashboard/onboarding" className="btn-primary px-4 py-2 text-sm">
                Build my menu free
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <section className="mb-16">
          <div className="text-center mb-16">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-green-700 bg-green-50 border border-green-200 rounded-full px-3 py-1 mb-5">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              No signup. No credit card. Free forever.
            </span>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-foreground mb-6 leading-none">
              Create a Free QR Code Menu for Your Restaurant
            </h1>
            <p className="text-lg text-gray-600 mb-8 max-w-2xl mx-auto leading-relaxed">
              Turn your menu into a scannable QR code that customers can view on their phones. 
              Unlimited items, multilingual support, allergen labels, and online ordering—all free.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link href="/dashboard/onboarding" className="btn-primary w-full sm:w-auto text-base">
                Build my menu free →
              </Link>
              <Link href="/dashboard" className="btn-outline w-full sm:w-auto text-base">
                Open dashboard
              </Link>
            </div>
            <p className="mt-3 text-xs text-gray-400">Start in 10 seconds — we'll only ask for a restaurant name.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mb-10">
            <div className="p-6 rounded-2xl bg-card border border-border bg-white/90 backdrop-blur-sm">
              <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center mb-4">
                <span className="text-3xl text-primary">📋</span>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Unlimited Items</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Add as many menu items as you want—no limits on the free plan.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-card border border-border bg-white/90 backdrop-blur-sm">
              <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center mb-4">
                <span className="text-3xl text-primary">🌐</span>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Multilingual</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Serve international guests with automatic translation into 70+ languages.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-card border border-border bg-white/90 backdrop-blur-sm">
              <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center mb-4">
                <span className="text-3xl text-primary">⚠️</span>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Allergen Labels</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                EU-compliant allergen and dietary tags for safety and transparency.
              </p>
            </div>
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold text-center text-foreground mb-8">Everything you need</h2>
          <div className="grid md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-card border border-border bg-white/90 backdrop-blur-sm transition-shadow hover:shadow-md hover:-translate-y-1">
              <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center mb-4">
                <span className="text-3xl text-primary">🍽️</span>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">QR Modes</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Table ordering, hotel room service, self-select, display-only.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-card border border-border bg-white/90 backdrop-blur-sm transition-shadow hover:shadow-md hover:-translate-y-1">
              <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center mb-4">
                <span className="text-3xl text-primary">📊</span>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Analytics</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Track views, scans, orders, and top items.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-card border border-border bg-white/90 backdrop-blur-sm transition-shadow hover:shadow-md hover:-translate-y-1">
              <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center mb-4">
                <span className="text-3xl text-primary">⭐</span>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Google Reviews</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Boost your Google ratings with review QR codes.
              </p>
            </div>
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold text-center text-foreground mb-8">Trusted by restaurants worldwide</h2>
          <div className="grid md:grid-cols-5 gap-4 text-center">
            <div className="p-3 rounded-xl bg-card border border-border bg-white/90 backdrop-blur-sm">
              <span className="text-2xl">★</span>
            </div>
            <div className="p-3 rounded-xl bg-card border border-border bg-white/90 backdrop-blur-sm">
              <span className="text-2xl">★</span>
            </div>
            <div className="p-3 rounded-xl bg-card border border-border bg-white/90 backdrop-blur-sm">
              <span className="text-2xl">★</span>
            </div>
            <div className="p-3 rounded-xl bg-card border border-border bg-white/90 backdrop-blur-sm">
              <span className="text-2xl">★</span>
            </div>
            <div className="p-3 rounded-xl bg-card border border-border bg-white/90 backdrop-blur-sm">
              <span className="text-2xl">★</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-gray-900/90 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-center text-gray-400 text-sm">&copy; 2026 QR Menu Platform. Built for restaurants.</p>
        </div>
      </footer>
    </div>
  );
}