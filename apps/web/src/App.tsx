import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import RequireAuth from './components/RequireAuth';
import GuestsPage from './pages/GuestsPage';
import InvitationsPage from './pages/InvitationsPage';
import InvitePage from './pages/InvitePage';
import EntouragePage from './pages/EntouragePage';
import PrintEntouragePage from './pages/PrintEntouragePage';
import PrintInvitePage from './pages/PrintInvitePage';

export default function App() {
  return (
    <Routes>
      {/* Standalone public e-invite — no admin chrome, no login. */}
      <Route path="/i/:slug/print" element={<PrintInvitePage />} />
      <Route path="/i/:slug" element={<InvitePage />} />

      {/* Standalone public 8-bit entourage board — no login. */}
      <Route path="/entourage/print" element={<PrintEntouragePage />} />
      <Route path="/entourage" element={<EntouragePage />} />

      {/* Admin area — gated behind login, with shared header + tabs. */}
      <Route element={<RequireAuth />}>
        <Route element={<Layout />}>
          <Route path="/" element={<GuestsPage />} />
          <Route path="/invitations" element={<InvitationsPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
