DO $$ BEGIN CREATE ROLE lsm NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT lsm TO CURRENT_USER;
CREATE TABLE IF NOT EXISTS vehicles(id text primary key, v jsonb NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS hashes ON vehicles ((v->>'hash'));
CREATE TABLE IF NOT EXISTS users(id uuid primary key default gen_random_uuid(), login text unique not null, rp text not null, pass text not null, role text not null default 'Client', rate int default 5 check(rate between 0 and 100));
CREATE TABLE IF NOT EXISTS sessions(token text primary key, owner uuid references users, expires timestamptz not null);
CREATE TABLE IF NOT EXISTS orders(id uuid primary key default gen_random_uuid(), owner uuid references users, rp text not null, vehicle text references vehicles, label text not null, options jsonb not null, amount int check(amount>0), status text not null, stamp timestamptz default now(), seller uuid references users, commission int, plate text unique, request uuid not null, unique(owner,request));
CREATE TABLE IF NOT EXISTS favorites(owner uuid references users, vehicle text references vehicles,primary key(owner,vehicle));
CREATE TABLE IF NOT EXISTS configs(owner uuid references users, vehicle text references vehicles, options jsonb not null,primary key(owner,vehicle));
CREATE TABLE IF NOT EXISTS appointments(id uuid primary key default gen_random_uuid(),owner uuid references users,rp text not null, subject text not null, slot timestamptz not null, state text default 'Demandé',seller uuid references users,unique(owner,slot));
CREATE TABLE IF NOT EXISTS audit(seq bigserial primary key,actor uuid,action text, detail jsonb,stamp timestamptz default now());
CREATE TABLE IF NOT EXISTS settings(id int primary key, mode text default 'Réservation RP');
INSERT INTO settings(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS events(nonce text primary key,stamp timestamptz default now());
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO lsm;
GRANT SELECT ON vehicles,settings TO lsm;
GRANT INSERT,UPDATE ON vehicles,settings TO lsm;
GRANT SELECT,INSERT,UPDATE ON orders,appointments TO lsm;
GRANT SELECT,INSERT,UPDATE,DELETE ON configs,favorites TO lsm;
GRANT SELECT(id,login,rp,role,rate),UPDATE(role,rate,rp) ON users TO lsm;
GRANT INSERT,SELECT ON audit TO lsm;
GRANT USAGE ON SEQUENCE audit_seq_seq TO lsm;
CREATE OR REPLACE FUNCTION uid() returns uuid language sql stable as $$SELECT nullif(current_setting('app.uid',true),'')::uuid$$;
CREATE OR REPLACE FUNCTION staff() returns boolean language sql stable as $$SELECT current_setting('app.role',true) in ('Admin','Directeur','Manager','Vendeur')$$;
DO $$ DECLARE t text; BEGIN
FOREACH t IN ARRAY ARRAY['orders','appointments','configs','favorites','vehicles','audit','users','settings'] LOOP
 EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('DROP POLICY IF EXISTS access ON %I',t);
END LOOP;
END $$;
CREATE POLICY access ON orders FOR ALL TO lsm USING (owner=uid() or staff()) WITH CHECK(owner=uid() or staff());
CREATE POLICY access ON appointments FOR ALL TO lsm USING(owner=uid() or staff()) WITH CHECK(owner=uid() or staff());
CREATE POLICY access ON configs TO lsm USING(owner=uid());
CREATE POLICY access ON favorites TO lsm USING(owner=uid());
CREATE POLICY access ON vehicles TO lsm USING((v->>'published')::boolean or staff()) WITH CHECK(staff() or (uid() is not null and (v->>'published')::boolean));
CREATE POLICY access ON users TO lsm USING(id=uid() or staff());
CREATE POLICY access ON settings TO lsm USING(true) WITH CHECK(current_setting('app.role',true)='Admin');
CREATE POLICY access ON audit FOR SELECT TO lsm USING(current_setting('app.role',true)='Admin');
DROP POLICY IF EXISTS record_event ON audit;
CREATE POLICY record_event ON audit FOR INSERT TO lsm WITH CHECK(actor=uid());
-- Seule l'administration peut toucher aux rôles et aux commissions.
DROP POLICY IF EXISTS access ON users;
CREATE POLICY access ON users TO lsm USING(id=uid() or staff()) WITH CHECK(current_setting('app.role',true)='Admin' and id<>uid());
DROP POLICY IF EXISTS access ON appointments;
CREATE POLICY access ON appointments TO lsm USING(owner=uid() or staff()) WITH CHECK(staff() or (owner=uid() and state='Demandé' and seller is null));

-- Limite la surface d'écriture du rôle client en plus des contrôles de l'API.
CREATE OR REPLACE FUNCTION guard_write() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF current_user='lsm' AND NOT staff() THEN
  IF TG_TABLE_NAME='vehicles' THEN
   IF TG_OP='INSERT' OR NEW.id<>OLD.id OR NEW.v-'stock' IS DISTINCT FROM OLD.v-'stock'
    OR abs((NEW.v->>'stock')::int-(OLD.v->>'stock')::int)<>1 OR (NEW.v->>'stock')::int<0
    THEN RAISE EXCEPTION 'Stock uniquement'; END IF;
  ELSIF TG_TABLE_NAME='orders' THEN
   IF TG_OP='INSERT' THEN
    IF NEW.status<>'Réservée' OR NEW.seller IS NOT NULL OR NEW.plate IS NOT NULL OR NEW.commission IS NOT NULL THEN RAISE EXCEPTION 'Réservation uniquement'; END IF;
   ELSIF OLD.status NOT IN ('Réservée','Acceptée','En attente de paiement') OR NEW.status<>'Annulée' OR to_jsonb(OLD)-'status' IS DISTINCT FROM to_jsonb(NEW)-'status'
    THEN RAISE EXCEPTION 'Annulation uniquement'; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER protect_inventory BEFORE INSERT OR UPDATE ON vehicles FOR EACH ROW EXECUTE FUNCTION guard_write();
CREATE OR REPLACE TRIGGER protect_orders BEFORE INSERT OR UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION guard_write();
CREATE INDEX IF NOT EXISTS order_owner ON orders(owner,stamp);
CREATE INDEX IF NOT EXISTS appointment_owner ON appointments(owner,slot);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS vehicle_media (name text primary key, bytes bytea not null);
