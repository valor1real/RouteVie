import { useEffect, useRef, useState } from "react";

import {
  RefreshCw,
  FileText,
  CalendarDays,
  X,
  ChevronDown,
  Check,
  Truck,
} from "lucide-react";

import Page from "../../components/layout/Page";

import "./Historique.css";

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
// IDENTIFIERS + DATE FORMAT
// ==========================================

function formatHistoryId(id) {
  return `HIST-${String(id).padStart(4, "0")}`;
}

function formatMissionId(id) {
  return `MISSION-${String(id).padStart(3, "0")}`;
}

function formatFeuId(id) {
  return `FEU-${String(id).padStart(3, "0")}`;
}

function formatAmbulanceId(id) {
  return `AMB-${String(id).padStart(3, "0")}`;
}

function formatDate(value) {
  if (!value) return "—";

  const [datePart, timePart] = String(value).split(" ");

  if (!datePart) return String(value);

  const [year, month, day] = datePart.split("-");

  if (!year || !month || !day) return String(value);

  return `${day}/${month}/${year}${
    timePart ? ` · ${timePart.slice(0, 5)}` : ""
  }`;
}

function formatDateOnly(value) {
  if (!value) return "—";

  const [year, month, day] = String(value).split("-");

  if (!year || !month || !day) return String(value);

  return `${day}/${month}/${year}`;
}

function getTodayLocalDate() {
  const now = new Date();

  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);

  return localDate.toISOString().slice(0, 10);
}

function formatCoordinates(latitude, longitude) {
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined
  ) {
    return "Non disponible";
  }

  const lat = Number(latitude);
  const lng = Number(longitude);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return "Non disponible";
  }

  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

// ==========================================
// MISSION LABELS
// ==========================================

function formatMissionStatus(value) {
  if (value === "EN_COURS") return "En cours";
  if (value === "TERMINEE") return "Terminée";

  return value || "Inconnu";
}

function formatUrgency(value) {
  if (value === "NORMALE") return "Normale";
  if (value === "CRITIQUE") return "Critique";

  return value || "Inconnue";
}

// ==========================================
// LED STATE
// ==========================================

const LED_STATES = {
  ROUGE: { label: "Rouge", className: "red" },
  ORANGE: { label: "Orange", className: "orange" },
  VERT: { label: "Vert", className: "green" },
};

function LedBadge({ value }) {
  const state = LED_STATES[value];

  if (!state) {
    return (
      <span className="historique-led-badge historique-led-badge--unknown">
        Inconnu
      </span>
    );
  }

  return (
    <span
      className={`historique-led-badge historique-led-badge--${state.className}`}
    >
      <span className="historique-led-badge__dot" />
      {state.label}
    </span>
  );
}

// ==========================================
// AMBULANCE PICKER
// Matches the AvailabilityPicker pattern
// ==========================================

