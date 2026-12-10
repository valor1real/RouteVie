import {
  LayoutDashboard,
  Siren,
  MapPinned,
  ClipboardList,
  Users,
  LogOut,
  Settings as SettingsIcon,
  History,
} from "lucide-react";

import BrandLogo from "../common/BrandLogo";

import NavItem from "./NavItem";
import "./Sidebar.css";

const navigationSections = [
  {
    title: "Hôpital",
    items: [
      {
        id: "dashboard",
        label: "Tableau de bord",
        icon: LayoutDashboard,
      },
      {
        id: "ambulances",
        label: "Ambulances",
        icon: Siren,
      },
      {
        id: "chauffeurs",
        label: "Chauffeurs",
        icon: Users,
      },
      {
        id: "map",
        label: "Carte en direct",
        icon: MapPinned,
      },
      {
        id: "missions",
        label: "Missions",
        icon: ClipboardList,
      },
      {
        id: "historique",
        label: "Historique des feux",
        icon: History,
      },
    ],
  },
  {
    title: "Compte",
    items: [
      {
        id: "settings",
        label: "Paramètres",
        icon: SettingsIcon,
      },
    ],
  },
];

function Sidebar({ activePage, onNavigate, onLogout }) {
  return (
    <aside className="sidebar">
      {/* BRAND HEADER */}
      <div className="sidebar__header">
        <div className="login-brand__icon">
          <BrandLogo className="login-brand__logo" size={24} />
        </div>

        <span className="sidebar__brand">RouteVie</span>
      </div>

      {/* NAVIGATION */}
      <nav className="sidebar__navigation">
        {navigationSections.map((section) => (
          <div className="sidebar__section" key={section.title}>
            <h2 className="sidebar__section-title">{section.title}</h2>

            <div className="sidebar__links">
              {section.items.map((item) => (
                <NavItem
                  key={item.id}
                  label={item.label}
                  icon={item.icon}
                  active={activePage === item.id}
                  onClick={() => onNavigate(item.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* LOGOUT */}
      <div className="sidebar__bottom">
        <button
          type="button"
          className="sidebar__logout-button"
          onClick={onLogout}
        >
          <span className="sidebar__logout-label">Déconnexion</span>

          <span className="sidebar__logout-icon-container">
            <LogOut className="sidebar__logout-icon" aria-hidden="true" />
          </span>
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;
