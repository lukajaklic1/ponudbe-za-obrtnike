/**
 * The version of the terms of service and the privacy policy that is live on the site.
 * Raise it whenever the text changes in a way people have to agree to again: what each person
 * accepted is kept with their account (users.terms_version, users.terms_accepted_at), so an old
 * version in the record is what tells us they have not seen the new text yet.
 */
export const TERMS_VERSION = '2026-12'

/** What is written down the moment the box is ticked at registration. */
export const termsConsent = () => ({ terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString() })
