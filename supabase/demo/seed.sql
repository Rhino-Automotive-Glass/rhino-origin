-- Demo data: demo accounts (one per role) and sample origin sheets, for a
-- LOCAL Supabase only. Loaded by scripts/demo-db.sh on top of the e2e
-- database (production schema snapshot + migrations + e2e test users), for
-- walkthroughs, screenshots (npm run docs:screenshots) and demo videos.
-- Nothing here comes from production; the sheets are made up.
--
-- Every demo account's password is 'demo-local-password' (local only).
--
--   ana.garcia@demo.test     editor             00000000-0000-4000-8000-0000000000d1
--   luis.martinez@demo.test  editor             00000000-0000-4000-8000-0000000000d2
--   carmen.qa@demo.test      quality_assurance  00000000-0000-4000-8000-0000000000d3
--   admin@demo.test          admin              00000000-0000-4000-8000-0000000000d4
--   consulta@demo.test       viewer             00000000-0000-4000-8000-0000000000d5

BEGIN;

-- Demo accounts from an earlier run (scripts/e2e-db.sh resets the public
-- schema, but not auth.users).
DELETE FROM auth.users WHERE email LIKE '%@demo.test';

-- The e2e sample sheet and its file would show up in the demo list.
DELETE FROM public.origin_sheets WHERE id = 'HO-E2E-OTRO';
DELETE FROM public.diseno_files WHERE id = '0000f11e-0000-4000-8000-000000000001';

DO $$
DECLARE
  u record;
BEGIN
  FOR u IN
    SELECT * FROM (VALUES
      ('00000000-0000-4000-8000-0000000000d1'::uuid, 'ana.garcia@demo.test',    'editor'),
      ('00000000-0000-4000-8000-0000000000d2'::uuid, 'luis.martinez@demo.test', 'editor'),
      ('00000000-0000-4000-8000-0000000000d3'::uuid, 'carmen.qa@demo.test',     'quality_assurance'),
      ('00000000-0000-4000-8000-0000000000d4'::uuid, 'admin@demo.test',         'admin'),
      ('00000000-0000-4000-8000-0000000000d5'::uuid, 'consulta@demo.test',      'viewer')
    ) AS t(id, email, role_name)
  LOOP
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated',
      u.email, extensions.crypt('demo-local-password', extensions.gen_salt('bf')),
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
      RAISE EXCEPTION 'demo seed: role "%" missing from the snapshot', u.role_name;
    END IF;
  END LOOP;
END $$;

