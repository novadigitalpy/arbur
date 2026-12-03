-- Completa legacy_fixture.sql con el resto del esquema anterior en su estado VULNERABLE, reconstruido de los hallazgos C1–C5 de la
-- auditoría M0 (ARBURT_ARQUITECTURA.md §13). NO es un volcado real de producción: sirve para probar que la migración M10 los cierra.
create table public.professionals (id uuid primary key default gen_random_uuid(), user_id uuid, business_name text, is_verified boolean not null default false, phone text, whatsapp text);
create table public.service_requests (id uuid primary key default gen_random_uuid(), client_id uuid, professional_id uuid, status text not null default 'pending', notes text);
create table public.reviews (id uuid primary key default gen_random_uuid(), request_id uuid unique, client_id uuid, professional_id uuid, rating int check (rating between 1 and 5), comment text);
create table public.professional_photos (id uuid primary key default gen_random_uuid(), professional_id uuid, url text);
create view public.professional_profiles_public as select id, user_id, business_name, professional_name, description from public.professional_profiles;
alter table public.profiles enable row level security; alter table public.professionals enable row level security; alter table public.professional_profiles enable row level security;
alter table public.professional_services enable row level security; alter table public.services enable row level security; alter table public.categories enable row level security;
alter table public.service_requests enable row level security; alter table public.reviews enable row level security; alter table public.professional_photos enable row level security;
-- C1: el propio usuario edita su fila completa (incluido role). C2: idem is_verified. C3: lectura pública de toda la fila. C4: sin límite de columnas ni estado. C5: insert abierto.
create policy upd_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy upd_own on public.professionals for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy ins_own on public.professionals for insert to authenticated with check (user_id = auth.uid());
create policy read_all on public.professional_profiles for select to anon, authenticated using (true);
create policy upd_any on public.service_requests for update to authenticated using (client_id = auth.uid() or professional_id = auth.uid()) with check (true);
create policy ins_any on public.reviews for insert to authenticated with check (client_id = auth.uid());
create policy ins_open on public.services for insert to authenticated with check (true);
create policy read_cat on public.categories for select to anon, authenticated using (true);
grant select on public.professional_profiles_public to anon, authenticated;
insert into public.professionals (user_id, business_name, phone, whatsapp) values ('11111111-aaaa-aaaa-aaaa-000000000002', 'Detailing', '0981000002', '0981000002');
