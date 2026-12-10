import { useEffect, useState } from "react";

import { Building2, Save } from "lucide-react";

import Page from "../../components/layout/Page";

import "./Settings.css";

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
// INITIAL DATA
// ==========================================

const emptyProfile = {
  id_hopital: "",
  nom_hopital: "",
  adresse: "",
  ville: "",
  email_compte: "",
};

const emptyPasswordForm = {
  currentPassword: "",
  newPassword: "",
};

// ==========================================
// SETTINGS PAGE
// ==========================================

function Settings({ token }) {
  const [profile, setProfile] = useState(emptyProfile);

  const [passwordForm, setPasswordForm] = useState(emptyPasswordForm);

  const [profileLoading, setProfileLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ==========================================
  // LOAD HOSPITAL PROFILE
  // ==========================================

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        if (!token) {
          throw new Error(
            "Votre session est invalide. Veuillez vous reconnecter.",
          );
        }

        const data = await apiRequest(token, "/hospital/profile");

        if (active) {
          setProfile({
            ...emptyProfile,
            ...data.hospital,
          });
        }
      } catch (error) {
        if (active) {
          setError(error.message);
        }
      } finally {
        if (active) {
          setProfileLoading(false);
        }
      }
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [token]);

  // ==========================================
  // INPUT HANDLERS
  // ==========================================

  function handleProfileChange(event) {
    const { name, value } = event.target;

    setProfile((current) => ({
      ...current,
      [name]: value,
    }));

    setError("");
    setSuccess("");
  }

  function handlePasswordChange(event) {
    const { name, value } = event.target;

    setPasswordForm((current) => ({
      ...current,
      [name]: value,
    }));

    setError("");
    setSuccess("");
  }

  // ==========================================
  // SAVE CHANGES
  // ==========================================

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    const passwordRequested = Boolean(
      passwordForm.currentPassword || passwordForm.newPassword,
    );

    if (passwordRequested) {
      if (!passwordForm.currentPassword || !passwordForm.newPassword) {
        setError("Veuillez remplir les deux champs du mot de passe.");
        return;
      }

      if (passwordForm.newPassword.length < 8) {
        setError(
          "Le nouveau mot de passe doit contenir au moins 8 caractères.",
        );
        return;
      }
    }

    setSaving(true);
    setError("");
    setSuccess("");

    let profileSaved = false;

    try {
      // SAVE HOSPITAL INFORMATION

      const profileData = await apiRequest(token, "/hospital/profile", {
        method: "PUT",
        body: {
          nom_hopital: profile.nom_hopital,
          adresse: profile.adresse,
          ville: profile.ville,
          email_compte: profile.email_compte,
        },
      });

      profileSaved = true;

      setProfile({
        ...emptyProfile,
        ...profileData.hospital,
      });

      // CHANGE PASSWORD ONLY WHEN REQUESTED

      if (passwordRequested) {
        try {
          await apiRequest(token, "/hospital/password", {
            method: "PUT",
            body: {
              currentPassword: passwordForm.currentPassword,
              newPassword: passwordForm.newPassword,
            },
          });

          setPasswordForm(emptyPasswordForm);
        } catch (passwordError) {
          throw new Error(
            `Informations enregistrées, mais le mot de passe n'a pas pu être modifié. ${passwordError.message}`,
            { cause: passwordError },
          );
        }
      }

      setSuccess(
        passwordRequested
          ? "Informations et mot de passe enregistrés."
          : "Informations enregistrées.",
      );
    } catch (error) {
      setError(profileSaved ? error.message : error.message);
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <Page title="Paramètres">
      <div className="settings">
        <section className="settings-panel">
          {/* HEADER */}

          <div className="settings-panel__header">
            <div className="settings-panel__icon">
              <Building2 size={19} />
            </div>

            <div>
              <h2>Informations de l'établissement</h2>
              <p>Gérez les informations générales de votre hôpital.</p>
            </div>
          </div>

          {/* NOTICES */}

          {error && (
            <div
              className="settings-notice settings-notice--error"
              role="alert"
            >
              {error}
            </div>
          )}

          {success && (
            <div
              className="settings-notice settings-notice--success"
              role="status"
            >
              {success}
            </div>
          )}

          {/* FORM */}

          {profileLoading ? (
            <div className="settings-loading">
              Chargement des informations...
            </div>
          ) : (
            <form className="settings-form" onSubmit={handleSubmit}>
              {/* HOSPITAL ID */}

              <div className="settings-field">
                <label htmlFor="settings-hospital-id">
                  Identifiant de l'établissement
                </label>

                <input
                  id="settings-hospital-id"
                  type="text"
                  value={
                    profile.id_hopital
                      ? `HOP-${String(profile.id_hopital).padStart(3, "0")}`
                      : ""
                  }
                  readOnly
                  disabled
                />

                <span className="settings-hint">
                  Cet identifiant permanent ne peut pas être modifié.
                </span>
              </div>

              {/* HOSPITAL NAME */}

              <div className="settings-field">
                <label htmlFor="settings-hospital-name">Nom de l'hôpital</label>

                <input
                  id="settings-hospital-name"
                  type="text"
                  name="nom_hopital"
                  value={profile.nom_hopital}
                  onChange={handleProfileChange}
                  placeholder="Nom de votre établissement"
                  maxLength={150}
                  required
                />
              </div>

              {/* ADDRESS */}

              <div className="settings-field">
                <label htmlFor="settings-hospital-address">Adresse</label>

                <input
                  id="settings-hospital-address"
                  type="text"
                  name="adresse"
                  value={profile.adresse}
                  onChange={handleProfileChange}
                  placeholder="Adresse de l'hôpital"
                  maxLength={255}
                  required
                />
              </div>

              {/* CITY */}

              <div className="settings-field">
                <label htmlFor="settings-hospital-city">Ville</label>

                <input
                  id="settings-hospital-city"
                  type="text"
                  name="ville"
                  value={profile.ville}
                  onChange={handleProfileChange}
                  placeholder="Ville"
                  maxLength={100}
                  required
                />
              </div>

              {/* EMAIL */}

              <div className="settings-field settings-field--full">
                <label htmlFor="settings-hospital-email">
                  Adresse e-mail du compte
                </label>

                <input
                  id="settings-hospital-email"
                  type="email"
                  name="email_compte"
                  value={profile.email_compte}
                  onChange={handleProfileChange}
                  placeholder="exemple@hopital.ma"
                  maxLength={254}
                  required
                />

                <span className="settings-hint">
                  Cette adresse est utilisée pour la connexion à l'espace
                  hospitalier.
                </span>
              </div>

              {/* CURRENT PASSWORD */}

              <div className="settings-field">
                <label htmlFor="settings-current-password">
                  Mot de passe actuel
                </label>

                <input
                  id="settings-current-password"
                  type="password"
                  name="currentPassword"
                  value={passwordForm.currentPassword}
                  onChange={handlePasswordChange}
                  placeholder="Mot de passe actuel"
                  autoComplete="current-password"
                  required={Boolean(passwordForm.newPassword)}
                />
              </div>

              {/* NEW PASSWORD */}

              <div className="settings-field">
                <label htmlFor="settings-new-password">
                  Nouveau mot de passe
                </label>

                <input
                  id="settings-new-password"
                  type="password"
                  name="newPassword"
                  value={passwordForm.newPassword}
                  onChange={handlePasswordChange}
                  placeholder="Nouveau mot de passe"
                  minLength={8}
                  autoComplete="new-password"
                  required={Boolean(passwordForm.currentPassword)}
                />
              </div>

              {/* SAVE BUTTON */}

              <div className="settings-form__footer">
                <button
                  type="submit"
                  className="settings-save-button"
                  disabled={saving || profileLoading}
                >
                  <Save size={16} />

                  <span>
                    {saving
                      ? "Enregistrement..."
                      : "Enregistrer les modifications"}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </Page>
  );
}

export default Settings;
