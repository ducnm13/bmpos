import { useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import CashierPage from './pages/CashierPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import CustomerDisplayPage from './pages/CustomerDisplayPage.jsx';
import ServerSetup from './components/ServerSetup.jsx';
import { getServerUrl, isNativePlatform } from './utils/native.js';

export default function App() {
  const native = isNativePlatform();
  const [needServer, setNeedServer] = useState(() => native && !getServerUrl());
  const [changingServer, setChangingServer] = useState(false);

  if (native && (needServer || changingServer)) {
    return (
      <ServerSetup
        initialUrl={getServerUrl()}
        onDone={() => {
          setNeedServer(false);
          setChangingServer(false);
        }}
      />
    );
  }

  return (
    <Routes>
      <Route
        path="/"
        element={<CashierPage onChangeServer={() => setChangingServer(true)} />}
      />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="/admin/invoices" element={<AdminPage view="invoices" />} />
      <Route path="/admin/inventory" element={<AdminPage view="inventory" />} />
      <Route
        path="/admin/customer-display"
        element={<AdminPage view="customer-display" />}
      />
      <Route
        path="/admin/end-of-day"
        element={<AdminPage view="end-of-day" />}
      />
      <Route
        path="/admin/settings"
        element={<AdminPage view="settings" />}
      />
      <Route
        path="/admin/templates"
        element={<AdminPage view="templates" />}
      />
      <Route path="/admin/users" element={<AdminPage view="users" />} />
      <Route
        path="/admin/permissions"
        element={<AdminPage view="permissions" />}
      />
      <Route path="/customer" element={<CustomerDisplayPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
