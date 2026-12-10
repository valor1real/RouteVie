import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Plus, MoreVertical, Pencil, Trash2, X, RefreshCw } from "lucide-react";

import Page from "../../components/layout/Page";
import ConfirmationModal from "../../components/common/ConfirmationModal";

import "./Chauffeurs.css";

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

  const response = await fetch(`${API_URL}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Une erreur est survenue.");
  }

  return data;
}

// ==========================================
// CHAUFFEUR IDENTIFIER
// ==========================================

function formatChauffeurId(id) {
  return `CHAU-${String(id).padStart(3, "0")}`;
}

// ==========================================
// CHAUFFEURS PAGE
// ==========================================

function Chauffeurs({ token, searchText = "" }) {
  const [chauffeurs, setChauffeurs] = useState([]);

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

  const [nom, setNom] = useState("");
  const [prenom, setPrenom] = useState("");
  const [cin, setCin] = useState("");
  const [telephone, setTelephone] = useState("");

  const actionsAreaRef = useRef(null);

  const menuRef = useRef(null);

  const normalizedSearch = searchText.trim().toLowerCase();

  // ==========================================
  // LOAD CHAUFFEURS
  // ==========================================

  useEffect(() => {
    let active = true;

    async function loadChauffeurs() {
      setLoading(true);
      setPageError("");

      try {
        if (!token) {
          throw new Error(
            "Votre session est invalide. Veuillez vous reconnecter.",
          );
        }

        const data = await apiRequest(token, "/chauffeurs");

        if (active) {
          setChauffeurs(data.chauffeurs || []);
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

    loadChauffeurs();

    return () => {
      active = false;
    };
  }, [token, reloadKey]);

  // ==========================================
  // SEARCH
  // ==========================================

  const filteredChauffeurs = chauffeurs.filter((chauffeur) => {
    const fullName = `${chauffeur.prenom ?? ""} ${chauffeur.nom ?? ""}`;

    const values = [
      formatChauffeurId(chauffeur.id_chauffeur),
      chauffeur.nom,
      chauffeur.prenom,
      fullName,
      chauffeur.cin,
      chauffeur.telephone,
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

  function handleToggleMenu(event, chauffeurId) {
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
      current?.id === chauffeurId
        ? null
        : {
            id: chauffeurId,
            top,
            left,
          },
    );
  }

  // ==========================================
  // RESET FORM
  // ==========================================

  function resetForm() {
    setNom("");
    setPrenom("");
    setCin("");
    setTelephone("");
  }

  // ==========================================
  // OPEN ADD MODAL
  // ==========================================

  function handleAdd() {
    resetForm();

    setEditingId(null);
    setOpenMenu(null);
    setModalError("");
    setModalMode("add");
  }

  // ==========================================
  // OPEN EDIT MODAL
  // ==========================================

  function handleEdit(chauffeur) {
    setNom(chauffeur.nom || "");
    setPrenom(chauffeur.prenom || "");
    setCin(chauffeur.cin || "");
    setTelephone(chauffeur.telephone || "");

    setEditingId(chauffeur.id_chauffeur);
    setOpenMenu(null);
    setModalError("");
    setModalMode("edit");
  }

  // ==========================================
  // SAVE CHAUFFEUR
  // ==========================================

  async function handleSubmit(event) {
    event.preventDefault();

    const normalizedNom = nom.trim();
    const normalizedPrenom = prenom.trim();
    const normalizedCin = cin.trim().toUpperCase();
    const normalizedTelephone = telephone.trim();

    if (!normalizedNom || !normalizedPrenom) {
      setModalError("Veuillez renseigner le nom et le prénom.");
      return;
    }

    if (!normalizedCin) {
      setModalError("Veuillez saisir le numéro de CIN.");
      return;
    }

    if (!normalizedTelephone) {
      setModalError("Veuillez saisir le numéro de téléphone.");
      return;
    }

    setSaving(true);
    setModalError("");

    try {
      const isAdding = modalMode === "add";

      const body = {
        nom: normalizedNom,
        prenom: normalizedPrenom,
        cin: normalizedCin,
        telephone: normalizedTelephone,
      };

      const data = await apiRequest(
        token,
        isAdding ? "/chauffeurs" : `/chauffeurs/${editingId}`,
        {
          method: isAdding ? "POST" : "PUT",
          body,
        },
      );

      const savedChauffeur = data.chauffeur;

      if (!savedChauffeur) {
        throw new Error(
          "Le serveur n'a pas retourné les données du chauffeur.",
        );
      }

      if (isAdding) {
        setChauffeurs((current) => [savedChauffeur, ...current]);
      } else {
        setChauffeurs((current) =>
          current.map((chauffeur) =>
            String(chauffeur.id_chauffeur) === String(editingId)
              ? savedChauffeur
              : chauffeur,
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
  // DELETE CHAUFFEUR
  // ==========================================

  async function handleDelete(chauffeur) {
    if (!chauffeur) return;

    setDeletingId(chauffeur.id_chauffeur);
    setPageError("");

    try {
      await apiRequest(token, `/chauffeurs/${chauffeur.id_chauffeur}`, {
        method: "DELETE",
      });

      setChauffeurs((current) =>
        current.filter(
          (item) =>
            String(item.id_chauffeur) !== String(chauffeur.id_chauffeur),
        ),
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
    resetForm();
    setModalError("");
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <Page
      title="Chauffeurs"
      description="Gérez les chauffeurs enregistrés dans votre établissement."
    >
      <div className="chauffeurs">
        {/* ERROR MESSAGE */}

        {pageError && (
          <div className="chauffeurs-error" role="alert">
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

        {/* CHAUFFEURS PANEL */}

        <section className="chauffeurs-panel">
          {/* PANEL HEADER */}

          <div className="chauffeurs-panel__header">
            <div className="chauffeurs-panel__information">
              <h2>Liste des chauffeurs</h2>

              <span>
                {loading
                  ? "Chargement..."
                  : normalizedSearch
                    ? `${filteredChauffeurs.length} résultat(s)`
                    : `${chauffeurs.length} chauffeur(s) enregistré(s)`}
              </span>
            </div>

            <button
              type="button"
              className="chauffeurs-add-button"
              onClick={handleAdd}
              disabled={loading}
            >
              <Plus size={17} strokeWidth={2} />
              <span>Ajouter un chauffeur</span>
            </button>
          </div>

          {/* TABLE */}

          <div className="chauffeurs-table-wrapper" ref={actionsAreaRef}>
            <table className="chauffeurs-table">
              <thead>
                <tr>
                  <th>Identifiant</th>
                  <th>Chauffeur</th>
                  <th>CIN</th>
                  <th>Téléphone</th>
                  <th
                    className="chauffeurs-table__actions-heading"
                    aria-label="Actions"
                  />
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="chauffeurs-table__empty">
                      Chargement des chauffeurs...
                    </td>
                  </tr>
                ) : filteredChauffeurs.length > 0 ? (
                  filteredChauffeurs.map((chauffeur) => (
                    <tr key={chauffeur.id_chauffeur}>
                      <td>
                        <span className="chauffeurs-table__id">
                          {formatChauffeurId(chauffeur.id_chauffeur)}
                        </span>
                      </td>

                      <td>
                        <span className="chauffeurs-table__name">
                          {chauffeur.prenom} {chauffeur.nom}
                        </span>
                      </td>

                      <td>
                        <span className="chauffeurs-table__cin">
                          {chauffeur.cin}
                        </span>
                      </td>

                      <td>
                        <span className="chauffeurs-table__telephone">
                          {chauffeur.telephone || "—"}
                        </span>
                      </td>

                      {/* ACTIONS */}

                      <td className="chauffeurs-table__actions">
                        <div
                          className={`chauffeurs-actions ${
                            openMenu?.id === chauffeur.id_chauffeur
                              ? "chauffeurs-actions--open"
                              : ""
                          }`}
                        >
                          <button
                            type="button"
                            className={`chauffeurs-actions__trigger ${
                              openMenu?.id === chauffeur.id_chauffeur
                                ? "chauffeurs-actions__trigger--active"
                                : ""
                            }`}
                            aria-label={`Actions pour ${formatChauffeurId(chauffeur.id_chauffeur)}`}
                            aria-haspopup="menu"
                            aria-expanded={
                              openMenu?.id === chauffeur.id_chauffeur
                            }
                            onClick={(event) =>
                              handleToggleMenu(event, chauffeur.id_chauffeur)
                            }
                          >
                            <MoreVertical size={19} strokeWidth={2} />
                          </button>

                          {openMenu?.id === chauffeur.id_chauffeur &&
                            createPortal(
                              <div
                                ref={menuRef}
                                className="chauffeurs-actions__menu chauffeurs-actions__menu--portal"
                                role="menu"
                                style={{
                                  top: `${openMenu.top}px`,
                                  left: `${openMenu.left}px`,
                                }}
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => handleEdit(chauffeur)}
                                >
                                  <Pencil size={15} />
                                  <span>Modifier</span>
                                </button>

                                <button
                                  type="button"
                                  role="menuitem"
                                  className="chauffeurs-actions__delete"
                                  disabled={
                                    deletingId === chauffeur.id_chauffeur
                                  }
                                  onClick={() => {
                                    setOpenMenu(null);
                                    setDeleteTarget(chauffeur);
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
                    <td colSpan={5} className="chauffeurs-table__empty">
                      {normalizedSearch
                        ? "Aucun chauffeur ne correspond à votre recherche."
                        : "Aucun chauffeur enregistré."}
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
            className="chauffeurs-modal-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                handleCloseModal();
              }
            }}
          >
            <section
              className="chauffeurs-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="chauffeurs-modal-title"
            >
              {/* MODAL HEADER */}

              <div className="chauffeurs-modal__header">
                <div>
                  <h2 id="chauffeurs-modal-title">
                    {modalMode === "add"
                      ? "Ajouter un chauffeur"
                      : "Modifier le chauffeur"}
                  </h2>

                  <p>
                    {modalMode === "add"
                      ? "Renseignez les informations du nouveau chauffeur."
                      : `Modifiez les informations de ${formatChauffeurId(editingId)}.`}
                  </p>
                </div>

                <button
                  type="button"
                  className="chauffeurs-modal__close"
                  onClick={handleCloseModal}
                  aria-label="Fermer"
                  disabled={saving}
                >
                  <X size={19} />
                </button>
              </div>

              {/* MODAL FORM */}

              <form className="chauffeurs-modal__form" onSubmit={handleSubmit}>
                {/* ID */}

                <div className="chauffeurs-modal__field">
                  <label>Identifiant du chauffeur</label>

                  <div className="chauffeurs-modal__readonly">
                    {modalMode === "add"
                      ? "Attribué automatiquement"
                      : formatChauffeurId(editingId)}
                  </div>

                  {modalMode === "add" && (
                    <span className="chauffeurs-modal__hint">
                      L'identifiant sera généré automatiquement.
                    </span>
                  )}
                </div>

                {/* NAME */}

                <div className="chauffeurs-modal__row">
                  <div className="chauffeurs-modal__field">
                    <label htmlFor="chauffeur-prenom">Prénom</label>

                    <input
                      id="chauffeur-prenom"
                      type="text"
                      value={prenom}
                      onChange={(event) => setPrenom(event.target.value)}
                      placeholder="Prénom"
                      maxLength={100}
                      autoComplete="given-name"
                      autoFocus
                      required
                    />
                  </div>

                  <div className="chauffeurs-modal__field">
                    <label htmlFor="chauffeur-nom">Nom</label>

                    <input
                      id="chauffeur-nom"
                      type="text"
                      value={nom}
                      onChange={(event) => setNom(event.target.value)}
                      placeholder="Nom"
                      maxLength={100}
                      autoComplete="family-name"
                      required
                    />
                  </div>
                </div>

                {/* CIN */}

                <div className="chauffeurs-modal__field">
                  <label htmlFor="chauffeur-cin">Numéro de CIN</label>

                  <input
                    id="chauffeur-cin"
                    type="text"
                    value={cin}
                    onChange={(event) =>
                      setCin(event.target.value.toUpperCase())
                    }
                    placeholder="Ex. : AB123456"
                    maxLength={20}
                    autoComplete="off"
                    required
                  />
                </div>

                {/* PHONE */}

                <div className="chauffeurs-modal__field">
                  <label htmlFor="chauffeur-telephone">Téléphone</label>

                  <input
                    id="chauffeur-telephone"
                    type="tel"
                    value={telephone}
                    onChange={(event) => setTelephone(event.target.value)}
                    placeholder="Ex. : 06 12 34 56 78"
                    maxLength={20}
                    autoComplete="tel"
                    required
                  />
                </div>

                {/* MODAL ERROR */}

                {modalError && (
                  <p className="chauffeurs-modal__error" role="alert">
                    {modalError}
                  </p>
                )}

                {/* MODAL ACTIONS */}

                <div className="chauffeurs-modal__actions">
                  <button
                    type="button"
                    className="chauffeurs-modal__cancel"
                    onClick={handleCloseModal}
                    disabled={saving}
                  >
                    Annuler
                  </button>

                  <button
                    type="submit"
                    className="chauffeurs-modal__submit"
                    disabled={saving}
                  >
                    {saving
                      ? "Enregistrement..."
                      : modalMode === "add"
                        ? "Ajouter le chauffeur"
                        : "Enregistrer"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        <ConfirmationModal
          open={Boolean(deleteTarget)}
          title="Supprimer ce chauffeur ?"
          message={
            deleteTarget
              ? `Voulez-vous vraiment supprimer ${formatChauffeurId(deleteTarget.id_chauffeur)} (${deleteTarget.prenom} ${deleteTarget.nom}) ? Cette action est irréversible.`
              : ""
          }
          confirmLabel="Supprimer"
          loading={deletingId === deleteTarget?.id_chauffeur}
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

export default Chauffeurs;
