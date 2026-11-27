import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { WeekProvider } from './context/WeekContext.jsx';
import Dashboard from './views/Dashboard.jsx';
import Admin from './views/Admin.jsx';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <WeekProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/admin" element={<Admin />} />
            </Routes>
          </BrowserRouter>
        </WeekProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
