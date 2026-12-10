import { useState } from "react";

import {
  Fingerprint,
  LoaderCircle,
  AlertCircle,
  ArrowRight,
} from "lucide-react";

import BrandLogo from "../../components/common/BrandLogo";

import "./Login.css";
import "./AmbulanceIdentification.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

// Temporary identification result supplied by the ambulance device.

const MOCK_AMBULANCE_IDENTIFICATION = {
  id_hopital: 1,
  id_ambulance: 2,
  id_chauffeur: 2,
};

// ==========================================
// SEND IDENTIFICATION REQUEST
// ==========================================

async function identifyAmbulance() {
  const response = await fetch(`${API_URL}/auth/ambulance/connect`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(MOCK_AMBULANCE_IDENTIFICATION),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Impossible d'identifier cette ambulance.");
  }

  if (!data.token) {
    throw new Error("Le serveur n'a pas retourné de jeton d'authentification.");
  }

  return data;
}

// ==========================================
// AMBULANCE IDENTIFICATION PAGE
// ==========================================

function AmbulanceIdentification({ onLogin }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // ==========================================
  // SIMULATE FINGERPRINT IDENTIFICATION
  // ==========================================

  async function handleIdentification() {
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const data = await identifyAmbulance();

      onLogin?.({
        role: "ambulance",
        token: data.token,
        hospital: data.hospital || null,
        driver: data.driver || null,
        ambulance: data.ambulance || null,
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <main className="login-page ambulance-terminal-page">
      <section className="login-card ambulance-terminal-card">
        {/* BRAND */}

        <div className="login-brand">
          <div className="login-brand__icon">
            <BrandLogo className="login-brand__logo" size={24} />
          </div>

          <span className="login-brand__name">RouteVie</span>
        </div>

        {/* IDENTIFICATION */}

        <div className="ambulance-terminal__content">
          <div className="ambulance-terminal__icon">
            <Fingerprint size={42} strokeWidth={1.6} />
          </div>

          <div className="ambulance-terminal__heading">
            <h1>Identification du chauffeur</h1>

            <p>
              Veuillez placer votre doigt sur le capteur pour accéder à
              l'interface de l'ambulance.
            </p>
          </div>

          {/* IDENTIFICATION STATUS */}

          {loading ? (
            <div className="ambulance-terminal__status" role="status">
              <LoaderCircle size={17} className="ambulance-terminal__spinner" />

              <span>Vérification de l'identification...</span>
            </div>
          ) : error ? (
            <div
              className="ambulance-terminal__status ambulance-terminal__status--error"
              role="alert"
            >
              <AlertCircle size={17} />

              <span>{error}</span>
            </div>
          ) : (
            <div className="ambulance-terminal__status" role="status">
              <Fingerprint size={17} />

              <span>En attente de l'identification...</span>
            </div>
          )}

          {/* TEMPORARY SIMULATION BUTTON */}

          <button
            type="button"
            className="ambulance-terminal__button"
            onClick={handleIdentification}
            disabled={loading}
          >
            <span>
              {loading
                ? "Identification en cours..."
                : "Simuler l'identification"}
            </span>

            {!loading && <ArrowRight size={17} />}
          </button>

          {error && (
            <p className="ambulance-terminal__hint">
              Vérifiez les identifiants et réessayez.
            </p>
          )}
        </div>

        {/* FOOTER */}

        <div className="login-footer">
          <span>RouteVie · Terminal ambulance</span>
        </div>
      </section>
    </main>
  );
}

export default AmbulanceIdentification;
