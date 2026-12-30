import store from "../../store/configureStore";
import { forceLogout } from "./interceptors";

// Must match the backend's SESSION_TZ: a login is valid for the calendar day
// it happened on in this zone.
const SESSION_TZ = "Asia/Kolkata";

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: SESSION_TZ }).format(new Date());

// Logs out a session from an earlier day without waiting for an API call to
// fail, e.g. a tab left open overnight. The backend enforces the same rule;
// this only makes the redirect immediate. A session saved before loginDate
// existed has none and is logged out too, as the backend would.
export const checkSessionDay = () => {
  const { user, loginDate } = store.getState().user;
  if (!user?.id) return;
  if (loginDate !== today()) forceLogout();
};

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") checkSessionDay();
});
