// Per tab: opening the app on another device never opts it into Advanced.
export const advanced = sessionStorage.getItem('advanced') === 'on';
export function toggleMode() {
  if (advanced) {
    sessionStorage.removeItem('advanced');
    sessionStorage.removeItem('visitDraft');
  } else sessionStorage.setItem('advanced', 'on');
  location.reload();
}
