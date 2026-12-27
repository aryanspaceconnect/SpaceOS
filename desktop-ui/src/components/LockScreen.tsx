import React, { useState } from 'react';
import { useOsStore, verifyPin } from '../state/osStore';

export const LockScreen: React.FC = () => {
  const { locked, setLocked, pinHash } = useOsStore();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!locked) return null;

  const unlock = () => {
    if (verifyPin(pin, pinHash)) {
      setLocked(false);
      setPin('');
      setError(null);
    } else {
      setError('Incorrect PIN');
    }
  };

  return (
    <div className="modal-overlay" style={{ zIndex: 99999, background: 'rgba(6, 7, 10, 0.84)' }}>
      <div className="modal-card" style={{ width: 320, textAlign: 'center', padding: 26 }}>
        <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.03em', marginBottom: 6 }}>
          SpaceOS
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 16 }}>
          {pinHash ? 'Enter your PIN to unlock.' : 'Locked. Tap Unlock to resume.'}
        </div>
        {pinHash && (
          <input
            type="password"
            className="input"
            style={{ width: '100%', textAlign: 'center', marginBottom: 10 }}
            placeholder="PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && unlock()}
          />
        )}
        {error && <div style={{ color: 'var(--danger)', fontSize: 12, marginBottom: 8 }}>{error}</div>}
        <button className="btn btn-primary" style={{ width: '100%' }} onClick={unlock}>
          Unlock
        </button>
      </div>
    </div>
  );
};
