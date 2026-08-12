// Enhanced Form Input Component with Validation and Feedback
import React, { useState } from 'react';

export const FormInput = ({ 
  label, 
  type = 'text', 
  placeholder, 
  value, 
  onChange, 
  onBlur,
  error, 
  required, 
  icon,
  loading = false,
  ...props 
}) => {
  const [focused, setFocused] = useState(false);

  return (
    <div className="form-input-wrapper">
      {label && (
        <label className="form-label">
          {label} {required && <span className="required">*</span>}
        </label>
      )}
      <div className="input-container">
        {icon && <span className="input-icon">{icon}</span>}
        <input
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          onBlur={(e) => {
            setFocused(false);
            onBlur && onBlur(e);
          }}
          onFocus={() => setFocused(true)}
          className={`form-input ${error ? 'error' : ''} ${focused ? 'focused' : ''}`}
          disabled={loading}
          {...props}
        />
        {loading && <div className="input-loader"></div>}
      </div>
      {error && <span className="form-error">{error}</span>}
    </div>
  );
};

export const FormTextarea = ({ 
  label, 
  placeholder, 
  value, 
  onChange, 
  error, 
  required,
  rows = 4,
  ...props 
}) => {
  const [focused, setFocused] = useState(false);

  return (
    <div className="form-input-wrapper">
      {label && (
        <label className="form-label">
          {label} {required && <span className="required">*</span>}
        </label>
      )}
      <textarea
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        rows={rows}
        className={`form-textarea ${error ? 'error' : ''} ${focused ? 'focused' : ''}`}
        {...props}
      />
      {error && <span className="form-error">{error}</span>}
    </div>
  );
};

export const FormSelect = ({ 
  label, 
  options, 
  value, 
  onChange, 
  error, 
  required,
  icon,
  ...props 
}) => {
  return (
    <div className="form-input-wrapper">
      {label && (
        <label className="form-label">
          {label} {required && <span className="required">*</span>}
        </label>
      )}
      <div className="select-container">
        {icon && <span className="input-icon">{icon}</span>}
        <select
          value={value}
          onChange={onChange}
          className={`form-select ${error ? 'error' : ''}`}
          {...props}
        >
          <option value="">Select an option</option>
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      {error && <span className="form-error">{error}</span>}
    </div>
  );
};
