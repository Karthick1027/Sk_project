import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import Home from './pages/Home';
import ScrollToTop from './components/ScrollToTop';
import BackToTop from './components/BackToTop';
import CanonicalUrl from './components/CanonicalUrl';

// Keep Home eager for instant first paint; lazy-load secondary routes on demand
const About = lazy(() => import('./pages/About'));
const Gallery = lazy(() => import('./pages/Gallery'));
const Reviews = lazy(() => import('./pages/Reviews'));
const Contact = lazy(() => import('./pages/Contact'));
const Packages = lazy(() => import('./pages/Packages'));
const Services = lazy(() => import('./pages/Services'));
const Workshops = lazy(() => import('./pages/Workshops'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));

function App() {
  return (
    <Router>
      <div className="min-h-screen bg-ivory overflow-x-clip">
        <Header />
        <main>
            <ScrollToTop />
            <CanonicalUrl />
          <Suspense fallback={<div className="min-h-screen bg-ivory" aria-hidden="true" />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<About />} />
              <Route path="/services" element={<Services />} />
              <Route path="/portfolio" element={<Gallery />} />
              {/* Old Gallery links now land on Portfolio */}
              <Route path="/gallery" element={<Navigate to="/portfolio" replace />} />
              <Route path="/reviews" element={<Reviews />} />
              <Route path="/packages" element={<Packages />} />
              <Route path="/workshops" element={<Workshops />} />
              {/* Old Products page links now land on Packages */}
              <Route path="/products" element={<Navigate to="/packages" replace />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
        <BackToTop />
      </div>
    </Router>
  );
}

export default App;
