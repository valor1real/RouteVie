import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Plus,
  X,
  SearchX,
  TrafficCone,
  Clock3,
  MapPin,
  Layers,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import { createPortal } from "react-dom";

import BrandLogo from "../../components/common/BrandLogo";
import SearchBar from "../../components/common/SearchBar";
import ConfirmationModal from "../../components/common/ConfirmationModal";

import "./CarrefourManagement.css";

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3000/api"
).replace(/\/$/, "");

const EMPTY_FEU_FORM = {
  sens: "NORD",
  latitude: "",
  longitude: "",

  latmin_zone_300m: "",
  latmax_zone_300m: "",
  longmin_zone_300m: "",
  longmax_zone_300m: "",

  latmin_zone_700m: "",
  latmax_zone_700m: "",
  longmin_zone_700m: "",
  longmax_zone_700m: "",

  temps_feu: "",
};

const ZONE_300_FIELDS = [
  "latmin_zone_300m",
  "latmax_zone_300m",
  "longmin_zone_300m",
  "longmax_zone_300m",
];

const ZONE_700_FIELDS = [
  "latmin_zone_700m",
  "latmax_zone_700m",
  "longmin_zone_700m",
  "longmax_zone_700m",
];

async function apiRequest(endpoint, { method = "GET", body, signal } = {}) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    ...(signal ? { signal } : {}),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || `Erreur serveur (${response.status}).`);
  }

  return data;
}

function getOptionalFormValue(value) {
  return value === null || value === undefined ? "" : String(value);
}

