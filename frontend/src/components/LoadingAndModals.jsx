// Enhanced Loading and Modal Components
import React from 'react';

export const LoadingSpinner = ({ size = 'medium', fullScreen = false }) => {
  const sizeMap = { small: '24px', medium: '40px', large: '60px' };

  if (fullScreen) {
    return (
      <div style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.3)',
        backdropFilter: 'blur(2px)',
        zIndex: 9999
      }}>
        <div style={{
          width: sizeMap[size],
          height: sizeMap[size],
          border: '4px solid rgba(26, 95, 180, 0.2)',
          borderTopColor: '#1a5fb4',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite'
        }} />
      </div>
    );
  }

  return (
    <div style={{
      width: sizeMap[size],
      height: sizeMap[size],
      border: '4px solid rgba(26, 95, 180, 0.2)',
      borderTopColor: '#1a5fb4',
      borderRadius: '50%',
      animation: 'spin 1s linear infinite'
    }} />
  );
};

export const SkeletonLoader = ({ count = 1, type = 'card' }) => {
  const renderSkeleton = () => {
    if (type === 'card') {
      return (
        <div className="skeleton" style={{ borderRadius: '12px', height: '200px', marginBottom: '1rem' }} />
      );
    }
    if (type === 'text') {
      return (
        <>
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-text" />
          <div className="skeleton skeleton-text" style={{ width: '80%' }} />
        </>
      );
    }
    if (type === 'avatar') {
      return (
        <div style={{ display: 'flex', gap: '1rem' }}>
          <div className="skeleton skeleton-avatar" />
          <div style={{ flex: 1 }}>
            <div className="skeleton skeleton-title" />
            <div className="skeleton skeleton-text" />
          </div>
        </div>
      );
    }
  };

  return (
    <div>
      {Array(count).fill(0).map((_, i) => (
        <div key={i} style={{ marginBottom: '1.5rem' }}>
          {renderSkeleton()}
        </div>
      ))}
    </div>
  );
};

export const Modal = ({ isOpen, title, children, onClose, footer, size = 'medium' }) => {
  const sizeMap = {
    small: 'max-width: 400px',
    medium: 'max-width: 600px',
    large: 'max-width: 900px'
  };

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0, 0, 0, 0.4)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 5000,
      backdropFilter: 'blur(2px)',
      animation: 'fadeIn 0.2s ease'
    }}>
      <div style={{
        background: 'white',
        borderRadius: '12px',
        width: '90%',
        [sizeMap[size]]: true,
        maxHeight: '90vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 20px 60px rgba(0, 0, 0, 0.2)',
        animation: 'slideInDown 0.3s ease'
      }}>
        {/* Header */}
        <div style={{
          padding: '1.5rem',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: '#2c3e50' }}>
            {title}
          </h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '24px',
              cursor: 'pointer',
              color: '#999',
              padding: '4px 8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => e.target.style.color = '#1a5fb4'}
            onMouseLeave={(e) => e.target.style.color = '#999'}
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div style={{
          padding: '1.5rem',
          overflow: 'auto',
          flex: 1
        }}>
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div style={{
            padding: '1rem 1.5rem',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            gap: '1rem',
            justifyContent: 'flex-end'
          }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export const Drawer = ({ isOpen, title, children, onClose, position = 'right', width = '400px' }) => {
  const slideDir = position === 'right' ? 'slideInRight' : 'slideInLeft';

  if (!isOpen) return null;

  const style = {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0, 0, 0, 0.3)',
    zIndex: 5000,
    backdropFilter: 'blur(2px)',
    animation: 'fadeIn 0.2s ease'
  };

  const drawerStyle = {
    position: 'fixed',
    [position]: 0,
    top: 0,
    bottom: 0,
    width: width,
    background: 'white',
    boxShadow: position === 'right' ? '-4px 0 15px rgba(0, 0, 0, 0.1)' : '4px 0 15px rgba(0, 0, 0, 0.1)',
    display: 'flex',
    flexDirection: 'column',
    zIndex: 5001,
    animation: `${slideDir} 0.3s ease`
  };

  return (
    <>
      <div style={style} onClick={onClose} />
      <div style={drawerStyle}>
        {/* Header */}
        <div style={{
          padding: '1.5rem',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: '#2c3e50' }}>
            {title}
          </h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '24px',
              cursor: 'pointer',
              color: '#999',
              padding: '4px 8px'
            }}
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div style={{
          padding: '1.5rem',
          overflow: 'auto',
          flex: 1
        }}>
          {children}
        </div>
      </div>
    </>
  );
};
