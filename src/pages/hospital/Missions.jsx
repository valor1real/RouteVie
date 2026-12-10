import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  RefreshCw,
  MoreVertical,
  Eye,
  X,
  MapPin,
  FileText,
} from "lucide-react";

import Page from "../../components/layout/Page";

import "./Missions.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

// ==========================================
// API REQUEST
// ==========================================

async function apiRequest(token, endpoint) {
  const response = await fetch(`${API_URL}${endpoint}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Une erreur est survenue.");
  }

  return data;
}

// ==========================================
// FORMATTERS
// ==========================================

function formatMissionId(id) {
  return `MISSION-${String(id).padStart(3, "0")}`;
}

function formatDate(value) {
  if (!value) return "—";

  const [datePart, timePart] = String(value).split(" ");
  if (!datePart) return "—";

  const [year, month, day] = datePart.split("-");
  if (!year || !month || !day) return String(value);

  return `${day}/${month}/${year}${timePart ? ` · ${timePart.slice(0, 5)}` : ""}`;
}

function formatCoordinates(latitude, longitude) {
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined
  ) {
    return "Non renseignées";
  }

  const lat = Number(latitude);
  const lng = Number(longitude);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return "Non renseignées";
  }

  return `${lat.toFixed(7)}, ${lng.toFixed(7)}`;
}

// ==========================================
// STATUS
// ==========================================

function getStatusLabel(status) {
  return (
    {
      EN_COURS: "En cours",
      TERMINEE: "Terminée",
      ANNULEE: "Annulée",
    }[status] ||
    status ||
    "Inconnu"
  );
}

function MissionBadge({ status }) {
  const statusClass =
    {
      EN_COURS: "active",
      TERMINEE: "completed",
      ANNULEE: "cancelled",
    }[status] || "inactive";

  return (
    <span className={`missions-badge missions-badge--${statusClass}`}>
      <span className="missions-badge__dot" />
      {getStatusLabel(status)}
    </span>
  );
}

// ==========================================
// URGENCY
// ==========================================

function getUrgencyLabel(urgence) {
  return (
    {
      NORMALE: "Normale",
      CRITIQUE: "Critique",
    }[urgence] || "Non définie"
  );
}

function MissionUrgency({ urgence }) {
  const urgencyClass =
    {
      NORMALE: "normal",
      CRITIQUE: "critical",
    }[urgence] || "unknown";

  return (
    <span className={`missions-urgency missions-urgency--${urgencyClass}`}>
      {getUrgencyLabel(urgence)}
    </span>
  );
}

// ==========================================
// MISSION DETAILS MODAL
// ==========================================

function MissionDetail({ label, children }) {
  return (
    <div className="missions-detail">
      <span>{label}</span>
      <strong>{children ?? "—"}</strong>
    </div>
  );
}

function MissionDetailsModal({ mission, onClose }) {
  if (!mission) return null;

  const description =
    typeof mission.description_mission === "string"
      ? mission.description_mission.trim()
      : "";

  return createPortal(
    <div
      className="missions-modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="missions-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="missions-modal-title"
      >
        <div className="missions-modal__header">
          <div>
            <span className="missions-modal__eyebrow">
              DÉTAILS DE L'INTERVENTION
            </span>
            <h2 id="missions-modal-title">
              {formatMissionId(mission.id_mission)}
            </h2>
          </div>

          <button
            type="button"
            className="missions-modal__close"
            onClick={onClose}
            aria-label="Fermer les détails"
          >
            <X size={19} />
          </button>
        </div>

        <section className="missions-modal__section">
          <div className="missions-modal__section-heading">
            <h3>Informations générales</h3>
          </div>

          <div className="missions-modal__grid">
            <MissionDetail label="Ambulance">
              {mission.matricule || "—"}
            </MissionDetail>
            <MissionDetail label="Identifiant ambulance">
              {mission.id_ambulance
                ? `AMB-${mission.id_ambulance >= 100 ? mission.id_ambulance : mission.id_ambulance >= 10 ? "0" + mission.id_ambulance : "00" + mission.id_ambulance}`
                : "—"}
            </MissionDetail>
            <MissionDetail label="Identifiant hôpital">
              {mission.id_hopital
                ? `HOP-${mission.id_hopital > 100 ? mission.id_hopital : mission.id_hopital > 10 ? "0" + mission.id_hopital : "00" + mission.id_hopital}`
                : "—"}
            </MissionDetail>
            <MissionDetail label="Urgence">
              <MissionUrgency urgence={mission.urgence} />
            </MissionDetail>
            <MissionDetail label="État">
              <MissionBadge status={mission.statut_mission} />
            </MissionDetail>
            <MissionDetail label="Date de début">
              {formatDate(mission.date_debut)}
            </MissionDetail>
            <MissionDetail label="Date de fin">
              {formatDate(mission.date_fin)}
            </MissionDetail>
          </div>
        </section>

        <section className="missions-modal__section">
          <div className="missions-modal__section-heading">
            <MapPin size={17} strokeWidth={1.8} />
            <h3>Trajet de l'ambulance</h3>
          </div>

          <div className="missions-modal__grid">
            <MissionDetail label="Position de départ">
              {formatCoordinates(
                mission.latitude_depart,
                mission.longitude_depart,
              )}
            </MissionDetail>
            <MissionDetail label="Position d'arrivée">
              {formatCoordinates(mission.latitude_fin, mission.longitude_fin)}
            </MissionDetail>
          </div>
        </section>

        <section className="missions-modal__section missions-modal__report">
          <div className="missions-modal__section-heading">
            <FileText size={17} strokeWidth={1.8} />
            <h3>Compte rendu du chauffeur</h3>
          </div>

          {description ? (
            <p className="missions-modal__description">{description}</p>
          ) : (
            <p className="missions-modal__empty-description">
              Aucun commentaire renseigné pour cette mission.
            </p>
          )}
        </section>

        <div className="missions-modal__footer">
          <button
            type="button"
            onClick={onClose}
            className="missions-modal__button"
          >
            Fermer
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

// ==========================================
// MISSIONS PAGE
// ==========================================

function Missions({ token, searchText = "", socket = null }) {
  const [missions, setMissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [openMenu, setOpenMenu] = useState(null);
  const [detailMission, setDetailMission] = useState(null);

  const menuRef = useRef(null);
  const normalizedSearch = searchText.trim().toLowerCase();

  // ==========================================
  // LOAD MISSIONS
  // ==========================================

  useEffect(() => {
    let active = true;

    async function loadMissions() {
      setLoading(true);
      setPageError("");

      try {
        if (!token) {
          throw new Error(
            "Votre session est invalide. Veuillez vous reconnecter.",
          );
        }

        const data = await apiRequest(token, "/missions");
        if (active) setMissions(data.missions || []);
      } catch (error) {
        if (active) setPageError(error.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadMissions();

    return () => {
      active = false;
    };
  }, [token, reloadKey]);

  // ==========================================
  // REAL-TIME MISSION UPDATES
  // ==========================================

  useEffect(() => {
    if (!socket) return undefined;

    function handleMissionsChanged() {
      setReloadKey((current) => current + 1);
    }

    socket.on("missions:changed", handleMissionsChanged);
    return () => socket.off("missions:changed", handleMissionsChanged);
  }, [socket]);

  // ==========================================
  // THREE-DOT MENU POSITION + TOGGLE
  // ==========================================

  function handleToggleMenu(event, missionId) {
    event.stopPropagation();

    if (openMenu?.id === missionId) {
      setOpenMenu(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const menuWidth = 150;
    const menuHeight = 46;
    const gap = 5;

    const left = Math.max(
      8,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8),
    );

    const hasSpaceBelow =
      rect.bottom + gap + menuHeight <= window.innerHeight - 8;

    const top = hasSpaceBelow
      ? rect.bottom + gap
      : Math.max(8, rect.top - menuHeight - gap);

    setOpenMenu({ id: missionId, top, left });
  }

  // ==========================================
  // CLOSE MENU WHEN CLICKING OUTSIDE / ESCAPE
  // ==========================================

  useEffect(() => {
    if (!openMenu) return undefined;

    function handleOutsideClick(event) {
      const target = event.target;
      const clickedTrigger =
        target instanceof Element &&
        target.closest(".missions-actions__trigger");

      if (!menuRef.current?.contains(target) && !clickedTrigger) {
        setOpenMenu(null);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") setOpenMenu(null);
    }

    function handleScroll() {
      setOpenMenu(null);
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, true);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [openMenu]);

  function handleViewDetails(mission) {
    setOpenMenu(null);
    setDetailMission(mission);
  }

  function handleCloseDetails() {
    setDetailMission(null);
  }

  useEffect(() => {
    if (!detailMission) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") setDetailMission(null);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [detailMission]);

  // ==========================================
  // SEARCH
  // ==========================================

  const filteredMissions = missions.filter((mission) => {
    const values = [
      formatMissionId(mission.id_mission),
      mission.matricule,
      mission.urgence,
      getUrgencyLabel(mission.urgence),
      formatDate(mission.date_debut),
      formatDate(mission.date_fin),
      getStatusLabel(mission.statut_mission),
      mission.description_mission,
      mission.latitude_depart,
      mission.longitude_depart,
      mission.latitude_fin,
      mission.longitude_fin,
    ];

    return values.some((value) =>
      String(value ?? "")
        .toLowerCase()
        .includes(normalizedSearch),
    );
  });

  const activeCount = missions.filter(
    (mission) => mission.statut_mission === "EN_COURS",
  ).length;

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <Page
      title="Missions"
      description="Consultez les interventions d'urgence et leur historique."
    >
      <div className="missions">
        {pageError && (
          <div className="missions-error" role="alert">
            <span>{pageError}</span>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              <RefreshCw size={14} />
              Réessayer
            </button>
          </div>
        )}

        <section className="missions-panel">
          <div className="missions-panel__header">
            <div className="missions-panel__information">
              <h2>Historique des missions</h2>
              <span>
                {loading
                  ? "Chargement..."
                  : normalizedSearch
                    ? `${filteredMissions.length} résultat(s)`
                    : `${missions.length} mission(s) enregistrée(s) · ${activeCount} en cours`}
              </span>
            </div>

            <button
              type="button"
              className="missions-refresh-button"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={loading}
              aria-label="Actualiser les missions"
              title="Actualiser"
            >
              <RefreshCw
                size={16}
                className={loading ? "missions-refresh-button__loading" : ""}
              />
              <span>Actualiser</span>
            </button>
          </div>

          <div className="missions-table-wrapper">
            <table className="missions-table">
              <thead>
                <tr>
                  <th>Référence</th>
                  <th>Ambulance</th>
                  <th>Urgence</th>
                  <th>Date de début</th>
                  <th>Date de fin</th>
                  <th>État</th>
                  <th className="missions-table__actions-heading"></th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className="missions-table__empty">
                      Chargement des missions...
                    </td>
                  </tr>
                ) : filteredMissions.length > 0 ? (
                  filteredMissions.map((mission) => (
                    <tr key={mission.id_mission}>
                      <td>
                        <span className="missions-table__id">
                          {formatMissionId(mission.id_mission)}
                        </span>
                      </td>
                      <td>
                        <span className="missions-table__ambulance">
                          {mission.matricule || "—"}
                        </span>
                      </td>
                      <td>
                        <MissionUrgency urgence={mission.urgence} />
                      </td>
                      <td>
                        <span className="missions-table__date">
                          {formatDate(mission.date_debut)}
                        </span>
                      </td>
                      <td>
                        <span className="missions-table__date">
                          {formatDate(mission.date_fin)}
                        </span>
                      </td>
                      <td>
                        <MissionBadge status={mission.statut_mission} />
                      </td>

                      {/* THIS IS THE VISIBLE THREE-DOT BUTTON. */}
                      <td className="missions-table__actions">
                        <button
                          type="button"
                          className={`missions-actions__trigger ${
                            openMenu?.id === mission.id_mission
                              ? "missions-actions__trigger--active"
                              : ""
                          }`}
                          aria-label={`Actions pour ${formatMissionId(mission.id_mission)}`}
                          aria-haspopup="menu"
                          aria-expanded={openMenu?.id === mission.id_mission}
                          onClick={(event) =>
                            handleToggleMenu(event, mission.id_mission)
                          }
                        >
                          <MoreVertical size={20} strokeWidth={2.2} />
                        </button>

                        {openMenu?.id === mission.id_mission &&
                          createPortal(
                            <div
                              ref={menuRef}
                              className="missions-actions__menu missions-actions__menu--portal"
                              role="menu"
                              style={{
                                top: `${openMenu.top}px`,
                                left: `${openMenu.left}px`,
                              }}
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => handleViewDetails(mission)}
                              >
                                <Eye size={15} />
                                <span>Consulter</span>
                              </button>
                            </div>,
                            document.body,
                          )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="missions-table__empty">
                      {normalizedSearch
                        ? "Aucune mission ne correspond à votre recherche."
                        : "Aucune mission enregistrée."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <MissionDetailsModal
        mission={detailMission}
        onClose={handleCloseDetails}
      />
    </Page>
  );
}

export default Missions;
