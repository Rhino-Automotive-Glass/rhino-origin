// Rhino auth-ui app constants. Route classes, callback error messages and
// safe redirects live in the package, not here.

/**
 * Self-signup switch. false: /signup 404s and the login page hides its link.
 * Self-signed-up users get no role; RoleContext denies them until an admin
 * assigns one in Rhino Access.
 */
export const SIGNUP_ENABLED = true

/**
 * Passed to SignupForm, UpdatePasswordForm and ChangePasswordForm (8, their
 * default). Imported by client pages; server code imports it from
 * '@rhino-automotive-glass/auth-ui/server' instead.
 */
export { MIN_PASSWORD_LENGTH } from '@rhino-automotive-glass/auth-ui'
