// Dubu Relent runtime configuration — edit this file (or replace it at deploy time).
// No personal emails are hardcoded in the app source; put Owner emails here.
window.DUBU_CONFIG = {
  // Accounts whose email matches one of these get the Owner role (full admin).
  // Example: ownerEmails: ['you@example.com']
  ownerEmails: [],
  // LOCAL DEMO convenience: if ownerEmails is empty, the first account created in
  // this browser becomes Owner so you can try the admin tools. Set to false to disable.
  demoFirstUserIsOwner: true,
  // Optional: a Google OAuth 2.0 Web Client ID (free, from Google Cloud Console) to enable
  // "Sign in with Google → Sync Google Classroom". Users can also paste their own in Settings.
  googleClientId: '',
  // Extra reserved words that usernames/display names may not impersonate.
  reservedNames: [],
};
