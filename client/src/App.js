import React, { useState, useEffect } from 'react';
import './App.css';
import BookingPage from './components/booking/BookingPage';
import AdminPage from './components/admin/AdminPage';

function getIsAdmin() {
  return (
    window.location.pathname.endsWith('/admin') ||
    window.location.hash === '#/admin'
  );
}

function App() {
  const [isAdmin, setIsAdmin] = useState(getIsAdmin);

  useEffect(() => {
    const handleHashChange = () => setIsAdmin(getIsAdmin());
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  return isAdmin ? <AdminPage /> : <BookingPage />;
}

export default App;
