import { useEffect, useRef, useState } from "react";

import {
  Hospital,
  LockKeyhole,
  ArrowRight,
  Mail,
  MapPin,
  Building2,
} from "lucide-react";

import "./Login.css";

import BrandLogo from "../../components/common/BrandLogo";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

const CARREFOUR_ACCESS_CODE = "mbkd123500r";

function Login({ onLogin, onCarrefourAccess }) {
  const [mode, setMode] = useState("login");

  const [form, setForm] = useState({
    nom_hopital: "",
    adresse: "",
    ville: "",
    email_compte: "",
    password: "",
    confirmPassword: "",
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [showCarrefourAccess, setShowCarrefourAccess] = useState(false);

  const accessCodeBuffer = useRef("");

  const isRegister = mode === "register";

  // ==========================================
  // HIDDEN CARREFOUR ACCESS
  // ==========================================

  useEffect(() => {
    function handleAccessCode(event) {
      const target = event.target;

      // Do not detect the code while typing in form inputs.
      const isFormField =
        target instanceof HTMLElement &&
        (target.matches("input, textarea, select") || target.isContentEditable);

      if (isFormField) {
        accessCodeBuffer.current = "";
        return;
      }

      // Ignore shortcuts and non-character keys.
      if (
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.key.length !== 1
      ) {
        return;
      }

      accessCodeBuffer.current = (
        accessCodeBuffer.current + event.key.toLowerCase()
      ).slice(-CARREFOUR_ACCESS_CODE.length);

      if (accessCodeBuffer.current === CARREFOUR_ACCESS_CODE) {
        setShowCarrefourAccess(true);
        accessCodeBuffer.current = "";
      }
    }

    window.addEventListener("keydown", handleAccessCode);

    return () => {
      window.removeEventListener("keydown", handleAccessCode);
    };
  }, []);

  // ==========================================
  // FORM INPUT
  // ==========================================

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setError("");
  }

  // ==========================================
  // LOGIN / REGISTER MODE
  // ==========================================

  function handleModeChange(nextMode) {
    setMode(nextMode);
    setError("");
  }

  // ==========================================
  // API REQUEST
  // ==========================================

  async function sendRequest(endpoint, data) {
    const response = await fetch(`${API_URL}${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });

    const responseData = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(responseData.message || "Une erreur est survenue.");
    }

    return responseData;
  }

  // ==========================================
  // HOSPITAL LOGIN / REGISTER
  // ==========================================

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");

    if (loading) return;

    if (isRegister) {
      if (form.password.length < 8) {
        setError("Le mot de passe doit contenir au moins 8 caractères.");
        return;
      }

      if (form.password !== form.confirmPassword) {
        setError("Les mots de passe ne correspondent pas.");
        return;
      }
    }

    setLoading(true);

    try {
      const endpoint = isRegister
        ? "/auth/hospital/register"
        : "/auth/hospital/login";

      const requestData = isRegister
        ? {
            nom_hopital: form.nom_hopital,
            adresse: form.adresse,
            ville: form.ville,
            email_compte: form.email_compte,
            password: form.password,
          }
        : {
            email_compte: form.email_compte,
            password: form.password,
          };

      const data = await sendRequest(endpoint, requestData);

      if (!data.token) {
        throw new Error(
          "Le serveur n'a pas retourné de jeton d'authentification.",
        );
      }

      onLogin?.({
        role: "hospital",
        token: data.token,
        hospital: data.hospital || null,
        driver: null,
        ambulance: null,
      });
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <main className="login-page">
      <section
        className={`login-card ${isRegister ? "login-card--register" : ""}`}
      >
        {/* BRAND */}

        <div className="login-brand">
          <div className="login-brand__icon">
            <BrandLogo className="login-brand__logo" size={24} />
          </div>

          <span className="login-brand__name">RouteVie</span>
        </div>

        {/* INTRODUCTION */}

        <div className="login-heading">
          <h1>Bienvenue</h1>
          <p>Connectez-vous à votre espace RouteVie.</p>
        </div>

        {/* FORM */}

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-form__heading">
            <h2>
              {isRegister
                ? "Créer un compte hôpital"
                : "Connexion administrateur"}
            </h2>

            <p>
              {isRegister
                ? "Enregistrez votre établissement sur RouteVie."
                : "Accédez à l'espace de supervision de votre hôpital."}
            </p>
          </div>

          {/* HOSPITAL REGISTRATION FIELDS */}

          {isRegister && (
            <>
              <div className="login-field">
                <label htmlFor="hospital-name">Nom de l'hôpital</label>

                <div className="login-field__input-wrapper">
                  <Hospital size={17} className="login-field__icon" />

                  <input
                    id="hospital-name"
                    name="nom_hopital"
                    type="text"
                    value={form.nom_hopital}
                    onChange={handleChange}
                    placeholder="Nom de votre établissement"
                    autoComplete="organization"
                    required
                  />
                </div>
              </div>

              <div className="login-field">
                <label htmlFor="hospital-address">Adresse</label>

                <div className="login-field__input-wrapper">
                  <MapPin size={17} className="login-field__icon" />

                  <input
                    id="hospital-address"
                    name="adresse"
                    type="text"
                    value={form.adresse}
                    onChange={handleChange}
                    placeholder="Adresse de l'hôpital"
                    autoComplete="street-address"
                    required
                  />
                </div>
              </div>

              <div className="login-field">
                <label htmlFor="hospital-city">Ville</label>

                <div className="login-field__input-wrapper">
                  <Building2 size={17} className="login-field__icon" />

                  <input
                    id="hospital-city"
                    name="ville"
                    type="text"
                    value={form.ville}
                    onChange={handleChange}
                    placeholder="Ville"
                    autoComplete="address-level2"
                    required
                  />
                </div>
              </div>
            </>
          )}

          {/* HOSPITAL EMAIL */}

          <div className="login-field">
            <label htmlFor="login-email">Adresse e-mail</label>

            <div className="login-field__input-wrapper">
              <Mail size={17} className="login-field__icon" />

              <input
                id="login-email"
                name="email_compte"
                type="email"
                value={form.email_compte}
                onChange={handleChange}
                placeholder="exemple@hopital.ma"
                autoComplete="email"
                required
              />
            </div>
          </div>

          {/* PASSWORD */}

          <div className="login-field">
            <label htmlFor="login-password">Mot de passe</label>

            <div className="login-field__input-wrapper">
              <LockKeyhole size={17} className="login-field__icon" />

              <input
                id="login-password"
                name="password"
                type="password"
                value={form.password}
                onChange={handleChange}
                placeholder="Saisissez votre mot de passe"
                autoComplete={isRegister ? "new-password" : "current-password"}
                required
              />
            </div>
          </div>

          {/* CONFIRM PASSWORD */}

          {isRegister && (
            <div className="login-field">
              <label htmlFor="confirm-password">
                Confirmer le mot de passe
              </label>

              <div className="login-field__input-wrapper">
                <LockKeyhole size={17} className="login-field__icon" />

                <input
                  id="confirm-password"
                  name="confirmPassword"
                  type="password"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  placeholder="Confirmez votre mot de passe"
                  autoComplete="new-password"
                  required
                />
              </div>
            </div>
          )}

          {/* ERROR */}

          {error && (
            <p className="login-form__error" role="alert">
              {error}
            </p>
          )}

          {/* SUBMIT */}

          <button
            type="submit"
            className="login-form__submit"
            disabled={loading}
          >
            <span>
              {loading
                ? "Veuillez patienter..."
                : isRegister
                  ? "Créer le compte"
                  : "Se connecter"}
            </span>

            {!loading && <ArrowRight size={17} />}
          </button>

          {/* HOSPITAL MODE SWITCH */}

          <div className="login-form__switch">
            {isRegister ? (
              <>
                <span>Vous avez déjà un compte ?</span>

                <button type="button" onClick={() => handleModeChange("login")}>
                  Se connecter
                </button>
              </>
            ) : (
              <>
                <span>Votre hôpital n'est pas encore inscrit ?</span>

                <button
                  type="button"
                  onClick={() => handleModeChange("register")}
                >
                  Créer un compte
                </button>
              </>
            )}
          </div>
        </form>

        {/* CARREFOUR ACCESS */}

        {showCarrefourAccess && (
          <button
            type="button"
            className="login-carrefour-access"
            onClick={() => onCarrefourAccess?.()}
          >
            <span>Accéder à la gestion des carrefours</span>
            <ArrowRight size={17} />
          </button>
        )}

        {/* FOOTER */}

        <div className="login-footer">
          <span>Accès réservé aux utilisateurs autorisés.</span>
        </div>
      </section>
    </main>
  );
}

export default Login;
