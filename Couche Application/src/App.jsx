import { useEffect, useState } from "react";
import { io } from "socket.io-client";

import Login from "./pages/auth/Login";
import AmbulanceIdentification from "./pages/auth/AmbulanceIdentification";
import MainLayout from "./components/layout/MainLayout";

import Dashboard from "./pages/hospital/Dashboard";
import Ambulances from "./pages/hospital/Ambulances";
import LiveMap from "./pages/hospital/LiveMap";
import Missions from "./pages/hospital/Missions";
import Historique from "./pages/Historique/Historique";
import Chauffeurs from "./pages/hospital/Chauffeurs";
import Settings from "./pages/hospital/Settings";

import CarrefourManagement from "./pages/carrefour/CarrefourManagement";

import AmbulanceInterface from "./pages/ambulance/AmbulanceInterface";

import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:3000";

function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [activePage, setActivePage] = useState("dashboard");
  const [socket, setSocket] = useState(null);

  const [showCarrefourPage, setShowCarrefourPage] = useState(false);

  // ==========================================
  // SOCKET CONNECTION
  // ==========================================

  useEffect(() => {
    if (
      !currentUser?.token ||
      !["hospital", "ambulance"].includes(currentUser.role)
    ) {
      setSocket(null);
      return;
    }

    const userSocket = io(SOCKET_URL, {
      auth: {
        token: currentUser.token,
      },
    });

    // Make the socket available immediately.
    setSocket(userSocket);

    userSocket.on("connect", () => {
      console.log(`${currentUser.role} connected to Socket.IO.`);
    });

    userSocket.on("connect_error", (error) => {
      console.error("Socket.IO connection error:", error.message);
    });

    return () => {
      userSocket.disconnect();

      setSocket((currentSocket) =>
        currentSocket === userSocket ? null : currentSocket,
      );
    };
  }, [currentUser?.role, currentUser?.token]);

  // ==========================================
  // LOGIN
  // ==========================================

  function handleLogin(user) {
    setCurrentUser(user);
    setActivePage("dashboard");
    setShowCarrefourPage(false);
  }

  // ==========================================
  // CARREFOUR ACCESS
  // ==========================================

  function handleCarrefourAccess() {
    setShowCarrefourPage(true);
  }

  function handleCarrefourBack() {
    setShowCarrefourPage(false);
  }

  // ==========================================
  // LOGOUT
  // ==========================================

  async function handleLogout() {
    const user = currentUser;

    if (user?.role === "ambulance" && user.token) {
      try {
        const response = await fetch(`${API_URL}/auth/driver/logout`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${user.token}`,
          },
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data.message || "Impossible de fermer la session.");
        }
      } catch (error) {
        console.error("Driver logout error:", error);

        window.alert(
          "La déconnexion n'a pas pu être enregistrée. Vérifiez votre connexion et réessayez.",
        );

        return;
      }
    }

    setCurrentUser(null);
    setActivePage("dashboard");
    setShowCarrefourPage(false);
  }

  // ==========================================
  // HOSPITAL PAGE SELECTION
  // ==========================================

  function renderHospitalPage() {
    switch (activePage) {
      case "dashboard":
        return (
          <Dashboard
            token={currentUser.token}
            socket={socket}
            onNavigate={setActivePage}
          />
        );

      case "ambulances":
        return <Ambulances token={currentUser.token} socket={socket} />;

      case "chauffeurs":
        return <Chauffeurs token={currentUser.token} />;

      case "map":
        return <LiveMap token={currentUser.token} socket={socket} />;

      case "missions":
        return <Missions token={currentUser.token} socket={socket} />;

      case "historique":
        return <Historique token={currentUser.token} socket={socket} />;

      case "settings":
        return <Settings token={currentUser.token} />;

      default:
        return (
          <Dashboard
            token={currentUser.token}
            socket={socket}
            onNavigate={setActivePage}
          />
        );
    }
  }

  // ==========================================
  // CARREFOUR MANAGEMENT
  // ==========================================

  if (showCarrefourPage) {
    return <CarrefourManagement onBack={handleCarrefourBack} />;
  }

  // ==========================================
  // AUTHENTICATION ENTRY POINTS
  // ==========================================

  if (!currentUser) {
    const isAmbulanceTerminal =
      window.location.pathname.replace(/\/+$/, "") === "/ambulance";

    // Dedicated ambulance terminal.
    if (isAmbulanceTerminal) {
      return <AmbulanceIdentification onLogin={handleLogin} />;
    }

    // Hospital login and registration.
    return (
      <Login onLogin={handleLogin} onCarrefourAccess={handleCarrefourAccess} />
    );
  }

  // ==========================================
  // AMBULANCE INTERFACE
  // ==========================================

  if (currentUser.role === "ambulance") {
    return (
      <AmbulanceInterface
        token={currentUser.token}
        ambulanceId={
          currentUser.ambulance?.matricule || currentUser.ambulanceId || ""
        }
        ambulance={currentUser.ambulance}
        driver={currentUser.driver}
        onLogout={handleLogout}
        socket={socket}
      />
    );
  }

  // ==========================================
  // HOSPITAL INTERFACE
  // ==========================================

  return (
    <div className="app-root">
      <MainLayout
        activePage={activePage}
        onNavigate={setActivePage}
        onLogout={handleLogout}
      >
        {renderHospitalPage()}
      </MainLayout>
    </div>
  );
}

export default App;
