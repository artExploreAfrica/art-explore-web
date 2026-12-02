import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { AdminLayout } from './AdminLayout';
import { RequireRole } from './RequireRole';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { InstitutionsPage } from './pages/InstitutionsPage';
import { SubmissionsPage } from './pages/SubmissionsPage';
import { EnquiriesPage } from './pages/EnquiriesPage';
import { SubmitInstitutionPage } from './pages/SubmitInstitutionPage';
import { HeroPage } from './pages/HeroPage';
import { TagsPage } from './pages/TagsPage';
import { SubcategoriesPage } from './pages/SubcategoriesPage';
import { UsersPage } from './pages/UsersPage';
import { AuditLogPage } from './pages/AuditLogPage';

export function AdminRoutes() {
  return (
    <Routes>
      {/* Login page */}
      <Route path="login" element={<LoginPage />} />

      {/* Protected admin layout */}
      <Route
        path=""
        element={
          <RequireRole allowed={['ADMIN', 'SUPER_ADMIN']}>
            <AdminLayout />
          </RequireRole>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="institutions" element={<InstitutionsPage />} />
        <Route path="submit" element={<SubmitInstitutionPage />} />
        <Route path="submissions" element={<SubmissionsPage />} />
        <Route path="enquiries" element={<EnquiriesPage />} />
        <Route path="hero" element={<HeroPage />} />
        <Route path="tags" element={<TagsPage />} />
        <Route path="subcategories" element={<SubcategoriesPage />} />

        <Route
          path="users"
          element={
            <RequireRole allowed={['SUPER_ADMIN']}>
              <UsersPage />
            </RequireRole>
          }
        />

        <Route
          path="audit-log"
          element={
            <RequireRole allowed={['SUPER_ADMIN']}>
              <AuditLogPage />
            </RequireRole>
          }
        />
      </Route>
    </Routes>
  );
}