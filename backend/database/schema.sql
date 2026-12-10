USE routevie;


-- =====================================================
-- 1. HOPITAL
-- =====================================================

CREATE TABLE hopital (

    id_hopital INT UNSIGNED AUTO_INCREMENT,

    nom_hopital VARCHAR(120) NOT NULL,
    adresse VARCHAR(255) NOT NULL,
    ville VARCHAR(100) NOT NULL,

    email_compte VARCHAR(254) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,

    CONSTRAINT pk_hopital
        PRIMARY KEY (id_hopital),

    CONSTRAINT uq_hopital_email
        UNIQUE (email_compte)

) ENGINE=InnoDB;

-- =====================================================
-- 2. COMPTEUR_IDENTIFIANT
-- =====================================================

CREATE TABLE compteur_identifiant (

    id_hopital INT UNSIGNED NOT NULL,

    type_entite ENUM(
        'AMBULANCE',
        'CHAUFFEUR'
    ) NOT NULL,

    dernier_id INT UNSIGNED NOT NULL DEFAULT 0,

    CONSTRAINT pk_compteur_identifiant
        PRIMARY KEY (id_hopital, type_entite),

    CONSTRAINT fk_compteur_hopital
        FOREIGN KEY (id_hopital)
        REFERENCES hopital(id_hopital)
        ON UPDATE CASCADE
        ON DELETE RESTRICT

) ENGINE=InnoDB;


-- =====================================================
-- 3. AMBULANCE
-- =====================================================

CREATE TABLE ambulance (

    id_ambulance INT UNSIGNED NOT NULL,

    matricule VARCHAR(50) NOT NULL,

    disponibilite ENUM(
        'DISPONIBLE',
        'NON_DISPONIBLE'
    ) NOT NULL DEFAULT 'DISPONIBLE',

    statut_connexion ENUM(
        'EN_LIGNE',
        'HORS_LIGNE'
    ) NOT NULL DEFAULT 'HORS_LIGNE',

    latitude DECIMAL(10,7) NULL,
    longitude DECIMAL(10,7) NULL,

    id_hopital INT UNSIGNED NOT NULL,

    CONSTRAINT pk_ambulance
        PRIMARY KEY (id_hopital, id_ambulance),

    CONSTRAINT uq_ambulance_matricule
        UNIQUE (matricule),

    CONSTRAINT chk_ambulance_latitude
        CHECK (
            latitude IS NULL
            OR latitude BETWEEN -90 AND 90
        ),

    CONSTRAINT chk_ambulance_longitude
        CHECK (
            longitude IS NULL
            OR longitude BETWEEN -180 AND 180
        ),

    CONSTRAINT fk_ambulance_hopital
        FOREIGN KEY (id_hopital)
        REFERENCES hopital(id_hopital)
        ON UPDATE CASCADE
        ON DELETE RESTRICT

) ENGINE=InnoDB;

-- =====================================================
-- 4. CHAUFFEUR
-- =====================================================

CREATE TABLE chauffeur (

    id_chauffeur INT UNSIGNED NOT NULL,

    nom VARCHAR(100) NOT NULL,
    prenom VARCHAR(100) NOT NULL,

    cin VARCHAR(30) NOT NULL,
    telephone VARCHAR(25) NOT NULL,

    id_hopital INT UNSIGNED NOT NULL,

    CONSTRAINT pk_chauffeur
        PRIMARY KEY (id_hopital, id_chauffeur),

    CONSTRAINT uq_chauffeur_cin
        UNIQUE (cin),

    CONSTRAINT fk_chauffeur_hopital
        FOREIGN KEY (id_hopital)
        REFERENCES hopital(id_hopital)
        ON UPDATE CASCADE
        ON DELETE RESTRICT

) ENGINE=InnoDB;


-- =====================================================
-- 5. MISSION
-- =====================================================