-- Sample sheets, in the shape WizardNavigation saves. Inserted as postgres,
-- so the origin_sheets guard trigger keeps the metadata as written. Corte:
-- ejeX and ejeY in mm, area in m² (what the Corte step computes).
INSERT INTO public.origin_sheets (id, user_id, rhino_code, descripcion, clave_externa, created_at, updated_at, data)
SELECT
  s.id, u.id, s.code, s.descripcion, s.clave, s.saved, s.saved,
  jsonb_build_object(
    'metadata', jsonb_build_object(
      'creadoPor', u.email,
      'fechaGuardado', to_char(s.saved AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'fechaFormateada', to_char(s.saved AT TIME ZONE 'America/Mexico_City', 'DD/MM/YYYY, HH24:MI:SS'),
      'verificadoPor', s.verificado
    ),
    'Preparacion', s.preparacion,
    'Diseno', '{"archivos": []}'::jsonb,
    'Corte', s.corte,
    'Barrenos', s.barrenos,
    'Templado', s.templado,
    'Pulido', s.pulido,
    'Serigrafia', s.serigrafia,
    'Marca', s.marca,
    'Observaciones', jsonb_build_object('notas', s.notas)
  )
FROM (VALUES
  ('os_demo_01', 'ana.garcia@demo.test', 'FW04491', 'WINDSHIELD FORD TRANSIT 2015-2024', '1624',
   timestamptz '2026-12-01 16:05:00+00', 'carmen.qa@demo.test',
   '{"espesores":["5"],"espesorCustom":null,"tolerancia":"0.5","origen":"original","origenCustom":null}'::jsonb,
   '{"ejeX":"1720","ejeY":"1010","area":"1.7372"}'::jsonb,
   '{"aplica":false,"cantidad":0,"barrenos":[]}'::jsonb,
   '{"tipoMolde":"Esférico","tipoProceso":"Fábrica","radioCilindro":null}'::jsonb,
   '{"metrosLineales":"5.46","tipoPulido":"2"}'::jsonb,
   '{"aplica":true,"color":"negro","defroster":{"aplica":false,"area":null}}'::jsonb,
   '{"marca":"Rhino","colorMarca":"Negro","numeroMain":"1720","coordenadasMain":"860, 40"}'::jsonb,
   'Revisar la banda negra superior antes de templar.'),
  ('os_demo_02', 'luis.martinez@demo.test', 'RS00172YP', 'SIDE FRONT RIGHT MERCEDES-BENZ SPRINTER 2003-2006', '1625',
   timestamptz '2026-12-03 18:40:00+00', 'carmen.qa@demo.test',
   '{"espesores":["4"],"espesorCustom":null,"tolerancia":"0.7","origen":"plano","origenCustom":null}'::jsonb,
   '{"ejeX":"640","ejeY":"480","area":"0.3072"}'::jsonb,
   '{"aplica":false,"cantidad":0,"barrenos":[]}'::jsonb,
   '{"tipoMolde":"Plano","tipoProceso":"Fábrica","radioCilindro":null}'::jsonb,
   '{"metrosLineales":"2.24","tipoPulido":"4"}'::jsonb,
   '{"aplica":false,"color":null,"defroster":{"aplica":false,"area":null}}'::jsonb,
   '{"marca":"Rhino","colorMarca":"Otro","numeroMain":"173","coordenadasMain":"183, 172"}'::jsonb,
   NULL),
  ('os_demo_03', 'ana.garcia@demo.test', 'RS00170YP', 'SIDE REAR LEFT AND RIGHT MERCEDES-BENZ SPRINTER 2007-2018', '2136',
   timestamptz '2026-12-05 15:20:00+00', NULL,
   '{"espesores":["4","6"],"espesorCustom":null,"tolerancia":"0.55","origen":"unidad","origenCustom":null}'::jsonb,
   '{"ejeX":"1150","ejeY":"560","area":"0.6440"}'::jsonb,
   '{"aplica":true,"cantidad":2,"barrenos":[{"numero":1,"posicionX":"35","posicionY":"280","diametro":"12"},{"numero":2,"posicionX":"1115","posicionY":"280","diametro":"12"}]}'::jsonb,
   '{"tipoMolde":"Cilíndrico","tipoProceso":"Fábrica","radioCilindro":"2100"}'::jsonb,
   '{"metrosLineales":"3.42","tipoPulido":"Mixto"}'::jsonb,
   '{"aplica":true,"color":"negro","defroster":{"aplica":false,"area":null}}'::jsonb,
   '{"marca":"Rhino","colorMarca":"Negro","numeroMain":"242","coordenadasMain":"120, 244"}'::jsonb,
   'Ventana corrediza: confirmar la posición de los barrenos con la muestra.'),
  ('os_demo_04', 'luis.martinez@demo.test', 'BW02210', 'BACK WINDOW NISSAN NP300 2016-2024', '3310',
   timestamptz '2026-12-08 17:00:00+00', NULL,
   '{"espesores":["5"],"espesorCustom":null,"tolerancia":"0.5","origen":"plantilla","origenCustom":null}'::jsonb,
   '{"ejeX":"1380","ejeY":"420","area":"0.5796"}'::jsonb,
   '{"aplica":false,"cantidad":0,"barrenos":[]}'::jsonb,
   '{"tipoMolde":"Cilíndrico","tipoProceso":"Maquila","radioCilindro":"3500"}'::jsonb,
   '{"metrosLineales":"3.60","tipoPulido":"2"}'::jsonb,
   '{"aplica":true,"color":"negro","defroster":{"aplica":true,"area":"0.42"}}'::jsonb,
   '{"marca":"Rhino","colorMarca":"Negro","numeroMain":"88","coordenadasMain":"690, 30"}'::jsonb,
   'Defroster con terminales del lado izquierdo.'),
  ('os_demo_05', 'ana.garcia@demo.test', 'RS01455', 'SIDE SLIDING LEFT TOYOTA HIACE 2019-2024', '4102',
   timestamptz '2026-12-10 16:30:00+00', 'carmen.qa@demo.test',
   '{"espesores":["4"],"espesorCustom":null,"tolerancia":"0.5","origen":"original","origenCustom":null}'::jsonb,
   '{"ejeX":"980","ejeY":"610","area":"0.5978"}'::jsonb,
   '{"aplica":true,"cantidad":3,"barrenos":[{"numero":1,"posicionX":"30","posicionY":"305","diametro":"10"},{"numero":2,"posicionX":"490","posicionY":"580","diametro":"10"},{"numero":3,"posicionX":"950","posicionY":"305","diametro":"10"}]}'::jsonb,
   '{"tipoMolde":"Plano","tipoProceso":"Fábrica","radioCilindro":null}'::jsonb,
   '{"metrosLineales":"3.18","tipoPulido":"4"}'::jsonb,
   '{"aplica":false,"color":null,"defroster":{"aplica":false,"area":null}}'::jsonb,
   '{"marca":"Rhino","colorMarca":"Negro","numeroMain":"301","coordenadasMain":"40, 570"}'::jsonb,
   NULL),
  ('os_demo_06', 'luis.martinez@demo.test', 'BW00988', 'BACK WINDOW CHEVROLET EXPRESS VAN 2003-2024', '0988',
   timestamptz '2026-12-12 19:15:00+00', 'carmen.qa@demo.test',
   '{"espesores":["5"],"espesorCustom":null,"tolerancia":"0.6","origen":"unidad","origenCustom":null}'::jsonb,
   '{"ejeX":"760","ejeY":"540","area":"0.4104"}'::jsonb,
   '{"aplica":false,"cantidad":0,"barrenos":[]}'::jsonb,
   '{"tipoMolde":"Plano","tipoProceso":"Fábrica","radioCilindro":null}'::jsonb,
   '{"metrosLineales":"2.60","tipoPulido":"2"}'::jsonb,
   '{"aplica":true,"color":"negro","defroster":{"aplica":true,"area":"0.28"}}'::jsonb,
   '{"marca":"Rhino","colorMarca":"Negro","numeroMain":"77","coordenadasMain":"380, 25"}'::jsonb,
   NULL),
  ('os_demo_07', 'ana.garcia@demo.test', 'FW03300', 'WINDSHIELD IRIZAR I6 BUS 2014-2024', '7731',
   timestamptz '2026-12-15 15:45:00+00', NULL,
   '{"espesores":["6","otro"],"espesorCustom":"8","tolerancia":"1.0","origen":"otro","origenCustom":"Muestra del cliente"}'::jsonb,
   '{"ejeX":"2380","ejeY":"1450","area":"3.4510"}'::jsonb,
   '{"aplica":false,"cantidad":0,"barrenos":[]}'::jsonb,
   '{"tipoMolde":"Esférico","tipoProceso":"Maquila","radioCilindro":null}'::jsonb,
   '{"metrosLineales":"7.66","tipoPulido":"Mixto"}'::jsonb,
   '{"aplica":true,"color":"otro","defroster":{"aplica":false,"area":null}}'::jsonb,
   '{"marca":"Rhino","colorMarca":"Otro","numeroMain":"1190","coordenadasMain":"1190, 60"}'::jsonb,
   'Pieza grande: coordinar el transporte con producción.'),
  ('os_demo_08', 'luis.martinez@demo.test', 'DW00412', 'DOOR LEFT FREIGHTLINER M2 2004-2024', '5520',
   timestamptz '2026-12-17 17:25:00+00', NULL,
   '{"espesores":["4"],"espesorCustom":null,"tolerancia":null,"origen":"plano","origenCustom":null}'::jsonb,
   '{"ejeX":"720","ejeY":"530","area":"0.3816"}'::jsonb,
   '{"aplica":false,"cantidad":0,"barrenos":[]}'::jsonb,
   '{"tipoMolde":null,"tipoProceso":null,"radioCilindro":null}'::jsonb,
   '{"metrosLineales":null,"tipoPulido":null}'::jsonb,
   '{"aplica":false,"color":null,"defroster":{"aplica":false,"area":null}}'::jsonb,
   '{"marca":null,"colorMarca":null,"numeroMain":null,"coordenadasMain":null}'::jsonb,
   'Faltan templado, pulido y marca.')
) AS s(id, creator, code, descripcion, clave, saved, verificado, preparacion, corte, barrenos, templado, pulido, serigrafia, marca, notas)
JOIN auth.users u ON u.email = s.creator;

COMMIT;
