import React, { useState } from 'react';
import { Lock } from 'lucide-react';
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
    <div className="modal-overlay" style={{ zIndex: 99999, background: 'rgba(6, 10, 20, 0.86)' }}>
      <div className="modal-card" style={{ width: 320, textAlign: 'center' }}>
        <Lock size={28} color="#38bdf8" />
        <h3 style={{ margin: '10px 0 4px' }}>SpaceOS Locked</h3>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 0 }}>
          {pinHash ? 'Enter your SpaceOS PIN to resume.' : 'Tap Unlock to return to desktop.'}
        </p>
        {pinHash && (
          <input
            type="password"
            className="input"
            style={{ width: '100%', textAlign: 'center', marginBottom: 8 }}
            placeholder="PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && unlock()}
          />
        )}
        {error && <div style={{ color: '#fca5a5', fontSize: 12, marginBottom: 8 }}>{error}</div>}
        <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} onClick={unlock}>
          Unlock Desktop
        </button>
      </div>
    </div>
  );
};
