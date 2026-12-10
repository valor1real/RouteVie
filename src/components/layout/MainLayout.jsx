import { cloneElement, isValidElement, useState } from "react";

import Sidebar from "./Sidebar";
import SearchBar from "../common/SearchBar";

import "./MainLayout.css";

function MainLayout({ activePage, onNavigate, onLogout, children }) {
  const [searchText, setSearchText] = useState("");

  // ==========================================
  // SEARCH BAR VISIBILITY
  // ==========================================

  const showSearchBar = ["ambulances", "missions", "historique"].includes(
    activePage,
  );

  // ==========================================
  // SEARCH PLACEHOLDER
  // ==========================================

  const searchPlaceholder =
    activePage === "ambulances"
      ? "Rechercher une ambulance..."
      : activePage === "missions"
        ? "Rechercher une mission..."
        : "Rechercher dans l'historique...";

  // ==========================================
  // NAVIGATION
  // ==========================================

  function handleNavigate(page) {
    setSearchText("");
    onNavigate(page);
  }

  // ==========================================
  // PASS PROPS TO ACTIVE PAGE
  // ==========================================

  const pageContent = isValidElement(children)
    ? cloneElement(children, {
        searchText,
        onNavigate: handleNavigate,
      })
    : children;

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="main-layout">
      <Sidebar
        activePage={activePage}
        onNavigate={handleNavigate}
        onLogout={onLogout}
      />

      <div className="main-layout__workspace">
        {/* SHARED SEARCH BAR */}

        {showSearchBar && (
          <div className="main-layout__topbar">
            <SearchBar
              value={searchText}
              onSearchChange={setSearchText}
              placeholder={searchPlaceholder}
            />
          </div>
        )}

        {/* PAGE CONTAINER */}

        <main
          className={`main-layout__page-container ${
            activePage === "map" ? "main-layout__page-container--map" : ""
          }`}
        >
          {pageContent}
        </main>
      </div>
    </div>
  );
}

export default MainLayout;
