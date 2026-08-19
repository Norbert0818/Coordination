import {
  Navigate,
  Route,
  Routes,
} from "react-router";

import { AuthProvider } from "./auth/AuthContext";

import NotificationCenter from "./components/NotificationCenter";
import PasswordChangeRoute from "./components/PasswordChangeRoute";
import ProtectedRoute from "./components/ProtectedRoute";

import LoginPage from "./pages/LoginPage";
import ChangePasswordPage from "./pages/ChangePasswordPage";

import AdminPage from "./pages/admin/AdminPage";
import CreateUserPage from "./pages/admin/CreateUserPage";

import AngelPage from "./pages/angel/AngelPage";
import NewRequestPage from "./pages/angel/NewRequestPage";

import CoordinatorPage from "./pages/coordinator/CoordinatorPage";
import CoordinatorAssignDriversPage from "./pages/coordinator/CoordinatorAssignDriversPage";

import DriverPage from "./pages/driver/DriverPage";
import MyVehiclePage from "./pages/driver/MyVehiclePage";

import StaffPage from "./pages/staff/StaffPage";

import "./App.css";

function App() {
  return (
    <AuthProvider>
      {/* GLOBAL NOTIFICATIONS */}

      <NotificationCenter />

      <Routes>
        {/* LOGIN */}

        <Route
          path="/login"
          element={
            <LoginPage />
          }
        />

        {/* PASSWORD CHANGE */}

        <Route
          path="/change-password"
          element={
            <PasswordChangeRoute>
              <ChangePasswordPage />
            </PasswordChangeRoute>
          }
        />

        {/* ADMIN */}

        <Route
          path="/admin"
          element={
            <ProtectedRoute
              allowedRoles={[
                "admin",
              ]}
            >
              <AdminPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/users/new"
          element={
            <ProtectedRoute
              allowedRoles={[
                "admin",
              ]}
            >
              <CreateUserPage />
            </ProtectedRoute>
          }
        />

        {/* ANGEL */}

        <Route
          path="/angel"
          element={
            <ProtectedRoute
              allowedRoles={[
                "angel",
              ]}
            >
              <AngelPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/angel/new-request"
          element={
            <ProtectedRoute
              allowedRoles={[
                "angel",
              ]}
            >
              <NewRequestPage />
            </ProtectedRoute>
          }
        />

        {/* COORDINATOR */}

        <Route
          path="/coordinator"
          element={
            <ProtectedRoute
              allowedRoles={[
                "coordinator",
              ]}
            >
              <CoordinatorPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/coordinator/requests/:requestId/drivers"
          element={
            <ProtectedRoute
              allowedRoles={[
                "coordinator",
              ]}
            >
              <CoordinatorAssignDriversPage />
            </ProtectedRoute>
          }
        />

        {/* STAFF */}

        <Route
          path="/staff"
          element={
            <ProtectedRoute
              allowedRoles={[
                "staff",
              ]}
            >
              <StaffPage />
            </ProtectedRoute>
          }
        />

        {/* DRIVER */}

        <Route
          path="/driver"
          element={
            <ProtectedRoute
              allowedRoles={[
                "driver",
              ]}
            >
              <DriverPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/driver/vehicle"
          element={
            <ProtectedRoute
              allowedRoles={[
                "driver",
              ]}
            >
              <MyVehiclePage />
            </ProtectedRoute>
          }
        />

        {/* DEFAULT */}

        <Route
          path="/"
          element={
            <Navigate
              to="/login"
              replace
            />
          }
        />

        <Route
          path="*"
          element={
            <Navigate
              to="/login"
              replace
            />
          }
        />
      </Routes>
    </AuthProvider>
  );
}

export default App;