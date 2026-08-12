// src/hooks/useAuth.js
import { useState, useEffect, useCallback, useContext, createContext } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from 'firebase/auth';
import { auth, database, ref, set, get } from '../config/firebaseConfig';

// Create Auth Context
export const AuthContext = createContext(null);

// Custom Hook for Auth
export const useAuth = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Sign Up with Email and Password
  const signUp = useCallback(async (email, password, displayName) => {
    try {
      setError(null);
      setLoading(true);

      // Create user account
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const firebaseUser = userCredential.user;

      // Update profile with display name
      await updateProfile(firebaseUser, {
        displayName: displayName || email.split('@')[0]
      });

      // Save user data to Realtime Database
      const userData = {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        displayName: firebaseUser.displayName,
        createdAt: new Date().toISOString(),
        userType: 'authenticated',
        lastLogin: new Date().toISOString()
      };

      await set(ref(database, `users/${firebaseUser.uid}`), userData);

      console.log('✅ User registered:', firebaseUser.email);
      return { success: true, user: firebaseUser };
    } catch (err) {
      const errorMsg = err.code === 'auth/email-already-in-use'
        ? 'Email already registered. Please log in or use a different email.'
        : err.code === 'auth/weak-password'
        ? 'Password is too weak. Please use at least 6 characters.'
        : err.message;

      setError(errorMsg);
      console.error('❌ Sign up error:', errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setLoading(false);
    }
  }, []);

  // Sign In with Email and Password
  const signIn = useCallback(async (email, password) => {
    try {
      setError(null);
      setLoading(true);

      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const firebaseUser = userCredential.user;

      // Update last login in database
      await set(ref(database, `users/${firebaseUser.uid}/lastLogin`), new Date().toISOString());

      console.log('✅ User logged in:', firebaseUser.email);
      return { success: true, user: firebaseUser };
    } catch (err) {
      const errorMsg = err.code === 'auth/user-not-found'
        ? 'No account found with this email.'
        : err.code === 'auth/wrong-password'
        ? 'Incorrect password.'
        : err.code === 'auth/invalid-email'
        ? 'Invalid email address.'
        : 'Login failed. Please try again.';

      setError(errorMsg);
      console.error('❌ Sign in error:', errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setLoading(false);
    }
  }, []);

  // Sign Out
  const logout = useCallback(async () => {
    try {
      setError(null);
      await signOut(auth);
      setUser(null);
      console.log('✅ User logged out');
      return { success: true };
    } catch (err) {
      setError(err.message);
      console.error('❌ Sign out error:', err);
      return { success: false, error: err.message };
    }
  }, []);

  // Listen to Auth State Changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          // Fetch user data from database
          const userRef = ref(database, `users/${firebaseUser.uid}`);
          const snapshot = await get(userRef);
          const userData = snapshot.val() || {};

          setUser({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: firebaseUser.displayName,
            photoURL: firebaseUser.photoURL,
            isAuthenticated: true,
            userType: userData.userType || 'authenticated',
            ...userData
          });

          // Store in session storage for backward compatibility
          sessionStorage.setItem('currentUser', JSON.stringify({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            username: firebaseUser.displayName,
            userType: userData.userType || 'authenticated',
            isAuthenticated: true
          }));

          console.log('🔐 Auth state updated:', firebaseUser.email);
        } else {
          setUser(null);
          sessionStorage.removeItem('currentUser');
          console.log('🔐 No user logged in');
        }
      } catch (err) {
        console.error('Error fetching user data:', err);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Get User Data from Database
  const getUserData = useCallback(async (uid) => {
    try {
      const userRef = ref(database, `users/${uid}`);
      const snapshot = await get(userRef);
      return snapshot.val();
    } catch (err) {
      console.error('Error fetching user data:', err);
      return null;
    }
  }, []);

  // Update User Profile
  const updateUserProfile = useCallback(async (updates) => {
    if (!user) return { success: false, error: 'No user logged in' };

    try {
      setError(null);

      // Update Firebase Auth profile if displayName is in updates
      if (updates.displayName) {
        await updateProfile(auth.currentUser, {
          displayName: updates.displayName
        });
      }

      // Update user data in database
      const userRef = ref(database, `users/${user.uid}`);
      const timestamp = new Date().toISOString();
      await set(userRef, {
        ...user,
        ...updates,
        updatedAt: timestamp
      });

      setUser(prev => ({
        ...prev,
        ...updates,
        updatedAt: timestamp
      }));

      console.log('✅ User profile updated');
      return { success: true };
    } catch (err) {
      setError(err.message);
      console.error('❌ Profile update error:', err);
      return { success: false, error: err.message };
    }
  }, [user]);

  return {
    user,
    loading,
    error,
    signUp,
    signIn,
    logout,
    getUserData,
    updateUserProfile,
    isAuthenticated: !!user && user.isAuthenticated
  };
};

// Auth Context Provider Component
export const AuthProvider = ({ children }) => {
  const auth = useAuth();

  return (
    <AuthContext.Provider value={auth}>
      {children}
    </AuthContext.Provider>
  );
};

// Hook to use Auth Context
export const useAuthContext = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuthContext must be used within AuthProvider');
  }
  return context;
};
