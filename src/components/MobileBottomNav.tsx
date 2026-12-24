import { Link, useLocation } from 'react-router-dom';
import { BookOpen, Home, PackageSearch, ShoppingBag, Store } from 'lucide-react';
import { useStore } from '@/context/StoreContext';

export function MobileBottomNav() {
  const { pathname } = useLocation();
  const { cartCount, setCartOpen } = useStore();

  if (pathname.startsWith('/admin') || pathname.startsWith('/product/')) return null;

  const isActive = (to: string) =>
    to === '/' ? pathname === '/' : pathname.startsWith(to);

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-[#e5dbd0] bg-[#faf7f3]/98 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div className="grid h-[58px] grid-cols-5 items-center">
        <Link
          to="/"
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
            isActive('/') ? 'text-[#3b0a16]' : 'text-[#7c6a66]'
          }`}
        >
          <Home size={18} strokeWidth={isActive('/') ? 2.2 : 1.7} />
          <span>Home</span>
        </Link>

        <Link
          to="/shop"
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
            isActive('/shop') ? 'text-[#3b0a16]' : 'text-[#7c6a66]'
          }`}
        >
          <Store size={18} strokeWidth={isActive('/shop') ? 2.2 : 1.7} />
          <span>Shop</span>
        </Link>

        <Link
          to="/catalogs"
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
            isActive('/catalogs') ? 'text-[#3b0a16]' : 'text-[#7c6a66]'
          }`}
        >
          <BookOpen size={18} strokeWidth={isActive('/catalogs') ? 2.2 : 1.7} />
          <span>Catalogs</span>
        </Link>

        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#7c6a66] transition-colors hover:text-[#3b0a16]"
          aria-label={`Open shopping bag, ${cartCount} items`}
        >
          <span className="relative">
            <ShoppingBag size={18} strokeWidth={1.7} />
            {cartCount > 0 && (
              <span className="tabular-nums absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#3b0a16] px-1 text-[9px] font-semibold text-[#faf7f3]">
                {cartCount}
              </span>
            )}
          </span>
          <span>Bag</span>
        </button>

        <Link
          to="/track-order"
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
            isActive('/track-order') ? 'text-[#3b0a16]' : 'text-[#7c6a66]'
          }`}
        >
          <PackageSearch size={18} strokeWidth={isActive('/track-order') ? 2.2 : 1.7} />
          <span>Track</span>
        </Link>
      </div>
    </nav>
  );
}
