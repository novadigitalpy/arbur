-- M1 · 9/9 (a) · Buckets de Storage y sus políticas.
-- Convención de rutas: <perfil_id>/<archivo>. Lo privado se firma con URL de corta duración.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatares',         'avatares',         true,  2097152,  array['image/jpeg','image/png','image/webp']),
  ('trabajos',         'trabajos',         true,  5242880,  array['image/jpeg','image/png','image/webp']),
  ('pedidos-adjuntos', 'pedidos-adjuntos', false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('verificaciones',   'verificaciones',   false, 5242880,  array['image/jpeg','image/png','image/webp','application/pdf']),
  ('comprobantes',     'comprobantes',     false, 5242880,  array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;

-- avatares / trabajos (públicos): leer cualquiera; escribir solo en la carpeta propia.
create policy "avatares_escribir" on storage.objects for all to authenticated
  using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatares_leer" on storage.objects for select to anon, authenticated
  using (bucket_id = 'avatares');

create policy "trabajos_escribir" on storage.objects for all to authenticated
  using (bucket_id = 'trabajos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'trabajos' and (storage.foldername(name))[1] = (select auth.uid())::text
              and exists (select 1 from public.profesionales where perfil_id = (select auth.uid())));
create policy "trabajos_leer" on storage.objects for select to anon, authenticated
  using (bucket_id = 'trabajos');

-- pedidos-adjuntos (privado): el dueño de la carpeta, y quien ya puede ver el pedido/mensaje que lo referencia.
create policy "adjuntos_subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'pedidos-adjuntos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "adjuntos_leer" on storage.objects for select to authenticated
  using (bucket_id = 'pedidos-adjuntos' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select private.es_admin())
    or exists (select 1 from public.pedidos p where name = any (p.fotos))      -- RLS de pedidos aplica
    or exists (select 1 from public.mensajes m where m.adjunto_path = name)));  -- RLS de mensajes aplica
create policy "adjuntos_borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'pedidos-adjuntos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- verificaciones (cédula, antecedentes) y comprobantes de pago: dueño + admin. Nunca públicos.
create policy "docs_subir" on storage.objects for insert to authenticated
  with check (bucket_id in ('verificaciones', 'comprobantes')
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "docs_leer" on storage.objects for select to authenticated
  using (bucket_id in ('verificaciones', 'comprobantes')
         and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.es_admin())));
