import "./NavItem.css";

function NavItem({ label, icon: Icon, active, onClick }) {
  return (
    <button
      type="button"
      className={`nav-item ${active ? "nav-item--active" : ""}`}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
    >
      {/* ICON */}
      <span className="nav-item__icon-container">
        <Icon className="nav-item__icon" aria-hidden="true" />
      </span>

      {/* LABEL */}
      <span className="nav-item__label">{label}</span>
    </button>
  );
}

export default NavItem;
