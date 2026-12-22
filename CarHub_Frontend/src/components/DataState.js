import React from 'react';

// Shows "Loading…" or an error instead of the page while data is loading.
const DataState = ({ loading, error, children }) => {
  if (loading) return <div style={{ padding: '120px 20px', textAlign: 'center', color: '#888' }}>Loading…</div>;
  if (error) return <div style={{ padding: '120px 20px', textAlign: 'center', color: '#e63946' }}>{error}</div>;
  return children;
};

export default DataState;
