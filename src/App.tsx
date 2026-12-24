import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { Toaster } from 'sonner';
import { StoreProvider } from '@/context/StoreContext';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { QuickViewModal } from '@/components/QuickViewModal';
import { FloatingWhatsApp } from '@/components/FloatingWhatsApp';
import { IntroSplash } from '@/components/IntroSplash';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import { HomePage } from '@/pages/HomePage';
import { ShopPage } from '@/pages/ShopPage';
import { CategoriesPage } from '@/pages/CategoriesPage';
import { CatalogsPage } from '@/pages/CatalogsPage';
import { ProductDetailPage } from '@/pages/ProductDetailPage';
import { CheckoutPage } from '@/pages/CheckoutPage';
import { TrackOrderPage } from '@/pages/TrackOrderPage';
import { PoliciesPage } from '@/pages/PoliciesPage';
import { AdminPage } from '@/pages/AdminPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AppShell() {
  const { pathname } = useLocation();
  const isAdminRoute = pathname.startsWith('/admin');

  return (
    <div
      className={`flex min-h-screen flex-col overflow-x-hidden bg-[#faf7f3] text-[#231518] ${
        isAdminRoute ? '' : 'pb-[calc(58px+env(safe-area-inset-bottom))] md:pb-0'
      }`}
    >
      <IntroSplash />
      <ScrollToTop />
      {!isAdminRoute && <Header />}
      <div className="min-w-0 flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/catalogs" element={<CatalogsPage />} />
          <Route path="/product/:handle" element={<ProductDetailPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/track-order" element={<TrackOrderPage />} />
          <Route path="/policies" element={<PoliciesPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </div>
      {!isAdminRoute && <Footer />}
      <QuickViewModal />
      <MobileBottomNav />
      <FloatingWhatsApp />
      <Toaster
        position="top-center"
        toastOptions={{
          style: {
            background: '#2d0711',
            color: '#faf7f3',
            border: '1px solid rgba(200,155,91,0.45)',
            fontFamily: 'DM Sans, sans-serif',
            fontSize: '13px',
          },
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </StoreProvider>
  );
}
