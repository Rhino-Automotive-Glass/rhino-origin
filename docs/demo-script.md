# Demo video script

A 4–5 minute walkthrough of Rhino Origin: an editor creates a sheet, QA
verifies it, a viewer reads it. It runs on local demo data, so nothing in
production changes and no real names or parts appear.

## Before recording

1. Start the demo (needs Docker, the Supabase CLI, `psql` and a checkout of
   `rhino-product-code-description` next to this repo, as for the e2e tests):

   ```bash
   npm run demo
   ```

   It loads the demo database and serves the app at http://localhost:3300.
   Run it again to start over: it reloads the same data every time. Stop with
   Ctrl+C, then `supabase stop`.

2. **Optional, to show file uploads:** export `E2E_BLOB_READ_WRITE_TOKEN` (the
   throwaway `rhino-origin-e2e` store's token, never the production one)
   before `npm run demo`. Without it, the Diseño step answers "File storage is
   not configured", so skip that part of scene 3. Have one image of a part
   drawing ready to drag in (PNG or JPG).
3. Browser: a fresh window (or private window) at 1440×900, zoom 100%. The
   app follows the light/dark toggle at the top right; pick one and keep it.
4. Product search in the header needs production sessions, so in the demo
   type the Rhino code by hand.

Demo accounts (password `demo-local-password` for all):

| Account | Role | In the demo |
| --- | --- | --- |
| `ana.garcia@demo.test` | Editor | Creates and edits sheets |
| `luis.martinez@demo.test` | Editor | Owns other sheets in the list |
| `carmen.qa@demo.test` | QA | Verifies sheets |
| `admin@demo.test` | Admin | Edits or deletes anything |
| `consulta@demo.test` | Viewer | Reads only |

The list starts with 8 sheets from 1–17 Dec 2026, four of them verified by
Carmen.

## Scenes

Narration is a suggestion; the screen labels are what the app shows.

### 1. Sign in (0:00–0:20)

**On screen:** http://localhost:3300 redirects to the sign-in page. Sign in as
`ana.garcia@demo.test`.

**Say:** "Rhino Origin is where we record origin sheets: the manufacturing
spec for every glass part we make. Everyone signs in with the same Rhino
account they use for our other apps, and what they can do depends on their
role."

### 2. The sheet list (0:20–0:50)

**On screen:** Click **Ver Hojas de Origen**. Point at the columns, the
**Verificado Por** column (some *Pendiente*, some verified by Carmen), and the
edit and delete icons that appear only on Ana's own sheets.

**Say:** "Here are all our origin sheets, newest first: the Rhino code,
description, the customer's code, who created it and whether QA has verified
it. Ana is an editor, so she can edit and delete the sheets she created, and
read everyone else's."

### 3. Create a sheet (0:50–2:40)

**On screen:** Click **Nueva Hoja de Origen**. Fill in the header, then each
step with **Siguiente**:

| Field | Value |
| --- | --- |
| Código Rhino/NAGS | `FW05120` |
| Descripción | `WINDSHIELD VOLKSWAGEN CRAFTER 2017-2024` |
| Clave Externa | `5120` |
| 1 Preparación | Espesor 5mm · Tolerancia `0.5` · Origen Original |
| 2 Diseño | Drag in the drawing (only with uploads on), then **Ver archivos (1)** |
| 3 Corte | Eje X `1650` · Eje Y `980` → Área 1.6170 m² fills in by itself |
| 4 Pulido | Metros lineales `5.26` · tipo 2 |
| 5 Barrenos | No aplica |
| 6 Marca | Marca `Rhino` · Negro · Número main `1650` · Coordenadas `825, 40` |
| 7 Serigrafía | Aplica · negro · Defroster no aplica |
| 8 Templado | Esférico · Fábrica |
| 9 Observaciones | `Banda negra superior de 120 mm.` |

Pause on the *Guardado automáticamente* line under the header.

**Say:** "A new sheet walks through the nine steps of making the part:
thickness and pattern, design files, cut size, polish, drill holes, logo,
silk-screen, tempering and notes. Everything is saved as a draft while you
type, so closing the tab loses nothing. Design files are private: only the
person who uploaded them and admins can open them."

### 4. Review and save (2:40–3:05)

**On screen:** **Finalizar**, scroll the review a little, **Guardar**. The
list opens with FW05120 at the top, *Pendiente*.

**Say:** "Before saving, the whole sheet is shown for a last check. Saved, it
goes to the top of the list, waiting for QA."

### 5. QA verifies (3:05–3:40)

**On screen:** Menu at the top right → **Cerrar Sesión**. Sign in as
`carmen.qa@demo.test` → **Ver Hojas de Origen**. Click 👁 on FW05120 to show
the summary (*No verificado*), **Cerrar**, then tick its checkbox: it shows
`carmen.qa@demo.test`.

**Say:** "Carmen from quality checks the sheet and marks it verified. QA can
verify, but can't change a sheet's content. Her name is recorded by the
system itself, so nobody can verify on someone else's behalf."

### 6. Editing resets verification (3:40–4:10, optional)

**On screen:** Sign in as Ana again, click ✏️ on FW05120, change Tolerancia to
`0.6`, **Finalizar** → **Guardar**. Back in the list it is *Pendiente* again.

**Say:** "If a verified sheet changes, its verification is cleared, so QA
always signs off on the current version."

### 7. Read-only access (4:10–4:30)

**On screen:** Sign in as `consulta@demo.test`. The list shows only the eye
icon; there is no **Nueva Hoja de Origen** button.

**Say:** "People who only need to consult the specs get a read-only view."

### 8. Close (4:30–4:45)

**On screen:** Back on the list.

**Say:** "Rhino Origin: one place for every part's origin sheet, checked by
QA, available to everyone who needs it."

## Stills

`npm run docs:screenshots` retakes the screenshots in `docs/images/` from the
same demo data (sign-in page, lists by role, wizard steps, review, summary).
Use them for thumbnails or slides.
