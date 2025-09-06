import React from 'react';

function Header({ onSearchChange, onSyncClick, searchRef }){
  return (
    <div className="header">
      <span className="badge">POS Lite</span>
      <input ref={searchRef} type="search" placeholder="Search products ( / )" onChange={e => onSearchChange(e.target.value)} />
      <button className="btn" onClick={onSyncClick}>Sync</button>
      <span className="badge" title="Keyboard">Shortcuts:&nbsp;<span className="kbd">/</span>&nbsp;<span className="kbd">C</span>&nbsp;<span className="kbd">Ctrl+Enter</span></span>
    </div>
  );
}
export default Header;