CREATE TABLE mission (

    id_mission INT UNSIGNED AUTO_INCREMENT,

    urgence ENUM(
        'NORMALE',
        'CRITIQUE'
    ) NOT NULL,

    date_debut DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    date_fin DATETIME NULL,

    statut_mission ENUM(
        'EN_COURS',
        'TERMINEE'
    ) NOT NULL DEFAULT 'EN_COURS',

    id_hopital INT UNSIGNED NOT NULL,
    id_ambulance INT UNSIGNED NOT NULL,

    CONSTRAINT pk_mission
        PRIMARY KEY (id_mission),

    CONSTRAINT chk_mission_dates
        CHECK (
            date_fin IS NULL
            OR date_fin >= date_debut
        ),

    CONSTRAINT fk_mission_ambulance
        FOREIGN KEY (id_hopital, id_ambulance)
        REFERENCES ambulance(id_hopital, id_ambulance)
        ON UPDATE CASCADE
        ON DELETE RESTRICT

) ENGINE=InnoDB;


-- =====================================================
-- 5. CARREFOUR
-- =====================================================

CREATE TABLE carrefour (

    id_carrefour INT UNSIGNED AUTO_INCREMENT,

    nom_carrefour VARCHAR(150) NOT NULL,

    CONSTRAINT pk_carrefour
        PRIMARY KEY (id_carrefour)

) ENGINE=InnoDB;


-- =====================================================
-- 6. FEU_TRICOLORE
-- =====================================================

CREATE TABLE feu_tricolore (

    id_feu INT UNSIGNED AUTO_INCREMENT,

    latitude DECIMAL(10,7) NOT NULL,
    longitude DECIMAL(10,7) NOT NULL,

    sens ENUM(
        'NORD',
        'SUD',
        'EST',
        'OUEST'
    ) NOT NULL,

    latmin DECIMAL(10,7) NOT NULL,
    latmax DECIMAL(10,7) NOT NULL,

    longmin DECIMAL(10,7) NOT NULL,
    longmax DECIMAL(10,7) NOT NULL,

    temps_feu INT UNSIGNED NOT NULL,

    id_carrefour INT UNSIGNED NULL,

    CONSTRAINT pk_feu_tricolore
        PRIMARY KEY (id_feu),

    CONSTRAINT chk_feu_latitude
        CHECK (latitude BETWEEN -90 AND 90),

    CONSTRAINT chk_feu_longitude
        CHECK (longitude BETWEEN -180 AND 180),

    CONSTRAINT chk_feu_latmin
        CHECK (latmin BETWEEN -90 AND 90),

    CONSTRAINT chk_feu_latmax
        CHECK (latmax BETWEEN -90 AND 90),

    CONSTRAINT chk_feu_longmin
        CHECK (longmin BETWEEN -180 AND 180),

    CONSTRAINT chk_feu_longmax
    CHECK (longmax BETWEEN -180 AND 180),

    CONSTRAINT chk_feu_zone_latitude
        CHECK (latmin <= latmax),

    CONSTRAINT chk_feu_zone_longitude
        CHECK (longmin <= longmax),

    CONSTRAINT chk_temps_feu
        CHECK (temps_feu > 0),

    CONSTRAINT fk_feu_carrefour
        FOREIGN KEY (id_carrefour)
        REFERENCES carrefour(id_carrefour)
        ON UPDATE CASCADE
        ON DELETE SET NULL

) ENGINE=InnoDB;


-- =====================================================
-- 7. HISTORIQUE
-- =====================================================

CREATE TABLE historique (

    id_mission INT UNSIGNED NOT NULL,
    id_feu INT UNSIGNED NOT NULL,

    heure_passage DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    led_verte_active BOOLEAN NOT NULL
        DEFAULT FALSE,

    CONSTRAINT pk_historique
        PRIMARY KEY (id_mission, id_feu),

    CONSTRAINT fk_historique_mission
        FOREIGN KEY (id_mission)
        REFERENCES mission(id_mission)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_historique_feu
        FOREIGN KEY (id_feu)
        REFERENCES feu_tricolore(id_feu)
        ON UPDATE CASCADE
        ON DELETE RESTRICT

) ENGINE=InnoDB;