function CarrefourManagement({ onBack }) {
  const [activeView, setActiveView] = useState("feux");

  const [feux, setFeux] = useState([]);
  const [carrefours, setCarrefours] = useState([]);

  const [searchText, setSearchText] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  const [loadError, setLoadError] = useState("");
  const [pageError, setPageError] = useState("");

  const [showFeuModal, setShowFeuModal] = useState(false);
  const [showCarrefourModal, setShowCarrefourModal] = useState(false);

  const [feuForm, setFeuForm] = useState(EMPTY_FEU_FORM);
  const [carrefourName, setCarrefourName] = useState("");

  const [formError, setFormError] = useState("");

  const [isSavingFeu, setIsSavingFeu] = useState(false);
  const [isSavingCarrefour, setIsSavingCarrefour] = useState(false);

  const [editingFeuId, setEditingFeuId] = useState(null);
  const [editingCarrefourId, setEditingCarrefourId] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [isDeletingFeu, setIsDeletingFeu] = useState(false);

  const [carrefourDeleteTarget, setCarrefourDeleteTarget] = useState(null);
  const [carrefourDeleteError, setCarrefourDeleteError] = useState("");
  const [isDeletingCarrefour, setIsDeletingCarrefour] = useState(false);

  const [assignmentSavingId, setAssignmentSavingId] = useState(null);

  const [openMenu, setOpenMenu] = useState(null);
  const menuRef = useRef(null);

  // ==========================================
  // LOAD BOTH TABLES
  // ==========================================

  useEffect(() => {
    const controller = new AbortController();

    async function loadData() {
      setIsLoading(true);
      setLoadError("");
      setPageError("");

      try {
        const [feuResponse, carrefourResponse] = await Promise.all([
          apiRequest("/feux-tricolores", {
            signal: controller.signal,
          }),
          apiRequest("/carrefours", {
            signal: controller.signal,
          }),
        ]);

        if (controller.signal.aborted) return;

        setFeux(Array.isArray(feuResponse.feux) ? feuResponse.feux : []);

        setCarrefours(
          Array.isArray(carrefourResponse.carrefours)
            ? carrefourResponse.carrefours
            : [],
        );
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(error.message || "Impossible de charger les données.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadData();

    return () => controller.abort();
  }, [reloadKey]);

  // ==========================================
  // CLOSE ACTION MENU ON OUTSIDE CLICK
  // ==========================================

  useEffect(() => {
    if (!openMenu) return undefined;

    function handleOutsideClick(event) {
      if (menuRef.current?.contains(event.target)) return;

      if (
        event.target instanceof Element &&
        event.target.closest(".carrefour-actions")
      ) {
        return;
      }

      setOpenMenu(null);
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
  }, [openMenu]);

  // ==========================================
  // FILTER TRAFFIC LIGHTS
  // ==========================================

  const filteredFeux = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    if (!query) return feux;

    return feux.filter((feu) => {
      const assignedCarrefour = carrefours.find(
        (carrefour) =>
          Number(carrefour.id_carrefour) === Number(feu.id_carrefour),
      );

      return (
        String(feu.sens || "")
          .toLowerCase()
          .includes(query) ||
        String(feu.id_feu).includes(query) ||
        String(assignedCarrefour?.nom_carrefour || "")
          .toLowerCase()
          .includes(query)
      );
    });
  }, [feux, carrefours, searchText]);

  // ==========================================
  // FILTER CARREFOURS
  // ==========================================

  const filteredCarrefours = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    if (!query) return carrefours;

    return carrefours.filter((carrefour) =>
      String(carrefour.nom_carrefour || "")
        .toLowerCase()
        .includes(query),
    );
  }, [carrefours, searchText]);

  // ==========================================
  // VIEW CHANGE
  // ==========================================

  function handleViewChange(view) {
    setActiveView(view);
    setSearchText("");
    setPageError("");
    setOpenMenu(null);
  }

  // ==========================================
  // THREE-DOT MENU POSITION
  // ==========================================

  function handleToggleMenu(event, type, id) {
    event.stopPropagation();

    if (openMenu?.type === type && openMenu.id === id) {
      setOpenMenu(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();

    const menuWidth = 150;
    const menuHeight = 88;
    const gap = 6;

    const top =
      window.innerHeight - rect.bottom < menuHeight + gap
        ? Math.max(8, rect.top - menuHeight - gap)
        : rect.bottom + gap;

    const left = Math.max(
      8,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8),
    );

    setOpenMenu({
      type,
      id,
      top,
      left,
    });
  }

  // ==========================================
  // OPEN TRAFFIC LIGHT MODAL
  // ==========================================

  function handleOpenFeuModal(feu = null) {
    setEditingFeuId(feu?.id_feu ?? null);

    setFeuForm(
      feu
        ? {
            sens: feu.sens,
            latitude: String(feu.latitude),
            longitude: String(feu.longitude),

            latmin_zone_300m: getOptionalFormValue(feu.latmin_zone_300m),
            latmax_zone_300m: getOptionalFormValue(feu.latmax_zone_300m),
            longmin_zone_300m: getOptionalFormValue(feu.longmin_zone_300m),
            longmax_zone_300m: getOptionalFormValue(feu.longmax_zone_300m),

            latmin_zone_700m: getOptionalFormValue(feu.latmin_zone_700m),
            latmax_zone_700m: getOptionalFormValue(feu.latmax_zone_700m),
            longmin_zone_700m: getOptionalFormValue(feu.longmin_zone_700m),
            longmax_zone_700m: getOptionalFormValue(feu.longmax_zone_700m),

            temps_feu: String(feu.temps_feu),
          }
        : { ...EMPTY_FEU_FORM },
    );

    setFormError("");
    setOpenMenu(null);
    setShowFeuModal(true);
  }

  function handleCloseFeuModal() {
    if (isSavingFeu) return;

    setShowFeuModal(false);
    setEditingFeuId(null);
    setFeuForm({ ...EMPTY_FEU_FORM });
    setFormError("");
  }

  function handleFeuChange(event) {
    const { name, value } = event.target;

    setFeuForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setFormError("");
  }

  // ==========================================
  // VALIDATE DETECTION ZONES
  // ==========================================

  function validateZone(fields, values, label) {
    const filledCount = fields.filter((field) => values[field] !== null).length;

    if (filledCount === 0) return "";

    if (filledCount !== 4) {
      return `Veuillez remplir les quatre coordonnées de la zone ${label}, ou les laisser toutes vides.`;
    }

    const [latmin, latmax, longmin, longmax] = fields.map(
      (field) => values[field],
    );

    if (latmin > latmax) {
      return `Les limites de latitude de la zone ${label} sont invalides.`;
    }

    if (longmin > longmax) {
      return `Les limites de longitude de la zone ${label} sont invalides.`;
    }

    return "";
  }

  // ==========================================
  // CREATE / UPDATE TRAFFIC LIGHT
  // ==========================================

  async function handleSubmitFeu(event) {
    event.preventDefault();

    const requiredFields = ["latitude", "longitude", "temps_feu"];

    if (requiredFields.some((field) => feuForm[field].trim() === "")) {
      setFormError("Veuillez remplir tous les champs obligatoires.");
      return;
    }

    const values = {};

    const requiredLimits = {
      latitude: [-90, 90],
      longitude: [-180, 180],
    };

    for (const [field, [min, max]] of Object.entries(requiredLimits)) {
      const value = Number(feuForm[field]);

      if (!Number.isFinite(value) || value < min || value > max) {
        setFormError(`La valeur de ${field} est invalide.`);
        return;
      }

      values[field] = value;
    }

    // Read optional 300 m and 700 m boundaries.

    for (const field of [...ZONE_300_FIELDS, ...ZONE_700_FIELDS]) {
      const raw = feuForm[field].trim();

      if (raw === "") {
        values[field] = null;
        continue;
      }

      const value = Number(raw);
      const isLatitude = field.startsWith("lat");

      const min = isLatitude ? -90 : -180;
      const max = isLatitude ? 90 : 180;

      if (!Number.isFinite(value) || value < min || value > max) {
        setFormError(`La valeur de ${field} est invalide.`);
        return;
      }

      values[field] = value;
    }

    const zone300Error = validateZone(ZONE_300_FIELDS, values, "300 m");

    if (zone300Error) {
      setFormError(zone300Error);
      return;
    }

    const zone700Error = validateZone(ZONE_700_FIELDS, values, "700 m");

    if (zone700Error) {
      setFormError(zone700Error);
      return;
    }

    const temps_feu = Number(feuForm.temps_feu);

    if (
      !Number.isSafeInteger(temps_feu) ||
      temps_feu <= 0 ||
      temps_feu > 4294967295
    ) {
      setFormError("La durée du feu doit être un entier positif.");
      return;
    }

    const feuData = {
      sens: feuForm.sens,
      ...values,
      temps_feu,
    };

    const endpoint =
      editingFeuId === null
        ? "/feux-tricolores"
        : `/feux-tricolores/${editingFeuId}`;

    setIsSavingFeu(true);
    setFormError("");

    try {
      const response = await apiRequest(endpoint, {
        method: editingFeuId === null ? "POST" : "PUT",
        body: feuData,
      });

      if (!response.feu) {
        throw new Error("Le serveur n'a pas retourné le feu enregistré.");
      }

      if (editingFeuId === null) {
        setFeux((previous) => [response.feu, ...previous]);
      } else {
        setFeux((previous) =>
          previous.map((feu) =>
            Number(feu.id_feu) === Number(editingFeuId) ? response.feu : feu,
          ),
        );
      }

      setShowFeuModal(false);
      setEditingFeuId(null);
      setFeuForm({ ...EMPTY_FEU_FORM });
      setSearchText("");
    } catch (error) {
      setFormError(
        error.message || "Impossible d'enregistrer le feu tricolore.",
      );
    } finally {
      setIsSavingFeu(false);
    }
  }

  // ==========================================
  // DELETE TRAFFIC LIGHT
  // ==========================================

  async function handleConfirmDeleteFeu() {
    if (!deleteTarget || isDeletingFeu) return;

    setIsDeletingFeu(true);
    setDeleteError("");

    try {
      await apiRequest(`/feux-tricolores/${deleteTarget.id_feu}`, {
        method: "DELETE",
      });

      setFeux((previous) =>
        previous.filter(
          (feu) => Number(feu.id_feu) !== Number(deleteTarget.id_feu),
        ),
      );

      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(
        error.message || "Impossible de supprimer le feu tricolore.",
      );
    } finally {
      setIsDeletingFeu(false);
    }
  }

  // ==========================================
  // ASSIGN / UNASSIGN TRAFFIC LIGHT
  // ==========================================

  async function handleAssignFeu(idFeu, value) {
    const idCarrefour = value === "" ? null : Number(value);

    setAssignmentSavingId(idFeu);
    setPageError("");

    try {
      const response = await apiRequest(
        `/feux-tricolores/${idFeu}/assignment`,
        {
          method: "PATCH",
          body: {
            id_carrefour: idCarrefour,
          },
        },
      );

      if (!response.feu) {
        throw new Error(
          "Le serveur n'a pas retourné l'affectation mise à jour.",
        );
      }

      setFeux((previous) =>
        previous.map((feu) =>
          Number(feu.id_feu) === Number(idFeu) ? response.feu : feu,
        ),
      );
    } catch (error) {
      setPageError(
        error.message || "Impossible de modifier l'affectation du feu.",
      );
    } finally {
      setAssignmentSavingId(null);
    }
  }

  // ==========================================
  // OPEN / CLOSE CARREFOUR MODAL
  // ==========================================

  function handleOpenCarrefourModal(carrefour = null) {
    setEditingCarrefourId(carrefour?.id_carrefour ?? null);
    setCarrefourName(carrefour?.nom_carrefour ?? "");
    setFormError("");
    setOpenMenu(null);
    setShowCarrefourModal(true);
  }

  function handleCloseCarrefourModal() {
    if (isSavingCarrefour) return;

    setShowCarrefourModal(false);
    setEditingCarrefourId(null);
    setCarrefourName("");
    setFormError("");
  }

  // ==========================================
  // CREATE / UPDATE CARREFOUR
  // ==========================================

  async function handleSaveCarrefour(event) {
    event.preventDefault();

    const name = carrefourName.trim();

    if (!name) {
      setFormError("Veuillez saisir le nom du carrefour.");
      return;
    }

    if (name.length > 150) {
      setFormError("Le nom du carrefour ne doit pas dépasser 150 caractères.");
      return;
    }

    const duplicate = carrefours.some(
      (item) =>
        Number(item.id_carrefour) !== Number(editingCarrefourId) &&
        item.nom_carrefour.toLowerCase() === name.toLowerCase(),
    );

    if (duplicate) {
      setFormError("Ce nom est déjà utilisé par un autre carrefour.");
      return;
    }

    const isEditing = editingCarrefourId !== null;

    const endpoint = isEditing
      ? `/carrefours/${editingCarrefourId}`
      : "/carrefours";

    setIsSavingCarrefour(true);
    setFormError("");

    try {
      const response = await apiRequest(endpoint, {
        method: isEditing ? "PUT" : "POST",
        body: {
          nom_carrefour: name,
        },
      });

      if (!response.carrefour) {
        throw new Error("Le serveur n'a pas retourné le carrefour enregistré.");
      }

      if (isEditing) {
        setCarrefours((previous) =>
          previous.map((item) =>
            Number(item.id_carrefour) === Number(editingCarrefourId)
              ? response.carrefour
              : item,
          ),
        );

        setFeux((previous) =>
          previous.map((feu) =>
            Number(feu.id_carrefour) === Number(editingCarrefourId)
              ? {
                  ...feu,
                  nom_carrefour: response.carrefour.nom_carrefour,
                }
              : feu,
          ),
        );
      } else {
        setCarrefours((previous) => [response.carrefour, ...previous]);
      }

      setShowCarrefourModal(false);
      setEditingCarrefourId(null);
      setCarrefourName("");
      setSearchText("");
    } catch (error) {
      setFormError(error.message || "Impossible d'enregistrer le carrefour.");
    } finally {
      setIsSavingCarrefour(false);
    }
  }

  // ==========================================
  // DELETE CARREFOUR
  // ==========================================

  async function handleConfirmDeleteCarrefour() {
    if (!carrefourDeleteTarget || isDeletingCarrefour) return;

    setIsDeletingCarrefour(true);
    setCarrefourDeleteError("");

    try {
      const deletedId = Number(carrefourDeleteTarget.id_carrefour);

      await apiRequest(`/carrefours/${deletedId}`, {
        method: "DELETE",
      });

      setCarrefours((previous) =>
        previous.filter((item) => Number(item.id_carrefour) !== deletedId),
      );

      // Keep the traffic lights and unassign them.

      setFeux((previous) =>
        previous.map((feu) =>
          Number(feu.id_carrefour) === deletedId
            ? {
                ...feu,
                id_carrefour: null,
                nom_carrefour: null,
              }
            : feu,
        ),
      );

      setCarrefourDeleteTarget(null);
    } catch (error) {
      setCarrefourDeleteError(
        error.message || "Impossible de supprimer le carrefour.",
      );
    } finally {
      setIsDeletingCarrefour(false);
    }
  }

  // ==========================================
  // COUNT ASSIGNED TRAFFIC LIGHTS
  // ==========================================

  function getAssignedFeuCount(idCarrefour) {
    return feux.filter(
      (feu) => Number(feu.id_carrefour) === Number(idCarrefour),
    ).length;
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <main className="carrefour-management">
      <header className="carrefour-management__header">
        <button
          type="button"
          className="carrefour-management__back"
          onClick={onBack}
        >
          <ArrowLeft size={17} />
          <span>Retour à la connexion</span>
        </button>

        <div className="carrefour-management__brand">
          <BrandLogo size={24} />
          <span>RouteVie</span>
        </div>
      </header>

      <section className="carrefour-management__content">
        <div className="carrefour-management__toolbar">
          <div className="carrefour-management__heading">
            <h1>{activeView === "feux" ? "Feux tricolores" : "Carrefours"}</h1>

            <p>
              {activeView === "feux"
                ? "Gérez les feux tricolores et leurs affectations."
                : "Créez et gérez les groupes de feux tricolores."}
            </p>
          </div>

          <div className="carrefour-management__toolbar-actions">
            <button
              type="button"
              className="carrefour-management__secondary"
              onClick={() =>
                handleViewChange(activeView === "feux" ? "carrefours" : "feux")
              }
            >
              {activeView === "feux" ? (
                <Layers size={16} />
              ) : (
                <TrafficCone size={16} />
              )}

              <span>
                {activeView === "feux"
                  ? "Gérer les carrefours"
                  : "Gérer les feux tricolores"}
              </span>
            </button>

            <button
              type="button"
              className="carrefour-management__create"
              onClick={
                activeView === "feux"
                  ? () => handleOpenFeuModal()
                  : () => handleOpenCarrefourModal()
              }
            >
              <Plus size={17} />

              <span>
                {activeView === "feux"
                  ? "Nouveau feu tricolore"
                  : "Nouveau carrefour"}
              </span>
            </button>
          </div>
        </div>

        {pageError && (
          <div role="alert" className="carrefour-management__page-error">
            {pageError}
          </div>
        )}

        <section className="carrefour-management__list">
          <div className="carrefour-management__list-header">
            <div className="carrefour-management__list-title">
              <h2>
                {activeView === "feux"
                  ? "Liste des feux tricolores"
                  : "Liste des carrefours"}
              </h2>

              <span className="carrefour-management__count">
                {activeView === "feux"
                  ? filteredFeux.length
                  : filteredCarrefours.length}
              </span>
            </div>

            <div className="carrefour-management__search">
              <SearchBar
                value={searchText}
                onSearchChange={setSearchText}
                placeholder={
                  activeView === "feux"
                    ? "Rechercher un feu..."
                    : "Rechercher un carrefour..."
                }
              />
            </div>
          </div>

          {isLoading ? (
            <div className="carrefour-management__empty">
              <p>Chargement des données...</p>
            </div>
          ) : loadError ? (
            <div className="carrefour-management__empty">
              <div className="carrefour-management__empty-icon">
                <SearchX size={23} />
              </div>

              <h3>Impossible de charger les données</h3>
              <p>{loadError}</p>

              <button
                type="button"
                className="carrefour-management__empty-action"
                onClick={() => setReloadKey((key) => key + 1)}
              >
                Réessayer
              </button>
            </div>
          ) : activeView === "feux" ? (
            filteredFeux.length > 0 ? (
              <div className="carrefour-management__items">
                {filteredFeux.map((feu) => (
                  <article
                    key={feu.id_feu}
                    className="carrefour-management__light-card"
                  >
                    <div className="carrefour-management__light-main">
                      <div className="carrefour-management__item-icon">
                        <TrafficCone size={20} />
                      </div>

                      <div className="carrefour-management__light-title">
                        <h3>Feu {String(feu.id_feu).padStart(2, "0")}</h3>
                        <span>{feu.sens}</span>
                      </div>
                    </div>

                    <div className="carrefour-management__light-data">
                      <div className="carrefour-management__light-info">
                        <MapPin size={15} />
                        <span>
                          {feu.latitude}, {feu.longitude}
                        </span>
                      </div>

                      <div className="carrefour-management__light-info">
                        <Clock3 size={15} />
                        <span>{feu.temps_feu} secondes</span>
                      </div>
                    </div>

                    <div className="carrefour-management__assignment">
                      <label htmlFor={`assignment-${feu.id_feu}`}>
                        Carrefour associé
                      </label>

                      <select
                        id={`assignment-${feu.id_feu}`}
                        className="carrefour-management__assignment-select"
                        value={feu.id_carrefour ?? ""}
                        disabled={
                          Number(assignmentSavingId) === Number(feu.id_feu)
                        }
                        onChange={(event) =>
                          handleAssignFeu(feu.id_feu, event.target.value)
                        }
                      >
                        <option value="">Non affecté</option>

                        {carrefours.map((carrefour) => (
                          <option
                            key={carrefour.id_carrefour}
                            value={carrefour.id_carrefour}
                          >
                            {carrefour.nom_carrefour}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="carrefour-management__light-zone">
                      <span>Zone de détection — 300 m</span>

                      <p>
                        Lat : {feu.latmin_zone_300m ?? "—"} à{" "}
                        {feu.latmax_zone_300m ?? "—"}
                      </p>

                      <p>
                        Long : {feu.longmin_zone_300m ?? "—"} à{" "}
                        {feu.longmax_zone_300m ?? "—"}
                      </p>

                      <span>Zone de détection — 700 m</span>

                      <p>
                        Lat : {feu.latmin_zone_700m ?? "—"} à{" "}
                        {feu.latmax_zone_700m ?? "—"}
                      </p>

                      <p>
                        Long : {feu.longmin_zone_700m ?? "—"} à{" "}
                        {feu.longmax_zone_700m ?? "—"}
                      </p>
                    </div>

                    <div className="carrefour-management__light-actions">
                      <div className="carrefour-actions">
                        <button
                          type="button"
                          className={`carrefour-actions__trigger ${
                            openMenu?.type === "feu" &&
                            openMenu.id === feu.id_feu
                              ? "carrefour-actions__trigger--active"
                              : ""
                          }`}
                          aria-label={`Actions pour feu ${feu.id_feu}`}
                          aria-haspopup="menu"
                          aria-expanded={
                            openMenu?.type === "feu" &&
                            openMenu.id === feu.id_feu
                          }
                          onClick={(event) =>
                            handleToggleMenu(event, "feu", feu.id_feu)
                          }
                        >
                          <MoreVertical size={19} strokeWidth={2} />
                        </button>

                        {openMenu?.type === "feu" &&
                          openMenu.id === feu.id_feu &&
                          createPortal(
                            <div
                              ref={menuRef}
                              className="carrefour-actions__menu carrefour-actions__menu--portal"
                              role="menu"
                              style={{
                                top: `${openMenu.top}px`,
                                left: `${openMenu.left}px`,
                              }}
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => handleOpenFeuModal(feu)}
                              >
                                <Pencil size={15} />
                                <span>Modifier</span>
                              </button>

                              <button
                                type="button"
                                role="menuitem"
                                className="carrefour-actions__delete"
                                onClick={() => {
                                  setOpenMenu(null);
                                  setDeleteError("");
                                  setDeleteTarget(feu);
                                }}
                              >
                                <Trash2 size={15} />
                                <span>Supprimer</span>
                              </button>
                            </div>,
                            document.body,
                          )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="carrefour-management__empty">
                <div className="carrefour-management__empty-icon">
                  {searchText.trim() ? (
                    <SearchX size={23} />
                  ) : (
                    <TrafficCone size={23} />
                  )}
                </div>

                <h3>
                  {searchText.trim()
                    ? "Aucun résultat trouvé"
                    : "Aucun feu tricolore enregistré"}
                </h3>

                <p>
                  {searchText.trim()
                    ? "Aucun feu ne correspond à votre recherche."
                    : "Commencez par créer votre premier feu tricolore."}
                </p>

                {!searchText.trim() && (
                  <button
                    type="button"
                    className="carrefour-management__empty-action"
                    onClick={() => handleOpenFeuModal()}
                  >
                    <Plus size={16} />
                    <span>Créer un feu tricolore</span>
                  </button>
                )}
              </div>
            )
          ) : filteredCarrefours.length > 0 ? (
            <div className="carrefour-management__items">
              {filteredCarrefours.map((carrefour) => (
                <article
                  key={carrefour.id_carrefour}
                  className="carrefour-management__item"
                >
                  <div className="carrefour-management__item-icon">
                    <Building2 size={19} />
                  </div>

                  <div className="carrefour-management__item-info">
                    <h3>{carrefour.nom_carrefour}</h3>

                    <span>
                      {getAssignedFeuCount(carrefour.id_carrefour)} feu(x)
                      tricolore(s) affecté(s)
                    </span>
                  </div>

                  <div className="carrefour-management__carrefour-actions">
                    <div className="carrefour-actions">
                      <button
                        type="button"
                        className={`carrefour-actions__trigger ${
                          openMenu?.type === "carrefour" &&
                          openMenu.id === carrefour.id_carrefour
                            ? "carrefour-actions__trigger--active"
                            : ""
                        }`}
                        aria-label={`Actions pour ${carrefour.nom_carrefour}`}
                        aria-haspopup="menu"
                        aria-expanded={
                          openMenu?.type === "carrefour" &&
                          openMenu.id === carrefour.id_carrefour
                        }
                        onClick={(event) =>
                          handleToggleMenu(
                            event,
                            "carrefour",
                            carrefour.id_carrefour,
                          )
                        }
                      >
                        <MoreVertical size={19} strokeWidth={2} />
                      </button>

                      {openMenu?.type === "carrefour" &&
                        openMenu.id === carrefour.id_carrefour &&
                        createPortal(
                          <div
                            ref={menuRef}
                            className="carrefour-actions__menu carrefour-actions__menu--portal"
                            role="menu"
                            style={{
                              top: `${openMenu.top}px`,
                              left: `${openMenu.left}px`,
                            }}
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() =>
                                handleOpenCarrefourModal(carrefour)
                              }
                            >
                              <Pencil size={15} />
                              <span>Modifier</span>
                            </button>

                            <button
                              type="button"
                              role="menuitem"
                              className="carrefour-actions__delete"
                              onClick={() => {
                                setOpenMenu(null);
                                setCarrefourDeleteError("");
                                setCarrefourDeleteTarget(carrefour);
                              }}
                            >
                              <Trash2 size={15} />
                              <span>Supprimer</span>
                            </button>
                          </div>,
                          document.body,
                        )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="carrefour-management__empty">
              <div className="carrefour-management__empty-icon">
                {searchText.trim() ? (
                  <SearchX size={23} />
                ) : (
                  <Building2 size={23} />
                )}
              </div>

              <h3>
                {searchText.trim()
                  ? "Aucun résultat trouvé"
                  : "Aucun carrefour enregistré"}
              </h3>

              <p>
                {searchText.trim()
                  ? "Aucun carrefour ne correspond à votre recherche."
                  : "Vous pouvez créer des carrefours indépendamment des feux."}
              </p>

              {!searchText.trim() && (
                <button
                  type="button"
                  className="carrefour-management__empty-action"
                  onClick={() => handleOpenCarrefourModal()}
                >
                  <Plus size={16} />
                  <span>Créer un carrefour</span>
                </button>
              )}
            </div>
          )}
        </section>
      </section>

      {/* ======================================
          TRAFFIC LIGHT MODAL
      ====================================== */}

      {showFeuModal && (
        <div
          className="carrefour-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              handleCloseFeuModal();
            }
          }}
        >
          <section
            className="carrefour-modal carrefour-modal--large"
            role="dialog"
            aria-modal="true"
            aria-labelledby="feu-modal-title"
          >
            <div className="carrefour-modal__header">
              <div>
                <h2 id="feu-modal-title">
                  {editingFeuId !== null
                    ? "Modifier le feu tricolore"
                    : "Nouveau feu tricolore"}
                </h2>

                <p>
                  Renseignez les caractéristiques et les coordonnées du feu.
                </p>
              </div>

              <button
                type="button"
                className="carrefour-modal__close"
                onClick={handleCloseFeuModal}
                aria-label="Fermer"
              >
                <X size={19} />
              </button>
            </div>

            <form className="carrefour-modal__form" onSubmit={handleSubmitFeu}>
              <div className="carrefour-modal__section">
                <h3>Informations générales</h3>

                <div className="carrefour-modal__grid">
                  <div className="carrefour-modal__field">
                    <label htmlFor="feu-sens">Sens de circulation</label>

                    <select
                      id="feu-sens"
                      name="sens"
                      value={feuForm.sens}
                      onChange={handleFeuChange}
                      required
                    >
                      <option value="NORD">NORD</option>
                      <option value="SUD">SUD</option>
                      <option value="EST">EST</option>
                      <option value="OUEST">OUEST</option>
                    </select>
                  </div>

                  <div className="carrefour-modal__field">
                    <label htmlFor="feu-temps">Durée du feu (secondes)</label>

                    <input
                      id="feu-temps"
                      name="temps_feu"
                      type="number"
                      min="1"
                      step="1"
                      value={feuForm.temps_feu}
                      onChange={handleFeuChange}
                      placeholder="Ex. 60"
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="carrefour-modal__section">
                <h3>Coordonnées du feu tricolore</h3>

                <div className="carrefour-modal__grid">
                  <div className="carrefour-modal__field">
                    <label htmlFor="feu-latitude">Latitude</label>

                    <input
                      id="feu-latitude"
                      name="latitude"
                      type="number"
                      min="-90"
                      max="90"
                      step="any"
                      value={feuForm.latitude}
                      onChange={handleFeuChange}
                      placeholder="Ex. 31.6300000"
                      required
                    />
                  </div>

                  <div className="carrefour-modal__field">
                    <label htmlFor="feu-longitude">Longitude</label>

                    <input
                      id="feu-longitude"
                      name="longitude"
                      type="number"
                      min="-180"
                      max="180"
                      step="any"
                      value={feuForm.longitude}
                      onChange={handleFeuChange}
                      placeholder="Ex. -8.0080000"
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="carrefour-modal__section">
                <h3>Zone de détection — 300 m</h3>

                <div className="carrefour-modal__grid">
                  <div className="carrefour-modal__field">
                    <label htmlFor="feu-latmin-300">Latitude minimale</label>

                    <input
                      id="feu-latmin-300"
                      name="latmin_zone_300m"
                      type="number"
                      min="-90"
                      max="90"
                      step="any"
                      value={feuForm.latmin_zone_300m}
                      onChange={handleFeuChange}
                      placeholder="Latitude min."
                    />
                  </div>

                  <div className="carrefour-modal__field">
                    <label htmlFor="feu-latmax-300">Latitude maximale</label>

                    <input
                      id="feu-latmax-300"
                      name="latmax_zone_300m"
                      type="number"
                      min="-90"
                      max="90"
                      step="any"
                      value={feuForm.latmax_zone_300m}
                      onChange={handleFeuChange}
                      placeholder="Latitude max."
                    />
                  </div>

                  <div className="carrefour-modal__field">
                    <label htmlFor="feu-longmin-300">Longitude minimale</label>

                    <input
                      id="feu-longmin-300"
                      name="longmin_zone_300m"
                      type="number"
                      min="-180"
                      max="180"
                      step="any"
                      value={feuForm.longmin_zone_300m}
                      onChange={handleFeuChange}
                      placeholder="Longitude min."
                    />
                  </div>

                  <div className="carrefour-modal__field">
                    <label htmlFor="feu-longmax-300">Longitude maximale</label>

                    <input
                      id="feu-longmax-300"
                      name="longmax_zone_300m"
                      type="number"
                      min="-180"
                      max="180"
                      step="any"
                      value={feuForm.longmax_zone_300m}
                      onChange={handleFeuChange}
                      placeholder="Longitude max."
                    />
                  </div>
                </div>
              </div>

              <div className="carrefour-modal__section">
                <h3>Zone de détection — 700 m</h3>

                <div className="carrefour-modal__grid">
                  <div className="carrefour-modal__field">
                    <label htmlFor="feu-latmin-700">Latitude minimale</label>

                    <input
                      id="feu-latmin-700"
                      name="latmin_zone_700m"
                      type="number"
                      min="-90"
                      max="90"
                      step="any"
                      value={feuForm.latmin_zone_700m}
                      onChange={handleFeuChange}
                      placeholder="Latitude min."
                    />
                  </div>

                  <div className="carrefour-modal__field">
                    <label htmlFor="feu-latmax-700">Latitude maximale</label>

                    <input
                      id="feu-latmax-700"
                      name="latmax_zone_700m"
                      type="number"
                      min="-90"
                      max="90"
                      step="any"
                      value={feuForm.latmax_zone_700m}
                      onChange={handleFeuChange}
                      placeholder="Latitude max."
                    />
                  </div>

                  <div className="carrefour-modal__field">
                    <label htmlFor="feu-longmin-700">Longitude minimale</label>

                    <input
                      id="feu-longmin-700"
                      name="longmin_zone_700m"
                      type="number"
                      min="-180"
                      max="180"
                      step="any"
                      value={feuForm.longmin_zone_700m}
                      onChange={handleFeuChange}
                      placeholder="Longitude min."
                    />
                  </div>

                  <div className="carrefour-modal__field">
                    <label htmlFor="feu-longmax-700">Longitude maximale</label>

                    <input
                      id="feu-longmax-700"
                      name="longmax_zone_700m"
                      type="number"
                      min="-180"
                      max="180"
                      step="any"
                      value={feuForm.longmax_zone_700m}
                      onChange={handleFeuChange}
                      placeholder="Longitude max."
                    />
                  </div>
                </div>
              </div>

              <p className="carrefour-modal__hint">
                Pour chaque zone, renseignez les quatre limites ou laissez les
                quatre champs vides. Les coordonnées des zones seront utilisées
                pour la détection par Node-RED.
              </p>

              {formError && (
                <p className="carrefour-modal__error" role="alert">
                  {formError}
                </p>
              )}

              <div className="carrefour-modal__actions">
                <button
                  type="button"
                  className="carrefour-modal__cancel"
                  onClick={handleCloseFeuModal}
                  disabled={isSavingFeu}
                >
                  Annuler
                </button>

                <button
                  type="submit"
                  className="carrefour-modal__submit"
                  disabled={isSavingFeu}
                >
                  <Plus size={16} />

                  <span>
                    {isSavingFeu
                      ? "Enregistrement..."
                      : editingFeuId !== null
                        ? "Enregistrer les modifications"
                        : "Créer le feu tricolore"}
                  </span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ======================================
          CARREFOUR CREATE / UPDATE MODAL
      ====================================== */}

      {showCarrefourModal && (
        <div
          className="carrefour-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              handleCloseCarrefourModal();
            }
          }}
        >
          <section
            className="carrefour-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="carrefour-modal-title"
          >
            <div className="carrefour-modal__header">
              <div>
                <h2 id="carrefour-modal-title">
                  {editingCarrefourId !== null
                    ? "Modifier le carrefour"
                    : "Nouveau carrefour"}
                </h2>

                <p>
                  {editingCarrefourId !== null
                    ? "Modifiez le nom de ce carrefour. Les feux associés conserveront leur affectation."
                    : "Renseignez le nom de cette intersection."}
                </p>
              </div>

              <button
                type="button"
                className="carrefour-modal__close"
                onClick={handleCloseCarrefourModal}
                aria-label="Fermer"
              >
                <X size={19} />
              </button>
            </div>

            <form
              className="carrefour-modal__form"
              onSubmit={handleSaveCarrefour}
            >
              <div className="carrefour-modal__field">
                <label htmlFor="carrefour-name">Nom du carrefour</label>

                <input
                  id="carrefour-name"
                  type="text"
                  value={carrefourName}
                  onChange={(event) => {
                    setCarrefourName(event.target.value);
                    setFormError("");
                  }}
                  placeholder="Ex. Carrefour Avenue Hassan II"
                  autoFocus
                  required
                  maxLength={150}
                />
              </div>

              {formError && (
                <p className="carrefour-modal__error" role="alert">
                  {formError}
                </p>
              )}

              <div className="carrefour-modal__actions">
                <button
                  type="button"
                  className="carrefour-modal__cancel"
                  onClick={handleCloseCarrefourModal}
                  disabled={isSavingCarrefour}
                >
                  Annuler
                </button>

                <button
                  type="submit"
                  className="carrefour-modal__submit"
                  disabled={isSavingCarrefour}
                >
                  <Plus size={16} />

                  <span>
                    {isSavingCarrefour
                      ? "Enregistrement..."
                      : editingCarrefourId !== null
                        ? "Enregistrer les modifications"
                        : "Créer le carrefour"}
                  </span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ======================================
          DELETE TRAFFIC LIGHT CONFIRMATION
      ====================================== */}

      <ConfirmationModal
        open={Boolean(deleteTarget)}
        title="Supprimer le feu tricolore ?"
        message={
          deleteError ||
          (deleteTarget
            ? `Voulez-vous vraiment supprimer le feu ${String(
                deleteTarget.id_feu,
              ).padStart(2, "0")} ? Cette action est irréversible.`
            : "")
        }
        confirmLabel={isDeletingFeu ? "Suppression..." : "Supprimer"}
        onConfirm={handleConfirmDeleteFeu}
        onCancel={() => {
          if (isDeletingFeu) return;

          setDeleteTarget(null);
          setDeleteError("");
        }}
      />

      {/* ======================================
          DELETE CARREFOUR CONFIRMATION
      ====================================== */}

      <ConfirmationModal
        open={Boolean(carrefourDeleteTarget)}
        title="Supprimer le carrefour ?"
        message={
          carrefourDeleteError ||
          (carrefourDeleteTarget
            ? `Voulez-vous supprimer « ${
                carrefourDeleteTarget.nom_carrefour
              } » ? ${getAssignedFeuCount(
                carrefourDeleteTarget.id_carrefour,
              )} feu(x) associé(s) seront conservés mais désaffectés.`
            : "")
        }
        confirmLabel={isDeletingCarrefour ? "Suppression..." : "Supprimer"}
        onConfirm={handleConfirmDeleteCarrefour}
        onCancel={() => {
          if (isDeletingCarrefour) return;

          setCarrefourDeleteTarget(null);
          setCarrefourDeleteError("");
        }}
      />
    </main>
  );
}

export default CarrefourManagement;