function AmbulancePicker({ ambulances, value, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);

  const pickerRef = useRef(null);

  const selectedAmbulance = ambulances.find(
    (ambulance) => String(ambulance.id_ambulance) === String(value),
  );

  useEffect(() => {
    function handleOutsideClick(event) {
      if (pickerRef.current && !pickerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const isDisabled = disabled || ambulances.length === 0;

  return (
    <div
      className={`historique-ambulance-picker ${
        open ? "historique-ambulance-picker--open" : ""
      }`}
      ref={pickerRef}
    >
      <button
        type="button"
        className="historique-ambulance-picker__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={isDisabled}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="historique-ambulance-picker__icon">
          <Truck size={17} />
        </span>

        <span className="historique-ambulance-picker__content">
          <strong>
            {selectedAmbulance
              ? formatAmbulanceId(selectedAmbulance.id_ambulance)
              : "Aucune ambulance disponible"}
          </strong>

          <small>
            {selectedAmbulance?.matricule || "Aucune immatriculation"}
          </small>
        </span>

        <ChevronDown
          size={17}
          className="historique-ambulance-picker__chevron"
        />
      </button>

      {open && (
        <div
          className="historique-ambulance-picker__menu"
          role="listbox"
          aria-label="Sélectionner une ambulance"
        >
          {ambulances.map((ambulance) => {
            const selected = String(ambulance.id_ambulance) === String(value);

            return (
              <button
                key={ambulance.id_ambulance}
                type="button"
                role="option"
                aria-selected={selected}
                className={`historique-ambulance-picker__option ${
                  selected
                    ? "historique-ambulance-picker__option--selected"
                    : ""
                }`}
                onClick={() => {
                  onChange(String(ambulance.id_ambulance));
                  setOpen(false);
                }}
              >
                <span className="historique-ambulance-picker__option-icon">
                  <Truck size={17} />
                </span>

                <span className="historique-ambulance-picker__option-content">
                  <strong>{formatAmbulanceId(ambulance.id_ambulance)}</strong>

                  <small>{ambulance.matricule || "Sans immatriculation"}</small>
                </span>

                {selected && (
                  <Check
                    size={17}
                    className="historique-ambulance-picker__check"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ==========================================
// AMBULANCE JOURNAL MODAL
// ==========================================

function AmbulanceJournalModal({ token, onClose }) {
  const [ambulances, setAmbulances] = useState([]);
  const [ambulanceLoading, setAmbulanceLoading] = useState(true);

  const [selectedAmbulance, setSelectedAmbulance] = useState("");

  const [periodType, setPeriodType] = useState("today");

  const [specificDate, setSpecificDate] = useState(getTodayLocalDate);

  const [startDate, setStartDate] = useState(getTodayLocalDate);

  const [endDate, setEndDate] = useState(getTodayLocalDate);

  const [journal, setJournal] = useState(null);

  const [journalLoading, setJournalLoading] = useState(false);
  const [journalError, setJournalError] = useState("");

  // ========================================
  // LOAD HOSPITAL AMBULANCES
  // ========================================

  useEffect(() => {
    let active = true;

    async function loadAmbulances() {
      setAmbulanceLoading(true);
      setJournalError("");

      try {
        const data = await apiRequest(token, "/missions/journal/ambulances");

        if (!active) return;

        const list = data.ambulances || [];

        setAmbulances(list);

        if (list.length > 0) {
          setSelectedAmbulance(String(list[0].id_ambulance));
        }
      } catch (error) {
        if (active) {
          setJournalError(error.message);
        }
      } finally {
        if (active) {
          setAmbulanceLoading(false);
        }
      }
    }

    loadAmbulances();

    return () => {
      active = false;
    };
  }, [token]);

  // ========================================
  // CLOSE MODAL WITH ESCAPE
  // ========================================

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [onClose]);

  // ========================================
  // GENERATE JOURNAL
  // ========================================

  async function handleGenerateJournal() {
    if (journalLoading || ambulanceLoading) return;

    setJournalError("");
    setJournal(null);

    if (!selectedAmbulance) {
      setJournalError("Veuillez sélectionner une ambulance.");
      return;
    }

    let dateDebut;
    let dateFin;

    if (periodType === "today") {
      dateDebut = getTodayLocalDate();
      dateFin = dateDebut;
    } else if (periodType === "date") {
      dateDebut = specificDate;
      dateFin = specificDate;
    } else {
      dateDebut = startDate;
      dateFin = endDate;
    }

    if (!dateDebut || !dateFin) {
      setJournalError("Veuillez sélectionner les dates.");
      return;
    }

    if (dateDebut > dateFin) {
      setJournalError("La date de début doit précéder la date de fin.");
      return;
    }

    setJournalLoading(true);

    try {
      const endpoint =
        `/missions/journal/ambulance/${encodeURIComponent(selectedAmbulance)}` +
        `?date_debut=${encodeURIComponent(dateDebut)}` +
        `&date_fin=${encodeURIComponent(dateFin)}`;

      const data = await apiRequest(token, endpoint);

      if (!data.journal) {
        throw new Error("Le journal reçu est invalide.");
      }

      setJournal(data.journal);
    } catch (error) {
      setJournalError(error.message);
    } finally {
      setJournalLoading(false);
    }
  }

  // ========================================
  // RENDER MODAL
  // ========================================

  return (
    <div
      className="historique-journal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        className="historique-journal-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="historique-journal-title"
      >
        {/* FIXED MODAL HEADER */}

        <header className="historique-journal-modal__header">
          <div className="historique-journal-modal__heading">
            <div className="historique-journal-modal__icon">
              <FileText size={20} />
            </div>

            <div>
              <h2 id="historique-journal-title">Journal d'une ambulance</h2>

              <p>Consultez les activités et interventions d'un véhicule.</p>
            </div>
          </div>

          <button
            type="button"
            className="historique-journal-close"
            onClick={onClose}
            aria-label="Fermer"
            title="Fermer"
          >
            <X size={19} />
          </button>
        </header>

        {/* FIXED FILTERS */}

        <div className="historique-journal-filters">
          <div className="historique-journal-field">
            <label>Ambulance</label>

            <AmbulancePicker
              ambulances={ambulances}
              value={selectedAmbulance}
              onChange={(value) => {
                setSelectedAmbulance(value);
                setJournal(null);
                setJournalError("");
              }}
              disabled={ambulanceLoading}
            />
          </div>

          <div className="historique-journal-field">
            <label>Période du journal</label>

            <div className="historique-journal-periods">
              <button
                type="button"
                className={
                  periodType === "today"
                    ? "historique-journal-period historique-journal-period--active"
                    : "historique-journal-period"
                }
                onClick={() => {
                  setPeriodType("today");
                  setJournal(null);
                  setJournalError("");
                }}
                aria-pressed={periodType === "today"}
              >
                Aujourd'hui
              </button>

              <button
                type="button"
                className={
                  periodType === "date"
                    ? "historique-journal-period historique-journal-period--active"
                    : "historique-journal-period"
                }
                onClick={() => {
                  setPeriodType("date");
                  setJournal(null);
                  setJournalError("");
                }}
                aria-pressed={periodType === "date"}
              >
                Date précise
              </button>

              <button
                type="button"
                className={
                  periodType === "range"
                    ? "historique-journal-period historique-journal-period--active"
                    : "historique-journal-period"
                }
                onClick={() => {
                  setPeriodType("range");
                  setJournal(null);
                  setJournalError("");
                }}
                aria-pressed={periodType === "range"}
              >
                Intervalle
              </button>
            </div>
          </div>

          {periodType === "date" && (
            <div className="historique-journal-field">
              <label htmlFor="journal-specific-date">Date à consulter</label>

              <input
                id="journal-specific-date"
                type="date"
                value={specificDate}
                onChange={(event) => {
                  setSpecificDate(event.target.value);
                  setJournal(null);
                }}
              />
            </div>
          )}

          {periodType === "range" && (
            <div className="historique-journal-date-range">
              <div className="historique-journal-field">
                <label htmlFor="journal-start-date">Du</label>

                <input
                  id="journal-start-date"
                  type="date"
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    setJournal(null);
                  }}
                />
              </div>

              <div className="historique-journal-field">
                <label htmlFor="journal-end-date">Au</label>

                <input
                  id="journal-end-date"
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(event) => {
                    setEndDate(event.target.value);
                    setJournal(null);
                  }}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            className="historique-journal-generate"
            onClick={handleGenerateJournal}
            disabled={
              ambulanceLoading || journalLoading || ambulances.length === 0
            }
          >
            <CalendarDays size={16} />

            {journalLoading ? "Génération..." : "Générer le journal"}
          </button>

          {journalError && (
            <div className="historique-journal-error" role="alert">
              {journalError}
            </div>
          )}
        </div>

        {/* ONLY THIS AREA SCROLLS */}

        <div className="historique-journal-results">
          {journal ? (
            <>
              <div className="historique-journal-summary">
                <div>
                  <span>Véhicule</span>

                  <strong>
                    {formatAmbulanceId(journal.ambulance.id_ambulance)}
                  </strong>

                  <small>
                    {journal.ambulance.matricule || "Sans immatriculation"}
                  </small>
                </div>

                <div>
                  <span>Période</span>

                  <strong>{formatDateOnly(journal.periode.date_debut)}</strong>

                  <small>Au {formatDateOnly(journal.periode.date_fin)}</small>
                </div>

                <div>
                  <span>Missions</span>
                  <strong>{journal.total_missions}</strong>
                </div>

                <div>
                  <span>Passages aux feux</span>
                  <strong>{journal.total_passages}</strong>
                </div>
              </div>

              <div className="historique-journal-results__heading">
                <h3>Chronologie des missions</h3>

                <span>{journal.total_missions} mission(s)</span>
              </div>

              {journal.missions.length > 0 ? (
                <div className="historique-journal-missions">
                  {journal.missions.map((mission) => (
                    <article
                      className="historique-journal-mission"
                      key={mission.id_mission}
                    >
                      <header className="historique-journal-mission__header">
                        <div>
                          <strong>{formatMissionId(mission.id_mission)}</strong>

                          <span>Début : {formatDate(mission.date_debut)}</span>
                        </div>

                        <span
                          className={`historique-journal-status ${
                            mission.statut_mission === "EN_COURS"
                              ? "historique-journal-status--active"
                              : "historique-journal-status--completed"
                          }`}
                        >
                          {formatMissionStatus(mission.statut_mission)}
                        </span>
                      </header>

                      <div className="historique-journal-mission__information">
                        <div>
                          <span>Urgence</span>
                          <strong>{formatUrgency(mission.urgence)}</strong>
                        </div>

                        <div>
                          <span>Date de fin</span>
                          <strong>{formatDate(mission.date_fin)}</strong>
                        </div>

                        <div>
                          <span>Position de départ</span>
                          <strong>
                            {formatCoordinates(
                              mission.latitude_depart,
                              mission.longitude_depart,
                            )}
                          </strong>
                        </div>

                        <div>
                          <span>Position d'arrivée</span>
                          <strong>
                            {formatCoordinates(
                              mission.latitude_fin,
                              mission.longitude_fin,
                            )}
                          </strong>
                        </div>
                      </div>

                      {mission.description_mission && (
                        <div className="historique-journal-description">
                          <span>Compte rendu</span>
                          <p>{mission.description_mission}</p>
                        </div>
                      )}

                      <div className="historique-journal-passages">
                        <div className="historique-journal-passages__heading">
                          <h4>Passages aux feux</h4>

                          <span>{mission.passages.length} passage(s)</span>
                        </div>

                        {mission.passages.length > 0 ? (
                          <div className="historique-journal-passages__table-wrapper">
                            <table className="historique-journal-passages__table">
                              <thead>
                                <tr>
                                  <th>Référence</th>
                                  <th>Feu</th>
                                  <th>Carrefour</th>
                                  <th>Sens</th>
                                  <th>LED active</th>
                                  <th>Heure</th>
                                </tr>
                              </thead>

                              <tbody>
                                {mission.passages.map((passage) => (
                                  <tr key={passage.id_historique}>
                                    <td>
                                      {formatHistoryId(passage.id_historique)}
                                    </td>

                                    <td>{formatFeuId(passage.id_feu)}</td>

                                    <td>
                                      {passage.nom_carrefour || "Non affecté"}
                                    </td>

                                    <td>{passage.sens || "—"}</td>

                                    <td>
                                      <LedBadge value={passage.led_active} />
                                    </td>

                                    <td>{formatDate(passage.heure_passage)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="historique-journal-no-passages">
                            Aucun passage de feu enregistré pour cette mission
                            durant la période sélectionnée.
                          </p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="historique-journal-empty">
                  Aucune mission trouvée pour cette ambulance durant la période
                  sélectionnée.
                </div>
              )}
            </>
          ) : (
            <div className="historique-journal-placeholder">
              <FileText size={23} />

              <p>
                Sélectionnez une ambulance et une période, puis générez son
                journal.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

// ==========================================
// HISTORY PAGE
// ==========================================

function Historique({ token, searchText = "", socket = null }) {
  const [records, setRecords] = useState([]);

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  const [reloadKey, setReloadKey] = useState(0);
  const [journalOpen, setJournalOpen] = useState(false);

  // This is the SAME shared search value used by Ambulances.jsx.
  // Do not create another SearchBar inside this page.

  const normalizedSearch = searchText.trim().toLowerCase();

  // ========================================
  // LOAD HISTORY
  // ========================================

  useEffect(() => {
    let active = true;

    async function loadHistory() {
      setLoading(true);
      setPageError("");

      try {
        if (!token) {
          throw new Error(
            "Votre session est invalide. Veuillez vous reconnecter.",
          );
        }

        const data = await apiRequest(token, "/missions/historique");

        if (active) {
          setRecords(data.historique || []);
        }
      } catch (error) {
        if (active) {
          setPageError(error.message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadHistory();

    return () => {
      active = false;
    };
  }, [token, reloadKey]);

  // ========================================
  // REAL-TIME HISTORY UPDATES
  // ========================================

  useEffect(() => {
    if (!socket) return;

    function handleHistoryCreated() {
      setReloadKey((current) => current + 1);
    }

    socket.on("historique:created", handleHistoryCreated);

    return () => {
      socket.off("historique:created", handleHistoryCreated);
    };
  }, [socket]);

  // ========================================
  // SEARCH
  // Uses the shared application SearchBar
  // ========================================

  const filteredRecords = records.filter((record) => {
    const values = [
      formatHistoryId(record.id_historique),
      formatMissionId(record.id_mission),
      formatFeuId(record.id_feu),
      formatAmbulanceId(record.id_ambulance),
      record.matricule,
      record.nom_carrefour,
      record.sens,
      record.led_active,
      formatDate(record.heure_passage),
      record.latitude,
      record.longitude,
    ];

    return values.some((value) =>
      String(value ?? "")
        .toLowerCase()
        .includes(normalizedSearch),
    );
  });

  // ========================================
  // RENDER
  // ========================================

  return (
    <Page
      title="Historique des feux"
      description="Consultez les états des feux tricolores enregistrés pendant les missions."
    >
      <div className="historique">
        {pageError && (
          <div className="historique-error" role="alert">
            <span>{pageError}</span>

            <button
              type="button"
              onClick={() => setReloadKey((current) => current + 1)}
            >
              <RefreshCw size={14} />
              Réessayer
            </button>
          </div>
        )}

        <section className="historique-panel">
          {/* PANEL HEADER */}

          <div className="historique-panel__header">
            <div className="historique-panel__information">
              <h2>Passages enregistrés</h2>

              <span>
                {loading
                  ? "Chargement..."
                  : normalizedSearch
                    ? `${filteredRecords.length} résultat(s)`
                    : `${records.length} passage(s) enregistré(s)`}
              </span>
            </div>

            {/* ACTIONS */}

            <div className="historique-panel__actions">
              <button
                type="button"
                className="historique-journal-open-button"
                onClick={() => setJournalOpen(true)}
              >
                <FileText size={16} />
                <span>Journal d'une ambulance</span>
              </button>

              <button
                type="button"
                className="historique-refresh-button"
                onClick={() => setReloadKey((current) => current + 1)}
                disabled={loading}
                aria-label="Actualiser l'historique"
                title="Actualiser"
              >
                <RefreshCw
                  size={16}
                  className={
                    loading ? "historique-refresh-button__loading" : ""
                  }
                />

                <span>Actualiser</span>
              </button>
            </div>
          </div>

          {/* HISTORY TABLE */}

          <div className="historique-table-wrapper">
            <table className="historique-table">
              <thead>
                <tr>
                  <th>Référence</th>
                  <th>Mission</th>
                  <th>Ambulance</th>
                  <th>Feu tricolore</th>
                  <th>Carrefour</th>
                  <th>LED active</th>
                  <th>Heure de passage</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className="historique-table__empty">
                      Chargement de l'historique...
                    </td>
                  </tr>
                ) : filteredRecords.length > 0 ? (
                  filteredRecords.map((record) => (
                    <tr key={record.id_historique}>
                      <td>
                        <span className="historique-table__id">
                          {formatHistoryId(record.id_historique)}
                        </span>
                      </td>

                      <td>
                        <span className="historique-table__mission">
                          {formatMissionId(record.id_mission)}
                        </span>
                      </td>

                      <td>
                        <span className="historique-table__secondary">
                          {record.matricule || "—"}
                        </span>
                      </td>

                      <td>
                        <div className="historique-table__feu">
                          <strong>{formatFeuId(record.id_feu)}</strong>
                          <span>{record.sens || "Sens inconnu"}</span>
                        </div>
                      </td>

                      <td>
                        <span className="historique-table__secondary">
                          {record.nom_carrefour || "Non affecté"}
                        </span>
                      </td>

                      <td>
                        <LedBadge value={record.led_active} />
                      </td>

                      <td>
                        <span className="historique-table__date">
                          {formatDate(record.heure_passage)}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="historique-table__empty">
                      {normalizedSearch
                        ? "Aucun passage ne correspond à votre recherche."
                        : "Aucun passage de feu n'a encore été enregistré."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {journalOpen && (
        <AmbulanceJournalModal
          token={token}
          onClose={() => setJournalOpen(false)}
        />
      )}
    </Page>
  );
}

export default Historique;
