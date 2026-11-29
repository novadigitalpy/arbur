-- Réplica del esquema ANTERIOR (según la auditoría de M0) con los datos reales sustituidos por ficticios.
create table public.categories (id uuid primary key default gen_random_uuid(), name text not null, slug text not null, description text, icon text, created_at timestamptz not null default now());
create table public.services (id uuid primary key default gen_random_uuid(), category_id uuid not null references public.categories(id), name text not null, slug text not null, description text, created_at timestamptz not null default now());
create table public.profiles (id uuid primary key, full_name text, phone text, avatar_url text, role text not null default 'client', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.professional_profiles (id uuid primary key default gen_random_uuid(), user_id uuid not null unique, business_name text, professional_name text, description text, category text, phone text, whatsapp text, country text default 'Paraguay', department text, city text, neighborhood text, address text, latitude double precision, longitude double precision, profile_image_url text, is_available boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.professional_services (professional_id uuid not null, service_id uuid not null, price_from numeric, price_to numeric, description text, created_at timestamptz not null default now(), category text, is_available boolean default true, name text, price numeric);

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.profiles (id, full_name, phone, role) values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone', 'client');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
grant execute on function public.handle_new_user() to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
 ('11111111-aaaa-aaaa-aaaa-000000000001','dave@ejemplo.py','{"full_name":"Jorge David Gonzalez Espinola","phone":"0981000001"}'),
 ('11111111-aaaa-aaaa-aaaa-000000000002','u2@ejemplo.py','{"full_name":"Usuario Dos"}'),
 ('11111111-aaaa-aaaa-aaaa-000000000003','u3@ejemplo.py','{}'),
 ('11111111-aaaa-aaaa-aaaa-000000000004','u4@ejemplo.py','{"full_name":"Cuatro"}');
insert into public.categories (name, slug) values ('Automotriz','automotriz');
insert into public.services (category_id, name, slug) select id, 'Detailing', 'detailing-1' from public.categories;
insert into public.professional_profiles (user_id, business_name, professional_name, description, category, phone, whatsapp, department, city, profile_image_url)
values ('11111111-aaaa-aaaa-aaaa-000000000001','Detailing','Jorge David Gonzalez Espinola','Lavado y pulido a domicilio','automotriz','0981000001','0981000001','Itapua','Ciudad del Este','https://externo/foto.jpg');
insert into public.professional_services (professional_id, service_id, name, price, category, is_available, description)
select '11111111-aaaa-aaaa-aaaa-000000000001', s.id, v.n, v.p, 'automotriz', true, 'desc'
from public.services s, (values ('Detailing', 449997), ('PULIDO', 500000)) v(n,p);
