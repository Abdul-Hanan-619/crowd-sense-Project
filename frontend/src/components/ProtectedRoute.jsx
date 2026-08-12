// src/components/ProtectedRoute.jsx
import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuthContext } from '../hooks/useAuth';

export const ProtectedRoute = ({ children, requiredUserType = null }) => {
  const { user, loading } = useAuthContext();

  if (loading) {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        fontSize: '18px'
      }}>
        🔄 Loading...
      </div>
    );
  }

  if (!user || !user.isAuthenticated) {
    console.log('🔒 Access denied: User not authenticated');
    return <Navigate to="/login" replace />;
  }

  if (requiredUserType && user.userType !== requiredUserType) {
    console.log(`🔒 Access denied: Required ${requiredUserType}, got ${user.userType}`);
    return <Navigate to="/dash" replace />;
  }

  return children;
};

export default ProtectedRoute;
