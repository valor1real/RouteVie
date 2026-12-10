import { useEffect, useState } from "react";

import {
  Ambulance,
  CheckCircle2,
  Siren,
  WifiOff,
  ArrowRight,
} from "lucide-react";

import Page from "../../components/layout/Page";

import "./Dashboard.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

// ==========================================
// API HELPERS
// ==========================================

async function apiRequest(token, endpoint) {
  const response = await fetch(`${API_URL}${endpoint}`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Impossible de charger les données.");
  }

  return data;
}

// ==========================================
// FORMAT DATE
// ==========================================

function formatMissionDate(value) {
  if (!value) return "—";

  const normalized =
    typeof value === "string" ? value.replace(" ", "T") : value;

  const date = new Date(normalized);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

// ==========================================
// STATISTICS CARD
// ==========================================

function StatisticsCard({ item }) {
  const Icon = item.icon;

  return (
    <article className="dashboard-stat-card">
      <div className="dashboard-stat-card__information">
        <span className="dashboard-stat-card__value">
          {String(item.value).padStart(2, "0")}
        </span>

        <span className="dashboard-stat-card__label">{item.label}</span>

        <span className="dashboard-stat-card__description">
          {item.description}
        </span>
      </div>

      <div
        className={`dashboard-stat-card__icon dashboard-stat-card__icon--${item.color}`}
      >
        <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
      </div>
    </article>
  );
}

// ==========================================
// DASHBOARD
// ==========================================

function Dashboard({ onNavigate, token, socket }) {
  const [ambulances, setAmbulances] = useState([]);
  const [missions, setMissions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const [refreshKey, setRefreshKey] = useState(0);

  // ==========================================
  // LOAD DASHBOARD DATA
  // ==========================================

  useEffect(() => {
    let active = true;

    async function loadDashboardData(showLoading = false) {
      try {
        if (!token) {
          throw new Error(
            "Votre session est invalide. Veuillez vous reconnecter.",
          );
        }

        if (showLoading) {
          setLoading(true);
        }

        const [ambulancesData, missionsData] = await Promise.all([
          apiRequest(token, "/ambulances"),
          apiRequest(token, "/missions"),
        ]);

        // Validate the actual backend responses.

        if (!Array.isArray(ambulancesData.ambulances)) {
          throw new Error("Format de réponse invalide pour les ambulances.");
        }

        if (!Array.isArray(missionsData.missions)) {
          throw new Error("Format de réponse invalide pour les missions.");
        }

        const allAmbulances = ambulancesData.ambulances;
        const allMissions = missionsData.missions;

        // Keep only active missions.

        const activeMissions = allMissions.filter(
          (mission) =>
            String(mission.statut_mission || "")
              .trim()
              .toUpperCase() === "EN_COURS",
        );

        if (active) {
          setAmbulances(allAmbulances);
          setMissions(activeMissions);
          setLoaded(true);
          setError("");
        }
      } catch (error) {
        console.error("[Dashboard] Loading error:", error);

        if (active) {
          setError(error.message);
        }
      } finally {
        if (active && showLoading) {
          setLoading(false);
        }
      }
    }

    loadDashboardData(true);

    // Refresh when a mission changes.

    function handleMissionsChanged() {
      loadDashboardData();
    }

    // Refresh when an ambulance connection changes.

    function handleAmbulanceStatus() {
      loadDashboardData();
    }

    socket?.on("missions:changed", handleMissionsChanged);
    socket?.on("ambulance:status", handleAmbulanceStatus);

    return () => {
      active = false;

      socket?.off("missions:changed", handleMissionsChanged);
      socket?.off("ambulance:status", handleAmbulanceStatus);
    };
  }, [token, socket, refreshKey]);

  // ==========================================
  // CALCULATE STATISTICS
  // ==========================================

  const activeAmbulanceIds = new Set(
    missions
      .filter((mission) => mission.id_ambulance != null)
      .map((mission) => String(mission.id_ambulance)),
  );

  const totalAmbulances = ambulances.length;

  const availableAmbulances = ambulances.filter(
    (ambulance) =>
      String(ambulance.disponibilite || "")
        .trim()
        .toUpperCase() === "DISPONIBLE" &&
      !activeAmbulanceIds.has(String(ambulance.id_ambulance)),
  ).length;

  const activeMissionsCount = missions.length;

  const offlineAmbulances = ambulances.filter(
    (ambulance) =>
      String(ambulance.statut_connexion || "")
        .trim()
        .toUpperCase() === "HORS_LIGNE",
  ).length;

  const statistics = [
    {
      id: "total",
      label: "Total des ambulances",
      value: loaded ? totalAmbulances : "—",
      description: "Ambulances enregistrées",
      icon: Ambulance,
      color: "blue",
    },
    {
      id: "available",
      label: "Disponibles",
      value: loaded ? availableAmbulances : "—",
      description: "Sans intervention en cours",
      icon: CheckCircle2,
      color: "success",
    },
    {
      id: "missions",
      label: "En mission",
      value: loaded ? activeMissionsCount : "—",
      description: "Interventions en cours",
      icon: Siren,
      color: "warning",
    },
    {
      id: "offline",
      label: "Hors ligne",
      value: loaded ? offlineAmbulances : "—",
      description: "Connexion indisponible",
      icon: WifiOff,
      color: "secondary",
    },
  ];

  // ==========================================
  // AMBULANCE LOOKUP
  // ==========================================

  const ambulanceById = new Map(
    ambulances.map((ambulance) => [String(ambulance.id_ambulance), ambulance]),
  );

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <Page
      title="Tableau de bord"
      description="Suivez votre flotte d'ambulances et les interventions en cours."
    >
      <div className="dashboard">
        {/* =================================
                    ERROR MESSAGE
        ================================= */}

        {error && (
          <div className="dashboard-error" role="alert">
            <span>{error}</span>

            <button
              type="button"
              onClick={() => setRefreshKey((current) => current + 1)}
            >
              Réessayer
            </button>
          </div>
        )}

        {/* =================================
                    FLEET STATISTICS
        ================================= */}

        <section
          className="dashboard__statistics"
          aria-label="Statistiques de la flotte"
        >
          {statistics.map((item) => (
            <StatisticsCard key={item.id} item={item} />
          ))}
        </section>

        {/* =================================
                    ACTIVE MISSIONS
        ================================= */}

        <section className="dashboard-panel">
          <div className="dashboard-panel__header">
            <div className="dashboard-panel__heading">
              <h2>Missions en cours</h2>

              <p>Vue d'ensemble des interventions en cours.</p>
            </div>

            <button
              type="button"
              className="dashboard-view-all"
              onClick={() => onNavigate?.("missions")}
            >
              Voir tout
              <ArrowRight size={15} strokeWidth={2} />
            </button>
          </div>

          {/* LOADING */}

          {loading && !loaded && (
            <div className="dashboard-state">Chargement des données...</div>
          )}

          {/* MISSIONS TABLE */}

          {loaded && missions.length > 0 && (
            <div className="dashboard-table-wrapper">
              <table className="dashboard-table">
                <thead>
                  <tr>
                    <th>Mission</th>
                    <th>Ambulance</th>
                    <th>Urgence</th>
                    <th>Date de début</th>
                  </tr>
                </thead>

                <tbody>
                  {missions.map((mission) => {
                    const ambulance = ambulanceById.get(
                      String(mission.id_ambulance),
                    );

                    return (
                      <tr key={mission.id_mission}>
                        <td>
                          <span className="dashboard-table__mission-id">
                            MISSION-
                            {String(mission.id_mission).padStart(3, "0")}
                          </span>
                        </td>

                        <td>
                          <span className="dashboard-table__ambulance">
                            {mission.matricule ||
                              ambulance?.matricule ||
                              `AMB-${String(mission.id_ambulance).padStart(3, "0")}`}
                          </span>
                        </td>

                        <td>
                          <span className="dashboard-badge">
                            {mission.urgence != null
                              ? `${mission.urgence.toLowerCase()}`
                              : "—"}
                          </span>
                        </td>

                        <td>
                          <span className="dashboard-table__time">
                            {formatMissionDate(mission.date_debut)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* EMPTY STATE */}

          {loaded && missions.length === 0 && (
            <div className="dashboard-empty">
              <div className="dashboard-empty__content">
                <h3>Aucune intervention en cours</h3>

                <p>
                  Toutes les missions sont terminées. Votre flotte est prête à
                  prendre en charge de nouvelles interventions.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </Page>
  );
}

export default Dashboard;
