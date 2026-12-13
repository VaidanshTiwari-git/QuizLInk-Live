const appMode = (import.meta.env.VITE_APP_MODE || '').trim().toLowerCase();

export const isParticipantPortalMode =
  appMode === 'user' ||
  appMode === 'users' ||
  appMode === 'participant' ||
  appMode === 'student';

export const isStudentPortalMode = isParticipantPortalMode;
