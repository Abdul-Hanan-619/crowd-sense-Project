import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "./forget.css";
import { sendPasswordResetEmail, signOut } from "firebase/auth";
import { auth } from "../../config/firebaseConfig";

function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1); // 1: Email input, 2: Success message
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState({ text: "", type: "" });
  const [isLoading, setIsLoading] = useState(false);
  const [isUserLoggedIn, setIsUserLoggedIn] = useState(false);

  // Check if user is logged in on component mount
  useEffect(() => {
    const checkUserLoginStatus = () => {
      // Check sessionStorage (where login.js stores the user)
      const sessionUser = sessionStorage.getItem('currentUser');
      
      // Check localStorage for login flag
      const isLoggedInFlag = localStorage.getItem('isLoggedIn') === 'true';
      
      // Check localStorage for crowdsense_users
      const localUsers = JSON.parse(localStorage.getItem('crowdsense_users') || '[]');
      const hasRecentLogin = localUsers.some(user => {
        if (!user.lastLogin) return false;
        const loginTime = new Date(user.lastLogin).getTime();
        const timeSinceLogin = Date.now() - loginTime;
        return timeSinceLogin < 24 * 60 * 60 * 1000; // 24 hours
      });
      
      // User is considered logged in if any of these conditions are true
      const loggedIn = !!(sessionUser || isLoggedInFlag || hasRecentLogin);
      setIsUserLoggedIn(loggedIn);
    };
    
    checkUserLoginStatus();
  }, []);

  // Handle back button click
  const handleBackClick = () => {
    if (isUserLoggedIn) {
      // User is logged in, navigate to dashboard
      navigate("/dash");
    } else {
      // User is not logged in, navigate to login screen
      navigate("/login");
    }
  };

  // Send Firebase password reset email
  const handleSendPasswordResetEmail = async (email) => {
    try {
      setIsLoading(true);
      await sendPasswordResetEmail(auth, email);
      setIsLoading(false);
      return true;
    } catch (error) {
      setIsLoading(false);
      if (error.code === 'auth/user-not-found') {
        setMessage({ text: "No account found with this email address.", type: "error" });
      } else if (error.code === 'auth/invalid-email') {
        setMessage({ text: "Please enter a valid email address.", type: "error" });
      } else {
        setMessage({ text: error.message || "Failed to send reset email. Please try again.", type: "error" });
      }
      return false;
    }
  };

  // Handle email submission
  const handleSubmitEmail = async (e) => {
    e.preventDefault();
    
    if (!email || !email.includes("@") || !email.includes(".")) {
      setMessage({ text: "Please enter a valid email address", type: "error" });
      return;
    }
    
    const emailSent = await handleSendPasswordResetEmail(email);
    
    if (emailSent) {
      setMessage({ 
        text: `Password reset email sent to ${email}. Check your inbox for a link to reset your password.`, 
        type: "success" 
      });
      setStep(2); // Move to success step
    }
  };

  // Handle going back to login
  const handleBackToLogin = () => {
    if (isUserLoggedIn) {
      // Sign out the user
      signOut(auth).then(() => {
        sessionStorage.removeItem('currentUser');
        navigate("/login");
      });
    } else {
      navigate("/login");
    }
  };

  return (
    <div className="forgot-password-container">
      <div className="forgot-password-card">
        <button 
          className="back-button"
          onClick={handleBackClick}
        >
          ← Back to {isUserLoggedIn ? "Heatmap" : "Login"}
        </button>
        
        <h2>Reset Your Password</h2>
        
        {/* Show logged in status */}
        {isUserLoggedIn && (
          <div className="logged-in-notice">
            <span className="logged-in-badge">✓ Logged In</span>
            <p className="logged-in-text">You're resetting the password for your current account.</p>
          </div>
        )}
        
        {/* Progress Steps */}
        <div className="progress-steps">
          <div className={`step ${step >= 1 ? 'active' : ''}`}>
            <span className="step-number">1</span>
            <span className="step-label">Enter Email</span>
          </div>
          <div className={`step ${step >= 2 ? 'active' : ''}`}>
            <span className="step-number">2</span>
            <span className="step-label">Confirmation</span>
          </div>
        </div>

        {/* Message Display */}
        {message.text && (
          <div className={`message ${message.type}`}>
            {message.text}
          </div>
        )}

        {/* Step 1: Email Input */}
        {step === 1 && (
          <form onSubmit={handleSubmitEmail} className="forgot-form">
            <p className="instruction">
              Enter your email address and we'll send you a password reset link.
            </p>
            
            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <input
                type="email"
                id="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your Email"
                required
                disabled={isLoading}
              />
            </div>
            
            <button 
              type="submit" 
              className="submit-btn"
              disabled={isLoading}
            >
              {isLoading ? "Sending..." : "Send Reset Link"}
            </button>
          </form>
        )}

        {/* Step 2: Success Message */}
        {step === 2 && (
          <div className="success-message-container">
            <div className="success-icon">✅</div>
            <h3>Reset Email Sent!</h3>
            <p>We've sent a password reset link to <strong>{email}</strong></p>
            <p className="instructions">
              Follow the link in your email to create a new password. The link will expire in 1 hour.
            </p>
            <div className="tips">
              <h4>💡 Tips:</h4>
              <ul>
                <li>Check your spam/junk folder if you don't see the email</li>
                <li>The password reset link will expire in 1 hour</li>
                <li>You'll be logged out after resetting your password</li>
              </ul>
            </div>
            <div className="button-group">
              <button 
                type="button"
                className="submit-btn"
                onClick={() => navigate("/login")}
              >
                Back to Login
              </button>
              {isUserLoggedIn && (
                <button 
                  type="button"
                  className="secondary-btn"
                  onClick={() => navigate("/dash")}
                >
                  Return to Dashboard
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default ForgotPassword;