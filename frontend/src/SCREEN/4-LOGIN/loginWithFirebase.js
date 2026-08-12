// src/SCREEN/4-LOGIN/loginWithFirebase.js
import { useState, useEffect } from "react";
import "./login.css";
import pic from "../images/logo1.png";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { FaEye, FaEyeSlash } from "react-icons/fa";

export default function LoginWithFirebase({ onLogin }) {
  const navigate = useNavigate();
  const { signUp, signIn, error: authError, loading: authLoading } = useAuth();

  const [isSignUp, setIsSignUp] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    displayName: ''
  });

  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  // Input change handler
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    // Clear error for this field when user starts typing
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  // Validate form
  const validateForm = () => {
    const newErrors = {};

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email) {
      newErrors.email = 'Email is required';
    } else if (!emailRegex.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    // Password validation
    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters';
    } else if (formData.password.length > 15) {
      newErrors.password = 'Password must be 15 characters or less';
    } else if (!/[A-Z]/.test(formData.password)) {
      newErrors.password = 'Password must contain at least one uppercase letter';
    } else if (!/\d/.test(formData.password)) {
      newErrors.password = 'Password must contain at least one number';
    } else if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(formData.password)) {
      newErrors.password = 'Password must contain at least one special character';
    }

    // Sign up specific validation
    if (isSignUp) {
      if (!formData.displayName) {
        newErrors.displayName = 'Full name is required';
      }
      if (!formData.confirmPassword) {
        newErrors.confirmPassword = 'Please confirm your password';
      } else if (formData.password !== formData.confirmPassword) {
        newErrors.confirmPassword = 'Passwords do not match';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Handle Sign Up
  const handleSignUp = async (e) => {
    e.preventDefault();

    if (!validateForm()) return;

    setIsLoading(true);
    const result = await signUp(formData.email, formData.password, formData.displayName);

    if (result.success) {
      setSuccessMessage('✅ Account created successfully! Redirecting...');
      setTimeout(() => {
        onLogin({
          email: formData.email,
          displayName: formData.displayName,
          userType: 'authenticated'
        });
        navigate('/dash');
      }, 1500);
    } else {
      setErrors({ submit: result.error });
    }
    setIsLoading(false);
  };

  // Handle Sign In
  const handleSignIn = async (e) => {
    e.preventDefault();

    if (!validateForm()) return;

    setIsLoading(true);
    const result = await signIn(formData.email, formData.password);

    if (result.success) {
      setSuccessMessage('✅ Logged in successfully! Redirecting...');
      setTimeout(() => {
        onLogin({
          email: formData.email,
          userType: 'authenticated'
        });
        navigate('/dash');
      }, 1500);
    } else {
      setErrors({ submit: result.error });
    }
    setIsLoading(false);
  };

  // Handle Guest Login
  const handleGuestLogin = () => {
    const guestUser = {
      email: `guest_${Date.now()}@crowdsense.local`,
      displayName: 'Guest User',
      userType: 'guest',
      isGuest: true
    };
    onLogin(guestUser);
    navigate('/chatbot');
  };

  return (
    <div className="login-container">
      <div className="login-wrapper">
        {/* Logo */}
        <div className="login-logo">
          <img src={pic} alt="CrowdSense Logo" />
          <h1>CrowdSense</h1>
        </div>

        {/* Form Container */}
        <div className="login-form-container">
          <h2>{isSignUp ? 'Create Account' : 'Sign In'}</h2>

          {/* Success Message */}
          {successMessage && (
            <div className="success-message">{successMessage}</div>
          )}

          {/* Error Messages */}
          {(authError || errors.submit) && (
            <div className="error-message">
              ⚠️ {authError || errors.submit}
            </div>
          )}

          <form onSubmit={isSignUp ? handleSignUp : handleSignIn}>
            {/* Display Name (Sign Up Only) */}
            {isSignUp && (
              <div className="form-group">
                <label htmlFor="displayName">Full Name</label>
                <input
                  type="text"
                  id="displayName"
                  name="displayName"
                  value={formData.displayName}
                  onChange={handleChange}
                  placeholder="Enter your full name"
                  disabled={isLoading}
                />
                {errors.displayName && (
                  <span className="field-error">{errors.displayName}</span>
                )}
              </div>
            )}

            {/* Email */}
            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="Enter your email"
                disabled={isLoading}
              />
              {errors.email && (
                <span className="field-error">{errors.email}</span>
              )}
            </div>

            {/* Password */}
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <div className="password-input">
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Enter your password"
                  disabled={isLoading}
                />
                <button
                  type="button"
                  className="toggle-password"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={isLoading}
                >
                  {showPassword ? <FaEyeSlash /> : <FaEye />}
                </button>
              </div>
              {errors.password && (
                <span className="field-error">{errors.password}</span>
              )}
              {!isSignUp && (
                <a href="/forgot" className="forgot-link">Forgot password?</a>
              )}
            </div>

            {/* Confirm Password (Sign Up Only) */}
            {isSignUp && (
              <div className="form-group">
                <label htmlFor="confirmPassword">Confirm Password</label>
                <div className="password-input">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    id="confirmPassword"
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="Confirm your password"
                    disabled={isLoading}
                  />
                  <button
                    type="button"
                    className="toggle-password"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    disabled={isLoading}
                  >
                    {showConfirmPassword ? <FaEyeSlash /> : <FaEye />}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <span className="field-error">{errors.confirmPassword}</span>
                )}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              className="btn-submit"
              disabled={isLoading || authLoading}
            >
              {isLoading || authLoading ? (
                <>🔄 Loading...</>
              ) : isSignUp ? (
                'Create Account'
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          {/* Toggle Sign Up / Sign In */}
          <div className="toggle-auth">
            <p>
              {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
              <button
                type="button"
                className="toggle-btn"
                onClick={() => {
                  setIsSignUp(!isSignUp);
                  setErrors({});
                  setFormData({
                    email: '',
                    password: '',
                    confirmPassword: '',
                    displayName: ''
                  });
                }}
              >
                {isSignUp ? 'Sign In' : 'Create Account'}
              </button>
            </p>
          </div>

          {/* Divider */}
          <div className="divider">OR</div>

          {/* Guest Login */}
          <button
            type="button"
            className="btn-guest"
            onClick={handleGuestLogin}
            disabled={isLoading}
          >
            👤 Continue as Guest
          </button>
        </div>

        {/* Footer */}
        <div className="login-footer">
          <p>🔐 Firebase Authentication | CrowdSense 2026</p>
        </div>
      </div>
    </div>
  );
}
