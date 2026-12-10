import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  Plus,
  MoreVertical,
  Pencil,
  Trash2,
  X,
  RefreshCw,
  ChevronDown,
  Check,
  ShieldCheck,
  Wrench,
} from "lucide-react";

import Page from "../../components/layout/Page";
import ConfirmationModal from "../../components/common/ConfirmationModal";

import "./Ambulances.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

// ==========================================
// API REQUEST
// ==========================================

async function apiRequest(token, endpoint, options = {}) {
  const { method = "GET", body } = options;

  const headers = {
    Accept: "application/json",

    Authorization: `Bearer ${token}`,
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(
    `${API_URL}${endpoint}`,

    {
      method,

      headers,

      body: body !== undefined ? JSON.stringify(body) : undefined,
    },
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Une erreur est survenue.");
  }

  return data;
}

// ==========================================
// AMBULANCE IDENTIFIER
// ==========================================

function formatAmbulanceId(id) {
  return `AMB-${String(id).padStart(3, "0")}`;
}

// ==========================================
// PARSE AMBULANCE REGISTRATION
// ==========================================

function parseMatricule(value) {
  const match = String(value ?? "")
    .trim()
    .match(/^(\d{1,5})[\s/-]*([A-Za-z\u0621-\u064A])[\s/-]*(\d{1,2})$/u);

  if (!match) {
    return {
      numero: "",
      serie: "",
      code: "",
    };
  }

  return {
    numero: match[1],
    serie: match[2],
    code: match[3],
  };
}

// ==========================================
// STATUS LABELS
// ==========================================

function getAvailabilityLabel(status) {
  return (
    {
      DISPONIBLE: "Disponible",

      NON_DISPONIBLE: "Non disponible",
    }[status] || "Inconnu"
  );
}

function getConnectionLabel(status) {
  return (
    {
      EN_LIGNE: "En ligne",

      HORS_LIGNE: "Hors ligne",
    }[status] || "Hors ligne"
  );
}

// ==========================================
// AVAILABILITY BADGE
// ==========================================

function AvailabilityBadge({ status }) {
  const statusClass = status === "DISPONIBLE" ? "available" : "unavailable";

  return (
    <span className={`ambulances-badge ambulances-badge--${statusClass}`}>
      <span className="ambulances-badge__dot" />

      {getAvailabilityLabel(status)}
    </span>
  );
}

// ==========================================
// CONNECTION BADGE
// ==========================================

function ConnectionBadge({ status }) {
  const isOnline = status === "EN_LIGNE";

  return (
    <span
      className={`ambulances-badge ambulances-badge--${
        isOnline ? "online" : "offline"
      }`}
    >
      <span className="ambulances-badge__dot" />

      {getConnectionLabel(status)}
    </span>
  );
}

// ==========================================
// CUSTOM AVAILABILITY PICKER
// ==========================================

function AvailabilityPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);

  const pickerRef = useRef(null);

  const options = [
    {
      value: "DISPONIBLE",

      label: "Disponible",

      description: "Le véhicule peut être utilisé.",

      Icon: ShieldCheck,

      className: "available",
    },

    {
      value: "NON_DISPONIBLE",

      label: "Non disponible",

      description: "Le véhicule est indisponible.",

      Icon: Wrench,

      className: "unavailable",
    },
  ];

  const selectedOption =
    options.find((option) => option.value === value) || options[0];

  // Close when clicking outside.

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

    document.addEventListener(
      "mousedown",

      handleOutsideClick,
    );

    document.addEventListener(
      "keydown",

      handleEscape,
    );

    return () => {
      document.removeEventListener(
        "mousedown",

        handleOutsideClick,
      );

      document.removeEventListener(
        "keydown",

        handleEscape,
      );
    };
  }, []);

  const SelectedIcon = selectedOption.Icon;

  return (
    <div
      className={`ambulances-picker ${open ? "ambulances-picker--open" : ""}`}
      ref={pickerRef}
    >
      {/* SELECTED VALUE */}

      <button
        type="button"
        className={`ambulances-picker__trigger ambulances-picker__trigger--${selectedOption.className}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="ambulances-picker__selected-icon">
          <SelectedIcon size={17} />
        </span>

        <span className="ambulances-picker__selected-content">
          <strong>{selectedOption.label}</strong>

          <small>{selectedOption.description}</small>
        </span>

        <ChevronDown size={17} className="ambulances-picker__chevron" />
      </button>

      {/* OPTIONS */}

      {open && (
        <div
          className="ambulances-picker__menu"
          role="listbox"
          aria-label="Disponibilité de l'ambulance"
        >
          {options.map((option) => {
            const OptionIcon = option.Icon;

            const selected = option.value === value;

            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={selected}
                className={`ambulances-picker__option ambulances-picker__option--${option.className} ${
                  selected ? "ambulances-picker__option--selected" : ""
                }`}
                onClick={() => {
                  onChange(option.value);

                  setOpen(false);
                }}
              >
                <span className="ambulances-picker__option-icon">
                  <OptionIcon size={17} />
                </span>

                <span className="ambulances-picker__option-content">
                  <strong>{option.label}</strong>

                  <small>{option.description}</small>
                </span>

                {selected && (
                  <Check size={17} className="ambulances-picker__check" />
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
// AMBULANCES PAGE
// ==========================================

function Ambulances({ token, searchText = "", socket = null }) {
  const [ambulances, setAmbulances] = useState([]);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [deletingId, setDeletingId] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);

  const [pageError, setPageError] = useState("");

  const [modalError, setModalError] = useState("");

  const [reloadKey, setReloadKey] = useState(0);

  const [openMenu, setOpenMenu] = useState(null);

  const [modalMode, setModalMode] = useState(null);

  const [editingId, setEditingId] = useState(null);

  const [matriculeNumero, setMatriculeNumero] = useState("");

  const [matriculeSerie, setMatriculeSerie] = useState("");

  const [matriculeCode, setMatriculeCode] = useState("");

  const [disponibilite, setDisponibilite] = useState("DISPONIBLE");

  const actionsAreaRef = useRef(null);

  const menuRef = useRef(null);

  const normalizedSearch = searchText.trim().toLowerCase();

  // ==========================================
  // LOAD AMBULANCES
  // ==========================================

  useEffect(() => {
    let active = true;

    async function loadAmbulances() {
      setLoading(true);

      setPageError("");

      try {
        if (!token) {
          throw new Error(
            "Votre session est invalide. Veuillez vous reconnecter.",
          );
        }

        const data = await apiRequest(
          token,

          "/ambulances",
        );

        if (active) {
          setAmbulances(data.ambulances || []);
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

    loadAmbulances();

    return () => {
      active = false;
    };
  }, [token, reloadKey]);

  // ==========================================
  // REAL-TIME CONNECTION STATUS
  // ==========================================

  useEffect(() => {
    if (!socket) return;

    function handleAmbulanceStatus(update) {
      const id_ambulance = Number(update?.id_ambulance);

      const statut_connexion = update?.statut_connexion;

      if (
        !Number.isSafeInteger(id_ambulance) ||
        id_ambulance <= 0 ||
        !["EN_LIGNE", "HORS_LIGNE"].includes(statut_connexion)
      ) {
        return;
      }

      setAmbulances((current) =>
        current.map((ambulance) =>
          ambulance.id_ambulance === id_ambulance
            ? {
                ...ambulance,
                statut_connexion,
              }
            : ambulance,
        ),
      );
    }

    socket.on("ambulance:status", handleAmbulanceStatus);

    return () => {
      socket.off("ambulance:status", handleAmbulanceStatus);
    };
  }, [socket]);

  // ==========================================
  // SEARCH
  // ==========================================

  const filteredAmbulances = ambulances.filter((ambulance) => {
    const values = [
      formatAmbulanceId(ambulance.id_ambulance),

      ambulance.matricule,

      getAvailabilityLabel(ambulance.disponibilite),

      getConnectionLabel(ambulance.statut_connexion),
    ];

    return values.some((value) =>
      String(value ?? "")
        .toLowerCase()

        .includes(normalizedSearch),
    );
  });

  // ==========================================
  // CLOSE MENU WHEN CLICKING OUTSIDE
  // ==========================================

  useEffect(() => {
    function handleOutsideClick(event) {
      const clickedInsideTable = actionsAreaRef.current?.contains(event.target);

      const clickedInsideMenu = menuRef.current?.contains(event.target);

      if (!clickedInsideTable && !clickedInsideMenu) {
        setOpenMenu(null);
      }
    }

    function closeMenu() {
      setOpenMenu(null);
    }

    document.addEventListener("mousedown", handleOutsideClick);

    // Close the menu when the page or table scrolls.
    document.addEventListener("scroll", closeMenu, true);
    window.addEventListener("resize", closeMenu);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("scroll", closeMenu, true);
      window.removeEventListener("resize", closeMenu);
    };
  }, []);

  // ==========================================
  // TOGGLE ROW MENU
  // ==========================================

  function handleToggleMenu(event, ambulanceId) {
    const buttonRect = event.currentTarget.getBoundingClientRect();

    const menuWidth = 145;
    const menuHeight = 90;
    const gap = 5;
    const padding = 8;

    const spaceBelow = window.innerHeight - buttonRect.bottom;

    const placement =
      spaceBelow >= menuHeight + gap + padding ? "below" : "above";

    const proposedTop =
      placement === "below"
        ? buttonRect.bottom + gap
        : buttonRect.top - menuHeight - gap;

    const maxTop = Math.max(padding, window.innerHeight - menuHeight - padding);

    const top = Math.min(Math.max(proposedTop, padding), maxTop);

    const maxLeft = Math.max(padding, window.innerWidth - menuWidth - padding);

    const left = Math.min(
      Math.max(buttonRect.right - menuWidth, padding),
      maxLeft,
    );

    setOpenMenu((current) =>
      current?.id === ambulanceId
        ? null
        : {
            id: ambulanceId,
            top,
            left,
          },
    );
  }

  // ==========================================
  // OPEN ADD MODAL
  // ==========================================

  function handleAdd() {
    setMatriculeNumero("");

    setMatriculeSerie("");

    setMatriculeCode("");

    setDisponibilite("DISPONIBLE");

    setEditingId(null);

    setOpenMenu(null);

    setModalError("");

    setModalMode("add");
  }

  // ==========================================
  // OPEN EDIT MODAL
  // ==========================================

  function handleEdit(ambulance) {
    const parts = parseMatricule(ambulance.matricule);

    setMatriculeNumero(parts.numero);

    setMatriculeSerie(parts.serie);

    setMatriculeCode(parts.code);

    setDisponibilite(ambulance.disponibilite);

    setEditingId(ambulance.id_ambulance);

    setOpenMenu(null);

    setModalError(
      parts.numero
        ? ""
        : "L'immatriculation existante n'a pas pu être séparée automatiquement. Vérifiez les trois champs.",
    );

    setModalMode("edit");
  }
  // ==========================================
  // SAVE AMBULANCE
  // ==========================================

  async function handleSubmit(event) {
    event.preventDefault();

    const numero = matriculeNumero.trim();

    const serie = matriculeSerie.trim();

    const code = matriculeCode.trim();

    // Validate registration number.

    if (!/^\d{1,5}$/.test(numero)) {
      setModalError("Le numéro doit contenir entre 1 et 5 chiffres.");

      return;
    }

    // Validate registration letter.

    if (!/^[A-Za-z\u0621-\u064A]$/u.test(serie)) {
      setModalError("La série doit contenir une seule lettre.");

      return;
    }

    // Validate province code.

    if (!/^\d{1,2}$/.test(code)) {
      setModalError("Le code province doit contenir 1 ou 2 chiffres.");

      return;
    }

    // Normalize and combine the three parts.

    const normalizedSerie = /^[A-Za-z]$/.test(serie)
      ? serie.toUpperCase()
      : serie;

    const normalizedMatricule = `${numero}-${normalizedSerie}-${code}`;

    setSaving(true);

    setModalError("");

    try {
      const isAdding = modalMode === "add";

      const data = await apiRequest(
        token,

        isAdding ? "/ambulances" : `/ambulances/${editingId}`,

        {
          method: isAdding ? "POST" : "PUT",

          body: {
            matricule: normalizedMatricule,

            disponibilite,
          },
        },
      );

      const savedAmbulance = data.ambulance;

      if (isAdding) {
        setAmbulances((current) => [savedAmbulance, ...current]);
      } else {
        setAmbulances((current) =>
          current.map((ambulance) =>
            ambulance.id_ambulance === editingId ? savedAmbulance : ambulance,
          ),
        );
      }

      setPageError("");

      handleCloseModal();
    } catch (error) {
      setModalError(error.message);
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // DELETE AMBULANCE
  // ==========================================

  async function handleDelete(ambulance) {
    if (!ambulance) return;

    setDeletingId(ambulance.id_ambulance);
    setPageError("");

    try {
      await apiRequest(token, `/ambulances/${ambulance.id_ambulance}`, {
        method: "DELETE",
      });

      setAmbulances((current) =>
        current.filter((item) => item.id_ambulance !== ambulance.id_ambulance),
      );

      setDeleteTarget(null);
    } catch (error) {
      setDeleteTarget(null);
      setPageError(error.message);
    } finally {
      setDeletingId(null);
    }
  }

  // ==========================================
  // CLOSE MODAL
  // ==========================================

  function handleCloseModal() {
    if (saving) return;

    setModalMode(null);

    setEditingId(null);

    setMatriculeNumero("");

    setMatriculeSerie("");

    setMatriculeCode("");

    setDisponibilite("DISPONIBLE");

    setModalError("");
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <Page
      title="Ambulances"
      description="Gérez les ambulances enregistrées dans votre flotte."
    >
      <div className="ambulances">
        {/* ERROR MESSAGE */}

        {pageError && (
          <div className="ambulances-error" role="alert">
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

        {/* AMBULANCES PANEL */}

        <section className="ambulances-panel">
          {/* PANEL HEADER */}

          <div className="ambulances-panel__header">
            <div className="ambulances-panel__information">
              <h2>Liste des ambulances</h2>

              <span>
                {loading
                  ? "Chargement..."
                  : normalizedSearch
                    ? `${filteredAmbulances.length} résultat(s)`
                    : `${ambulances.length} ambulance(s) enregistrée(s)`}
              </span>
            </div>

            <button
              type="button"
              className="ambulances-add-button"
              onClick={handleAdd}
              disabled={loading}
            >
              <Plus size={17} strokeWidth={2} />

              <span>Ajouter une ambulance</span>
            </button>
          </div>

          {/* TABLE */}

          <div className="ambulances-table-wrapper" ref={actionsAreaRef}>
            <table className="ambulances-table">
              <thead>
                <tr>
                  <th>Identifiant</th>

                  <th>Immatriculation</th>

                  <th>Disponibilité</th>

                  <th>Connexion</th>

                  <th
                    className="ambulances-table__actions-heading"
                    aria-label="Actions"
                  />
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="ambulances-table__empty">
                      Chargement des ambulances...
                    </td>
                  </tr>
                ) : filteredAmbulances.length > 0 ? (
                  filteredAmbulances.map((ambulance) => (
                    <tr key={ambulance.id_ambulance}>
                      <td>
                        <span className="ambulances-table__id">
                          {formatAmbulanceId(ambulance.id_ambulance)}
                        </span>
                      </td>

                      <td>
                        <span className="ambulances-table__registration">
                          {ambulance.matricule}
                        </span>
                      </td>

                      <td>
                        <AvailabilityBadge status={ambulance.disponibilite} />
                      </td>

                      <td>
                        <ConnectionBadge status={ambulance.statut_connexion} />
                      </td>

                      {/* ACTIONS */}

                      <td className="ambulances-table__actions">
                        <div
                          className={`ambulances-actions ${
                            openMenu?.id === ambulance.id_ambulance
                              ? "ambulances-actions--open"
                              : ""
                          }`}
                        >
                          <button
                            type="button"
                            className={`ambulances-actions__trigger ${
                              openMenu?.id === ambulance.id_ambulance
                                ? "ambulances-actions__trigger--active"
                                : ""
                            }`}
                            aria-label={`Actions pour ${formatAmbulanceId(ambulance.id_ambulance)}`}
                            aria-haspopup="menu"
                            aria-expanded={
                              openMenu?.id === ambulance.id_ambulance
                            }
                            onClick={(event) =>
                              handleToggleMenu(
                                event,

                                ambulance.id_ambulance,
                              )
                            }
                          >
                            <MoreVertical size={19} strokeWidth={2} />
                          </button>

                          {openMenu?.id === ambulance.id_ambulance &&
                            createPortal(
                              <div
                                ref={menuRef}
                                className="ambulances-actions__menu ambulances-actions__menu--portal"
                                role="menu"
                                style={{
                                  top: `${openMenu.top}px`,
                                  left: `${openMenu.left}px`,
                                }}
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => handleEdit(ambulance)}
                                >
                                  <Pencil size={15} />
                                  <span>Modifier</span>
                                </button>

                                <button
                                  type="button"
                                  role="menuitem"
                                  className="ambulances-actions__delete"
                                  disabled={
                                    deletingId === ambulance.id_ambulance
                                  }
                                  onClick={() => {
                                    setOpenMenu(null);
                                    setDeleteTarget(ambulance);
                                  }}
                                >
                                  <Trash2 size={15} />
                                  <span>Supprimer</span>
                                </button>
                              </div>,
                              document.body,
                            )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="ambulances-table__empty">
                      {normalizedSearch
                        ? "Aucune ambulance ne correspond à votre recherche."
                        : "Aucune ambulance enregistrée."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* ADD / EDIT MODAL */}

        {modalMode && (
          <div
            className="ambulances-modal-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                handleCloseModal();
              }
            }}
          >
            <section
              className="ambulances-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ambulances-modal-title"
            >
              {/* MODAL HEADER */}

              <div className="ambulances-modal__header">
                <div>
                  <h2 id="ambulances-modal-title">
                    {modalMode === "add"
                      ? "Ajouter une ambulance"
                      : "Modifier l'ambulance"}
                  </h2>

                  <p>
                    {modalMode === "add"
                      ? "Renseignez les informations du nouveau véhicule."
                      : `Modifiez les informations de ${formatAmbulanceId(editingId)}.`}
                  </p>
                </div>

                <button
                  type="button"
                  className="ambulances-modal__close"
                  onClick={handleCloseModal}
                  aria-label="Fermer"
                  disabled={saving}
                >
                  <X size={19} />
                </button>
              </div>

              {/* MODAL FORM */}

              <form className="ambulances-modal__form" onSubmit={handleSubmit}>
                {/* ID */}

                <div className="ambulances-modal__field">
                  <label>Identifiant de l'ambulance</label>

                  <div className="ambulances-modal__readonly">
                    {modalMode === "add"
                      ? "Attribué automatiquement"
                      : formatAmbulanceId(editingId)}
                  </div>

                  {modalMode === "add" && (
                    <span className="ambulances-modal__hint">
                      L'identifiant sera généré automatiquement.
                    </span>
                  )}
                </div>

                {/* MATRICULE */}

                {/* MATRICULE */}

                <div className="ambulances-modal__field">
                  <label>Immatriculation</label>

                  <div className="ambulances-registration-fields">
                    {/* REGISTRATION NUMBER */}

                    <div className="ambulances-registration-fields__item">
                      <label htmlFor="ambulance-matricule-number">Numéro</label>

                      <input
                        id="ambulance-matricule-number"
                        type="text"
                        inputMode="numeric"
                        value={matriculeNumero}
                        onChange={(event) =>
                          setMatriculeNumero(
                            event.target.value.replace(/\D/g, "").slice(0, 5),
                          )
                        }
                        placeholder="12345"
                        maxLength={5}
                        autoComplete="off"
                        autoFocus
                        required
                      />
                    </div>

                    {/* REGISTRATION LETTER */}

                    <div className="ambulances-registration-fields__item">
                      <label htmlFor="ambulance-matricule-letter">Série</label>

                      <input
                        id="ambulance-matricule-letter"
                        type="text"
                        value={matriculeSerie}
                        onChange={(event) => {
                          const value = event.target.value.slice(0, 1);

                          setMatriculeSerie(
                            /^[a-z]$/i.test(value)
                              ? value.toUpperCase()
                              : value,
                          );
                        }}
                        placeholder="D"
                        maxLength={1}
                        autoComplete="off"
                        required
                      />
                    </div>

                    {/* PROVINCE CODE */}

                    <div className="ambulances-registration-fields__item">
                      <label htmlFor="ambulance-matricule-code">Province</label>

                      <input
                        id="ambulance-matricule-code"
                        type="text"
                        inputMode="numeric"
                        value={matriculeCode}
                        onChange={(event) =>
                          setMatriculeCode(
                            event.target.value.replace(/\D/g, "").slice(0, 2),
                          )
                        }
                        placeholder="6"
                        maxLength={2}
                        autoComplete="off"
                        required
                      />
                    </div>
                  </div>

                  <span className="ambulances-modal__hint">
                    Saisissez les trois parties de l'immatriculation. La lettre
                    peut être saisie en alphabet latin ou arabe.
                  </span>
                </div>

                {/* AVAILABILITY PICKER */}

                <div className="ambulances-modal__field">
                  <label>Disponibilité du véhicule</label>

                  <AvailabilityPicker
                    value={disponibilite}
                    onChange={setDisponibilite}
                  />

                  <span className="ambulances-modal__hint">
                    La disponibilité est indépendante de la connexion de
                    l'ambulance.
                  </span>
                </div>

                {/* MODAL ERROR */}

                {modalError && (
                  <p className="ambulances-modal__error" role="alert">
                    {modalError}
                  </p>
                )}

                {/* MODAL ACTIONS */}

                <div className="ambulances-modal__actions">
                  <button
                    type="button"
                    className="ambulances-modal__cancel"
                    onClick={handleCloseModal}
                    disabled={saving}
                  >
                    Annuler
                  </button>

                  <button
                    type="submit"
                    className="ambulances-modal__submit"
                    disabled={saving}
                  >
                    {saving
                      ? "Enregistrement..."
                      : modalMode === "add"
                        ? "Ajouter l'ambulance"
                        : "Enregistrer"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        <ConfirmationModal
          open={Boolean(deleteTarget)}
          title="Supprimer cette ambulance ?"
          message={
            deleteTarget
              ? `Voulez-vous vraiment supprimer ${formatAmbulanceId(deleteTarget.id_ambulance)} (${deleteTarget.matricule}) ? Cette action est irréversible.`
              : ""
          }
          confirmLabel="Supprimer"
          loading={deletingId === deleteTarget?.id_ambulance}
          onConfirm={() => {
            if (deleteTarget) {
              handleDelete(deleteTarget);
            }
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </Page>
  );
}

export default Ambulances;
