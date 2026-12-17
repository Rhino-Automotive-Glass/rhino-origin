-- e2e seed: local test users (one per role) and one sheet owned by another
-- editor. Loaded by scripts/e2e-db.sh into a LOCAL Supabase only.
--
-- Every account's password is 'e2e-local-password' (local only).
--
--   e2e-editor@example.test   editor             00000000-0000-4000-8000-0000000000e1
--   e2e-editor2@example.test  editor             00000000-0000-4000-8000-0000000000e2
--   e2e-qa@example.test       quality_assurance  00000000-0000-4000-8000-0000000000e3
--   e2e-admin@example.test    admin              00000000-0000-4000-8000-0000000000e4
--   e2e-viewer@example.test   viewer             00000000-0000-4000-8000-0000000000e5

DO $$
DECLARE
  u record;
BEGIN
  FOR u IN
    SELECT * FROM (VALUES
      ('00000000-0000-4000-8000-0000000000e1'::uuid, 'e2e-editor@example.test',  'editor'),
      ('00000000-0000-4000-8000-0000000000e2'::uuid, 'e2e-editor2@example.test', 'editor'),
      ('00000000-0000-4000-8000-0000000000e3'::uuid, 'e2e-qa@example.test',      'quality_assurance'),
      ('00000000-0000-4000-8000-0000000000e4'::uuid, 'e2e-admin@example.test',   'admin'),
      ('00000000-0000-4000-8000-0000000000e5'::uuid, 'e2e-viewer@example.test',  'viewer')
    ) AS t(id, email, role_name)
  LOOP
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated',
      u.email, extensions.crypt('e2e-local-password', extensions.gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}', '{}',
      now(), now(), '', '', '', ''
    );

    INSERT INTO auth.identities (
      id, user_id, provider_id, provider, identity_data,
      last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), u.id, u.id::text, 'email',
      jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
      now(), now(), now()
    );

    INSERT INTO public.user_roles (user_id, role_id)
    SELECT u.id, r.id FROM public.roles r WHERE r.name = u.role_name;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'e2e seed: role "%" missing from the snapshot', u.role_name;
    END IF;
  END LOOP;
END $$;

-- A sheet by the second editor, with one design file. The first editor may
-- view it but not edit or delete it; QA may verify it; admins may delete it.
-- Inserted as postgres, so the origin_sheets guard trigger leaves the
-- metadata as written.
INSERT INTO public.diseno_files (
  id, user_id, blob_url, blob_pathname, filename, file_size, content_type, file_type
) VALUES (
  '0000f11e-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000e2',
  'https://example.test/diseno/00000000-0000-4000-8000-0000000000e2/plano.png',
  'diseno/00000000-0000-4000-8000-0000000000e2/plano.png',
  'plano.png', 1234, 'image/png', 'image'
);

INSERT INTO public.origin_sheets (id, user_id, rhino_code, descripcion, clave_externa, data)
VALUES (
  'HO-E2E-OTRO', '00000000-0000-4000-8000-0000000000e2', 'E2E-OTRO', 'Hoja de otro editor', 'CLAVE-OTRO',
  jsonb_build_object(
    'metadata', jsonb_build_object(
      'creadoPor', 'e2e-editor2@example.test',
      'fechaGuardado', '2026-12-01T12:00:00.000Z',
      'fechaFormateada', '01/12/2026, 06:00:00',
      'verificadoPor', NULL
    ),
    'Preparacion', jsonb_build_object('espesores', '[]'::jsonb, 'espesorCustom', NULL, 'tolerancia', NULL, 'origen', NULL, 'origenCustom', NULL),
    'Diseno', jsonb_build_object('archivos', jsonb_build_array(jsonb_build_object(
      'id', '0000f11e-0000-4000-8000-000000000001', 'nombre', 'plano.png', 'tipo', 'image', 'tamaño', 1234,
      'url', 'https://example.test/diseno/00000000-0000-4000-8000-0000000000e2/plano.png'))),
    'Corte', jsonb_build_object('ejeX', NULL, 'ejeY', NULL, 'area', NULL),
    'Barrenos', jsonb_build_object('aplica', false, 'cantidad', 0, 'barrenos', '[]'::jsonb),
    'Templado', jsonb_build_object('tipoMolde', NULL, 'tipoProceso', NULL, 'radioCilindro', NULL),
    'Pulido', jsonb_build_object('metrosLineales', NULL, 'tipoPulido', NULL),
    'Serigrafia', jsonb_build_object('aplica', false, 'color', NULL, 'defroster', jsonb_build_object('aplica', false, 'area', NULL)),
    'Marca', jsonb_build_object('marca', NULL, 'colorMarca', NULL, 'numeroMain', NULL, 'coordenadasMain', NULL),
    'Observaciones', jsonb_build_object('notas', NULL)
  )
);
