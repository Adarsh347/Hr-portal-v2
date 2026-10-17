import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import HRDashboard from "./pages/HRDashboard";
import MainLayout from "./layouts/MainLayout";

import Attendance from "./pages/Attendance";
import Leave from "./pages/Leave";
import Payroll from "./pages/Payroll";
import Employees from "./pages/Employees";
import EmployeeDetails from "./pages/EmployeeDetails";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";
import AttendanceManagement from "./pages/AttendanceManagement";

import Projects from "./pages/Projects";
import EmployeeTasks from "./pages/EmployeeTasks";
import Clients from "./pages/Clients";
import ProjectDetails from "./pages/ProjectDetails";
import ProjectChat from "./pages/ProjectChat";

import Estimates from "./pages/Estimates";
import EstimateDetails from "./pages/EstimateDetails";
import EstimateRequests from "./pages/EstimateRequests";
import EstimateRequestDetails from "./pages/EstimateRequestDetails";

import Invoices from "./pages/Invoices";
import InvoiceDetails from "./pages/InvoiceDetails";
import RecurringInvoices from "./pages/RecurringInvoices";
import RecurringInvoiceDetails from "./pages/RecurringInvoiceDetails";

import Payments from "./pages/Payments";

import Proposals from "./pages/Proposals";
import ProposalDetails from "./pages/ProposalDetails";
import ProposalForm from "./pages/ProposalForm";

import Contracts from "./pages/Contracts";
import ContractDetails from "./pages/ContractDetails";
import ContractForm from "./pages/ContractForm";
import ClientContracts from "./pages/ClientContracts";
import ClientContractDetails from "./pages/ClientContractDetails";

/* Client Portal */
import ClientLayout from "./layouts/ClientLayout";
import ClientDashboard from "./pages/ClientDashboard";
import ClientProjects from "./pages/ClientProjects";
import ClientProjectDetails from "./pages/ClientProjectDetails";
import ClientEstimates from "./pages/ClientEstimates";
import ClientEstimateDetails from "./pages/ClientEstimateDetails";
import ClientEstimateRequests from "./pages/ClientEstimateRequests";
import ClientInvoices from "./pages/ClientInvoices";
import ClientInvoiceDetails from "./pages/ClientInvoiceDetails";
import ClientPayments from "./pages/ClientPayments";
import ClientProposals from "./pages/ClientProposals";
import ClientProposalDetails from "./pages/ClientProposalDetails";
import ProjectFeedback from "./pages/ProjectFeedback";
import ClientChat from "./pages/chat/ClientChat";
import EventCalendar from "./pages/EventCalendar";

import "./App.css";

/* =========================
   General Protected Route
========================= */

function ProtectedRoute({ children }) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

/* =========================
   HR Dashboard Route
========================= */

function HRDashboardRoute({ children }) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!["HR_ADMIN", "SUPER_ADMIN"].includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function EmployeeTasksRoute({ children }) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== "EMPLOYEE") {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

/* =========================
   Client Protected Route
========================= */

function ClientRoute({ children }) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== "CLIENT") {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

/* =========================
   Internal Project Chat Route
========================= */

function InternalProjectChatRoute({ children }) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role === "CLIENT") {
    return <Navigate to="/client-dashboard" replace />;
  }

  const allowedRoles = [
    "SUPER_ADMIN",
    "HR_ADMIN",
    "MANAGER",
    "EMPLOYEE",
    "FINANCE",
    "RECRUITER",
  ];

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

/* =========================
   Contract Staff Route
========================= */

