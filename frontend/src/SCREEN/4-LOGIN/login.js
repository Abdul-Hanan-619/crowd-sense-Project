import { useState, useEffect } from "react";
import "./login.css";
import pic from "../images/logo1.png";
import { useNavigate } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile
} from "firebase/auth";
import { ref, set, get } from "firebase/database";
import { auth, database } from "../../config/firebaseConfig";

export default function Login({ onLogin }) {
  const navigate = useNavigate();
  const [isSignUp, setIsSignUp] = useState(false); // Sign up disabled - login only
  
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  
  const [errors, setErrors] = useState({
    username: [],
    email: [],
    password: [],
    confirmPassword: []
  });
  
  const [showPassword, setShowPassword] = useState(false);
  const [showEmailError, setShowEmailError] = useState(false);
  const [showPasswordError, setShowPasswordError] = useState(false);
  const [showUsernameError, setShowUsernameError] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [modalErrors, setModalErrors] = useState([]);
  const [showUserTypeModal, setShowUserTypeModal] = useState(false);

  useEffect(() => {
    const guestUser = sessionStorage.getItem('guestUser');
    if (guestUser) {
      sessionStorage.removeItem('guestUser');
      console.log('Guest user session detected');
    }
  }, [navigate]);

  useEffect(() => {
    const currentUser = sessionStorage.getItem('currentUser');
    if (currentUser) {
      const userData = JSON.parse(currentUser);
      const isGuest = userData.username?.includes('guest_') || userData.email?.includes('guest_');
      setShowUserTypeModal(isGuest);
    } else {
      setShowUserTypeModal(true);
    }
  }, []);

  const validateEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (email && !emailRegex.test(email)) {
      return ['Please enter a valid email address'];
    }
    return [];
  };

  const validatePassword = (password) => {
    const errors = [];
    if (password.length > 15) {
      errors.push('Password must be 15 characters or less');
    }
    if (password.length < 8) {
      errors.push('Password must be at least 8 characters');
    }
    const specialCharRegex = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]+/;
    if (!specialCharRegex.test(password)) {
      errors.push('Password must contain at least one special character');
    }
    if (!/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one capital letter (A-Z)');
    }
    if (!/\d/.test(password)) {
      errors.push('Password must contain at least one number (0-9)');
    }
    if (!/[a-z]/.test(password)) {
      errors.push('Password must contain at least one small letter (a-z)');
    }
    return errors;
  };

  const validateConfirmPassword = (password, confirmPassword) => {
    if (password !== confirmPassword) {
      return ['Passwords do not match'];
    }
    return [];
  };

  const showErrorsInModal = (errorMessages) => {
    setModalErrors(errorMessages);
    setShowErrorModal(true);
  };

  const closeErrorModal = () => {
    setShowErrorModal(false);
    setModalErrors([]);
  };

  const closeUserTypeModal = () => {
    setShowUserTypeModal(false);
  };

  const handleBackdropClick = (e) => {
    if (e.target.classList.contains('modal-overlay')) {
      closeErrorModal();
    }
    if (e.target.classList.contains('user-type-modal-overlay')) {
      closeUserTypeModal();
    }
  };

  const handleFirebaseSignIn = async (email, password) => {
    try {
      setIsChecking(true);
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const firebaseUser = userCredential.user;
      
      const userRef = ref(database, `users/${firebaseUser.uid}`);
      const snapshot = await get(userRef);
      const userData = snapshot.val();
      
      const now = new Date().toISOString();
      await set(ref(database, `users/${firebaseUser.uid}/lastLogin`), now);
      
      const currentUserData = {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        username: userData?.displayName || firebaseUser.email.split('@')[0],
        displayName: userData?.displayName,
        isGuest: false
      };
      
      sessionStorage.setItem('currentUser', JSON.stringify(currentUserData));
      console.log('Firebase sign in successful:', currentUserData);
      return { success: true, user: currentUserData };
    } catch (error) {
      console.error('Firebase sign in error:', error);
      return { success: false, message: error.message };
    } finally {
      setIsChecking(false);
    }
  };

  const handleFirebaseSignUp = async (email, password, displayName) => {
    try {
      setIsChecking(true);
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const firebaseUser = userCredential.user;
      
      await updateProfile(firebaseUser, { displayName });
      
      const now = new Date().toISOString();
      await set(ref(database, `users/${firebaseUser.uid}`), {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        displayName: displayName,
        createdAt: now,
        lastLogin: now,
        isGuest: false
      });
      
      const currentUserData = {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        username: displayName,
        displayName: displayName,
        isGuest: false
      };
      
      sessionStorage.setItem('currentUser', JSON.stringify(currentUserData));
      console.log('Firebase sign up successful:', currentUserData);
      return { success: true, user: currentUserData };
    } catch (error) {
      console.error('Firebase sign up error:', error);
      return { success: false, message: error.message };
    } finally {
      setIsChecking(false);
    }
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));

    if (errors[field] && errors[field].length > 0) {
      setErrors(prev => ({
        ...prev,
        [field]: []
      }));
    }
    
    if (field === 'email') {
      setShowEmailError(false);
    }
    if (field === 'password') {
      setShowPasswordError(false);
    }
    if (field === 'username') {
      setShowUsernameError(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    console.log('Form submitted with data:', formData);
    
    if (isSignUp) {
      const hasEmail = formData.email;
      const hasPassword = formData.password;
      const hasDisplayName = formData.username;
      const hasConfirmPassword = formData.confirmPassword;

      if (!hasDisplayName || !hasEmail || !hasPassword || !hasConfirmPassword) {
        const errorMessages = [];
        if (!hasDisplayName) errorMessages.push('Display name is required');
        if (!hasEmail) errorMessages.push('Email is required');
        if (!hasPassword) errorMessages.push('Password is required');
        if (!hasConfirmPassword) errorMessages.push('Confirm password is required');
        
        setShowUsernameError(!hasDisplayName);
        setShowEmailError(!hasEmail);
        setShowPasswordError(!hasPassword);
        showErrorsInModal(errorMessages);
        return;
      }

      const emailErrors = validateEmail(formData.email);
      const passwordErrors = validatePassword(formData.password);
      const confirmPasswordErrors = validateConfirmPassword(formData.password, formData.confirmPassword);
      const allErrors = [...emailErrors, ...passwordErrors, ...confirmPasswordErrors];
      
      if (allErrors.length > 0) {
        setShowEmailError(emailErrors.length > 0);
        setShowPasswordError(passwordErrors.length > 0 || confirmPasswordErrors.length > 0);
        showErrorsInModal(allErrors);
        return;
      }
    } else {
      const hasIdentifier = formData.email;
      const hasPassword = formData.password;

      if (!hasIdentifier || !hasPassword) {
        const errorMessages = [];
        if (!hasIdentifier) errorMessages.push('Email is required');
        if (!hasPassword) errorMessages.push('Password is required');
        
        setShowEmailError(!hasIdentifier);
        setShowPasswordError(!hasPassword);
        showErrorsInModal(errorMessages);
        return;
      }

      const emailErrors = validateEmail(formData.email);
      const passwordErrors = validatePassword(formData.password);
      const allErrors = [...emailErrors, ...passwordErrors];
      
      if (allErrors.length > 0) {
        setShowEmailError(emailErrors.length > 0);
        setShowPasswordError(passwordErrors.length > 0);
        showErrorsInModal(allErrors);
        return;
      }
    }
    
    try {
      let result;
      result = await handleFirebaseSignIn(formData.email, formData.password);
      
      if (result.success) {
        if (onLogin) {
          onLogin(result.user);
        }
        alert(`Login Successful! Welcome ${result.user?.username}!`);
        navigate("/dash");
      } else {
        const errorMessages = [result.message || 'Authentication failed. Please try again.'];
        setShowUsernameError(true);
        setShowEmailError(true);
        setShowPasswordError(true);
        showErrorsInModal(errorMessages);
      }
    } catch (error) {
      console.error('Authentication error:', error);
      showErrorsInModal([error.message || 'Authentication failed. Please try again later.']);
    }
  };

  const togglePasswordVisibility = () => {
    setShowPassword(!showPassword);
  };

  const handleGuestAccess = () => {
    console.log('Guest button clicked in Login component');
    
    const guestUser = {
      username: 'guest_' + Date.now(),
      email: `guest_${Date.now()}@crowdsense.local`,
      id: 'guest_' + Date.now(),
      isGuest: true,
      createdAt: new Date().toISOString()
    };
    
    console.log('Guest user created:', guestUser);
    sessionStorage.setItem('guestUser', JSON.stringify(guestUser));
    
    const currentUserData = {
      username: guestUser.username,
      email: guestUser.email,
      isGuest: true
    };
    sessionStorage.setItem('currentUser', JSON.stringify(currentUserData));
    console.log('Set currentUser in sessionStorage:', currentUserData);
    
    if (onLogin) {
      onLogin(currentUserData);
    }
    
    alert('Welcome as a Guest User! You can explore the chatbot features.');
    
    try {
      navigate("/chatbot", { replace: true });
      setTimeout(() => {
        if (window.location.pathname !== '/chatbot') {
          window.location.href = '/chatbot';
        }
      }, 50);
    } catch (error) {
      console.error('Navigation error:', error);
      window.location.href = '/chatbot';
    }
  };

  return (
    <div className="login-container">
      <form onSubmit={handleSubmit}>
        <div className="cardinal-card">
          <button 
            className="back-button"
            onClick={() => navigate("/")}
          >
            ← Back
          </button>
          <div className="cardinal-logo-box">
            <img src={pic} alt="CrowdSense" />
          </div>
          <h2 className="cardinal-title">Login</h2>
          
          <div className="form-group">
            <label htmlFor="username">Username:</label>
            <input  
              type="text" 
              id="username"
              value={formData.username}
              onChange={(e) => handleInputChange('username', e.target.value)}
              placeholder="Enter your username"
              className="cardinal-input"
            />
          </div>
          
          <div className="form-group">
            <label htmlFor="email">Email:</label>
            <input  
              type="email" 
              id="email"
              value={formData.email}
              onChange={(e) => handleInputChange('email', e.target.value)}
              placeholder="Enter your email"
              className="cardinal-input"
            />
          </div>
          
          <div className="form-group">
            <label htmlFor="password">Password:</label>
            <div className="password-input-container">
              <input 
                type={showPassword ? "text" : "password"}
                id="password"
                value={formData.password}
                onChange={(e) => handleInputChange('password', e.target.value)}
                maxLength={15}
                placeholder="Enter password (min 8 chars)"
                className="cardinal-input"
              />
              <button 
                type="button" 
                className="password-toggle" 
                onClick={togglePasswordVisibility}
              >
                {showPassword ? '👁️' : '👁️‍🗨️'}
              </button>
            </div>
            <div className="character-count">
              {formData.password.length}/15
            </div>
          </div>

          <button 
            type="submit" 
            className="cardinal-btn"
            disabled={isChecking} 
          >
            {isChecking ? 'Signing In...' : 'Login'}
          </button>

          <div className="separator">
            <span>OR</span>
          </div>
          
          <div className="guest-access-container">
            <button 
              type="button" 
              className="guest-btn"
              onClick={handleGuestAccess}
            >
              Continue as Guest
            </button>
            <p className="guest-note">
              Explore chatbot without creating an account. Some features may be limited.
            </p>
          </div>

          {!isSignUp && (
            <div className="login-links">
              <p className="login-right-text" onClick={() => navigate("/forgot")}>Forgot password?</p>
            </div>
          )}
        </div>
        
        {showErrorModal && (
          <div 
            className="modal-overlay"
            onClick={handleBackdropClick}
          >
            <div className="modal-content">
              <div className="modal-header">
                <h3>Please Fix Errors</h3>
                <button 
                  className="modal-close-btn"
                  onClick={closeErrorModal}
                >
                  ✕
                </button>
              </div>
              <div className="modal-body">
                <ul className="error-list">
                  {modalErrors.map((error, index) => (
                    <li key={index} className="error-item">
                      ⚠️ {error}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </form>

      {showUserTypeModal && (
        <div 
          className="modal-overlay user-type-modal-overlay"
          onClick={handleBackdropClick}
        >
          <div className="modal-content user-type-modal">
            <div className="modal-header">
              <h3>📋 User Types & Features</h3>
              <button 
                className="modal-close-btn"
                onClick={closeUserTypeModal}
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div className="user-type-info">
                <div className="user-type-section privilege-section">
                  <h4 className="privilege-title">👑 Privileged User</h4>
                  <div className="features-list">
                    <div className="feature-item">
                      <span className="feature-icon">✅</span>
                      <span className="feature-text">Access to HeatMap Dashboard</span>
                    </div>
                    <div className="feature-item">
                      <span className="feature-icon">✅</span>
                      <span className="feature-text">Real-Time Data Analytics</span>
                    </div>
                    <div className="feature-item">
                      <span className="feature-icon">✅</span>
                      <span className="feature-text">Live Timeline & Device Tracking</span>
                    </div>
                    <div className="feature-item">
                      <span className="feature-icon">✅</span>
                      <span className="feature-text">CSV/JSON Data Export</span>
                    </div>
                    <div className="feature-item">
                      <span className="feature-icon">✅</span>
                      <span className="feature-text">Full ChatBot capabilities</span>
                    </div>
                  </div>
                </div>

                <div className="user-type-section guest-section">
                  <h4 className="guest-title">👤 Guest User</h4>
                  <div className="features-list">
                    <div className="feature-item">
                      <span className="feature-icon">✅</span>
                      <span className="feature-text">Basic ChatBot access</span>
                    </div>
                    <div className="feature-item">
                      <span className="feature-icon">⛔</span>
                      <span className="feature-text text-muted">No HeatMap Dashboard</span>
                    </div>
                    <div className="feature-item">
                      <span className="feature-icon">⛔</span>
                      <span className="feature-text text-muted">No Data Analytics Access</span>
                    </div>
                    <div className="feature-item">
                      <span className="feature-icon">⛔</span>
                      <span className="feature-text text-muted">No CSV/JSON Export</span>
                    </div>
                    <div className="feature-item">
                      <span className="feature-icon">⛔</span>
                      <span className="feature-text text-muted">Limited data features</span>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="modal-footer">
                <button 
                  className="modal-understand-btn"
                  onClick={closeUserTypeModal}
                >
                  I Understand, Continue
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
