-- Velo: verotusarvo- ja autoverolaskennan tietokantamalli (SQLite).
-- Nykyinen tuotanto toimii JSON-tiedostoilla (data/*.json), joten tätä ei tarvita ennen kuin Nettiauto-dataa on kymmeniä tuhansia rivejä.
-- Silloin: tools/valuation.mjs lukee samat kentät näistä tauluista JSONin sijaan.

-- Mallinimien normalisointi: "Ford F-150", "F150" ja "F 150" -> model_key FORD|F150.
-- norm = isot kirjaimet, vain A–Z ja 0–9 (sama funktio kuin tools/valuation.mjs: norm()).
CREATE TABLE model_alias (
  make_norm   TEXT NOT NULL,          -- esim. FORD
  alias_norm  TEXT NOT NULL,          -- esim. F150LARIAT, 300C
  model_norm  TEXT NOT NULL,          -- kanoninen, esim. F150, 300
  PRIMARY KEY (make_norm, alias_norm)
) WITHOUT ROWID;

-- 1) Verohallinnon toteutuneet päätökset (avoin data, ~417 000 riviä)
CREATE TABLE vero_decisions (
  id                     INTEGER PRIMARY KEY,
  model_key              TEXT NOT NULL,   -- make_norm|model_norm
  make TEXT, model TEXT, model_variant TEXT, body_type TEXT,
  fuel_class             TEXT NOT NULL CHECK (fuel_class IN ('B','D','HYB','EV')),
  transmission TEXT, drive_class TEXT CHECK (drive_class IN ('2WD','4WD')),
  power_kw               INTEGER,
  co2_g_km               INTEGER,
  first_registration     TEXT NOT NULL,   -- ISO-päivä
  taxation_date          TEXT NOT NULL,
  mileage_km             INTEGER,
  taxable_value_eur      REAL NOT NULL,
  car_tax_eur            REAL,
  tax_pct                REAL
);
CREATE INDEX vd_match ON vero_decisions (model_key, fuel_class, power_kw, first_registration);
CREATE INDEX vd_recent ON vero_decisions (model_key, taxation_date);

-- 2) Suomen markkinadata (Nettiauto, Apify)
CREATE TABLE fi_market_listings (
  ad_id         TEXT PRIMARY KEY,
  model_key     TEXT NOT NULL,
  make TEXT, model TEXT, trim TEXT,
  year          INTEGER NOT NULL,
  mileage_km    INTEGER,
  price_eur     REAL NOT NULL,
  fuel_class    TEXT NOT NULL,
  transmission TEXT, drive_class TEXT,
  power_kw      INTEGER,
  vehicle_class TEXT CHECK (vehicle_class IN ('henkiloauto','pakettiauto','kuorma-auto')),
  seller        TEXT,
  url           TEXT,
  scraped_at    TEXT NOT NULL,
  removed_at    TEXT                     -- ilmoitus poistunut (myyty) -> hyödyllinen toteutuneen hinnan arvioon
);
CREATE INDEX fi_match ON fi_market_listings (model_key, fuel_class, year, mileage_km);

-- 3) Arvioitavat USA-autot (NHTSA vPIC -rikastus)
CREATE TABLE us_listings (
  vin           TEXT PRIMARY KEY,
  model_key     TEXT NOT NULL,
  make TEXT, model TEXT, trim TEXT,
  year          INTEGER NOT NULL,
  mileage_miles INTEGER,
  mileage_km    INTEGER GENERATED ALWAYS AS (CAST(ROUND(mileage_miles * 1.60934) AS INTEGER)) VIRTUAL,
  fuel_class    TEXT, engine_cc INTEGER, power_kw INTEGER, drive_class TEXT,
  gvwr_kg       INTEGER,                 -- kokonaismassa: > 3 500 kg = N2 (ei autoveroa)
  seat_rows     INTEGER,                 -- 1 = alennetun pakettiautoveron mahdollisuus
  body_type     TEXT,
  us_price_usd  REAL,
  title_status  TEXT CHECK (title_status IN ('Clean','Salvage','Rebuilt','Other')),
  state         TEXT,
  seen_at       TEXT
);
CREATE INDEX us_model ON us_listings (model_key, year);

-- Laskennan tulos (tools/valuation.mjs: valuate())
CREATE TABLE valuations (
  vin               TEXT NOT NULL REFERENCES us_listings(vin),
  computed_at       TEXT NOT NULL,
  vehicle_class     TEXT CHECK (vehicle_class IN ('BEV','N2','N1R','N1','M1')),
  taxable_value_eur REAL,
  tier              INTEGER CHECK (tier IN (1,2,3)),
  reliability       TEXT CHECK (reliability IN ('HIGH','MEDIUM','ESTIMATED')),
  n_tier1 INTEGER, n_tier2 INTEGER,
  car_tax_pct       REAL,
  car_tax_eur       REAL,
  landed_total_eur  REAL,
  breakdown_json    TEXT NOT NULL,       -- koko JSON-erittely
  PRIMARY KEY (vin, computed_at)
);
