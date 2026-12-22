import React from 'react';
import { Search } from 'lucide-react';

/** The search box used above every list. "/" focuses it. */
const SearchInput = ({ value, onChange, placeholder, label = placeholder }) => (
  <div className="search-input">
    <Search size={15} aria-hidden="true" />
    <input
      type="search"
      className="field"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={label}
    />
  </div>
);

export default SearchInput;
