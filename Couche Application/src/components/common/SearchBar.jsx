import { Search } from "lucide-react";

import "./SearchBar.css";

function SearchBar({
  value = "",
  onSearchChange,
  placeholder = "Rechercher...",
}) {
  function handleSearchChange(event) {
    onSearchChange?.(event.target.value);
  }

  return (
    <header className="search-bar">
      <span className="search-bar__icon-container">
        <Search className="search-bar__icon" aria-hidden="true" />
      </span>

      <input
        type="text"
        className="search-bar__input"
        value={value}
        onChange={handleSearchChange}
        placeholder={placeholder}
        aria-label="Rechercher"
      />
    </header>
  );
}

export default SearchBar;