function ContractStaffRoute({ children }) {
  const allowedRoles = [
    "SUPER_ADMIN",
    "HR_ADMIN",
    "MANAGER",
    "FINANCE",
  ];

  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

/* =========================
   Estimate Request Staff Route
========================= */

function EstimateRequestStaffRoute({ children }) {
  const allowedRoles = [
    "HR",
    "HR_ADMIN",
    "MANAGER",
    "SUPER_ADMIN",
  ];

  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

/* =========================
   Application Routes
========================= */

function AppRoutes() {
  return (
    <Routes>
      {/* Login */}
      <Route path="/login" element={<Login />} />

      {/* =========================
          CLIENT PORTAL
      ========================= */}

      <Route
        element={
          <ClientRoute>
            <ClientLayout />
          </ClientRoute>
        }
      >
        <Route
          path="/client-dashboard"
          element={<ClientDashboard />}
        />

        <Route path="/client-calendar" element={<EventCalendar />} />

        <Route
          path="/client-projects"
          element={<ClientProjects />}
        />

        <Route
          path="/client-projects/:id"
          element={<ClientProjectDetails />}
        />

        <Route
          path="/client-estimates"
          element={<ClientEstimates />}
        />

        <Route
          path="/client-estimates/:id"
          element={<ClientEstimateDetails />}
        />

        <Route
          path="/client-estimate-requests"
          element={<ClientEstimateRequests />}
        />

        <Route
          path="/client-invoices"
          element={<ClientInvoices />}
        />

        <Route
          path="/client-invoices/:id"
          element={<ClientInvoiceDetails />}
        />

        <Route
          path="/client-payments"
          element={<ClientPayments />}
        />

        <Route
          path="/client-proposals"
          element={<ClientProposals />}
        />

        <Route
          path="/client-proposals/:id"
          element={<ClientProposalDetails />}
        />

        <Route
          path="/client-contracts"
          element={<ClientContracts />}
        />

        <Route
          path="/client-contracts/:id"
          element={<ClientContractDetails />}
        />

        {/* Existing Client Chat: unchanged */}
        <Route
          path="/client-messages"
          element={<ClientChat />}
        />
      </Route>

      {/* =========================
          HR / EMPLOYEE PORTAL
      ========================= */}

      <Route
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        {/* Dashboard */}
        <Route
          path="/dashboard"
          element={<Dashboard />}
        />

        <Route path="/calendar" element={<EventCalendar />} />

        <Route
          path="/hr-dashboard"
          element={
            <HRDashboardRoute>
              <HRDashboard />
            </HRDashboardRoute>
          }
        />

        {/* Attendance */}
        <Route
          path="/attendance"
          element={<Attendance />}
        />

        <Route
          path="/attendance-management"
          element={<AttendanceManagement />}
        />

        {/* Leave */}
        <Route
          path="/leave"
          element={<Leave />}
        />

        {/* Payroll */}
        <Route
          path="/payroll"
          element={<Payroll />}
        />

        {/* Employees */}
        <Route
          path="/employees"
          element={<Employees />}
        />

        <Route
          path="/employees/:id"
          element={<EmployeeDetails />}
        />

        <Route
          path="/employees/:id/edit"
          element={<Employees />}
        />

        {/* Reports */}
        <Route
          path="/reports"
          element={<Reports />}
        />

        {/* Settings */}
        <Route
          path="/settings"
          element={<Settings />}
        />

        {/* Projects */}
        <Route
          path="/projects"
          element={<Projects />}
        />

        <Route
          path="/tasks"
          element={
            <EmployeeTasksRoute>
              <EmployeeTasks />
            </EmployeeTasksRoute>
          }
        />

        <Route
          path="/projects/:id"
          element={<ProjectDetails />}
        />

        <Route
          path="/project-feedback"
          element={<ProjectFeedback />}
        />

        {/* Existing Staff Client Chat: unchanged */}
        <Route
          path="/client-chat"
          element={<ClientChat />}
        />

        {/* Internal Project Chat */}
        <Route
          path="/project-chat"
          element={
            <InternalProjectChatRoute>
              <ProjectChat />
            </InternalProjectChatRoute>
          }
        />

        {/* Clients */}
        <Route
          path="/clients"
          element={<Clients />}
        />

        {/* Estimates */}
        <Route
          path="/estimates"
          element={<Estimates />}
        />

        <Route
          path="/estimates/:id"
          element={<EstimateDetails />}
        />

        <Route
          path="/estimate-requests"
          element={
            <EstimateRequestStaffRoute>
              <EstimateRequests />
            </EstimateRequestStaffRoute>
          }
        />

        <Route
          path="/estimate-requests/:id"
          element={
            <EstimateRequestStaffRoute>
              <EstimateRequestDetails />
            </EstimateRequestStaffRoute>
          }
        />

        {/* Invoices */}
        <Route
          path="/invoices"
          element={<Invoices />}
        />

        <Route
          path="/invoices/:id"
          element={<InvoiceDetails />}
        />

        {/* Recurring Invoices */}
        <Route
          path="/invoices/recurring"
          element={<RecurringInvoices />}
        />

        <Route
          path="/invoices/recurring/:id"
          element={<RecurringInvoiceDetails />}
        />

        {/* Payments */}
        <Route
          path="/payments"
          element={<Payments />}
        />

        {/* Proposals */}
        <Route
          path="/proposals"
          element={<Proposals />}
        />

        <Route
          path="/proposals/new"
          element={<ProposalForm />}
        />

        <Route
          path="/proposals/:id/edit"
          element={<ProposalForm />}
        />

        <Route
          path="/proposals/:id"
          element={<ProposalDetails />}
        />

        {/* Contracts */}
        <Route
          path="/contracts"
          element={
            <ContractStaffRoute>
              <Contracts />
            </ContractStaffRoute>
          }
        />

        <Route
          path="/contracts/new"
          element={
            <ContractStaffRoute>
              <ContractForm />
            </ContractStaffRoute>
          }
        />

        <Route
          path="/contracts/:id"
          element={
            <ContractStaffRoute>
              <ContractDetails />
            </ContractStaffRoute>
          }
        />
      </Route>

      {/* Default Routes */}
      <Route
        path="/"
        element={<Navigate to="/dashboard" replace />}
      />

      <Route
        path="*"
        element={<Navigate to="/dashboard" replace />}
      />
    </Routes>
  );
}

/* =========================
   Main Application
========================= */

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;