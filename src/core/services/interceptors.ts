import axios, { type AxiosError } from "axios";
import { API_URL } from "../../config/apiEndpoints";
import store from "../../store/configureStore";
import { reset } from "../../store/authSlice";
let isLoggingOut = false;
const AUTH_ENDPOINTS = ["/login", "/logout"];
const isAuthEndpoint = (url?: string) =>
  !!url && AUTH_ENDPOINTS.some((path) => url.startsWith(path));
// Read by the login page to tell the user their login expired.
export const SESSION_EXPIRED_KEY = "sessionExpired";

// Ends the session on the server, clears the store and sends the user to login.
// The flag is set before the store is cleared: clearing it makes ProtectedRoute
// redirect to "/" on its own, which would drop anything put in the URL.
export const forceLogout = async () => {
  if (isLoggingOut) return;
  isLoggingOut = true;
  try {
    const userId = store.getState()?.user?.user?.id;
    if (userId) {
      await axios.post(`${API_URL.apiService}/logout?id=${userId}`, null, {
        withCredentials: true,
      });
    }
  } catch {
  } finally {
    sessionStorage.setItem(SESSION_EXPIRED_KEY, "1");
    store.dispatch(reset());
    isLoggingOut = false;
    window.location.href = "/#/";
  }
};

// Covers code "SESSION_EXPIRED" too: the backend answers 401 once the login
// is from an earlier day.
export const handleAuthError = async (error: AxiosError) => {
  if (
    error.response?.status === 401 &&
    !isAuthEndpoint(error.config?.url)
  ) {
    await forceLogout();
  }
  return Promise.reject(error);
};

export const handleResponse = (res: any) => res;
