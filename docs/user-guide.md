# Rhino Origin user guide

Rhino Origin is where Rhino Automotive Glass records **origin sheets**
(*hojas de origen*). An origin sheet is the manufacturing spec for one glass
part: thickness, design files, cut size, edge polish, drill holes, logo,
silk-screen, tempering and notes. Editors create sheets, QA checks and
verifies them, and everyone with a role can read them.

The app is in Spanish. This guide quotes the screen labels as they appear.

Production: https://origin.app.rhinoautoglass.mx

## Contents

- [Signing in](#signing-in)
- [Who can do what](#who-can-do-what)
- [The sheet list](#the-sheet-list)
- [Creating a sheet](#creating-a-sheet)
- [Design files](#design-files)
- [Reviewing and saving](#reviewing-and-saving)
- [Viewing, editing and deleting](#viewing-editing-and-deleting)
- [QA verification](#qa-verification)
- [Your account](#your-account)
- [Troubleshooting](#troubleshooting)

## Signing in

![Sign-in page](images/login.png)

Sign in with your email and password. Access is by invitation only: an
administrator invites you from **Rhino Access** and gives you a role. The
invitation email has a link to set your first password.

- **¿Olvidaste tu contraseña?** sends a link to set a new password.
- Rhino apps share one sign-in: if you are signed in to another Rhino app on
  `*.app.rhinoautoglass.mx`, you are signed in here too, and signing out signs
  you out of all of them.

## Who can do what

Your role comes from Rhino Access and is shown next to your email at the top
of every page (*Bienvenido, …*).

| Role | Create sheets | Edit and delete | Verify (QA) | Read |
| --- | --- | --- | --- | --- |
| Admin, Super Admin | Yes | Every sheet | Yes | Yes |
| Editor | Yes | Only their own sheets | No | Yes |
| QA (*quality_assurance*) | No | No | Yes | Yes |
| Viewer (*Modo Lectura*), approver | No | No | No | Yes |
| No role | No | No | No | No: the app shows a notice to ask an administrator for a role |

The rules are enforced by the database, not only by the screen: a button you
don't see is also an action the server refuses. A role Origin doesn't know
gets the viewer's screen. QA and viewers who open the home page see
*Acceso de Solo Lectura* with a link to the sheet list.

## The sheet list

**Hojas de Origen** (`/hojas-origen`) lists every saved sheet, newest first.

![Sheet list as an editor](images/sheet-list-editor.png)

| Column | Meaning |
| --- | --- |
| Código Rhino | The part's Rhino (or NAGS) code |
| Descripción | Part description, usually in English as in the catalog |
| Clave Externa | The customer's or supplier's code for the part |
| Fecha | When the sheet was first saved |
| Creado Por | Who created it |
| Verificado Por | The QA person who verified it, or *Pendiente* |
| Acciones | 👁 view summary · ✏️ edit · 🗑 delete (only what your role allows) |

In the screenshot, Ana (an editor) sees edit and delete only on her own
sheets. A viewer sees only the eye icon:

![Sheet list as a viewer](images/sheet-list-viewer.png)

## Creating a sheet

Click **Nueva Hoja de Origen** in the list, or open the home page. The form
has a header and nine steps.

![New sheet: header and Preparación](images/wizard-preparacion.png)

**Información de Origen** (header)

- **Código Rhino/NAGS**: type at least 2 characters to search the product
  catalog (from Rhino Code) and pick the part; its description fills in too.
  You can also type a code by hand.
- **Descripción** and **Clave Externa**.

**Steps.** Move with **Siguiente** and **Anterior**, or click a step number.
Every field is optional; fill in what applies.

| # | Step | What it records |
| --- | --- | --- |
| 1 | Preparación | Thickness (4, 5, 6 mm or other), tolerance (mm), origin of the pattern: original, template (*plantilla*), vehicle (*unidad*), drawing (*plano*) or other |
| 2 | Diseño | Design files: images, text or CAD drawings (see below) |
| 3 | Corte | Cut size: X and Y axes in mm; the area in m² is calculated |
| 4 | Pulido | Linear metres of polished edge and polish type (SAE standard: 2, 4 or mixed) |
| 5 | Barrenos | Whether the part has drill holes; for each hole, its X and Y position and diameter |
| 6 | Marca | Logo: brand, colour (black or other), main number and its coordinates |
| 7 | Serigrafía | Silk-screen: applies or not, colour, and the defroster area (m²) if any |
| 8 | Templado | Tempering: mould type (flat, cylindrical, spherical, conical), process (in-house *Fábrica* or outsourced *Maquila*) and cylinder radius |
| 9 | Observaciones | Free-text notes |

**Your work is saved as you type.** The header shows *Guardado
automáticamente* with the time. Each tab edits its own draft. After closing
a tab, sign in with the same account in the same browser to recover the most
recent available draft. **Limpiar** discards this draft and its uploads.
On shared machines, use separate browser profiles to protect local data.

## Design files

The **Diseño** step takes the part's drawings and photos.

![Diseño step](images/wizard-diseno.png)

- Click the box or drag files onto it. Accepted: JPG, PNG, GIF, WebP and SVG
  images, PDF, TXT, and DXF or DWG CAD files. Up to 100 MB per file and 10 files
  per sheet.
- **Ver archivos (N)** lists them, with thumbnails for images and download
  links for PDFs. **Eliminar
  archivo** removes one from the sheet.
- Files are private. They open only inside the app, for the person who
  uploaded them and for admins, never from a public link.
- **Finalizar** stays disabled while files upload. In **Diseño**, retry or
  remove failed files. After a reload, select interrupted files again or
  choose **Descartar cargas interrumpidas**.
- Files uploaded to a draft that is never saved are removed automatically
  after 30 days.

## Reviewing and saving

On the last step, **Finalizar** opens a review of the whole sheet. **Editar**
goes back to the form; **Guardar** saves it and takes you to the list.

![Review before saving](images/wizard-review.png)

## Viewing, editing and deleting

- **👁 Ver resumen** shows the whole sheet, with its verification status.
  Older sheets may show **—** or **Sin datos** for missing values.
  **No aplica** means the sheet explicitly marks the feature as inapplicable.

  ![Sheet summary](images/sheet-summary.png)

- **Descargar PDF** saves the sheet summary, including its verification
  details and design filenames. Use the sheet editor to access the individual
  design files if your role and file ownership allow it.
- **✏️ Editar** opens the sheet in the form. Saving updates the same sheet and
  clears its QA verification: a changed sheet needs verifying again. Files
  you removed from it are deleted once you save. Starting a new sheet while
  an edit is open cancels the edit.
- **🗑 Eliminar** asks for confirmation, then deletes the sheet and its design
  files. This cannot be undone.

Editors can edit and delete their own sheets. Admins can also edit and delete
other users’ sheets. A linked **Rhino Plan** task blocks deletion for both
roles, even after completion. The sheet and its files stay intact. Ask an
administrator to review the task links before retrying.

## QA verification

QA and admins see a checkbox in **Verificado Por**. Ticking it marks the sheet
as verified under your email. Unticking it clears the verification.
If the sheet changed while you were reviewing it, reload the list and review
the new version before trying again.

![Sheet list as QA](images/sheet-list-qa.png)

QA can change only the verification, never the sheet's content. Only QA and
admins can verify, and the verifier is always the person signed in: nobody
can put someone else's name there. Editing a sheet clears its verification.

## Your account

The person icon at the top right opens your menu:

- **Cambiar contraseña** (`/account/password`): asks for your current
  password and the new one (at least 6 characters).
- **Cerrar Sesión** signs you out of every Rhino app.

The sun or moon icon switches between dark and light themes.

## Troubleshooting

| What you see | Why | What to do |
| --- | --- | --- |
| A notice that your account has no role | You signed in, but no role was given in Rhino Access | Ask an administrator for a role |
| *File storage is not configured* when uploading | The server has no file store (local or misconfigured environment) | Report it; on production this is a deployment problem |
| Code search shows no results | The catalog (Rhino Code) is unreachable or has no match | Type the code by hand |
| *No se guardó. La hoja cambió…* | Someone changed or deleted the sheet, or you lost access | Your draft stays open. Compare the current sheet in another tab and copy any changes you need before reopening the edit. |
| A thumbnail doesn't load | The file was deleted, or you are not its uploader or an admin | Ask the uploader or an admin |
| An email link says it is no longer valid | Links work once and expire | Request a new one from *¿Olvidaste tu contraseña?* |
